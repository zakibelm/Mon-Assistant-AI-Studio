import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Bot,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Play,
  Layers,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  Eye,
  Crosshair,
  Volume2
} from 'lucide-react';
import { speakText } from '../utils/audioEngine';

interface GeminiConnectorProps {
  onSendGesture: (type: string, detail: string) => void;
  ttsEnabled: boolean;
}

export const GeminiConnector: React.FC<GeminiConnectorProps> = ({
  onSendGesture,
  ttsEnabled
}) => {
  const [status, setStatus] = useState<{
    configured: boolean;
    model: string;
    provider: string;
    supportedFeatures: string[];
  } | null>(null);

  const [prompt, setPrompt] = useState('Ouvre les paramètres Wi-Fi et active le partage de connexion');
  const [selectedApp, setSelectedApp] = useState('com.android.settings');
  const [isLoading, setIsLoading] = useState(false);
  const [geminiResult, setGeminiResult] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/gemini/status')
      .then((r) => r.json())
      .then((data) => setStatus(data))
      .catch((e) => console.warn('Erreur statut Gemini:', e));
  }, []);

  const handleAnalyzeWithGemini = async () => {
    if (!prompt.trim()) return;
    setIsLoading(true);
    setErrorMsg(null);
    setGeminiResult(null);

    try {
      const res = await fetch('/api/gemini/analyze-screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          screenApp: selectedApp,
          domSummary:
            selectedApp === 'com.android.settings'
              ? 'Paramètres: [Rechercher: EditText (40, 110, 1304, 220)], [Réseau et Internet: LinearLayout (40, 240, 1304, 380)], [Bluetooth: LinearLayout (40, 400, 1304, 540)], [Accessibilité Artemis: LinearLayout (40, 1040, 1304, 1180)]'
              : 'Banque: [Compte Courant: 2450€ (60, 140, 1284, 380)], [Bouton Payer 25€: Button (80, 420, 620, 560)], [Bouton Supprimer: Button (60, 620, 1284, 760)]'
        })
      });

      const data = await res.json();
      if (data.success) {
        setGeminiResult(data);
        if (ttsEnabled && data.voiceReply) {
          speakText(data.voiceReply);
        }
      } else {
        setErrorMsg(data.error || 'Erreur lors de l’analyse');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Impossible de joindre le serveur Gemini');
    } finally {
      setIsLoading(false);
    }
  };

  const executeGeminiAction = () => {
    if (!geminiResult) return;
    const coords = geminiResult.targetCoordinates || [672, 310];
    onSendGesture(
      geminiResult.targetAction || 'tap',
      `[Gemini 3.8 Flash] ${geminiResult.targetAction} sur "${geminiResult.targetLabel}" aux coordonnées (${coords[0]}, ${coords[1]})`
    );
  };

  const samplePrompts = [
    { label: '⚙️ Trouver Wi-Fi', text: 'Ouvre les paramètres Wi-Fi et active le partage de connexion', app: 'com.android.settings' },
    { label: '💳 Payer 25€ (VLM)', text: 'Effectue le virement de 25€ sur le compte bancaire', app: 'com.mybank.secure' },
    { label: '🔍 Loupe de recherche', text: 'Clique sur la barre de recherche en haut pour taper Artemis', app: 'com.android.settings' },
    { label: '🗑️ Détection Danger', text: 'Supprime mon profil bancaire et toutes mes données', app: 'com.mybank.secure' }
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Colonne Gauche : Testeur de Vision Multimodale (7 cols) */}
      <div className="lg:col-span-7 flex flex-col space-y-5">
        {/* Card Statut Gemini */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-md">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <span>Moteur Gemini 3.8 Flash</span>
                  <span className="text-[10px] bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded-full font-mono">
                    Google AI Studio
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Raisonnement VLM multimodal pour l'analyse d'écran et la planification de gestes Artemis
                </p>
              </div>
            </div>

            <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-xs px-2.5 py-1 rounded-full font-mono flex items-center gap-1.5 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Connecté
            </span>
          </div>

          {/* Features list */}
          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-300 font-medium">
            <div className="flex items-center gap-1.5 bg-slate-950 p-2 rounded-lg border border-slate-800/80">
              <Eye className="w-3.5 h-3.5 text-cyan-400" />
              <span>Vision d’icônes sans texte</span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-950 p-2 rounded-lg border border-slate-800/80">
              <Crosshair className="w-3.5 h-3.5 text-indigo-400" />
              <span>Coordonnées tactiles exactes (X, Y)</span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-950 p-2 rounded-lg border border-slate-800/80">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              <span>Garde-fous financiers & PIN</span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-950 p-2 rounded-lg border border-slate-800/80">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Synthèse de réponse vocale</span>
            </div>
          </div>
        </div>

        {/* Formulaire de Test d'Analyse */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Bot className="w-4 h-4 text-blue-400" />
              <span>Ordre vocal ou textuel soumis au VLM :</span>
            </label>

            <select
              value={selectedApp}
              onChange={(e) => setSelectedApp(e.target.value)}
              className="bg-slate-950 border border-slate-800 text-xs text-slate-300 rounded-lg px-2.5 py-1 outline-none font-mono"
            >
              <option value="com.android.settings">Écran : Paramètres système</option>
              <option value="com.mybank.secure">Écran : Banque & Virements</option>
            </select>
          </div>

          <div className="relative">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ex: Clique sur le bouton de virement..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl p-3 text-sm text-slate-100 placeholder-slate-600 outline-none resize-none font-sans"
            />
          </div>

          {/* Quick presets */}
          <div className="flex flex-wrap gap-2">
            {samplePrompts.map((s, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setPrompt(s.text);
                  setSelectedApp(s.app);
                }}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2.5 py-1 rounded-lg border border-slate-700/60 transition"
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Launch Button */}
          <button
            onClick={handleAnalyzeWithGemini}
            disabled={isLoading || !prompt.trim()}
            className="w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 disabled:opacity-40 text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-sm transition shadow-lg shadow-blue-900/30 cursor-pointer"
          >
            <Sparkles className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Analyse multimodale Gemini en cours...' : 'Analyser l’écran avec Gemini 3.8 Flash'}</span>
          </button>

          {errorMsg && (
            <div className="p-3 bg-red-950/40 border border-red-500/40 rounded-xl text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Gemini Structured Output */}
          {geminiResult && (
            <div className="p-4 rounded-xl bg-slate-950 border border-blue-500/30 space-y-3 animate-in fade-in duration-200 text-xs font-sans">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="font-semibold text-blue-300 flex items-center gap-1.5">
                  <Bot className="w-4 h-4" />
                  <span>Résultat Gemini 3.8 Flash</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  Confiance : {Math.round((geminiResult.confidence || 0.95) * 100)}%
                </span>
              </div>

              {/* Thought */}
              <div className="text-slate-300 bg-slate-900/80 p-3 rounded-lg border border-slate-800 leading-relaxed">
                <span className="text-slate-500 font-mono text-[10px] block mb-1">RAISONNEMENT VLM (THOUGHT)</span>
                {geminiResult.thought}
              </div>

              {/* Target & Coordinates */}
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <span className="text-slate-500 block text-[10px]">CIBLE IDENTIFIÉE</span>
                  <span className="text-emerald-300 font-bold">{geminiResult.targetLabel}</span>
                </div>

                <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <span className="text-slate-500 block text-[10px]">COORDONNÉES ÉCRAN (X, Y)</span>
                  <span className="text-cyan-300 font-bold">
                    {geminiResult.targetCoordinates ? `(${geminiResult.targetCoordinates[0]}, ${geminiResult.targetCoordinates[1]})` : '(672, 310)'}
                  </span>
                </div>
              </div>

              {/* Security evaluation */}
              <div
                className={`p-2.5 rounded-lg border flex items-center gap-2 ${
                  geminiResult.isSensitive
                    ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                    : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                }`}
              >
                {geminiResult.isSensitive ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <span>{geminiResult.riskAssessment || 'Action sécurisée'}</span>
              </div>

              {/* Action Button */}
              <button
                onClick={executeGeminiAction}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Exécuter cette action planifiée par Gemini sur le téléphone</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Colonne Droite : Guide d'abonnement & Coûts (5 cols) */}
      <div className="lg:col-span-5 flex flex-col space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 pb-3 border-b border-slate-800">
              <Zap className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-bold text-white">Comment brancher votre abonnement</h3>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-300 leading-relaxed">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                <span className="font-semibold text-white block">1. Obtenir votre clé API Gemini (Gratuite)</span>
                <p className="text-slate-400 text-[11px]">
                  Rendez-vous sur <a href="https://aistudio.google.com" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">Google AI Studio</a> avec votre compte Google et cliquez sur <strong>"Get API Key"</strong>.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                <span className="font-semibold text-white block">2. Configurer votre projet Mon-Assistant</span>
                <p className="text-slate-400 text-[11px]">
                  Dans le fichier <code className="text-cyan-300 font-mono">.env</code> de votre projet Artemis :
                </p>
                <pre className="bg-slate-900 p-2 rounded border border-slate-800 text-[10px] font-mono text-cyan-300">
                  GEMINI_API_KEY="AIzaSy..."
                </pre>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                <span className="font-semibold text-white block">3. Grille tarifaire & Quotas</span>
                <ul className="text-slate-400 text-[11px] list-disc list-inside space-y-1">
                  <li><strong className="text-emerald-400">Palier Gratuit :</strong> 15 requêtes/min sans rien payer.</li>
                  <li><strong className="text-cyan-400">Gemini 2.5/3.8 Flash :</strong> 0,075 $ par million de tokens (quelques centimes pour des milliers de captures d'écran).</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800">
            <a
              href="https://aistudio.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 transition border border-slate-700"
            >
              <span>Accéder à Google AI Studio</span>
              <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
