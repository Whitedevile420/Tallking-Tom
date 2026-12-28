import { float32ToPcm16Bytes, pcm16BytesToFloat32 } from '../game/rules';

export interface LiveTranslateCallbacks {
  onStatus: (status: 'connecting' | 'live' | 'stopped' | 'error', message?: string) => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class LiveTranslateClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData = new Uint8Array(64);
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private nextStartTime = 0;
  private activeNodes: AudioBufferSourceNode[] = [];
  private active = false;
  private callbacks: LiveTranslateCallbacks;

  constructor(callbacks: LiveTranslateCallbacks) {
    this.callbacks = callbacks;
  }

  public getLiveOutputLevel(): number {
    if (!this.active || !this.analyser || this.activeNodes.length === 0) return 0;
    this.analyser.getByteTimeDomainData(this.analyserData);
    let sum = 0;
    for (let i = 0; i < this.analyserData.length; i++) {
      const v = (this.analyserData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / this.analyserData.length) * 4.5);
  }

  public async start(targetLang: string, voice: string) {
    this.stop();
    this.callbacks.onStatus('connecting', 'Connecting to Live Translate...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
        },
      });
      this.stream = stream;

      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.inputCtx = new AudioCtor({ sampleRate: 16000 });
      this.outputCtx = new AudioCtor({ sampleRate: 24000 });
      await this.inputCtx.resume().catch(() => {});
      await this.outputCtx.resume().catch(() => {});

      this.analyser = this.outputCtx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);
      this.analyser.connect(this.outputCtx.destination);
      this.nextStartTime = this.outputCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/translate?targetLang=${encodeURIComponent(
        targetLang
      )}&voice=${encodeURIComponent(voice)}`;

      const ws = new WebSocket(url);
      this.ws = ws;
      this.active = true;

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            type?: string;
            text?: string;
            audio?: string;
            error?: string;
          };
          if (msg.type === 'ready') {
            this.callbacks.onStatus('live', 'Live Translation active — speak now!');
            this.startMicCapture();
          } else if (msg.type === 'inputTranscript' && msg.text) {
            this.callbacks.onInputTranscript(msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            this.callbacks.onOutputTranscript(msg.text);
          } else if (msg.type === 'audio' && msg.audio) {
            this.queueOutputChunk(msg.audio);
          } else if (msg.type === 'interrupted') {
            this.clearOutputQueue();
          } else if (msg.type === 'error' && msg.error) {
            this.callbacks.onStatus('error', msg.error);
            this.stop(true);
          }
        } catch {
          // ignore malformed event
        }
      };

      ws.onerror = () => {
        this.callbacks.onStatus('error', 'Live translation connection failed.');
        this.stop(true);
      };

      ws.onclose = () => {
        if (this.active) {
          this.stop(false);
        }
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone access is required for live translation.';
      this.callbacks.onStatus('error', msg);
      this.stop(true);
    }
  }

  private startMicCapture() {
    if (!this.inputCtx || !this.stream || !this.ws) return;
    const src = this.inputCtx.createMediaStreamSource(this.stream);
    const proc = this.inputCtx.createScriptProcessor(4096, 1, 1);
    const silent = this.inputCtx.createGain();
    silent.gain.value = 0;

    proc.onaudioprocess = (ev: AudioProcessingEvent) => {
      if (!this.active || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const samples = ev.inputBuffer.getChannelData(0);
      const pcmBytes = float32ToPcm16Bytes(samples);
      this.ws.send(JSON.stringify({ audio: bytesToBase64(pcmBytes) }));
    };

    src.connect(proc);
    proc.connect(silent);
    silent.connect(this.inputCtx.destination);
    this.source = src;
    this.processor = proc;
  }

  private queueOutputChunk(base64Audio: string) {
    if (!this.outputCtx || !this.analyser) return;
    const bytes = base64ToBytes(base64Audio);
    const floats = pcm16BytesToFloat32(bytes);
    if (floats.length === 0) return;

    const buffer = this.outputCtx.createBuffer(1, floats.length, 24000);
    buffer.copyToChannel(floats, 0);

    const src = this.outputCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.analyser);

    const now = this.outputCtx.currentTime;
    const startAt = Math.max(this.nextStartTime, now + 0.02);
    src.start(startAt);
    this.nextStartTime = startAt + buffer.duration;
    this.activeNodes.push(src);

    src.onended = () => {
      this.activeNodes = this.activeNodes.filter((n) => n !== src);
    };
  }

  private clearOutputQueue() {
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    }
  }

  public stop(preserveError = false) {
    this.active = false;
    this.clearOutputQueue();
    if (this.processor) {
      this.processor.onaudioprocess = null;
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.inputCtx) {
      this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
    this.analyser = null;
    if (!preserveError) {
      this.callbacks.onStatus('stopped');
    }
  }
}
