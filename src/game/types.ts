export type GamePhase = 'title' | 'playing' | 'paused';

export type AvatarId = 'tom' | 'milo' | 'luna' | 'bolt';

export type VoiceEffectId =
  | 'classic'
  | 'chipmunk'
  | 'giant'
  | 'robot'
  | 'echo'
  | 'alien'
  | 'radio'
  | 'fast';

export type PetAnimation =
  | 'idle'
  | 'talk'
  | 'listen'
  | 'happy'
  | 'laugh'
  | 'pet'
  | 'dance'
  | 'jump'
  | 'eat'
  | 'sleep';

export type InteractionAction =
  | 'pet'
  | 'tickle'
  | 'feed'
  | 'dance'
  | 'jump'
  | 'sleep'
  | 'mimic';

export type DockTab = 'voice' | 'translate' | 'avatars' | 'actions';

export type CameraPreset = 'front' | 'closeup' | 'studio';

export type StudioMood = 'day' | 'sunset' | 'night';

export interface VoicePreset {
  id: VoiceEffectId;
  label: string;
  pitchRate: number; // Playback pitch/rate multiplier (e.g. 1.38 = classic cute Tom)
  speedFactor: number; // Extra tempo nudge
  clarityBoost: boolean; // Clean studio bandpass/compressor
  echoMix: number; // 0..0.75
  echoDelaySec: number;
  robotRingHz: number; // 0 = disabled
  radioBandpass: boolean;
  chorusDepth: number; // 0..1
  desc: string;
}

export interface AvatarDefinition {
  id: AvatarId;
  name: string;
  species: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  eyeColor: string;
  defaultVoice: VoiceEffectId;
}

export interface TranslationLanguage {
  code: string;
  label: string;
  nativeLabel: string;
}

export interface PetStats {
  happiness: number; // 0..100
  energy: number; // 0..100
  hunger: number; // 0..100 (100 = full)
  coins: number;
  xp: number;
  level: number;
  streak: number;
  mimicCount: number;
  bestStreak: number;
}

export interface PersistentProgress {
  avatarId: AvatarId;
  voiceId: VoiceEffectId;
  pitchOffset: number; // -0.4..+0.6
  speedOffset: number; // -0.3..+0.5
  cleanFilter: boolean;
  autoMimic: boolean;
  muted: boolean;
  stats: PetStats;
}
