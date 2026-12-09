import { useMemo, useState, type ReactNode } from 'react';
import { useFirewallStore } from '../../stores/useFirewallStore.ts';
import type { RestoredSpan } from '../../types/airlock.ts';
import { CheckIcon, ChevronDownIcon, CopyIcon, SparklesIcon } from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';

interface RehydratePanelProps {
  onToast: (text: string, variant?: ToastVariant) => void;
}

function renderRestoredWithHighlights(
  restoredText: string,
  spans: readonly RestoredSpan[],
): ReactNode {
  if (!restoredText) {
    return (
      <span className="text-gray-400">
        Hasil pemulihan otomatis akan muncul di sini dengan sorotan hijau untuk setiap token yang berhasil dikembalikan.
      </span>
    );
  }

  if (spans.length === 0) {
    return restoredText;
  }

  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (let i = 0; i < spans.length; i += 1) {
    const span = spans[i];
    if (span.startIndex > cursor) {
      nodes.push(<span key={`plain-${cursor}`}>{restoredText.slice(cursor, span.startIndex)}</span>);
    }

    nodes.push(
      <mark
        key={`${span.canonicalToken}-${i}`}
        title={`Dipulihkan dari ${span.matchedText} (${span.matchType === 'FUZZY' ? 'Smart Fuzzy Match' : 'Exact Match'})`}
        className="rounded border border-emerald-200 bg-emerald-100 px-0.5 font-semibold text-emerald-950"
      >
        {restoredText.slice(span.startIndex, span.endIndex)}
      </mark>,
    );

    cursor = span.endIndex;
  }

  if (cursor < restoredText.length) {
    nodes.push(<span key={`tail-${cursor}`}>{restoredText.slice(cursor)}</span>);
  }

  return nodes;
}

export function RehydratePanel({ onToast }: RehydratePanelProps) {
  const vault = useFirewallStore((s) => s.vault);
  const aiResponseInput = useFirewallStore((s) => s.aiResponseInput);
  const smartMatch = useFirewallStore((s) => s.smartMatch);
  const restoredOutput = useFirewallStore((s) => s.restoredOutput);
  const rehydrateAudit = useFirewallStore((s) => s.rehydrateAudit);

  const setAiResponseInput = useFirewallStore((s) => s.setAiResponseInput);
  const setSmartMatch = useFirewallStore((s) => s.setSmartMatch);
  const loadDemoAiResponse = useFirewallStore((s) => s.loadDemoAiResponse);

  const [isOpen, setIsOpen] = useState(true);
  const [copied, setCopied] = useState(false);

  const vaultTokenCount = useMemo(
    () => Object.keys(vault.tokenToOriginal).length,
    [vault.tokenToOriginal],
  );

  const handleCopyRestored = async () => {
    if (!restoredOutput) {
      return;
    }
    try {
      await navigator.clipboard.writeText(restoredOutput);
      setCopied(true);
      onToast('Jawaban AI yang telah dipulihkan berhasil disalin.', 'emerald');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('Gagal menyalin otomatis. Silakan salin teks secara manual.', 'crimson');
    }
  };

  return (
    <section
      aria-label="Panel Pemulihan Jawaban AI"
      className="airlock-card overflow-hidden rounded-2xl"
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-3 bg-slate-50/60 px-4 py-3 text-left transition-colors hover:bg-slate-50"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-slate-700">
            RESTORE
          </span>
          <h3 className="text-xs font-bold tracking-wide text-slate-900">
            Restore AI Response (Pemulihan Lokal)
          </h3>
          <span className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 font-mono text-[11px] font-medium text-gray-600">
            {vaultTokenCount} token di kamus
          </span>
          {rehydrateAudit.restoredCount > 0 && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              {rehydrateAudit.restoredCount} token dipulihkan
            </span>
          )}
        </div>
        <ChevronDownIcon
          className={`h-4 w-4 shrink-0 text-gray-500 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="border-t border-gray-200 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700">
              <span className="relative inline-flex items-center">
                <input
                  type="checkbox"
                  checked={smartMatch}
                  onChange={(e) => setSmartMatch(e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-5 w-9 rounded-full bg-slate-200 transition-colors peer-checked:bg-slate-900 peer-focus-visible:ring-2 peer-focus-visible:ring-slate-900/30" />
                <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-4" />
              </span>
              <span>
                Smart Match{' '}
                <span className="text-slate-500">
                  (pulihkan mutasi LLM seperti{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">
                    \[API\_KEY\_1\]
                  </code>{' '}
                  atau huruf kecil)
                </span>
              </span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  loadDemoAiResponse();
                  onToast('Contoh balasan AI dimuat untuk menguji Fuzzy Token Recovery.', 'slate');
                }}
                disabled={vaultTokenCount === 0}
                title={
                  vaultTokenCount === 0
                    ? 'Jalankan Try Demo atau samarkan teks terlebih dahulu'
                    : 'Isi contoh balasan LLM dengan token ter-escape'
                }
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <SparklesIcon className="h-3.5 w-3.5" />
                <span>Contoh Balasan AI</span>
              </button>

              <button
                type="button"
                onClick={handleCopyRestored}
                disabled={!restoredOutput}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {copied ? (
                  <>
                    <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-3.5 w-3.5" />
                    <span>Copy Restored</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label
                htmlFor="ai-response-input"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-gray-500"
              >
                Tempel Balasan dari ChatGPT / Claude / Gemini
              </label>
              <textarea
                id="ai-response-input"
                value={aiResponseInput}
                onChange={(e) => setAiResponseInput(e.target.value)}
                spellCheck={false}
                placeholder="Tempel teks balasan AI yang berisi token [API_KEY_1], [DB_URL_1], [NIK_1], dll. di sini..."
                className="airlock-scroll h-44 w-full resize-y rounded-lg border border-gray-200 bg-[#FAFAFA] p-3 font-mono text-xs leading-relaxed text-gray-900 placeholder:text-gray-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  Hasil Pulih Siap Pakai
                </span>
                <span className="font-mono text-[11px] text-emerald-700">
                  Sorotan hijau = token dipulihkan
                </span>
              </div>
              <div className="airlock-scroll h-44 w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-[#FAFAFA] p-3 font-mono text-xs leading-relaxed text-gray-900">
                {renderRestoredWithHighlights(restoredOutput, rehydrateAudit.restoredSpans)}
              </div>
            </div>
          </div>

          {/* Audit Summary */}
          <div
            aria-live="polite"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-[#FAFAFA] px-3 py-2 text-xs"
          >
            <p className="text-gray-700">
              <span className="font-semibold text-emerald-700">
                {rehydrateAudit.restoredCount} token berhasil dipulihkan
              </span>{' '}
              ({rehydrateAudit.exactMatchCount} eksak, {rehydrateAudit.fuzzyMatchCount} fuzzy);{' '}
              <span
                className={
                  rehydrateAudit.unknownTokens.length > 0
                    ? 'font-semibold text-amber-700'
                    : 'text-gray-600'
                }
              >
                {rehydrateAudit.unknownTokens.length} token tidak dikenal
              </span>
            </p>

            {rehydrateAudit.unknownTokens.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-amber-800">Tidak ada di kamus:</span>
                {rehydrateAudit.unknownTokens.map((tok) => (
                  <span
                    key={tok}
                    className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] text-amber-900"
                  >
                    {tok}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
