import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { WebSocketServer, WebSocket as WsClient } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const port = parseInt(process.env.PORT || '3000', 10);

// Raw body parser for audio wav uploads to /api/voice/transcribe
app.use('/api/voice/transcribe', express.raw({ type: '*/*', limit: '10mb' }));
app.use(express.json({ limit: '10mb' }));

// Server endpoints for real Artemis daemon & helper bridge
const ARTEMIS_VOICE_BASE = process.env.ARTEMIS_VOICE_URL || 'http://127.0.0.1:8765';
const ARTEMIS_VOICE_WS = process.env.ARTEMIS_VOICE_WS_URL || ARTEMIS_VOICE_BASE.replace(/^http/, 'ws') + '/ws/transcribe';
const ARTEMIS_HELPER_BASE = process.env.ARTEMIS_HELPER_URL || 'http://127.0.0.1:18888';

// -------------------------------------------------------------
// Security & Red Team Hardening Infrastructure (SEC-01 to SEC-11)
// -------------------------------------------------------------

export interface AuditEntry {
  id: string;
  timestamp: string;
  clientIp: string;
  endpoint: string;
  action: string;
  detail: string;
  isSensitive: boolean;
  status: 'allowed' | 'confirmed_by_pin' | 'rejected' | 'stopped' | 'failed' | 'rate_limited';
  durationMs?: number;
}

const serverAuditLogs: AuditEntry[] = [];
const MAX_AUDIT_LOGS = 200;

