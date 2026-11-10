import React, { useState } from 'react';
import { Download, Smartphone, X, CheckCircle2, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  // If already installed in standalone mode
  if (isInstalled || justInstalled) {
    return (
      <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>PWA Installée</span>
      </span>
    );
  }

  const handleInstallClick = async () => {
    const success = await install();
    if (success) {
      setJustInstalled(true);
    }
  };

  return (
    <>
      {isInstallable && (
        <button
          onClick={handleInstallClick}
          className="flex items-center gap-1.5 text-xs text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 px-3 py-1.5 rounded-lg font-semibold shadow-md shadow-blue-500/20 transition cursor-pointer animate-pulse hover:animate-none"
          title="Installer Mon-Assistant comme application autonome sur votre écran d'accueil"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Installer l'App (PWA)</span>
        </button>
      )}

      {isIOS && !isInstallable && (
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg border border-slate-700 transition"
        >
          <Smartphone className="w-3.5 h-3.5 text-blue-400" />
          <span>Installer sur iOS</span>
        </button>
      )}

      {/* Fallback button if beforeinstallprompt has not fired yet (e.g. desktop preview) */}
      {!isInstallable && !isIOS && !isInstalled && (
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg border border-slate-700 transition cursor-pointer"
          title="Installer sur mobile ou tablette"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          <span>Installer (PWA)</span>
        </button>
      )}

      {/* Guided installation modal for iOS / manual browsers */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl relative text-left">
            <button
              onClick={() => setShowIOSGuide(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-full hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mb-3 text-blue-400">
              <Smartphone className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-white">Installer Mon-Assistant (PWA)</h3>
            <p className="text-xs text-slate-400 mt-1 mb-4 leading-relaxed">
              Pour profiter de la console vocale plein écran avec latence minimale sur votre smartphone ou tablette :
            </p>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 font-bold text-[10px]">
                  1
                </span>
                <span className="text-slate-300">
                  Sur <strong>Safari (iOS)</strong> ou <strong>Chrome (Android)</strong>, appuyez sur le bouton de <strong>Partage</strong> ou les <strong>3 petits points</strong> en haut à droite.
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 font-bold text-[10px]">
                  2
                </span>
                <span className="text-slate-300">
                  Sélectionnez <strong>« Sur l'écran d'accueil »</strong> ou <strong>« Installer l'application »</strong>.
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 font-bold text-[10px]">
                  3
                </span>
                <span className="text-slate-300">
                  L'icône Mon-Assistant s'ajoute à vos applications pour un lancement instantané sans barre d'adresse de navigateur.
                </span>
              </div>
            </div>

            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-2.5 rounded-xl text-xs transition"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
