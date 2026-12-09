import type { ReactNode } from 'react';
import { ShieldLockIcon } from '../shared/Icons.tsx';

export type ActiveModuleTab = 'firewall' | 'watermark' | 'pdf';

interface ModuleTabsProps {
  activeTab: ActiveModuleTab;
  onChange: (tab: ActiveModuleTab) => void;
}

const TABS: readonly {
  id: ActiveModuleTab;
  step: string;
  label: string;
  subtitle: string;
  icon: (active: boolean) => ReactNode;
}[] = [
  {
    id: 'firewall',
    step: '01',
    label: 'AI Prompt Firewall',
    subtitle: 'Samarkan secret, key & PII sebelum ke LLM',
    icon: () => <ShieldLockIcon className="h-4 w-4" />,
  },
  {
    id: 'watermark',
    step: '02',
    label: 'KTP & Image Watermark',
    subtitle: 'Watermark anti-crop, blur & hapus EXIF/GPS',
    icon: () => (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <rect x="3" y="3" width="18" height="18" rx="2.5" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="m21 15-4.5-4.5L7 20" />
      </svg>
    ),
  },
  {
    id: 'pdf',
    step: '03',
    label: 'PDF Safe Redactor',
    subtitle: 'Flatten permanen 200 DPI & strip metadata XMP',
    icon: () => (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6" />
        <path d="M8 15h8M8 12h4" />
      </svg>
    ),
  },
];

export function ModuleTabs({ activeTab, onChange }: ModuleTabsProps) {
  return (
    <nav aria-label="Modul Privacy Airlock" className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
      <div
        role="tablist"
        className="grid grid-cols-1 gap-1.5 rounded-2xl border border-slate-200/90 bg-slate-100/80 p-1.5 sm:grid-cols-3"
      >
        {TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onChange(tab.id)}
              className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all ${
                isSelected
                  ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-900/5'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'border border-slate-200 bg-white text-slate-500 group-hover:text-slate-800'
                }`}
              >
                {tab.icon(isSelected)}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      isSelected ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {tab.step}
                  </span>
                  <span className="truncate text-xs font-bold sm:text-[13px]">
                    {tab.label}
                  </span>
                </div>
                <p className="truncate text-[11px] text-slate-500">{tab.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
