import { IntentResult } from '../types/assistant';

// Default sensitive words in French, English, and Arabic (from packages/artemis-voice/src/artemis_voice/intent.py)
export const DEFAULT_SENSITIVE_WORDS = [
  // French
  'payer', 'paiement', 'acheter', 'carte bancaire', 'virement', 'supprimer', 'effacer', 'reinitialiser',
  'formater', 'desinstaller', 'mot de passe', 'code pin', 'envoyer argent', 'transférer', 'confirmer achat',
  // English
  'pay', 'payment', 'buy', 'purchase', 'wire', 'transfer', 'delete', 'wipe', 'reset', 'erase',
  'uninstall', 'password', 'pin', 'send money', 'checkout',
  // Arabic
  'دفع', 'شراء', 'تحويل', 'حذف', 'مسح', 'كلمة المرور', 'رمز', 'ارسال مال'
];

export const STOP_WORDS = ['stop', 'arrête', 'arrete', 'quitter', 'annuler', 'pause', 'bloque'];
export const WAKE_WORDS = ['artemis', 'hé artemis', 'he artemis', 'dis artemis', 'hey artemis', 'ok artemis'];

export const WHISPER_HALLUCINATIONS = [
  "merci d'avoir regardé",
  "merci d'avoir visionné",
  "sous-titrage",
  "sous-titres réalisés",
  "thank you for watching",
  "thanks for watching",
  "subtitles by",
  "transcription réalisée"
];

export function isHallucination(text: string): boolean {
  const clean = text.trim().toLowerCase();
  if (clean.length < 2) return true;
  return WHISPER_HALLUCINATIONS.some(h => clean.includes(h));
}

export function detectIntent(text: string, customSensitiveWords: string[] = []): IntentResult {
  const clean = text.trim().toLowerCase();
  const allSensitive = [...DEFAULT_SENSITIVE_WORDS, ...customSensitiveWords.map(w => w.toLowerCase())];

  // 1. Check stop
  if (STOP_WORDS.some(w => clean === w || clean.startsWith(w + ' '))) {
    return {
      kind: 'stop',
      command: text,
      matchedKeywords: ['stop'],
      requiresPin: false,
      confidence: 0.99,
      reason: "Commande d'arrêt d'urgence immédiat reconnue"
    };
  }

  // 2. Check wake word only
  if (WAKE_WORDS.includes(clean)) {
    return {
      kind: 'wake_only',
      command: text,
      matchedKeywords: [clean],
      requiresPin: false,
      confidence: 0.95,
      reason: "Mot d'éveil seul, en attente de commande"
    };
  }

  // 3. Check sensitive actions
  const matched = allSensitive.filter(word => clean.includes(word));
  if (matched.length > 0) {
    return {
      kind: 'sensitive',
      command: text,
      matchedKeywords: matched,
      requiresPin: true,
      confidence: 0.92,
      reason: `Action sensible détectée : mots clés [${matched.join(', ')}]. Code PIN ou confirmation requise.`
    };
  }

  // 4. Safe command
  return {
    kind: 'safe',
    command: text,
    matchedKeywords: [],
    requiresPin: false,
    confidence: 0.88,
    reason: "Commande ordinaire d'automatisation sans risque financier ou destructions de données"
  };
}

// Convert audio buffer into standard 16kHz mono WAV format (mirrors artemis-voice web/index.html)
export function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF identifier
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  // format chunk identifier
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // chunk length
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  // data chunk identifier
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  // float32 samples to 16-bit PCM
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function downsampleBuffer(buffer: Float32Array, inRate: number, outRate = 16000): Float32Array {
  if (inRate === outRate) return buffer;
  const ratio = inRate / outRate;
  const outLength = Math.floor(buffer.length / ratio);
  const result = new Float32Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), buffer.length);
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += buffer[j];
      count++;
    }
    result[i] = count ? sum / count : 0;
  }
  return result;
}

export function float32ToInt16PCM(samples: Float32Array): Int16Array {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return pcm;
}

// Browser TTS helper with French voice priority
export function speakText(text: string, onEnd?: () => void): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const frVoice =
    voices.find(v => v.lang === 'fr-CA') ||
    voices.find(v => v.lang.startsWith('fr')) ||
    voices[0];

  if (frVoice) {
    utterance.voice = frVoice;
    utterance.lang = frVoice.lang;
  }
  utterance.rate = 1.05;
  utterance.pitch = 1.0;

  utterance.onend = () => {
    onEnd?.();
  };
  utterance.onerror = () => {
    onEnd?.();
  };

  window.speechSynthesis.speak(utterance);
}
