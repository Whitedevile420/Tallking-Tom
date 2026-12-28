import React from 'react';
import { Camera, Moon, Pause, Sun, Sunset, Volume2, VolumeX } from 'lucide-react';
import { CameraPreset, PetStats, StudioMood } from '../game/types';
import { getMoodLabel } from '../game/rules';

interface CornerHudProps {
  avatarName: string;
  stats: PetStats;
  isSleeping: boolean;
  muted: boolean;
  cameraPreset: CameraPreset;
  studioMood: StudioMood;
  caption: string;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onCycleStudioMood: () => void;
  onPause: () => void;
}

export const CornerHud: React.FC<CornerHudProps> = ({
  avatarName,
  stats,
  isSleeping,
  muted,
  cameraPreset,
  studioMood,
  caption,
  onToggleMute,
  onCycleCamera,
  onCycleStudioMood,
  onPause,
}) => {
  const mood = getMoodLabel(stats, isSleeping);

  return (
    <div className="fixed inset-x-0 top-0 z-20 p-3 sm:p-5 pointer-events-none flex items-start justify-between gap-3">
      {/* Top-left compact stats cluster (solid/rgba surface, no backdrop-filter, tabular-nums) */}
      <div className="pointer-events-auto flex flex-col gap-1.5 rounded-2xl bg-[#fbf5ea]/92 border border-[#2f241c]/12 px-3.5 py-2.5 shadow-[0_6px_18px_rgba(47,36,28,0.12)] max-w-[230px] sm:max-w-none">
        <div className="flex items-center gap-2 text-xs text-[#5d4c3e]">
          <span className="font-semibold text-[#2f241c] text-sm font-[Fredoka,sans-serif]">{avatarName}</span>
          <span aria-hidden="true">·</span>
          <span>{mood}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums font-mono text-[11px] font-semibold text-[#2f241c]">
            Lv {stats.level}
          </span>
        </div>

        <div className="flex items-center gap-3.5 text-xs font-mono tabular-nums text-[#2f241c]">
          <span className="inline-flex items-center gap-1" title="Happiness">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
              <path
                d="M12 21s-7-4.4-9.2-8.4C1.2 9.4 3 5.5 6.8 5.1c2-.2 3.8.8 5.2 2.4 1.4-1.6 3.2-2.6 5.2-2.4 3.8.4 5.6 4.3 4 7.5C19 16.6 12 21 12 21z"
                fill="#d96338"
                stroke="#2f241c"
                strokeWidth="1.6"
              />
            </svg>
            <strong className="font-semibold">{Math.round(stats.happiness)}</strong>
          </span>

          <span className="inline-flex items-center gap-1" title="Energy">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
              <path
                d="M13 2L4 14h6l-1 8 11-13h-6l-1-7z"
                fill="#2c8b8b"
                stroke="#2f241c"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            <strong className="font-semibold">{Math.round(stats.energy)}</strong>
          </span>

          <span className="inline-flex items-center gap-1" title="Coins">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
              <circle cx="12" cy="12" r="9" fill="#e6b64c" stroke="#2f241c" strokeWidth="1.8" />
              <circle cx="12" cy="12" r="4.5" fill="#fff2c2" />
            </svg>
            <strong className="font-semibold">{Math.round(stats.coins)}</strong>
          </span>
        </div>
      </div>

      {/* Centered transient speech caption when non-empty (hidden on very small narrow top row by wrapping cleanly below) */}
      {caption && (
        <div
          className="hidden md:flex items-center max-w-md rounded-2xl bg-[#2f241c]/90 text-[#fff8ec] px-4 py-2 text-sm font-medium shadow-[0_8px_20px_rgba(47,36,28,0.2)] text-center"
          role="status"
          aria-live="polite"
        >
          <span>{caption}</span>
        </div>
      )}

      {/* Top-right compact square utility buttons */}
      <div className="pointer-events-auto flex items-center gap-2 shrink-0">
        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
          title={muted ? 'Unmute (M)' : 'Mute (M)'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-11 h-11 rounded-xl bg-[#fbf5ea]/92 border border-[#2f241c]/14 text-[#2f241c] flex items-center justify-center shadow-[0_4px_12px_rgba(47,36,28,0.12)] hover:bg-[#fffaf2] active:scale-95 transition cursor-pointer"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label={`Change studio lighting, current ${studioMood} (L)`}
          title={`Lighting: ${studioMood} (L)`}
          onClick={(e) => {
            e.currentTarget.blur();
            onCycleStudioMood();
          }}
          className="w-11 h-11 rounded-xl bg-[#fbf5ea]/92 border border-[#2f241c]/14 text-[#2f241c] flex items-center justify-center shadow-[0_4px_12px_rgba(47,36,28,0.12)] hover:bg-[#fffaf2] active:scale-95 transition cursor-pointer"
        >
          {studioMood === 'night' ? (
            <Moon className="w-5 h-5" />
          ) : studioMood === 'sunset' ? (
            <Sunset className="w-5 h-5 text-[#c8562d]" />
          ) : (
            <Sun className="w-5 h-5 text-[#c9881c]" />
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label={`Change camera angle, current ${cameraPreset} (C)`}
          title={`Camera: ${cameraPreset} (C)`}
          onClick={(e) => {
            e.currentTarget.blur();
            onCycleCamera();
          }}
          className="w-11 h-11 rounded-xl bg-[#fbf5ea]/92 border border-[#2f241c]/14 text-[#2f241c] flex items-center justify-center shadow-[0_4px_12px_rgba(47,36,28,0.12)] hover:bg-[#fffaf2] active:scale-95 transition cursor-pointer"
        >
          <Camera className="w-5 h-5" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause menu (P)"
          title="Pause & Settings (P)"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="w-11 h-11 rounded-xl bg-[#fbf5ea]/92 border border-[#2f241c]/14 text-[#2f241c] flex items-center justify-center shadow-[0_4px_12px_rgba(47,36,28,0.12)] hover:bg-[#fffaf2] active:scale-95 transition cursor-pointer"
        >
          <Pause className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
