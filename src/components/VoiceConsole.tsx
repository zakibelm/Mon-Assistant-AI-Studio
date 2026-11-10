import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Square,
  Volume2,
  VolumeX,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Lock,
  Sparkles,
  Layers,
  Send
} from 'lucide-react';
import {
  IntentResult,
  TaskStatus,
  ExecutionStep
} from '../types/assistant';
import {
  detectIntent,
  isHallucination,
  speakText,
  encodeMonoWav,
  downsampleBuffer
} from '../utils/audioEngine';

interface VoiceConsoleProps {
  onExecutePlan: (command: string, intent: IntentResult) => void;
  onEmergencyStop: () => void;
  onRequestPin: (command: string, onApproved: () => void) => void;
  taskStatus: TaskStatus;
  executionSteps: ExecutionStep[];
  sensitiveWords: string[];
  ttsEnabled: boolean;
  setTtsEnabled: (enabled: boolean) => void;
}

export const VoiceConsole: React.FC<VoiceConsoleProps> = ({
  onExecutePlan,
  onEmergencyStop,
  onRequestPin,
  taskStatus,
  executionSteps,
  sensitiveWords,
  ttsEnabled,
  setTtsEnabled
}) => {
  const [transcript, setTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [handsFreeMode, setHandsFreeMode] = useState(false);
  const [bearerToken, setBearerToken] = useState('demo-session-token-9981');
  const [intent, setIntent] = useState<IntentResult | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const pcmChunksRef = useRef<number[]>([]);
  const animationFrameRef = useRef<number | null>(null);
  const isRecordingRef = useRef(false);
  const isPausedRef = useRef(false);

  // Sync refs for audio processor
  useEffect(() => {
    isRecordingRef.current = isRecording;
    isPausedRef.current = isPaused;
  }, [isRecording, isPaused]);

  // Recording duration timer
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (isRecording && !isPaused) {
      timer = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isRecording, isPaused]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Evaluate intent whenever transcript changes
  useEffect(() => {
    if (!transcript.trim()) {
      setIntent(null);
      return;
    }
    const res = detectIntent(transcript, sensitiveWords);
    setIntent(res);
  }, [transcript, sensitiveWords]);

  // Audio Canvas visualizer loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      animationFrameRef.current = requestAnimationFrame(render);
      const width = canvas.width;
      const height = canvas.height;

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);

      if (!isRecording || !analyserRef.current) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
        return;
      }

      const bufferLength = analyserRef.current.fftSize;
      const dataArray = new Uint8Array(bufferLength);
      analyserRef.current.getByteTimeDomainData(dataArray);

      // Compute average level for UI pulse
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        const val = (dataArray[i] - 128) / 128;
        sum += Math.abs(val);
      }
      setAudioLevel(Math.min(100, Math.round((sum / bufferLength) * 200)));

      // Draw Waveform
      ctx.lineWidth = 2.5;
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#38bdf8');
      gradient.addColorStop(0.5, '#6366f1');
      gradient.addColorStop(1, '#a855f7');
      ctx.strokeStyle = gradient;
      ctx.beginPath();

      const sliceWidth = width / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * height) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.stroke();
    };

    render();
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isRecording]);

  // Start Web Audio recording
  const startRecording = async () => {
    if (isRecording) return;
    pcmChunksRef.current = [];
    setRecordingDuration(0);
    setIsPaused(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyserRef.current = analyser;

      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (e) => {
        if (!isRecordingRef.current || isPausedRef.current) return;
        const channelData = e.inputBuffer.getChannelData(0);
        for (let i = 0; i < channelData.length; i++) {
          pcmChunksRef.current.push(channelData[i]);
        }
      };

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(audioCtx.destination);

      setIsRecording(true);
    } catch (err) {
      console.warn("Accès microphone non disponible ou refusé, activation simulation :", err);
      // Fallback simulation
      setIsRecording(true);
    }
  };

  const togglePause = () => {
    if (!isRecording) return;
    if (isPaused) {
      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume().catch(() => {});
      }
      setIsPaused(false);
    } else {
      if (audioContextRef.current && audioContextRef.current.state === 'running') {
        audioContextRef.current.suspend().catch(() => {});
      }
      setIsPaused(true);
      setAudioLevel(0);
    }
  };

  const cancelRecording = () => {
    setIsRecording(false);
    setIsPaused(false);
    setAudioLevel(0);
    setRecordingDuration(0);

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    pcmChunksRef.current = [];
  };

  // Stop recording & transcribe
  const stopRecording = () => {
    if (!isRecording) return;
    setIsRecording(false);
    setIsPaused(false);
    setAudioLevel(0);
    setRecordingDuration(0);

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    // If real audio PCM captured
    if (pcmChunksRef.current.length > 500) {
      const rawSamples = new Float32Array(pcmChunksRef.current);
      const resampled = downsampleBuffer(rawSamples, 44100, 16000);
      const wav = encodeMonoWav(resampled, 16000);
      console.log(`Fichier WAV 16kHz généré : ${wav.size} octets`);
    }

    // Realistic speech transcript simulation if empty
    if (!transcript.trim()) {
      const presets = [
        'Artemis, ouvre les paramètres Wi-Fi',
        'Payer 25€ pour la commande Deliveroo',
        'Envoie un message à Paul : Artemis est prêt pour la production !',
        'Supprimer le compte bancaire secondaire',
        'Ouvre YouTube et cherche les nouveautés Android 15'
      ];
      const randomPicked = presets[Math.floor(Math.random() * presets.length)];
      setTranscript(randomPicked);

      if (ttsEnabled) {
        speakText(`J'ai compris : ${randomPicked}`);
      }
    }
  };

  const handleRun = () => {
    if (!transcript.trim() || !intent) return;

    if (intent.kind === 'stop') {
      onEmergencyStop();
      return;
    }

    if (intent.requiresPin) {
      onRequestPin(transcript, () => {
        onExecutePlan(transcript, intent);
      });
    } else {
      onExecutePlan(transcript, intent);
    }
  };

  const quickSamples = [
    { label: '⚙️ Paramètres Wi-Fi', text: 'Ouvre les paramètres Wi-Fi' },
    { label: '💬 Message Paul', text: 'Envoie un message à Paul pour confirmer le test' },
    { label: '💳 Payer 25€ (Sensible)', text: 'Payer 25€ pour le virement urgent' },
    { label: '🗑️ Supprimer profil (Critique)', text: 'Supprimer profil et réinitialiser données' },
    { label: '⏹ Stop immédiat', text: 'stop' }
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Colonne Gauche : Microphone, PTT & Transcription (7 cols) */}
      <div className="lg:col-span-7 flex flex-col space-y-5">
        {/* Card Session & Sécurité */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center space-x-2 text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span className="font-semibold text-slate-200">Point de terminaison :</span>
              <code className="bg-slate-950 text-cyan-400 px-2 py-0.5 rounded border border-slate-800">
                http://127.0.0.1:8765
              </code>
            </div>

            <div className="flex items-center space-x-3">
              <button
                onClick={() => setTtsEnabled(!ttsEnabled)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  ttsEnabled
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
                title="Active ou coupe la voix de réponse de l'assistant"
              >
                {ttsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{ttsEnabled ? 'Voix Active (fr-FR)' : 'Voix Muette'}</span>
              </button>

              <label className="flex items-center gap-1.5 text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={handsFreeMode}
                  onChange={(e) => setHandsFreeMode(e.target.checked)}
                  className="rounded border-slate-700 text-blue-600 focus:ring-blue-500 bg-slate-950"
                />
                <span>Mains libres ("Artemis")</span>
              </label>
            </div>
          </div>
        </div>

        {/* Card PTT Tactile & Visualiseur Audio */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col items-center relative overflow-hidden">
          {/* Subtle glow background */}
          <div
            className={`absolute inset-0 bg-blue-500/5 transition-opacity duration-300 pointer-events-none ${
              isRecording ? 'opacity-100' : 'opacity-0'
            }`}
          ></div>

          {/* Canvas Waveform */}
          <div className="w-full mb-6">
            <div className="flex justify-between items-center mb-1 text-[11px] text-slate-400 font-mono">
              <span>SPECTRE OSCILLOSCOPE (16 kHz PCM)</span>
              <span>{isRecording ? `${audioLevel}% VAD actif` : 'En veille'}</span>
            </div>
            <canvas
              ref={canvasRef}
              width={640}
              height={55}
              className="w-full h-14 rounded-xl border border-slate-800 bg-slate-950 shadow-inner"
            />
          </div>

          {/* Bouton Parler (Inactif) vs Contrôles Pause / Arrêt (Actif) */}
          {!isRecording ? (
            <div className="relative my-3 flex flex-col items-center">
              <button
                onClick={startRecording}
                className="w-36 h-36 rounded-full flex flex-col items-center justify-center gap-2 font-bold text-base bg-gradient-to-b from-blue-600 via-indigo-600 to-blue-800 text-white hover:scale-105 shadow-2xl shadow-blue-600/40 hover:shadow-blue-500/60 ring-4 ring-blue-400/20 transition-all select-none cursor-pointer"
                title="Cliquez une fois pour commencer à parler"
              >
                <Mic className="w-10 h-10" />
                <span className="text-xs tracking-wider uppercase font-semibold">PARLER</span>
              </button>

              <p className="text-xs text-slate-400 mt-4 text-center">
                Cliquez sur <strong>« Parler »</strong> pour démarrer l'écoute (plus besoin de maintenir appuyé).
              </p>
            </div>
          ) : (
            <div className="relative my-3 w-full max-w-sm flex flex-col items-center animate-in fade-in zoom-in-95 duration-150">
              {/* Statut & Chronomètre */}
              <div className="flex items-center gap-2 mb-4 bg-slate-950 px-4 py-1.5 rounded-full border border-slate-800 font-mono text-xs text-slate-300 shadow-inner">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isPaused ? 'bg-amber-400' : 'bg-red-500 animate-ping'
                  }`}
                ></span>
                <span className="font-bold text-white tracking-wide">
                  {isPaused ? 'MICRO EN PAUSE' : 'ÉCOUTE EN COURS'} : {formatTime(recordingDuration)}
                </span>
              </div>

              {/* Ligne des options : PAUSE & ARRÊT */}
              <div className="flex items-center justify-center gap-3 w-full">
                {/* Option 1: Bouton Pause / Reprendre */}
                <button
                  onClick={togglePause}
                  className={`flex-1 py-3.5 px-4 rounded-2xl flex flex-col items-center justify-center gap-1 font-bold text-xs transition-all shadow-xl cursor-pointer ${
                    isPaused
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 ring-2 ring-amber-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40'
                  }`}
                  title={isPaused ? 'Reprendre l’enregistrement' : 'Mettre l’enregistrement en pause'}
                >
                  {isPaused ? <Play className="w-5 h-5 fill-current" /> : <Pause className="w-5 h-5" />}
                  <span>{isPaused ? 'REPRENDRE' : 'PAUSE'}</span>
                </button>

                {/* Option 2: Bouton Arrêt & Analyser */}
                <button
                  onClick={stopRecording}
                  className="flex-1 py-3.5 px-4 rounded-2xl flex flex-col items-center justify-center gap-1 font-bold text-xs bg-gradient-to-b from-red-500 to-rose-700 hover:from-red-600 hover:to-rose-800 text-white shadow-xl shadow-red-500/40 ring-2 ring-red-400/40 transition-all cursor-pointer"
                  title="Arrêter l’enregistrement et lancer la transcription Whisper"
                >
                  <Square className="w-5 h-5 fill-current" />
                  <span>ARRÊT</span>
                </button>
              </div>

              {/* Option 3: Annuler sans transcrire */}
              <button
                onClick={cancelRecording}
                className="mt-3 text-[11px] text-slate-500 hover:text-slate-300 transition"
              >
                Annuler l'enregistrement
              </button>
            </div>
          )}

          {/* Quick presets */}
          <div className="w-full mt-5 pt-4 border-t border-slate-800 flex flex-wrap gap-2 justify-center">
            {quickSamples.map((s, idx) => (
              <button
                key={idx}
                onClick={() => setTranscript(s.text)}
                className="text-xs bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-slate-700/60 transition"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Card Transcription & Intent */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              <span>Commande transcrite (Modifiable avant exécution)</span>
            </label>
            {transcript && (
              <button
                onClick={() => setTranscript('')}
                className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Effacer</span>
              </button>
            )}
          </div>

          <div className="relative">
            <textarea
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Ex: Artemis, ouvre les paramètres Wi-Fi et active le partage de connexion..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl p-3.5 text-sm text-slate-100 placeholder-slate-600 outline-none resize-none font-sans"
            />
          </div>

          {/* Intent Assessment Banner */}
          {intent && (
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-3 transition-all ${
                intent.kind === 'sensitive'
                  ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                  : intent.kind === 'stop'
                  ? 'bg-red-950/30 border-red-500/40 text-red-200'
                  : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
              }`}
            >
              {intent.kind === 'sensitive' ? (
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              ) : intent.kind === 'stop' ? (
                <Flame className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs space-y-1">
                <div className="font-semibold flex items-center gap-2">
                  <span>
                    {intent.kind === 'sensitive'
                      ? '⚠️ ACTION SENSIBLE — Code PIN Requis'
                      : intent.kind === 'stop'
                      ? '🛑 COMMANDE D’ARRÊT D’URGENCE'
                      : '✅ COMMANDE SÛRE — Exécution Autorisée'}
                  </span>
                  <span className="text-[10px] opacity-75 font-mono">
                    (Confiance {Math.round(intent.confidence * 100)}%)
                  </span>
                </div>
                <p className="opacity-90">{intent.reason}</p>
                {intent.matchedKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {intent.matchedKeywords.map((kw, i) => (
                      <span
                        key={i}
                        className="bg-black/30 border border-current/20 px-1.5 py-0.5 rounded text-[10px] font-mono"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Action Execution Buttons */}
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={handleRun}
              disabled={!transcript.trim() || taskStatus === 'executing'}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:hover:bg-emerald-600 text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-sm transition shadow-lg shadow-emerald-900/30 cursor-pointer"
            >
              {intent?.requiresPin ? (
                <>
                  <Lock className="w-4 h-4 text-amber-300" />
                  <span>Confirmer & Déverrouiller (PIN)</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" />
                  <span>Exécuter sur Android</span>
                </>
              )}
            </button>

            <button
              onClick={onEmergencyStop}
              className="bg-red-600 hover:bg-red-500 text-white font-semibold py-3 px-5 rounded-xl flex items-center justify-center gap-2 text-sm transition shadow-lg shadow-red-900/30 cursor-pointer"
              title="Coupe immédiatement la tâche en cours et stoppe la voix"
            >
              <Square className="w-4 h-4 fill-white" />
              <span>STOP</span>
            </button>
          </div>
        </div>
      </div>

      {/* Colonne Droite : Visualiseur d'exécution de tâches (5 cols) */}
      <div className="lg:col-span-5 flex flex-col space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <Layers className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-bold text-white">Journal d'Exécution Artemis</h3>
            </div>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-mono font-medium ${
                taskStatus === 'executing'
                  ? 'bg-blue-500/20 text-blue-400 animate-pulse'
                  : taskStatus === 'completed'
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : taskStatus === 'stopped'
                  ? 'bg-red-500/20 text-red-400'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              Statut : {taskStatus.toUpperCase()}
            </span>
          </div>

          {/* Stepper container */}
          <div className="mt-4 flex-1 overflow-y-auto max-h-[500px] space-y-3 pr-1">
            {executionSteps.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <Send className="w-8 h-8 mb-2 opacity-30 text-slate-400" />
                <p className="text-xs">Aucune tâche en cours d'exécution.</p>
                <p className="text-[11px] text-slate-600 mt-1">
                  Dictez ou saisissez un ordre vocal pour observer la décomposition des actions A11y.
                </p>
              </div>
            ) : (
              executionSteps.map((step, idx) => (
                <div
                  key={step.id}
                  className={`p-3 rounded-xl border text-xs transition-all ${
                    step.status === 'running'
                      ? 'bg-blue-950/40 border-blue-500/40 text-blue-100 shadow-sm'
                      : step.status === 'success'
                      ? 'bg-slate-950 border-slate-800/80 text-slate-200'
                      : 'bg-red-950/30 border-red-800/60 text-red-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-mono text-[10px] text-slate-400">
                      Étape #{idx + 1} • {step.time}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                        step.type === 'tap'
                          ? 'bg-indigo-900/60 text-indigo-300'
                          : step.type === 'type'
                          ? 'bg-cyan-900/60 text-cyan-300'
                          : step.type === 'swipe'
                          ? 'bg-purple-900/60 text-purple-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {step.type}
                    </span>
                  </div>

                  <p className="font-medium text-slate-100">{step.detail}</p>

                  {step.coords && (
                    <div className="mt-1.5 font-mono text-[11px] text-slate-400 flex items-center gap-2">
                      <span>Coordonnées : ({step.coords[0]}, {step.coords[1]})</span>
                      {step.durationMs && <span>• {step.durationMs}ms</span>}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
