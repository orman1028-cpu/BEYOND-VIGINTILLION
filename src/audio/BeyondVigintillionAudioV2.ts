// src/audio/BeyondVigintillionAudioV2.ts
// Sovereign Modal Physics Engine — TypeScript Strict (Web Audio API)

export type AcousticMaterial = 'brass' | 'titanium' | 'ceramic';

export interface BeyondVigintillionAudioConfig {
  material: AcousticMaterial;
  ratios: readonly number[];
  qBase: number;
  decayMult: number;
  spikeFreq: number;
  knockHz: number;
  chassisWet: number;
  haloWet: number;
  brightness: number; // 0..1
  drive: number;
  pitchOffset: number; // semitones
  subLevelDb: number;
  volume: number; // 0..1
}

export const MONOLITH_VAULT_PRESET: BeyondVigintillionAudioConfig = {
  material: 'brass',
  ratios: [1, 1.498, 2.005, 3.01],
  qBase: 21,
  decayMult: 1.32,
  spikeFreq: 4200,
  knockHz: 158,
  chassisWet: 0.45,
  haloWet: 0.52,
  brightness: 0.82,
  drive: 2.4,
  pitchOffset: -1.5,
  subLevelDb: -6,
  volume: 0.86,
};

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

const MODAL_WEIGHTS = [1.0, 0.58, 0.34, 0.19] as const;

export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export function clampUnitVolume(volume: number): number {
  if (!Number.isFinite(volume)) return MONOLITH_VAULT_PRESET.volume;
  return Math.min(1, Math.max(0, volume));
}

export function computePitchRatio(pitchOffsetSemitones: number): number {
  return Math.pow(2, pitchOffsetSemitones / 12);
}

export function computeToneFilterFrequency(brightness: number): number {
  const clamped = Number.isFinite(brightness) ? Math.min(1, Math.max(0, brightness)) : 0.82;
  return 1800 + clamped * 12000;
}

function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(pattern);
  }
}

function scheduleDisconnect(nodes: readonly AudioNode[], delayMs: number): void {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => {
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // Node already disconnected
      }
    }
  }, delayMs);
}

export class BeyondVigintillionAudioV2 {
  public readonly config: BeyondVigintillionAudioConfig;

  private enabled = true;
  private ctx: AudioContext | null = null;
  private impulse: AudioBuffer | null = null;
  private dryBus: GainNode | null = null;
  private toneFilter: BiquadFilterNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private master: GainNode | null = null;
  private chassisSend: GainNode | null = null;
  private haloSend: GainNode | null = null;

