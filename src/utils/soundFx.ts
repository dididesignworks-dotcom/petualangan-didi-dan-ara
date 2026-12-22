// Procedural Dark-Fantasy RPG SFX Engine (Web Audio API — zero external dependencies)

export type SfxKind =
  | 'dice'
  | 'crit'
  | 'fumble'
  | 'slash'
  | 'stagger'
  | 'stunned'
  | 'magic'
  | 'heal'
  | 'talk'
  | 'alert'
  | 'send'
  | 'quest';

let audioCtx: AudioContext | null = null;
let muted = false;

try {
  if (typeof window !== 'undefined') {
    muted = window.localStorage.getItem('dnd_sfx_muted') === '1';
  }
} catch {
  // ignore storage errors
}

export function isSfxMuted(): boolean {
  return muted;
}

export function setSfxMuted(next: boolean): void {
  muted = next;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('dnd_sfx_muted', next ? '1' : '0');
    }
  } catch {
    // ignore
  }
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    start?: number;
    duration: number;
    gain?: number;
  }
) {
  const now = ctx.currentTime + (opts.start || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);
  }
  const peak = opts.gain ?? 0.14;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(peak, now + Math.min(0.02, opts.duration * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

function playNoiseBurst(
  ctx: AudioContext,
  opts: {
    start?: number;
    duration: number;
    gain?: number;
    filterFreq?: number;
    filterType?: BiquadFilterType;
  }
) {
  const now = ctx.currentTime + (opts.start || 0);
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * opts.duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType || 'bandpass';
  filter.frequency.setValueAtTime(opts.filterFreq || 1200, now);

  const g = ctx.createGain();
  const peak = opts.gain ?? 0.14;
  g.gain.setValueAtTime(peak, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(now);
  src.stop(now + opts.duration + 0.02);
}

export function playSfx(kind: SfxKind | string): void {
  const ctx = getCtx();
  if (!ctx) return;

  switch (kind) {
    case 'dice': {
      // Polyhedral clatter clicks
      [0, 0.055, 0.115, 0.19, 0.28].forEach((offset, i) => {
        playNoiseBurst(ctx, {
          start: offset,
          duration: 0.04,
          gain: 0.11 - i * 0.012,
          filterFreq: 1600 + i * 260,
          filterType: 'bandpass',
        });
        playTone(ctx, {
          freq: 460 + (i % 3) * 140,
          endFreq: 260,
          type: 'triangle',
          start: offset,
          duration: 0.045,
          gain: 0.06,
        });
      });
      break;
    }

    case 'crit': {
      // Triumphant golden chord arpeggio
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        playTone(ctx, {
          freq,
          type: 'triangle',
          start: i * 0.065,
          duration: 0.55,
          gain: 0.14,
        });
      });
      playTone(ctx, { freq: 1567.98, type: 'sine', start: 0.22, duration: 0.65, gain: 0.09 });
      break;
    }

    case 'fumble': {
      // Low comedic descending thud
      playTone(ctx, { freq: 240, endFreq: 95, type: 'sawtooth', start: 0, duration: 0.28, gain: 0.11 });
      playTone(ctx, { freq: 170, endFreq: 72, type: 'triangle', start: 0.16, duration: 0.36, gain: 0.12 });
      break;
    }

    case 'slash':
    case 'hit': {
      // Blade whoosh + heavy impact
      playNoiseBurst(ctx, { start: 0, duration: 0.12, gain: 0.16, filterFreq: 2600, filterType: 'highpass' });
      playTone(ctx, { freq: 520, endFreq: 110, type: 'sawtooth', start: 0.03, duration: 0.16, gain: 0.11 });
      playTone(ctx, { freq: 135, endFreq: 42, type: 'sine', start: 0.07, duration: 0.24, gain: 0.22 });
      break;
    }

    case 'stagger': {
      // Heavy shield/body crunch + low tremor
      playNoiseBurst(ctx, { start: 0, duration: 0.22, gain: 0.2, filterFreq: 680, filterType: 'lowpass' });
      playTone(ctx, { freq: 150, endFreq: 46, type: 'sawtooth', start: 0, duration: 0.34, gain: 0.18 });
      playTone(ctx, { freq: 92, endFreq: 38, type: 'sine', start: 0.08, duration: 0.36, gain: 0.22 });
      break;
    }

    case 'stunned': {
      // Metallic daze ring + dizzy warble
      playTone(ctx, { freq: 880, endFreq: 760, type: 'sine', start: 0, duration: 0.55, gain: 0.11 });
      playTone(ctx, { freq: 1320, endFreq: 1120, type: 'triangle', start: 0.04, duration: 0.45, gain: 0.08 });
      playTone(ctx, { freq: 660, endFreq: 740, type: 'sine', start: 0.22, duration: 0.42, gain: 0.09 });
      break;
    }

    case 'magic':
    case 'buff': {
      // Ascending arcane crystalline shimmer
      [440, 554.37, 659.25, 880, 1108.73].forEach((freq, i) => {
        playTone(ctx, {
          freq,
          endFreq: freq * 1.04,
          type: 'sine',
          start: i * 0.055,
          duration: 0.45,
          gain: 0.09,
        });
      });
      break;
    }

    case 'heal': {
      // Warm gentle harp chime
      [392, 493.88, 587.33, 783.99].forEach((freq, i) => {
        playTone(ctx, {
          freq,
          type: 'triangle',
          start: i * 0.08,
          duration: 0.55,
          gain: 0.1,
        });
      });
      break;
    }

    case 'talk':
    case 'npc': {
      // Soft tavern bell / parchment chime
      playTone(ctx, { freq: 587.33, type: 'sine', start: 0, duration: 0.24, gain: 0.08 });
      playTone(ctx, { freq: 880, type: 'triangle', start: 0.07, duration: 0.32, gain: 0.07 });
      break;
    }

    case 'alert':
    case 'ambush': {
      // Dramatic low brass / war drum sting
      playTone(ctx, { freq: 146.83, endFreq: 138, type: 'sawtooth', start: 0, duration: 0.48, gain: 0.13 });
      playTone(ctx, { freq: 220, endFreq: 207, type: 'sawtooth', start: 0.06, duration: 0.44, gain: 0.11 });
      playNoiseBurst(ctx, { start: 0, duration: 0.16, gain: 0.14, filterFreq: 420, filterType: 'lowpass' });
      break;
    }

    case 'quest': {
      // Heroic discovery motif
      [523.25, 659.25, 987.77].forEach((freq, i) => {
        playTone(ctx, {
          freq,
          type: 'triangle',
          start: i * 0.09,
          duration: 0.48,
          gain: 0.11,
        });
      });
      break;
    }

    case 'send':
    default: {
      playTone(ctx, { freq: 520, endFreq: 680, type: 'sine', start: 0, duration: 0.09, gain: 0.06 });
      break;
    }
  }
}
