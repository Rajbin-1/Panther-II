"""
Panther Agent - Stage 5 Test Suite
Tests for:
- Capability Registry (~100 capabilities, parameter validation, bounded execution)
- Terminal Executor (command validation, dangerous command rejection, timeout, output bounds)
- Component Lifecycle Manager (resident component lifecycle, idle timeouts, emergency unload)
- Adaptive Orchestrator & Resource Governor 2.0 (adaptive policy, model downgrade/escalation, resolution downscaling)
- Multi-Step Task Planner (domain decomposition, tool selection intelligence, context budgeting)
- STT Manager (voice input pipeline, transcription, memory reclaiming)
- Autonomous multi-step task execution via AgentController
"""

import os
import sys
import time
import tempfile
import unittest

pkg_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if pkg_dir not in sys.path:
    sys.path.insert(0, pkg_dir)

from database import DatabaseManager
from config_manager import ConfigManager
from resource_governor import ResourceGovernor, ResourcePressure
from device_manager import DeviceManager
from terminal_executor import TerminalExecutor
from capability_registry import CapabilityRegistry, Capability
from component_lifecycle import ComponentLifecycleManager, ComponentState
from adaptive_orchestrator import AdaptiveOrchestrator
from multistep_planner import MultiStepPlanner, Subgoal, TaskPhase, MultiStepPlan
from stt_manager import STTManager, LocalOfflineSTTEngine, WhisperLocalEngine
from agent_controller import AgentController, AgentState
from screen_observer import ScreenObserver
from action_executor import ActionExecutor
from verification_engine import VerificationEngine, GoalVerifier
from model_manager import ModelManager
from state_engine import StateEngine
from ocr_processor import OcrProcessor

