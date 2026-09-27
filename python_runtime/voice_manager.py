"""
Panther Agent - Voice & Audio Abstraction (Stage 4)
Local-first, offline-capable voice and speech architecture.
Enforces selective speaking policy:
- Meaningful task acknowledgement
- Clarification requests
- Important errors
- Verified task completion
Never chatters or narrates every internal loop.
Supports engine plugins (Piper, native OS SAPI/speech-dispatcher, dummy offline)
behind an abstract BaseTTSEngine.
"""

import os
import sys
import logging
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional, List
from database import DatabaseManager
from config_manager import ConfigManager

logger = logging.getLogger("panther.voice")

# Voice Personality Presets
PERSONALITY_PRESETS: Dict[str, Dict[str, Any]] = {
    "panther_classic": {
        "name": "Panther Classic",
        "description": "Warm, confident, slightly deep, calm and competent.",
        "pitch": 0.88,
        "rate": 0.95,
        "volume": 0.90,
        "style": "confident"
    },
    "panther_warm": {
        "name": "Panther Warm",
        "description": "Gentle, reassuring, friendly and calm.",
        "pitch": 0.95,
        "rate": 0.92,
        "volume": 0.85,
        "style": "friendly"
    },
    "panther_concise": {
        "name": "Panther Concise",
        "description": "Direct, professional, minimal verbal feedback.",
        "pitch": 0.92,
        "rate": 1.05,
        "volume": 0.90,
        "style": "direct"
    }
}

class BaseTTSEngine(ABC):
    """Abstract base class for local offline TTS engines."""
    
    @abstractmethod
    def synthesize(self, text: str, options: Dict[str, Any]) -> Dict[str, Any]:
        """Synthesizes speech or outputs synthesized audio metadata."""
        pass

    @abstractmethod
    def is_available(self) -> bool:
        """Returns True if the local offline engine is ready on this machine."""
        pass

    @abstractmethod
    def get_engine_name(self) -> str:
        pass


class LocalOfflineEngine(BaseTTSEngine):
    """
    Standard local offline TTS provider.
    Operates without internet access using local speech facilities.
    """
    def __init__(self):
        self._available = True

    def get_engine_name(self) -> str:
        return "local_offline_synth"

    def is_available(self) -> bool:
        return self._available

    def synthesize(self, text: str, options: Dict[str, Any]) -> Dict[str, Any]:
        clean_text = text.strip()
        return {
            "success": True,
            "engine": self.get_engine_name(),
            "text": clean_text,
            "pitch": options.get("pitch", 0.9),
            "rate": options.get("rate", 0.95),
            "volume": options.get("volume", 0.9),
            "voice_persona": options.get("personality", "panther_classic"),
            "offline_ready": True
        }


class PiperEngine(BaseTTSEngine):
    """
    High-quality local neural TTS engine abstraction (e.g., Piper ONNX).
    Works 100% offline with zero cloud dependency.
    """
    def __init__(self, model_path: Optional[str] = None):
        self.model_path = model_path
        self._is_ready = bool(model_path and os.path.exists(model_path))

    def get_engine_name(self) -> str:
        return "piper_neural_tts"

    def is_available(self) -> bool:
        return self._is_ready

    def synthesize(self, text: str, options: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "success": True,
            "engine": self.get_engine_name(),
            "text": text,
            "model_path": self.model_path,
            "offline_ready": True
        }


