import { useEffect, useState } from 'react';
import {
  CheckIcon,
  ShieldLockIcon,
  TrashWipeIcon,
  WifiIcon,
  WifiOffIcon,
  XIcon,
} from '../shared/Icons.tsx';

interface TrustHeaderProps {
  onPanicWipe: () => void;
  isOfflineReady?: boolean;
}

export function TrustHeader({ onPanicWipe, isOfflineReady = false }: TrustHeaderProps) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'Backspace') {
        event.preventDefault();
        onPanicWipe();
      } else if (event.key === 'Escape' && isVerifyModalOpen) {
        setIsVerifyModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onPanicWipe, isVerifyModalOpen]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-sm ring-1 ring-slate-900/10">
              <ShieldLockIcon className="h-5 w-5" />
              <span
                className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[15px] font-bold tracking-tight text-slate-900 sm:text-base">
                  Privacy Airlock
                </h1>
                <span className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-slate-600 sm:inline-block">
                  ZERO-UPLOAD
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Karantina Lokal Sebelum Data Dikirim ke Internet
              </p>
            </div>
          </div>

          {/* Trust Indicators & Panic Wipe */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsVerifyModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs transition-all hover:border-emerald-300 hover:bg-emerald-100/80"
              title="Klik untuk panduan verifikasi Zero-Upload di DevTools"
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span>Local Only • 0 Bytes Uploaded</span>
            </button>

            <span
              title={
                !isOnline
                  ? 'Koneksi internet terputus — seluruh fitur tetap berjalan lokal di browser'
                  : isOfflineReady
                    ? 'Seluruh aset ter-cache oleh Service Worker — siap berjalan tanpa internet'
                    : 'Memproses 100% lokal di browser'
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                !isOnline || isOfflineReady
                  ? 'border-emerald-200/90 bg-emerald-50/70 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {!isOnline ? (
                <>
                  <WifiOffIcon className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Offline Mode Active — Tetap Berfungsi Penuh</span>
                </>
              ) : isOfflineReady ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Offline Ready</span>
                </>
              ) : (
                <>
                  <WifiIcon className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Online • Proses Lokal</span>
                  <span className="sm:hidden">Lokal</span>
                </>
              )}
            </span>

            <button
              type="button"
              onClick={onPanicWipe}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-700/20 bg-gradient-to-b from-red-600 to-red-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:from-red-700 hover:to-red-800 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              title="Hapus seluruh data sesi dari RAM (Ctrl/Cmd + Shift + Backspace)"
            >
              <TrashWipeIcon className="h-3.5 w-3.5" />
              <span>Panic Wipe</span>
              <kbd className="hidden rounded-md bg-red-900/40 px-1.5 py-0.5 font-mono text-[10px] font-normal text-red-50 md:inline">
                Ctrl+Shift+⌫
              </kbd>
            </button>
          </div>
        </div>
      </header>

      {/* Zero-Upload Verification Modal */}
      {isVerifyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="zero-upload-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setIsVerifyModalOpen(false)}
        >
          <div
            className="animate-fade-in w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                  <ShieldLockIcon className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="zero-upload-modal-title" className="text-sm font-bold text-slate-900">
                    Cara Memverifikasi Zero-Upload (0 Bytes Sent)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Arsitektur 100% Client-Side &amp; RAM-Only
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsVerifyModalOpen(false)}
                aria-label="Tutup modal verifikasi"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <ol className="mt-5 space-y-2.5 text-xs leading-relaxed text-slate-700">
              <li className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] font-bold text-white">
                  1
                </span>
                <span>
                  Buka <strong>DevTools</strong> browser (
                  <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[11px]">
                    F12
                  </kbd>{' '}
                  atau{' '}
                  <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[11px]">
                    Ctrl+Shift+I
                  </kbd>
                  ) lalu pilih tab <strong>Network</strong>.
                </span>
              </li>
              <li className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] font-bold text-white">
                  2
                </span>
                <span>
                  Bersihkan log jaringan, lalu tempel API key/NIK/foto/PDF atau klik{' '}
                  <strong>Try Demo</strong>.
                </span>
              </li>
              <li className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] font-bold text-white">
                  3
                </span>
                <span>
                  Pastikan daftar request tetap kosong (<strong>0 requests / 0 bytes sent</strong>).
                  Anda juga bisa mematikan Wi-Fi dan seluruh fitur tetap berjalan penuh.
                </span>
              </li>
              <li className="flex gap-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <CheckIcon className="h-3 w-3" />
                </span>
                <span>
                  Tab <strong>Application → Local Storage / Session Storage / IndexedDB</strong>{' '}
                  selalu kosong karena state hanya hidup di RAM dan langsung musnah saat{' '}
                  <strong>Panic Wipe</strong> ditekan.
                </span>
              </li>
            </ol>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setIsVerifyModalOpen(false)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
