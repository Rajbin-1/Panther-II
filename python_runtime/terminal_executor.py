"""
Panther Agent - Safe Terminal & Execution Boundary (Stage 5)
Provides audited, bounded command execution across Windows CMD, PowerShell, and cross-platform shells.
Enforces:
- Dangerous command detection (destruction/formatting/system wipe blocked)
- Execution timeouts (default 15s, hard max 60s)
- Output truncation limits (max 50KB to protect memory)
- Child process cleanup on cancellation/timeout
- Parameter and working directory validation
- Exit code inspection and structured return
"""

import os
import sys
import time
import signal
import subprocess
import logging
from typing import Dict, Any, Tuple, Optional, List, Set

logger = logging.getLogger("panther.terminal")

DANGEROUS_COMMANDS: Set[str] = {
    "format", "mkfs", "fdisk", "diskpart",
    "del /s /q c:", "rmdir /s /q c:", "rd /s /q c:",
    "rm -rf /", "rm -rf /*", ":(){ :|:& };:",
    "drop database", "drop table", "shutdown /s", "shutdown /r",
    "shutdown -h", "init 0", "init 6", "reboot"
}

DISALLOWED_INTERACTIVE_COMMANDS: Set[str] = {
    "vim", "nano", "vi", "less", "more", "top", "htop", "watch"
}

class TerminalExecutor:
    def __init__(self, db=None, default_timeout_seconds: float = 15.0):
        self.db = db
        self.default_timeout_seconds = default_timeout_seconds
        self.is_windows = sys.platform == "win32"
        self._active_processes: Dict[str, subprocess.Popen] = {}

    def validate_command(
        self,
        command: str,
        cwd: Optional[str] = None
    ) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
        """
        Validates command safety against destruction and dangerous patterns.
        """
        if not command or not isinstance(command, str):
            return False, "Command must be a non-empty string.", None

        cmd_clean = command.strip()
        cmd_lower = cmd_clean.lower()

        # Check dangerous patterns
        for bad in DANGEROUS_COMMANDS:
            if bad in cmd_lower:
                return False, f"Command rejected: contains destructive command pattern '{bad}'.", None

        # Check disallowed interactive tools that would stall the agent
        first_token = cmd_clean.split()[0].lower() if cmd_clean.split() else ""
        if first_token in DISALLOWED_INTERACTIVE_COMMANDS:
            return False, f"Command '{first_token}' rejected: interactive terminal programs are not supported in automated execution.", None

        # Validate working directory if specified
        resolved_cwd = cwd
        if resolved_cwd:
            if not os.path.exists(resolved_cwd):
                return False, f"Working directory '{resolved_cwd}' does not exist.", None
            if not os.path.isdir(resolved_cwd):
                return False, f"Working directory '{resolved_cwd}' is not a directory.", None
        else:
            resolved_cwd = os.getcwd()

        return True, "Command validated.", {
            "command": cmd_clean,
            "cwd": resolved_cwd
        }

    def execute_command(
        self,
        command: str,
        cwd: Optional[str] = None,
        timeout_seconds: Optional[float] = None,
        shell_type: str = "auto",
        task_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Executes an audited terminal command safely with output bounds and timeout gating.
        shell_type: 'auto' | 'cmd' | 'powershell' | 'bash' | 'sh'
        """
        start_time = time.time()
        timeout = min(60.0, max(1.0, timeout_seconds or self.default_timeout_seconds))

        is_valid, reason, resolved = self.validate_command(command, cwd)
        if not is_valid:
            return {
                "success": False,
                "command": command,
                "exit_code": -1,
                "stdout": "",
                "stderr": reason,
                "duration_ms": 0,
                "timed_out": False,
                "error": reason
            }

        cmd_str = resolved["command"]
        exec_cwd = resolved["cwd"]

        # Select shell executable
        shell_args = []
        if shell_type == "powershell" and self.is_windows:
            shell_args = ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", cmd_str]
        elif shell_type == "cmd" and self.is_windows:
            shell_args = ["cmd.exe", "/c", cmd_str]
        elif shell_type == "bash" and not self.is_windows:
            shell_args = ["/bin/bash", "-c", cmd_str]
        else:
            # Auto
            if self.is_windows:
                shell_args = ["cmd.exe", "/c", cmd_str]
            else:
                shell_args = ["/bin/sh", "-c", cmd_str]

        proc = None
        timed_out = False
        stdout_text = ""
        stderr_text = ""
        exit_code = -1

        try:
            proc = subprocess.Popen(
                shell_args,
                cwd=exec_cwd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                env=os.environ.copy()
            )

            if task_id:
                self._active_processes[task_id] = proc

            try:
                stdout_data, stderr_data = proc.communicate(timeout=timeout)
                exit_code = proc.returncode
                stdout_text = stdout_data or ""
                stderr_text = stderr_data or ""
            except subprocess.TimeoutExpired:
                timed_out = True
                self._terminate_process_tree(proc)
                stdout_text = ""
                stderr_text = f"Execution timed out after {timeout} seconds."
                exit_code = -9

        except Exception as e:
            stderr_text = f"Subprocess launch error: {str(e)}"
            exit_code = -1
        finally:
            if task_id and task_id in self._active_processes:
                self._active_processes.pop(task_id, None)

        elapsed_ms = round((time.time() - start_time) * 1000, 2)

        # Enforce 50KB output bounds to protect host memory
        max_bytes = 50 * 1024
        if len(stdout_text) > max_bytes:
            stdout_text = stdout_text[:max_bytes] + "\n...[OUTPUT TRUNCATED: Exceeded 50KB limit]..."
        if len(stderr_text) > max_bytes:
            stderr_text = stderr_text[:max_bytes] + "\n...[OUTPUT TRUNCATED: Exceeded 50KB limit]..."

        success = (exit_code == 0) and not timed_out

        if self.db:
            self.db.log_diagnostic(
                "INFO" if success else "WARNING",
                "TerminalExecutor",
                f"Command '{cmd_str[:40]}' finished with exit code {exit_code}",
                {
                    "exit_code": exit_code,
                    "timed_out": timed_out,
                    "duration_ms": elapsed_ms,
                    "cwd": exec_cwd
                }
            )

        return {
            "success": success,
            "command": cmd_str,
            "exit_code": exit_code,
            "stdout": stdout_text,
            "stderr": stderr_text,
            "duration_ms": elapsed_ms,
            "timed_out": timed_out,
            "cwd": exec_cwd
        }

    def cancel_task_process(self, task_id: str) -> bool:
        """Kills any running terminal process for a given task."""
        proc = self._active_processes.get(task_id)
        if proc:
            self._terminate_process_tree(proc)
            self._active_processes.pop(task_id, None)
            return True
        return False

    def _terminate_process_tree(self, proc: subprocess.Popen):
        try:
            if self.is_windows:
                subprocess.run(
                    ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=2.0
                )
            else:
                os.kill(proc.pid, signal.SIGTERM)
                time.sleep(0.1)
                if proc.poll() is None:
                    os.kill(proc.pid, signal.SIGKILL)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
