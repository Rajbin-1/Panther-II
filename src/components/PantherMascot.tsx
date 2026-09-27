import React from 'react';
import { AgentState, PantherVisualState } from '../types/agent';

interface PantherMascotProps {
  state: AgentState | PantherVisualState;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  activityText?: string;
  className?: string;
}

export const PantherMascot: React.FC<PantherMascotProps> = ({
  state,
  size = 'md',
  showLabel = true,
  activityText,
  className = '',
}) => {
  // Normalize controller state to visual state
  const getVisualState = (s: AgentState | PantherVisualState): PantherVisualState => {
    switch (s) {
      case 'OBSERVE':
        return 'OBSERVING';
      case 'REASON':
        return 'THINKING';
      case 'ACT':
        return 'ACTING';
      case 'VERIFY':
      case 'GOAL_CHECK':
        return 'VERIFYING';
      case 'COMPLETE':
        return 'SUCCESS';
      case 'FAILED':
      case 'RECOVERY':
        return 'FAILURE';
      case 'PAUSED':
        return 'PAUSED';
      case 'OBSERVING':
      case 'THINKING':
      case 'ACTING':
      case 'VERIFYING':
      case 'SUCCESS':
      case 'FAILURE':
      case 'IDLE':
        return s;
      default:
        return 'IDLE';
    }
  };

  const visualState = getVisualState(state);

  // Styling and color scheme per state
  const stateTheme = {
    IDLE: {
      color: 'emerald',
      bgGlow: 'rgba(16, 185, 129, 0.08)',
      accent: '#10b981',
      pulseClass: 'animate-pulse duration-3000',
      label: 'Panther Ready',
      desc: 'Standing by for desktop automation tasks',
    },
    OBSERVING: {
      color: 'sky',
      bgGlow: 'rgba(14, 165, 233, 0.12)',
      accent: '#38bdf8',
      pulseClass: 'animate-pulse duration-1000',
      label: 'Observing Display',
      desc: 'Capturing and analyzing screen elements',
    },
    THINKING: {
      color: 'indigo',
      bgGlow: 'rgba(99, 102, 241, 0.12)',
      accent: '#818cf8',
      pulseClass: 'animate-pulse duration-1500',
      label: 'Analyzing & Planning',
      desc: 'Reasoning with local AI model',
    },
    ACTING: {
      color: 'amber',
      bgGlow: 'rgba(245, 158, 11, 0.15)',
      accent: '#f59e0b',
      pulseClass: 'transition-transform duration-300 scale-105',
      label: 'Executing Action',
      desc: 'Interacting with target interface',
    },
    VERIFYING: {
      color: 'violet',
      bgGlow: 'rgba(139, 92, 246, 0.14)',
      accent: '#a78bfa',
      pulseClass: 'animate-ping duration-2000 opacity-60',
      label: 'Verifying Result',
      desc: 'Evaluating deterministic outcome criteria',
    },
    SUCCESS: {
      color: 'emerald',
      bgGlow: 'rgba(16, 185, 129, 0.20)',
      accent: '#34d399',
      pulseClass: 'transition-all duration-500 shadow-emerald-500/20 shadow-lg',
      label: 'Goal Complete',
      desc: 'Task verified and concluded successfully',
    },
    FAILURE: {
      color: 'rose',
      bgGlow: 'rgba(244, 63, 94, 0.14)',
      accent: '#f43f5e',
      pulseClass: 'animate-pulse duration-700',
      label: 'Task Halted / Recovery',
      desc: 'Safety threshold or verification unmet',
    },
    PAUSED: {
      color: 'zinc',
      bgGlow: 'rgba(113, 113, 122, 0.08)',
      accent: '#71717a',
      pulseClass: '',
      label: 'Execution Paused',
      desc: 'Holding state before next action',
    },
  }[visualState];

  const dimensions = {
    sm: { container: 'w-7 h-7', icon: 'w-4 h-4' },
    md: { container: 'w-12 h-12', icon: 'w-7 h-7' },
    lg: { container: 'w-20 h-20', icon: 'w-11 h-11' },
  }[size];

  return (
    <div className={`flex items-center gap-3.5 ${className}`}>
      {/* Mascot Icon Container with State-Responsive Aura */}
      <div
        className={`relative ${dimensions.container} rounded-xl flex items-center justify-center border transition-all duration-500 shrink-0`}
        style={{
          backgroundColor: stateTheme.bgGlow,
          borderColor: `${stateTheme.accent}40`,
          boxShadow: visualState === 'SUCCESS' ? `0 0 20px ${stateTheme.accent}30` : undefined,
        }}
      >
        {/* Subtle Background Glow Animation for Dynamic States */}
        {visualState === 'OBSERVING' && (
          <span className="absolute inset-0 rounded-xl bg-sky-400/10 animate-ping duration-1500" />
        )}
        {visualState === 'THINKING' && (
          <span className="absolute inset-0 rounded-xl bg-indigo-500/10 animate-pulse duration-1000" />
        )}
        {visualState === 'VERIFYING' && (
          <span className="absolute inset-0 rounded-xl border border-violet-400/40 animate-ping duration-1000" />
        )}

        {/* Panther Stylized Silhouette Emblem SVG */}
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`${dimensions.icon} transition-all duration-300`}
        >
          {/* Outer Protective Hex Head Outline */}
          <path
            d="M 24 4 L 38 12 L 36 28 L 24 44 L 12 28 L 10 12 Z"
            stroke={stateTheme.accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-colors duration-300"
          />

          {/* Ears */}
          <path
            d="M 10 12 L 6 6 L 16 7"
            stroke={stateTheme.accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 38 12 L 42 6 L 32 7"
            stroke={stateTheme.accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Panther Eyes (State Sensitive) */}
          <polygon
            points="16,20 22,23 18,25"
            fill={stateTheme.accent}
            className={visualState === 'THINKING' ? 'animate-pulse' : ''}
          />
          <polygon
            points="32,20 26,23 30,25"
            fill={stateTheme.accent}
            className={visualState === 'THINKING' ? 'animate-pulse' : ''}
          />

          {/* Central Nose & Jaw Lines */}
          <path
            d="M 24 25 L 24 33 M 21 35 L 24 33 L 27 35"
            stroke={stateTheme.accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* State Specific Center Core Indicator */}
          {visualState === 'OBSERVING' && (
            <line
              x1="12"
              y1="22"
              x2="36"
              y2="22"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeDasharray="3 2"
              className="animate-pulse"
            />
          )}

          {visualState === 'ACTING' && (
            <circle cx="24" cy="24" r="3" fill="#f59e0b" className="animate-ping" />
          )}

          {visualState === 'SUCCESS' && (
            <path
              d="M 20 29 L 23 32 L 28 26"
              stroke="#34d399"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {/* Status Dot */}
        <span
          className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-zinc-900"
          style={{ backgroundColor: stateTheme.accent }}
        />
      </div>

      {/* Human-Centered Text Info */}
      {showLabel && (
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-zinc-100">{stateTheme.label}</span>
            <span
              className="text-[10px] font-mono px-1.5 py-0.2 rounded border"
              style={{
                color: stateTheme.accent,
                borderColor: `${stateTheme.accent}50`,
                backgroundColor: `${stateTheme.accent}15`,
              }}
            >
              {visualState}
            </span>
          </div>
          <span className="text-xs text-zinc-400">
            {activityText || stateTheme.desc}
          </span>
        </div>
      )}
    </div>
  );
};
