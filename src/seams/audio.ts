// === SEAM: AUDIO ===
// 100% процедурний Web Audio API синтезатор: звуки зброї 80-х, удари, CRT-кліки та ембієнт Києва/ТЕЦ.

import type { WeaponId, ZoneId } from './contracts';

class AudioSeamImpl {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private volume = 0.65;
  private muted = false;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);

    // Background 80s dark-synth / industrial hum
    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 190;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.14;

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sawtooth';
    this.droneOsc1.frequency.value = 55; // A1

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 82.41; // E2

    this.droneOsc1.connect(this.droneFilter);
    this.droneOsc2.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    this.droneOsc1.start();
    this.droneOsc2.start();
    this.unlocked = true;
  }

  setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setZoneAmbience(zone: ZoneId): void {
    if (!this.ctx || !this.droneOsc1 || !this.droneOsc2 || !this.droneFilter) return;
    const t = this.ctx.currentTime;
    if (zone === 'kyiv_podil') {
      this.droneOsc1.frequency.setTargetAtTime(55, t, 0.5);
      this.droneOsc2.frequency.setTargetAtTime(82.41, t, 0.5);
      this.droneFilter.frequency.setTargetAtTime(175, t, 0.5);
    } else {
      // Trypilska TPP: lower 50Hz Soviet grid hum + tense tritone
      this.droneOsc1.frequency.setTargetAtTime(50, t, 0.5);
      this.droneOsc2.frequency.setTargetAtTime(70.7, t, 0.5);
      this.droneFilter.frequency.setTargetAtTime(250, t, 0.5);
    }
  }

  playShot(weapon: WeaponId): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;

    if (weapon === 'osa84') {
      // Crisp 80s synth-gun punch
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.exponentialRampToValueAtTime(65, t + 0.11);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
      this.playNoiseBurst(0.06, 1600, 0.16);
    } else if (weapon === 'dniproM') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
      this.playNoiseBurst(0.045, 2200, 0.18);
    } else {
      // EMP Tripol-X arc zap
      const osc = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.24);
      mod.frequency.value = 55;
      modGain.gain.value = 320;
      mod.connect(modGain);
      modGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      mod.start(t);
      osc.stop(t + 0.27);
      mod.stop(t + 0.27);
    }
  }

  playReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playTone(520, 320, 0.06, 'square', 0.12, 0);
    this.playTone(360, 680, 0.08, 'triangle', 0.14, 0.16);
  }

  playHit(isKill: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (isKill) {
      this.playTone(440, 110, 0.2, 'sawtooth', 0.22, 0);
      this.playNoiseBurst(0.14, 900, 0.2);
    } else {
      this.playTone(950, 480, 0.06, 'triangle', 0.14, 0);
    }
  }

  playPlayerHurt(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playTone(130, 52, 0.18, 'sawtooth', 0.28, 0);
  }

  playUiBeep(kind: 'click' | 'quest' | 'pickup' | 'error' = 'click'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (kind === 'click') {
      this.playTone(760, 920, 0.04, 'square', 0.08, 0);
    } else if (kind === 'pickup') {
      this.playTone(523, 784, 0.08, 'triangle', 0.14, 0);
      this.playTone(784, 1046, 0.1, 'triangle', 0.14, 0.07);
    } else if (kind === 'quest') {
      [440, 554, 659, 880].forEach((freq, idx) => {
        this.playTone(freq, freq, 0.12, 'triangle', 0.14, idx * 0.08);
      });
    } else {
      this.playTone(220, 150, 0.14, 'sawtooth', 0.16, 0);
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    vol: number,
    delay: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  private playNoiseBurst(duration: number, cutoff: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}

export const AudioSeam = new AudioSeamImpl();
