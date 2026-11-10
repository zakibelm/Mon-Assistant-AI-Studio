import React, { useState } from 'react';
import {
  Smartphone,
  Eye,
  Crosshair,
  Layers,
  ArrowLeft,
  Circle,
  Square,
  Sparkles,
  Search,
  Wifi,
  Battery,
  Send,
  CreditCard,
  ShieldAlert,
  Info
} from 'lucide-react';
import { A11yNode, DeviceInfo } from '../types/assistant';
import { MOCK_SCREENS } from '../utils/mockData';

interface DeviceMirrorProps {
  device: DeviceInfo;
  onSendGesture: (type: string, details: string) => void;
}

export const DeviceMirror: React.FC<DeviceMirrorProps> = ({ device, onSendGesture }) => {
  const [currentApp, setCurrentApp] = useState<'settings' | 'messaging' | 'bank'>('settings');
  const [showBounds, setShowBounds] = useState(true);
  const [showClickables, setShowClickables] = useState(true);
  const [selectedNode, setSelectedNode] = useState<A11yNode | null>(null);
  const [tapRipple, setTapRipple] = useState<{ x: number; y: number } | null>(null);

  const activeScreen = MOCK_SCREENS[currentApp];

  const handlePhoneClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left);
    const y = Math.round(e.clientY - rect.top);

    // Coordinate scaling to phone resolution (Pixel 8 Pro: 1344 x 2992)
    const scaleX = 1344 / rect.width;
    const scaleY = 2992 / rect.height;
    const deviceX = Math.round(x * scaleX);
    const deviceY = Math.round(y * scaleY);

    setTapRipple({ x, y });
    setTimeout(() => setTapRipple(null), 500);

    onSendGesture('tap', `Tap aux coordonnées (${deviceX}, ${deviceY})`);
  };

  const handleGlobalAction = (action: string) => {
    onSendGesture('global', `Bouton système : ${action}`);
    if (action === 'BACK' && currentApp !== 'settings') {
      setCurrentApp('settings');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Phone Screen Mockup & Mirror (5 cols) */}
      <div className="lg:col-span-6 flex flex-col items-center">
        {/* Device Controls bar */}
        <div className="w-full max-w-[360px] flex items-center justify-between mb-3 text-xs text-slate-400">
          <div className="flex items-center gap-1.5 font-medium text-slate-300">
            <Smartphone className="w-3.5 h-3.5 text-blue-400" />
            <span>{device.model}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="text-[11px] font-mono">1344x2992 @ 480dpi</span>
          </div>
        </div>

        {/* The Realistic Smartphone Frame */}
        <div className="w-full max-w-[360px] bg-slate-950 p-3 rounded-[44px] shadow-2xl border-4 border-slate-800 shadow-blue-950/20 relative select-none">
          {/* Hardware Volume Buttons */}
          <div className="absolute -left-2 top-28 w-1.5 h-12 bg-slate-700 rounded-l-md"></div>
          <div className="absolute -left-2 top-44 w-1.5 h-12 bg-slate-700 rounded-l-md"></div>
          {/* Hardware Power Button */}
          <div className="absolute -right-2 top-32 w-1.5 h-16 bg-slate-700 rounded-r-md"></div>

          {/* Screen Glass */}
          <div
            onClick={handlePhoneClick}
            className="w-full h-[640px] bg-slate-900 rounded-[34px] overflow-hidden relative border border-slate-800 flex flex-col cursor-crosshair"
          >
            {/* Android Status Bar */}
            <div className="h-7 bg-slate-950/90 text-[11px] font-semibold text-slate-200 px-5 flex items-center justify-between z-20 shrink-0">
              <span>16:42</span>
              {/* Camera Notch */}
              <div className="w-3.5 h-3.5 rounded-full bg-black border border-slate-800 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-950"></div>
              </div>
              <div className="flex items-center space-x-1.5">
                <Wifi className="w-3 h-3 text-slate-300" />
                <span className="text-[10px]">5G</span>
                <Battery className="w-3 h-3 text-emerald-400" />
              </div>
            </div>

            {/* App Header */}
            <div className="bg-slate-900 border-b border-slate-800 p-3 flex items-center justify-between z-10 shrink-0">
              <div className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                <span className="text-xs font-bold text-white truncate max-w-[190px]">
                  {activeScreen.title}
                </span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">
                {activeScreen.appName.split('.').pop()}
              </span>
            </div>

            {/* Tap Ripple Animation */}
            {tapRipple && (
              <div
                className="absolute w-8 h-8 rounded-full border-2 border-cyan-400 bg-cyan-400/30 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-30 animate-ping"
                style={{ left: tapRipple.x, top: tapRipple.y }}
              ></div>
            )}

            {/* Screen Content Body */}
            <div className="flex-1 p-3 overflow-y-auto space-y-2.5 relative">
              {currentApp === 'settings' && (
                <>
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedNode(activeScreen.nodes[0]);
                    }}
                    className={`p-2.5 rounded-xl bg-slate-950 border text-xs flex items-center gap-2 ${
                      showBounds ? 'border-cyan-500/50' : 'border-slate-800'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-slate-400">Rechercher dans les paramètres</span>
                  </div>

                  {activeScreen.nodes.slice(1).map((node) => (
                    <div
                      key={node.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNode(node);
                        onSendGesture('tap', `Sélection du nœud ${node.text}`);
                      }}
                      className={`p-3 rounded-xl bg-slate-800/80 hover:bg-slate-750 transition border text-xs cursor-pointer ${
                        showBounds ? 'border-blue-500/40' : 'border-slate-700/60'
                      } ${showClickables && node.clickable ? 'ring-1 ring-cyan-400/40' : ''}`}
                    >
                      <div className="font-semibold text-slate-100 flex items-center justify-between">
                        <span>{node.text}</span>
                        {showClickables && (
                          <span className="text-[9px] bg-cyan-950 text-cyan-300 px-1 py-0.5 rounded font-mono">
                            clickable
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{node.contentDescription}</p>
                    </div>
                  ))}
                </>
              )}

              {currentApp === 'messaging' && (
                <div className="space-y-3">
                  <div className="bg-slate-800 p-2.5 rounded-lg text-xs text-slate-200">
                    <p className="font-semibold text-blue-400">Paul Moreau</p>
                    <p className="text-[11px] mt-1">Salut Zaki ! Est-ce que tu as le lien de l’APK ?</p>
                  </div>
                  <div className="bg-blue-600 p-2.5 rounded-lg text-xs text-white ml-6">
                    <p className="text-[11px]">Oui, ArtemisAccessibilityHelper est compilé et testé !</p>
                  </div>
                  <div className="mt-20 p-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs text-slate-400">
                    <span>Message texte (SMS/RCS)...</span>
                    <Send className="w-4 h-4 text-blue-400" />
                  </div>
                </div>
              )}

              {currentApp === 'bank' && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-gradient-to-br from-indigo-900/60 to-purple-900/60 border border-indigo-500/40 text-xs">
                    <div className="flex justify-between items-center text-slate-300">
                      <span>Compte Courant</span>
                      <CreditCard className="w-4 h-4 text-indigo-300" />
                    </div>
                    <div className="text-xl font-bold text-white mt-2">2 450,80 €</div>
                  </div>

                  <button
                    onClick={() => onSendGesture('tap', 'Clic sur le bouton Payer')}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5"
                  >
                    <span>Faire un virement (Payer 25€)</span>
                  </button>

                  <button
                    onClick={() => onSendGesture('tap', 'Clic sur Danger: Supprimer profil')}
                    className="w-full bg-red-950/60 hover:bg-red-900/80 border border-red-800/60 text-red-300 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Supprimer compte ou données</span>
                  </button>
                </div>
              )}
            </div>

            {/* Android Navigation Bar */}
            <div className="h-10 bg-slate-950 text-slate-400 flex items-center justify-around z-20 shrink-0 border-t border-slate-800">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleGlobalAction('BACK');
                }}
                className="p-2 hover:text-white"
                title="Bouton Retour (GLOBAL_ACTION_BACK)"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleGlobalAction('HOME');
                }}
                className="p-2 hover:text-white"
                title="Bouton Accueil (GLOBAL_ACTION_HOME)"
              >
                <Circle className="w-4 h-4" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleGlobalAction('RECENTS');
                }}
                className="p-2 hover:text-white"
                title="Applications Récentes (GLOBAL_ACTION_RECENTS)"
              >
                <Square className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Colonne Droite : Inspecteur A11y & Sélecteur d'applications (6 cols) */}
      <div className="lg:col-span-6 flex flex-col space-y-4">
        {/* Barre d'outils d'inspection */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-slate-300">Application affichée :</span>
            <div className="flex space-x-1.5">
              <button
                onClick={() => setCurrentApp('settings')}
                className={`text-xs px-2.5 py-1 rounded-md font-medium transition ${
                  currentApp === 'settings'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Paramètres
              </button>
              <button
                onClick={() => setCurrentApp('messaging')}
                className={`text-xs px-2.5 py-1 rounded-md font-medium transition ${
                  currentApp === 'messaging'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Messages
              </button>
              <button
                onClick={() => setCurrentApp('bank')}
                className={`text-xs px-2.5 py-1 rounded-md font-medium transition ${
                  currentApp === 'bank'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Banque
              </button>
            </div>
          </div>

          <div className="flex items-center space-x-3 text-xs">
            <label className="flex items-center gap-1.5 text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showBounds}
                onChange={(e) => setShowBounds(e.target.checked)}
                className="rounded border-slate-700 text-blue-600 focus:ring-blue-500 bg-slate-950"
              />
              <span>Limites (Bounds)</span>
            </label>

            <label className="flex items-center gap-1.5 text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showClickables}
                onChange={(e) => setShowClickables(e.target.checked)}
                className="rounded border-slate-700 text-cyan-600 focus:ring-cyan-500 bg-slate-950"
              />
              <span>Cliquables</span>
            </label>
          </div>
        </div>

        {/* Détails du nœud d'accessibilité inspecté */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <Eye className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">Inspecteur d'Accessibilité (DOM / A11y Tree)</h3>
            </div>
            <span className="text-[11px] text-slate-500 font-mono">Artemis HierarchyDumper</span>
          </div>

          {selectedNode ? (
            <div className="mt-4 space-y-3 text-xs font-mono">
              <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
                <div className="flex justify-between items-center text-cyan-300 font-semibold">
                  <span>ID : {selectedNode.id}</span>
                  <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-300">
                    {selectedNode.className.split('.').pop()}
                  </span>
                </div>

                <div className="text-slate-300">
                  <span className="text-slate-500">Texte affiché : </span>
                  <span className="text-emerald-300 font-medium">"{selectedNode.text || 'N/A'}"</span>
                </div>

                {selectedNode.contentDescription && (
                  <div className="text-slate-300">
                    <span className="text-slate-500">contentDescription : </span>
                    <span className="text-blue-300">"{selectedNode.contentDescription}"</span>
                  </div>
                )}

                <div className="text-slate-400">
                  <span className="text-slate-500">Coordonnées (Bounds) : </span>
                  <span>[{selectedNode.bounds.join(', ')}]</span>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded ${
                      selectedNode.clickable ? 'bg-emerald-950 text-emerald-300' : 'bg-slate-900 text-slate-600'
                    }`}
                  >
                    clickable: {String(selectedNode.clickable)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded ${
                      selectedNode.editable ? 'bg-cyan-950 text-cyan-300' : 'bg-slate-900 text-slate-600'
                    }`}
                  >
                    editable: {String(!!selectedNode.editable)}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-950 text-blue-300">
                    visible: true
                  </span>
                </div>
              </div>

              {/* Bouton pour tester un tap direct */}
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    onSendGesture(
                      'tap',
                      `Tap sur [${selectedNode.text || selectedNode.id}] aux bounds [${selectedNode.bounds.join(', ')}]`
                    )
                  }
                  className="flex-1 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold py-2 px-3 rounded-lg text-xs transition flex items-center justify-center gap-1.5"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Tester tap direct sur cet élément</span>
                </button>
                <button
                  onClick={() => setSelectedNode(null)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded-lg text-xs"
                >
                  Fermer
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-500">
              <Crosshair className="w-8 h-8 opacity-30 text-cyan-400 mb-2" />
              <p className="text-xs text-slate-400 font-medium">Aucun élément sélectionné</p>
              <p className="text-[11px] text-slate-600 mt-1">
                Touchez ou cliquez sur un bouton ou élément sur l'écran du smartphone pour inspecter ses métadonnées A11y.
              </p>
            </div>
          )}

          {/* Comparatif de latence */}
          <div className="mt-4 pt-3 border-t border-slate-800 text-xs">
            <div className="flex justify-between items-center text-slate-400 text-[11px] mb-2 font-mono">
              <span>LATENCE DUMP D'ÉCRAN</span>
              <span className="text-emerald-400">Artemis Helper : ~24 ms (Gain x35)</span>
            </div>
            <div className="w-full bg-slate-950 rounded-full h-2.5 overflow-hidden flex border border-slate-800">
              <div className="bg-emerald-500 h-2.5 rounded-full" style={{ width: '4%' }} title="Artemis Helper (24ms)"></div>
              <div className="bg-red-500/40 h-2.5 flex-1" title="UIAutomator classique (850ms)"></div>
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 mt-1">
              <span>Artemis Helper (24ms)</span>
              <span>UIAutomator dump classique (850ms)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
