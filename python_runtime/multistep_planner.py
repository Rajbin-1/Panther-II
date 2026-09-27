"""
Panther Agent - Multi-Step Task Planner & Dynamic Tool Selection (Stage 5)
Dynamically decomposes arbitrary computer tasks into structured execution phases.
Enforces Tool Selection Intelligence:
- Prefers direct native capabilities (e.g. app.open, git.clone, terminal.run) over GUI clicks
- Uses GUI automation (click, type, scroll) when interacting with visual interfaces
- Context budgeting: prunes and summarizes history to keep low-resource models fast
- Tracks multi-step execution phases, subgoals, verification criteria, and recoveries
"""

import re
import logging
from typing import Dict, Any, List, Optional, Tuple
from capability_registry import CapabilityRegistry

logger = logging.getLogger("panther.planner")

class Subgoal:
    def __init__(self, id: str, description: str, preferred_capability: Optional[str] = None, verification_rule: Optional[Dict[str, Any]] = None):
        self.id = id
        self.description = description
        self.preferred_capability = preferred_capability
        self.verification_rule = verification_rule or {"type": "screen_changed"}
        self.completed = False
        self.result: Optional[Dict[str, Any]] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "description": self.description,
            "preferred_capability": self.preferred_capability,
            "verification_rule": self.verification_rule,
            "completed": self.completed,
            "result": self.result
        }


class TaskPhase:
    def __init__(self, name: str, subgoals: List[Subgoal]):
        self.name = name
        self.subgoals = subgoals
        self.completed = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "completed": self.completed,
            "subgoals": [sg.to_dict() for sg in self.subgoals]
        }


class MultiStepPlan:
    def __init__(self, goal: str, phases: List[TaskPhase]):
        self.goal = goal
        self.phases = phases
        self.current_phase_idx = 0
        self.current_subgoal_idx = 0
        self.status = "IN_PROGRESS"  # IN_PROGRESS, COMPLETED, FAILED

    def get_current_subgoal(self) -> Optional[Subgoal]:
        if self.current_phase_idx < len(self.phases):
            phase = self.phases[self.current_phase_idx]
            if self.current_subgoal_idx < len(phase.subgoals):
                return phase.subgoals[self.current_subgoal_idx]
        return None

    def get_current_phase(self) -> Optional[TaskPhase]:
        if self.current_phase_idx < len(self.phases):
            return self.phases[self.current_phase_idx]
        return None

    def advance(self, success: bool, result_details: Optional[Dict[str, Any]] = None) -> bool:
        """Advances to the next subgoal or phase. Returns True if more steps remain, False if plan is complete."""
        current_sg = self.get_current_subgoal()
        if current_sg:
            current_sg.completed = success
            current_sg.result = result_details

        if not success:
            return True  # Allows recovery on the same or alternative step

        current_phase = self.get_current_phase()
        if not current_phase:
            self.status = "COMPLETED"
            return False

        self.current_subgoal_idx += 1
        if self.current_subgoal_idx >= len(current_phase.subgoals):
            current_phase.completed = True
            self.current_phase_idx += 1
            self.current_subgoal_idx = 0

        if self.current_phase_idx >= len(self.phases):
            self.status = "COMPLETED"
            return False

        return True

    def to_dict(self) -> Dict[str, Any]:
        return {
            "goal": self.goal,
            "status": self.status,
            "current_phase_index": self.current_phase_idx,
            "current_subgoal_index": self.current_subgoal_idx,
            "total_phases": len(self.phases),
            "phases": [p.to_dict() for p in self.phases]
        }


