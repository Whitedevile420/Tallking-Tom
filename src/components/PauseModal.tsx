import React, { useState } from 'react';
import { Download, Home, Play, RotateCcw } from 'lucide-react';
import { PetStats } from '../game/types';

interface PauseModalProps {
  avatarName: string;
  stats: PetStats;
  canInstall: boolean;
  isIOS: boolean;
  isInstalled: boolean;
  onInstall: () => void;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onResetProgress: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  avatarName,
  stats,
  canInstall,
  isIOS,
  isInstalled,
  onInstall,
  onResume,
  onRestart,
  onTitle,
  onResetProgress,
}) => {
  const [showIosTip, setShowIosTip] = useState(false);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#2f241c]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#fbf5ea] border border-[#2f241c]/15 p-6 shadow-[0_20px_50px_rgba(36,28,20,0.28)] flex flex-col gap-5">
        <div>
          <h2 id="pause-modal-title" className="text-2xl font-bold font-[Fredoka,sans-serif] text-[#2f241c]">
            Paused
          </h2>
          <p className="text-xs text-[#6d5b4d] mt-0.5">
            {avatarName} · Level {stats.level} · Android & PC Ready
          </p>
        </div>

        {/* Tabular stats summary */}
        <div className="grid grid-cols-3 gap-2 text-center border-y border-[#2f241c]/10 py-3">
          <div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#2f241c]">{stats.coins}</div>
            <div className="text-[11px] text-[#6d5b4d]">Coins</div>
          </div>
          <div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#2f241c]">{stats.mimicCount}</div>
            <div className="text-[11px] text-[#6d5b4d]">Mimics</div>
          </div>
          <div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#2f241c]">{stats.bestStreak}</div>
            <div className="text-[11px] text-[#6d5b4d]">Best Streak</div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#d96338] text-[#fffaf2] font-semibold text-sm hover:bg-[#c8562d] transition cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>Resume Play</span>
          </button>

          {!isInstalled && canInstall && (
            <button
              type="button"
              onClick={onInstall}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#2c8b8b] text-white font-semibold text-sm hover:bg-[#237575] transition cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Install for Android / PC</span>
            </button>
          )}

          {!isInstalled && !canInstall && isIOS && (
            <button
              type="button"
              onClick={() => setShowIosTip((prev) => !prev)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-white text-[#2f241c] border border-[#2f241c]/15 font-semibold text-sm hover:bg-[#f6efe2] transition cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Install on iPhone / iPad</span>
            </button>
          )}

          {showIosTip && (
            <p className="text-xs text-[#5d4c3e] bg-white/80 rounded-lg p-2.5 border border-[#2f241c]/10">
              Tap <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-white/85 text-[#2f241c] border border-[#2f241c]/14 font-semibold text-xs hover:bg-white transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Quick Restart</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-white/85 text-[#2f241c] border border-[#2f241c]/14 font-semibold text-xs hover:bg-white transition cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Title Screen</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onResetProgress}
            className="text-xs text-[#8a6a58] hover:text-[#9f2d22] py-1 transition cursor-pointer"
          >
            Reset saved coins & stats
          </button>
        </div>

        <p className="text-center text-[11px] text-[#6d5b4d] pt-1 border-t border-[#2f241c]/10">
          Developed by <span className="font-semibold text-[#2f241c]">Dk Enterprisess Coder Dk</span>
        </p>
      </div>
    </div>
  );
};
