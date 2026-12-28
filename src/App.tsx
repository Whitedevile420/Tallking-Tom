import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveTranslateClient } from './audio/liveTranslateClient';
import { VoiceEngine } from './audio/voiceEngine';
import { BottomDock } from './components/BottomDock';
import { CornerHud } from './components/CornerHud';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { AVATARS, DEFAULT_PROGRESS, STORAGE_KEY, VOICE_PRESETS } from './game/config';
import { applyInteractionAction, cycleStudioMood, mergeStoredProgress } from './game/rules';
import {
  AvatarId,
  CameraPreset,
  DockTab,
  GamePhase,
  InteractionAction,
  PersistentProgress,
  PetAnimation,
  StudioMood,
  VoiceEffectId,
} from './game/types';
import { usePWAInstall } from './hooks/usePWAInstall';
import { createStudioScene, StudioSceneController } from './three/studioScene';

function loadProgress(): PersistentProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    return mergeStoredProgress(JSON.parse(raw), DEFAULT_PROGRESS);
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export default function App() {
  const initial = loadProgress();
  const [phase, setPhase] = useState<GamePhase>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });

  const [progress, setProgress] = useState<PersistentProgress>(initial);
  const [activeTab, setActiveTab] = useState<DockTab>('voice');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('front');
  const [studioMood, setStudioMood] = useState<StudioMood>('day');
  const [isSleeping, setIsSleeping] = useState(false);
  const [caption, setCaption] = useState('');
  const [voiceState, setVoiceState] = useState<'idle' | 'listening' | 'recording' | 'speaking'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [hasLastClip, setHasLastClip] = useState(false);
  const [spectrumBars, setSpectrumBars] = useState<number[]>([0.32, 0.56, 0.38, 0.72, 0.46, 0.6, 0.28]);
  const [chatBusy, setChatBusy] = useState(false);

  // Live Speech-to-Speech Translation state
  const [translateStatus, setTranslateStatus] = useState<'stopped' | 'connecting' | 'live' | 'error'>('stopped');
  const [translateLang, setTranslateLang] = useState('hi');
  const [translateVoice, setTranslateVoice] = useState('mirror');
  const [translateInputText, setTranslateInputText] = useState('');
  const [translateOutputText, setTranslateOutputText] = useState('');
  const [translateError, setTranslateError] = useState<string | null>(null);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<StudioSceneController | null>(null);
  const voiceRef = useRef<VoiceEngine | null>(null);
  const translateRef = useRef<LiveTranslateClient | null>(null);
  const captionTimerRef = useRef<number | null>(null);
  const tapHandlerRef = useRef<(zone: 'pet' | 'tickle' | 'jump') => void>(() => {});
  const phaseRef = useRef<GamePhase>(phase);
  const sleepingRef = useRef<boolean>(isSleeping);

  phaseRef.current = phase;
  sleepingRef.current = isSleeping;

  const activeAvatar = AVATARS.find((a) => a.id === progress.avatarId) ?? AVATARS[0];

  const showCaption = useCallback((text: string, durationMs = 3600) => {
    setCaption(text);
    if (captionTimerRef.current) {
      window.clearTimeout(captionTimerRef.current);
    }
    captionTimerRef.current = window.setTimeout(() => {
      setCaption('');
      captionTimerRef.current = null;
    }, durationMs);
  }, []);

  // Persist user progress in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // ignore storage quota issues
    }
  }, [progress]);

  // Sync document.body.dataset.state for shell hygiene & testing
  useEffect(() => {
    document.body.dataset.state = phase;
    sceneRef.current?.setTitleMode(phase === 'title');
  }, [phase]);

  // Track connectivity
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const triggerAction = useCallback(
    (action: InteractionAction) => {
      const wasSleeping = sleepingRef.current;
      let nextSleep = wasSleeping;
      if (action === 'sleep') {
        nextSleep = !wasSleeping;
        setIsSleeping(nextSleep);
        sceneRef.current?.setSleeping(nextSleep);
      } else if (wasSleeping) {
        nextSleep = false;
        setIsSleeping(false);
        sceneRef.current?.setSleeping(false);
      }

      setProgress((prev) => {
        const res = applyInteractionAction(prev.stats, action, wasSleeping);
        showCaption(res.caption);
        voiceRef.current?.playSfx(res.soundCue);
        sceneRef.current?.triggerAnimation(res.animation, res.animation === 'sleep' ? 0 : 1.45);
        const burstColor =
          action === 'feed'
            ? 0xe6b64c
            : action === 'dance'
            ? 0x2c8b8b
            : action === 'tickle'
            ? 0xd96338
            : 0xf0a85b;
        sceneRef.current?.spawnBurst(burstColor, 14);
        return { ...prev, stats: res.stats };
      });
    },
    [showCaption]
  );

  tapHandlerRef.current = (zone) => {
    if (phaseRef.current !== 'playing') {
      // Friendly pre-start tap feedback on the title centerpiece
      sceneRef.current?.triggerAnimation(zone === 'jump' ? 'jump' : 'happy', 1.1);
      sceneRef.current?.spawnBurst(0xe6b64c, 10);
      return;
    }
    triggerAction(zone);
  };

  // Initialize Voice Engine & Live Translate Client once
  useEffect(() => {
    const voice = new VoiceEngine({
      onPlaybackStart: () => {
        setHasLastClip(true);
        sceneRef.current?.triggerAnimation('talk', 0);
        setProgress((prev) => {
          const res = applyInteractionAction(prev.stats, 'mimic', false);
          return { ...prev, stats: res.stats };
        });
      },
      onPlaybackEnd: () => {
        sceneRef.current?.triggerAnimation('happy', 0.6);
      },
      onStateChange: (state, message) => {
        setVoiceState(state);
        sceneRef.current?.setListening(state === 'listening' || state === 'recording');
        if (message) {
          showCaption(message, 2800);
        }
      },
      onError: (msg) => {
        setVoiceError(msg);
      },
    });
    voiceRef.current = voice;

    const translator = new LiveTranslateClient({
      onStatus: (status, message) => {
        setTranslateStatus(status);
        if (status === 'error') {
          setTranslateError(message || 'Live translation unavailable.');
        } else if (status === 'live') {
          setTranslateError(null);
          sceneRef.current?.setListening(true);
          if (message) showCaption(message, 2600);
        } else if (status === 'stopped') {
          sceneRef.current?.setListening(false);
        }
      },
      onInputTranscript: (text) => {
        setTranslateInputText(text);
      },
      onOutputTranscript: (text) => {
        setTranslateOutputText(text);
        showCaption(text, 3400);
        sceneRef.current?.triggerAnimation('talk', 1.2);
      },
    });
    translateRef.current = translator;

    return () => {
      voice.dispose();
      translator.stop();
      voiceRef.current = null;
      translateRef.current = null;
      if (captionTimerRef.current) {
        window.clearTimeout(captionTimerRef.current);
      }
    };
  }, [showCaption]);

  // Keep voice DSP settings synchronized
  useEffect(() => {
    voiceRef.current?.setSettings({
      voiceId: progress.voiceId,
      pitchOffset: progress.pitchOffset,
      speedOffset: progress.speedOffset,
      cleanFilter: progress.cleanFilter,
      muted: progress.muted,
    });
  }, [progress.voiceId, progress.pitchOffset, progress.speedOffset, progress.cleanFilter, progress.muted]);

  // Sample live audio equalizer bars smoothly only when actively listening, recording, or speaking
  useEffect(() => {
    if (voiceState === 'idle') {
      setSpectrumBars([0.32, 0.56, 0.38, 0.72, 0.46, 0.6, 0.28]);
      return;
    }
    const timer = window.setInterval(() => {
      const bars = voiceRef.current?.getSpectrumBars(7);
      if (bars) setSpectrumBars(bars);
    }, 85);
    return () => window.clearInterval(timer);
  }, [voiceState]);

  // Mount isolated Three.js Studio Scene once
  useEffect(() => {
    const el = canvasMountRef.current;
    if (!el) return;

    const controller = createStudioScene(el, initial.avatarId, {
      onTapZone: (zone) => tapHandlerRef.current(zone),
      getSpeechLevel: () => {
        const vLvl = voiceRef.current?.getLiveLevel() ?? 0;
        const tLvl = translateRef.current?.getLiveOutputLevel() ?? 0;
        return Math.max(vLvl, tLvl);
      },
    });
    controller.setTitleMode(phaseRef.current === 'title');
    sceneRef.current = controller;

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
    // Mount WebGL scene once to keep animation loop stable across HUD updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStart = useCallback(() => {
    setPhase('playing');
    sceneRef.current?.setTitleMode(false);
    sceneRef.current?.triggerAnimation('happy', 1.15);
    sceneRef.current?.spawnBurst(0xe6b64c, 16);
    voiceRef.current?.playSfx('boing');
  }, []);

  const handleCycleCamera = useCallback(() => {
    setCameraPreset((prev) => {
      const next: CameraPreset =
        prev === 'front' ? 'closeup' : prev === 'closeup' ? 'studio' : 'front';
      sceneRef.current?.setCameraPreset(next);
      return next;
    });
  }, []);

  const handleCycleStudioMood = useCallback(() => {
    setStudioMood((prev) => {
      const next = cycleStudioMood(prev);
      sceneRef.current?.setMood(next);
      const label = next === 'night' ? 'Cozy Night Lamp' : next === 'sunset' ? 'Golden Sunset' : 'Morning Daylight';
      showCaption(`Studio lighting: ${label}`, 2200);
      return next;
    });
  }, [showCaption]);

  const handleToggleMute = useCallback(() => {
    setProgress((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const handleSelectAvatar = useCallback(
    (id: AvatarId) => {
      const av = AVATARS.find((a) => a.id === id) ?? AVATARS[0];
      setProgress((prev) => ({ ...prev, avatarId: id, voiceId: av.defaultVoice }));
      setIsSleeping(false);
      sceneRef.current?.setSleeping(false);
      sceneRef.current?.setAvatar(id);
      voiceRef.current?.playSfx('boing');
      showCaption(`Hi! I am ${av.name}!`);
    },
    [showCaption]
  );

  const handleSelectVoice = useCallback(
    (id: VoiceEffectId) => {
      const preset = VOICE_PRESETS.find((v) => v.id === id);
      setProgress((prev) => ({ ...prev, voiceId: id }));
      if (preset) {
        showCaption(`${preset.label} voice ready!`);
      }
      voiceRef.current?.playSfx('mimic');
    },
    [showCaption]
  );

  const handleToggleRecord = useCallback(() => {
    setVoiceError(null);
    if (translateStatus === 'live' || translateStatus === 'connecting') {
      translateRef.current?.stop();
    }
    if (voiceState === 'recording') {
      voiceRef.current?.stopManualRecordingAndMimic();
    } else {
      setProgress((prev) => ({ ...prev, autoMimic: false }));
      voiceRef.current?.startManualRecording();
    }
  }, [translateStatus, voiceState]);

  const handleToggleAutoMimic = useCallback(() => {
    setVoiceError(null);
    if (translateStatus === 'live' || translateStatus === 'connecting') {
      translateRef.current?.stop();
    }
    setProgress((prev) => {
      const next = !prev.autoMimic;
      if (next) {
        voiceRef.current?.startAutoMimic();
      } else {
        voiceRef.current?.stopAutoMimic();
      }
      return { ...prev, autoMimic: next };
    });
  }, [translateStatus]);

  const handleReplayLast = useCallback(() => {
    setVoiceError(null);
    voiceRef.current?.replayLast();
  }, []);

  const handleToggleTranslate = useCallback(() => {
    setTranslateError(null);
    if (translateStatus === 'live' || translateStatus === 'connecting') {
      translateRef.current?.stop();
      return;
    }
    // Pause auto-mimic while live translation owns the mic
    if (progress.autoMimic) {
      voiceRef.current?.stopAutoMimic();
      setProgress((prev) => ({ ...prev, autoMimic: false }));
    }
    setTranslateInputText('');
    setTranslateOutputText('');
    translateRef.current?.start(translateLang, translateVoice);
  }, [progress.autoMimic, translateLang, translateStatus, translateVoice]);

  const handleSendChat = useCallback(
    async (text: string) => {
      setChatBusy(true);
      setVoiceError(null);
      const voicePreset = VOICE_PRESETS.find((v) => v.id === progress.voiceId) ?? VOICE_PRESETS[0];
      try {
        const res = await fetch('/api/tom/react', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            avatarId: progress.avatarId,
            voiceLabel: voicePreset.label,
          }),
        });
        const data = (await res.json()) as { reply?: string; animation?: PetAnimation; error?: string };
        if (!res.ok || !data.reply) {
          throw new Error(data.error || 'Could not get a quick reply right now.');
        }
        showCaption(data.reply, 4200);
        sceneRef.current?.triggerAnimation(data.animation || 'happy', 1.6);
        sceneRef.current?.spawnBurst(0xd96338, 12);
        voiceRef.current?.playSfx('giggle');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
        setVoiceError(msg);
      } finally {
        setChatBusy(false);
      }
    },
    [progress.avatarId, progress.voiceId, showCaption]
  );

  // Global keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (e.code === 'Escape' || (!isInput && e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        setPhase((prev) => (prev === 'paused' ? 'playing' : 'paused'));
        return;
      }

      if (isInput || phase === 'paused') return;

      if (e.key.toLowerCase() === 'm') {
        handleToggleMute();
      } else if (e.key.toLowerCase() === 'c') {
        handleCycleCamera();
      } else if (e.key.toLowerCase() === 'l') {
        handleCycleStudioMood();
      } else if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerAction('jump');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCycleCamera, handleCycleStudioMood, handleStart, handleToggleMute, phase, triggerAction]);

  const handleRestart = () => {
    setPhase('playing');
    setIsSleeping(false);
    setCameraPreset('front');
    sceneRef.current?.setSleeping(false);
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.triggerAnimation('happy', 1.1);
    setCaption('');
  };

  const handleResetProgress = () => {
    voiceRef.current?.stopAutoMimic();
    translateRef.current?.stop();
    setProgress(DEFAULT_PROGRESS);
    setIsSleeping(false);
    sceneRef.current?.setAvatar(DEFAULT_PROGRESS.avatarId);
    sceneRef.current?.setSleeping(false);
    setPhase('playing');
    showCaption('Fresh start! Ready to mimic.');
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#ebe1cf]">
      {/* Isolated Full-Bleed Three.js Canvas Mount */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 z-0"
        aria-label="Interactive 3D talking pet room"
      />

      {phase === 'title' && (
        <TitleOverlay
          onStart={handleStart}
          canInstall={!isInstalled && isInstallable}
          onInstall={() => {
            install().catch(() => {});
          }}
        />
      )}

      {phase === 'playing' && (
        <>
          <CornerHud
            avatarName={activeAvatar.name}
            stats={progress.stats}
            isSleeping={isSleeping}
            muted={progress.muted}
            cameraPreset={cameraPreset}
            studioMood={studioMood}
            caption={caption}
            onToggleMute={handleToggleMute}
            onCycleCamera={handleCycleCamera}
            onCycleStudioMood={handleCycleStudioMood}
            onPause={() => setPhase('paused')}
          />

          <BottomDock
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
            voiceId={progress.voiceId}
            onSelectVoice={handleSelectVoice}
            pitchOffset={progress.pitchOffset}
            onPitchOffsetChange={(v) => setProgress((prev) => ({ ...prev, pitchOffset: v }))}
            speedOffset={progress.speedOffset}
            onSpeedOffsetChange={(v) => setProgress((prev) => ({ ...prev, speedOffset: v }))}
            cleanFilter={progress.cleanFilter}
            onToggleCleanFilter={() =>
              setProgress((prev) => ({ ...prev, cleanFilter: !prev.cleanFilter }))
            }
            autoMimic={progress.autoMimic}
            onToggleAutoMimic={handleToggleAutoMimic}
            voiceState={voiceState}
            voiceError={voiceError}
            hasLastClip={hasLastClip}
            spectrumBars={spectrumBars}
            onToggleRecord={handleToggleRecord}
            onReplayLast={handleReplayLast}
            chatBusy={chatBusy}
            onSendChat={handleSendChat}
            translateStatus={translateStatus}
            translateLang={translateLang}
            onTranslateLangChange={setTranslateLang}
            translateVoice={translateVoice}
            onTranslateVoiceChange={setTranslateVoice}
            translateInputText={translateInputText}
            translateOutputText={translateOutputText}
            translateError={translateError}
            onToggleTranslate={handleToggleTranslate}
            avatarId={progress.avatarId}
            onSelectAvatar={handleSelectAvatar}
            isSleeping={isSleeping}
            onAction={triggerAction}
            caption={caption}
          />
        </>
      )}

      {phase === 'paused' && (
        <PauseModal
          avatarName={activeAvatar.name}
          stats={progress.stats}
          canInstall={isInstallable}
          isIOS={isIOS}
          isInstalled={isInstalled}
          onInstall={() => {
            install().catch(() => {});
          }}
          onResume={() => setPhase('playing')}
          onRestart={handleRestart}
          onTitle={() => setPhase('title')}
          onResetProgress={handleResetProgress}
        />
      )}

      {!isOnline && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-40 rounded-lg bg-[#2f241c] text-[#fff8ec] px-3 py-1.5 text-xs font-medium shadow-md"
          role="status"
        >
          Offline Mode — Local voice mimic works offline
        </div>
      )}
    </div>
  );
}
