import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = parseInt(process.env.PORT || '3000', 10);

// Raw body parser for audio wav uploads to /api/voice/transcribe
app.use('/api/voice/transcribe', express.raw({ type: '*/*', limit: '10mb' }));
app.use(express.json({ limit: '10mb' }));

// Server endpoints for real Artemis daemon & helper bridge
const ARTEMIS_VOICE_BASE = process.env.ARTEMIS_VOICE_URL || 'http://127.0.0.1:8765';
const ARTEMIS_HELPER_BASE = process.env.ARTEMIS_HELPER_URL || 'http://127.0.0.1:18888';

// Initialize GoogleGenAI SDK on server side with User-Agent header
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

// Helper to construct headers for real artemis-voice requests
function getVoiceHeaders(req: express.Request): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Artemis-Voice': '1'
  };
  const auth = req.headers['authorization'];
  if (auth) {
    headers['Authorization'] = String(auth);
  }
  return headers;
}

// -------------------------------------------------------------
// Real Artemis Voice API Proxy Endpoints
// -------------------------------------------------------------

// 1. Health check: checks if artemis-voice server is actually running
app.get('/api/voice/health', async (req, res) => {
  try {
    const targetUrl = `${ARTEMIS_VOICE_BASE}/api/health`;
    const response = await fetch(targetUrl, {
      method: 'GET',
      headers: getVoiceHeaders(req),
      signal: AbortSignal.timeout(3000)
    });
    const data = await response.json();
    return res.status(response.status).json({
      connected: true,
      endpoint: ARTEMIS_VOICE_BASE,
      ...data
    });
  } catch (err: any) {
    return res.status(200).json({
      connected: false,
      endpoint: ARTEMIS_VOICE_BASE,
      error: `Démon non joignable sur ${ARTEMIS_VOICE_BASE}. Lancez "artemis-voice serve" dans le terminal.`,
      code: 'ECONNREFUSED'
    });
  }
});

// 2. Transcribe: passes real 16kHz mono WAV bytes to artemis-voice Faster-Whisper
app.post('/api/voice/transcribe', async (req, res) => {
  try {
    const targetUrl = `${ARTEMIS_VOICE_BASE}/api/transcribe`;
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        ...getVoiceHeaders(req),
        'Content-Type': 'audio/wav'
      },
      body: req.body,
      signal: AbortSignal.timeout(15000)
    });

    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err: any) {
    return res.status(503).json({
      error: `Erreur transmission Whisper vers ${ARTEMIS_VOICE_BASE}: ${err.message}`
    });
  }
});

// 3. Execute: submits task to Artemis with single-use confirmation token and PIN
app.post('/api/voice/execute', async (req, res) => {
  try {
    const { goal, confirm_token, approval_pin } = req.body;
    if (!goal || typeof goal !== 'string') {
      return res.status(400).json({ error: 'missing_goal' });
    }

    const targetUrl = `${ARTEMIS_VOICE_BASE}/api/execute`;
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        ...getVoiceHeaders(req),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ goal, confirm_token, approval_pin }),
      signal: AbortSignal.timeout(20000)
    });

    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err: any) {
    return res.status(503).json({
      error: `Erreur soumission tâche Artemis: ${err.message}`
    });
  }
});

// 4. Task status: polls active task status
app.get('/api/voice/task', async (req, res) => {
  try {
    const taskId = req.query.id;
    if (!taskId) {
      return res.status(400).json({ error: 'missing_id' });
    }

    const targetUrl = `${ARTEMIS_VOICE_BASE}/api/task?id=${encodeURIComponent(String(taskId))}`;
    const response = await fetch(targetUrl, {
      method: 'GET',
      headers: getVoiceHeaders(req),
      signal: AbortSignal.timeout(5000)
    });
    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err: any) {
    return res.status(503).json({ error: err.message });
  }
});

// 5. Emergency stop: stops current task on Artemis daemon
app.post('/api/voice/stop', async (req, res) => {
  try {
    const targetUrl = `${ARTEMIS_VOICE_BASE}/api/stop`;
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        ...getVoiceHeaders(req),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(req.body || {}),
      signal: AbortSignal.timeout(5000)
    });
    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err: any) {
    return res.status(503).json({ error: err.message });
  }
});

