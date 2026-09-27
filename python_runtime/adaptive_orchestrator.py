"""
Panther Agent - Adaptive Hardware Orchestrator & Resource Governor 2.0 (Stage 5)
Orchestrates hardware-aware execution adaptation:
- Evaluates available RAM, CPU load, and hardware capabilities
- Dynamically selects optimal model (Escalation / Downgrade)
- Adjusts observation resolution scale (1.0x -> 0.75x -> 0.5x)
- Regulates OCR frequency and context token budgeting
- Automatically unloads idle components on memory pressure
- Seamlessly falls back to deterministic capability tools when LLM is unavailable
"""

import os
import sys
import time
import logging
from typing import Dict, Any, Tuple, Optional, List
from resource_governor import ResourcePressure, ResourceGovernor
from component_lifecycle import ComponentLifecycleManager, ComponentState

logger = logging.getLogger("panther.orchestrator")

class AdaptiveOrchestrator:
    def __init__(
        self,
        db=None,
        config=None,
        resource_governor: Optional[ResourceGovernor] = None,
        lifecycle_manager: Optional[ComponentLifecycleManager] = None,
        device_manager=None,
        model_manager=None
    ):
        self.db = db
        self.config = config
        self.governor = resource_governor
        self.lifecycle = lifecycle_manager
        self.device = device_manager
        self.model_manager = model_manager
        self._last_adaptation_time: float = 0
        self._cached_policy: Optional[Dict[str, Any]] = None

    def evaluate_adaptive_policy(self, task_complexity: str = "normal", force: bool = False) -> Dict[str, Any]:
        """
        Evaluates real-time system metrics and derives the active execution policy:
        - Active model recommendation (escalation vs downgrade)
        - Observation downscale factor (1.0, 0.75, 0.5)
        - Context token limit (1024, 2048, 4096)
        - Sequential vs parallel tool execution preference
        - OCR sampling interval
        """
        now = time.time()
        if not force and self._cached_policy and (now - self._last_adaptation_time < 2.0):
            return self._cached_policy

        metrics = self.governor.sample_metrics() if self.governor else {
            "total_ram_mb": 4096,
            "available_ram_mb": 3200,
            "ram_used_percent": 21.0,
            "cpu_percent": 15.0,
            "system_pressure": ResourcePressure.NORMAL
        }

        avail_ram = metrics.get("available_ram_mb", 3200)
        total_ram = metrics.get("total_ram_mb", 4096)
        cpu_load = metrics.get("cpu_percent", 15.0)
        pressure = metrics.get("system_pressure", ResourcePressure.NORMAL)

        # 1. Determine Model Policy (Escalation / Downgrade)
        # Baseline model from config
        configured_model = "llama3.2:1b"
        if self.config:
            configured_model = self.config.get_value("model", "selected_model", "llama3.2:1b")

        active_model = configured_model
        model_action = "MAINTAIN"

        # Memory pressure triggers downgrade
        if pressure in (ResourcePressure.HIGH, ResourcePressure.CRITICAL) or avail_ram < 1400:
            if "3b" in active_model or "7b" in active_model or "8b" in active_model:
                active_model = "llama3.2:1b"
                model_action = "DOWNGRADED_FOR_MEMORY"
                logger.warning("Adaptive Governor: Downgraded model to %s due to low available RAM (%d MB)", active_model, avail_ram)

            # Trigger emergency component unloading
            if self.lifecycle:
                reclaimed = self.lifecycle.force_emergency_unload(keep_essential="llm")
                if reclaimed > 0:
                    logger.info("Adaptive Governor reclaimed %d MB memory", reclaimed)

        # Complex task on high-capacity system allows escalation
        elif task_complexity == "complex" and avail_ram > 6000 and total_ram >= 14000:
            if "1b" in active_model or "1.5b" in active_model:
                active_model = "qwen2.5:3b"
                model_action = "ESCALATED_FOR_COMPLEXITY"

        # 2. Context Token Budgeting
        if avail_ram < 1800 or total_ram <= 6144:
            context_tokens = 1024  # Tight budget for 4-6GB machines
        elif avail_ram < 4000:
            context_tokens = 2048  # Balanced
        else:
            context_tokens = 4096  # High context on performance machines

        # 3. Vision & Observation Resolution
        if pressure in (ResourcePressure.HIGH, ResourcePressure.CRITICAL) or total_ram <= 4096:
            downscale_factor = 0.5  # 50% scale
            ocr_interval_turns = 2  # Skip full OCR every other turn if no major diff
        elif total_ram <= 8192:
            downscale_factor = 0.75  # 75% scale
            ocr_interval_turns = 1
        else:
            downscale_factor = 1.0   # 100% native
            ocr_interval_turns = 1

        policy = {
            "active_model": active_model,
            "configured_model": configured_model,
            "model_action": model_action,
            "context_token_budget": context_tokens,
            "downscale_factor": downscale_factor,
            "ocr_interval_turns": ocr_interval_turns,
            "prefer_deterministic_tools": True,  # Always prefer direct capabilities over GUI clicks
            "allow_concurrent_prep": total_ram >= 12000 and cpu_load < 60.0,
            "system_pressure": pressure,
            "available_ram_mb": avail_ram,
            "timestamp": now
        }

        self._cached_policy = policy
        self._last_adaptation_time = now
        return policy

    def get_hardware_profile(self) -> Dict[str, Any]:
        """Returns authentic hardware profile and assigned tier."""
        if self.device:
            return self.device.get_profile()
        return {
            "tier": 1,
            "tier_name": "Tier 1: Minimal (4-6 GB RAM)",
            "meets_minimum_requirements": True
        }
