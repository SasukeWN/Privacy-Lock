import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { DETECTION_PRESETS } from '../../engines/pii/index.ts';
import { useFirewallStore } from '../../stores/useFirewallStore.ts';
import type { DetectionMatch, DetectionPresetId } from '../../types/airlock.ts';
import {
  CheckIcon,
  CopyIcon,
  EyeIcon,
  SelectionMaskIcon,
  SparklesIcon,
  XIcon,
} from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';
import { getCategoryStyle } from './categoryStyles.ts';

interface SplitEditorProps {
  onToast: (text: string, variant?: ToastVariant) => void;
}

const PRESET_ORDER: readonly DetectionPresetId[] = [
  'PARANOID_MODE',
  'DEV_MODE',
  'LEGAL_MODE',
];

function renderSanitizedWithTokens(text: string): ReactNode {
  const tokenRe = /(\[[A-Z0-9_]+_\d+\])/g;
  const parts = text.split(tokenRe);

  return parts.map((part, index) => {
    if (/^\[[A-Z0-9_]+_\d+\]$/.test(part)) {
      return (
        <span
          key={`${part}-${index}`}
          className="mx-0.5 inline-block rounded-md border border-emerald-200/90 bg-emerald-50 px-1.5 py-0.2 font-semibold text-emerald-800 shadow-2xs"
        >
          {part}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

export function SplitEditor({ onToast }: SplitEditorProps) {
  const rawInput = useFirewallStore((s) => s.rawInput);
  const preset = useFirewallStore((s) => s.preset);
  const matches = useFirewallStore((s) => s.matches);
  const sanitizedOutput = useFirewallStore((s) => s.sanitizedOutput);
  const activeCount = useFirewallStore((s) => s.activeCount);
  const isScanning = useFirewallStore((s) => s.isScanning);

  const setRawInput = useFirewallStore((s) => s.setRawInput);
  const setPreset = useFirewallStore((s) => s.setPreset);
  const addManualSelection = useFirewallStore((s) => s.addManualSelection);
  const toggleMatchActive = useFirewallStore((s) => s.toggleMatchActive);
  const addAllowlist = useFirewallStore((s) => s.addAllowlist);
  const loadDemo = useFirewallStore((s) => s.loadDemo);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [leftViewMode, setLeftViewMode] = useState<'edit' | 'inspect'>('edit');
  const [inspectedMatch, setInspectedMatch] = useState<DetectionMatch | null>(null);
  const [copied, setCopied] = useState(false);

  const hasSelection = selectionRange.end > selectionRange.start;

  const syncSelection = () => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    setSelectionRange({
      start: el.selectionStart ?? 0,
      end: el.selectionEnd ?? 0,
    });
  };

  const handleMaskSelection = () => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : selectionRange.start;
    const end = el ? el.selectionEnd : selectionRange.end;

    if (end <= start) {
      onToast('Blokir teks terlebih dahulu di editor kiri sebelum menekan Mask Selection.', 'slate');
      return;
    }

    addManualSelection({
      startIndex: start,
      endIndex: end,
      category: 'CUSTOM',
    });
    setSelectionRange({ start: 0, end: 0 });
    onToast('Teks terpilih disamarkan sebagai [CUSTOM].', 'emerald');
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      handleMaskSelection();
    }
  };

  const handleCopySanitized = async () => {
    if (!sanitizedOutput) {
      return;
    }
    try {
      await navigator.clipboard.writeText(sanitizedOutput);
      setCopied(true);
      onToast(`${activeCount} entitas aman disamarkan — teks siap ditempel ke AI.`, 'emerald');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('Gagal menyalin otomatis. Silakan blok teks output lalu salin manual.', 'crimson');
    }
  };

  const highlightedSegments = useMemo(() => {
    if (!rawInput) {
      return null;
    }
    const nodes: ReactNode[] = [];
    let cursor = 0;

    for (const match of matches) {
      if (match.startIndex > cursor) {
        nodes.push(
          <span key={`plain-${cursor}`}>{rawInput.slice(cursor, match.startIndex)}</span>,
        );
      }

      const style = getCategoryStyle(match.category);
      nodes.push(
        <button
          key={match.id}
          type="button"
          onClick={() => setInspectedMatch(match)}
          title={`${style.label}: ${match.isActive ? match.token : 'Diabaikan (Unmasked)'}`}
          className={`inline cursor-pointer rounded px-0.5 text-left transition-colors ${
            match.isActive
              ? style.highlightClass
              : 'border-b border-dashed border-gray-400 bg-gray-100 text-gray-500 line-through'
          }`}
        >
          {rawInput.slice(match.startIndex, match.endIndex)}
        </button>,
      );

      cursor = match.endIndex;
    }

    if (cursor < rawInput.length) {
      nodes.push(<span key={`tail-${cursor}`}>{rawInput.slice(cursor)}</span>);
    }

    return nodes;
  }, [rawInput, matches]);

  return (
    <section aria-label="Editor Split-Pane AI Prompt Firewall" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Left Pane: Input Asli */}
      <div className="airlock-card flex flex-col overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white">
              INPUT
            </span>
            <h2 className="text-xs font-bold tracking-wide text-slate-900">
              Teks Asli (Lokal)
            </h2>
            <select
              aria-label="Pilih preset deteksi"
              value={preset}
              onChange={(e) => setPreset(e.target.value as DetectionPresetId)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 focus:border-slate-400 focus:outline-none"
            >
              {PRESET_ORDER.map((id) => (
                <option key={id} value={id}>
                  {DETECTION_PRESETS[id].name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                loadDemo();
                setInspectedMatch(null);
                onToast('Data demo lokal dimuat ke editor (0 bytes keluar jaringan).', 'slate');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200/90 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 shadow-2xs transition-colors hover:bg-amber-100"
            >
              <SparklesIcon className="h-3.5 w-3.5 text-amber-700" />
              <span>Try Demo</span>
            </button>

            <button
              type="button"
              onClick={handleMaskSelection}
              disabled={leftViewMode !== 'edit' || !hasSelection}
              title="Sensor teks yang sedang diblokir (Ctrl/Cmd + Shift + M)"
              className="inline-flex items-center gap-1 rounded-lg border border-purple-200/90 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-900 shadow-2xs transition-colors hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <SelectionMaskIcon className="h-3.5 w-3.5" />
              <span>Mask Selection</span>
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setLeftViewMode('edit');
                  setInspectedMatch(null);
                }}
                className={`rounded-md px-2.5 py-0.5 transition-all ${
                  leftViewMode === 'edit' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setLeftViewMode('inspect')}
                disabled={!rawInput}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 transition-all disabled:opacity-40 ${
                  leftViewMode === 'inspect' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <EyeIcon className="h-3 w-3" />
                <span>Sorotan ({matches.length})</span>
              </button>
            </div>
          </div>
        </div>

        <div className="relative flex-1 p-3.5">
          {leftViewMode === 'edit' ? (
            <textarea
              ref={textareaRef}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              onSelect={syncSelection}
              onMouseUp={syncSelection}
              onKeyUp={syncSelection}
              onKeyDown={handleTextareaKeyDown}
              spellCheck={false}
              placeholder="Tempel kode, file .env, error log, NIK, email, atau draf kontrak di sini. Untuk sensor manual, blokir teks lalu tekan Ctrl+Shift+M..."
              className="airlock-scroll h-72 w-full resize-y rounded-xl border border-slate-200/90 bg-[#FCFCFD] p-3.5 font-mono text-[12.5px] leading-6 text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900/5 focus:outline-none sm:h-80"
            />
          ) : (
            <div className="airlock-scroll h-72 w-full overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200/90 bg-[#FCFCFD] p-3.5 font-mono text-[12.5px] leading-6 text-slate-900 sm:h-80">
              {highlightedSegments}
            </div>
          )}

          {/* Inline Popover for Clicked Highlight */}
          {inspectedMatch && leftViewMode === 'inspect' && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                    getCategoryStyle(inspectedMatch.category).badgeClass
                  }`}
                >
                  {inspectedMatch.token || inspectedMatch.category}
                </span>
                <span className="font-mono text-gray-700">
                  {inspectedMatch.originalValue.length > 36
                    ? `${inspectedMatch.originalValue.slice(0, 36)}…`
                    : inspectedMatch.originalValue}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    toggleMatchActive(inspectedMatch.id);
                    setInspectedMatch(null);
                  }}
                  className="rounded border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-semibold text-gray-800 hover:bg-gray-100"
                >
                  {inspectedMatch.isActive ? 'Abaikan (Unmask)' : 'Samarkan Kembali'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addAllowlist(inspectedMatch.originalValue);
                    setInspectedMatch(null);
                    onToast('Entitas ditambahkan ke Allowlist sesi.', 'slate');
                  }}
                  className="rounded border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
                >
                  + Allowlist
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedMatch(null)}
                  aria-label="Tutup detail sorotan"
                  className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2 text-[11px] text-gray-500">
          <span>{DETECTION_PRESETS[preset].description}</span>
          <span className="shrink-0 font-mono">
            {rawInput.length.toLocaleString('id-ID')} kar
          </span>
        </div>
      </div>

      {/* Right Pane: Output Aman */}
      <div className="airlock-card flex flex-col overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white">
              SAFE
            </span>
            <h2 className="text-xs font-bold tracking-wide text-slate-900">
              Output Aman (Siap ke AI)
            </h2>
            <span
              aria-live="polite"
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                activeCount > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {isScanning ? 'Memindai…' : `${activeCount} entitas disamarkan`}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopySanitized}
            disabled={!sanitizedOutput}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {copied ? (
              <>
                <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <CopyIcon className="h-3.5 w-3.5" />
                <span>Copy Sanitized</span>
              </>
            )}
          </button>
        </div>

        <div className="flex-1 p-3.5">
          {sanitizedOutput ? (
            <div
              aria-label="Hasil teks yang telah disamarkan"
              className="airlock-scroll h-72 w-full overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200/90 bg-[#FCFCFD] p-3.5 font-mono text-[12.5px] leading-6 text-slate-900 sm:h-80"
            >
              {renderSanitizedWithTokens(sanitizedOutput)}
            </div>
          ) : (
            <div
              aria-label="Hasil teks yang telah disamarkan"
              className="flex h-72 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center sm:h-80"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 shadow-2xs">
                <SparklesIcon className="h-5 w-5" />
              </div>
              <p className="mt-3 text-xs font-semibold text-slate-700">
                Belum ada teks yang dipindai
              </p>
              <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-500">
                Tempel teks sensitif di sebelah kiri untuk menyamarkan secret &amp; PII secara real-time di RAM.
              </p>
              <button
                type="button"
                onClick={() => {
                  loadDemo();
                  setInspectedMatch(null);
                  onToast('Data demo lokal dimuat ke editor (0 bytes keluar jaringan).', 'slate');
                }}
                className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
              >
                <SparklesIcon className="h-3.5 w-3.5 text-amber-700" />
                <span>Coba dengan Data Demo</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">
          <span>Konsistensi relasional aktif (nilai identik memakai token identik).</span>
          <span className="shrink-0 font-mono text-slate-400">RAM-Only</span>
        </div>
      </div>
    </section>
  );
}