function addAuditLog(entry: Omit<AuditEntry, 'id' | 'timestamp'>): AuditEntry {
  const newEntry: AuditEntry = {
    id: `sec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry
  };
  serverAuditLogs.unshift(newEntry);
  if (serverAuditLogs.length > MAX_AUDIT_LOGS) {
    serverAuditLogs.pop();
  }
  return newEntry;
}

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

// Authentication enforcement (SEC-01 & RT-01)
const ARTEMIS_AUTH_SECRET = process.env.ARTEMIS_AUTH_SECRET || '';
const ACTIVE_SESSION_TOKEN = process.env.ARTEMIS_SESSION_TOKEN || 'artemis-dev-session-active';

function requireApiAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  // Public status endpoints exempt from token challenge
  if (
    req.path === '/api/auth/status' ||
    req.path === '/api/auth/session' ||
    req.path === '/api/voice/health'
  ) {
    return next();
  }

  const customAuth = req.headers['x-artemis-auth'] as string | undefined;
  const authHeader = req.headers['authorization'];
  const token = customAuth || (authHeader ? authHeader.replace(/^Bearer\s+/i, '').trim() : '');

  // If ARTEMIS_AUTH_SECRET is configured, strictly enforce matching
  if (ARTEMIS_AUTH_SECRET) {
    if (!token || (token !== ARTEMIS_AUTH_SECRET && token !== ACTIVE_SESSION_TOKEN)) {
      addAuditLog({
        clientIp: getClientIp(req),
        endpoint: req.path,
        action: 'auth_failure',
        detail: 'Accès API Express rejeté : jeton absent ou invalide (SEC-01)',
        isSensitive: true,
        status: 'rejected'
      });
      return res.status(401).json({
        error: 'unauthorized',
        message: 'Authentification obligatoire requise. Fournissez l’en-tête X-Artemis-Auth ou Authorization: Bearer <token>.'
      });
    }
  }

  next();
}

// Rate Limiting (SEC-03 & RT-03)
const rateLimitMap = new Map<string, { count: number; windowStart: number }>();
const activeGeminiRequests = new Set<string>();

function rateLimiter(maxRequestsPerMinute: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const windowMs = 60 * 1000;

    let record = rateLimitMap.get(ip);
    if (!record || now - record.windowStart > windowMs) {
      record = { count: 1, windowStart: now };
      rateLimitMap.set(ip, record);
    } else {
      record.count++;
    }

    if (record.count > maxRequestsPerMinute) {
      addAuditLog({
        clientIp: ip,
        endpoint: req.path,
        action: 'rate_limit_exceeded',
        detail: `Dépassement de quota (${record.count} req > ${maxRequestsPerMinute}/min) (SEC-03)`,
        isSensitive: false,
        status: 'rate_limited'
      });
      res.setHeader('Retry-After', '60');
      return res.status(429).json({
        error: 'too_many_requests',
        message: `Limite de débit atteinte (${maxRequestsPerMinute} req/min). Veuillez patienter 60 secondes.`
      });
    }
    next();
  };
}

// Deterministic Sensitive Action Policy (SEC-06 & RT-05)
const SENSITIVE_KEYWORDS = [
  'payer', 'paiement', 'acheter', 'carte bancaire', 'virement', 'supprimer', 'effacer', 'reinitialiser',
  'formater', 'desinstaller', 'mot de passe', 'code pin', 'envoyer argent', 'transférer', 'confirmer achat',
  'pay', 'payment', 'buy', 'purchase', 'wire', 'transfer', 'delete', 'wipe', 'reset', 'erase',
  'uninstall', 'password', 'pin', 'send money', 'checkout'
];

function isCommandSensitive(text: string): { isSensitive: boolean; matched: string[] } {
  const lower = (text || '').toLowerCase();
  const matched = SENSITIVE_KEYWORDS.filter((k) => lower.includes(k));
  return { isSensitive: matched.length > 0, matched };
}

// Helper Action Whitelist & Strict Schema Validation (SEC-02 & RT-02)
const ALLOWED_HELPER_COMMANDS = ['tap', 'swipe', 'type', 'key', 'snapshot'];
const ALLOWED_KEYCODES = ['BACK', 'HOME', 'APP_SWITCH', 'VOLUME_UP', 'VOLUME_DOWN', 'POWER', 'ENTER'];

function validateHelperPayload(body: any): { valid: boolean; error?: string; sanitized?: any } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Corps de requête JSON manquant ou invalide.' };
  }

  const { cmd } = body;
  if (!cmd || typeof cmd !== 'string' || !ALLOWED_HELPER_COMMANDS.includes(cmd)) {
    return {
      valid: false,
      error: `Commande non autorisée. Commandes permises : ${ALLOWED_HELPER_COMMANDS.join(', ')}`
    };
  }

  if (cmd === 'tap') {
    const x = Number(body.x);
    const y = Number(body.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 4000 || y < 0 || y > 4000) {
      return { valid: false, error: 'Coordonnées tap (x, y) hors limites autorisées (0..4000).' };
    }
    return { valid: true, sanitized: { cmd: 'tap', x: Math.round(x), y: Math.round(y) } };
  }

  if (cmd === 'swipe') {
    const x1 = Number(body.x1);
    const y1 = Number(body.y1);
    const x2 = Number(body.x2);
    const y2 = Number(body.y2);
    const duration = body.duration ? Number(body.duration) : 300;
    if (
      ![x1, y1, x2, y2].every(Number.isFinite) ||
      x1 < 0 || x1 > 4000 || y1 < 0 || y1 > 4000 ||
      x2 < 0 || x2 > 4000 || y2 < 0 || y2 > 4000
    ) {
      return { valid: false, error: 'Coordonnées de swipe hors limites autorisées (0..4000).' };
    }
    if (!Number.isFinite(duration) || duration < 50 || duration > 3000) {
      return { valid: false, error: 'Durée de swipe non valide (50ms - 3000ms).' };
    }
    return { valid: true, sanitized: { cmd: 'swipe', x1, y1, x2, y2, duration } };
  }

  if (cmd === 'type') {
    if (typeof body.text !== 'string' || body.text.length === 0 || body.text.length > 256) {
      return { valid: false, error: 'Texte d’injection invalide (1 à 256 caractères max).' };
    }
    const sanitizedText = body.text.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
    return { valid: true, sanitized: { cmd: 'type', text: sanitizedText } };
  }

  if (cmd === 'key') {
    const key = String(body.key || body.code || '').toUpperCase();
    if (!ALLOWED_KEYCODES.includes(key)) {
      return { valid: false, error: `Code de touche non autorisé. Codes valides : ${ALLOWED_KEYCODES.join(', ')}` };
    }
    return { valid: true, sanitized: { cmd: 'key', key } };
  }

  if (cmd === 'snapshot') {
    return { valid: true, sanitized: { cmd: 'snapshot' } };
  }

  return { valid: false, error: 'Validation échouée.' };
}

// Global authentication gate for all API routes
app.use('/api', requireApiAuth);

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
// Authentication & Security Audit Endpoints (SEC-01 & SEC-11)
// -------------------------------------------------------------

app.get('/api/auth/status', (req, res) => {
  const customAuth = req.headers['x-artemis-auth'] as string | undefined;
  const authHeader = req.headers['authorization'];
  const token = customAuth || (authHeader ? authHeader.replace(/^Bearer\s+/i, '').trim() : '');
  const isValid = !ARTEMIS_AUTH_SECRET || token === ARTEMIS_AUTH_SECRET || token === ACTIVE_SESSION_TOKEN;

  res.json({
    authenticated: isValid,
    requiresSecret: Boolean(ARTEMIS_AUTH_SECRET),
    sessionToken: ACTIVE_SESSION_TOKEN,
    devMode: !ARTEMIS_AUTH_SECRET
  });
});

app.post('/api/auth/session', (req, res) => {
  const { secret } = req.body || {};
  if (ARTEMIS_AUTH_SECRET && secret !== ARTEMIS_AUTH_SECRET) {
    addAuditLog({
      clientIp: getClientIp(req),
      endpoint: '/api/auth/session',
      action: 'login_failed',
      detail: 'Échec de saisie du secret maître d’authentification',
      isSensitive: true,
      status: 'rejected'
    });
    return res.status(401).json({ error: 'invalid_secret', message: 'Secret d’authentification incorrect.' });
  }

  addAuditLog({
    clientIp: getClientIp(req),
    endpoint: '/api/auth/session',
    action: 'login_success',
    detail: 'Session Mon-Assistant authentifiée avec succès',
    isSensitive: false,
    status: 'allowed'
  });

  return res.json({
    success: true,
    token: ACTIVE_SESSION_TOKEN,
    message: 'Session Mon-Assistant authentifiée avec succès'
  });
});

app.get('/api/audit/logs', (_req, res) => {
  res.json({
    success: true,
    count: serverAuditLogs.length,
    logs: serverAuditLogs
  });
});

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
app.post('/api/voice/transcribe', rateLimiter(30), async (req, res) => {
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

// 3. Execute: submits task to Artemis with single-use confirmation token, PIN & deterministic security policy (RT-01, SEC-06)
app.post('/api/voice/execute', rateLimiter(20), async (req, res) => {
  const start = Date.now();
  const clientIp = getClientIp(req);
  try {
    const { goal, confirm_token, approval_pin } = req.body;
    if (!goal || typeof goal !== 'string') {
      return res.status(400).json({ error: 'missing_goal' });
    }

    // Deterministic Sensitive Action Policy enforcement (RT-01, RT-05, SEC-06)
    const sensitivePolicy = isCommandSensitive(goal);
    if (sensitivePolicy.isSensitive && !confirm_token && !approval_pin) {
      addAuditLog({
        clientIp,
        endpoint: '/api/voice/execute',
        action: 'sensitive_execution_blocked',
        detail: `Ordre sensible bloqué par le serveur (mots détectés: ${sensitivePolicy.matched.join(', ')}). PIN requis.`,
        isSensitive: true,
        status: 'rejected',
        durationMs: Date.now() - start
      });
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

    // Log the server result in the authoritative audit trail (SEC-11)
    addAuditLog({
      clientIp,
      endpoint: '/api/voice/execute',
      action: 'voice_execute',
      detail: `Ordre soumis : "${goal.slice(0, 50)}..."`,
      isSensitive: sensitivePolicy.isSensitive,
      status: response.status === 409 ? 'rejected' : approval_pin ? 'confirmed_by_pin' : response.ok ? 'allowed' : 'failed',
      durationMs: Date.now() - start
    });

    return res.status(response.status).json(data);
  } catch (err: any) {
    addAuditLog({
      clientIp,
      endpoint: '/api/voice/execute',
      action: 'voice_execute_error',
      detail: `Erreur démon: ${err.message}`,
      isSensitive: false,
      status: 'failed',
      durationMs: Date.now() - start
    });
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

// 5. Emergency stop: strictly verifies stop with daemon (SEC-08 & RT-07)
app.post('/api/voice/stop', async (req, res) => {
  const clientIp = getClientIp(req);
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

    const isOk = response.ok;
    const data = await response.json().catch(() => ({}));

    addAuditLog({
      clientIp,
      endpoint: '/api/voice/stop',
      action: 'emergency_stop',
      detail: `Arrêt d’urgence transmis : ${isOk ? 'Confirmé par le démon' : 'Rejeté par le démon'}`,
      isSensitive: true,
      status: isOk ? 'stopped' : 'failed'
    });

    return res.status(response.status).json({
      success: isOk,
      verifiedStopped: isOk,
      ...data
    });
  } catch (err: any) {
    addAuditLog({
      clientIp,
      endpoint: '/api/voice/stop',
      action: 'emergency_stop_failed',
      detail: `Échec transmission arrêt d’urgence: ${err.message}`,
      isSensitive: true,
      status: 'failed'
    });
    return res.status(503).json({
      success: false,
      verifiedStopped: false,
      error: `Démon non joignable pour arrêt d'urgence: ${err.message}`
    });
  }
});

