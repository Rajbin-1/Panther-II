/**
 * Panther Agent - Local Sound Effects Engine
 * 100% Offline Web Audio API Synthesizer.
 * Provides subtle, elegant tactile and harmonic sound feedback.
 * No external file dependencies; plays completely offline in browser and Tauri desktop.
 */

class SoundEffectsEngine {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;
  private volume: number = 0.75;

  constructor() {
    // Read persisted audio preferences
    try {
      const savedEnabled = localStorage.getItem('panther_sound_enabled');
      if (savedEnabled !== null) {
        this.enabled = savedEnabled === 'true';
      }
      const savedVol = localStorage.getItem('panther_sound_volume');
      if (savedVol !== null) {
        this.volume = parseFloat(savedVol);
      }
    } catch {
      // LocalStorage not available
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(val: boolean) {
    this.enabled = val;
    try {
      localStorage.setItem('panther_sound_enabled', String(val));
    } catch {}
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    try {
      localStorage.setItem('panther_sound_volume', String(this.volume));
    } catch {}
  }

  /**
   * Notification: Gentle, clean two-tone chime.
   */
  public playNotification() {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.exponentialRampToValueAtTime(0.25 * this.volume, now + 0.03);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    gainNode.connect(ctx.destination);

    // Note 1: E5 (659.25 Hz)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    osc1.frequency.exponentialRampToValueAtTime(880.0, now + 0.12); // slide to A5
    osc1.connect(gainNode);

    osc1.start(now);
    osc1.stop(now + 0.35);
  }

  /**
   * Action: Crisp, subtle tactile click / tap.
   */
  public playAction() {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.04);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 * this.volume, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.04);
  }

  /**
   * Success: Harmonic ascending major chord chime with warm decay.
   */
  public playSuccess() {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.28 * this.volume, now);
    masterGain.connect(ctx.destination);

    // Notes: C5 (523.25), E5 (659.25), G5 (783.99), C6 (1046.50)
    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, i) => {
      const noteTime = now + i * 0.07;
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, noteTime);

      noteGain.gain.setValueAtTime(0.001, noteTime);
      noteGain.gain.exponentialRampToValueAtTime(0.2, noteTime + 0.02);
      noteGain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.45);

      osc.connect(noteGain);
      noteGain.connect(masterGain);

      osc.start(noteTime);
      osc.stop(noteTime + 0.45);
    });
  }

  /**
   * Error: Soft, subtle double low warning tone.
   */
  public playError() {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const tones = [311.13, 277.18]; // Eb4 -> Db4
    tones.forEach((freq, idx) => {
      const noteTime = now + idx * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, noteTime);

      gain.gain.setValueAtTime(0.001, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.22 * this.volume, noteTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.2);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(noteTime);
      osc.stop(noteTime + 0.2);
    });
  }

  /**
   * Transition: Gentle warm harmonic sweep.
   */
  public playTransition() {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.15);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12 * this.volume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Panther Identity Sound: Deep resonant harmonic chime with smooth overtone decay.
   */
  public playIdentity() {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.35 * this.volume, now);
    masterGain.connect(ctx.destination);

    // Fundamental: C3 (130.81 Hz) with gentle 3rd and 5th harmonics
    const fundamental = ctx.createOscillator();
    const fundGain = ctx.createGain();
    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(130.81, now);
    fundamental.frequency.exponentialRampToValueAtTime(196.0, now + 0.3); // slide to G3
    fundGain.gain.setValueAtTime(0.001, now);
    fundGain.gain.exponentialRampToValueAtTime(0.3, now + 0.05);
    fundGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    fundamental.connect(fundGain);
    fundGain.connect(masterGain);
    fundamental.start(now);
    fundamental.stop(now + 0.65);

    // Harmonic bell overtone: C5 (523.25 Hz)
    const overtone = ctx.createOscillator();
    const overGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(523.25, now + 0.08);
    overGain.gain.setValueAtTime(0.001, now + 0.08);
    overGain.gain.exponentialRampToValueAtTime(0.18, now + 0.12);
    overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    overtone.connect(overGain);
    overGain.connect(masterGain);
    overtone.start(now + 0.08);
    overtone.stop(now + 0.7);
  }
}

export const soundEffects = new SoundEffectsEngine();
