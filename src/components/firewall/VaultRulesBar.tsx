import { useState, type FormEvent } from 'react';
import { useFirewallStore } from '../../stores/useFirewallStore.ts';
import type { DetectionMatch } from '../../types/airlock.ts';
import { EyeIcon, EyeOffIcon, PlusIcon, XIcon } from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';
import { getCategoryStyle } from './categoryStyles.ts';

interface VaultRulesBarProps {
  onToast: (text: string, variant?: ToastVariant) => void;
}

function maskPreview(value: string): string {
  if (value.length <= 6) {
    return '••••••';
  }
  return `${value.slice(0, 3)}••••${value.slice(-3)}`;
}

export function VaultRulesBar({ onToast }: VaultRulesBarProps) {
  const matches = useFirewallStore((s) => s.matches);
  const customWords = useFirewallStore((s) => s.customWords);
  const allowlist = useFirewallStore((s) => s.allowlist);

  const toggleMatchActive = useFirewallStore((s) => s.toggleMatchActive);
  const addCustomWord = useFirewallStore((s) => s.addCustomWord);
  const removeCustomWord = useFirewallStore((s) => s.removeCustomWord);
  const addAllowlist = useFirewallStore((s) => s.addAllowlist);
  const removeAllowlist = useFirewallStore((s) => s.removeAllowlist);

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [revealedValue, setRevealedValue] = useState(false);
  const [customWordInput, setCustomWordInput] = useState('');
  const [allowlistInput, setAllowlistInput] = useState('');

  const selectedMatch: DetectionMatch | undefined = matches.find((m) => m.id === selectedMatchId);

  const handleAddCustomWord = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = customWordInput.trim();
    if (!trimmed) {
      return;
    }
    addCustomWord(trimmed);
    setCustomWordInput('');
    onToast(`Kata kustom "${trimmed}" ditambahkan ke daftar sensor.`, 'emerald');
  };

  const handleAddAllowlist = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = allowlistInput.trim();
    if (!trimmed) {
      return;
    }
    addAllowlist(trimmed);
    setAllowlistInput('');
    onToast(`"${trimmed}" ditambahkan ke Allowlist.`, 'slate');
  };

  return (
    <section
      aria-label="Vault Kamus Sesi dan Aturan Kustom"
      className="airlock-card rounded-2xl p-4"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        {/* Session Vault Tokens */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
              Vault Kamus Sesi (RAM Only)
            </h3>
            <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600">
              {matches.length} deteksi
            </span>
            <span className="text-[11px] text-gray-500">
              Klik token untuk Unmask atau masukkan ke Allowlist
            </span>
          </div>

          {matches.length === 0 ? (
            <p className="mt-2 text-xs text-gray-400">
              Belum ada entitas terdeteksi pada sesi aktif.
            </p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {matches.map((match) => {
                const style = getCategoryStyle(match.category);
                const isSelected = selectedMatchId === match.id;
                return (
                  <button
                    key={match.id}
                    type="button"
                    onClick={() => {
                      setSelectedMatchId(isSelected ? null : match.id);
                      setRevealedValue(false);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] font-medium transition-all ${
                      match.isActive
                        ? style.badgeClass
                        : 'border-gray-200 bg-gray-100 text-gray-500 line-through'
                    } ${isSelected ? 'ring-2 ring-slate-900/20' : ''}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        match.isActive ? style.dotClass : 'bg-gray-400'
                      }`}
                    />
                    <span>{match.token || `[${match.category}]`}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Match Popover */}
          {selectedMatch && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-[#FAFAFA] px-3 py-2.5">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                      getCategoryStyle(selectedMatch.category).badgeClass
                    }`}
                  >
                    {selectedMatch.token || selectedMatch.category}
                  </span>
                  <span className="text-xs font-medium text-gray-600">
                    {getCategoryStyle(selectedMatch.category).label} • {selectedMatch.source}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs text-gray-800">
                  <span className="break-all">
                    {revealedValue
                      ? selectedMatch.originalValue
                      : maskPreview(selectedMatch.originalValue)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRevealedValue((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-medium text-gray-600 hover:bg-gray-50"
                  >
                    {revealedValue ? (
                      <>
                        <EyeOffIcon className="h-3 w-3" />
                        Sembunyikan
                      </>
                    ) : (
                      <>
                        <EyeIcon className="h-3 w-3" />
                        Lihat Asli
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    toggleMatchActive(selectedMatch.id);
                    onToast(
                      selectedMatch.isActive
                        ? 'Entitas di-unmask untuk sesi ini.'
                        : 'Entitas kembali disamarkan.',
                      'slate',
                    );
                  }}
                  className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                >
                  {selectedMatch.isActive ? 'Abaikan (Unmask)' : 'Samarkan Kembali'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addAllowlist(selectedMatch.originalValue);
                    setSelectedMatchId(null);
                    onToast('Nilai ditambahkan ke Allowlist sesi.', 'slate');
                  }}
                  className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                >
                  + Allowlist
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMatchId(null)}
                  aria-label="Tutup popover token"
                  className="rounded p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Quick Custom Word & Allowlist Controls */}
        <div className="grid w-full shrink-0 grid-cols-1 gap-3 border-t border-gray-100 pt-3 sm:grid-cols-2 lg:w-[440px] lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
          {/* Custom Words */}
          <div>
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">
              Sembunyikan Kata Rahasia
            </span>
            <form onSubmit={handleAddCustomWord} className="flex gap-1.5">
              <input
                type="text"
                value={customWordInput}
                onChange={(e) => setCustomWordInput(e.target.value)}
                placeholder="+ Kata kustom disamarkan"
                aria-label="Tambah kata kustom untuk disamarkan"
                className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-[#FAFAFA] px-2.5 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Tambah kata kustom"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-900 hover:bg-purple-100"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Mask</span>
              </button>
            </form>
            {customWords.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {customWords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-900"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      onClick={() => removeCustomWord(word)}
                      aria-label={`Hapus ${word} dari kata kustom`}
                      className="rounded hover:bg-purple-200/60"
                    >
                      <XIcon className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Allowlist */}
          <div>
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">
              Pengecualian (Allowlist)
            </span>
            <form onSubmit={handleAddAllowlist} className="flex gap-1.5">
              <input
                type="text"
                value={allowlistInput}
                onChange={(e) => setAllowlistInput(e.target.value)}
                placeholder="+ Pengecualian (Allowlist)"
                aria-label="Tambah kata ke Allowlist"
                className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-[#FAFAFA] px-2.5 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Tambah ke Allowlist"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-100"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Allow</span>
              </button>
            </form>
            {allowlist.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {allowlist.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      onClick={() => removeAllowlist(word)}
                      aria-label={`Hapus ${word} dari allowlist`}
                      className="rounded hover:bg-gray-200"
                    >
                      <XIcon className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
