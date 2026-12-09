import {
  getDocument,
  PasswordResponses,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
} from 'pdfjs-dist';
import { useCallback, useEffect, useRef, useState } from 'react';
import { generateSyntheticPdfDemo } from '../../demos/pdfDemo.ts';
import { inspectPdfMetadata } from '../../engines/pdf/index.ts';
import { usePdfStore, type PdfExportDpi } from '../../stores/usePdfStore.ts';
import type { RedactionBox } from '../../types/airlock.ts';
import type {
  PdfWorkerInMessage,
  PdfWorkerOutMessage,
} from '../../workers/pdfRedactor.worker.ts';
import { ShieldLockIcon } from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';
import { AuditModal } from './AuditModal.tsx';
import { PasswordModal } from './PasswordModal.tsx';
import { DownloadPdfIcon } from './PdfIcons.tsx';
import { PdfUploader } from './PdfUploader.tsx';
import { PdfViewer } from './PdfViewer.tsx';
import { ensurePdfWorkerConfigured } from './pdfjsSetup.ts';
import { SearchRedactBar } from './SearchRedactBar.tsx';

interface PdfStudioProps {
  onToast: (text: string, variant?: ToastVariant) => void;
}

const DPI_OPTIONS: readonly PdfExportDpi[] = [150, 200, 300];

