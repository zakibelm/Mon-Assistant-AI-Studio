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
  Send,
  Loader2,
  Radio,
  Wifi,
  WifiOff,
  Activity,
  RefreshCw,
  Zap
} from 'lucide-react';
import {
  IntentResult,
  TaskStatus,
  ExecutionStep
} from '../types/assistant';
import {
  detectIntent,
  speakText,
  encodeMonoWav,
  downsampleBuffer,
  float32ToInt16PCM
} from '../utils/audioEngine';

interface VoiceConsoleProps {
  onExecutePlan: (command: string, intent: IntentResult) => void;
  onEmergencyStop: () => void;
  onRequestPin: (
    command: string,
    confirmToken: string,
    onSubmit: (pin: string) => Promise<{ success: boolean; error?: string }>
  ) => void;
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
  taskStatus: parentTaskStatus,
  executionSteps: parentExecutionSteps,
  sensitiveWords,
  ttsEnabled,
  setTtsEnabled
}) => {
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [wsStatus, setWsStatus] = useState<'connected' | 'connecting' | 'disconnected' | 'streaming'>('disconnected');
  const [wsError, setWsError] = useState<string | null>(null);
  const [streamStats, setStreamStats] = useState<{ framesSent: number; bytesSent: number }>({ framesSent: 0, bytesSent: 0 });
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [handsFreeMode, setHandsFreeMode] = useState(false);
  const [bearerToken, setBearerToken] = useState(() => {
    try {
      return localStorage.getItem('artemis_bearer_token') || '';
    } catch {
      return '';
    }
  });
  const [intent, setIntent] = useState<IntentResult | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string>('Prêt pour la commande vocale');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  // Real Daemon Health
  const [daemonHealth, setDaemonHealth] = useState<{
    connected: boolean;
    endpoint: string;
    stt?: string;
    tts?: boolean;
    error?: string;
  }>({
    connected: false,
    endpoint: 'http://127.0.0.1:8765'
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const pcmChunksRef = useRef<number[]>([]);
  const animationFrameRef = useRef<number | null>(null);
  const isRecordingRef = useRef(false);
  const isPausedRef = useRef(false);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Save token to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('artemis_bearer_token', bearerToken);
    } catch {}
  }, [bearerToken]);

  // Sync refs for audio processor
  useEffect(() => {
    isRecordingRef.current = isRecording;
    isPausedRef.current = isPaused;
  }, [isRecording, isPaused]);

  // Connect to real WebSocket stream (proxied via /api/voice/stream to ws://127.0.0.1:8765/ws/transcribe)
  const connectWebSocket = () => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }
    setWsStatus('connecting');
    setWsError(null);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/voice/stream${bearerToken ? `?token=${encodeURIComponent(bearerToken)}` : ''}`;

    try {
      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus(isRecordingRef.current ? 'streaming' : 'connected');
        setWsError(null);
      };

      ws.onmessage = (event) => {
        try {
          if (typeof event.data === 'string') {
            const data = JSON.parse(event.data);
            if (data.type === 'status') {
              if (data.connected === false) {
                setWsStatus('disconnected');
                setWsError(data.error || 'Démon déconnecté');
              } else if (data.connected === true) {
                setWsStatus(isRecordingRef.current ? 'streaming' : 'connected');
                setWsError(null);
              }
            } else if (data.type === 'partial' || data.is_final === false) {
              const partialText = data.text || '';
              setInterimTranscript(partialText);
            } else if (data.type === 'final' || data.is_final === true || data.done) {
              const finalText = (data.text || '').trim();
              if (finalText) {
                setTranscript((prev) => (prev ? `${prev} ${finalText}` : finalText).trim());
                setInterimTranscript('');
              }
            } else if (data.text) {
              const incoming = (data.text || '').trim();
              if (incoming) {
                setTranscript(incoming);
                setInterimTranscript('');
              }
            }
          }
        } catch {
          if (typeof event.data === 'string' && event.data.trim()) {
            setTranscript((prev) => (prev ? `${prev} ${event.data.trim()}` : event.data.trim()));
            setInterimTranscript('');
          }
        }
      };

      ws.onerror = () => {
        setWsStatus('disconnected');
        setWsError('Erreur de liaison WebSocket avec le démon Artemis');
      };

      ws.onclose = () => {
        setWsStatus('disconnected');
      };
    } catch (err: any) {
      setWsStatus('disconnected');
      setWsError(err.message);
    }
  };

  useEffect(() => {
    connectWebSocket();
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [bearerToken]);

  // Poll real daemon health on mount & every 6 seconds
  const checkHealth = async () => {
    try {
      const res = await fetch('/api/voice/health', {
        headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}
      });
      const data = await res.json();
      setDaemonHealth(data);
    } catch (e: any) {
      setDaemonHealth({
        connected: false,
        endpoint: 'http://127.0.0.1:8765',
        error: e.message
      });
    }
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 6000);
    return () => clearInterval(interval);
  }, [bearerToken]);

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

  // Evaluate intent whenever transcript or interimTranscript changes
  useEffect(() => {
    const activeText = transcript.trim() || interimTranscript.trim();
    if (!activeText) {
      setIntent(null);
      return;
    }
    const res = detectIntent(activeText, sensitiveWords);
    setIntent(res);
  }, [transcript, interimTranscript, sensitiveWords]);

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

      if (!isRecording || isPaused || !analyserRef.current) {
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
  }, [isRecording, isPaused]);

  // Start real Web Audio recording & live streaming over WebSocket
  const startRecording = async () => {
    if (isRecording) return;
    pcmChunksRef.current = [];
    setRecordingDuration(0);
    setIsPaused(false);
    setStreamStats({ framesSent: 0, bytesSent: 0 });
    setInterimTranscript('');
    setStatusMessage('Streaming micro en temps réel vers Faster-Whisper (WebSocket 16 kHz)...');

    // Ensure WebSocket is open
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      connectWebSocket();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      mediaStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyserRef.current = analyser;

      // 2048 samples = ~46ms chunks at 44.1kHz, ideal for low-latency streaming
      const processor = audioCtx.createScriptProcessor(2048, 1, 1);
      processor.onaudioprocess = (e) => {
        if (!isRecordingRef.current || isPausedRef.current) return;
        const channelData = e.inputBuffer.getChannelData(0);
        for (let i = 0; i < channelData.length; i++) {
          pcmChunksRef.current.push(channelData[i]);
        }

        // Downsample to 16kHz and convert to 16-bit PCM for real-time WebSocket streaming
        const resampled = downsampleBuffer(channelData, audioCtx.sampleRate, 16000);
        const pcm16 = float32ToInt16PCM(resampled);

        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(pcm16.buffer as unknown as ArrayBuffer);
          setStreamStats((prev) => ({
            framesSent: prev.framesSent + pcm16.length,
            bytesSent: prev.bytesSent + pcm16.byteLength
          }));
        }
      };

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(audioCtx.destination);

      setIsRecording(true);
      setWsStatus('streaming');

      // Send initial handshake if WS is already open
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            action: 'start',
            format: 'pcm_s16le',
            sampleRate: 16000,
            channels: 1,
            language: 'fr'
          })
        );
      }
    } catch (err: any) {
      setStatusMessage(`Microphone inaccessible : ${err.message}`);
    }
  };

  const togglePause = () => {
    if (!isRecording) return;
    if (isPaused) {
      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume().catch(() => {});
      }
      setIsPaused(false);
      setWsStatus('streaming');
      setStatusMessage('Écoute reprise...');
    } else {
      if (audioContextRef.current && audioContextRef.current.state === 'running') {
        audioContextRef.current.suspend().catch(() => {});
      }
      setIsPaused(true);
      setAudioLevel(0);
      setWsStatus('connected');
      setStatusMessage('Enregistrement en pause.');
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

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'cancel' }));
      setWsStatus('connected');
    }
    setStatusMessage('Enregistrement annulé.');
  };

  // Stop recording & finalize transcription
  const stopRecording = async () => {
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

    // Flush and signal stop on WebSocket
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'stop' }));
      setWsStatus('connected');
    }

    // If interim text is present, merge it into transcript
    if (interimTranscript.trim() && !transcript.trim()) {
      setTranscript(interimTranscript.trim());
      setInterimTranscript('');
      setStatusMessage('Transcription en direct validée.');
      return;
    }

    if (pcmChunksRef.current.length < 1200) {
      setStatusMessage('Enregistrement trop court (moins de 0,5s). Veuillez parler plus longtemps.');
      return;
    }

    // If transcript was already filled via WebSocket streaming, we are all set!
    if (transcript.trim()) {
      setStatusMessage('Flux Whisper finalisé avec succès. Prêt pour exécution.');
      if (ttsEnabled) {
        speakText(`J'ai compris : ${transcript.trim()}`);
      }
      return;
    }

    // Fallback: If daemon only accepts full WAV POST or stream was delayed
    const rawSamples = new Float32Array(pcmChunksRef.current);
    const resampled = downsampleBuffer(rawSamples, 44100, 16000);
    const wavBlob = encodeMonoWav(resampled, 16000);

    setIsTranscribing(true);
    setStatusMessage('Validation du segment audio complet auprès de Whisper...');

    try {
      const res = await fetch('/api/voice/transcribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'audio/wav',
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {})
        },
        body: wavBlob
      });

      if (res.ok) {
        const data = await res.json();
        if (data.text && data.text.trim()) {
          setTranscript(data.text.trim());
          setStatusMessage('Transcription Whisper validée. Prêt pour exécution.');
          if (ttsEnabled) {
            speakText(`J'ai compris : ${data.text.trim()}`);
          }
        } else {
          setStatusMessage("Whisper n'a détecté aucune parole dans l'audio. Réessayez.");
        }
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage(`Erreur serveur Whisper (${res.status}): ${err.error || 'Erreur inconnue'}`);
      }
    } catch (err: any) {
      setStatusMessage(`Serveur Whisper déconnecté (127.0.0.1:8765): ${err.message}`);
    } finally {
      setIsTranscribing(false);
    }
  };

  // Real execution call to /api/voice/execute
  const handleRun = async () => {
    const textToRun = transcript.trim();
    if (!textToRun || isExecuting) return;

    if (intent?.kind === 'stop') {
      handleEmergencyStopReal();
      return;
    }

    setIsExecuting(true);
    setStatusMessage('Envoi de l’ordre au démon Artemis...');

    try {
      const res = await fetch('/api/voice/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {})
        },
        body: JSON.stringify({ goal: textToRun })
      });

      const data = await res.json();

      // Case 1: Server requires confirmation & PIN
      if (res.status === 409 && data.confirm_token) {
        setIsExecuting(false);
        setStatusMessage('Action sensible : code PIN d’approbation humaine requis.');

        // Open PIN modal and pass server submission handler
        onRequestPin(textToRun, data.confirm_token, async (enteredPin: string) => {
          const confirmRes = await fetch('/api/voice/execute', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {})
            },
            body: JSON.stringify({
              goal: textToRun,
              confirm_token: data.confirm_token,
              approval_pin: enteredPin
            })
          });

          const confirmData = await confirmRes.json();
          if (confirmRes.ok && confirmData.task_id) {
            startTaskPolling(confirmData.task_id);
            return { success: true };
          } else {
            return {
              success: false,
              error: confirmData.error === 'invalid_pin'
                ? 'Code PIN incorrect (vérifié par le serveur Artemis).'
                : confirmData.error === 'too_many_attempts'
                ? 'Trop d’échecs. Verrouillage du serveur pendant 60 secondes.'
                : confirmData.error || 'Confirmation refusée.'
            };
          }
        });
        return;
      }

      // Case 2: Normal task accepted
      if (res.ok && data.task_id) {
        startTaskPolling(data.task_id);
      } else {
        setIsExecuting(false);
        setStatusMessage(`Erreur exécution Artemis: ${data.error || 'Requête refusée'}`);
      }
    } catch (err: any) {
      setIsExecuting(false);
      setStatusMessage(`Démon Artemis injoignable: ${err.message}`);
    }
  };

  // Real task polling via /api/voice/task?id=...
  const startTaskPolling = (taskId: string) => {
    setActiveTaskId(taskId);
    setIsExecuting(true);
    setStatusMessage(`Tâche en cours d'exécution sur le téléphone (ID: ${taskId})...`);

    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);

    pollIntervalRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/voice/task?id=${encodeURIComponent(taskId)}`, {
          headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}
        });
        if (res.ok) {
          const data = await res.json();
          if (data.done) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setIsExecuting(false);
            setActiveTaskId(null);
            setStatusMessage(`Tâche ${taskId} terminée avec succès sur le téléphone !`);
            if (ttsEnabled) {
              speakText('Tâche terminée sur le téléphone.');
            }
          }
        }
      } catch {
        // Continue polling until timeout
      }
    }, 800);
  };

  // Real emergency stop via /api/voice/stop
  const handleEmergencyStopReal = async () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    setIsExecuting(false);
    setStatusMessage('Arrêt d’urgence envoyé au démon Artemis...');

    try {
      await fetch('/api/voice/stop', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {})
        },
        body: JSON.stringify({ task_id: activeTaskId })
      });
      setStatusMessage('Tâche interrompue immédiatement par le serveur.');
    } catch (err: any) {
      setStatusMessage(`Erreur envoi arrêt: ${err.message}`);
    }
    onEmergencyStop();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Colonne Gauche : Microphone, PTT & Transcription (7 cols) */}
      <div className="lg:col-span-7 flex flex-col space-y-5">
        {/* Card Session & État Réel du Démon */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center space-x-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  daemonHealth.connected ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
                }`}
              ></span>
              <span className="font-semibold text-slate-200">
                {daemonHealth.connected ? 'Démon Artemis En Ligne' : 'Démon Déconnecté'} :
              </span>
              <code className="bg-slate-950 text-cyan-400 px-2 py-0.5 rounded border border-slate-800 font-mono">
                {daemonHealth.endpoint}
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
              >
                {ttsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{ttsEnabled ? 'Voix Active' : 'Voix Muette'}</span>
              </button>

              <button
                onClick={checkHealth}
                className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800"
                title="Actualiser la connexion"
              >
                <Radio className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {!daemonHealth.connected && (
            <div className="mt-2.5 p-2 rounded-lg bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                Pour exécuter des ordres réels sur votre téléphone : lancez <code>artemis-voice serve</code> dans votre terminal.
              </span>
            </div>
          )}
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
              <span>SPECTRE OSCILLOSCOPE (16 kHz PCM Mono)</span>
              <span>
                {isRecording ? (isPaused ? 'EN PAUSE' : `${audioLevel}% signal`) : 'En attente'}
              </span>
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
                disabled={isTranscribing}
                className="w-36 h-36 rounded-full flex flex-col items-center justify-center gap-2 font-bold text-base bg-gradient-to-b from-blue-600 via-indigo-600 to-blue-800 hover:from-blue-500 hover:to-indigo-600 text-white hover:scale-105 shadow-2xl shadow-blue-600/40 hover:shadow-blue-500/60 ring-4 ring-blue-400/20 transition-all select-none cursor-pointer"
                title="Cliquez pour commencer à parler"
              >
                {isTranscribing ? (
                  <Loader2 className="w-10 h-10 animate-spin" />
                ) : (
                  <Mic className="w-10 h-10" />
                )}
                <span className="text-xs tracking-wider uppercase font-semibold">
                  {isTranscribing ? 'TRANSCRIBING...' : 'PARLER'}
                </span>
              </button>

              <p className="text-xs text-slate-400 mt-4 text-center">
                Cliquez sur <strong>« Parler »</strong> pour démarrer l'écoute (mains libres, options Pause et Arrêt).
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
                  title="Arrêter l’enregistrement et envoyer le WAV au vrai Whisper"
                >
                  <Square className="w-5 h-5 fill-current" />
                  <span>ARRÊT</span>
                </button>
              </div>

              {/* Option 3: Annuler */}
              <button
                onClick={cancelRecording}
                className="mt-3 text-[11px] text-slate-500 hover:text-slate-300 transition"
              >
                Annuler l'enregistrement
              </button>
            </div>
          )}

          {/* Status Message Line */}
          <div className="mt-3 text-xs text-center text-slate-300 font-medium">
            {statusMessage}
          </div>
        </div>

        {/* Card Transcription Temps Réel Whisper (WebSocket Live Stream) */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">Transcription Whisper en Temps Réel</h3>
            </div>

            <div className="flex items-center space-x-2">
              {/* Live WebSocket Status Badge */}
              <div
                className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono border transition-all ${
                  isRecording && wsStatus === 'streaming'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                    : wsStatus === 'connected'
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : wsStatus === 'connecting'
                    ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                    : 'bg-red-500/10 text-red-300 border-red-500/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isRecording
                      ? 'bg-rose-400 animate-ping'
                      : wsStatus === 'connected'
                      ? 'bg-emerald-400'
                      : wsStatus === 'connecting'
                      ? 'bg-amber-400'
                      : 'bg-red-500'
                  }`}
                ></span>
                <span>
                  {isRecording
                    ? 'STREAMING LIVE 16 kHz'
                    : wsStatus === 'connected'
                    ? 'WEBSOCKET CONNECTÉ'
                    : wsStatus === 'connecting'
                    ? 'CONNEXION...'
                    : 'HORS LIGNE'}
                </span>
              </div>

              <button
                onClick={connectWebSocket}
                title="Reconnecter le flux WebSocket"
                className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              {(transcript || interimTranscript) && (
                <button
                  onClick={() => {
                    setTranscript('');
                    setInterimTranscript('');
                  }}
                  className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 px-2 py-0.5 rounded hover:bg-slate-800 transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Effacer</span>
                </button>
              )}
            </div>
          </div>

          {/* Live Streaming Transcript Monitor (Sans saisie manuelle) */}
          <div className="relative min-h-[120px] bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col justify-between shadow-inner">
            <div className="text-sm font-sans leading-relaxed select-text">
              {transcript || interimTranscript ? (
                <div>
                  {transcript && <span className="text-white font-semibold">{transcript} </span>}
                  {interimTranscript && (
                    <span className="text-cyan-300 italic font-medium">{interimTranscript}</span>
                  )}
                  {isRecording && (
                    <span className="inline-block w-2 h-4 bg-cyan-400 ml-1.5 animate-pulse align-middle" />
                  )}
                </div>
              ) : (
                <div className="text-slate-500 text-xs italic flex flex-col items-center justify-center py-5 space-y-1.5">
                  <Activity className="w-5 h-5 text-slate-600 mb-0.5" />
                  <span className="text-slate-400 font-medium">Flux audio en attente de dictée.</span>
                  <span className="text-[11px] text-slate-600">
                    Cliquez sur « PARLER » pour streamer votre voix en continu. Les mots transcrits par Whisper s'afficheront ici en direct.
                  </span>
                </div>
              )}
            </div>

            {/* Stream Telemetry Bar */}
            <div className="mt-3 pt-2.5 border-t border-slate-900 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
              <div className="flex items-center gap-2.5">
                <span className="flex items-center gap-1 text-slate-400">
                  <Zap className="w-3 h-3 text-cyan-400" />
                  <span>Échantillons: {streamStats.framesSent.toLocaleString()}</span>
                </span>
                <span>•</span>
                <span>Flux: {(streamStats.bytesSent / 1024).toFixed(1)} Ko</span>
              </div>
              <span className="text-slate-500">
                16 kHz PCM Mono → ws://127.0.0.1:8765/ws/transcribe
              </span>
            </div>
          </div>

          {wsStatus === 'disconnected' && wsError && (
            <div className="p-2.5 rounded-xl bg-red-950/20 border border-red-500/30 text-xs text-red-300 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-red-400 shrink-0" />
                <span>{wsError}</span>
              </div>
              <button
                onClick={connectWebSocket}
                className="text-[11px] font-semibold text-red-200 underline hover:text-white ml-2 cursor-pointer"
              >
                Réessayer
              </button>
            </div>
          )}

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
                      ? '⚠️ ACTION SENSIBLE — Code PIN Requis Côté Serveur'
                      : intent.kind === 'stop'
                      ? '🛑 COMMANDE D’ARRÊT D’URGENCE'
                      : '✅ COMMANDE SÛRE — Exécution Directe'}
                  </span>
                </div>
                <p className="opacity-90">{intent.reason}</p>
              </div>
            </div>
          )}

          {/* Action Execution Buttons */}
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={handleRun}
              disabled={!transcript.trim() || isExecuting}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-sm transition shadow-lg shadow-emerald-900/30 cursor-pointer"
            >
              {isExecuting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>En cours d'exécution sur le téléphone...</span>
                </>
              ) : intent?.requiresPin ? (
                <>
                  <Lock className="w-4 h-4 text-amber-300" />
                  <span>Exécuter (Demande de confirmation PIN)</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" />
                  <span>Exécuter sur Android via Artemis</span>
                </>
              )}
            </button>

            <button
              onClick={handleEmergencyStopReal}
              className="bg-red-600 hover:bg-red-500 text-white font-semibold py-3 px-5 rounded-xl flex items-center justify-center gap-2 text-sm transition shadow-lg shadow-red-900/30 cursor-pointer"
              title="Coupe immédiatement la tâche en cours sur le démon Artemis"
            >
              <Square className="w-4 h-4 fill-white" />
              <span>STOP</span>
            </button>
          </div>
        </div>
      </div>

      {/* Colonne Droite : Visualiseur d'exécution réel (5 cols) */}
      <div className="lg:col-span-5 flex flex-col space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <Layers className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-bold text-white">Journal d'Exécution Réel</h3>
            </div>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-mono font-medium ${
                isExecuting
                  ? 'bg-blue-500/20 text-blue-400 animate-pulse'
                  : daemonHealth.connected
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {isExecuting ? 'EN EXÉCUTION' : daemonHealth.connected ? 'SERVEUR CONNECTÉ' : 'DÉCONNECTÉ'}
            </span>
          </div>

          {/* Stepper container */}
          <div className="mt-4 flex-1 overflow-y-auto max-h-[500px] space-y-3 pr-1">
            {activeTaskId ? (
              <div className="p-3.5 rounded-xl bg-blue-950/40 border border-blue-500/40 text-xs text-blue-200">
                <div className="flex items-center justify-between font-mono text-[10px] text-blue-400 mb-1">
                  <span>TÂCHE ARTEMIS ACTIVE</span>
                  <span>ID: {activeTaskId}</span>
                </div>
                <p className="font-semibold text-white">Ordre soumis : "{transcript}"</p>
                <div className="flex items-center gap-2 mt-2 text-[11px] text-blue-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Sondage en temps réel du statut auprès du démon...</span>
                </div>
              </div>
            ) : parentExecutionSteps.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <Send className="w-8 h-8 mb-2 opacity-30 text-slate-400" />
                <p className="text-xs font-medium text-slate-400">Aucune commande en cours.</p>
                <p className="text-[11px] text-slate-600 mt-1 max-w-xs">
                  Dictez ou écrivez un ordre, puis cliquez sur « Exécuter sur Android ». Les étapes réelles de navigation s'afficheront ici.
                </p>
              </div>
            ) : (
              parentExecutionSteps.map((step, idx) => (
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
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded uppercase bg-indigo-900/60 text-indigo-300">
                      {step.type}
                    </span>
                  </div>
                  <p className="font-medium text-slate-100">{step.detail}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
