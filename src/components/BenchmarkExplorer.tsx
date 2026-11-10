import React, { useState } from 'react';
import {
  BarChart3,
  Cpu,
  Zap,
  Globe2,
  HardDrive,
  CheckCircle2,
  Sliders,
  Sparkles,
  HelpCircle
} from 'lucide-react';
import { WHISPER_BENCHMARKS } from '../utils/mockData';
import { WhisperModelSpec } from '../types/assistant';

export const BenchmarkExplorer: React.FC = () => {
  const [selectedModel, setSelectedModel] = useState<WhisperModelSpec>(WHISPER_BENCHMARKS[1]); // Base by default
  const [testAudioSec, setTestAudioSec] = useState(4); // 4 seconds typical voice prompt

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Colonne Gauche : Tableau comparatif des modèles (7 cols) */}
      <div className="lg:col-span-7 flex flex-col space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <BarChart3 className="w-5 h-5 text-indigo-400" />
              <h3 className="text-sm font-bold text-white">Comparatif des Modèles Whisper (STT)</h3>
            </div>
            <span className="text-xs text-slate-400 font-mono">artemis-voice bench</span>
          </div>

          <p className="text-xs text-slate-400 mt-3 mb-4">
            Résultats mesurés sur des enregistrements réels (commandes vocales courtes, noms d'applications, bruit de fond) :
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-sans">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400 font-mono">
                  <th className="pb-2">Modèle</th>
                  <th className="pb-2">Paramètres</th>
                  <th className="pb-2">WER Français</th>
                  <th className="pb-2">WER Arabe</th>
                  <th className="pb-2">Vitesse</th>
                  <th className="pb-2">RAM / VRAM</th>
                  <th className="pb-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {WHISPER_BENCHMARKS.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedModel(m)}
                    className={`cursor-pointer transition hover:bg-slate-800/50 ${
                      selectedModel.id === m.id ? 'bg-blue-950/40 text-blue-200' : 'text-slate-300'
                    }`}
                  >
                    <td className="py-3 font-semibold font-sans">
                      <div className="flex items-center gap-1.5">
                        <span>{m.name}</span>
                        {m.isDefault && (
                          <span className="text-[9px] bg-blue-500/20 text-blue-300 px-1.5 py-0.2 rounded font-sans">
                            Défaut
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 text-slate-400">{m.params}</td>
                    <td className="py-3">
                      <span className={m.werFr < 5 ? 'text-emerald-400 font-bold' : 'text-slate-300'}>
                        {m.werFr}%
                      </span>
                    </td>
                    <td className="py-3 text-slate-400">{m.werAr}%</td>
                    <td className="py-3 text-cyan-400 font-bold">{m.speedMultiplier}x TR</td>
                    <td className="py-3 text-slate-400">{m.vramMb > 0 ? `${m.vramMb} Mo` : 'API'}</td>
                    <td className="py-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedModel(m);
                        }}
                        className={`text-[10px] px-2 py-1 rounded transition font-sans ${
                          selectedModel.id === m.id
                            ? 'bg-blue-600 text-white font-semibold'
                            : 'bg-slate-800 text-slate-300 hover:text-white'
                        }`}
                      >
                        Sélectionner
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Colonne Droite : Simulateur de latence & Recommandation (5 cols) */}
      <div className="lg:col-span-5 flex flex-col space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 pb-3 border-b border-slate-800">
              <Zap className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-bold text-white">Simulateur de Latence & Inférence</h3>
            </div>

            <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
              <div className="flex justify-between items-center text-slate-300">
                <span className="font-semibold text-white">{selectedModel.name}</span>
                <span className="text-cyan-400 font-mono">{selectedModel.params}</span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-400 text-[11px]">
                  <span>Durée de la commande vocale :</span>
                  <span className="font-bold text-white">{testAudioSec} secondes</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={12}
                  value={testAudioSec}
                  onChange={(e) => setTestAudioSec(Number(e.target.value))}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>

              {/* Estimated processing time */}
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
                <span className="text-slate-400">Temps de transcription estimé :</span>
                <span className="font-mono text-base font-bold text-emerald-400">
                  {Math.round((testAudioSec / selectedModel.speedMultiplier) * 1000)} ms
                </span>
              </div>
            </div>

            {/* Recommendations */}
            <div className="mt-4 p-4 rounded-xl bg-blue-950/30 border border-blue-500/30 text-xs space-y-2">
              <div className="flex items-center gap-1.5 text-blue-300 font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Recommandation d'Usage :</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                {selectedModel.recommendedFor}
              </p>
            </div>
          </div>

          <div className="mt-6 p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-500 space-y-1">
            <p className="font-semibold text-slate-400">Commande CLI de benchmark dans votre terminal :</p>
            <code className="block text-cyan-400 font-mono select-all">
              artemis-voice bench --audio-dir ./mes_phrases --models base,small --language fr
            </code>
          </div>
        </div>
      </div>
    </div>
  );
};
