import { VOICE_PRESETS } from './config';
import { InteractionAction, PersistentProgress, PetAnimation, PetStats, StudioMood, VoiceEffectId } from './types';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getVoicePreset(id: VoiceEffectId) {
  return VOICE_PRESETS.find((v) => v.id === id) ?? VOICE_PRESETS[0];
}

export function computeEffectivePlaybackRate(
  voiceId: VoiceEffectId,
  pitchOffset: number,
  speedOffset: number
): number {
  const preset = getVoicePreset(voiceId);
  const combined = preset.pitchRate * preset.speedFactor + pitchOffset + speedOffset * 0.5;
  return clamp(Number(combined.toFixed(3)), 0.5, 2.35);
}

export function computeLevelFromXp(xp: number): { level: number; xpIntoLevel: number; xpForNext: number } {
  const safeXp = Math.max(0, Math.floor(xp));
  const xpForNext = 120;
  const level = Math.floor(safeXp / xpForNext) + 1;
  return {
    level,
    xpIntoLevel: safeXp % xpForNext,
    xpForNext,
  };
}

export interface ActionResult {
  stats: PetStats;
  animation: PetAnimation;
  caption: string;
  soundCue: 'purr' | 'giggle' | 'chomp' | 'groove' | 'boing' | 'yawn' | 'mimic';
}

export function applyInteractionAction(
  current: PetStats,
  action: InteractionAction,
  isSleeping: boolean
): ActionResult {
  let happiness = current.happiness;
  let energy = current.energy;
  let hunger = current.hunger;
  let coins = current.coins;
  let xp = current.xp;
  let streak = current.streak + 1;
  let mimicCount = current.mimicCount;
  let animation: PetAnimation = 'happy';
  let caption = '';
  let soundCue: ActionResult['soundCue'] = 'purr';

  switch (action) {
    case 'pet':
      happiness = clamp(happiness + 8, 0, 100);
      energy = clamp(energy + 2, 0, 100);
      coins += 6;
      xp += 12;
      animation = 'pet';
      caption = 'Purrr... that feels so cozy!';
      soundCue = 'purr';
      break;
    case 'tickle':
      happiness = clamp(happiness + 10, 0, 100);
      energy = clamp(energy - 4, 0, 100);
      coins += 8;
      xp += 14;
      animation = 'laugh';
      caption = 'Hehehe! Stop, that tickles!';
      soundCue = 'giggle';
      break;
    case 'feed':
      hunger = clamp(hunger + 22, 0, 100);
      happiness = clamp(happiness + 6, 0, 100);
      energy = clamp(energy + 8, 0, 100);
      coins = Math.max(0, coins + 4);
      xp += 15;
      animation = 'eat';
      caption = 'Yum! Crunchy treat time!';
      soundCue = 'chomp';
      break;
    case 'dance':
      happiness = clamp(happiness + 12, 0, 100);
      energy = clamp(energy - 9, 0, 100);
      hunger = clamp(hunger - 4, 0, 100);
      coins += 10;
      xp += 18;
      animation = 'dance';
      caption = 'Let us groove together!';
      soundCue = 'groove';
      break;
    case 'jump':
      happiness = clamp(happiness + 7, 0, 100);
      energy = clamp(energy - 6, 0, 100);
      coins += 5;
      xp += 10;
      animation = 'jump';
      caption = 'Boing! High jump!';
      soundCue = 'boing';
      break;
    case 'sleep':
      if (isSleeping) {
        energy = clamp(energy + 16, 0, 100);
        happiness = clamp(happiness + 4, 0, 100);
        animation = 'happy';
        caption = 'Good morning! Ready to play!';
        soundCue = 'boing';
      } else {
        energy = clamp(energy + 24, 0, 100);
        animation = 'sleep';
        caption = 'Zzz... quick power nap!';
        soundCue = 'yawn';
      }
      streak = current.streak;
      break;
    case 'mimic':
      happiness = clamp(happiness + 6, 0, 100);
      coins += 12;
      xp += 20;
      mimicCount += 1;
      animation = 'talk';
      caption = 'Repeating you loud and clear!';
      soundCue = 'mimic';
      break;
  }

  const { level } = computeLevelFromXp(xp);
  const bestStreak = Math.max(current.bestStreak, streak);

  return {
    stats: {
      happiness,
      energy,
      hunger,
      coins,
      xp,
      level,
      streak,
      mimicCount,
      bestStreak,
    },
    animation,
    caption,
    soundCue,
  };
}

export function getMoodLabel(stats: PetStats, isSleeping: boolean): string {
  if (isSleeping) return 'Resting';
  if (stats.hunger < 30) return 'Hungry';
  if (stats.energy < 25) return 'Sleepy';
  if (stats.happiness >= 80) return 'Joyful';
  if (stats.happiness >= 55) return 'Happy';
  return 'Calm';
}

