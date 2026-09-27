# Panther Agent

> Autonomous, lightweight local desktop AI agent engineered for low-resource execution (targeting 4–6 GB RAM PCs) with controlled action boundaries, deterministic verification, selective offline voice, and purposeful state integration.

---

## Verified Status & Checkpoints

- **Stage 1 — Foundation**: Complete. Modular project scaffold, Vite/React 19 frontend, SQLite WAL persistence layer, Tauri desktop shell.
- **Stage 2 — Real Agent Runtime & Action Loop**: Complete. Sandboxed action executor, OCR node observation, state diff engine, deterministic verification, bounded recovery.
- **Stage 3 — Device Discovery & First-Run Setup**: Complete. Hardware classification (Tiers 1–3), catalog model installation, SHA-256 verification, benchmark test, checkpoint persistence.
- **Stage 4 — Feature Completion, Real Local AI, Voice, Audio & Product Workflow**: **Complete**.
  - End-to-end task lifecycle: `START -> OBSERVE -> REASON -> ACT -> POST-ACTION OBSERVE -> VERIFY -> GOAL CHECK -> COMPLETE / RECOVER`.
  - Offline-first local voice synthesis abstraction (`BaseTTSEngine`, `LocalOfflineEngine`, `PiperEngine`) with Panther personality presets.
  - Selective speech policy: only speaks for meaningful task milestones (start, completion, error, clarification) without chatter.
  - Offline synthesized Web Audio feedback engine (notification, action click, success chord, error tone, transition, Panther identity sound).
  - Panther State System (`PantherMascot.tsx`) with 8 states: `IDLE`, `OBSERVING`, `THINKING`, `ACTING`, `VERIFYING`, `SUCCESS`, `FAILURE`, `PAUSED`.
  - Telemetry boundary enforcement: clean, user-centric activity stream replacing developer telemetry in core workflow, with collapsible advanced hardware diagnostics.
  - 7-category settings organization: Agent, Vision, Model, Voice & Audio, Safety, Performance, Appearance.
  - 47 unit tests passing with zero failures.

---

## Architecture Overview

```
Panther/
├── data/
│   ├── models/                 # Downloaded local models & GGUFs
│   └── panther_agent.db        # SQLite persistence database (WAL mode)
├── python_runtime/             # Python Local Agent Runtime
│   ├── action_executor.py      # Sandboxed action boundary (clicks, text, keys)
│   ├── agent_controller.py     # Deterministic autonomous action loop & recovery
│   ├── config_manager.py       # Configuration access & persistent defaults
│   ├── database.py             # SQLite DDL, migrations & parameterized queries
│   ├── device_manager.py       # Hardware discovery, tiering & capability checks
│   ├── main.py                 # ThreadingHTTPServer (port 5050, 128 queue, 10s timeout)
│   ├── model_catalog.py        # Curated catalog with SHA-256 hashes & specs
│   ├── model_manager.py        # Ollama interface & fallback local planner
│   ├── ocr_processor.py        # Windows Media OCR & robust fallback
│   ├── resource_governor.py    # RAM/CPU monitoring & memory pressure throttling
│   ├── screen_observer.py      # Screen capture state manager & node extraction
│   ├── screen_state.py         # ScreenState, ScreenStateDiff & OcrNode models
│   ├── setup_manager.py        # Setup state machine & checkpointing
│   ├── state_engine.py         # Agent lifecycle states & transitions
│   ├── verification_engine.py  # Deterministic post-action & goal verifiers (ALL/ANY/NOT)
│   ├── voice_manager.py        # Offline local voice & selective speech policy
│   └── tests/                  # Unit test suite (47 passing tests)
│       ├── test_agent_runtime.py
│       ├── test_stage3_setup.py
│       └── test_stage4_completion.py
├── server.ts                   # Node Express host & gateway proxy to Python runtime
├── src-tauri/                  # Tauri desktop application shell (Rust)
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/main.rs
├── src/                        # React 19 + TypeScript + Tailwind CSS Frontend
│   ├── components/             # PantherMascot, FirstRunSetupWizard, Header, Navigation
│   ├── views/                  # AgentView, TasksView, DevicesView, ModelsView, SettingsView
│   ├── services/               # api.ts, soundEffects.ts (Web Audio), voiceService.ts (Web Speech)
│   ├── types/agent.ts          # Comprehensive TypeScript domain types
│   ├── App.tsx                 # Root layout with first-run wizard interception
│   └── main.tsx
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Test Verification

Run all unit tests:
```bash
python3 -m unittest discover -s python_runtime/tests
```
**Current Result**: `Ran 47 tests ... OK`

Run TypeScript type check:
```bash
npm run lint
```
**Current Result**: `tsc --noEmit ... Clean (0 errors)`

Run Frontend build:
```bash
npm run build
```
**Current Result**: `vite build ... Complete`

---

## API Endpoints

- `GET /api/health`: Health status & version.
- `GET /api/status`: Real-time controller state, observation ID, active goal, activity, and speech events.
- `POST /api/tasks/start`: Initiates autonomous goal execution loop.
- `POST /api/tasks/pause`: Holds execution before next action.
- `POST /api/tasks/resume`: Invalidates cache and resumes execution with fresh capture.
- `POST /api/tasks/cancel`: Immediately halts active task.
- `GET /api/tasks/history`: Retrieves persisted task runs.
- `GET /api/tasks/:id`: Retrieves full turn events, verification results, and diffs for a task.
- `GET /api/device`: Discovers hardware specifications and assigned tier.
- `GET /api/models`: Lists installed models and active selection.
- `POST /api/models/select`: Selects active model.
- `GET /api/voice/status`: Retrieves voice configuration and personality presets.
- `POST /api/voice/config`: Updates voice & audio configuration.
- `POST /api/voice/speak`: Synthesizes speech locally.
- `GET /api/setup/status`: Retrieves first-run wizard state and hardware profile.
