const MUTE_STORAGE_KEY = 'rebirth_sfx_muted';

let audioCtx: AudioContext | null = null;
let mutedState = loadInitialMuted();

function loadInitialMuted(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isMuted(): boolean {
  return mutedState;
}

export function setMuted(muted: boolean): void {
  mutedState = muted;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUTE_STORAGE_KEY, String(muted));
    }
  } catch {
    // Ignore storage access errors
  }
}

export function toggleMuted(): boolean {
  setMuted(!mutedState);
  return mutedState;
}

interface ToneOptions {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  startOffset?: number;
  duration: number;
  gain?: number;
  attack?: number;
}

function playTone(ctx: AudioContext, opts: ToneOptions): void {
  const now = ctx.currentTime + (opts.startOffset ?? 0);
  const attack = opts.attack ?? 0.008;
  const peakGain = opts.gain ?? 0.14;

  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = opts.type ?? 'triangle';
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);
  }

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.linearRampToValueAtTime(peakGain, now + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

function playWoodTap(ctx: AudioContext, baseFreq: number, duration: number, gain: number): void {
  const now = ctx.currentTime;

  // Warm body thud
  playTone(ctx, {
    freq: baseFreq,
    endFreq: baseFreq * 0.45,
    type: 'sine',
    duration,
    gain,
    attack: 0.004,
  });

  // Crisp wooden transient via filtered short noise burst
  const sampleCount = Math.floor(ctx.sampleRate * 0.035);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    const decay = 1 - i / sampleCount;
    data[i] = (Math.random() * 2 - 1) * decay * decay;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(baseFreq * 3.2, now);
  filter.Q.setValueAtTime(2.5, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(gain * 0.55, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);

  noise.start(now);
  noise.stop(now + 0.04);
}

/** Tactile wooden click + soft chime when selecting a hex space */
export function playSelectTile(): void {
  if (mutedState) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playWoodTap(ctx, 320, 0.075, 0.14);
    playTone(ctx, {
      freq: 660,
      endFreq: 740,
      type: 'sine',
      startOffset: 0.015,
      duration: 0.09,
      gain: 0.06,
      attack: 0.005,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Solid wooden board-piece placement sound */
export function playPlaceTile(): void {
  if (mutedState) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playWoodTap(ctx, 210, 0.12, 0.24);
    playTone(ctx, {
      freq: 420,
      endFreq: 280,
      type: 'triangle',
      startOffset: 0.01,
      duration: 0.09,
      gain: 0.09,
      attack: 0.004,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Bright organic chime for farm cluster / port scoring */
export function playFarmScore(): void {
  if (mutedState) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, {
      freq: 523.25, // C5
      type: 'sine',
      startOffset: 0.02,
      duration: 0.22,
      gain: 0.11,
    });
    playTone(ctx, {
      freq: 659.25, // E5
      type: 'triangle',
      startOffset: 0.09,
      duration: 0.28,
      gain: 0.1,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Warm major-9th arpeggio chord when a settlement completes */
export function playSettlementComplete(): void {
  if (mutedState) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const notes = [392.0, 493.88, 587.33, 739.99, 880.0]; // G4 B4 D5 F#5 A5
    notes.forEach((freq, idx) => {
      playTone(ctx, {
        freq,
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        startOffset: idx * 0.055,
        duration: 0.48,
        gain: 0.095,
        attack: 0.01,
      });
    });
  } catch {
    // Ignore audio errors
  }
}

/** Highland brass/bell rising fanfare when taking control of a castle */
export function playCastleCapture(): void {
  if (mutedState) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const sequence = [
      { freq: 392.0, offset: 0.0, dur: 0.16, type: 'triangle' as OscillatorType, gain: 0.14 },
      { freq: 587.33, offset: 0.11, dur: 0.18, type: 'triangle' as OscillatorType, gain: 0.15 },
      { freq: 783.99, offset: 0.22, dur: 0.45, type: 'triangle' as OscillatorType, gain: 0.16 },
      { freq: 587.33, offset: 0.22, dur: 0.42, type: 'sine' as OscillatorType, gain: 0.09 },
      { freq: 1174.66, offset: 0.24, dur: 0.45, type: 'sine' as OscillatorType, gain: 0.06 },
    ];
    for (const n of sequence) {
      playTone(ctx, {
        freq: n.freq,
        type: n.type,
        startOffset: n.offset,
        duration: n.dur,
        gain: n.gain,
        attack: 0.012,
      });
    }
  } catch {
    // Ignore audio errors
  }
}

/** Celebratory resolving melody at the end of the game */
export function playGameOver(): void {
  if (mutedState) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const melody = [
      { freq: 523.25, offset: 0.0, dur: 0.2 }, // C5
      { freq: 587.33, offset: 0.16, dur: 0.2 }, // D5
      { freq: 659.25, offset: 0.32, dur: 0.22 }, // E5
      { freq: 783.99, offset: 0.5, dur: 0.28 }, // G5
      { freq: 1046.5, offset: 0.72, dur: 0.65 }, // C6
      { freq: 523.25, offset: 0.72, dur: 0.65 }, // C5 harmony
      { freq: 659.25, offset: 0.72, dur: 0.65 }, // E5 harmony
    ];
    for (const n of melody) {
      playTone(ctx, {
        freq: n.freq,
        type: 'triangle',
        startOffset: n.offset,
        duration: n.dur,
        gain: 0.11,
        attack: 0.015,
      });
    }
  } catch {
    // Ignore audio errors
  }
}
