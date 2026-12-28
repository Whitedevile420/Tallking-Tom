import 'dotenv/config';
import express, { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client for Interactions API (low-latency responses with gemini-3.5-flash-lite)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta Gemini client for Live API (BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_LANG_CODES = new Set([
  'hi',
  'en',
  'es',
  'fr',
  'de',
  'ja',
  'ko',
  'ar',
  'pt',
  'ta',
  'bn',
]);

const ALLOWED_PRESET_VOICES = new Set(['Puck', 'Kore', 'Zephyr', 'Charon']);
const ALLOWED_AVATARS = new Set(['tom', 'milo', 'luna', 'bolt']);
const ALLOWED_ANIMATIONS = new Set(['happy', 'laugh', 'dance', 'jump', 'pet', 'talk']);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

// Low-latency pet reaction powered by gemini-3.5-flash-lite
app.post('/api/tom/react', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
      });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const rawAvatar = typeof req.body?.avatarId === 'string' ? req.body.avatarId.trim() : 'tom';
    const rawVoice = typeof req.body?.voiceLabel === 'string' ? req.body.voiceLabel.trim() : 'Tom Classic';

    if (!rawText || rawText.length > 240) {
      res.status(400).json({ error: 'Please enter a short message (1 to 240 characters).' });
      return;
    }

    const avatarId = ALLOWED_AVATARS.has(rawAvatar) ? rawAvatar : 'tom';
    const voiceLabel = rawVoice.slice(0, 40);

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `User said to ${avatarId} (using "${voiceLabel}" voice mode): "${rawText}"`,
      system_instruction:
        `You are ${avatarId}, an adorable, playful 3D talking pet companion (like My Talking Tom). ` +
        `Reply in 1 short, energetic, family-friendly sentence (max 18 words) matching the user's language (English or Hinglish/Hindi if they wrote Hinglish/Hindi). ` +
        `Pick one matching animation from: happy, laugh, dance, jump, pet, talk.`,
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string', description: 'Short playful pet reply under 18 words.' },
            animation: {
              type: 'string',
              description: 'One of: happy, laugh, dance, jump, pet, talk',
            },
          },
          required: ['reply', 'animation'],
        },
      },
      store: false,
    });

    const rawJson = interaction.output_text?.trim() || '{}';
    let parsed: { reply?: string; animation?: string } = {};
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      parsed = { reply: rawJson.slice(0, 140), animation: 'happy' };
    }

    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim().length > 0
        ? parsed.reply.trim().slice(0, 180)
        : 'Meow! That was awesome!';
    const animation =
      typeof parsed.animation === 'string' && ALLOWED_ANIMATIONS.has(parsed.animation)
        ? parsed.animation
        : 'happy';

    res.json({ reply, animation });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
    console.error('[api/tom/react] Error:', message);
    res.status(502).json({ error: message });
  }
});

const server = http.createServer(app);

// WebSocket bridge for Gemini Live Speech-to-Speech Translation (gemini-4-live-translate)
const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

server.on('upgrade', (request, socket, head) => {
  const urlPath = (request.url || '').split('?')[0];
  if (urlPath !== '/ws/translate') {
    // Allow Vite dev/other upgrades if any; otherwise close unknown paths
    if (!isProduction && urlPath === '/') return;
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
  const reqUrl = new URL(request.url || '/ws/translate', `http://${request.headers.host || 'localhost'}`);
  const requestedLang = (reqUrl.searchParams.get('targetLang') || 'hi').trim();
  const targetLanguageCode = ALLOWED_LANG_CODES.has(requestedLang) ? requestedLang : 'hi';
  const requestedVoice = (reqUrl.searchParams.get('voice') || 'mirror').trim();

  if (!process.env.GEMINI_API_KEY) {
    clientWs.send(
      JSON.stringify({
        type: 'error',
        error: 'Gemini API key is not configured. Check Settings > Secrets.',
      })
    );
    clientWs.close(1011, 'API key missing');
    return;
  }

  let closed = false;
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

  const safeSend = (payload: Record<string, unknown>) => {
    if (!closed && clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  try {
    const liveConfig: {
      responseModalities: Modality[];
      inputAudioTranscription: Record<string, never>;
      outputAudioTranscription: Record<string, never>;
      translationConfig: {
        targetLanguageCode: string;
        echoTargetLanguage: boolean;
      };
      speechConfig?: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: string;
          };
        };
      };
    } = {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      translationConfig: {
        targetLanguageCode,
        echoTargetLanguage: false,
      },
    };

    if (ALLOWED_PRESET_VOICES.has(requestedVoice)) {
      liveConfig.speechConfig = {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: requestedVoice },
        },
      };
    }

    const sessionPromise = liveAi.live.connect({
      model: 'gemini-4-live-translate',
      config: liveConfig,
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            safeSend({ type: 'inputTranscript', text: content.inputTranscription.text });
          }
          if (content?.outputTranscription?.text) {
            safeSend({ type: 'outputTranscript', text: content.outputTranscription.text });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              safeSend({ type: 'audio', audio: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            safeSend({ type: 'interrupted' });
          }
        },
        onerror: (err: unknown) => {
          const msg = err instanceof Error ? err.message : 'Live translation session error.';
          console.error('[ws/translate] Live API error:', msg);
          safeSend({ type: 'error', error: msg });
        },
        onclose: () => {
          if (!closed) {
            closed = true;
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          }
        },
      },
    });

    liveSession = await sessionPromise;
    safeSend({ type: 'ready', targetLanguageCode, voice: requestedVoice });

    clientWs.on('message', (data) => {
      if (closed || !liveSession) return;
      try {
        const parsed = JSON.parse(data.toString()) as { audio?: string };
        if (typeof parsed.audio === 'string' && parsed.audio.length > 0 && parsed.audio.length < 96000) {
          liveSession.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // Ignore malformed client audio chunk
      }
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to connect to live translation.';
    console.error('[ws/translate] Connection error:', msg);
    safeSend({ type: 'error', error: msg });
    clientWs.close(1011, 'Live connection failed');
    return;
  }

  clientWs.on('close', () => {
    closed = true;
    try {
      liveSession?.close();
    } catch {
      // ignore close errors
    }
  });

  clientWs.on('error', () => {
    closed = true;
    try {
      liveSession?.close();
    } catch {
      // ignore close errors
    }
  });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`My Talking Tom 3D server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
