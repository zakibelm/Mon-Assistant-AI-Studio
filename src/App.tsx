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
  const [approvalPin, setApprovalPin] = useState('1234');
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(INITIAL_AUDIT_LOGS);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  // Modals
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pendingCommand, setPendingCommand] = useState('');
  const [pendingConfirmToken, setPendingConfirmToken] = useState<string | undefined>(undefined);
  const [pendingSubmitPin, setPendingSubmitPin] = useState<
    ((pin: string) => Promise<{ success: boolean; error?: string }>) | null
  >(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Execute an automated task step-by-step
  const handleExecutePlan = (command: string, intent: IntentResult) => {
    setTaskStatus('executing');
    const now = new Date().toLocaleTimeString('fr-FR');

    const newSteps: ExecutionStep[] = [
      {
        id: `step-${Date.now()}-1`,
        time: now,
        type: 'read',
        detail: 'Inspection de l’arbre d’accessibilité via /snapshot (com.artemis.helper)',
        status: 'running',
        durationMs: 24
      }
    ];
    setExecutionSteps(newSteps);

    if (ttsEnabled) {
      speakText(`Exécution en cours : ${command}`);
    }

    // Step 2 : Finding target node
    setTimeout(() => {
      setExecutionSteps((prev) => [
        { ...prev[0], status: 'success' },
        {
          id: `step-${Date.now()}-2`,
          time: new Date().toLocaleTimeString('fr-FR'),
          type: 'decision',
          detail: `Localisation de la vue cible correspondant à "${command.slice(0, 30)}..."`,
          status: 'running',
          durationMs: 45
        }
      ]);
    }, 600);

    // Step 3 : Injecting gesture
    setTimeout(() => {
      const isSettings = command.toLowerCase().includes('param');
      const coords: [number, number] = isSettings ? [672, 310] : [640, 480];

      setExecutionSteps((prev) => [
        prev[0],
        { ...prev[1], status: 'success' },
        {
          id: `step-${Date.now()}-3`,
          time: new Date().toLocaleTimeString('fr-FR'),
          type: 'tap',
          coords,
          detail: `Injection du geste tap aux coordonnées (${coords[0]}, ${coords[1]}) via GestureController`,
          status: 'running',
          durationMs: 60
        }
      ]);
    }, 1300);

    // Step 4 : Completed
    setTimeout(() => {
      setExecutionSteps((prev) => [
        prev[0],
        prev[1],
        { ...prev[2], status: 'success' },
        {
          id: `step-${Date.now()}-4`,
          time: new Date().toLocaleTimeString('fr-FR'),
          type: 'read',
          detail: 'Vérification de l’état final de l’écran : action terminée avec succès.',
          status: 'success',
          durationMs: 22
        }
      ]);
      setTaskStatus('completed');

      if (ttsEnabled) {
        speakText('Action terminée avec succès sur votre téléphone.');
      }

      // Add to audit trail
      const auditEntry: AuditLogItem = {
        id: `audit-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('fr-FR'),
        commandText: command,
        intent: intent.kind,
        status: intent.requiresPin ? 'confirmed_by_pin' : 'allowed',
        executedStepsCount: 4,
        ipOrOrigin: '127.0.0.1 (Web PTT)'
      };
      setAuditLogs((prev) => [auditEntry, ...prev]);
    }, 2100);
  };

  // Emergency stop handler
  const handleEmergencyStop = () => {
    setTaskStatus('stopped');
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    setExecutionSteps((prev) => [
      ...prev.map((s) => (s.status === 'running' ? { ...s, status: 'failed' as const } : s)),
      {
        id: `stop-${Date.now()}`,
        time: new Date().toLocaleTimeString('fr-FR'),
        type: 'decision',
        detail: '🛑 ARRÊT D’URGENCE : Processus et synthèse vocale interrompus instantanément.',
        status: 'failed'
      }
    ]);

    const auditEntry: AuditLogItem = {
      id: `audit-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString('fr-FR'),
      commandText: 'Commande STOP immédiat',
      intent: 'stop',
      status: 'stopped',
      executedStepsCount: 0,
      ipOrOrigin: '127.0.0.1 (Bouton Stop)'
    };
    setAuditLogs((prev) => [auditEntry, ...prev]);
  };

  // Direct manual gesture handler
  const handleSendGesture = (type: string, detail: string) => {
    const step: ExecutionStep = {
      id: `man-${Date.now()}`,
      time: new Date().toLocaleTimeString('fr-FR'),
      type: type === 'tap' ? 'tap' : type === 'swipe' ? 'swipe' : type === 'type' ? 'type' : 'key',
      detail: `${detail} exécuté via ArtemisAccessibilityHelper`,
      status: 'success',
      durationMs: 24
    };
    setExecutionSteps((prev) => [step, ...prev.slice(0, 5)]);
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
            approvalPin={approvalPin}
            setApprovalPin={setApprovalPin}
            auditLogs={auditLogs}
            onClearLogs={() => setAuditLogs([])}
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
