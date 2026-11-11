import React, { useState } from 'react';
import { ShieldAlert, Delete, X, AlertTriangle, Loader2 } from 'lucide-react';

interface PinModalProps {
  isOpen: boolean;
  commandText: string;
  confirmToken?: string;
  onSubmitPin: (pin: string) => Promise<{ success: boolean; error?: string }>;
  onSuccess: () => void;
  onCancel: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({
  isOpen,
  commandText,
  confirmToken,
  onSubmitPin,
  onSuccess,
  onCancel
}) => {
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  if (!isOpen) return null;

  const handleNumClick = (num: string) => {
    if (pin.length < 6 && !isValidating) {
      setPin(pin + num);
      setErrorMsg(null);
    }
  };

  const handleClear = () => {
    if (!isValidating) {
      setPin('');
      setErrorMsg(null);
    }
  };

  const handleBackspace = () => {
    if (!isValidating) {
      setPin(pin.slice(0, -1));
      setErrorMsg(null);
    }
  };

  const handleSubmit = async () => {
    if (pin.length < 4 || isValidating) return;
    setIsValidating(true);
    setErrorMsg(null);

    try {
      const result = await onSubmitPin(pin);
      if (result.success) {
        setPin('');
        setErrorMsg(null);
        onSuccess();
      } else {
        setPin('');
        setErrorMsg(result.error || 'Code PIN rejeté par le serveur Artemis.');
      }
    } catch (err: any) {
      setPin('');
      setErrorMsg(err.message || 'Erreur lors de la validation du code PIN.');
    } finally {
      setIsValidating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-sm bg-slate-900 border border-amber-500/40 rounded-3xl p-6 shadow-2xl relative text-center">
        {/* Close Button */}
        <button
          onClick={onCancel}
          disabled={isValidating}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-full hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-3 text-amber-400">
          <ShieldAlert className="w-6 h-6" />
        </div>

        <h3 className="text-base font-bold text-white">Confirmation d'Action Sensible</h3>
        <p className="text-xs text-slate-400 mt-1">
          Cette action requiert l'approbation humaine avec code PIN vérifié côté serveur :
        </p>

        {/* Command Box */}
        <div className="my-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs font-medium text-amber-300">
          "{commandText}"
        </div>

        {confirmToken && (
          <div className="mb-2 text-[10px] text-slate-500 font-mono truncate">
            Jeton HMAC : {confirmToken.slice(0, 16)}...
          </div>
        )}

        {/* PIN Display */}
        <div className="flex justify-center items-center gap-3 my-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-10 h-12 rounded-xl border flex items-center justify-center text-lg font-bold font-mono transition-all ${
                pin.length > idx
                  ? 'border-blue-500 bg-blue-950/40 text-blue-300'
                  : 'border-slate-800 bg-slate-950 text-slate-600'
              }`}
            >
              {pin.length > idx ? '●' : '—'}
            </div>
          ))}
        </div>

        {errorMsg && (
          <div className="mb-3 text-xs text-red-400 flex items-center justify-center gap-1.5 font-medium bg-red-950/30 p-2 rounded-lg border border-red-800/40">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Keypad Grid */}
        <div className="grid grid-cols-3 gap-2 my-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              disabled={isValidating}
              onClick={() => handleNumClick(digit)}
              className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 disabled:opacity-50 text-white font-bold text-lg transition select-none cursor-pointer"
            >
              {digit}
            </button>
          ))}
          <button
            onClick={handleClear}
            disabled={isValidating}
            className="py-3 rounded-xl bg-slate-800/60 hover:bg-slate-700 disabled:opacity-50 text-slate-400 text-xs font-semibold uppercase"
          >
            Clear
          </button>
          <button
            onClick={() => handleNumClick('0')}
            disabled={isValidating}
            className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-bold text-lg select-none cursor-pointer"
          >
            0
          </button>
          <button
            onClick={handleBackspace}
            disabled={isValidating}
            className="py-3 rounded-xl bg-slate-800/60 hover:bg-slate-700 disabled:opacity-50 text-slate-300 flex items-center justify-center"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex gap-2">
          <button
            onClick={handleSubmit}
            disabled={pin.length < 4 || isValidating}
            className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold py-2.5 rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            {isValidating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isValidating ? 'Vérification serveur...' : 'Valider le Code PIN'}</span>
          </button>
          <button
            onClick={onCancel}
            disabled={isValidating}
            className="bg-slate-800 hover:bg-slate-700 text-slate-300 py-2.5 px-4 rounded-xl text-xs transition"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
};