export function PdfStudio({ onToast }: PdfStudioProps) {
  const fileName = usePdfStore((s) => s.fileName);
  const originalBytes = usePdfStore((s) => s.originalBytes);
  const totalPages = usePdfStore((s) => s.totalPages);
  const dpi = usePdfStore((s) => s.dpi);
  const flattenAllPages = usePdfStore((s) => s.flattenAllPages);
  const redactionBoxes = usePdfStore((s) => s.redactionBoxes);
  const sourceMetadataKeys = usePdfStore((s) => s.sourceMetadataKeys);
  const sourceHasXmp = usePdfStore((s) => s.sourceHasXmp);
  const isExporting = usePdfStore((s) => s.isExporting);
  const exportProgress = usePdfStore((s) => s.exportProgress);
  const lastReport = usePdfStore((s) => s.lastReport);
  const sanitizedObjectUrl = usePdfStore((s) => s.sanitizedObjectUrl);
  const wipeVersion = usePdfStore((s) => s.wipeVersion);

  const setDocument = usePdfStore((s) => s.setDocument);
  const setDpi = usePdfStore((s) => s.setDpi);
  const setFlattenAllPages = usePdfStore((s) => s.setFlattenAllPages);
  const setIsExporting = usePdfStore((s) => s.setIsExporting);
  const setExportProgress = usePdfStore((s) => s.setExportProgress);
  const setExportResult = usePdfStore((s) => s.setExportResult);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const [passwordPrompt, setPasswordPrompt] = useState<{
    isOpen: boolean;
    fileName: string;
    incorrect: boolean;
  }>({ isOpen: false, fileName: '', incorrect: false });

  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const activeWorkerRef = useRef<Worker | null>(null);
  const passwordResolveRef = useRef<((pw: string) => void) | null>(null);
  const passwordRejectRef = useRef<(() => void) | null>(null);

  const destroyCurrentDoc = useCallback(async () => {
    const doc = pdfDocRef.current;
    const task = loadingTaskRef.current;
    pdfDocRef.current = null;
    loadingTaskRef.current = null;
    setPdfDoc(null);
    if (doc) {
      try {
        await doc.cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (task) {
      try {
        await task.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }
  }, []);

  const terminateWorker = useCallback(() => {
    if (activeWorkerRef.current) {
      activeWorkerRef.current.terminate();
      activeWorkerRef.current = null;
    }
  }, []);

  // Cleanup on Panic Wipe or Unmount
  useEffect(() => {
    if (wipeVersion > 0) {
      terminateWorker();
      void destroyCurrentDoc();
      setIsAuditOpen(false);
      setPasswordPrompt({ isOpen: false, fileName: '', incorrect: false });
    }
  }, [wipeVersion, destroyCurrentDoc, terminateWorker]);

  useEffect(() => {
    return () => {
      terminateWorker();
      void destroyCurrentDoc();
    };
  }, [destroyCurrentDoc, terminateWorker]);

  const loadPdfBytes = useCallback(
    async (bytes: Uint8Array, name: string) => {
      ensurePdfWorkerConfigured();
      setIsLoadingDoc(true);
      await destroyCurrentDoc();

      const safeSourceCopy = bytes.slice();
      const loadingTask = getDocument({ data: safeSourceCopy.slice() });
      loadingTaskRef.current = loadingTask;

      loadingTask.onPassword = (updatePassword: (pw: string) => void, reason: number) => {
        setPasswordPrompt({
          isOpen: true,
          fileName: name,
          incorrect: reason === PasswordResponses.INCORRECT_PASSWORD,
        });
        passwordResolveRef.current = (pw: string) => {
          setPasswordPrompt({ isOpen: false, fileName: name, incorrect: false });
          updatePassword(pw);
        };
        passwordRejectRef.current = () => {
          setPasswordPrompt({ isOpen: false, fileName: '', incorrect: false });
          void loadingTask.destroy();
        };
      };

      try {
        const loadedDoc = await loadingTask.promise;
        const meta = await inspectPdfMetadata(safeSourceCopy);

        pdfDocRef.current = loadedDoc;
        setPdfDoc(loadedDoc);
        setDocument({
          fileName: name,
          originalBytes: safeSourceCopy,
          totalPages: loadedDoc.numPages,
          sourceMetadataKeys: meta.presentInfoKeys,
          sourceHasXmp: meta.hasXmp,
        });
        setIsAuditOpen(false);

        onToast(
          `PDF "${name}" dimuat (${loadedDoc.numPages} halaman, ${meta.presentInfoKeys.length} metadata Info${meta.hasXmp ? ' + XMP' : ''}).`,
          'emerald',
        );
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortException') {
          onToast('Gagal membuka dokumen PDF. Pastikan file valid.', 'crimson');
        }
      } finally {
        passwordResolveRef.current = null;
        passwordRejectRef.current = null;
        setIsLoadingDoc(false);
      }
    },
    [destroyCurrentDoc, onToast, setDocument],
  );

  const handleTryDemo = useCallback(async () => {
    setIsLoadingDoc(true);
    try {
      const demo = await generateSyntheticPdfDemo();
      await loadPdfBytes(demo.bytes, demo.fileName);
    } catch {
      onToast('Gagal membuat PDF demo sintetis.', 'crimson');
      setIsLoadingDoc(false);
    }
  }, [loadPdfBytes, onToast]);

  const rasterizeSinglePage = useCallback(
    async (
      doc: PDFDocumentProxy,
      pageNumber: number,
      pageBoxes: readonly RedactionBox[],
      targetDpi: PdfExportDpi,
    ): Promise<{ imageBytes: Uint8Array; mimeType: 'image/jpeg' }> => {
      const page = await doc.getPage(pageNumber);
      const scale = targetDpi / 72;
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        canvas.width = 0;
        canvas.height = 0;
        throw new Error('Canvas 2D context tidak tersedia saat rasterisasi halaman.');
      }

      try {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvas, canvasContext: ctx, viewport });
        await task.promise;

        // True Destructive Redaction: burn solid black boxes directly into raster pixels
        ctx.fillStyle = '#000000';
        for (const box of pageBoxes) {
          const rx = Math.floor(box.xRatio * canvas.width);
          const ry = Math.floor(box.yRatio * canvas.height);
          const rw = Math.max(2, Math.ceil(box.widthRatio * canvas.width));
          const rh = Math.max(2, Math.ceil(box.heightRatio * canvas.height));
          ctx.fillRect(rx, ry, rw, rh);
        }

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (res) => (res ? resolve(res) : reject(new Error('Gagal mengenkode halaman flattened.'))),
            'image/jpeg',
            0.9,
          );
        });
        const buf = await blob.arrayBuffer();
        return {
          imageBytes: new Uint8Array(buf),
          mimeType: 'image/jpeg',
        };
      } finally {
        // Immediately release GPU canvas memory after each page
        canvas.width = 0;
        canvas.height = 0;
      }
    },
    [],
  );

  const handleExportSanitizedPdf = () => {
    if (!originalBytes || !pdfDocRef.current || isExporting) {
      return;
    }

    const activeDoc = pdfDocRef.current;
    terminateWorker();

    const worker = new Worker(
      new URL('../../workers/pdfRedactor.worker.ts', import.meta.url),
      { type: 'module' },
    );
    activeWorkerRef.current = worker;

    setIsExporting(true);
    setExportProgress({ completed: 0, total: totalPages });

    worker.onmessage = async (event: MessageEvent<PdfWorkerOutMessage>) => {
      const msg = event.data;

      if (msg.type === 'REQUEST_FLATTEN_PAGE') {
        try {
          const rendered = await rasterizeSinglePage(
            activeDoc,
            msg.pageNumber,
            msg.boxes,
            dpi,
          );
          const reply: PdfWorkerInMessage = {
            type: 'FLATTENED_PAGE_DATA',
            pageNumber: msg.pageNumber,
            imageBytes: rendered.imageBytes,
            mimeType: rendered.mimeType,
          };
          worker.postMessage(reply, [rendered.imageBytes.buffer]);
        } catch (err) {
          const errReply: PdfWorkerInMessage = {
            type: 'FLATTENED_PAGE_ERROR',
            pageNumber: msg.pageNumber,
            message: err instanceof Error ? err.message : 'Gagal merender halaman PDF.',
          };
          worker.postMessage(errReply);
        }
        return;
      }

      if (msg.type === 'PROGRESS') {
        setExportProgress({ completed: msg.completed, total: msg.total });
        return;
      }

      if (msg.type === 'COMPLETE') {
        setExportResult(msg.report, msg.sanitizedBytes);
        setIsAuditOpen(true);
        terminateWorker();
        onToast(
          `PDF aman selesai disanitasi (${msg.report.flattenedPages.length} halaman di-flatten, ${msg.report.strippedMetadataKeys.length} metadata dihapus).`,
          'emerald',
        );
        return;
      }

      if (msg.type === 'CANCELLED') {
        setIsExporting(false);
        setExportProgress(null);
        terminateWorker();
        onToast('Ekspor redaksi PDF dibatalkan.', 'slate');
        return;
      }

      if (msg.type === 'ERROR') {
        setIsExporting(false);
        setExportProgress(null);
        terminateWorker();
        onToast(msg.message || 'Terjadi kesalahan saat menyusun PDF aman.', 'crimson');
      }
    };

    worker.onerror = () => {
      setIsExporting(false);
      setExportProgress(null);
      terminateWorker();
      onToast('Worker PDF mengalami error tak terduga.', 'crimson');
    };

    const payloadCopy = originalBytes.slice();
    const startMsg: PdfWorkerInMessage = {
      type: 'START',
      originalBytes: payloadCopy,
      originalFileName: fileName,
      redactionBoxes,
      flattenAllPages,
    };
    worker.postMessage(startMsg, [payloadCopy.buffer]);
  };

  const handleCancelExport = () => {
    if (activeWorkerRef.current) {
      const cancelMsg: PdfWorkerInMessage = { type: 'CANCEL' };
      activeWorkerRef.current.postMessage(cancelMsg);
      terminateWorker();
    }
    setIsExporting(false);
    setExportProgress(null);
    onToast('Pemrosesan PDF dihentikan.', 'slate');
  };

  return (
    <div className="space-y-4">
      {!pdfDoc ? (
        <PdfUploader
          onSelectBytes={loadPdfBytes}
          onTryDemo={handleTryDemo}
          isLoading={isLoadingDoc}
          onToast={onToast}
        />
      ) : (
        <>
          {/* Top Document & Sanitization Controls */}
          <div className="airlock-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-xs font-bold text-gray-900">{fileName}</p>
                <span className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[10px] text-gray-600">
                  {totalPages} hal.
                </span>
                {(sourceMetadataKeys.length > 0 || sourceHasXmp) && (
                  <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                    {sourceMetadataKeys.length} Info Tag{sourceHasXmp ? ' + XMP' : ''} akan dihapus
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-gray-500">
                Tarik kotak langsung di atas halaman untuk menandai area redaksi permanen.
              </p>
            </div>

            <PdfUploader
              onSelectBytes={loadPdfBytes}
              onTryDemo={handleTryDemo}
              isLoading={isLoadingDoc}
              onToast={onToast}
              compact
            />
          </div>

          <SearchRedactBar pdfDoc={pdfDoc} onToast={onToast} />

          <PdfViewer pdfDoc={pdfDoc} />

          {/* Export & True Destructive Redaction Bar */}
          <section className="airlock-card rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-gray-700">Resolusi Flatten:</span>
                  <div className="inline-flex rounded-lg border border-gray-200 bg-[#FAFAFA] p-0.5">
                    {DPI_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDpi(opt)}
                        disabled={isExporting}
                        className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                          dpi === opt
                            ? 'bg-slate-900 text-white'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {opt} DPI
                      </button>
                    ))}
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700">
                  <span className="relative inline-flex items-center">
                    <input
                      type="checkbox"
                      checked={flattenAllPages}
                      onChange={(e) => setFlattenAllPages(e.target.checked)}
                      disabled={isExporting}
                      className="peer sr-only"
                    />
                    <span className="h-5 w-9 rounded-full bg-slate-200 transition-colors peer-checked:bg-slate-900 peer-disabled:opacity-50 peer-focus-visible:ring-2 peer-focus-visible:ring-slate-900/30" />
                    <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-4" />
                  </span>
                  <span>Flatten Seluruh Dokumen</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {lastReport && sanitizedObjectUrl && !isExporting && (
                  <button
                    type="button"
                    onClick={() => setIsAuditOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <ShieldLockIcon className="h-3.5 w-3.5" />
                    <span>Lihat Laporan Audit</span>
                  </button>
                )}

                {isExporting ? (
                  <button
                    type="button"
                    onClick={handleCancelExport}
                    className="rounded-lg border border-red-200 bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Cancel Ekspor
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleExportSanitizedPdf}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800"
                  >
                    <DownloadPdfIcon className="h-4 w-4" />
                    <span>
                      Ekspor PDF Aman ({redactionBoxes.length} redaksi)
                    </span>
                  </button>
                )}
              </div>
            </div>

            {isExporting && exportProgress && (
              <div className="mt-3 space-y-1.5">
                <div className="flex justify-between font-mono text-[11px] text-gray-600">
                  <span>Merender &amp; mem-flatten halaman secara sekuensial…</span>
                  <span>
                    {exportProgress.completed} / {exportProgress.total} halaman
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    style={{
                      width: `${Math.round(
                        (exportProgress.completed / Math.max(1, exportProgress.total)) * 100,
                      )}%`,
                    }}
                    className="h-full bg-slate-900 transition-all"
                  />
                </div>
              </div>
            )}
          </section>
        </>
      )}

      <PasswordModal
        isOpen={passwordPrompt.isOpen}
        fileName={passwordPrompt.fileName}
        incorrectPassword={passwordPrompt.incorrect}
        onSubmit={(pw) => passwordResolveRef.current?.(pw)}
        onCancel={() => passwordRejectRef.current?.()}
      />

      <AuditModal
        report={isAuditOpen ? lastReport : null}
        downloadUrl={sanitizedObjectUrl}
        onClose={() => setIsAuditOpen(false)}
      />
    </div>
  );
}

export default PdfStudio;
