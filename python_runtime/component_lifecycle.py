"""
Panther Agent - Component Lifecycle Manager (Stage 5)
Resource-aware component lifecycle controller for weak & low-RAM machines.
Enforces: UNAVAILABLE -> AVAILABLE -> LOADING -> ACTIVE -> IDLE -> UNLOADING -> RELEASED.
Automatically unloads idle models, STT, TTS, OCR, and vision buffers to conserve host memory.
"""

import time
import logging
import threading
from enum import Enum
from typing import Dict, Any, Optional, Callable

logger = logging.getLogger("panther.lifecycle")

class ComponentState(str, Enum):
    UNAVAILABLE = "UNAVAILABLE"
    AVAILABLE = "AVAILABLE"
    LOADING = "LOADING"
    ACTIVE = "ACTIVE"
    IDLE = "IDLE"
    UNLOADING = "UNLOADING"
    RELEASED = "RELEASED"

class ManagedComponent:
    def __init__(
        self,
        name: str,
        category: str,
        estimated_ram_mb: int,
        idle_timeout_seconds: float = 60.0,
        unload_hook: Optional[Callable[[], Any]] = None,
        load_hook: Optional[Callable[[], Any]] = None,
    ):
        self.name = name
        self.category = category
        self.estimated_ram_mb = estimated_ram_mb
        self.idle_timeout_seconds = idle_timeout_seconds
        self.unload_hook = unload_hook
        self.load_hook = load_hook
        self.state = ComponentState.AVAILABLE
        self.last_active_time = time.time()
        self.usage_count = 0
        self.error: Optional[str] = None

    def mark_active(self):
        self.state = ComponentState.ACTIVE
        self.last_active_time = time.time()
        self.usage_count += 1
        self.error = None

    def mark_idle(self):
        if self.state == ComponentState.ACTIVE:
            self.state = ComponentState.IDLE
            self.last_active_time = time.time()

    def unload(self) -> bool:
        if self.state in (ComponentState.RELEASED, ComponentState.UNAVAILABLE):
            return True
        self.state = ComponentState.UNLOADING
        try:
            if self.unload_hook:
                self.unload_hook()
            self.state = ComponentState.RELEASED
            logger.info("Component '%s' unloaded (%d MB reclaimed)", self.name, self.estimated_ram_mb)
            return True
        except Exception as e:
            self.state = ComponentState.IDLE
            self.error = str(e)
            logger.warning("Failed to unload component '%s': %s", self.name, e)
            return False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "category": self.category,
            "state": self.state.value,
            "estimated_ram_mb": self.estimated_ram_mb,
            "idle_timeout_seconds": self.idle_timeout_seconds,
            "seconds_since_active": round(time.time() - self.last_active_time, 1),
            "usage_count": self.usage_count,
            "error": self.error
        }

class ComponentLifecycleManager:
    """
    Manages resident components to prevent low-end system memory starvation.
    Coordinates on-demand loading, sequential preparation, and aggressive unloading.
    """
    def __init__(self, db=None, config=None):
        self.db = db
        self.config = config
        self._components: Dict[str, ManagedComponent] = {}
        self._lock = threading.Lock()
        self._register_default_components()

    def _register_default_components(self):
        self.register_component(
            "llm",
            category="model",
            estimated_ram_mb=1200,
            idle_timeout_seconds=90.0
        )
        self.register_component(
            "stt",
            category="speech",
            estimated_ram_mb=180,
            idle_timeout_seconds=30.0
        )
        self.register_component(
            "tts",
            category="speech",
            estimated_ram_mb=80,
            idle_timeout_seconds=45.0
        )
        self.register_component(
            "ocr",
            category="vision",
            estimated_ram_mb=150,
            idle_timeout_seconds=60.0
        )
        self.register_component(
            "vision_buffers",
            category="vision",
            estimated_ram_mb=90,
            idle_timeout_seconds=20.0
        )
        self.register_component(
            "terminal_tools",
            category="tooling",
            estimated_ram_mb=40,
            idle_timeout_seconds=120.0
        )
        self.register_component(
            "project_indexer",
            category="developer",
            estimated_ram_mb=120,
            idle_timeout_seconds=90.0
        )

    def register_component(
        self,
        name: str,
        category: str,
        estimated_ram_mb: int,
        idle_timeout_seconds: float = 60.0,
        unload_hook: Optional[Callable[[], Any]] = None,
        load_hook: Optional[Callable[[], Any]] = None,
    ):
        with self._lock:
            self._components[name] = ManagedComponent(
                name=name,
                category=category,
                estimated_ram_mb=estimated_ram_mb,
                idle_timeout_seconds=idle_timeout_seconds,
                unload_hook=unload_hook,
                load_hook=load_hook
            )

    def activate_component(self, name: str) -> bool:
        """Marks component as active, loading it if needed."""
        with self._lock:
            comp = self._components.get(name)
            if not comp:
                return False
            if comp.state == ComponentState.RELEASED and comp.load_hook:
                comp.state = ComponentState.LOADING
                try:
                    comp.load_hook()
                except Exception as e:
                    comp.state = ComponentState.UNAVAILABLE
                    comp.error = str(e)
                    return False
            comp.mark_active()
            return True

    def deactivate_component(self, name: str):
        """Marks component as idle."""
        with self._lock:
            comp = self._components.get(name)
            if comp:
                comp.mark_idle()

    def unload_component(self, name: str) -> bool:
        """Immediately unloads a specific component."""
        with self._lock:
            comp = self._components.get(name)
            if comp:
                return comp.unload()
            return False

    def check_idle_timeouts(self) -> int:
        """Scans and unloads components that have exceeded their idle time."""
        reclaimed_mb = 0
        now = time.time()
        with self._lock:
            for comp in self._components.values():
                if comp.state == ComponentState.IDLE:
                    if (now - comp.last_active_time) >= comp.idle_timeout_seconds:
                        if comp.unload():
                            reclaimed_mb += comp.estimated_ram_mb
        return reclaimed_mb

    def force_emergency_unload(self, keep_essential: str = "llm") -> int:
        """
        Invoked under HIGH / CRITICAL resource pressure.
        Unloads all non-essential components to reclaim host memory immediately.
        """
        reclaimed_mb = 0
        with self._lock:
            for name, comp in self._components.items():
                if name == keep_essential:
                    continue
                if comp.state in (ComponentState.IDLE, ComponentState.AVAILABLE, ComponentState.ACTIVE):
                    if comp.unload():
                        reclaimed_mb += comp.estimated_ram_mb
        logger.warning("Emergency component unload reclaimed %d MB", reclaimed_mb)
        return reclaimed_mb

    def get_lifecycle_status(self) -> Dict[str, Any]:
        """Returns structured state of all components."""
        with self._lock:
            components_data = {name: c.to_dict() for name, c in self._components.items()}
            total_active_ram = sum(
                c.estimated_ram_mb for c in self._components.values()
                if c.state in (ComponentState.ACTIVE, ComponentState.LOADING, ComponentState.IDLE)
            )
            return {
                "components": components_data,
                "total_resident_estimated_ram_mb": total_active_ram,
                "timestamp": time.time()
            }