  constructor(options: Partial<BeyondVigintillionAudioConfig> = {}) {
    this.config = { ...MONOLITH_VAULT_PRESET, ...options };
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.master && this.ctx) {
      const target = enabled ? this.config.volume : 0;
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  public init(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;

    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const AC = window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AC) return null;

    try {
      const ctx = new AC({ latencyHint: 'interactive' });
      const sr = ctx.sampleRate;

      // 1. DC-free differentiated Gaussian micro-impulse
      const impLen = Math.max(1, Math.floor(sr * 0.005));
      const impulse = ctx.createBuffer(1, impLen, sr);
      const impData = impulse.getChannelData(0);
      const center = sr * 0.00045;
      const sigma = sr * 0.00014;
      let peak = 0;

      for (let i = 0; i < impLen; i++) {
        const d = i - center;
        const val = -(d / (sigma * sigma)) * Math.exp(-(d * d) / (2 * sigma * sigma));
        impData[i] = val;
        peak = Math.max(peak, Math.abs(val));
      }
      if (peak > 0) {
        for (let i = 0; i < impLen; i++) {
          impData[i] = (impData[i] ?? 0) / peak;
        }
      }

      // 2. Deterministic IR builders (Chassis 24 ms + Dark Halo 210 ms)
      const chassisIR = this.buildIrBuffer(ctx, 0.024, 42, 0.72, 1337);
      const haloIR = this.buildIrBuffer(ctx, 0.21, 14, 0.85, 7331);

      const chassisConvolver = ctx.createConvolver();
      chassisConvolver.buffer = chassisIR;
      const haloConvolver = ctx.createConvolver();
      haloConvolver.buffer = haloIR;

      const dryBus = ctx.createGain();
      const sumBus = ctx.createGain();

      const chassisSend = ctx.createGain();
      chassisSend.gain.value = this.config.chassisWet * 0.34;
      const haloSend = ctx.createGain();
      haloSend.gain.value = this.config.haloWet * 0.18;

      // 3. Brightness low-pass + soft-clip transformer saturation
      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.value = computeToneFilterFrequency(this.config.brightness);
      toneFilter.Q.value = 0.7;

      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      const drive = Math.max(0.1, this.config.drive);
      const norm = Math.tanh(drive) || 1;
      for (let i = 0; i < 1024; i++) {
        const x = (i * 2) / 1023 - 1;
        curve[i] = Math.tanh((x + 0.03 * x * x) * drive) / norm;
      }
      shaper.curve = curve;
      shaper.oversample = '2x';

      // 4. Safety limiter + Master gain
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 4;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.08;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? this.config.volume : 0;

      // Routing graph
      dryBus.connect(sumBus);
      dryBus.connect(chassisConvolver);
      chassisConvolver.connect(chassisSend);
      chassisSend.connect(sumBus);

      dryBus.connect(haloConvolver);
      haloConvolver.connect(haloSend);
      haloSend.connect(sumBus);

      sumBus.connect(toneFilter);
      toneFilter.connect(shaper);
      shaper.connect(limiter);
      limiter.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.impulse = impulse;
      this.dryBus = dryBus;
      this.chassisSend = chassisSend;
      this.haloSend = haloSend;
      this.toneFilter = toneFilter;
      this.shaper = shaper;
      this.limiter = limiter;
      this.master = master;

      return ctx;
    } catch {
      return null;
    }
  }