// 6. Speak: server-side TTS proxy
app.post('/api/voice/speak', async (req, res) => {
  try {
    const targetUrl = `${ARTEMIS_VOICE_BASE}/api/speak`;
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        ...getVoiceHeaders(req),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(10000)
    });

    const contentType = response.headers.get('content-type') || 'application/json';
    if (contentType.includes('audio')) {
      const arrayBuffer = await response.arrayBuffer();
      res.setHeader('Content-Type', contentType);
      return res.send(Buffer.from(arrayBuffer));
    }
    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err: any) {
    return res.status(503).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Real Artemis Accessibility Helper Bridge (Port 18888 on phone via ADB)
// -------------------------------------------------------------

app.get('/api/helper/ping', async (req, res) => {
  try {
    const token = req.headers['x-artemis-token'] || req.query.token;
    const headers: Record<string, string> = {};
    if (token) headers['X-Artemis-Token'] = String(token);

    const response = await fetch(`${ARTEMIS_HELPER_BASE}/ping`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(2000)
    });
    const data = await response.json();
    return res.status(response.status).json({
      connected: true,
      endpoint: ARTEMIS_HELPER_BASE,
      ...data
    });
  } catch (err: any) {
    return res.status(200).json({
      connected: false,
      endpoint: ARTEMIS_HELPER_BASE,
      error: `Helper non joignable sur ${ARTEMIS_HELPER_BASE}. Vérifiez "adb forward tcp:18888 tcp:18888".`,
      code: 'ECONNREFUSED'
    });
  }
});

app.post('/api/helper/action', async (req, res) => {
  try {
    const token = req.headers['x-artemis-token'] || req.query.token;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (token) headers['X-Artemis-Token'] = String(token);

    const response = await fetch(`${ARTEMIS_HELPER_BASE}/action`, {
      method: 'POST',
      headers,
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(5000)
    });
    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err: any) {
    return res.status(503).json({
      error: `Erreur injection action sur ${ARTEMIS_HELPER_BASE}: ${err.message}`
    });
  }
});

// -------------------------------------------------------------
// Gemini API Integration (Server-Side)
// -------------------------------------------------------------

app.get('/api/gemini/status', (_req, res) => {
  res.json({
    configured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
    model: 'gemini-3.8-flash',
    provider: 'Google AI Studio',
    supportedFeatures: [
      'Multimodal Screen Analysis (VLM)',
      'Intelligent Voice Intent Classification',
      'Autonomous Plan & Gesture Generation',
      'Icon & Textless UI Element Localization'
    ]
  });
});

app.post('/api/gemini/analyze-screen', async (req, res) => {
  const { prompt, screenApp, domSummary, imageBase64 } = req.body;

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return res.status(400).json({
      success: false,
      error: 'Clé GEMINI_API_KEY non configurée. Définissez-la dans vos secrets ou le fichier .env.'
    });
  }

  try {
    const contents: any[] = [];
    if (imageBase64) {
      contents.push({
        inlineData: {
          mimeType: 'image/png',
          data: imageBase64.replace(/^data:image\/\w+;base64,/, '')
        }
      });
    }

    const systemPrompt = `Tu es le cerveau VLM (Vision-Language Model) de "Mon-Assistant" et du système Artemis pour Android.
Ton rôle est d'analyser l'écran d'un smartphone Android pour déterminer l'action tactile exacte à effectuer.
L'application au premier plan est : "${screenApp || 'Inconnue'}".
Résumé des éléments A11y connus : ${domSummary || 'N/A'}.
La commande vocale de l'utilisateur est : "${prompt || ''}".

Analyse l'écran, localise l'élément UI le plus pertinent (même si c'est une icône sans texte), détermine ses coordonnées (X, Y) sur une grille d'écran 1344 x 2992, et évalue si l'action est sensible (payer, supprimer, etc.).`;

    contents.push({ text: systemPrompt });

    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout Gemini API (5s)')), 5000)
    );

    const generatePromise = ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            thought: { type: Type.STRING },
            targetAction: { type: Type.STRING },
            targetLabel: { type: Type.STRING },
            targetCoordinates: { type: Type.ARRAY, items: { type: Type.INTEGER } },
            confidence: { type: Type.NUMBER },
            isSensitive: { type: Type.BOOLEAN },
            riskAssessment: { type: Type.STRING },
            voiceReply: { type: Type.STRING }
          },
          required: ['thought', 'targetAction', 'targetLabel', 'targetCoordinates', 'isSensitive', 'voiceReply']
        }
      }
    });

    const response = (await Promise.race([generatePromise, timeoutPromise])) as any;
    const parsed = JSON.parse(response.text || '{}');
    return res.json({
      success: true,
      model: 'gemini-3.8-flash',
      ...parsed
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err.message || 'Erreur lors de l’analyse Gemini'
    });
  }
});

// Mounting Vite in development or serving static in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Serveur Mon-Assistant démarré sur http://0.0.0.0:${port}`);
  });
}

startServer();
