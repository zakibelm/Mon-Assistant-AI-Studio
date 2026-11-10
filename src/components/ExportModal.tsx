import React, { useState } from 'react';
import { X, Copy, Check, Download, Code2, Sparkles, FolderGit2 } from 'lucide-react';
import { generateModernDropInHtml } from '../utils/exportTemplate';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const dropInHtml = generateModernDropInHtml();

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(dropInHtml);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([dropInHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-slate-900 border border-blue-500/30 rounded-3xl p-6 shadow-2xl relative flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center space-x-2">
            <Sparkles className="w-5 h-5 text-blue-400" />
            <h3 className="text-base font-bold text-white">
              Prêt pour Production : Remplacement Drop-In de l'interface
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-full hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Instructions */}
        <div className="mt-4 space-y-3 text-xs text-slate-300">
          <p>
            Vous pouvez remplacer directement le fichier existant minimaliste de votre dépôt par ce binaire autonome prêt pour la production :
          </p>
          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center gap-2 font-mono text-[11px] text-cyan-300">
            <FolderGit2 className="w-4 h-4 shrink-0 text-blue-400" />
            <span>packages/artemis-voice/src/artemis_voice/web/index.html</span>
          </div>

          <p className="text-slate-400">
            Cette version intègre l'oscilloscope audio temps réel (Web Audio 16kHz mono WAV), la gestion du PIN d'approbation tactile, l'anti-hallucination Whisper, la détection lexicale multilingue et le design néomorphique sombre ultra-réactif.
          </p>
        </div>

        {/* Actions bar */}
        <div className="flex items-center gap-3 my-4">
          <button
            onClick={handleCopy}
            className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-semibold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Code copié dans le presse-papiers !' : 'Copier le code HTML complet'}</span>
          </button>

          <button
            onClick={handleDownload}
            className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-2.5 px-4 rounded-xl text-xs flex items-center gap-2 transition border border-slate-700 cursor-pointer"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            <span>Télécharger index.html</span>
          </button>
        </div>

        {/* Preview of the code */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1 font-mono">
            <span>Aperçu du code source (Drop-in pur HTML/CSS/JS sans dépendance externe) :</span>
            <span>~300 lignes</span>
          </div>
          <pre className="flex-1 overflow-y-auto bg-slate-950 p-3 rounded-xl border border-slate-800 text-[10px] font-mono text-slate-400 max-h-56 select-all">
            {dropInHtml}
          </pre>
        </div>
      </div>
    </div>
  );
};
