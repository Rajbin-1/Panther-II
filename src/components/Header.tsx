import React, { useState, useEffect } from 'react';
import { AgentStatus } from '../types/agent';
import { PantherMascot } from './PantherMascot';
import { soundEffects } from '../services/soundEffects';
import { voiceService } from '../services/voiceService';
import { Volume2, VolumeX, Mic, MicOff, Wrench } from 'lucide-react';

interface HeaderProps {
  status: AgentStatus | null;
  onOpenSetup: () => void;
}

export const Header: React.FC<HeaderProps> = ({ status, onOpenSetup }) => {
  const [soundEnabled, setSoundEnabled] = useState(soundEffects.isEnabled());
  const [voiceEnabled, setVoiceEnabled] = useState(voiceService.getConfig().enabled);

  useEffect(() => {
    setSoundEnabled(soundEffects.isEnabled());
    setVoiceEnabled(voiceService.getConfig().enabled);
  }, []);

  const toggleSound = () => {
    const next = !soundEnabled;
    soundEffects.setEnabled(next);
    setSoundEnabled(next);
    if (next) soundEffects.playNotification();
  };

  const toggleVoice = async () => {
    const next = !voiceEnabled;
    await voiceService.updateConfig({ enabled: next });
    setVoiceEnabled(next);
    if (next) {
      voiceService.testSpeech("Voice announcements active.");
    }
  };

  return (
    <header className="h-14 border-b border-zinc-800 bg-zinc-900/90 backdrop-blur px-6 flex items-center justify-between">
      {/* Panther Mascot State Emblem & Status */}
      <div className="flex items-center gap-4">
        <PantherMascot
          state={status?.state || 'IDLE'}
          size="sm"
          showLabel={true}
          activityText={status?.activity}
        />

        {status?.active_task_goal && (
          <div className="hidden lg:flex items-center gap-2 text-xs text-zinc-400 pl-4 border-l border-zinc-800">
            <span className="text-zinc-500">Goal:</span>
            <span className="text-zinc-300 font-medium truncate max-w-sm">
              "{status.active_task_goal}"
            </span>
          </div>
        )}
      </div>

      {/* Audio/Voice Controls and Diagnostics */}
      <div className="flex items-center gap-3">
        {/* Sound Effects Toggle */}
        <button
          onClick={toggleSound}
          title={soundEnabled ? 'Sound Effects Enabled (Click to mute)' : 'Sound Effects Muted'}
          className={`p-1.5 rounded-lg border text-xs flex items-center gap-1.5 transition ${
            soundEnabled
              ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
              : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-400'
          }`}
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span className="text-[11px] hidden sm:inline">Audio</span>
        </button>

        {/* Local Voice Toggle */}
        <button
          onClick={toggleVoice}
          title={voiceEnabled ? 'Offline Voice Announcements Active' : 'Offline Voice Muted'}
          className={`p-1.5 rounded-lg border text-xs flex items-center gap-1.5 transition ${
            voiceEnabled
              ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
              : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-400'
          }`}
        >
          {voiceEnabled ? <Mic className="w-3.5 h-3.5 text-sky-400" /> : <MicOff className="w-3.5 h-3.5" />}
          <span className="text-[11px] hidden sm:inline">Voice</span>
        </button>

        {/* Diagnostics & Setup Access */}
        <button
          onClick={onOpenSetup}
          title="Hardware scanning, verification, and diagnostics"
          className="px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 text-xs font-medium flex items-center gap-1.5 transition"
        >
          <Wrench className="w-3.5 h-3.5 text-zinc-400" />
          <span>Diagnostics</span>
        </button>
      </div>
    </header>
  );
};
