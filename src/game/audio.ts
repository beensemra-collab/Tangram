/**
 * Sıfır ses dosyalı Web Audio DSP sentez motoru:
 * Master zincir: Bus → Lowpass(7200Hz, Q 0.55) → WaveShaper(tanh 1.16) →
 * Compressor(-11dB, knee 15, ratio 5:1) → Master Gain(0.85) + Convolution Reverb(0.86s IR)
 * 6 fiziksel profil: wood, marble, wind, crystal, bamboo, brass
 * 3 ağırlık ölçeği: light, medium, dark
 * Harmonik seri: hızlı ardışık yerleştirmelerde perde yükselir.
 */

import { AcousticTuning, MaterialWeight, SoundProfileId } from './themes';

interface AudioPipeline {
  ctx: AudioContext;
  bus: GainNode;
  master: GainNode;
  noiseBuffer: AudioBuffer;
}

const WEIGHT_SCALE: Record<MaterialWeight, { pitch: number; decay: number }> = {
  light: { pitch: 1.18, decay: 0.9 },
  medium: { pitch: 1.0, decay: 1.0 },
  dark: { pitch: 0.84, decay: 1.16 },
};

const HARMONIC_STREAK = [1.0, 1.059, 1.122, 1.189, 1.26];

let pipeline: AudioPipeline | null = null;
let lastPlaceTime = 0;
let streakIndex = 0;
let currentProfile: SoundProfileId = 'wood';
let currentAcoustic: AcousticTuning = { pitch: 0.94, decay: 1.1, knock: 0.92 };
let visibilityBound = false;

export function setAudioConfig(profile: SoundProfileId, acoustic?: AcousticTuning): void {
  currentProfile = profile;
  if (acoustic) currentAcoustic = acoustic;
}

function makeSoftClipCurve(amount = 1.16, samples = 1024): Float32Array<ArrayBuffer> {
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const norm = Math.tanh(amount);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * amount) / norm;
  }
  return curve;
}

function createReverbImpulse(ctx: AudioContext, duration = 0.86): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 2.8);
      const raw = (Math.random() * 2 - 1) * env;
      // Gentle warm damping around ~1650Hz
      lp = lp * 0.68 + raw * 0.32;
      data[i] = lp;
    }
  }
  return buf;
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 0.35);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Pink-ish noise for wind/wood transients
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.18) * 1.4;
  }
  return buf;
}

function ensurePipeline(): AudioPipeline | null {
  if (typeof window === 'undefined') return null;
  if (!pipeline) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC();
      const bus = ctx.createGain();
      bus.gain.value = 1.0;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 7200;
      lp.Q.value = 0.55;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve(1.16);
      shaper.oversample = '2x';

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -11;
      comp.knee.value = 15;
      comp.ratio.value = 5;
      comp.attack.value = 0.0025;
      comp.release.value = 0.16;

      const master = ctx.createGain();
      master.gain.value = 0.85;

      // Subtle room reverb parallel send
      const convolver = ctx.createConvolver();
      convolver.buffer = createReverbImpulse(ctx, 0.86);
      const revFilter = ctx.createBiquadFilter();
      revFilter.type = 'lowpass';
      revFilter.frequency.value = 1650;
      const wet = ctx.createGain();
      wet.gain.value = 0.24;

      const dry = ctx.createGain();
      dry.gain.value = 0.88;

      bus.connect(lp);
      lp.connect(shaper);
      shaper.connect(comp);
      comp.connect(dry);
      dry.connect(master);
      comp.connect(convolver);
      convolver.connect(revFilter);
      revFilter.connect(wet);
      wet.connect(master);
      master.connect(ctx.destination);

      pipeline = {
        ctx,
        bus,
        master,
        noiseBuffer: createNoiseBuffer(ctx),
      };

      if (!visibilityBound && typeof document !== 'undefined') {
        visibilityBound = true;
        document.addEventListener('visibilitychange', () => {
          if (!pipeline) return;
          if (document.hidden) {
            pipeline.ctx.suspend().catch(() => {});
          }
        });
      }
    } catch {
      return null;
    }
  }
  if (pipeline.ctx.state === 'suspended' && !document.hidden) {
    pipeline.ctx.resume().catch(() => {});
  }
  return pipeline;
}

function playOsc(
  p: AudioPipeline,
  freq: number,
  endFreq: number,
  duration: number,
  peak: number,
  type: OscillatorType,
  delay = 0
): void {
  const t0 = p.ctx.currentTime + delay;
  const osc = p.ctx.createOscillator();
  const gain = p.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(40, freq), t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(p.bus);
  osc.start(t0);
  osc.stop(t0 + duration + 0.025);
}