  private buildIrBuffer(
    ctx: AudioContext,
    durationSec: number,
    decayRate: number,
    stereoSpread: number,
    seed: number
  ): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * durationSec));
    const buffer = ctx.createBuffer(2, len, sr);
    const rand = createSeededRandom(seed);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * decayRate);
        const sideWeight = ch === 0 ? 1 : stereoSpread;
        const sample = (rand() * 2 - 1) * env * sideWeight;
        // Dampen initial transient spike so the primary strike remains crisp
        data[i] = i < 4 ? sample * (i / 4) : sample;
      }
    }
    return buffer;
  }

  private modalStrike(t: number, f0: number, level: number): void {
    const ctx = this.ctx;
    const impulse = this.impulse;
    const dryBus = this.dryBus;
    if (!ctx || !impulse || !dryBus) return;

    const src = ctx.createBufferSource();
    src.buffer = impulse;
    const inputGain = ctx.createGain();
    inputGain.gain.value = level;
    src.connect(inputGain);

    const nodesToCleanup: AudioNode[] = [src, inputGain];
    const maxQ = this.config.qBase * this.config.decayMult;

    this.config.ratios.forEach((ratio, idx) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(ctx.sampleRate * 0.45, Math.max(40, f0 * ratio));
      bp.Q.value = Math.max(0.5, maxQ * (1 + idx * 0.24));

      const mg = ctx.createGain();
      const weight = MODAL_WEIGHTS[idx] ?? 0.14;
      mg.gain.value = weight * (2.6 + this.config.qBase * 0.06);

      inputGain.connect(bp);
      bp.connect(mg);
      mg.connect(dryBus);
      nodesToCleanup.push(bp, mg);
    });

    src.start(t);
    src.stop(t + 0.008);

    const cleanupMs = Math.min(1200, Math.max(220, (maxQ / Math.max(60, f0)) * 3200));
    scheduleDisconnect(nodesToCleanup, cleanupMs);
  }

  private contactSpike(t: number, freq: number, level: number): void {
    const ctx = this.ctx;
    const impulse = this.impulse;
    const dryBus = this.dryBus;
    if (!ctx || !impulse || !dryBus) return;

    const src = ctx.createBufferSource();
    src.buffer = impulse;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(ctx.sampleRate * 0.45, freq);
    bp.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.value = level;

    src.connect(bp);
    bp.connect(g);
    g.connect(dryBus);
    src.start(t);
    src.stop(t + 0.006);

    scheduleDisconnect([src, bp, g], 180);
  }

  private bodyKnock(t: number, startHz: number, level: number, durationSec = 0.045): void {
    const ctx = this.ctx;
    const dryBus = this.dryBus;
    if (!ctx || !dryBus) return;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, startHz * 0.42), t + durationSec);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

    osc.connect(g);
    g.connect(dryBus);
    osc.start(t);
    osc.stop(t + durationSec + 0.01);

    scheduleDisconnect([osc, g], Math.ceil((durationSec + 0.05) * 1000));
  }

  public playTileNav(freq = 587.33): void {
    if (!this.enabled) return;
    const ctx = this.init();
    if (!ctx) return;

    const t = ctx.currentTime;
    const pitchRatio = computePitchRatio(this.config.pitchOffset);

    this.contactSpike(t, this.config.spikeFreq * pitchRatio, 0.24);
    this.modalStrike(t, freq * pitchRatio, 0.54);
    this.bodyKnock(t, this.config.knockHz * pitchRatio, 0.09, 0.032);
    triggerHaptic(8);
  }

  public playSovereignLock(): void {
    if (!this.enabled) return;
    const ctx = this.init();
    if (!ctx) return;

    const t = ctx.currentTime;
    const pitchRatio = computePitchRatio(this.config.pitchOffset);
    const subGain = dbToGain(this.config.subLevelDb) * 0.28;

    // 1. Contact spike + chassis knock
    this.contactSpike(t, this.config.spikeFreq * 1.05 * pitchRatio, 0.28);
    this.modalStrike(t, 1174.66 * pitchRatio, 0.42);
    this.bodyKnock(t, this.config.knockHz * pitchRatio, 0.14, 0.048);

    // 2. Dual-stage magnetic latch + sovereign sub-mass
    this.modalStrike(t + 0.013, 293.66 * pitchRatio, 0.72); // D4
    this.modalStrike(t + 0.0175, 440.0 * pitchRatio, 0.5); // A4
    this.bodyKnock(t + 0.016, 92 * pitchRatio, subGain, 0.18);

    // 3. Open Fifth + Ninth D-A-E sonic signature
    const dryBus = this.dryBus;
    if (dryBus) {
      [293.66, 440.0, 659.25].forEach((note, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = note * pitchRatio;

        const g = ctx.createGain();
        const start = t + 0.024 + idx * 0.006;
        const releaseDur = 0.26 * this.config.decayMult;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.07, start + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, start + releaseDur);

        osc.connect(g);
        g.connect(dryBus);
        osc.start(start);
        osc.stop(start + 0.28 * this.config.decayMult);
        scheduleDisconnect([osc, g], Math.ceil((0.32 * this.config.decayMult + 0.05) * 1000));
      });
    }

    triggerHaptic([8, 12, 20]);
  }

  public setVolume(volume: number): void {
    const clamped = clampUnitVolume(volume);
    this.config.volume = clamped;
    if (this.master && this.ctx) {
      const target = this.enabled ? clamped : 0;
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.impulse = null;
    this.dryBus = null;
    this.chassisSend = null;
    this.haloSend = null;
    this.toneFilter = null;
    this.shaper = null;
    this.limiter = null;
    this.master = null;
  }
}

let sharedInstance: BeyondVigintillionAudioV2 | null = null;

export function getSovereignAudio(): BeyondVigintillionAudioV2 {
  if (!sharedInstance) {
    sharedInstance = new BeyondVigintillionAudioV2();
  }
  return sharedInstance;
}