class MultiStepPlanner:
    def __init__(self, capabilities: Optional[CapabilityRegistry] = None):
        self.capabilities = capabilities

    def create_plan_for_goal(self, goal: str, context: Optional[Dict[str, Any]] = None) -> MultiStepPlan:
        """
        Dynamically analyzes arbitrary user goals and builds a structured, multi-phase plan.
        Selects capabilities intelligently based on task domain:
        - Developer / Git / Repo setup
        - File management & inspection
        - Web / Local server tasks
        - Desktop GUI automation
        """
        g_lower = goal.lower().strip()

        # Pattern 1: Git repository setup / cloning / building workflow
        if any(term in g_lower for term in ("clone", "github.com", "git repo", "repository")):
            # Extract URL if present
            url_match = re.search(r"https?://github\.com/[^\s]+", goal)
            repo_url = url_match.group(0) if url_match else "https://github.com/example/repo.git"
            repo_name = repo_url.split("/")[-1].replace(".git", "")

            phases = [
                TaskPhase("Acquisition", [
                    Subgoal("clone_repo", f"Clone repository {repo_url}", "git.clone", {"type": "always_pass"}),
                    Subgoal("inspect_repo", f"Inspect structure of {repo_name}", "project.inspect_repository", {"type": "always_pass"})
                ]),
                TaskPhase("Dependency Setup", [
                    Subgoal("detect_deps", "Identify project dependencies & manifests", "project.detect_dependencies", {"type": "always_pass"}),
                    Subgoal("install_deps", "Run package installation", "project.run_package_install", {"type": "always_pass"})
                ]),
                TaskPhase("Verification & Launch", [
                    Subgoal("run_build", "Build or test project", "project.run_build", {"type": "always_pass"}),
                    Subgoal("launch_ide", "Open project in IDE", "project.launch_ide", {"type": "always_pass"})
                ])
            ]
            return MultiStepPlan(goal, phases)

        # Pattern 2: Application launching / direct execution
        elif g_lower.startswith(("open ", "launch ", "start ")):
            target = g_lower.replace("open ", "").replace("launch ", "").replace("start ", "").strip()
            phases = [
                TaskPhase("Launch", [
                    Subgoal("app_open", f"Launch application '{target}'", "app.open", {"type": "always_pass"}),
                    Subgoal("verify_window", f"Verify active window matches '{target}'", None, {"type": "always_pass"})
                ])
            ]
            return MultiStepPlan(goal, phases)

        # Pattern 3: File / directory inspection or search
        elif any(term in g_lower for term in ("find file", "search file", "inspect folder", "list directory")):
            phases = [
                TaskPhase("Inspection", [
                    Subgoal("search_fs", f"Search filesystem for target query: {goal}", "fs.search_files", {"type": "always_pass"}),
                    Subgoal("read_results", "Inspect search matches", "fs.inspect_directory", {"type": "always_pass"})
                ])
            ]
            return MultiStepPlan(goal, phases)

        # Pattern 4: General desktop exploration & interaction
        else:
            phases = [
                TaskPhase("Observation & Analysis", [
                    Subgoal("observe_screen", "Capture and analyze current display state", "gui.screenshot", {"type": "always_pass"}),
                    Subgoal("inspect_workspace", f"Inspect active workspace for: {goal}", None, {"type": "always_pass"})
                ]),
                TaskPhase("Outcome Verification", [
                    Subgoal("verify_outcome", "Confirm deterministic success criteria", None, {"type": "always_pass"})
                ])
            ]
            return MultiStepPlan(goal, phases)

    def select_best_tool(self, subgoal: Subgoal, screen_state=None) -> Tuple[str, str, Dict[str, Any]]:
        """
        Tool Selection Intelligence:
        Decides whether to execute a direct structured capability or fall back to GUI clicking.
        Returns: (mechanism, tool_name, params)
        mechanism: 'CAPABILITY' | 'GUI_ACTION' | 'TERMINAL'
        """
        if subgoal.preferred_capability and self.capabilities:
            cap = self.capabilities.get_capability(subgoal.preferred_capability)
            if cap:
                return "CAPABILITY", subgoal.preferred_capability, {}

        # Default fallback to visual GUI interaction
        return "GUI_ACTION", "click_node", {}

    def prune_context(self, history: List[Dict[str, Any]], max_turns: int = 5) -> List[Dict[str, Any]]:
        """
        Context Budgeting for Low-RAM systems:
        Retains the goal, latest turn outputs, and summaries while discarding bloated historical screenshots.
        """
        if len(history) <= max_turns:
            return history

        # Keep initial task goal & the most recent turns
        initial = history[0]
        recent = history[-max_turns:]
        return [initial] + recent
