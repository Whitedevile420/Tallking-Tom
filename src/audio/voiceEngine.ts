import { computeEffectivePlaybackRate, computeRmsEnergy, getVoicePreset, normalizeSpectrumBars, trimAndNormalizeSamples } from '../game/rules';
import { VoiceEffectId } from '../game/types';

export interface VoiceEngineOptions {
  onPlaybackStart: () => void;
  onPlaybackEnd: () => void;
  onStateChange: (state: 'idle' | 'listening' | 'recording' | 'speaking', message?: string) => void;
  onError: (message: string) => void;
}

export class VoiceEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private analyserData = new Uint8Array(64);
  private fftData = new Uint8Array(64);
  private reverbBuffer: AudioBuffer | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private recordedChunks: Float32Array[] = [];
  private lastBuffer: AudioBuffer | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeRingOsc: OscillatorNode | null = null;
  private activeLfoOsc: OscillatorNode | null = null;
  private recording = false;
  private autoMimic = false;
  private speaking = false;
  private muted = false;
  private voiceId: VoiceEffectId = 'classic';
  private pitchOffset = 0;
  private speedOffset = 0;
  private cleanFilter = true;
  private vadHasSpeech = false;
  private vadSilenceMs = 0;
  private vadSpeechMs = 0;
  private opts: VoiceEngineOptions;

  constructor(opts: VoiceEngineOptions) {
    this.opts = opts;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.65;
      this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);
      this.fftData = new Uint8Array(this.analyser.frequencyBinCount);
    }
    if (!this.reverbBuffer) {
      this.reverbBuffer = this.buildRoomImpulse(this.ctx, 1.35, 2.6);
    }
    return this.ctx;
  }

  private buildRoomImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = impulse.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    return impulse;
  }

  public setSettings(settings: {
    voiceId: VoiceEffectId;
    pitchOffset: number;
    speedOffset: number;
    cleanFilter: boolean;
    muted: boolean;
  }) {
    this.voiceId = settings.voiceId;
    this.pitchOffset = settings.pitchOffset;
    this.speedOffset = settings.speedOffset;
    this.cleanFilter = settings.cleanFilter;
    this.muted = settings.muted;
  }

  public getLiveLevel(): number {
    if (!this.speaking || !this.analyser) return 0;
    this.analyser.getByteTimeDomainData(this.analyserData);
    let sum = 0;
    for (let i = 0; i < this.analyserData.length; i++) {
      const v = (this.analyserData[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / this.analyserData.length);
    return Math.min(1, rms * 4.2);
  }

  public getSpectrumBars(count = 7): number[] {
    const activeNode = this.speaking ? this.analyser : (this.recording || this.autoMimic ? this.inputAnalyser : null);
    if (!activeNode) {
      return Array.from({ length: count }, () => 0.08);
    }
    if (this.fftData.length !== activeNode.frequencyBinCount) {
      this.fftData = new Uint8Array(activeNode.frequencyBinCount);
    }
    activeNode.getByteFrequencyData(this.fftData);
    return normalizeSpectrumBars(this.fftData, count);
  }

  public hasLastRecording(): boolean {
    return this.lastBuffer !== null;
  }

  public stopPlayback() {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    if (this.activeRingOsc) {
      try {
        this.activeRingOsc.stop();
      } catch {
        // ignore
      }
      this.activeRingOsc = null;
    }
    if (this.activeLfoOsc) {
      try {
        this.activeLfoOsc.stop();
      } catch {
        // ignore
      }
      this.activeLfoOsc = null;
    }
    if (this.speaking) {
      this.speaking = false;
      this.opts.onPlaybackEnd();
    }
  }

  private async openMicStream(): Promise<MediaStream> {
    if (this.stream && this.stream.active) {
      return this.stream;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone is not supported in this browser.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    this.stream = stream;
    return stream;
  }

  public async startManualRecording() {
    this.stopPlayback();
    if (this.autoMimic) {
      this.stopAutoMimic();
    }
    try {
      const ctx = this.ensureContext();
      const stream = await this.openMicStream();
      this.recordedChunks = [];
      this.recording = true;
      this.attachCaptureGraph(ctx, stream, false);
      this.opts.onStateChange('recording', 'Listening clearly... tap Stop to hear me mimic!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      this.opts.onError(msg);
      this.opts.onStateChange('idle');
    }
  }

  public stopManualRecordingAndMimic() {
    if (!this.recording) return;
    this.recording = false;
    this.detachCaptureGraph();
    this.processAndPlayChunks();
  }

  public async startAutoMimic() {
    this.stopPlayback();
    if (this.recording) {
      this.recording = false;
      this.detachCaptureGraph();
    }
    try {
      const ctx = this.ensureContext();
      const stream = await this.openMicStream();
      this.autoMimic = true;
      this.recordedChunks = [];
      this.vadHasSpeech = false;
      this.vadSilenceMs = 0;
      this.vadSpeechMs = 0;
      this.attachCaptureGraph(ctx, stream, true);
      this.opts.onStateChange('listening', 'Auto-Mimic ON — just speak naturally!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      this.opts.onError(msg);
      this.autoMimic = false;
      this.opts.onStateChange('idle');
    }
  }

  public stopAutoMimic() {
    this.autoMimic = false;
    this.vadHasSpeech = false;
    this.recordedChunks = [];
    this.detachCaptureGraph();
    this.opts.onStateChange('idle');
  }

  private attachCaptureGraph(ctx: AudioContext, stream: MediaStream, isVad: boolean) {
    this.detachCaptureGraph();
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(2048, 1, 1);

    // Silence monitor output to prevent feedback howling
    const muteGain = ctx.createGain();
    muteGain.gain.value = 0;

    proc.onaudioprocess = (ev: AudioProcessingEvent) => {
      if (this.speaking) return;
      const input = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);

      if (!isVad) {
        if (this.recording) {
          this.recordedChunks.push(copy);
        }
        return;
      }

      if (!this.autoMimic) return;
      const rms = computeRmsEnergy(copy);
      const frameMs = (copy.length / ctx.sampleRate) * 1000;
      const threshold = 0.026;

      if (rms > threshold) {
        this.vadHasSpeech = true;
        this.vadSilenceMs = 0;
        this.vadSpeechMs += frameMs;
        this.recordedChunks.push(copy);
        if (this.vadSpeechMs > 5500) {
          this.triggerVadPlayback();
        }
      } else if (this.vadHasSpeech) {
        this.vadSilenceMs += frameMs;
        this.recordedChunks.push(copy);
        if (this.vadSilenceMs >= 620) {
          this.triggerVadPlayback();
        }
      }
    };

    const inAnalyser = ctx.createAnalyser();
    inAnalyser.fftSize = 128;
    inAnalyser.smoothingTimeConstant = 0.65;
    this.inputAnalyser = inAnalyser;

    src.connect(inAnalyser);
    src.connect(proc);
    proc.connect(muteGain);
    muteGain.connect(ctx.destination);
    this.sourceNode = src;
    this.processorNode = proc;
  }

  private triggerVadPlayback() {
    this.vadHasSpeech = false;
    this.vadSilenceMs = 0;
    const spokenMs = this.vadSpeechMs;
    this.vadSpeechMs = 0;
    if (spokenMs < 240) {
      this.recordedChunks = [];
      return;
    }
    this.processAndPlayChunks();
  }

  private detachCaptureGraph() {
    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      this.processorNode.disconnect();
      this.processorNode = null;
    }
    if (this.inputAnalyser) {
      this.inputAnalyser.disconnect();
      this.inputAnalyser = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
  }

  private processAndPlayChunks() {
    const ctx = this.ensureContext();
    const totalLen = this.recordedChunks.reduce((acc, c) => acc + c.length, 0);
    if (totalLen < Math.floor(ctx.sampleRate * 0.14)) {
      this.recordedChunks = [];
      this.opts.onStateChange(this.autoMimic ? 'listening' : 'idle', 'Speak a bit louder so I can hear you!');
      return;
    }

    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of this.recordedChunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    this.recordedChunks = [];

    const cleaned = trimAndNormalizeSamples(merged, 0.014, 0.88);
    if (cleaned.length < Math.floor(ctx.sampleRate * 0.1)) {
      this.opts.onStateChange(this.autoMimic ? 'listening' : 'idle');
      return;
    }

    const buffer = ctx.createBuffer(1, cleaned.length, ctx.sampleRate);
    buffer.copyToChannel(cleaned, 0);
    this.lastBuffer = buffer;
    this.playBuffer(buffer);
  }

  public replayLast() {
    if (!this.lastBuffer) {
      this.opts.onError('Record a quick voice clip first to replay it.');
      return;
    }
    this.stopPlayback();
    this.playBuffer(this.lastBuffer);
  }

  private playBuffer(buffer: AudioBuffer) {
    const ctx = this.ensureContext();
    const preset = getVoicePreset(this.voiceId);
    const rate = computeEffectivePlaybackRate(this.voiceId, this.pitchOffset, this.speedOffset);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;

    let node: AudioNode = src;

    // Clean Voice Studio Chain (eliminates mud, hiss & harsh clipping)
    if (this.cleanFilter || preset.clarityBoost) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 110;
      hp.Q.value = 0.7;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = preset.radioBandpass ? 3100 : 8200;
      lp.Q.value = 0.7;

      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 2600;
      presence.Q.value = 1.0;
      presence.gain.value = preset.radioBandpass ? 4.5 : 2.6;

      node.connect(hp);
      hp.connect(presence);
      presence.connect(lp);
      node = lp;
    }

    if (preset.radioBandpass) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450;
      bp.Q.value = 1.3;
      node.connect(bp);
      node = bp;
    }

    // Robot / Alien Ring Modulation
    if (preset.robotRingHz > 0) {
      const ringGain = ctx.createGain();
      ringGain.gain.value = 0.0;
      const osc = ctx.createOscillator();
      osc.type = preset.chorusDepth > 0.4 ? 'triangle' : 'sine';
      osc.frequency.value = preset.robotRingHz;
      osc.connect(ringGain.gain);
      osc.start();
      this.activeRingOsc = osc;

      // Blend clean dry voice + modulated robot voice for crystal intelligibility!
      const dryGain = ctx.createGain();
      dryGain.gain.value = 0.35;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.85;
      const mix = ctx.createGain();

      node.connect(dryGain);
      dryGain.connect(mix);

      node.connect(ringGain);
      ringGain.connect(wetGain);
      wetGain.connect(mix);
      node = mix;

      if (preset.chorusDepth > 0.3) {
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        lfo.frequency.value = 5.5;
        lfoDepth.gain.value = 24;
        lfo.connect(lfoDepth);
        lfoDepth.connect(osc.frequency);
        lfo.start();
        this.activeLfoOsc = lfo;
      }
    }

    // Compressor for clean, punchy, consistent playback
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 20;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : 0.96;

    node.connect(comp);
    comp.connect(masterGain);

    // Optional clean slapback / lush procedural room reverb
    if (preset.echoMix > 0 && preset.echoDelaySec > 0) {
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = preset.echoDelaySec;
      const fb = ctx.createGain();
      fb.gain.value = Math.min(0.42, preset.echoMix * 0.65);
      const wet = ctx.createGain();
      wet.gain.value = preset.echoMix * 0.85;

      comp.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(wet);
      wet.connect(masterGain);

      if (this.reverbBuffer) {
        const convolver = ctx.createConvolver();
        convolver.buffer = this.reverbBuffer;
        const revGain = ctx.createGain();
        revGain.gain.value = preset.echoMix * 0.34;
        comp.connect(convolver);
        convolver.connect(revGain);
        revGain.connect(masterGain);
      }
    }

    if (this.analyser) {
      masterGain.connect(this.analyser);
      this.analyser.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }

    this.activeSource = src;
    this.speaking = true;
    this.opts.onPlaybackStart();
    this.opts.onStateChange('speaking', `Mimicking in ${preset.label} voice!`);

    src.onended = () => {
      this.stopPlayback();
      this.opts.onStateChange(this.autoMimic ? 'listening' : 'idle');
    };

    src.start(0);
  }

  public playSfx(cue: 'purr' | 'giggle' | 'chomp' | 'groove' | 'boing' | 'yawn' | 'mimic') {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    switch (cue) {
      case 'purr':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);
        break;
      case 'giggle':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.setValueAtTime(680, now + 0.08);
        osc.frequency.setValueAtTime(600, now + 0.16);
        osc.frequency.setValueAtTime(760, now + 0.24);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
        break;
      case 'chomp':
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.09);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      case 'groove':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(330, now);
        osc.frequency.setValueAtTime(392, now + 0.1);
        osc.frequency.setValueAtTime(494, now + 0.2);
        osc.frequency.setValueAtTime(587, now + 0.3);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.46);
        break;
      case 'boing':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(690, now + 0.18);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.start(now);
        osc.stop(now + 0.28);
        break;
      case 'yawn':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.42);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
        osc.start(now);
        osc.stop(now + 0.48);
        break;
      case 'mimic':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.1);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
    }
  }

  public dispose() {
    this.stopPlayback();
    this.stopAutoMimic();
    this.detachCaptureGraph();
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
