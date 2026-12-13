import React, {useState} from 'react';
import {Download, PlusSquare, Share, Smartphone, WifiOff, X} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-400"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Instalar' : 'Instalar App'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl border border-slate-700/80 bg-[#131B2E] hover:bg-slate-800 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-400"
        title="Instalar en iPhone, iPad o Web"
      >
        <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>{compact ? 'iOS App' : isIOS ? 'Instalar en iOS' : 'App Móvil'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111827] border border-slate-800 p-6 pb-8 sm:pb-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white">Instalar El Profe Analytics</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Úsala en pantalla completa y sin conexión desde tu iPhone, iPad o navegador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Cerrar guía de instalación"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm text-slate-300">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#090D16] border border-slate-800">
                <span className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center font-mono text-xs font-bold shrink-0">
                  1
                </span>
                <div>
                  <p className="font-medium text-slate-100 flex items-center gap-1.5">
                    En Safari (iPhone / iPad), toca <Share className="w-4 h-4 text-indigo-400 inline" /> Compartir
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Ubicado en la barra inferior de Safari en iPhone o superior en iPad.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#090D16] border border-slate-800">
                <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center font-mono text-xs font-bold shrink-0">
                  2
                </span>
                <div>
                  <p className="font-medium text-slate-100 flex items-center gap-1.5">
                    Selecciona <PlusSquare className="w-4 h-4 text-emerald-400 inline" /> Añadir a pantalla de inicio
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Confirma con «Añadir». En Chrome o Edge escritorio también puedes instalar desde el menú del navegador.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2.5 rounded-xl bg-amber-600 px-3.5 py-2.5 text-xs font-medium text-white shadow-lg border border-amber-500">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Modo sin conexión — Datos locales guardados en el dispositivo.</span>
    </div>
  );
};
