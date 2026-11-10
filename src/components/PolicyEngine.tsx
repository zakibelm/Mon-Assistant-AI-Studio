import React, { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  KeyRound,
  FileText,
  Plus,
  Trash2,
  RefreshCw,
  AlertOctagon,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { AuditLogItem } from '../types/assistant';

interface PolicyEngineProps {
  sensitiveWords: string[];
  setSensitiveWords: (words: string[]) => void;
  approvalPin: string;
  setApprovalPin: (pin: string) => void;
  auditLogs: AuditLogItem[];
  onClearLogs: () => void;
}

export const PolicyEngine: React.FC<PolicyEngineProps> = ({
  sensitiveWords,
  setSensitiveWords,
  approvalPin,
  setApprovalPin,
  auditLogs,
  onClearLogs
}) => {
  const [newWord, setNewWord] = useState('');
  const [isProduction, setIsProduction] = useState(true);
  const [pinLockdown, setPinLockdown] = useState(false);
  const [pinFailures, setPinFailures] = useState(0);

  const handleAddWord = () => {
    if (!newWord.trim()) return;
    const clean = newWord.trim().toLowerCase();
    if (!sensitiveWords.includes(clean)) {
      setSensitiveWords([...sensitiveWords, clean]);
    }
    setNewWord('');
  };

  const handleRemoveWord = (word: string) => {
    setSensitiveWords(sensitiveWords.filter((w) => w !== word));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Colonne Gauche : Paramètres de sécurité & Dictionnaire (6 cols) */}
      <div className="lg:col-span-6 flex flex-col space-y-5">
        {/* Card Profil & Durcissement */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Profil de Sécurité Démon</h3>
            </div>
            <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-xs px-2.5 py-0.5 rounded-full font-semibold">
              ARTEMIS_ENV=production
            </span>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div>
                <p className="font-semibold text-slate-200">Mode Production Strict</p>
                <p className="text-[11px] text-slate-400">
                  Exige un jeton d'API au démarrage, interdit les connexions non sécurisées et refuse le contournement de confirmation.
                </p>
              </div>
              <input
                type="checkbox"
                checked={isProduction}
                onChange={(e) => setIsProduction(e.target.checked)}
                className="rounded border-slate-700 text-blue-600 focus:ring-blue-500 bg-slate-900"
              />
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-amber-400" />
                  <span>Code d'Approbation Humain (ARTEMIS_APPROVAL_PIN)</span>
                </span>
                <span className="text-[10px] text-slate-500 font-mono">Secret 4-6 chiffres</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Seul l'humain connaît ce code. Les actions sensibles (virements, suppression, SMS) l'exigent en plus du jeton d'API.
              </p>
              <div className="flex gap-2 pt-1">
                <input
                  type="password"
                  value={approvalPin}
                  onChange={(e) => setApprovalPin(e.target.value)}
                  maxLength={6}
                  placeholder="Ex: 1234"
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white tracking-widest font-mono outline-none focus:border-blue-500"
                />
                <span className="text-[11px] text-slate-500 self-center">
                  Verrouillage automatique après 5 échecs pendant 60 secondes.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card Dictionnaire des mots sensibles */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <AlertOctagon className="w-5 h-5 text-amber-400" />
              <h3 className="text-sm font-bold text-white">Mots Clés Sensibles Détectés (FR / EN / AR)</h3>
            </div>
            <span className="text-xs text-slate-400 font-mono">{sensitiveWords.length} mots actifs</span>
          </div>

          <p className="text-xs text-slate-400 mt-3">
            Toute commande vocale contenant l'un de ces mots déclenche automatiquement l'interception et exige une confirmation explicite avec code PIN :
          </p>

          {/* Form add custom word */}
          <div className="flex gap-2 mt-3">
            <input
              type="text"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddWord()}
              placeholder="Ajouter un mot clé sensible..."
              className="flex-1 bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
            />
            <button
              onClick={handleAddWord}
              className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          {/* Tags list */}
          <div className="mt-4 flex-1 overflow-y-auto max-h-[260px] flex flex-wrap gap-1.5 content-start">
            {sensitiveWords.map((word) => (
              <span
                key={word}
                className="inline-flex items-center gap-1.5 bg-slate-950 border border-slate-800 hover:border-slate-700 px-2.5 py-1 rounded-lg text-xs text-slate-200"
              >
                <span>{word}</span>
                <button
                  onClick={() => handleRemoveWord(word)}
                  className="text-slate-500 hover:text-red-400 ml-1"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Colonne Droite : Journal d'Audit et Événements (6 cols) */}
      <div className="lg:col-span-6 flex flex-col space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-bold text-white">Journal d'Audit Infalsifiable (Audit Trail)</h3>
            </div>
            <button
              onClick={onClearLogs}
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Effacer</span>
            </button>
          </div>

          <p className="text-xs text-slate-400 mt-2 mb-3">
            Chaque ordre reçu par la voix ou le web est horodaté et consigné avec son évaluation d'intention :
          </p>

          <div className="flex-1 overflow-y-auto max-h-[500px] space-y-2.5 pr-1">
            {auditLogs.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-slate-500">
                Aucun événement d'audit consigné pour cette session.
              </div>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-xs space-y-1.5 font-sans"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {log.timestamp} • {log.ipOrOrigin}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        log.status === 'confirmed_by_pin'
                          ? 'bg-amber-950 text-amber-300'
                          : log.status === 'allowed'
                          ? 'bg-emerald-950 text-emerald-300'
                          : 'bg-red-950 text-red-300'
                      }`}
                    >
                      {log.status === 'confirmed_by_pin'
                        ? 'DÉVERROUILLÉ PAR PIN'
                        : log.status === 'allowed'
                        ? 'AUTORISÉ'
                        : 'REFUSÉ / STOPPÉ'}
                    </span>
                  </div>

                  <p className="font-semibold text-slate-200">"{log.commandText}"</p>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono pt-1">
                    <span>Intention : {log.intent}</span>
                    <span>{log.executedStepsCount} actions exécutées sur le téléphone</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
