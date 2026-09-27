/**
 * Panther Agent - Local Voice Synthesis Service
 * 100% Offline Speech Synthesis using the browser/Tauri Web Speech API.
 * Adheres to Panther's voice personality:
 * Warm, confident, slightly deep, natural, calm, competent, friendly.
 * Strictly selective: speaks only on meaningful events (never chattering).
 */

import { SpeechEvent, VoiceConfig } from '../types/agent';
import { api } from './api';

class VoiceService {
  private config: VoiceConfig = {
    enabled: false,
    personality: 'panther_classic',
    volume: 0.90,
    rate: 0.95,
    pitch: 0.88,
    announce_task_start: true,
    announce_completion: true,
    announce_errors: true,
    announce_clarification: true,
    sound_effects_enabled: true,
    sound_volume: 0.75,
    offline_only: true,
  };

  private lastSpokenEventId: string | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private initialized: boolean = false;

  constructor() {
    this.init();
  }

  private init() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    const loadVoices = () => {
      this.voices = window.speechSynthesis.getVoices();
      // Select best matching natural deep voice
      const preferred = this.voices.find(
        (v) =>
          (v.name.includes('David') ||
           v.name.includes('Mark') ||
           v.name.includes('George') ||
           v.name.includes('Natural') ||
           v.name.includes('Male')) &&
          v.lang.startsWith('en')
      ) || this.voices.find((v) => v.lang.startsWith('en')) || this.voices[0];

      if (preferred) {
        this.selectedVoice = preferred;
      }
    };

    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    // Load initial config from backend
    api.getVoiceStatus().then((res) => {
      if (res?.config) {
        this.config = { ...this.config, ...res.config };
      }
      this.initialized = true;
    }).catch(() => {
      this.initialized = true;
    });
  }

  public getConfig(): VoiceConfig {
    return this.config;
  }

  public async updateConfig(updates: Partial<VoiceConfig>): Promise<VoiceConfig> {
    this.config = { ...this.config, ...updates };
    try {
      const res = await api.updateVoiceConfig(this.config);
      if (res?.config) {
        this.config = { ...this.config, ...res.config };
      }
    } catch {}
    return this.config;
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && this.voices.length === 0) {
      this.voices = window.speechSynthesis.getVoices();
    }
    return this.voices;
  }

  public setSelectedVoice(voiceName: string) {
    const found = this.voices.find((v) => v.name === voiceName);
    if (found) {
      this.selectedVoice = found;
    }
  }

  public getSelectedVoiceName(): string {
    return this.selectedVoice ? this.selectedVoice.name : 'System Default';
  }

  /**
   * Evaluates incoming speech events from AgentController.
   * Dispatches speech only if enabled and allowed by selective announcement policy.
   */
  public handleSpeechEvent(event: SpeechEvent | null | undefined) {
    if (!event || !event.text || !this.config.enabled) return;
    if (this.lastSpokenEventId === event.id) return; // Prevent repeated speech

    // Check selective policy gates
    if (event.event_type === 'TASK_START' && !this.config.announce_task_start) return;
    if (event.event_type === 'TASK_COMPLETE' && !this.config.announce_completion) return;
    if (event.event_type === 'TASK_ERROR' && !this.config.announce_errors) return;
    if (event.event_type === 'CLARIFICATION' && !this.config.announce_clarification) return;

    this.lastSpokenEventId = event.id;
    this.speak(event.text);
  }

  /**
   * Speaks the provided text using the configured voice personality.
   */
  public speak(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    try {
      window.speechSynthesis.cancel(); // Stop any pending speech

      const utterance = new SpeechSynthesisUtterance(text);
      if (this.selectedVoice) {
        utterance.voice = this.selectedVoice;
      }

      utterance.pitch = this.config.pitch || 0.88; // Slightly deep
      utterance.rate = this.config.rate || 0.95;   // Natural, calm pacing
      utterance.volume = this.config.volume || 0.90;

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('[VoiceService] Speech output error:', e);
    }
  }

  public stop() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public testSpeech(sample?: string) {
    const text = sample || "Panther agent active and verified. Ready for your instructions.";
    this.speak(text);
  }
}

export const voiceService = new VoiceService();
