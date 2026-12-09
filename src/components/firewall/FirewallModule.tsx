import { InfoIcon } from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';
import { RehydratePanel } from './RehydratePanel.tsx';
import { SplitEditor } from './SplitEditor.tsx';
import { VaultRulesBar } from './VaultRulesBar.tsx';

interface FirewallModuleProps {
  onToast: (text: string, variant?: ToastVariant) => void;
}

export function FirewallModule({ onToast }: FirewallModuleProps) {
  return (
    <div className="space-y-4">
      <div className="airlock-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2.5 text-slate-700">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 ring-1 ring-amber-200/80">
            <InfoIcon className="h-3.5 w-3.5" />
          </span>
          <span>
            <strong className="font-semibold text-slate-900">Tinjau sebelum menyalin:</strong>{' '}
            blokir teks lalu tekan{' '}
            <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-800">
              Ctrl+Shift+M
            </kbd>{' '}
            atau gunakan <strong>Kata Kustom</strong> untuk menyamarkan nama proyek/klien.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            Secret/Key
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Identitas/Bank
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            Kontak/IP
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-purple-500" />
            Manual
          </span>
        </div>
      </div>

      <SplitEditor onToast={onToast} />
      <VaultRulesBar onToast={onToast} />
      <RehydratePanel onToast={onToast} />
    </div>
  );
}
