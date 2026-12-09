import { useRef, useState, type DragEvent } from 'react';
import { SparklesIcon } from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';
import { FilePdfIcon } from './PdfIcons.tsx';

interface PdfUploaderProps {
  onSelectBytes: (bytes: Uint8Array, fileName: string) => Promise<void>;
  onTryDemo: () => Promise<void>;
  isLoading: boolean;
  onToast: (text: string, variant?: ToastVariant) => void;
  compact?: boolean;
}

export function PdfUploader({
  onSelectBytes,
  onTryDemo,
  isLoading,
  onToast,
  compact = false,
}: PdfUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = async (file: File | null | undefined) => {
    if (!file) {
      return;
    }
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      onToast('Format file harus berupa dokumen PDF (.pdf).', 'crimson');
      return;
    }
    const buffer = await file.arrayBuffer();
    await onSelectBytes(new Uint8Array(buffer), file.name);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  };

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
        >
          <FilePdfIcon className="h-3.5 w-3.5" />
          <span>Ganti PDF</span>
        </button>
        <button
          type="button"
          onClick={() => void onTryDemo()}
          disabled={isLoading}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
        >
          <SparklesIcon className="h-3.5 w-3.5" />
          <span>Try Demo</span>
        </button>
      </div>
    );
  }

  return (
    <div className="airlock-card rounded-2xl p-3 sm:p-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed bg-gradient-to-b from-white to-slate-50/80 p-8 text-center transition-all sm:p-12 ${
          isDragging
            ? 'border-slate-900 bg-slate-50 ring-4 ring-slate-900/5'
            : 'border-slate-300/90 hover:border-slate-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-md ring-4 ring-slate-900/5">
          <FilePdfIcon className="h-7 w-7" />
        </div>

        <h2 className="mt-5 text-base font-bold tracking-tight text-slate-900 sm:text-lg">
          Permanent PDF Redaction &amp; Metadata Sanitizer
        </h2>
        <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-slate-500">
          Tarik &amp; lepas file PDF sensitif ke sini. Halaman teredaksi di-<em>flatten</em> permanen ke kanvas resolusi tinggi (200 DPI) sehingga teks di baliknya musnah total dan tidak bisa disalin ulang.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-600">
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 shadow-2xs">
            200 DPI True Page Flattening
          </span>
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 shadow-2xs">
            Search &amp; Auto-Redact PII
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-emerald-800 shadow-2xs">
            Hapus Info Dict &amp; XMP
          </span>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4.5 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50"
          >
            <FilePdfIcon className="h-4 w-4" />
            <span>{isLoading ? 'Membuka PDF…' : 'Pilih Dokumen PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => void onTryDemo()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-200/90 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 shadow-2xs transition-colors hover:bg-amber-100 disabled:opacity-50"
          >
            <SparklesIcon className="h-4 w-4 text-amber-700" />
            <span>Try Demo (Invoice 2 Halaman)</span>
          </button>
        </div>

        <p className="mt-5 text-[11px] text-slate-400">
          Mendukung PDF terenkripsi kata sandi &amp; menyertakan Laporan Audit Sanitasi sebelum unduh.
        </p>
      </div>
    </div>
  );
}
