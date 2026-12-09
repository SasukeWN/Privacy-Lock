/// <reference types="vite-plugin-pwa/client" />
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { FirewallModule } from './components/firewall/FirewallModule.tsx';
import { ModuleTabs, type ActiveModuleTab } from './components/layout/ModuleTabs.tsx';
import { TrustHeader } from './components/layout/TrustHeader.tsx';
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx';
import { Toast, type ToastMessage, type ToastVariant } from './components/shared/Toast.tsx';
import { useFirewallStore } from './stores/useFirewallStore.ts';
import { useImageStore } from './stores/useImageStore.ts';
import { usePdfStore } from './stores/usePdfStore.ts';

const WatermarkStudio = lazy(() => import('./components/watermark/WatermarkStudio.tsx'));
const PdfStudio = lazy(() => import('./components/pdf/PdfStudio.tsx'));

function ModuleLoadingFallback({ label }: { label: string }) {
  return (
    <div className="airlock-card rounded-2xl p-12 text-center">
      <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-slate-900" />
      <p className="mt-3 text-xs font-semibold text-slate-700">{label}</p>
      <p className="mt-1 text-[11px] text-slate-400">Dimuat langsung dari aset lokal browser</p>
    </div>
  );
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveModuleTab>('firewall');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isOfflineReady, setIsOfflineReady] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? Boolean(navigator.serviceWorker.controller)
      : false,
  );

  const showToast = useCallback((text: string, variant: ToastVariant = 'slate') => {
    setToast({ id: Date.now(), text, variant });
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let cancelled = false;

    registerSW({
      immediate: true,
      onOfflineReady() {
        if (!cancelled) {
          setIsOfflineReady(true);
          showToast(
            'Offline Ready — seluruh aset aplikasi tersimpan di cache untuk pemakaian tanpa internet.',
            'emerald',
          );
        }
      },
      onRegisteredSW(_swUrl, registration) {
        if (!cancelled && registration?.active) {
          setIsOfflineReady(true);
        }
      },
    });

    void navigator.serviceWorker.ready
      .then(() => {
        if (!cancelled) {
          setIsOfflineReady(true);
        }
      })
      .catch(() => {
        // Ignore if service worker registration is blocked in private mode
      });

    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const handlePanicWipe = useCallback(() => {
    useFirewallStore.getState().wipeSession();
    useImageStore.getState().wipeSession();
    usePdfStore.getState().wipeSession();
    showToast(
      'Sesi dibersihkan — seluruh teks, TokenVault, gambar, kanvas, dan PDF telah dihapus dari RAM.',
      'crimson',
    );
  }, [showToast]);

  return (
    <div className="airlock-bg flex min-h-screen flex-col text-slate-900">
      <TrustHeader onPanicWipe={handlePanicWipe} isOfflineReady={isOfflineReady} />
      <ModuleTabs activeTab={activeTab} onChange={setActiveTab} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        <div key={activeTab} className="animate-fade-in">
          {activeTab === 'firewall' && (
            <ErrorBoundary fallbackTitle="AI Prompt Firewall mengalami gangguan">
              <FirewallModule onToast={showToast} />
            </ErrorBoundary>
          )}

          {activeTab === 'watermark' && (
            <ErrorBoundary fallbackTitle="KTP & Image Watermark Studio mengalami gangguan">
              <Suspense
                fallback={<ModuleLoadingFallback label="Memuat KTP & Image Watermark Studio…" />}
              >
                <WatermarkStudio onToast={showToast} />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTab === 'pdf' && (
            <ErrorBoundary fallbackTitle="Permanent PDF Redaction mengalami gangguan">
              <Suspense
                fallback={<ModuleLoadingFallback label="Memuat PDF Safe Redaction Engine…" />}
              >
                <PdfStudio onToast={showToast} />
              </Suspense>
            </ErrorBoundary>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200/70 bg-white/60 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-[11px] text-slate-500 sm:px-6">
          <span className="font-medium">
            Privacy Airlock • 100% Client-Side Processing • Zero Network Upload
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            RAM-Only Session • Shortcut Panic Wipe: Ctrl+Shift+⌫
          </span>
        </div>
      </footer>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
