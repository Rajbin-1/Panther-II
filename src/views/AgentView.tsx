import React, { useState, useEffect, useRef } from 'react';
import { AgentStatus, TaskDetails, ScreenStateData, ScreenDiffData } from '../types/agent';
import { PantherMascot } from '../components/PantherMascot';
import { api } from '../services/api';
import { soundEffects } from '../services/soundEffects';
import { voiceService } from '../services/voiceService';
import {
  Play,
  Pause,
  Square,
  AlertCircle,
  CheckCircle2,
  Eye,
  Layers,
  GitCommit,
  RefreshCw,
  Sparkles,
  Search,
  ExternalLink,
  Clock,
  Check,
  ChevronRight,
  Mic,
  MicOff,
  Cpu,
  Wrench,
  Trash2,
  Shield,
  Activity,
  ListOrdered
} from 'lucide-react';

interface AgentViewProps {
  status: AgentStatus | null;
  onRefreshStatus: () => void;
}

export const AgentView: React.FC<AgentViewProps> = ({ status, onRefreshStatus }) => {
  const [goalInput, setGoalInput] = useState('');
  const [activeTaskDetails, setActiveTaskDetails] = useState<TaskDetails | null>(null);
  const [screenState, setScreenState] = useState<ScreenStateData | null>(null);
  const [screenDiff, setScreenDiff] = useState<ScreenDiffData | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'activity' | 'plan' | 'screen' | 'diff'>('activity');
  const [filterQuery, setFilterQuery] = useState('');
  const [isRefreshingScreen, setIsRefreshingScreen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [reclaimingRam, setReclaimingRam] = useState(false);
  const [reclaimedMsg, setReclaimedMsg] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const prevStatusState = useRef<string | null>(null);
  const isBusy = status && status.state !== 'IDLE' && status.state !== 'COMPLETE' && status.state !== 'FAILED' && status.state !== 'CANCELLED';

  // Synchronize incoming speech events with local voice service
  useEffect(() => {
    if (status?.latest_speech_event) {
      voiceService.handleSpeechEvent(status.latest_speech_event);
    }

    // Audio sound cues on state changes
    if (status && prevStatusState.current !== status.state) {
      if (status.state === 'COMPLETE') {
        soundEffects.playSuccess();
      } else if (status.state === 'FAILED') {
        soundEffects.playError();
      } else if (status.state === 'ACT') {
        soundEffects.playAction();
      }
      prevStatusState.current = status.state;
    }
  }, [status]);

  // Elapsed task timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isBusy) {
      interval = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setElapsedSeconds(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isBusy]);

  // Load details of the active task or most recent task
  useEffect(() => {
    let timer: NodeJS.Timeout;

    const fetchCurrentTask = async () => {
      if (status?.active_task_id) {
        try {
          const details = await api.getTaskDetails(status.active_task_id);
          setActiveTaskDetails(details);
        } catch {}
      } else if (!activeTaskDetails) {
        try {
          const hist = await api.getTaskHistory(1);
          if (hist.tasks.length > 0) {
            const details = await api.getTaskDetails(hist.tasks[0].id);
            setActiveTaskDetails(details);
          }
        } catch {}
      }
    };

    fetchCurrentTask();

    if (isBusy) {
      timer = setInterval(fetchCurrentTask, 900);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [status?.active_task_id, isBusy]);

  // Fetch screen state and diff
  const refreshScreenData = async () => {
    setIsRefreshingScreen(true);
    try {
      const [screen, diff] = await Promise.all([
        api.getCurrentScreen(),
        api.getScreenDiff(),
      ]);
      setScreenState(screen);
      setScreenDiff(diff);
    } catch {
    } finally {
      setIsRefreshingScreen(false);
    }
  };

  useEffect(() => {
    refreshScreenData();
    let screenTimer: NodeJS.Timeout;
    if (isBusy) {
      screenTimer = setInterval(refreshScreenData, 1800);
    }
    return () => {
      if (screenTimer) clearInterval(screenTimer);
    };
  }, [isBusy]);

  const handleStartTask = async (e?: React.FormEvent, customGoal?: string) => {
    if (e) e.preventDefault();
    const targetGoal = (customGoal || goalInput).trim();
    if (!targetGoal || isSubmitting) return;

    setIsSubmitting(true);
    setActionError(null);
    soundEffects.playNotification();

    try {
      const res = await api.startTask(targetGoal);
      if (!res.success) {
        setActionError(res.error || 'Failed to start task.');
        soundEffects.playError();
      } else {
        setGoalInput('');
        onRefreshStatus();
        refreshScreenData();
      }
    } catch (err: any) {
      setActionError(err.message || 'Error communicating with runtime.');
      soundEffects.playError();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePause = async () => {
    await api.pauseTask();
    soundEffects.playAction();
    onRefreshStatus();
  };

  const handleResume = async () => {
    await api.resumeTask();
    soundEffects.playAction();
    onRefreshStatus();
    refreshScreenData();
  };

  const handleCancel = async () => {
    await api.cancelTask();
    soundEffects.playAction();
    onRefreshStatus();
  };

  const formatElapsed = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  const toggleListening = async () => {
    if (isListening) {
      setIsListening(false);
      try {
        if (recognitionRef.current) {
          recognitionRef.current.stop();
        }
        const sttRes = await api.stopSTT();
        if (sttRes.text) {
          setGoalInput(sttRes.text);
        }
      } catch (err) {
        console.error('Stop STT error:', err);
      }
    } else {
      setIsListening(true);
      soundEffects.playNotification();

      try {
        await api.startSTT();
      } catch (err) {
        console.warn('Backend STT launch notice:', err);
      }

      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        try {
          const rec = new SpeechRecognition();
          rec.continuous = false;
          rec.interimResults = true;
          rec.lang = 'en-US';
          rec.onresult = (event: any) => {
            const transcript = Array.from(event.results)
              .map((res: any) => res[0].transcript)
              .join('');
            setGoalInput(transcript);
          };
          rec.onerror = (e: any) => {
            console.warn('Browser speech error:', e.error);
            setIsListening(false);
          };
          rec.onend = () => {
            setIsListening(false);
          };
          rec.start();
          recognitionRef.current = rec;
        } catch (e) {
          console.warn('SpeechRecognition start error:', e);
        }
      }
    }
  };

  const handleReclaimMemory = async () => {
    setReclaimingRam(true);
    setReclaimedMsg(null);
    try {
      const res = await api.unloadComponent(undefined, false);
      soundEffects.playAction();
      setReclaimedMsg(`Reclaimed ${res.reclaimed_mb || 0} MB host memory`);
      onRefreshStatus();
      setTimeout(() => setReclaimedMsg(null), 3000);
    } catch {
      setReclaimedMsg('Memory clean cycle complete');
      setTimeout(() => setReclaimedMsg(null), 3000);
    } finally {
      setReclaimingRam(false);
    }
  };

  // Human friendly clean translation for turn proposals (anti-CoT)
  const getFriendlyActivityMessage = (ev: any) => {
    const actionType = ev.action_type || 'none';
    if (actionType === 'click_node' || actionType === 'click') {
      const nodeText = ev.action_params?.node_text || 'target element';
      return `Clicked "${nodeText}"`;
    } else if (actionType === 'type_text') {
      return `Entered requested text input`;
    } else if (actionType === 'wait') {
      return `Paused briefly to allow application to settle`;
    } else if (actionType === 'focus_window') {
      return `Focused target application window`;
    } else if (actionType === 'request_clarification') {
      return `Awaiting clarification from user`;
    }
    return ev.proposal_summary || `Performed ${actionType}`;
  };

  // Quick suggestion chips
  const goalSuggestions = [
    'Inspect active window layout and list visible buttons',
    'Open Notepad and verify title bar',
    'Locate File Explorer and check status',
  ];

  const ocrElements = screenState?.ocr_elements || screenState?.nodes || [];
  const filteredNodes = filterQuery.trim()
    ? ocrElements.filter((n) => n.text.toLowerCase().includes(filterQuery.toLowerCase()) || n.node_id.includes(filterQuery))
    : ocrElements;

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Hero Banner with Panther Mascot State */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-zinc-900 via-zinc-900 to-zinc-950 border border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-sm">
        <PantherMascot
          state={status?.state || 'IDLE'}
          size="md"
          showLabel={true}
          activityText={status?.activity || 'Panther is ready to observe and execute local tasks.'}
        />

        {isBusy && (
          <div className="flex items-center gap-3 bg-zinc-950/80 border border-zinc-800 px-4 py-2 rounded-xl text-xs">
            <div className="flex items-center gap-1.5 text-zinc-400">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Elapsed:</span>
              <span className="font-mono text-zinc-200 font-semibold">{formatElapsed(elapsedSeconds)}</span>
            </div>

            <div className="h-4 w-px bg-zinc-800" />

            <div className="flex items-center gap-2">
              {status?.is_paused ? (
                <button
                  onClick={handleResume}
                  className="px-2.5 py-1 bg-emerald-950/50 hover:bg-emerald-900 border border-emerald-800 text-emerald-300 font-medium rounded-lg text-xs flex items-center gap-1 transition"
                >
                  <Play className="w-3 h-3" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  onClick={handlePause}
                  className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-medium rounded-lg text-xs flex items-center gap-1 transition"
                >
                  <Pause className="w-3 h-3" />
                  <span>Pause</span>
                </button>
              )}

              <button
                onClick={handleCancel}
                className="px-2.5 py-1 bg-rose-950/50 hover:bg-rose-900 border border-rose-900 text-rose-300 font-medium rounded-lg text-xs flex items-center gap-1 transition"
              >
                <Square className="w-3 h-3" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Hardware Adaptive Governor Status Bar (Stage 5) */}
      {status?.adaptive_policy && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-1.5 text-zinc-400">
              <Cpu className="w-3.5 h-3.5 text-sky-400" />
              <span>Model:</span>
              <span className="font-mono text-zinc-200 font-semibold">{status.adaptive_policy.active_model}</span>
              {status.adaptive_policy.model_action !== 'MAINTAIN' && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-950 text-amber-400 border border-amber-900 font-mono">
                  {status.adaptive_policy.model_action}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-zinc-400">
              <Eye className="w-3.5 h-3.5 text-emerald-400" />
              <span>Observation:</span>
              <span className="font-mono text-zinc-200 font-medium">
                {Math.round(status.adaptive_policy.downscale_factor * 100)}% Native
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-zinc-400">
              <Layers className="w-3.5 h-3.5 text-purple-400" />
              <span>Context:</span>
              <span className="font-mono text-zinc-200 font-medium">
                {status.adaptive_policy.context_token_budget} tok
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-zinc-400">
              <Shield className="w-3.5 h-3.5 text-indigo-400" />
              <span>Execution:</span>
              <span className="font-mono text-zinc-200 font-medium">Deterministic First</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {reclaimedMsg && <span className="text-[11px] text-emerald-400 font-medium">{reclaimedMsg}</span>}
            <button
              type="button"
              onClick={handleReclaimMemory}
              disabled={reclaimingRam}
              className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-750 border border-zinc-700 text-zinc-300 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition"
              title="Reclaim inactive memory buffers"
            >
              <Trash2 className="w-3 h-3 text-zinc-400" />
              <span>{reclaimingRam ? 'Reclaiming...' : 'Free Idle RAM'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Multi-Step Execution Plan Card (Stage 5) */}
      {status?.plan && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListOrdered className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-semibold text-zinc-200">Multi-Step Execution Plan</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 font-mono">
                Phase {status.plan.current_phase_index + 1} of {status.plan.total_phases}
              </span>
            </div>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                status.plan.status === 'COMPLETED'
                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-900'
                  : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {status.plan.status}
            </span>
          </div>

          {/* Phases timeline */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {status.plan.phases.map((phase, pIdx) => {
              const isCurrent = pIdx === status.plan?.current_phase_index;
              const isDone = phase.completed;
              return (
                <div
                  key={phase.name}
                  className={`p-2.5 rounded-lg border text-xs transition ${
                    isCurrent
                      ? 'border-emerald-600 bg-emerald-950/20 text-emerald-200'
                      : isDone
                      ? 'border-zinc-800 bg-zinc-950 text-zinc-400'
                      : 'border-zinc-850 bg-zinc-950/40 text-zinc-500'
                  }`}
                >
                  <div className="flex items-center justify-between font-medium">
                    <span>{phase.name}</span>
                    {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-[10px] text-zinc-500 mt-1">
                    {phase.subgoals.length} subgoals
                  </div>
                </div>
              );
            })}
          </div>

          {status.active_subgoal && (
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-mono tracking-wider text-emerald-400 font-semibold">Active Subgoal:</span>
                <span className="text-zinc-200 font-medium">{status.active_subgoal}</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-zinc-800 text-zinc-400 border border-zinc-700">
                CAPABILITY FIRST
              </span>
            </div>
          )}
        </div>
      )}

      {/* Goal Input Card */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
        <form onSubmit={handleStartTask} className="space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="goal-input" className="text-xs font-semibold text-zinc-300 uppercase tracking-wide">
              Task Instruction
            </label>
            <span className="text-[11px] text-zinc-500">
              Deterministic verification runs automatically after each action
            </span>
          </div>

          <div className="flex gap-2.5">
            <div className="relative flex-1 flex items-center">
              <input
                id="goal-input"
                type="text"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder={isListening ? 'Listening to voice instruction...' : 'e.g. Inspect active window and find primary buttons, or Open Calculator'}
                disabled={Boolean(isBusy) || isSubmitting}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl pl-4 pr-12 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 disabled:opacity-50 transition"
              />
              <button
                type="button"
                onClick={toggleListening}
                disabled={Boolean(isBusy) || isSubmitting}
                className={`absolute right-2 p-1.5 rounded-lg transition ${
                  isListening
                    ? 'bg-rose-900/60 text-rose-300 animate-pulse'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700'
                }`}
                title={isListening ? 'Stop voice recording' : 'Push-to-Talk / Local Voice Input'}
              >
                {isListening ? <Mic className="w-4 h-4 text-rose-400" /> : <MicOff className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={Boolean(isBusy) || isSubmitting || !goalInput.trim()}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-zinc-100 font-medium text-sm rounded-xl flex items-center gap-2 disabled:opacity-50 transition shadow-sm"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Run Task</span>
            </button>
          </div>
        </form>

        {/* Suggestion Chips */}
        {!isBusy && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-zinc-500 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              Suggestions:
            </span>
            {goalSuggestions.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleStartTask(undefined, s)}
                className="text-xs bg-zinc-800 hover:bg-zinc-750 text-zinc-300 px-2.5 py-1 rounded-lg border border-zinc-700 transition flex items-center gap-1"
              >
                <span>{s}</span>
                <ChevronRight className="w-3 h-3 text-zinc-500" />
              </button>
            ))}
          </div>
        )}

        {actionError && (
          <div className="p-3 bg-rose-950/40 border border-rose-900 rounded-xl text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}
      </div>

      {/* Main Content: Human Activity Stream & Collapsible Technical Inspection */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden shadow-sm">
        {/* Tab Headers */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 pt-3 bg-zinc-950/30">
          <div className="flex gap-2 text-xs font-medium">
            <button
              onClick={() => setActiveTab('activity')}
              className={`pb-3 px-3 border-b-2 flex items-center gap-2 transition ${
                activeTab === 'activity'
                  ? 'border-emerald-500 text-zinc-100'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <GitCommit className="w-3.5 h-3.5" />
              <span>Activity Stream</span>
              {activeTaskDetails?.events && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-zinc-800 text-zinc-300 font-mono">
                  {activeTaskDetails.events.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('plan')}
              className={`pb-3 px-3 border-b-2 flex items-center gap-2 transition ${
                activeTab === 'plan'
                  ? 'border-emerald-500 text-zinc-100'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5" />
              <span>Execution Plan</span>
              {status?.plan && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-900 font-mono">
                  {status.plan.phases.length} Phases
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('screen')}
              className={`pb-3 px-3 border-b-2 flex items-center gap-2 transition ${
                activeTab === 'screen'
                  ? 'border-emerald-500 text-zinc-100'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Screen Observer & OCR</span>
              {screenState?.total_nodes ? (
                <span className="text-[10px] text-zinc-500 font-mono">({screenState.total_nodes} nodes)</span>
              ) : null}
            </button>

            <button
              onClick={() => setActiveTab('diff')}
              className={`pb-3 px-3 border-b-2 flex items-center gap-2 transition ${
                activeTab === 'diff'
                  ? 'border-emerald-500 text-zinc-100'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>State Mutation Diff</span>
              {screenDiff?.changed && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
            </button>
          </div>

          <button
            onClick={refreshScreenData}
            disabled={isRefreshingScreen}
            className="text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1.5 pb-2 transition"
            title="Refresh observation"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingScreen ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Tab 1: Human-Centered Activity Stream */}
        {activeTab === 'activity' && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-200">
                {activeTaskDetails ? activeTaskDetails.title : 'Live Activity & Outcome Verification'}
              </h3>
              {activeTaskDetails && (
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full border font-mono ${
                    activeTaskDetails.success
                      ? 'bg-emerald-950/50 border-emerald-800 text-emerald-300'
                      : activeTaskDetails.state === 'FAILED'
                      ? 'bg-rose-950/50 border-rose-800 text-rose-300'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                  }`}
                >
                  {activeTaskDetails.state}
                </span>
              )}
            </div>

            {activeTaskDetails?.events && activeTaskDetails.events.length > 0 ? (
              <div className="space-y-3">
                {activeTaskDetails.events.map((ev, index) => (
                  <div
                    key={ev.id || index}
                    className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl space-y-2 text-xs transition"
                  >
                    <div className="flex items-center justify-between text-zinc-400">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-zinc-300 font-semibold bg-zinc-850 px-2 py-0.5 rounded border border-zinc-700">
                          Step {ev.turn_index + 1}
                        </span>
                        <span className="text-zinc-600">•</span>
                        <span className="font-medium text-zinc-200">
                          {getFriendlyActivityMessage(ev)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {ev.verification_passed ? (
                          <span className="text-emerald-400 flex items-center gap-1 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        ) : (
                          <span className="text-amber-400 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Unverified
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Verification outcome note */}
                    {ev.verification_details && (
                      <div className="text-[11px] text-zinc-400 bg-zinc-900 p-2.5 rounded-lg border border-zinc-850 flex items-center justify-between">
                        <span>{ev.verification_details}</span>
                        <span className="font-mono text-[10px] text-zinc-500">
                          Rule: {ev.verification_rule?.type || 'screen_changed'}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-zinc-500 text-xs space-y-1">
                <p>No actions executed yet.</p>
                <p>Enter an instruction above or click a suggestion chip to begin.</p>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Screen Observer & OCR Inspector */}
        {activeTab === 'screen' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="text-zinc-400">Active Window:</span>
                <span className="font-semibold text-zinc-200 bg-zinc-800 px-2.5 py-1 rounded-lg border border-zinc-700">
                  {screenState?.active_window || 'Desktop Workspace'}
                </span>
                {screenState?.width && screenState?.height && (
                  <span className="font-mono text-zinc-500">
                    {screenState.width}x{screenState.height}
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter OCR text..."
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  className="bg-zinc-800 border border-zinc-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Screen Elements Grid */}
            <div className="max-h-96 overflow-y-auto space-y-1.5 pr-1">
              {filteredNodes.length > 0 ? (
                filteredNodes.map((n) => (
                  <div
                    key={n.node_id}
                    className="p-2.5 bg-zinc-950 border border-zinc-800 rounded-lg text-xs flex items-center justify-between font-mono hover:bg-zinc-850/40 transition"
                  >
                    <div className="flex items-center gap-2 text-zinc-200">
                      <span className="text-emerald-400 font-semibold">{n.node_id}:</span>
                      <span className="text-zinc-100 font-sans">"{n.text}"</span>
                      {n.interactive && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-950 text-sky-300 border border-sky-900">
                          interactive
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 flex items-center gap-3">
                      <span>{n.region}</span>
                      <span>({n.x}, {n.y})</span>
                      <span>{Math.round(n.confidence * 100)}%</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-zinc-500 text-xs">
                  {filterQuery ? 'No elements match filter' : 'No OCR elements captured'}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: State Mutation Diff */}
        {activeTab === 'diff' && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-200">Screen Delta Verification</span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                  screenDiff?.changed
                    ? 'bg-emerald-950/60 border border-emerald-800 text-emerald-300'
                    : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {screenDiff?.changed ? 'Mutation Detected' : 'No Visual Shift'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-xl space-y-2">
                <span className="font-semibold text-emerald-400 block">Text Appeared</span>
                {screenDiff?.text_appeared && screenDiff.text_appeared.length > 0 ? (
                  <ul className="list-disc list-inside space-y-1 text-zinc-300">
                    {screenDiff.text_appeared.map((t, idx) => (
                      <li key={idx} className="truncate">"{t}"</li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-zinc-500 italic">None recorded</span>
                )}
              </div>

              <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-xl space-y-2">
                <span className="font-semibold text-rose-400 block">Text Disappeared</span>
                {screenDiff?.text_disappeared && screenDiff.text_disappeared.length > 0 ? (
                  <ul className="list-disc list-inside space-y-1 text-zinc-300">
                    {screenDiff.text_disappeared.map((t, idx) => (
                      <li key={idx} className="truncate">"{t}"</li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-zinc-500 italic">None recorded</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
