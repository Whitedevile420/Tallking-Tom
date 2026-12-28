import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cookie,
  Ear,
  Globe,
  Hand,
  Mic,
  MicOff,
  Moon,
  Music,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Sun,
  Users,
  Volume2,
  Zap,
} from 'lucide-react';
import { AVATARS, LIVE_VOICE_OPTIONS, TRANSLATION_LANGUAGES, VOICE_PRESETS } from '../game/config';
import { computeEffectivePlaybackRate } from '../game/rules';
import { AvatarId, DockTab, InteractionAction, VoiceEffectId } from '../game/types';

interface BottomDockProps {
  activeTab: DockTab;
  setActiveTab: (tab: DockTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  // Voice
  voiceId: VoiceEffectId;
  onSelectVoice: (id: VoiceEffectId) => void;
  pitchOffset: number;
  onPitchOffsetChange: (val: number) => void;
  speedOffset: number;
  onSpeedOffsetChange: (val: number) => void;
  cleanFilter: boolean;
  onToggleCleanFilter: () => void;
  autoMimic: boolean;
  onToggleAutoMimic: () => void;
  voiceState: 'idle' | 'listening' | 'recording' | 'speaking';
  voiceError: string | null;
  hasLastClip: boolean;
  spectrumBars: number[];
  onToggleRecord: () => void;
  onReplayLast: () => void;
  // Low-latency chat
  chatBusy: boolean;
  onSendChat: (text: string) => void;
  // Live Translate
  translateStatus: 'stopped' | 'connecting' | 'live' | 'error';
  translateLang: string;
  onTranslateLangChange: (code: string) => void;
  translateVoice: string;
  onTranslateVoiceChange: (v: string) => void;
  translateInputText: string;
  translateOutputText: string;
  translateError: string | null;
  onToggleTranslate: () => void;
  // Avatars
  avatarId: AvatarId;
  onSelectAvatar: (id: AvatarId) => void;
  // Actions
  isSleeping: boolean;
  onAction: (action: InteractionAction) => void;
  caption: string;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  activeTab,
  setActiveTab,
  collapsed,
  onToggleCollapse,
  voiceId,
  onSelectVoice,
  pitchOffset,
  onPitchOffsetChange,
  speedOffset,
  onSpeedOffsetChange,
  cleanFilter,
  onToggleCleanFilter,
  autoMimic,
  onToggleAutoMimic,
  voiceState,
  voiceError,
  hasLastClip,
  spectrumBars,
  onToggleRecord,
  onReplayLast,
  chatBusy,
  onSendChat,
  translateStatus,
  translateLang,
  onTranslateLangChange,
  translateVoice,
  onTranslateVoiceChange,
  translateInputText,
  translateOutputText,
  translateError,
  onToggleTranslate,
  avatarId,
  onSelectAvatar,
  isSleeping,
  onAction,
  caption,
}) => {
  const [chatText, setChatText] = useState('');
  const effectiveRate = computeEffectivePlaybackRate(voiceId, pitchOffset, speedOffset);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed || chatBusy) return;
    onSendChat(trimmed);
    setChatText('');
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-2.5 pb-2.5 sm:pb-4 pointer-events-none">
      {/* Mobile speech caption right above dock */}
      {caption && !collapsed && (
        <div
          className="md:hidden mb-2 max-w-[92vw] rounded-xl bg-[#2f241c]/90 text-[#fff8ec] px-3.5 py-1.5 text-xs font-medium text-center shadow-md pointer-events-none"
          role="status"
          aria-live="polite"
        >
          {caption}
        </div>
      )}

      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleCollapse();
        }}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show controls (H)' : 'Hide controls (H)'}
        className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-t-xl rounded-b-md bg-[#fbf5ea]/95 border border-[#2f241c]/14 text-[12px] font-semibold text-[#2f241c] shadow-[0_-2px_10px_rgba(47,36,28,0.08)] hover:bg-[#fffaf2] transition cursor-pointer whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Collapsible Dock */}
      {!collapsed && (
        <div className="pointer-events-auto w-full max-w-[900px] rounded-2xl bg-[#fbf5ea]/96 border border-[#2f241c]/14 shadow-[0_12px_32px_rgba(47,36,28,0.18)] overflow-hidden">
          {/* Tab bar */}
          <div className="flex items-center justify-between border-b border-[#2f241c]/10 px-2 pt-2 pb-1.5 gap-1">
            <div className="grid grid-cols-4 sm:flex items-center gap-1 w-full sm:w-auto" role="tablist" aria-label="Companion controls">
              {(
                [
                  { id: 'voice', label: 'Voice', icon: Mic },
                  { id: 'translate', label: 'Translate', icon: Globe },
                  { id: 'avatars', label: 'Avatars', icon: Users },
                  { id: 'actions', label: 'Play', icon: Sparkles },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[38px] px-1.5 sm:px-3.5 rounded-lg text-[11px] sm:text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#2f241c] text-[#fff8ec]'
                        : 'text-[#5b4a3d] hover:bg-[#2f241c]/8 hover:text-[#2f241c]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#6d5b4d] pr-1 shrink-0">
              <span className="font-mono tabular-nums">Rate {effectiveRate.toFixed(2)}×</span>
              <span aria-hidden="true">·</span>
              <span>Clean Audio {cleanFilter ? 'On' : 'Off'}</span>
            </div>
          </div>

          {/* Tab Body */}
          <div className="p-3 sm:p-3.5">
            {activeTab === 'voice' && (
              <div className="flex flex-col gap-3">
                {/* Primary mic row */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={onToggleRecord}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 sm:px-5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      voiceState === 'recording'
                        ? 'bg-[#b9382c] text-white shadow-[0_3px_0_#7d2219]'
                        : 'bg-[#d96338] text-[#fffaf2] shadow-[0_3px_0_#9b3f1e] hover:bg-[#c8562d]'
                    }`}
                  >
                    {voiceState === 'recording' ? (
                      <>
                        <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>Stop & Mimic</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" aria-hidden="true" />
                        <span>Tap to Mimic</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleAutoMimic}
                    aria-pressed={autoMimic}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                      autoMimic
                        ? 'bg-[#2c8b8b] text-white border-[#236f6f]'
                        : 'bg-white/80 text-[#2f241c] border-[#2f241c]/15 hover:bg-white'
                    }`}
                  >
                    {autoMimic ? <Ear className="w-4 h-4" aria-hidden="true" /> : <MicOff className="w-4 h-4" aria-hidden="true" />}
                    <span>Auto-Mimic {autoMimic ? 'On' : 'Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onReplayLast}
                    disabled={!hasLastClip}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold bg-white/80 text-[#2f241c] border border-[#2f241c]/15 hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                    <span>Replay</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleCleanFilter}
                    aria-pressed={cleanFilter}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                      cleanFilter
                        ? 'bg-[#efe4d0] text-[#2f241c] border-[#2f241c]/25'
                        : 'bg-white/60 text-[#6d5b4d] border-[#2f241c]/12'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                    <span>Clean {cleanFilter ? 'On' : 'Off'}</span>
                  </button>

                  {/* Live Reactive 7-Bar Audio Equalizer (static at rest, live during mic/mimic) */}
                  <div
                    className="hidden sm:flex items-center justify-center gap-1 ml-auto h-[42px] px-3 rounded-xl bg-[#efe5d5]/75 border border-[#2f241c]/12 shrink-0"
                    aria-label="Live voice level meter"
                  >
                    {spectrumBars.map((val, idx) => (
                      <span
                        key={idx}
                        className="w-1.5 rounded-full transition-[height] duration-75"
                        style={{
                          height: `${Math.round(Math.max(4, Math.min(26, val * 26)))}px`,
                          backgroundColor:
                            voiceState === 'recording'
                              ? '#b9382c'
                              : voiceState === 'speaking'
                              ? '#d96338'
                              : voiceState === 'listening'
                              ? '#2c8b8b'
                              : '#a99784',
                        }}
                      />
                    ))}
                  </div>
                </div>

                {voiceError && (
                  <p className="text-xs font-medium text-[#9f2d22]" role="alert">
                    {voiceError}
                  </p>
                )}

                {/* 8 Voice Modulations Grid */}
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                  {VOICE_PRESETS.map((preset) => {
                    const active = voiceId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectVoice(preset.id)}
                        title={preset.desc}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold border transition cursor-pointer truncate ${
                          active
                            ? 'bg-[#2f241c] text-[#fff8ec] border-[#2f241c]'
                            : 'bg-white/75 text-[#3d3127] border-[#2f241c]/12 hover:bg-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {/* Sliders + Quick Low-Latency Chat */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-3 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px] font-medium text-[#5d4c3e]">
                      <label htmlFor="pitch-slider">Pitch</label>
                      <span className="font-mono tabular-nums">
                        {pitchOffset >= 0 ? `+${pitchOffset.toFixed(2)}` : pitchOffset.toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="pitch-slider"
                      type="range"
                      min={-0.4}
                      max={0.6}
                      step={0.05}
                      value={pitchOffset}
                      onChange={(e) => onPitchOffsetChange(parseFloat(e.target.value))}
                      className="tom-slider w-full"
                    />
                  </div>

                  <div className="sm:col-span-3 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px] font-medium text-[#5d4c3e]">
                      <label htmlFor="speed-slider">Speed</label>
                      <span className="font-mono tabular-nums">
                        {speedOffset >= 0 ? `+${speedOffset.toFixed(2)}` : speedOffset.toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="speed-slider"
                      type="range"
                      min={-0.3}
                      max={0.5}
                      step={0.05}
                      value={speedOffset}
                      onChange={(e) => onSpeedOffsetChange(parseFloat(e.target.value))}
                      className="tom-slider w-full"
                    />
                  </div>

                  <form onSubmit={handleChatSubmit} className="sm:col-span-6 flex items-center gap-1.5">
                    <label htmlFor="tom-chat-input" className="sr-only">
                      Send a quick message to Tom
                    </label>
                    <input
                      id="tom-chat-input"
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      maxLength={200}
                      placeholder="Say hi in English or Hinglish..."
                      className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-white/90 border border-[#2f241c]/15 text-xs sm:text-sm text-[#2f241c] placeholder:text-[#867565] focus:outline-none focus:border-[#d96338]"
                    />
                    <button
                      type="submit"
                      disabled={chatBusy || !chatText.trim()}
                      aria-label="Send message to Tom"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#2f241c] text-[#fff8ec] text-xs font-semibold hover:bg-[#423328] disabled:opacity-45 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{chatBusy ? '...' : 'Ask'}</span>
                    </button>
                  </form>
                </div>
              </div>
            )}

            {activeTab === 'translate' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleTranslate}
                    disabled={translateStatus === 'connecting'}
                    className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      translateStatus === 'live'
                        ? 'bg-[#b9382c] text-white shadow-[0_3px_0_#7d2219]'
                        : 'bg-[#2c8b8b] text-white shadow-[0_3px_0_#1e6363] hover:bg-[#247878]'
                    } disabled:opacity-60`}
                  >
                    {translateStatus === 'live' ? (
                      <>
                        <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>Stop Translation</span>
                      </>
                    ) : translateStatus === 'connecting' ? (
                      <span>Connecting...</span>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>Start Live Translate</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <label htmlFor="translate-lang" className="text-xs font-medium text-[#5d4c3e] sr-only">
                      Target language
                    </label>
                    <select
                      id="translate-lang"
                      value={translateLang}
                      onChange={(e) => onTranslateLangChange(e.target.value)}
                      disabled={translateStatus === 'live'}
                      className="min-h-[44px] px-3 rounded-xl bg-white/90 border border-[#2f241c]/15 text-xs sm:text-sm font-medium text-[#2f241c]"
                    >
                      {TRANSLATION_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.label} ({lang.nativeLabel})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label htmlFor="translate-voice" className="text-xs font-medium text-[#5d4c3e] sr-only">
                      Output voice
                    </label>
                    <select
                      id="translate-voice"
                      value={translateVoice}
                      onChange={(e) => onTranslateVoiceChange(e.target.value)}
                      disabled={translateStatus === 'live'}
                      className="min-h-[44px] px-3 rounded-xl bg-white/90 border border-[#2f241c]/15 text-xs sm:text-sm font-medium text-[#2f241c]"
                    >
                      {LIVE_VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {translateError && (
                  <p className="text-xs font-medium text-[#9f2d22]" role="alert">
                    {translateError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-white/75 border border-[#2f241c]/10 px-3 py-2 min-h-[48px]">
                    <span className="block text-[11px] font-medium text-[#6d5b4d] mb-0.5">You said</span>
                    <span className="text-[#2f241c]">
                      {translateInputText || 'Speak into your mic to translate live.'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#efe5d5]/85 border border-[#2f241c]/10 px-3 py-2 min-h-[48px]">
                    <span className="block text-[11px] font-medium text-[#6d5b4d] mb-0.5">Translated speech</span>
                    <span className="text-[#2f241c] font-medium">
                      {translateOutputText || 'Real-time translated voice plays straight through Tom.'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'avatars' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AVATARS.map((av) => {
                  const active = av.id === avatarId;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => onSelectAvatar(av.id)}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition cursor-pointer min-h-[60px] ${
                        active
                          ? 'bg-[#2f241c] text-[#fff8ec] border-[#2f241c]'
                          : 'bg-white/80 text-[#2f241c] border-[#2f241c]/12 hover:bg-white'
                      }`}
                    >
                      <span
                        className="w-10 h-10 rounded-full shrink-0 border-2 border-white/80 flex items-center justify-center shadow-sm"
                        style={{ backgroundColor: av.primaryColor }}
                        aria-hidden="true"
                      >
                        <span
                          className="w-4 h-4 rounded-full"
                          style={{ backgroundColor: av.accentColor }}
                        />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold font-[Fredoka,sans-serif] truncate">
                          {av.name}
                        </span>
                        <span
                          className={`block text-[11px] truncate ${
                            active ? 'text-[#fff8ec]/75' : 'text-[#6d5b4d]'
                          }`}
                        >
                          {av.species}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'actions' && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {(
                  [
                    { id: 'pet', label: 'Pet', icon: Hand },
                    { id: 'tickle', label: 'Tickle', icon: Sparkles },
                    { id: 'feed', label: 'Feed', icon: Cookie },
                    { id: 'dance', label: 'Dance', icon: Music },
                    { id: 'jump', label: 'Jump', icon: Zap },
                    { id: 'sleep', label: isSleeping ? 'Wake Up' : 'Sleep', icon: isSleeping ? Sun : Moon },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onAction(id)}
                    className="flex flex-col items-center justify-center gap-1 min-h-[58px] px-2 py-2 rounded-xl bg-white/85 border border-[#2f241c]/12 text-[#2f241c] text-xs font-semibold hover:bg-white hover:border-[#d96338]/50 active:scale-95 transition cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-[#d96338]" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
