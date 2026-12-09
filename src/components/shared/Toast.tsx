import { useEffect } from 'react';
import { CheckIcon, InfoIcon, ShieldLockIcon, XIcon } from './Icons.tsx';

export type ToastVariant = 'emerald' | 'crimson' | 'slate';

export interface ToastMessage {
  id: number;
  text: string;
  variant: ToastVariant;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  emerald: 'border-emerald-200/90 bg-emerald-50/95 text-emerald-950',
  crimson: 'border-red-200/90 bg-red-50/95 text-red-950',
  slate: 'border-slate-200/90 bg-white/95 text-slate-900',
};

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(onDismiss, 3600);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-fade-in fixed bottom-5 right-5 z-50 max-w-sm"
    >
      <div
        className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-md ${VARIANT_CLASSES[toast.variant]}`}
      >
        <span className="mt-0.5 shrink-0">
          {toast.variant === 'emerald' ? (
            <CheckIcon className="h-4 w-4 text-emerald-600" />
          ) : toast.variant === 'crimson' ? (
            <ShieldLockIcon className="h-4 w-4 text-red-600" />
          ) : (
            <InfoIcon className="h-4 w-4 text-slate-600" />
          )}
        </span>
        <p className="text-xs font-medium leading-relaxed">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi"
          className="ml-1 shrink-0 rounded-md p-0.5 opacity-60 transition-opacity hover:opacity-100"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
