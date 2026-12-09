import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
import { usePdfStore } from '../../stores/usePdfStore.ts';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from './PdfIcons.tsx';
import { RedactionOverlay } from './RedactionOverlay.tsx';

interface PdfViewerProps {
  pdfDoc: PDFDocumentProxy;
}

function PdfThumbnailItem({
  pdfDoc,
  pageNumber,
  isSelected,
  redactionCount,
  onSelect,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  isSelected: boolean;
  redactionCount: number;
  onSelect: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderThumb = async () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) {
          return;
        }
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = 110 / Math.max(1, baseViewport.width);
        const viewport = page.getViewport({ scale });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return;
        }

        renderTask = page.render({ canvas, canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch {
        // Ignore cancellation
      }
    };

    void renderThumb();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [pdfDoc, pageNumber]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group flex w-full flex-col items-center rounded-lg border p-1.5 transition-colors ${
        isSelected
          ? 'border-slate-900 bg-slate-100'
          : 'border-gray-200 bg-white hover:border-gray-300'
      }`}
    >
      <div className="relative overflow-hidden rounded border border-gray-200 bg-white">
        <canvas ref={canvasRef} className="block max-w-full" />
        {redactionCount > 0 && (
          <span className="absolute right-1 top-1 rounded bg-red-600 px-1 py-0.2 font-mono text-[9px] font-bold text-white">
            {redactionCount}
          </span>
        )}
      </div>
      <span className="mt-1 font-mono text-[10px] font-medium text-gray-600">
        Hal. {pageNumber}
      </span>
    </button>
  );
}

export function PdfViewer({ pdfDoc }: PdfViewerProps) {
  const totalPages = usePdfStore((s) => s.totalPages);
  const currentPage = usePdfStore((s) => s.currentPage);
  const zoom = usePdfStore((s) => s.zoom);
  const redactionBoxes = usePdfStore((s) => s.redactionBoxes);
  const wipeVersion = usePdfStore((s) => s.wipeVersion);

  const setCurrentPage = usePdfStore((s) => s.setCurrentPage);
  const setZoom = usePdfStore((s) => s.setZoom);
  const clearPageRedactions = usePdfStore((s) => s.clearPageRedactions);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageSizeCss, setPageSizeCss] = useState<{ width: number; height: number } | null>(null);

  const currentPageBoxes = redactionBoxes.filter((b) => b.pageNumber === currentPage);

  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderPage = async () => {
      const canvas = mainCanvasRef.current;
      if (!canvas) {
        return;
      }
      try {
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) {
          return;
        }

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cssViewport = page.getViewport({ scale: zoom });
        const renderViewport = page.getViewport({ scale: zoom * dpr });

        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));

        setPageSizeCss({
          width: Math.max(1, Math.floor(cssViewport.width)),
          height: Math.max(1, Math.floor(cssViewport.height)),
        });

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return;
        }

        renderTask = page.render({ canvas, canvasContext: ctx, viewport: renderViewport });
        await renderTask.promise;
      } catch {
        // Ignore cancellation errors on rapid page/zoom switching
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, currentPage, zoom]);

  // Reset canvas GPU buffers on wipe or unmount
  useEffect(() => {
    return () => {
      const canvas = mainCanvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [wipeVersion]);

  const pageNumbers = Array.from({ length: totalPages }, (_, idx) => idx + 1);

  return (
    <div className="airlock-card overflow-hidden rounded-2xl">
      {/* Viewer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCurrentPage(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label="Halaman sebelumnya"
            className="rounded-lg border border-gray-200 bg-[#FAFAFA] p-1.5 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <span className="px-2 font-mono text-xs font-semibold text-gray-800">
            Hal. {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage(currentPage + 1)}
            disabled={currentPage >= totalPages}
            aria-label="Halaman berikutnya"
            className="rounded-lg border border-gray-200 bg-[#FAFAFA] p-1.5 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentPageBoxes.length > 0 && (
            <button
              type="button"
              onClick={() => clearPageRedactions(currentPage)}
              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100"
            >
              Hapus Kotak Halaman Ini ({currentPageBoxes.length})
            </button>
          )}

          <div className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-[#FAFAFA] p-0.5">
            <button
              type="button"
              onClick={() => setZoom(zoom - 0.25)}
              disabled={zoom <= 0.5}
              aria-label="Perkecil"
              className="rounded p-1 text-gray-700 hover:bg-white disabled:opacity-40"
            >
              <ZoomOutIcon className="h-3.5 w-3.5" />
            </button>
            <span className="w-12 text-center font-mono text-[11px] font-semibold text-gray-800">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom(zoom + 0.25)}
              disabled={zoom >= 2.0}
              aria-label="Perbesar"
              className="rounded p-1 text-gray-700 hover:bg-white disabled:opacity-40"
            >
              <ZoomInIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Thumbnails + Main Canvas */}
      <div className="grid grid-cols-1 md:grid-cols-12">
        <aside className="airlock-scroll flex gap-2 overflow-x-auto border-b border-gray-200 bg-[#FAFAFA] p-3 md:col-span-2 md:max-h-[68vh] md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
          {pageNumbers.map((pageNum) => {
            const count = redactionBoxes.filter((b) => b.pageNumber === pageNum).length;
            return (
              <div key={pageNum} className="w-24 shrink-0 md:w-full">
                <PdfThumbnailItem
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  isSelected={pageNum === currentPage}
                  redactionCount={count}
                  onSelect={() => setCurrentPage(pageNum)}
                />
              </div>
            );
          })}
        </aside>

        <div className="airlock-scroll flex max-h-[68vh] min-h-[420px] items-start justify-center overflow-auto bg-gray-100/80 p-4 md:col-span-10">
          <div
            style={
              pageSizeCss
                ? { width: `${pageSizeCss.width}px`, height: `${pageSizeCss.height}px` }
                : undefined
            }
            className="relative shrink-0 border border-gray-300 bg-white shadow-md"
          >
            <canvas
              ref={mainCanvasRef}
              style={
                pageSizeCss
                  ? { width: `${pageSizeCss.width}px`, height: `${pageSizeCss.height}px` }
                  : undefined
              }
              className="block"
            />
            <RedactionOverlay pageNumber={currentPage} />
          </div>
        </div>
      </div>
    </div>
  );
}
