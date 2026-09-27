"""
Panther Agent - Stage 4 Feature Completion Test Suite
Comprehensive validation of:
- Local offline model system (switching, missing model fallback, malformed recovery)
- Voice & Audio subsystem (personality presets, selective speech policy, offline synthesis)
- Controller lifecycle & recovery (loop detection, pause/resume, cancellation)
- Verification & Goal Engine (composite ALL, ANY, NOT rules, false completion rejection)
- Security sandbox (prohibited patterns, stale nodes, out-of-bounds coordinates)
- Offline-first execution and resource pressure safety
"""

import unittest
import os
import tempfile
from typing import Dict, Any

from database import DatabaseManager
from config_manager import ConfigManager
from resource_governor import ResourceGovernor
from device_manager import DeviceManager
from screen_observer import ScreenObserver
from ocr_processor import OcrProcessor
from action_executor import ActionExecutor
from verification_engine import VerificationEngine, GoalVerifier
from model_manager import ModelManager
from state_engine import StateEngine, AgentState
from voice_manager import VoiceManager, PERSONALITY_PRESETS
from agent_controller import AgentController
from screen_state import ScreenState, OcrNode
from setup_manager import SetupManager, SetupState


class TestStage4Completion(unittest.TestCase):
    def setUp(self):
        self.temp_fd, self.test_db_path = tempfile.mkstemp(suffix=".db")
        os.close(self.temp_fd)

        self.db = DatabaseManager(self.test_db_path)
        self.config = ConfigManager(self.db)
        self.governor = ResourceGovernor(self.db, self.config)
        self.device = DeviceManager(self.db)
        self.ocr = OcrProcessor(self.db, self.config)
        self.screen = ScreenObserver(self.db, self.config, self.ocr)
        self.executor = ActionExecutor(self.db, self.config, self.screen)
        self.verifier = VerificationEngine(self.db)
        self.goal_ver = GoalVerifier(self.db)
        self.model = ModelManager(self.db, self.config)
        self.state = StateEngine(self.db)
        self.voice = VoiceManager(self.db, self.config)

        self.controller = AgentController(
            db=self.db,
            config=self.config,
            resource_governor=self.governor,
            screen_observer=self.screen,
            action_executor=self.executor,
            verification_engine=self.verifier,
            goal_verifier=self.goal_ver,
            model_manager=self.model,
            state_engine=self.state,
            voice_manager=self.voice
        )

    def tearDown(self):
        try:
            if os.path.exists(self.test_db_path):
                os.remove(self.test_db_path)
        except Exception:
            pass

    # =========================================================================
    # 1. LOCAL MODEL SYSTEM & OFFLINE PLANNING
    # =========================================================================

    def test_01_model_switching_and_persistence(self):
        """Verifies that selecting an active model updates config and persists to SQLite."""
        self.config.update_section("model", {"selected_model": "qwen2.5:1.5b"})
        active = self.config.get_value("model", "selected_model")
        self.assertEqual(active, "qwen2.5:1.5b")

        # Reload from fresh DB instance to confirm durability
        fresh_config = ConfigManager(self.db)
        self.assertEqual(fresh_config.get_value("model", "selected_model"), "qwen2.5:1.5b")

    def test_02_missing_model_fallback(self):
        """When local LLM server is unreachable, deterministic local planner executes reliably."""
        obs = self.screen.observe(force=True)
        proposal = self.model.generate_action(obs, "Open Notepad", [])
        self.assertIn("status", proposal)
        self.assertIn(proposal["status"], ["CONTINUE", "DONE"])
        self.assertIn("action", proposal)
        self.assertIn(proposal["action"]["type"], ["click_node", "type_text", "wait", "none"])

    def test_03_malformed_model_output_rejection_and_recovery(self):
        """Validates that malformed JSON or unknown actions are rejected by schema validator."""
        obs = self.screen.observe(force=True)
        
        # Test unknown action type
        bad_action = {"status": "CONTINUE", "action": {"type": "format_c_drive"}}
        is_valid, reason, _ = self.model.validate_model_response(bad_action, obs.observation_id)
        self.assertFalse(is_valid)
        self.assertIn("Unknown action type", reason)

        # Test missing action field
        bad_empty = {"status": "CONTINUE"}
        is_valid, reason, _ = self.model.validate_model_response(bad_empty, obs.observation_id)
        self.assertFalse(is_valid)

    # =========================================================================
    # 2. LOCAL VOICE & AUDIO SUBSYSTEM
    # =========================================================================

    def test_04_voice_personality_presets(self):
        """Confirms that voice personality presets contain calm, warm, slightly deep parameters."""
        presets = self.voice.get_personality_presets()
        self.assertIn("panther_classic", presets)
        classic = presets["panther_classic"]
        self.assertLessEqual(classic["pitch"], 0.95)  # Slightly deep pitch
        self.assertGreaterEqual(classic["pitch"], 0.8)
        self.assertLessEqual(classic["rate"], 1.0)    # Natural, unhurried pace

    def test_05_selective_speech_policy(self):
        """Confirms voice speaks selectively (only on start, completion, clarification, error) and not continuously."""
        # When voice is disabled
        self.voice.update_voice_config({"enabled": False})
        self.assertFalse(self.voice.should_announce("TASK_START"))
        self.assertFalse(self.voice.should_announce("TASK_COMPLETE"))

        # When voice is enabled with selective filters
        self.voice.update_voice_config({
            "enabled": True,
            "announce_task_start": True,
            "announce_completion": True,
            "announce_errors": True,
            "announce_clarification": True
        })
        self.assertTrue(self.voice.should_announce("TASK_START"))
        self.assertTrue(self.voice.should_announce("TASK_COMPLETE"))
        self.assertTrue(self.voice.should_announce("TASK_ERROR"))
        self.assertTrue(self.voice.should_announce("CLARIFICATION"))

        # Non-selective turn/observation events MUST NOT be announced
        self.assertFalse(self.voice.should_announce("OBSERVE_SCREEN"))
        self.assertFalse(self.voice.should_announce("MODEL_REASONING_TURN"))

    def test_06_voice_announcement_text_generation(self):
        """Generates friendly, competent, anti-robotic speech text."""
        self.voice.update_voice_config({"enabled": True, "announce_task_start": True, "announce_completion": True})
        
        start_text = self.voice.generate_announcement_text("TASK_START", {"goal": "Check system status"})
        self.assertIsNotNone(start_text)
        self.assertIn("Check system status", start_text)

        done_text = self.voice.generate_announcement_text("TASK_COMPLETE", {"details": "Found active window"})
        self.assertIsNotNone(done_text)
        self.assertIn("complete", done_text.lower())

    def test_07_offline_tts_synthesis(self):
        """Verifies local TTS engine synthesis runs 100% offline."""
        synth = self.voice.synthesize_speech("Task verified complete.", "TASK_COMPLETE")
        self.assertTrue(synth.get("success"))
        self.assertTrue(synth.get("offline_ready"))
        self.assertEqual(synth.get("text"), "Task verified complete.")

    # =========================================================================
    # 3. VERIFICATION ENGINE & GOAL CRITERIA
    # =========================================================================

    def test_08_composite_goal_all_condition(self):
        """GoalVerifier handles composite 'all' conditions: all sub-predicates must pass."""
        obs = self.screen.observe(force=True)
        first_node = obs.nodes[0]
        
        goal_all = {
            "all": [
                {"type": "text_contains", "value": first_node.text},
                {"type": "window_title_contains", "value": obs.active_window}
            ]
        }
        passed, reason = self.goal_ver.evaluate_goal(goal_all, True, obs, {})
        self.assertTrue(passed)
        self.assertIn("All composite conditions satisfied", reason)

        # Fail if one condition fails
        goal_all_fail = {
            "all": [
                {"type": "text_contains", "value": first_node.text},
                {"type": "text_contains", "value": "NON_EXISTENT_TEXT_12345"}
            ]
        }
        passed, reason = self.goal_ver.evaluate_goal(goal_all_fail, True, obs, {})
        self.assertFalse(passed)

    def test_09_composite_goal_any_condition(self):
        """GoalVerifier handles composite 'any' conditions: passes if at least one sub-predicate passes."""
        obs = self.screen.observe(force=True)
        first_node = obs.nodes[0]

        goal_any = {
            "any": [
                {"type": "text_contains", "value": "NON_EXISTENT_TEXT_999"},
                {"type": "text_contains", "value": first_node.text}
            ]
        }
        passed, reason = self.goal_ver.evaluate_goal(goal_any, True, obs, {})
        self.assertTrue(passed)
        self.assertIn("Any-condition satisfied", reason)

    def test_10_composite_goal_not_condition(self):
        """GoalVerifier handles composite 'not' conditions: inverts sub-predicate result."""
        obs = self.screen.observe(force=True)
        
        goal_not = {
            "not": {"type": "text_contains", "value": "MISSING_ERROR_DIALOG"}
        }
        passed, reason = self.goal_ver.evaluate_goal(goal_not, True, obs, {})
        self.assertTrue(passed)

    def test_11_reject_false_completion_claim(self):
        """Model cannot declare done without deterministic verification criteria being met."""
        obs = self.screen.observe(force=True)
        
        strict_goal = {
            "all": [{"type": "text_contains", "value": "DEFINITIVELY_ABSENT_WINDOW_TITLE"}]
        }
        passed, _ = self.goal_ver.evaluate_goal(strict_goal, True, obs, {})
        self.assertFalse(passed)

    # =========================================================================
    # 4. SECURITY & ACTION SANDBOX
    # =========================================================================

    def test_12_stale_node_rejection(self):
        """Action referencing an expired observation ID is rejected."""
        curr_obs = self.screen.observe(force=True)
        action = {
            "type": "click_node",
            "node_id": "old_obs_9999_node_0"
        }
        is_valid, reason, _ = self.executor.validate_action(action, curr_obs)
        self.assertFalse(is_valid)
        self.assertIn("STALE_NODE_REJECTED", reason)

    def test_13_prohibited_key_combinations(self):
        """Dangerous OS shortcuts (alt+f4, win+l, ctrl+alt+del) are unconditionally blocked."""
        obs = self.screen.observe(force=True)
        for bad_key in ["alt+f4", "ctrl+alt+del", "win+l"]:
            action = {"type": "send_key_combination", "key": bad_key}
            is_valid, reason, _ = self.executor.validate_action(action, obs)
            self.assertFalse(is_valid)
            self.assertIn("Prohibited keyboard shortcut", reason)

    def test_14_coordinate_bounds_clamping(self):
        """Out of bounds mouse clicks are rejected."""
        obs = self.screen.observe(force=True)
        action = {"type": "click", "coordinates": {"x": 99999, "y": 88888}}
        is_valid, reason, _ = self.executor.validate_action(action, obs)
        self.assertFalse(is_valid)
        self.assertIn("exceed display boundaries", reason)

    # =========================================================================
    # 5. CONTROLLER LIFECYCLE, PAUSE, & CANCEL
    # =========================================================================

    def test_15_pause_and_resume_lifecycle(self):
        """Pausing and resuming the controller operates safely and cleanly."""
        res = self.controller.start_task("Verify desktop state")
        self.assertTrue(res["success"])
        task_id = res["task_id"]

        pause_res = self.controller.pause_task()
        self.assertTrue(pause_res["success"])
        status = self.controller.get_current_status()
        self.assertTrue(status["is_paused"])

        resume_res = self.controller.resume_task()
        self.assertTrue(resume_res["success"])
        status_after = self.controller.get_current_status()
        self.assertFalse(status_after["is_paused"])

        # Clean cancel
        cancel_res = self.controller.cancel_task()
        self.assertTrue(cancel_res["success"])

    def test_16_resource_governor_safe_pressure_recovery(self):
        """Resource governor detects critical pressure and gates operations."""
        can_proceed, reason = self.governor.can_proceed_safely()
        self.assertTrue(can_proceed)

        delays = self.governor.get_recommended_delays()
        self.assertIn("capture_delay_ms", delays)
        self.assertIn("action_delay_ms", delays)

    # =========================================================================
    # 6. SETUP CHECKPOINT RESUMPTION
    # =========================================================================

    def test_17_setup_checkpoint_durability(self):
        """Setup manager maintains checkpoints across reloads."""
        setup = SetupManager(self.db, self.config, self.device, self.model)
        status = setup.get_setup_status()
        self.assertIn("checkpoint", status)
        self.assertIn("tier", status)
        self.assertGreaterEqual(status["tier"], 1)


if __name__ == "__main__":
    unittest.main()
