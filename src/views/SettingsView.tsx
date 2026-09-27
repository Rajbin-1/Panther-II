import React, { useState, useEffect } from 'react';
import { DiagnosticLog, VoiceConfig, PersonalityPreset } from '../types/agent';
import { api } from '../services/api';
import { soundEffects } from '../services/soundEffects';
import { voiceService } from '../services/voiceService';
import {
  Bot,
  Eye,
  Cpu,
  Volume2,
  Shield,
  Zap,
  Palette,
  RotateCcw,
  Check,
  Play,
  Sliders,
  AlertCircle
} from 'lucide-react';

interface SettingsViewProps {
  onOpenSetup?: () => void;
}

type SettingsCategory =
  | 'agent'
  | 'vision'
  | 'model'
  | 'voice_audio'
  | 'safety'
  | 'performance'
  | 'appearance';

export const SettingsView: React.FC<SettingsViewProps> = ({ onOpenSetup }) => {
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('agent');
  const [config, setConfig] = useState<Record<string, any> | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Form states per category
  // 1. Agent
  const [maxTurns, setMaxTurns] = useState(10);
  const [actionDelayMs, setActionDelayMs] = useState(350);
  const [requireElementVisibility, setRequireElementVisibility] = useState(true);

  // 2. Vision
  const [ocrConfidence, setOcrConfidence] = useState(0.65);
  const [grayscalePreprocessing, setGrayscalePreprocessing] = useState(true);
  const [downscaleFactor, setDownscaleFactor] = useState(1.0);

  // 3. Model
  const [selectedModel, setSelectedModel] = useState('llama3.2:1b');
  const [modelEndpoint, setModelEndpoint] = useState('http://127.0.0.1:11434');
  const [temperature, setTemperature] = useState(0.1);
  const [maxContextTokens, setMaxContextTokens] = useState(2048);

  // 4. Voice & Audio
  const [voiceConfig, setVoiceConfig] = useState<VoiceConfig>(voiceService.getConfig());
  const [presets, setPresets] = useState<Record<string, PersonalityPreset>>({});

  // 5. Safety
  const [requireConfirmation, setRequireConfirmation] = useState(true);
  const [screenBoundsEnforced, setScreenBoundsEnforced] = useState(true);

  // 6. Performance
  const [minRamMb, setMinRamMb] = useState(1024);
  const [maxCpuPercent, setMaxCpuPercent] = useState(85.0);
  const [enableThrottling, setEnableThrottling] = useState(true);

  // 7. Appearance
  const [theme, setTheme] = useState('dark');
  const [density, setDensity] = useState('comfortable');
  const [reducedMotion, setReducedMotion] = useState(false);

  // Diagnostics logs for advanced inspection
  const [logs, setLogs] = useState<DiagnosticLog[]>([]);
  const [showLogs, setShowLogs] = useState(false);

  const fetchSettings = async () => {
    try {
      const [cfg, voiceStatus] = await Promise.all([
        api.getConfig(),
        api.getVoiceStatus().catch(() => null),
      ]);
      setConfig(cfg);

      if (cfg.action_limits) {
        setActionDelayMs(cfg.action_limits.min_delay_between_actions_ms ?? 350);
        setMaxTurns(cfg.action_limits.max_turns_per_task ?? 10);
        setRequireElementVisibility(cfg.action_limits.require_element_visibility ?? true);
      }
      if (cfg.ocr) {
        setOcrConfidence(cfg.ocr.confidence_threshold ?? 0.65);
        setGrayscalePreprocessing(cfg.ocr.grayscale_preprocessing ?? true);
        setDownscaleFactor(cfg.ocr.downscale_factor ?? 1.0);
      }
      if (cfg.model) {
        setSelectedModel(cfg.model.selected_model ?? 'llama3.2:1b');
        setModelEndpoint(cfg.model.endpoint ?? 'http://127.0.0.1:11434');
        setTemperature(cfg.model.temperature ?? 0.1);
        setMaxContextTokens(cfg.model.max_context_tokens ?? 2048);
      }
      if (cfg.safety) {
        setRequireConfirmation(cfg.safety.require_confirmation_for_destructive ?? true);
        setScreenBoundsEnforced(cfg.safety.screen_bounds_enforced ?? true);
      }
      if (cfg.resource_limits) {
        setMinRamMb(cfg.resource_limits.min_available_ram_mb ?? 1024);
        setMaxCpuPercent(cfg.resource_limits.max_cpu_percent_sustained ?? 85.0);
        setEnableThrottling(cfg.resource_limits.enable_governor_throttling ?? true);
      }
      if (cfg.ui) {
        setTheme(cfg.ui.theme ?? 'dark');
        setDensity(cfg.ui.density ?? 'comfortable');
      }

      if (voiceStatus?.config) {
        setVoiceConfig(voiceStatus.config);
      }
      if (voiceStatus?.presets) {
        setPresets(voiceStatus.presets);
      }

      const logData = await api.getDiagnostics(30);
      setLogs(logData.logs);
    } catch (e: any) {
      console.warn('Failed loading configuration:', e);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSaveAll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    setSaveError(null);

    try {
      await Promise.all([
        api.updateConfig('action_limits', {
          min_delay_between_actions_ms: Number(actionDelayMs),
          max_turns_per_task: Number(maxTurns),
          require_element_visibility: Boolean(requireElementVisibility),
        }),
        api.updateConfig('ocr', {
          confidence_threshold: Number(ocrConfidence),
          grayscale_preprocessing: Boolean(grayscalePreprocessing),
          downscale_factor: Number(downscaleFactor),
        }),
        api.updateConfig('model', {
          selected_model: selectedModel,
          endpoint: modelEndpoint,
          temperature: Number(temperature),
          max_context_tokens: Number(maxContextTokens),
        }),
        api.updateConfig('safety', {
          require_confirmation_for_destructive: Boolean(requireConfirmation),
          screen_bounds_enforced: Boolean(screenBoundsEnforced),
        }),
        api.updateConfig('resource_limits', {
          min_available_ram_mb: Number(minRamMb),
          max_cpu_percent_sustained: Number(maxCpuPercent),
          enable_governor_throttling: Boolean(enableThrottling),
        }),
        api.updateConfig('ui', {
          theme,
          density,
        }),
        voiceService.updateConfig(voiceConfig),
      ]);

      soundEffects.setEnabled(voiceConfig.sound_effects_enabled);
      soundEffects.setVolume(voiceConfig.sound_volume);

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      soundEffects.playSuccess();
    } catch (err: any) {
      setSaveError(err.message || 'Failed saving configuration');
      soundEffects.playError();
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (confirm('Reset all parameters to factory defaults?')) {
      await api.resetConfig();
      await fetchSettings();
      soundEffects.playNotification();
    }
  };

  const categories = [
    { id: 'agent' as SettingsCategory, label: 'Agent', icon: Bot, desc: 'Behavior & execution' },
    { id: 'vision' as SettingsCategory, label: 'Vision', icon: Eye, desc: 'OCR & observation' },
    { id: 'model' as SettingsCategory, label: 'Model', icon: Cpu, desc: 'Local AI planner' },
    { id: 'voice_audio' as SettingsCategory, label: 'Voice & Audio', icon: Volume2, desc: 'Speech & sounds' },
    { id: 'safety' as SettingsCategory, label: 'Safety', icon: Shield, desc: 'Security sandbox' },
    { id: 'performance' as SettingsCategory, label: 'Performance', icon: Zap, desc: 'Resource limits' },
    { id: 'appearance' as SettingsCategory, label: 'Appearance', icon: Palette, desc: 'Theme & motion' },
  ];

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-zinc-100">Settings & Preferences</h2>
          <p className="text-sm text-zinc-400">
            Configure agent behavior, local AI engine, speech, audio feedback, and safety boundaries.
          </p>
        </div>

        <div className="flex gap-2.5">
          {onOpenSetup && (
            <button
              onClick={onOpenSetup}
              className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 rounded-lg border border-amber-500/30 text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Hardware Wizard</span>
            </button>
          )}
          <button
            onClick={handleResetDefaults}
            className="px-3 py-1.5 bg-zinc-850 hover:bg-zinc-800 text-zinc-300 rounded-lg border border-zinc-700 text-xs font-medium flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
        </div>
      </div>

      {/* Main Settings Card */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden shadow-sm">
        {/* Category Navigation Bar */}
        <div className="flex border-b border-zinc-800 bg-zinc-950/40 overflow-x-auto">
          {categories.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`flex items-center gap-2 px-4 py-3.5 text-xs font-medium transition border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'border-emerald-500 text-zinc-100 bg-zinc-850/40'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-400' : 'text-zinc-500'}`} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Category Panels */}
        <div className="p-6">
          {/* 1. AGENT SETTINGS */}
          {activeCategory === 'agent' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-200">Agent Behavior</h3>
                <p className="text-xs text-zinc-400">Control execution pacing, action safety, and turn bounds.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Max Turns Per Task</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={maxTurns}
                    onChange={(e) => setMaxTurns(Number(e.target.value))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-zinc-500">Autonomous loop halts if goal is unverified after this limit.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Action Dispatch Delay (ms)</label>
                  <input
                    type="number"
                    step={50}
                    min={100}
                    max={2000}
                    value={actionDelayMs}
                    onChange={(e) => setActionDelayMs(Number(e.target.value))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-zinc-500">Pacing delay between sequential mouse clicks and text input.</p>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-zinc-950 border border-zinc-800 rounded-lg col-span-1 md:col-span-2">
                  <div>
                    <span className="text-xs font-medium text-zinc-200 block">Require Element Visibility</span>
                    <span className="text-[11px] text-zinc-500">Ensures interactive elements are within visible viewport prior to clicking.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={requireElementVisibility}
                    onChange={(e) => setRequireElementVisibility(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 2. VISION SETTINGS */}
          {activeCategory === 'vision' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-200">Vision & OCR Recognition</h3>
                <p className="text-xs text-zinc-400">Settings for screen observation and native Windows Media OCR.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">OCR Confidence Threshold ({Math.round(ocrConfidence * 100)}%)</label>
                  <input
                    type="range"
                    min="0.3"
                    max="0.95"
                    step="0.05"
                    value={ocrConfidence}
                    onChange={(e) => setOcrConfidence(parseFloat(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                  <p className="text-[11px] text-zinc-500">Minimum recognition confidence required to register an interactive text node.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Display Capture Resolution Scale</label>
                  <select
                    value={downscaleFactor}
                    onChange={(e) => setDownscaleFactor(parseFloat(e.target.value))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none"
                  >
                    <option value={1.0}>100% Native Resolution (High Precision)</option>
                    <option value={0.75}>75% Downscale (Balanced Memory)</option>
                    <option value={0.5}>50% Downscale (Low RAM Profile)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-zinc-950 border border-zinc-800 rounded-lg col-span-1 md:col-span-2">
                  <div>
                    <span className="text-xs font-medium text-zinc-200 block">Grayscale Image Preprocessing</span>
                    <span className="text-[11px] text-zinc-500">Improves OCR contrast on dark and low-contrast desktop themes.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={grayscalePreprocessing}
                    onChange={(e) => setGrayscalePreprocessing(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3. MODEL SETTINGS */}
          {activeCategory === 'model' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-200">Local Model System</h3>
                <p className="text-xs text-zinc-400">Offline Ollama model inference and context window configuration.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Selected Model ID</label>
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 font-mono focus:outline-none"
                  >
                    <option value="llama3.2:1b">llama3.2:1b (1.3 GB, Tier 1 Recommended)</option>
                    <option value="qwen2.5:1.5b">qwen2.5:1.5b (1.8 GB, Compact)</option>
                    <option value="llama3.2:3b">llama3.2:3b (2.0 GB, Tier 2 Standard)</option>
                    <option value="deepseek-r1:1.5b">deepseek-r1:1.5b (1.8 GB, Reasoning)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Ollama Service Endpoint</label>
                  <input
                    type="text"
                    value={modelEndpoint}
                    onChange={(e) => setModelEndpoint(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 font-mono focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Max Context Tokens</label>
                  <input
                    type="number"
                    value={maxContextTokens}
                    onChange={(e) => setMaxContextTokens(Number(e.target.value))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 font-mono focus:outline-none"
                  />
                  <p className="text-[11px] text-zinc-500">2048 tokens recommended for systems with 4–6 GB RAM.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Sampling Temperature ({temperature})</label>
                  <input
                    type="range"
                    min="0.0"
                    max="0.7"
                    step="0.05"
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                  <p className="text-[11px] text-zinc-500">Low temperature (0.1) enforces deterministic JSON compliance.</p>
                </div>
              </div>
            </div>
          )}

          {/* 4. VOICE & AUDIO SETTINGS */}
          {activeCategory === 'voice_audio' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-zinc-200">Local Voice & Audio Feedback</h3>
                <p className="text-xs text-zinc-400">
                  Offline-first speech synthesis and subtle tactile sound effects. Zero cloud dependencies.
                </p>
              </div>

              {/* Master Toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-zinc-200">Local Voice Announcements</span>
                      <p className="text-[11px] text-zinc-400">Speaks key task events using offline voice personality.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={voiceConfig.enabled}
                      onChange={(e) => setVoiceConfig({ ...voiceConfig, enabled: e.target.checked })}
                      className="w-4 h-4 rounded text-sky-500"
                    />
                  </div>

                  {voiceConfig.enabled && (
                    <div className="pt-2 border-t border-zinc-850 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400">Voice Personality:</span>
                        <select
                          value={voiceConfig.personality}
                          onChange={(e) => setVoiceConfig({ ...voiceConfig, personality: e.target.value as any })}
                          className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-200"
                        >
                          <option value="panther_classic">Panther Classic (Warm, slightly deep, calm)</option>
                          <option value="panther_warm">Panther Warm (Gentle, friendly)</option>
                          <option value="panther_concise">Panther Concise (Direct, minimal)</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-zinc-400">Speech Volume ({Math.round(voiceConfig.volume * 100)}%):</span>
                        <input
                          type="range"
                          min="0.2"
                          max="1.0"
                          step="0.05"
                          value={voiceConfig.volume}
                          onChange={(e) => setVoiceConfig({ ...voiceConfig, volume: parseFloat(e.target.value) })}
                          className="w-32 accent-sky-500"
                        />
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => voiceService.testSpeech()}
                          className="px-2.5 py-1 bg-sky-950/60 hover:bg-sky-900 border border-sky-800 text-sky-300 rounded text-xs flex items-center gap-1.5 transition"
                        >
                          <Play className="w-3 h-3" />
                          <span>Test Voice Personality</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-zinc-200">Subtle Sound Effects</span>
                      <p className="text-[11px] text-zinc-400">Harmonic auditory feedback for actions, completions, and alerts.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={voiceConfig.sound_effects_enabled}
                      onChange={(e) => setVoiceConfig({ ...voiceConfig, sound_effects_enabled: e.target.checked })}
                      className="w-4 h-4 rounded text-emerald-500"
                    />
                  </div>

                  {voiceConfig.sound_effects_enabled && (
                    <div className="pt-2 border-t border-zinc-850 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400">Sound Volume ({Math.round(voiceConfig.sound_volume * 100)}%):</span>
                        <input
                          type="range"
                          min="0.1"
                          max="1.0"
                          step="0.05"
                          value={voiceConfig.sound_volume}
                          onChange={(e) => setVoiceConfig({ ...voiceConfig, sound_volume: parseFloat(e.target.value) })}
                          className="w-32 accent-emerald-500"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => soundEffects.playNotification()}
                          className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-[11px]"
                        >
                          Notification
                        </button>
                        <button
                          type="button"
                          onClick={() => soundEffects.playAction()}
                          className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-[11px]"
                        >
                          Action
                        </button>
                        <button
                          type="button"
                          onClick={() => soundEffects.playSuccess()}
                          className="px-2 py-0.5 bg-emerald-950/60 text-emerald-300 border border-emerald-800 rounded text-[11px]"
                        >
                          Success
                        </button>
                        <button
                          type="button"
                          onClick={() => soundEffects.playIdentity()}
                          className="px-2 py-0.5 bg-indigo-950/60 text-indigo-300 border border-indigo-800 rounded text-[11px]"
                        >
                          Panther Identity
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Selective Speech Policies */}
              <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl space-y-2">
                <span className="text-xs font-semibold text-zinc-200 block">Selective Speech Policy</span>
                <span className="text-[11px] text-zinc-400 block mb-2">
                  Panther speaks only for high-value events and never chatters continuously.
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 text-zinc-300">
                    <input
                      type="checkbox"
                      checked={voiceConfig.announce_task_start}
                      onChange={(e) => setVoiceConfig({ ...voiceConfig, announce_task_start: e.target.checked })}
                      className="rounded text-sky-500"
                    />
                    <span>Acknowledge task start</span>
                  </label>
                  <label className="flex items-center gap-2 text-zinc-300">
                    <input
                      type="checkbox"
                      checked={voiceConfig.announce_completion}
                      onChange={(e) => setVoiceConfig({ ...voiceConfig, announce_completion: e.target.checked })}
                      className="rounded text-sky-500"
                    />
                    <span>Announce verified goal completion</span>
                  </label>
                  <label className="flex items-center gap-2 text-zinc-300">
                    <input
                      type="checkbox"
                      checked={voiceConfig.announce_errors}
                      onChange={(e) => setVoiceConfig({ ...voiceConfig, announce_errors: e.target.checked })}
                      className="rounded text-sky-500"
                    />
                    <span>Alert on important failures/halts</span>
                  </label>
                  <label className="flex items-center gap-2 text-zinc-300">
                    <input
                      type="checkbox"
                      checked={voiceConfig.announce_clarification}
                      onChange={(e) => setVoiceConfig({ ...voiceConfig, announce_clarification: e.target.checked })}
                      className="rounded text-sky-500"
                    />
                    <span>Ask clarification questions</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 5. SAFETY SETTINGS */}
          {activeCategory === 'safety' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-200">Safety Boundaries & Sandbox</h3>
                <p className="text-xs text-zinc-400">Protections against arbitrary commands, dangerous keys, and boundary leaks.</p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between p-3.5 bg-zinc-950 border border-zinc-800 rounded-lg">
                  <div>
                    <span className="font-medium text-zinc-200 block">Screen Boundary Clamping</span>
                    <span className="text-[11px] text-zinc-500">Clamps all simulated mouse clicks strictly within physical monitor pixels.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={screenBoundsEnforced}
                    onChange={(e) => setScreenBoundsEnforced(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between p-3.5 bg-zinc-950 border border-zinc-800 rounded-lg">
                  <div>
                    <span className="font-medium text-zinc-200 block">Confirm Destructive Operations</span>
                    <span className="text-[11px] text-zinc-500">Requires human confirmation before closing applications or deleting items.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={requireConfirmation}
                    onChange={(e) => setRequireConfirmation(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500"
                  />
                </div>

                <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-lg space-y-1.5">
                  <span className="font-medium text-zinc-200 block">Prohibited Hotkeys & Commands (Hardcoded Sandbox)</span>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {['alt+f4', 'ctrl+alt+del', 'win+l', 'format', 'shutdown', 'powershell', 'rm -rf'].map((key) => (
                      <span key={key} className="px-2 py-0.5 rounded bg-rose-950/60 border border-rose-900 text-rose-300 font-mono text-[11px]">
                        {key}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-zinc-500 pt-1">These keys and shell commands are unconditionally blocked at the execution boundary.</p>
                </div>
              </div>
            </div>
          )}

          {/* 6. PERFORMANCE SETTINGS */}
          {activeCategory === 'performance' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-200">Performance & Resource Governor</h3>
                <p className="text-xs text-zinc-400">Protects host system memory and CPU during agent runs.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Available RAM Safety Floor (MB)</label>
                  <input
                    type="number"
                    value={minRamMb}
                    onChange={(e) => setMinRamMb(Number(e.target.value))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 font-mono focus:outline-none"
                  />
                  <p className="text-[11px] text-zinc-500">Agent paces down operations when host free memory drops below this value.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Sustained CPU Ceiling (%)</label>
                  <input
                    type="number"
                    value={maxCpuPercent}
                    onChange={(e) => setMaxCpuPercent(Number(e.target.value))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 font-mono focus:outline-none"
                  />
                  <p className="text-[11px] text-zinc-500">Delays screen captures if background CPU usage exceeds this threshold.</p>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-zinc-950 border border-zinc-800 rounded-lg col-span-1 md:col-span-2">
                  <div>
                    <span className="text-xs font-medium text-zinc-200 block">Enable Dynamic Resource Governor</span>
                    <span className="text-[11px] text-zinc-500">Automatically monitors memory pressure and prevents host lockups.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={enableThrottling}
                    onChange={(e) => setEnableThrottling(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 7. APPEARANCE SETTINGS */}
          {activeCategory === 'appearance' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-200">Appearance & Interface</h3>
                <p className="text-xs text-zinc-400">Desktop theme and presentation options.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Color Theme</label>
                  <select
                    value={theme}
                    onChange={(e) => setTheme(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none"
                  >
                    <option value="dark">Dark Slate (Default)</option>
                    <option value="dim">Dim Gray</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium">Interface Density</label>
                  <select
                    value={density}
                    onChange={(e) => setDensity(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none"
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-zinc-950 border border-zinc-800 rounded-lg col-span-1 md:col-span-2">
                  <div>
                    <span className="text-xs font-medium text-zinc-200 block">Reduce Motion</span>
                    <span className="text-[11px] text-zinc-500">Minimizes mascot animations and transitions for lower CPU consumption.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={reducedMotion}
                    onChange={(e) => setReducedMotion(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer with Save Action */}
        <div className="px-6 py-4 bg-zinc-950/60 border-t border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {saveSuccess && (
              <span className="text-xs text-emerald-400 flex items-center gap-1.5 font-medium">
                <Check className="w-4 h-4" />
                <span>Settings saved and persisted</span>
              </span>
            )}
            {saveError && (
              <span className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>{saveError}</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleSaveAll()}
            disabled={saving}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-zinc-100 font-medium rounded-lg text-xs flex items-center gap-2 transition disabled:opacity-50"
          >
            {saving ? (
              <span>Saving...</span>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