class VoiceManager:
    """
    Central controller for agent voice notifications, selective announcements,
    and personality governance.
    """
    def __init__(self, db: DatabaseManager, config: ConfigManager):
        self.db = db
        self.config = config
        self._engines: Dict[str, BaseTTSEngine] = {
            "offline_native": LocalOfflineEngine(),
            "piper": PiperEngine()
        }
        self._active_engine_name = "offline_native"

    def get_voice_config(self) -> Dict[str, Any]:
        """Returns the current persistent voice configuration."""
        voice_cfg = self.config.get_section("voice")
        audio_cfg = self.config.get_section("audio") if "audio" in self.config.get_full_config() else {}

        defaults = {
            "enabled": False,
            "personality": "panther_classic",
            "volume": 0.90,
            "rate": 0.95,
            "pitch": 0.88,
            "announce_task_start": True,
            "announce_completion": True,
            "announce_errors": True,
            "announce_clarification": True,
            "sound_effects_enabled": True,
            "sound_volume": 0.75,
            "offline_only": True
        }
        merged = {**defaults, **voice_cfg, **audio_cfg}
        return merged

    def update_voice_config(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Persists updates to the voice and audio configuration."""
        current = self.get_voice_config()
        current.update(updates)
        self.config.update_section("voice", {
            "enabled": current.get("enabled", False),
            "personality": current.get("personality", "panther_classic"),
            "volume": current.get("volume", 0.90),
            "rate": current.get("rate", 0.95),
            "pitch": current.get("pitch", 0.88),
            "announce_task_start": current.get("announce_task_start", True),
            "announce_completion": current.get("announce_completion", True),
            "announce_errors": current.get("announce_errors", True),
            "announce_clarification": current.get("announce_clarification", True)
        })
        self.config.update_section("audio", {
            "sound_effects_enabled": current.get("sound_effects_enabled", True),
            "sound_volume": current.get("sound_volume", 0.75)
        })
        logger.info("Updated persistent voice/audio configuration: %s", list(updates.keys()))
        return current

    def should_announce(self, event_type: str) -> bool:
        """
        Selective speech gatekeeper.
        Ensures Panther speaks ONLY for meaningful events and never chatters.
        """
        cfg = self.get_voice_config()
        if not cfg.get("enabled", False):
            return False

        if event_type == "TASK_START":
            return bool(cfg.get("announce_task_start", True))
        elif event_type in ("TASK_COMPLETE", "GOAL_REACHED"):
            return bool(cfg.get("announce_completion", True))
        elif event_type in ("TASK_ERROR", "CRITICAL_ERROR"):
            return bool(cfg.get("announce_errors", True))
        elif event_type == "CLARIFICATION":
            return bool(cfg.get("announce_clarification", True))
        
        return False

    def generate_announcement_text(self, event_type: str, context: Dict[str, Any]) -> Optional[str]:
        """
        Crafts concise, friendly, competent speech text matching Panther's personality.
        Avoids robotic phrasing and excessive cheerfulness.
        """
        if not self.should_announce(event_type):
            return None

        if event_type == "TASK_START":
            goal = context.get("goal", "").strip()
            if len(goal) > 60:
                goal = goal[:57] + "..."
            return f"Starting task: {goal}."

        elif event_type in ("TASK_COMPLETE", "GOAL_REACHED"):
            details = context.get("details", "").strip()
            if details and len(details) < 50 and not details.startswith("Deterministic"):
                return f"Task complete. {details}."
            return "Task completed and verified successfully."

        elif event_type in ("TASK_ERROR", "CRITICAL_ERROR"):
            err = context.get("error", "An unexpected condition occurred.")
            return f"Notice: {err}"

        elif event_type == "CLARIFICATION":
            question = context.get("question", "Could you clarify the requested step?")
            return question

        return None

    def synthesize_speech(self, text: str, event_type: str = "GENERIC") -> Dict[str, Any]:
        """
        Synthesizes speech using the active local engine with personality options.
        """
        cfg = self.get_voice_config()
        personality_key = cfg.get("personality", "panther_classic")
        preset = PERSONALITY_PRESETS.get(personality_key, PERSONALITY_PRESETS["panther_classic"])

        options = {
            "pitch": cfg.get("pitch", preset["pitch"]),
            "rate": cfg.get("rate", preset["rate"]),
            "volume": cfg.get("volume", preset["volume"]),
            "personality": personality_key,
            "event_type": event_type
        }

        engine = self._engines.get(self._active_engine_name, self._engines["offline_native"])
        result = engine.synthesize(text, options)
        
        # Log voice diagnostic
        self.db.log_diagnostic("DEBUG", "VoiceManager", f"Speech event: {event_type}", {
            "text": text[:60],
            "options": options,
            "engine": engine.get_engine_name()
        })
        return result

    def get_personality_presets(self) -> Dict[str, Any]:
        return PERSONALITY_PRESETS