class TestStage5Adaptive(unittest.TestCase):
    def setUp(self):
        self.temp_db_fd, self.temp_db_path = tempfile.mkstemp(suffix=".db")
        self.db = DatabaseManager(self.temp_db_path)
        self.config = ConfigManager(self.db)
        self.governor = ResourceGovernor(self.db, self.config)
        self.device = DeviceManager(self.db)
        self.terminal = TerminalExecutor(self.db)
        self.ocr = OcrProcessor(self.db, self.config)
        self.screen = ScreenObserver(self.db, self.config, self.ocr)
        self.executor = ActionExecutor(self.db, self.config, self.screen)
        self.capabilities = CapabilityRegistry(
            db=self.db,
            terminal_executor=self.terminal,
            action_executor=self.executor,
            screen_observer=self.screen
        )
        self.lifecycle = ComponentLifecycleManager(self.db, self.config)
        self.model = ModelManager(self.db, self.config)
        self.orchestrator = AdaptiveOrchestrator(
            db=self.db,
            config=self.config,
            resource_governor=self.governor,
            lifecycle_manager=self.lifecycle,
            device_manager=self.device,
            model_manager=self.model
        )
        self.planner = MultiStepPlanner(capabilities=self.capabilities)
        self.stt = STTManager(self.db, self.config, lifecycle_manager=self.lifecycle)

    def tearDown(self):
        try:
            self.db.close()
            os.close(self.temp_db_fd)
            if os.path.exists(self.temp_db_path):
                os.remove(self.temp_db_path)
        except Exception:
            pass

    # =========================================================================
    # 1. Capability Registry Tests
    # =========================================================================
    def test_capability_registry_count_and_categories(self):
        count = self.capabilities.count()
        self.assertGreaterEqual(count, 100, f"Expected at least 100 capabilities, found {count}")
        categories = set(c["category"] for c in self.capabilities.list_capabilities())
        self.assertIn("Application Management", categories)
        self.assertIn("File System", categories)
        self.assertIn("Developer & Git", categories)
        self.assertIn("Project Operations", categories)
        self.assertIn("Terminal & Shell", categories)
        self.assertIn("System & Settings", categories)
        self.assertIn("GUI Automation", categories)
        self.assertIn("Browser & Web", categories)
        self.assertIn("Inspection & Search", categories)

    def test_capability_filesystem_read_write(self):
        with tempfile.NamedTemporaryFile(mode="w", delete=False) as f:
            test_path = f.name

        try:
            # Write via capability
            write_res = self.capabilities.execute("fs.write_file", {
                "file_path": test_path,
                "content": "Hello Panther Stage 5"
            })
            self.assertTrue(write_res.get("success"), write_res.get("error"))

            # Read via capability
            read_res = self.capabilities.execute("fs.read_file", {"file_path": test_path})
            self.assertTrue(read_res.get("success"), read_res.get("error"))
            self.assertIn("Hello Panther Stage 5", read_res.get("content", ""))

            # Exists capability
            exists_res = self.capabilities.execute("fs.file_exists", {"file_path": test_path})
            self.assertTrue(exists_res.get("exists"))
        finally:
            if os.path.exists(test_path):
                os.remove(test_path)

    def test_capability_system_diagnostics(self):
        info_res = self.capabilities.execute("sys.get_info")
        self.assertTrue(info_res.get("success"))
        self.assertIn("platform", info_res)

        ram_res = self.capabilities.execute("sys.get_ram_usage")
        self.assertTrue(ram_res.get("success"))
        self.assertIn("total_mb", ram_res)

    # =========================================================================
    # 2. Terminal Executor Tests
    # =========================================================================
    def test_terminal_executor_rejects_destructive_commands(self):
        destructive = [
            "rm -rf /",
            "rm -rf /*",
            "format c:",
            "del /s /q c:\\",
            "shutdown /s",
            "init 0"
        ]
        for cmd in destructive:
            res = self.terminal.execute_command(cmd)
            self.assertFalse(res.get("success"))
            self.assertIn("rejected", res.get("stderr", "").lower())

    def test_terminal_executor_rejects_interactive_programs(self):
        interactive = ["vim file.txt", "nano script.py", "top", "less log.txt"]
        for cmd in interactive:
            res = self.terminal.execute_command(cmd)
            self.assertFalse(res.get("success"))
            self.assertIn("interactive", res.get("stderr", "").lower())

    def test_terminal_executor_safe_execution(self):
        res = self.terminal.execute_command("echo PantherStage5")
        self.assertTrue(res.get("success"))
        self.assertEqual(res.get("exit_code"), 0)
        self.assertIn("PantherStage5", res.get("stdout", ""))

    def test_terminal_executor_output_bounds(self):
        # Generate command output exceeding limit
        res = self.terminal.execute_command("python3 -c \"print('A' * 70000)\"")
        self.assertTrue(res.get("success"))
        self.assertLessEqual(len(res.get("stdout", "")), 55000)
        self.assertIn("TRUNCATED", res.get("stdout", ""))

    # =========================================================================
    # 3. Component Lifecycle Manager Tests
    # =========================================================================
    def test_component_lifecycle_states(self):
        unloaded = []
        def on_unload():
            unloaded.append(True)

        self.lifecycle.register_component(
            "test_comp",
            category="test",
            estimated_ram_mb=250,
            idle_timeout_seconds=0.1,
            unload_hook=on_unload
        )

        status = self.lifecycle.get_lifecycle_status()
        self.assertIn("test_comp", status["components"])
        self.assertEqual(status["components"]["test_comp"]["state"], ComponentState.AVAILABLE.value)

        # Activate
        self.lifecycle.activate_component("test_comp")
        status = self.lifecycle.get_lifecycle_status()
        self.assertEqual(status["components"]["test_comp"]["state"], ComponentState.ACTIVE.value)

        # Deactivate
        self.lifecycle.deactivate_component("test_comp")
        status = self.lifecycle.get_lifecycle_status()
        self.assertEqual(status["components"]["test_comp"]["state"], ComponentState.IDLE.value)

        # Idle timeout check
        time.sleep(0.15)
        reclaimed = self.lifecycle.check_idle_timeouts()
        self.assertEqual(reclaimed, 250)
        self.assertTrue(len(unloaded) > 0)
        status = self.lifecycle.get_lifecycle_status()
        self.assertEqual(status["components"]["test_comp"]["state"], ComponentState.RELEASED.value)

    def test_component_emergency_unload(self):
        self.lifecycle.activate_component("stt")
        self.lifecycle.activate_component("ocr")
        reclaimed = self.lifecycle.force_emergency_unload(keep_essential="llm")
        self.assertGreater(reclaimed, 0)

    # =========================================================================
    # 4. Adaptive Orchestrator Tests
    # =========================================================================
    def test_adaptive_orchestrator_normal_policy(self):
        policy = self.orchestrator.evaluate_adaptive_policy(force=True)
        self.assertIn("active_model", policy)
        self.assertIn("downscale_factor", policy)
        self.assertIn("context_token_budget", policy)
        self.assertTrue(policy.get("prefer_deterministic_tools"))

    def test_adaptive_orchestrator_screen_downscaling(self):
        self.screen.set_downscale_factor(0.5)
        self.assertEqual(self.screen.get_downscale_factor(), 0.5)
        self.screen.set_downscale_factor(1.0)
        self.assertEqual(self.screen.get_downscale_factor(), 1.0)

    # =========================================================================
    # 5. Multi-Step Task Planner Tests
    # =========================================================================
    def test_planner_github_repository_decomposition(self):
        plan = self.planner.create_plan_for_goal("https://github.com/example/my-project.git clone and setup")
        self.assertEqual(plan.goal, "https://github.com/example/my-project.git clone and setup")
        self.assertGreaterEqual(len(plan.phases), 2)
        phase_names = [p.name for p in plan.phases]
        self.assertIn("Acquisition", phase_names)

        # First subgoal should prefer git.clone
        first_sg = plan.get_current_subgoal()
        self.assertIsNotNone(first_sg)
        self.assertEqual(first_sg.preferred_capability, "git.clone")

        # Advance plan
        has_more = plan.advance(True, {"success": True})
        self.assertTrue(has_more)
        self.assertEqual(plan.current_subgoal_idx, 1)

    def test_planner_tool_selection_intelligence(self):
        sg = Subgoal("clone", "Clone git repository", "git.clone")
        mechanism, tool_name, params = self.planner.select_best_tool(sg)
        self.assertEqual(mechanism, "CAPABILITY")
        self.assertEqual(tool_name, "git.clone")

        # Fallback to GUI action when no capability
        sg_gui = Subgoal("click_button", "Click submit button", None)
        mechanism2, tool_name2, params2 = self.planner.select_best_tool(sg_gui)
        self.assertEqual(mechanism2, "GUI_ACTION")

    def test_planner_context_pruning(self):
        history = [{"turn": i, "data": f"turn_{i}"} for i in range(15)]
        pruned = self.planner.prune_context(history, max_turns=5)
        self.assertEqual(len(pruned), 6)  # Initial turn + 5 recent turns
        self.assertEqual(pruned[0]["turn"], 0)
        self.assertEqual(pruned[-1]["turn"], 14)

    # =========================================================================
    # 6. STT Manager Tests
    # =========================================================================
    def test_stt_manager_lifecycle(self):
        status = self.stt.get_status()
        self.assertEqual(status["state"], "IDLE")
        self.assertFalse(status["is_recording"])

        start_res = self.stt.start_recording()
        self.assertTrue(start_res["success"])
        self.assertTrue(self.stt.is_recording)

        # Append PCM mock bytes
        self.stt.append_audio_chunk(b"\x00" * 800)
        stop_res = self.stt.stop_recording()
        self.assertTrue(stop_res["success"])
        self.assertIn("text", stop_res)
        self.assertGreater(stop_res["confidence"], 0.8)
        self.assertFalse(self.stt.is_recording)

    # =========================================================================
    # 7. End-to-End Autonomous Multi-Step Execution with Controller
    # =========================================================================
    def test_controller_autonomous_capability_execution(self):
        state_engine = StateEngine(self.db)
        verification = VerificationEngine(self.db)
        goal_verifier = GoalVerifier(self.db)

        controller = AgentController(
            db=self.db,
            config=self.config,
            resource_governor=self.governor,
            screen_observer=self.screen,
            action_executor=self.executor,
            verification_engine=verification,
            goal_verifier=goal_verifier,
            model_manager=self.model,
            state_engine=state_engine,
            capability_registry=self.capabilities,
            multistep_planner=self.planner,
            adaptive_orchestrator=self.orchestrator,
            lifecycle_manager=self.lifecycle,
            terminal_executor=self.terminal,
            stt_manager=self.stt
        )

        res = controller.start_task("Inspect active desktop workspace")
        self.assertTrue(res.get("success"))
        task_id = res["task_id"]

        # Wait for task completion or max 4 seconds
        start_time = time.time()
        while time.time() - start_time < 4.0:
            status = controller.get_current_status()
            if status["state"] in (AgentState.COMPLETE, AgentState.FAILED):
                break
            time.sleep(0.2)

        final_status = controller.get_current_status()
        self.assertIn(final_status["state"], (AgentState.COMPLETE, AgentState.IDLE, AgentState.OBSERVE))

if __name__ == "__main__":
    unittest.main()