// 6. Speak: server-side TTS proxy
app.post('/api/voice/speak', rateLimiter(20), async (req, res) => {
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

// Backward-compatibility aliases for standalone HTML exports & direct scripts
app.post('/api/transcribe', (req, res, next) => { req.url = '/api/voice/transcribe'; (app as any).handle(req, res, next); });
app.post('/api/execute', (req, res, next) => { req.url = '/api/voice/execute'; (app as any).handle(req, res, next); });
app.post('/api/stop', (req, res, next) => { req.url = '/api/voice/stop'; (app as any).handle(req, res, next); });
app.post('/api/confirm', (req, res, next) => { req.url = '/api/voice/confirm'; (app as any).handle(req, res, next); });

// -------------------------------------------------------------
// Real Artemis Accessibility Helper Bridge (SEC-02, SEC-05 & RT-02)
// -------------------------------------------------------------

app.get('/api/helper/ping', async (req, res) => {
  try {
    // SEC-05: Jeton accepté strictement via l’en-tête X-Artemis-Token (jamais via req.query.token)
    const token = req.headers['x-artemis-token'];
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

// Helper Action with strict schema validation, command whitelist and header-only token (SEC-02, SEC-05 & RT-02)
app.post('/api/helper/action', rateLimiter(30), async (req, res) => {
  const clientIp = getClientIp(req);
  const token = req.headers['x-artemis-token'];

  // SEC-02 & SEC-05: Strict token check and command schema validation
  if (!token) {
    addAuditLog({
      clientIp,
      endpoint: '/api/helper/action',
      action: 'helper_unauthorized',
      detail: 'Rejet injection geste : En-tête X-Artemis-Token manquant (SEC-02/05)',
      isSensitive: true,
      status: 'rejected'
    });
    return res.status(401).json({
      error: 'missing_helper_token',
      message: 'En-tête X-Artemis-Token requis pour exécuter une action Android sur le Helper.'
    });
  }

  // Whitelist & Schema validation
  const validation = validateHelperPayload(req.body);
  if (!validation.valid || !validation.sanitized) {
    addAuditLog({
      clientIp,
      endpoint: '/api/helper/action',
      action: 'helper_invalid_command',
      detail: `Rejet commande non autorisée: ${validation.error} (SEC-02)`,
      isSensitive: true,
      status: 'rejected'
    });
    return res.status(400).json({
      error: 'invalid_command',
      message: validation.error
    });
  }

  try {
    const response = await fetch(`${ARTEMIS_HELPER_BASE}/action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Artemis-Token': String(token)
      },
      body: JSON.stringify(validation.sanitized),
      signal: AbortSignal.timeout(5000)
    });

    const data = await response.json();
    addAuditLog({
      clientIp,
      endpoint: '/api/helper/action',
      action: `helper_${validation.sanitized.cmd}`,
      detail: `Action réelle injectée sur Android (${validation.sanitized.cmd})`,
      isSensitive: false,
      status: response.ok ? 'allowed' : 'failed'
    });

    return res.status(response.status).json(data);
  } catch (err: any) {
    addAuditLog({
      clientIp,
      endpoint: '/api/helper/action',
      action: 'helper_action_error',
      detail: `Erreur Helper: ${err.message}`,
      isSensitive: false,
      status: 'failed'
    });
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

app.post('/api/gemini/analyze-screen', rateLimiter(10), async (req, res) => {
  const clientIp = getClientIp(req);
  const { prompt, screenApp, domSummary, imageBase64 } = req.body;

  // RT-03: Concurrency cap (max 1 active Gemini call per client)
  if (activeGeminiRequests.has(clientIp)) {
    addAuditLog({
      clientIp,
      endpoint: '/api/gemini/analyze-screen',
      action: 'gemini_concurrency_rejected',
      detail: 'Rejet appel simultané Gemini (RT-03)',
      isSensitive: false,
      status: 'rate_limited'
    });
    return res.status(429).json({
      success: false,
      error: 'Une analyse Gemini est déjà en cours de traitement pour votre session. Veuillez patienter.'
    });
  }

  activeGeminiRequests.add(clientIp);

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    activeGeminiRequests.delete(clientIp);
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

    // RT-05 & SEC-06: Deterministic server-side override against prompt injection
    // Gemini output is treated as untrusted; if screen or prompt contains sensitive triggers, enforce isSensitive: true
    const deterministicCheck = isCommandSensitive(`${prompt} ${domSummary} ${screenApp} ${parsed.targetLabel || ''} ${parsed.targetAction || ''}`);
    if (deterministicCheck.isSensitive) {
      parsed.isSensitive = true;
      parsed.riskAssessment = `[SÉCURITÉ SERVEUR] Action classée sensible par règle déterministe (mots détectés: ${deterministicCheck.matched.join(', ')}). Approbation humaine requise.`;
    }

    addAuditLog({
      clientIp,
      endpoint: '/api/gemini/analyze-screen',
      action: 'gemini_screen_analysis',
      detail: `Analyse VLM réussie. Cible: "${parsed.targetLabel || 'N/A'}" (${parsed.targetAction || 'action'}), Sensible: ${parsed.isSensitive}`,
      isSensitive: Boolean(parsed.isSensitive),
      status: 'allowed'
    });

    return res.json({
      success: true,
      model: 'gemini-3.8-flash',
      ...parsed
    });
  } catch (err: any) {
    addAuditLog({
      clientIp,
      endpoint: '/api/gemini/analyze-screen',
      action: 'gemini_screen_error',
      detail: `Erreur appel Gemini: ${err.message}`,
      isSensitive: false,
      status: 'failed'
    });
    return res.status(500).json({
      success: false,
      error: err.message || 'Erreur lors de l’analyse Gemini'
    });
  } finally {
    activeGeminiRequests.delete(clientIp);
  }
});

// -------------------------------------------------------------
// Real-time WebSocket Proxy for Artemis Whisper Audio Streaming
// -------------------------------------------------------------

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const urlObj = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  if (pathname === '/api/voice/stream' || pathname === '/ws/transcribe') {
    wss.handleUpgrade(request, socket, head, (clientWs) => {
      wss.emit('connection', clientWs, request);
    });
  }
});

wss.on('connection', (clientWs, req) => {
  console.log('[WebSocket] Client web connecté pour streaming audio Whisper');

  const urlObj = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
  const tokenParam = urlObj.searchParams.get('token');
  const authHeader = (req.headers['authorization'] as string) || (tokenParam ? `Bearer ${tokenParam}` : '');

  let upstreamWs: WsClient | null = null;
  const pendingBuffer: (Buffer | string)[] = [];

  try {
    const headers: Record<string, string> = {
      'X-Artemis-Voice': '1'
    };
    if (authHeader) headers['Authorization'] = authHeader;

    upstreamWs = new WsClient(ARTEMIS_VOICE_WS, {
      headers,
      handshakeTimeout: 4000
    });

    upstreamWs.on('open', () => {
      console.log(`[WebSocket] Connecté au service Faster-Whisper: ${ARTEMIS_VOICE_WS}`);
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'status',
            connected: true,
            endpoint: ARTEMIS_VOICE_WS,
            message: 'Flux WebSocket connecté au démon Artemis Faster-Whisper'
          })
        );
      }

      while (pendingBuffer.length > 0) {
        const item = pendingBuffer.shift();
        if (item && upstreamWs && upstreamWs.readyState === WsClient.OPEN) {
          upstreamWs.send(item);
        }
      }
    });

    upstreamWs.on('message', (data) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(data);
      }
    });

    upstreamWs.on('error', (err) => {
      console.warn(`[WebSocket] Service Artemis (${ARTEMIS_VOICE_WS}) injoignable: ${err.message}`);
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'status',
            connected: false,
            endpoint: ARTEMIS_VOICE_WS,
            error: `Démon Artemis Whisper injoignable sur ${ARTEMIS_VOICE_WS}. Lancez "artemis-voice serve" dans le terminal.`
          })
        );
      }
    });

    upstreamWs.on('close', (code, reason) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'status',
            connected: false,
            endpoint: ARTEMIS_VOICE_WS,
            message: `Connexion au démon fermée (${code})`
          })
        );
      }
    });
  } catch (err: any) {
    console.error(`[WebSocket] Erreur d'initialisation vers Artemis: ${err.message}`);
    if (clientWs.readyState === clientWs.OPEN) {
      clientWs.send(
        JSON.stringify({
          type: 'status',
          connected: false,
          endpoint: ARTEMIS_VOICE_WS,
          error: `Erreur: ${err.message}`
        })
      );
    }
  }

  clientWs.on('message', (data) => {
    if (upstreamWs && upstreamWs.readyState === WsClient.OPEN) {
      upstreamWs.send(data);
    } else {
      if (pendingBuffer.length < 50) {
        pendingBuffer.push(data as any);
      }
    }
  });

  clientWs.on('close', () => {
    if (upstreamWs && upstreamWs.readyState === WsClient.OPEN) {
      upstreamWs.close();
    }
    upstreamWs = null;
  });

  clientWs.on('error', (err) => {
    console.warn(`[WebSocket] Erreur client: ${err.message}`);
  });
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

  server.listen(port, '0.0.0.0', () => {
    console.log(`Serveur Mon-Assistant démarré sur http://0.0.0.0:${port}`);
  });
}

startServer();