export function mergeStoredProgress(raw: unknown, fallback: PersistentProgress): PersistentProgress {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<PersistentProgress>;
  const validAvatars = new Set(['tom', 'milo', 'luna', 'bolt']);
  const validVoices = new Set(VOICE_PRESETS.map((v) => v.id));

  const statsObj = (obj.stats && typeof obj.stats === 'object' ? obj.stats : {}) as Partial<PetStats>;
  const xp = typeof statsObj.xp === 'number' && Number.isFinite(statsObj.xp) ? Math.max(0, statsObj.xp) : fallback.stats.xp;

  return {
    avatarId: typeof obj.avatarId === 'string' && validAvatars.has(obj.avatarId) ? obj.avatarId : fallback.avatarId,
    voiceId: typeof obj.voiceId === 'string' && validVoices.has(obj.voiceId as VoiceEffectId) ? obj.voiceId as VoiceEffectId : fallback.voiceId,
    pitchOffset: typeof obj.pitchOffset === 'number' ? clamp(obj.pitchOffset, -0.4, 0.6) : fallback.pitchOffset,
    speedOffset: typeof obj.speedOffset === 'number' ? clamp(obj.speedOffset, -0.3, 0.5) : fallback.speedOffset,
    cleanFilter: typeof obj.cleanFilter === 'boolean' ? obj.cleanFilter : fallback.cleanFilter,
    autoMimic: typeof obj.autoMimic === 'boolean' ? obj.autoMimic : fallback.autoMimic,
    muted: typeof obj.muted === 'boolean' ? obj.muted : fallback.muted,
    stats: {
      happiness: typeof statsObj.happiness === 'number' ? clamp(Math.round(statsObj.happiness), 0, 100) : fallback.stats.happiness,
      energy: typeof statsObj.energy === 'number' ? clamp(Math.round(statsObj.energy), 0, 100) : fallback.stats.energy,
      hunger: typeof statsObj.hunger === 'number' ? clamp(Math.round(statsObj.hunger), 0, 100) : fallback.stats.hunger,
      coins: typeof statsObj.coins === 'number' ? Math.max(0, Math.round(statsObj.coins)) : fallback.stats.coins,
      xp,
      level: computeLevelFromXp(xp).level,
      streak: typeof statsObj.streak === 'number' ? Math.max(0, Math.round(statsObj.streak)) : fallback.stats.streak,
      mimicCount: typeof statsObj.mimicCount === 'number' ? Math.max(0, Math.round(statsObj.mimicCount)) : fallback.stats.mimicCount,
      bestStreak: typeof statsObj.bestStreak === 'number' ? Math.max(0, Math.round(statsObj.bestStreak)) : fallback.stats.bestStreak,
    },
  };
}

/**
 * Pure Float32 -> Int16 PCM base64 encoding helper for Live API 16kHz audio streaming.
 */
export function float32ToPcm16Bytes(samples: Float32Array): Uint8Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = clamp(samples[i], -1, 1);
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return new Uint8Array(out.buffer);
}

/**
 * Pure Int16 PCM -> Float32 conversion for 24kHz Live API audio playback.
 */
export function pcm16BytesToFloat32(bytes: Uint8Array): Float32Array<ArrayBuffer> {
  const count = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, count * 2);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

/**
 * Normalize & trim silent leading/trailing samples so instant voice mimic plays cleanly with zero dead air.
 */
export function trimAndNormalizeSamples(samples: Float32Array, threshold = 0.014, targetPeak = 0.88): Float32Array<ArrayBuffer> {
  if (samples.length === 0) return new Float32Array(0);
  let start = 0;
  let end = samples.length - 1;

  while (start < end && Math.abs(samples[start]) < threshold) start++;
  while (end > start && Math.abs(samples[end]) < threshold) end--;

  // Add subtle 30ms pad around speech if available
  const pad = Math.min(1200, Math.floor(samples.length * 0.04));
  start = Math.max(0, start - pad);
  end = Math.min(samples.length - 1, end + pad);

  const length = Math.max(1, end - start + 1);
  let peak = 0;
  for (let i = start; i <= end; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }

  const out = new Float32Array(length);
  const gain = peak > 0.008 ? Math.min(targetPeak / peak, 4.0) : 1.0;

  // Apply gentle fade in/out to avoid click artifacts
  const fadeLen = Math.min(240, Math.floor(length / 6));
  for (let i = 0; i < length; i++) {
    let env = 1;
    if (i < fadeLen) env = i / fadeLen;
    else if (i > length - fadeLen) env = (length - i) / fadeLen;
    out[i] = clamp(samples[start + i] * gain * env, -0.98, 0.98);
  }
  return out;
}

export function computeRmsEnergy(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Cycle studio atmosphere mood: day -> sunset -> night -> day.
 */
export function cycleStudioMood(current: StudioMood): StudioMood {
  if (current === 'day') return 'sunset';
  if (current === 'sunset') return 'night';
  return 'day';
}

/**
 * Compress arbitrary FFT byte spectrum (0..255) into a clean normalized bar array (0.08..1.0).
 */
export function normalizeSpectrumBars(fftBytes: Uint8Array, barCount: number): number[] {
  const safeCount = Math.max(1, Math.floor(barCount));
  if (fftBytes.length === 0) return Array.from({ length: safeCount }, () => 0.08);
  const out: number[] = [];
  const step = Math.max(1, Math.floor(fftBytes.length / safeCount));
  for (let i = 0; i < safeCount; i++) {
    let peak = 0;
    const start = i * step;
    const end = Math.min(fftBytes.length, start + step);
    for (let j = start; j < end; j++) {
      if (fftBytes[j] > peak) peak = fftBytes[j];
    }
    const norm = clamp(peak / 210, 0, 1);
    out.push(Number(clamp(0.08 + norm * 0.92, 0.08, 1).toFixed(3)));
  }
  return out;
}
