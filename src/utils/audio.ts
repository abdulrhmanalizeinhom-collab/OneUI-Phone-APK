const DTMF_FREQS: Record<string, [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  '*': [941, 1209],
  '0': [941, 1336],
  '#': [941, 1477],
  '+': [941, 1336],
};

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playDTMF(digit: string, durationMs = 110): void {
  const freqs = DTMF_FREQS[digit];
  if (!freqs) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
    gain.connect(ctx.destination);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.value = freqs[0];
    osc2.frequency.value = freqs[1];
    osc1.connect(gain);
    osc2.connect(gain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationMs / 1000 + 0.02);
    osc2.stop(now + durationMs / 1000 + 0.02);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export function playEndCallTone(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.25);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.3);
  } catch {
    // Ignore audio errors
  }
}

export function playConnectTone(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.07);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.18);
  } catch {
    // Ignore audio errors
  }
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeLoopTimer: number | null = null;
let activeVibrateTimer: number | null = null;

export function stopActiveRingtone(): void {
  if (activeLoopTimer !== null) {
    window.clearInterval(activeLoopTimer);
    activeLoopTimer = null;
  }
  if (activeVibrateTimer !== null) {
    window.clearInterval(activeVibrateTimer);
    activeVibrateTimer = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
}

export function getVibrationPatternArray(id: string): number[] {
  switch (id) {
    case 'basic':
      return [450, 250, 450, 250];
    case 'heartbeat':
      return [120, 80, 120, 450, 120, 80, 120];
    case 'zigzag':
      return [150, 60, 250, 60, 150, 60, 350];
    case 'ticktock':
      return [80, 180, 80, 180, 80, 180];
    case 'none':
    default:
      return [];
  }
}

export function playRingtonePreview(preset: string, volume = 0.7): void {
  if (preset === 'quiet') {
    triggerHaptic([120, 80, 120]);
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) return;
  const vol = Math.max(0.02, Math.min(1, volume)) * 0.14;
  const now = ctx.currentTime;

  const scheduleTone = (
    freq: number,
    start: number,
    dur: number,
    type: OscillatorType = 'sine',
    gainScale = 1
  ) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol * gainScale, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(gain);
    osc.start(start);
    osc.stop(start + dur + 0.04);
  };

  try {
    switch (preset) {
      case 'over_the_horizon': {
        // Warm ascending Galaxy-inspired 6-note motif + soft pad chord
        const pad = [261.63, 329.63, 392.0];
        pad.forEach((f) => scheduleTone(f, now, 1.5, 'sine', 0.28));
        const melody: [number, number, number][] = [
          [523.25, 0.0, 0.3],
          [587.33, 0.22, 0.28],
          [659.25, 0.44, 0.32],
          [783.99, 0.68, 0.36],
          [1046.5, 0.94, 0.62],
          [987.77, 1.18, 0.42],
        ];
        melody.forEach(([f, offset, d]) => {
          scheduleTone(f, now + offset, d, 'triangle', 0.85);
          scheduleTone(f * 2, now + offset, d * 0.7, 'sine', 0.22);
        });
        break;
      }
      case 'galaxy_bells': {
        // Sparkling crystalline Galaxy Bells arpeggio
        const notes = [659.25, 880, 987.77, 1318.5, 987.77, 1318.5, 1567.98];
        notes.forEach((f, idx) => {
          const t = now + idx * 0.16;
          scheduleTone(f, t, 0.55, 'sine', 0.72);
          scheduleTone(f * 2, t, 0.28, 'sine', 0.18);
        });
        break;
      }
      case 'morning_flower': {
        // Gentle bright morning pluck
        const seq: [number, number][] = [
          [587.33, 0.0],
          [739.99, 0.18],
          [880.0, 0.36],
          [1174.66, 0.56],
          [880.0, 0.78],
          [987.77, 0.94],
          [1174.66, 1.12],
        ];
        seq.forEach(([f, offset]) => {
          scheduleTone(f, now + offset, 0.4, 'triangle', 0.68);
        });
        break;
      }
      case 'atomic_bell': {
        // Crisp modern dual bell rhythm
        const hits: [number, number][] = [
          [783.99, 0.0],
          [1046.5, 0.12],
          [783.99, 0.32],
          [1046.5, 0.44],
          [1174.66, 0.68],
          [1567.98, 0.84],
        ];
        hits.forEach(([f, offset]) => {
          scheduleTone(f, now + offset, 0.28, 'sine', 0.8);
          scheduleTone(f * 1.5, now + offset, 0.14, 'triangle', 0.25);
        });
        break;
      }
      case 'orbit': {
        // Smooth ambient One UI sci-fi pulse
        scheduleTone(392.0, now, 0.8, 'sine', 0.55);
        scheduleTone(587.33, now + 0.15, 0.7, 'triangle', 0.45);
        scheduleTone(783.99, now + 0.35, 0.75, 'sine', 0.55);
        scheduleTone(1174.66, now + 0.6, 0.8, 'sine', 0.38);
        break;
      }
      case 'classic': {
        scheduleTone(523.25, now, 0.22);
        scheduleTone(659.25, now + 0.18, 0.22);
        scheduleTone(783.99, now + 0.36, 0.28);
        scheduleTone(1046.5, now + 0.56, 0.38);
        break;
      }
      case 'chime': {
        scheduleTone(587.33, now, 0.45, 'triangle');
        scheduleTone(880, now + 0.22, 0.5, 'sine');
        scheduleTone(1174.66, now + 0.48, 0.6, 'sine');
        break;
      }
      case 'pulse': {
        for (let i = 0; i < 4; i++) {
          scheduleTone(698.46, now + i * 0.18, 0.1, 'triangle');
        }
        break;
      }
      default: {
        scheduleTone(523.25, now, 0.28);
        scheduleTone(783.99, now + 0.2, 0.34);
      }
    }
  } catch {
    // Ignore audio errors
  }
}

export function playCustomAudioBlob(blob: Blob, volume = 0.7, loop = false): HTMLAudioElement {
  stopActiveRingtone();
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.volume = Math.max(0.05, Math.min(1, volume));
  audio.loop = loop;
  activeAudioUrl = url;
  activeAudioEl = audio;
  if (!loop) {
    audio.onended = () => {
      if (activeAudioUrl === url) {
        stopActiveRingtone();
      }
    };
  }
  audio.play().catch(() => {});
  return audio;
}

export function startRingtoneLoop(options: {
  preset: string;
  volume: number;
  vibrationPattern?: string;
  customBlob?: Blob | null;
}): () => void {
  stopActiveRingtone();
  const { preset, volume, vibrationPattern = 'basic', customBlob } = options;

  const vibArr = getVibrationPatternArray(vibrationPattern);
  if (vibArr.length > 0) {
    triggerHaptic(vibArr);
    activeVibrateTimer = window.setInterval(() => {
      triggerHaptic(vibArr);
    }, 2200);
  }

  if (preset === 'custom' && customBlob) {
    playCustomAudioBlob(customBlob, volume, true);
  } else if (preset !== 'quiet') {
    playRingtonePreview(preset, volume);
    activeLoopTimer = window.setInterval(() => {
      playRingtonePreview(preset, volume);
    }, 2100);
  }

  return () => stopActiveRingtone();
}

export function triggerHaptic(pattern: number | number[] = 12): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors
    }
  }
}


