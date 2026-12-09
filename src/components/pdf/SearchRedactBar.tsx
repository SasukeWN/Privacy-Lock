import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useState, type FormEvent } from 'react';
import {
  findAutoPiiRedactionBoxes,
  findKeywordRedactionBoxes,
  type PdfTextItemInput,
} from '../../engines/pdf/index.ts';
import { usePdfStore } from '../../stores/usePdfStore.ts';
import type { RedactionBox } from '../../types/airlock.ts';
import { AlertTriangleIcon, SparklesIcon } from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';
import { SearchIcon } from './PdfIcons.tsx';

interface SearchRedactBarProps {
  pdfDoc: PDFDocumentProxy;
  onToast: (text: string, variant?: ToastVariant) => void;
}

interface PdfJsTextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

function isTextItem(item: unknown): item is PdfJsTextItemLike {
  return (
    typeof item === 'object' &&
    item !== null &&
    'str' in item &&
    typeof (item as { str: unknown }).str === 'string' &&
    'transform' in item &&
    Array.isArray((item as { transform: unknown }).transform)
  );
}

export function SearchRedactBar({ pdfDoc, onToast }: SearchRedactBarProps) {
  const totalPages = usePdfStore((s) => s.totalPages);
  const searchQuery = usePdfStore((s) => s.searchQuery);
  const redactionBoxes = usePdfStore((s) => s.redactionBoxes);

  const setSearchQuery = usePdfStore((s) => s.setSearchQuery);
  const addRedactionBoxes = usePdfStore((s) => s.addRedactionBoxes);
  const clearAllRedactions = usePdfStore((s) => s.clearAllRedactions);

  const [isScanningText, setIsScanningText] = useState(false);
  const [scannedPdfDetected, setScannedPdfDetected] = useState(false);

  const extractAllPagesText = async (): Promise<
    {
      pageNumber: number;
      items: PdfTextItemInput[];
      width: number;
      height: number;
    }[]
  > => {
    const pagesData: {
      pageNumber: number;
      items: PdfTextItemInput[];
      width: number;
      height: number;
    }[] = [];

    let totalItems = 0;
    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items: PdfTextItemInput[] = [];

      for (const rawItem of content.items) {
        if (isTextItem(rawItem) && rawItem.str.trim().length > 0) {
          items.push({
            str: rawItem.str,
            transform: rawItem.transform as number[],
            width: rawItem.width,
            height: rawItem.height,
          });
        }
      }

      totalItems += items.length;
      pagesData.push({
        pageNumber: pageNum,
        items,
        width: viewport.width,
        height: viewport.height,
      });
    }

    setScannedPdfDetected(totalItems === 0);
    return pagesData;
  };

  const handleKeywordSearch = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return;
    }

    setIsScanningText(true);
    try {
      const pages = await extractAllPagesText();
      const found: RedactionBox[] = [];
      for (const p of pages) {
        found.push(
          ...findKeywordRedactionBoxes(
            p.pageNumber,
            p.items,
            { width: p.width, height: p.height },
            trimmed,
          ),
        );
      }

      if (found.length > 0) {
        addRedactionBoxes(found);
        onToast(
          `Ditandai ${found.length} kemunculan "${trimmed}" di seluruh dokumen.`,
          'emerald',
        );
      } else {
        onToast(`Tidak ditemukan teks "${trimmed}" pada lapisan teks PDF.`, 'slate');
      }
    } catch {
      onToast('Gagal memindai teks PDF.', 'crimson');
    } finally {
      setIsScanningText(false);
    }
  };

  const handleAutoRedactPii = async () => {
    setIsScanningText(true);
    try {
      const pages = await extractAllPagesText();
      const found: RedactionBox[] = [];
      for (const p of pages) {
        found.push(
          ...findAutoPiiRedactionBoxes(
            p.pageNumber,
            p.items,
            { width: p.width, height: p.height },
            'PARANOID_MODE',
          ),
        );
      }

      if (found.length > 0) {
        addRedactionBoxes(found);
        onToast(
          `Auto-Redact PII menandai ${found.length} entitas sensitif di seluruh halaman.`,
          'emerald',
        );
      } else {
        onToast('Tidak ada PII/secret otomatis ditemukan pada lapisan teks PDF.', 'slate');
      }
    } catch {
      onToast('Gagal menjalankan Auto-Redact PII pada PDF.', 'crimson');
    } finally {
      setIsScanningText(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="airlock-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
        <form onSubmit={handleKeywordSearch} className="flex min-w-[240px] flex-1 gap-1.5">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kata/NIK/email di semua halaman untuk disensor..."
              aria-label="Cari kata untuk redaksi PDF"
              className="w-full rounded-lg border border-gray-200 bg-[#FAFAFA] py-1.5 pl-8 pr-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isScanningText || !searchQuery.trim()}
            className="shrink-0 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-45"
          >
            Tandai Semua
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoRedactPii}
            disabled={isScanningText}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-45"
          >
            <SparklesIcon className="h-3.5 w-3.5" />
            <span>{isScanningText ? 'Memindai…' : 'Auto-Redact PII'}</span>
          </button>

          {redactionBoxes.length > 0 && (
            <button
              type="button"
              onClick={clearAllRedactions}
              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              Reset Semua ({redactionBoxes.length})
            </button>
          )}
        </div>
      </div>

      {scannedPdfDetected && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            PDF ini tampak seperti gambar hasil pindaian (tidak memiliki lapisan teks). Anda tetap dapat menarik <strong>Manual Box Redaction</strong> langsung di atas halaman mana pun untuk menyensor area secara permanen.
          </span>
        </div>
      )}
    </div>
  );
}