function playNoiseBurst(
  p: AudioPipeline,
  centerFreq: number,
  q: number,
  duration: number,
  peak: number,
  delay = 0
): void {
  const t0 = p.ctx.currentTime + delay;
  const src = p.ctx.createBufferSource();
  src.buffer = p.noiseBuffer;
  const filter = p.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = centerFreq;
  filter.Q.value = q;
  const gain = p.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(p.bus);
  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

function synthProfileKnock(
  p: AudioPipeline,
  profile: SoundProfileId,
  pitchMult: number,
  decayMult: number,
  strength: number
): void {
  const k = currentAcoustic.knock;
  switch (profile) {
    case 'wood':
      playOsc(p, 260 * pitchMult, 118 * pitchMult, 0.068 * decayMult, 0.14 * strength * k, 'triangle');
      playOsc(p, 520 * pitchMult, 240 * pitchMult, 0.03 * decayMult, 0.055 * strength, 'sine');
      playNoiseBurst(p, 980 * pitchMult, 2.2, 0.028 * decayMult, 0.07 * strength);
      break;
    case 'marble':
      playOsc(p, 820 * pitchMult, 690 * pitchMult, 0.055 * decayMult, 0.11 * strength * k, 'sine');
      playOsc(p, 1620 * pitchMult, 1380 * pitchMult, 0.032 * decayMult, 0.05 * strength, 'sine');
      playNoiseBurst(p, 2400 * pitchMult, 3.0, 0.02 * decayMult, 0.055 * strength);
      break;
    case 'wind':
      playNoiseBurst(p, 640 * pitchMult, 1.1, 0.11 * decayMult, 0.11 * strength);
      playOsc(p, 320 * pitchMult, 290 * pitchMult, 0.095 * decayMult, 0.045 * strength, 'sine');
      break;
    case 'crystal':
      playOsc(p, 740 * pitchMult, 740 * pitchMult, 0.22 * decayMult, 0.08 * strength, 'sine');
      playOsc(p, 740 * 2.756 * pitchMult, 740 * 2.756 * pitchMult, 0.14 * decayMult, 0.038 * strength, 'sine');
      break;
    case 'bamboo':
      playOsc(p, 390 * pitchMult, 310 * pitchMult, 0.09 * decayMult, 0.12 * strength * k, 'sine');
      playOsc(p, 780 * pitchMult, 520 * pitchMult, 0.04 * decayMult, 0.045 * strength, 'triangle');
      break;
    case 'brass':
      playOsc(p, 440 * pitchMult, 430 * pitchMult, 0.16 * decayMult, 0.085 * strength, 'triangle');
      playOsc(p, 880 * pitchMult, 860 * pitchMult, 0.1 * decayMult, 0.04 * strength, 'sine');
      playNoiseBurst(p, 3100, 4.0, 0.015, 0.035 * strength);
      break;
  }
}

export function playWoodPickup(enabled: boolean, weight: MaterialWeight = 'medium'): void {
  if (!enabled) return;
  const p = ensurePipeline();
  if (!p) return;
  const ws = WEIGHT_SCALE[weight];
  synthProfileKnock(p, currentProfile, currentAcoustic.pitch * ws.pitch * 1.16, currentAcoustic.decay * ws.decay * 0.72, 0.55);
}

export function playWoodSnap(enabled: boolean, weight: MaterialWeight = 'medium'): void {
  if (!enabled) return;
  const p = ensurePipeline();
  if (!p) return;
  const now = performance.now();
  if (now - lastPlaceTime < 2600) {
    streakIndex = Math.min(HARMONIC_STREAK.length - 1, streakIndex + 1);
  } else {
    streakIndex = 0;
  }
  lastPlaceTime = now;
  const streak = HARMONIC_STREAK[streakIndex];
  const ws = WEIGHT_SCALE[weight];
  synthProfileKnock(p, currentProfile, currentAcoustic.pitch * ws.pitch * streak, currentAcoustic.decay * ws.decay, 1.0);
}

export function playWoodDrop(enabled: boolean, weight: MaterialWeight = 'medium'): void {
  if (!enabled) return;
  const p = ensurePipeline();
  if (!p) return;
  const ws = WEIGHT_SCALE[weight];
  synthProfileKnock(p, currentProfile, currentAcoustic.pitch * ws.pitch * 0.78, currentAcoustic.decay * ws.decay * 0.85, 0.62);
}

export function playRotateSound(enabled: boolean, weight: MaterialWeight = 'medium'): void {
  if (!enabled) return;
  const p = ensurePipeline();
  if (!p) return;
  const ws = WEIGHT_SCALE[weight];
  synthProfileKnock(p, currentProfile, currentAcoustic.pitch * ws.pitch * 1.24, currentAcoustic.decay * ws.decay * 0.58, 0.45);
}

export function playHintSound(enabled: boolean): void {
  if (!enabled) return;
  const p = ensurePipeline();
  if (!p) return;
  const base = 523.25 * (currentProfile === 'crystal' ? 1.25 : 1.0);
  playOsc(p, base, base, 0.19, 0.075, 'sine', 0);
  playOsc(p, base * 1.25, base * 1.25, 0.24, 0.065, 'sine', 0.075);
}

export function playVictorySound(enabled: boolean): void {
  if (!enabled) return;
  const p = ensurePipeline();
  if (!p) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const oscType: OscillatorType = currentProfile === 'crystal' || currentProfile === 'marble' ? 'sine' : 'triangle';
  notes.forEach((f, i) => {
    playOsc(p, f, f, 0.34, 0.085, oscType, i * 0.085);
    if (currentProfile === 'crystal' || currentProfile === 'brass') {
      playOsc(p, f * 2.0, f * 2.0, 0.2, 0.025, 'sine', i * 0.085);
    }
  });
}

export function playHarmonyChime(enabled: boolean): void {
  if (!enabled) return;
  const p = ensurePipeline();
  if (!p) return;
  synthProfileKnock(p, currentProfile, currentAcoustic.pitch * 1.08, currentAcoustic.decay, 0.72);
  playOsc(p, 587.33 * currentAcoustic.pitch, 587.33 * currentAcoustic.pitch, 0.2, 0.045, 'sine', 0.06);
}
