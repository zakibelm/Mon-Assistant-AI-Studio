import React, { useState } from 'react';
import { Header } from './components/Header';
import { VoiceConsole } from './components/VoiceConsole';
import { DeviceMirror } from './components/DeviceMirror';
import { PolicyEngine } from './components/PolicyEngine';
import { HelperDiagnostics } from './components/HelperDiagnostics';
import { BenchmarkExplorer } from './components/BenchmarkExplorer';
import { PinModal } from './components/PinModal';
import { ExportModal } from './components/ExportModal';
import { GeminiConnector } from './components/GeminiConnector';
import { OfflineIndicator } from './components/OfflineIndicator';

import {
  DeviceInfo,
  TaskStatus,
  ExecutionStep,
  AuditLogItem,
  IntentResult
} from './types/assistant';
import {
  INITIAL_DEVICE_INFO,
  INITIAL_AUDIT_LOGS
} from './utils/mockData';
import { DEFAULT_SENSITIVE_WORDS, speakText } from './utils/audioEngine';

export default function App() {
  const [activeTab, setActiveTab] = useState<'voice' | 'mirror' | 'gemini' | 'policy' | 'helper' | 'benchmarks'>('voice');
  const [device, setDevice] = useState<DeviceInfo>(INITIAL_DEVICE_INFO);
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('idle');
  const [executionSteps, setExecutionSteps] = useState<ExecutionStep[]>([]);
  const [sensitiveWords, setSensitiveWords] = useState<string[]>(DEFAULT_SENSITIVE_WORDS);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(INITIAL_AUDIT_LOGS);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  // Fetch real server audit logs (SEC-11)
  const refreshAuditLogs = async () => {
    try {
      const res = await fetch('/api/audit/logs');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.logs)) {
          const mapped: AuditLogItem[] = data.logs.map((l: any) => ({
            id: l.id,
            timestamp: new Date(l.timestamp).toLocaleTimeString('fr-FR'),
            commandText: l.detail,
            intent: l.isSensitive ? 'sensitive' : 'safe',
            status: l.status,
            executedStepsCount: 1,
            ipOrOrigin: l.clientIp || '127.0.0.1'
          }));
          setAuditLogs(mapped);
        }
      }
    } catch {}
  };

  React.useEffect(() => {
    refreshAuditLogs();
  }, [taskStatus]);

  // Modals
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pendingCommand, setPendingCommand] = useState('');
  const [pendingConfirmToken, setPendingConfirmToken] = useState<string | undefined>(undefined);
  const [pendingSubmitPin, setPendingSubmitPin] = useState<
    ((pin: string) => Promise<{ success: boolean; error?: string }>) | null
  >(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Execute real automated task on Artemis without faking or hardcoding (RT-06)
  const handleExecutePlan = async (command: string, intent: IntentResult) => {
    setTaskStatus('executing');
    const now = new Date().toLocaleTimeString('fr-FR');
    const stepId = `step-${Date.now()}`;

    setExecutionSteps([
      {
        id: stepId,
        time: now,
        type: 'decision',
        detail: `Transmission de l'ordre réel à Artemis : "${command.slice(0, 40)}..."`,
        status: 'running'
      }
    ]);

    if (ttsEnabled) {
      speakText(`Exécution en cours : ${command}`);
    }

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('artemis_bearer_token') || '' : '';
      const res = await fetch('/api/voice/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ goal: command })
      });

      const data = await res.json();

      // Case 1: Sensitive action requiring PIN approval (server-authoritative)
      if (res.status === 409 && data.confirm_token) {
        setTaskStatus('idle');
        setExecutionSteps((prev) => [
          {
            ...prev[0],
            status: 'failed',
            detail: `Ordre sensible bloqué par le serveur. Approbation PIN requise.`
          }
        ]);

        handleRequestPin(command, data.confirm_token, async (enteredPin: string) => {
          const confirmRes = await fetch('/api/voice/execute', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {})
            },
            body: JSON.stringify({
              goal: command,
              confirm_token: data.confirm_token,
              approval_pin: enteredPin
            })
          });
          const confirmData = await confirmRes.json();
          if (confirmRes.ok && confirmData.task_id) {
            pollTaskCompletion(confirmData.task_id, command);
            return { success: true };
          }
          return {
            success: false,
            error: confirmData.error === 'invalid_pin'
              ? 'Code PIN incorrect (vérifié côté serveur).'
              : confirmData.error === 'too_many_attempts'
              ? 'Trop d’échecs. Verrouillage serveur 60s.'
              : confirmData.error || 'Confirmation refusée.'
          };
        });
        return;
      }

      // Case 2: Direct Task started
      if (res.ok && data.task_id) {
        pollTaskCompletion(data.task_id, command);
      } else {
        setTaskStatus('failed');
        setExecutionSteps((prev) => [
          {
            ...prev[0],
            status: 'failed',
            detail: `Échec d'exécution Artemis: ${data.error || 'Refusé par le démon'}`
          }
        ]);
      }
    } catch (err: any) {
      setTaskStatus('failed');
      setExecutionSteps((prev) => [
        {
          ...prev[0],
          status: 'failed',
          detail: `Démon Artemis injoignable (127.0.0.1:8765): ${err.message}`
        }
      ]);
    }
  };

  const pollTaskCompletion = (taskId: string, command: string) => {
    setExecutionSteps((prev) => [
      {
        ...prev[0],
        status: 'running',
        detail: `Tâche active sur le téléphone (ID: ${taskId}). Attente confirmation appareil...`
      }
    ]);

    const token = typeof window !== 'undefined' ? localStorage.getItem('artemis_bearer_token') || '' : '';
    const pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/voice/task?id=${encodeURIComponent(taskId)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (res.ok) {
          const data = await res.json();
          if (data.done) {
            clearInterval(pollInterval);
            setTaskStatus('completed');
            setExecutionSteps((prev) => [
              {
                ...prev[0],
                status: 'success',
                detail: `Action terminée et attestée avec succès par l'appareil (Tâche ${taskId})`
              }
            ]);
            if (ttsEnabled) {
              speakText('Action terminée avec succès sur votre téléphone.');
            }
            refreshAuditLogs();
          }
        }
      } catch {
        // Continue polling until timeout
      }
    }, 1000);

    setTimeout(() => {
      clearInterval(pollInterval);
    }, 45000);
  };

  // Emergency stop handler (SEC-08 & RT-07)
  const handleEmergencyStop = async () => {
    setTaskStatus('stopped');
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('artemis_bearer_token') || '' : '';
      const res = await fetch('/api/voice/stop', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({})
      });

      const data = await res.json().catch(() => ({}));

      setExecutionSteps((prev) => [
        ...prev.map((s) => (s.status === 'running' ? { ...s, status: 'failed' as const } : s)),
        {
          id: `stop-${Date.now()}`,
          time: new Date().toLocaleTimeString('fr-FR'),
          type: 'decision',
          detail: res.ok && data.verifiedStopped
            ? '🛑 ARRÊT D’URGENCE : Confirmé par le démon Artemis et interrompu instantanément.'
            : `⚠️ ARRÊT D’URGENCE : Statut incertain renvoyé par le démon (${data.error || 'non joignable'}).`,
          status: res.ok ? ('failed' as const) : ('failed' as const)
        }
      ]);
    } catch (err: any) {
      setExecutionSteps((prev) => [
        {
          id: `stop-${Date.now()}`,
          time: new Date().toLocaleTimeString('fr-FR'),
          type: 'decision',
          detail: `🛑 ARRÊT D’URGENCE : Signal envoyé (erreur réseau: ${err.message})`,
          status: 'failed' as const
        }
      ]);
    }

    refreshAuditLogs();
  };

  // Direct manual gesture handler with real verification (RT-06)
  const handleSendGesture = async (type: string, detail: string, payload?: Record<string, any>) => {
    const stepId = `man-${Date.now()}`;
    const initialStep: ExecutionStep = {
      id: stepId,
      time: new Date().toLocaleTimeString('fr-FR'),
      type: type === 'tap' ? 'tap' : type === 'swipe' ? 'swipe' : type === 'type' ? 'type' : 'key',
      detail: `${detail} — Envoi au Helper...`,
      status: 'running'
    };
    setExecutionSteps((prev) => [initialStep, ...prev.slice(0, 5)]);

    const helperToken = typeof window !== 'undefined' ? localStorage.getItem('artemis_helper_token') || '' : '';
    try {
      const res = await fetch('/api/helper/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(helperToken ? { 'X-Artemis-Token': helperToken } : {})
        },
        body: JSON.stringify(payload || { cmd: type })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setExecutionSteps((prev) =>
          prev.map((s) =>
            s.id === stepId
              ? { ...s, status: 'success', detail: `${detail} — Confirmé par le Helper Android (200 OK)` }
              : s
          )
        );
      } else {
        setExecutionSteps((prev) =>
          prev.map((s) =>
            s.id === stepId
              ? { ...s, status: 'failed', detail: `${detail} — Échec Helper: ${data.message || data.error || 'Erreur'}` }
              : s
          )
        );
      }
    } catch (err: any) {
      setExecutionSteps((prev) =>
        prev.map((s) =>
          s.id === stepId
            ? { ...s, status: 'failed', detail: `${detail} — Helper déconnecté (${err.message})` }
            : s
        )
      );
    }
  };

  // PIN request modal
  const handleRequestPin = (
    command: string,
    confirmToken: string,
    onSubmit: (pin: string) => Promise<{ success: boolean; error?: string }>
  ) => {
    setPendingCommand(command);
    setPendingConfirmToken(confirmToken);
    setPendingSubmitPin(() => onSubmit);
    setIsPinModalOpen(true);
  };

  const handlePinApproved = () => {
    setIsPinModalOpen(false);
    setPendingSubmitPin(null);
    setPendingConfirmToken(undefined);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* Header with Navigation */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        device={device}
        onOpenExport={() => setIsExportModalOpen(true)}
      />

      {/* Main Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'voice' && (
          <VoiceConsole
            onExecutePlan={handleExecutePlan}
            onEmergencyStop={handleEmergencyStop}
            onRequestPin={handleRequestPin}
            taskStatus={taskStatus}
            executionSteps={executionSteps}
            sensitiveWords={sensitiveWords}
            ttsEnabled={ttsEnabled}
            setTtsEnabled={setTtsEnabled}
          />
        )}

        {activeTab === 'mirror' && (
          <DeviceMirror device={device} onSendGesture={handleSendGesture} />
        )}

        {activeTab === 'gemini' && (
          <GeminiConnector
            onSendGesture={handleSendGesture}
            ttsEnabled={ttsEnabled}
          />
        )}

        {activeTab === 'policy' && (
          <PolicyEngine
            sensitiveWords={sensitiveWords}
            setSensitiveWords={setSensitiveWords}
            auditLogs={auditLogs}
            onRefreshLogs={refreshAuditLogs}
          />
        )}

        {activeTab === 'helper' && (
          <HelperDiagnostics device={device} onSendGesture={handleSendGesture} />
        )}

        {activeTab === 'benchmarks' && <BenchmarkExplorer />}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-4 text-center text-xs text-slate-500">
        <p>
          Mon-Assistant Pro Suite • Intégration native Artemis (Apache 2.0) • Faster-Whisper & TTS • Loopback 127.0.0.1:{device.loopbackPort}
        </p>
      </footer>

      {/* Modals */}
      <PinModal
        isOpen={isPinModalOpen}
        commandText={pendingCommand}
        confirmToken={pendingConfirmToken}
        onSubmitPin={
          pendingSubmitPin ||
          (async () => ({ success: false, error: 'Gestionnaire de confirmation non configuré.' }))
        }
        onSuccess={handlePinApproved}
        onCancel={() => {
          setIsPinModalOpen(false);
          setPendingSubmitPin(null);
          setPendingConfirmToken(undefined);
        }}
      />

      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
      />

      {/* Offline Status Toast */}
      <OfflineIndicator />
    </div>
  );
}
