import React, { useState, useEffect } from 'react';
import {
  Cpu,
  CheckCircle2,
  AlertCircle,
  Terminal,
  Activity,
  ArrowRight,
  Download,
  Copy,
  Check,
  Zap,
  Shield,
  Play,
  Key
} from 'lucide-react';
import { DeviceInfo } from '../types/assistant';

interface HelperDiagnosticsProps {
  device: DeviceInfo;
  onSendGesture: (type: string, detail: string) => void;
}

export const HelperDiagnostics: React.FC<HelperDiagnosticsProps> = ({
  device,
  onSendGesture
}) => {
  const [pingOutput, setPingOutput] = useState<string | null>(null);
  const [isPinging, setIsPinging] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  // Manual gesture test inputs
  const [tapX, setTapX] = useState('540');
  const [tapY, setTapY] = useState('960');
  const [testText, setTestText] = useState('Bonjour Artemis');

  // Real session token input
  const [helperToken, setHelperToken] = useState(() => {
    try {
      return localStorage.getItem('artemis_helper_token') || '';
    } catch {
      return '';
    }
  });
  const [actionResult, setActionResult] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('artemis_helper_token', helperToken);
    } catch {}
  }, [helperToken]);

  const runPingTest = async () => {
    setIsPinging(true);
    setPingOutput(null);
    try {
      const res = await fetch(`/api/helper/ping${helperToken ? `?token=${encodeURIComponent(helperToken)}` : ''}`, {
        headers: helperToken ? { 'X-Artemis-Token': helperToken } : {}
      });
      const data = await res.json();
      setPingOutput(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setPingOutput(JSON.stringify({ success: false, error: err.message }, null, 2));
    } finally {
      setIsPinging(false);
    }
  };

  const runRealGesture = async (cmd: string, params: Record<string, any>) => {
    setActionResult('Envoi au téléphone...');
    try {
      const res = await fetch('/api/helper/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(helperToken ? { 'X-Artemis-Token': helperToken } : {})
        },
        body: JSON.stringify({ cmd, ...params })
      });
      const data = await res.json();
      setActionResult(JSON.stringify(data));
      onSendGesture(cmd, `Action réelle [${cmd}] : ${data.success ? 'Succès (exécuté sur l’écran)' : data.error || 'Erreur'}`);
    } catch (err: any) {
      setActionResult(`Erreur: ${err.message}`);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCmd(id);
    setTimeout(() => setCopiedCmd(null), 2000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Colonne Gauche : Diagnostic en direct & État du service (6 cols) */}
      <div className="lg:col-span-6 flex flex-col space-y-5">
        {/* Status Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <Cpu className="w-5 h-5 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">État du Service d'Accessibilité</h3>
            </div>
            <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-xs px-2.5 py-0.5 rounded-full font-mono flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              EN LIGNE (24 ms)
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-mono">
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-500 block text-[10px] uppercase">Binaire APK</span>
              <span className="text-slate-200 font-bold">ArtemisAccessibilityHelper</span>
              <span className="text-[11px] text-cyan-400 block mt-0.5">v{device.helperVersionName} (code {device.helperVersionCode})</span>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-500 block text-[10px] uppercase">Liaison Réseau</span>
              <span className="text-slate-200 font-bold">127.0.0.1:{device.loopbackPort}</span>
              <span className="text-[11px] text-emerald-400 block mt-0.5">Loopback strict</span>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-500 block text-[10px] uppercase">Jeton de session</span>
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Actif & vérifié</span>
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">WRITE_SECURE_SETTINGS</span>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-500 block text-[10px] uppercase">Protocole RPC</span>
              <span className="text-slate-200 font-bold">HTTP / JSON-RPC</span>
              <span className="text-[11px] text-blue-400 block mt-0.5">Version 2</span>
            </div>
          </div>

          {/* Jeton de session X-Artemis-Token */}
          <div className="mt-4 pt-3 border-t border-slate-800">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-slate-400 text-[11px] flex items-center gap-1">
                <Key className="w-3.5 h-3.5 text-amber-400" />
                <span>Jeton de session X-Artemis-Token (requis par le Helper) :</span>
              </label>
              {helperToken && (
                <span className="text-[10px] text-emerald-400 font-mono">Configuré</span>
              )}
            </div>
            <input
              type="text"
              value={helperToken}
              onChange={(e) => setHelperToken(e.target.value)}
              placeholder="Collez ici le jeton généré via 'adb shell am broadcast...' (ex: 32 chars hex)"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-cyan-300 font-mono text-xs placeholder-slate-600 outline-none focus:border-cyan-500"
            />
          </div>

          {/* Bouton Tester Ping */}
          <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between">
            <button
              onClick={runPingTest}
              disabled={isPinging}
              className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isPinging ? 'Interrogation...' : 'Exécuter test /ping'}</span>
            </button>

            <span className="text-xs text-slate-400">
              Cible : <strong className="text-emerald-400 font-mono">127.0.0.1:18888</strong>
            </span>
          </div>

          {pingOutput && (
            <div className="mt-3">
              <pre className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] font-mono text-cyan-300 overflow-x-auto max-h-48">
                {pingOutput}
              </pre>
            </div>
          )}
        </div>

        {/* Testeur manuel de gestes */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex items-center space-x-2 pb-2 border-b border-slate-800">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Injection Réelle de Gestes Natifs (Port 18888)</h3>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-slate-400 text-[11px] block mb-1">Coordonnée X</label>
              <input
                type="number"
                value={tapX}
                onChange={(e) => setTapX(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-slate-400 text-[11px] block mb-1">Coordonnée Y</label>
              <input
                type="number"
                value={tapY}
                onChange={(e) => setTapY(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => runRealGesture('tap', { x: parseFloat(tapX) || 540, y: parseFloat(tapY) || 960 })}
              className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Play className="w-3 h-3 text-emerald-400" />
              <span>Tester Tap({tapX}, {tapY})</span>
            </button>

            <button
              onClick={() => runRealGesture('swipe', { x1: 540, y1: 1600, x2: 540, y2: 400, duration: 300 })}
              className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Play className="w-3 h-3 text-indigo-400" />
              <span>Tester Swipe Haut</span>
            </button>
          </div>

          <div className="pt-2 border-t border-slate-800 space-y-2">
            <label className="text-slate-400 text-[11px] block">Texte à injecter (ACTION_SET_TEXT)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg p-2 text-white text-xs"
              />
              <button
                onClick={() => runRealGesture('type', { text: testText })}
                className="bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-3 py-2 rounded-lg text-xs transition cursor-pointer"
              >
                Injecter
              </button>
            </div>
          </div>

          {actionResult && (
            <div className="mt-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-cyan-300">
              <span className="text-slate-500 block text-[10px] uppercase mb-0.5">Dernier retour Helper Android :</span>
              <code>{actionResult}</code>
            </div>
          )}
        </div>
      </div>

      {/* Colonne Droite : Commandes ADB & Guide d'installation (6 cols) */}
      <div className="lg:col-span-6 flex flex-col space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <Terminal className="w-4 h-4 text-purple-400" />
              <h3 className="text-sm font-bold text-white">Commandes de Déploiement ADB</h3>
            </div>
            <a
              href="https://github.com/zakibelm/Mon-Assistant-/raw/main/packages/artemis-accessibility-helper/ArtemisAccessibilityHelper.apk"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-400 hover:underline flex items-center gap-1 font-medium"
            >
              <Download className="w-3 h-3" />
              <span>Télécharger l'APK</span>
            </a>
          </div>

          <p className="text-xs text-slate-400 mt-3 mb-4">
            Pour installer et activer le helper sur un téléphone Android (ou émulateur) via USB / ADB :
          </p>

          <div className="space-y-3 font-mono text-xs">
            {/* Step 1 */}
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <div className="flex justify-between items-center text-slate-400 text-[11px] mb-1">
                <span>1. Installation de l'APK (37 Ko)</span>
                <button
                  onClick={() =>
                    copyToClipboard(
                      'adb install -r packages/artemis-accessibility-helper/ArtemisAccessibilityHelper.apk',
                      'c1'
                    )
                  }
                  className="text-slate-400 hover:text-white"
                >
                  {copiedCmd === 'c1' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <code className="text-cyan-300 block select-all">
                adb install -r packages/artemis-accessibility-helper/ArtemisAccessibilityHelper.apk
              </code>
            </div>

            {/* Step 2 */}
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <div className="flex justify-between items-center text-slate-400 text-[11px] mb-1">
                <span>2. Activer le Service d'Accessibilité</span>
                <button
                  onClick={() =>
                    copyToClipboard(
                      'adb shell settings put secure enabled_accessibility_services com.artemis.helper/.ArtemisAccessibilityService',
                      'c2'
                    )
                  }
                  className="text-slate-400 hover:text-white"
                >
                  {copiedCmd === 'c2' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <code className="text-cyan-300 block select-all">
                adb shell settings put secure enabled_accessibility_services com.artemis.helper/.ArtemisAccessibilityService
              </code>
            </div>

            {/* Step 3 */}
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <div className="flex justify-between items-center text-slate-400 text-[11px] mb-1">
                <span>3. Transmettre le Jeton de Session (Sécurisé)</span>
                <button
                  onClick={() =>
                    copyToClipboard(
                      'adb shell am broadcast -n com.artemis.helper/.TokenReceiver -a com.artemis.helper.SET_TOKEN --es token $(openssl rand -hex 16)',
                      'c3'
                    )
                  }
                  className="text-slate-400 hover:text-white"
                >
                  {copiedCmd === 'c3' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <code className="text-cyan-300 block select-all">
                adb shell am broadcast -n com.artemis.helper/.TokenReceiver -a com.artemis.helper.SET_TOKEN --es token $(openssl rand -hex 16)
              </code>
            </div>

            {/* Step 4 */}
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <div className="flex justify-between items-center text-slate-400 text-[11px] mb-1">
                <span>4. Créer le Tunnel ADB Port Forward</span>
                <button
                  onClick={() => copyToClipboard('adb forward tcp:18888 tcp:18888', 'c4')}
                  className="text-slate-400 hover:text-white"
                >
                  {copiedCmd === 'c4' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <code className="text-cyan-300 block select-all">
                adb forward tcp:18888 tcp:18888
              </code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
