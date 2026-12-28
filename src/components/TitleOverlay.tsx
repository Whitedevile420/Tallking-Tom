import React from 'react';
import { Download, Play } from 'lucide-react';

interface TitleOverlayProps {
  onStart: () => void;
  canInstall: boolean;
  onInstall: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ onStart, canInstall, onInstall }) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 pointer-events-none">
      {/* Upper-left Title Lockup over calm negative space */}
      <div className="flex flex-col items-start max-w-md pointer-events-auto">
        <svg
          viewBox="0 0 360 118"
          className="w-[260px] sm:w-[340px] h-auto drop-shadow-[0_4px_0_rgba(47,36,28,0.16)]"
          role="img"
          aria-label="My Talking Tom 3D"
        >
          {/* Playful cat-ear badge accent */}
          <path
            d="M28 32 L18 6 L48 22 Z"
            fill="#d96338"
            stroke="#2f241c"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M66 22 L92 6 L84 32 Z"
            fill="#d96338"
            stroke="#2f241c"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <rect
            x="16"
            y="22"
            width="80"
            height="30"
            rx="15"
            fill="#2f241c"
          />
          <text
            x="56"
            y="43"
            textAnchor="middle"
            fill="#fff8ec"
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="16"
            letterSpacing="1.2"
          >
            3D PET
          </text>

          {/* Main title wordmark */}
          <text
            x="14"
            y="96"
            fill="#2f241c"
            stroke="#fffaf2"
            strokeWidth="7"
            paintOrder="stroke fill"
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="48"
            letterSpacing="-0.5"
          >
            Talking Tom
          </text>
        </svg>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 py-3 rounded-xl bg-[#d96338] text-[#fffaf2] font-semibold text-base tracking-wide shadow-[0_4px_0_#9b3f1e,0_10px_24px_rgba(47,36,28,0.22)] hover:bg-[#c8562d] active:translate-y-[2px] active:shadow-[0_2px_0_#9b3f1e] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f241c] whitespace-nowrap shrink-0"
          >
            <Play className="w-5 h-5 fill-current" aria-hidden="true" />
            <span>Play Now</span>
          </button>

          {canInstall && (
            <button
              type="button"
              onClick={onInstall}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl bg-[#fffaf2]/95 text-[#2f241c] font-semibold text-sm border border-[#2f241c]/15 shadow-[0_3px_12px_rgba(47,36,28,0.12)] hover:bg-[#fffaf2] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Install App</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom flat control hint & developer credit */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs sm:text-[13px] font-medium text-[#2f241c]/80">
        <p className="tracking-normal">
          Tap Tom to Pet · Hold Mic to Mimic · Space Jump · Esc Pause
        </p>
        <p className="text-[#2f241c]/70">
          By <span className="font-semibold text-[#2f241c]">Dk Enterprisess Coder Dk</span>
        </p>
      </div>
    </div>
  );
};
