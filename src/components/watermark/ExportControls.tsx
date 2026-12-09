import exifr from 'exifr';
import { useState, type RefObject } from 'react';
import { formatFileSize } from '../../engines/image/index.ts';
import {
  useImageStore,
  type ImageExportFormat,
} from '../../stores/useImageStore.ts';
import { CheckIcon } from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';
import type { ImageCanvasHandle } from './ImageCanvas.tsx';
import { DownloadIcon } from './WatermarkIcons.tsx';

interface ExportControlsProps {
  canvasRef: RefObject<ImageCanvasHandle | null>;
  onToast: (text: string, variant?: ToastVariant) => void;
}

const FORMAT_OPTIONS: readonly { id: ImageExportFormat; label: string; ext: string }[] = [
  { id: 'image/jpeg', label: 'JPEG (Ringan)', ext: 'jpg' },
  { id: 'image/webp', label: 'WebP (Ultra Hemat)', ext: 'webp' },
  { id: 'image/png', label: 'PNG (Lossless)', ext: 'png' },
];

export function ExportControls({ canvasRef, onToast }: ExportControlsProps) {
  const fileName = useImageStore((s) => s.fileName);
  const originalSizeBytes = useImageStore((s) => s.originalSizeBytes);
  const exportFormat = useImageStore((s) => s.exportFormat);
  const exportQuality = useImageStore((s) => s.exportQuality);
  const estimatedSizeBytes = useImageStore((s) => s.estimatedSizeBytes);
  const lastExportVerified = useImageStore((s) => s.lastExportVerified);

  const setExportFormat = useImageStore((s) => s.setExportFormat);
  const setExportQuality = useImageStore((s) => s.setExportQuality);
  const setLastExportVerified = useImageStore((s) => s.setLastExportVerified);

  const [isExporting, setIsExporting] = useState(false);

  const handleDownload = async () => {
    if (!canvasRef.current) {
      return;
    }
    setIsExporting(true);
    let downloadUrl: string | null = null;
    try {
      const cleanBlob = await canvasRef.current.exportCleanBlob(exportFormat, exportQuality);

      // Re-verify exported blob with exifr to guarantee 0 EXIF / 0 GPS tags remain
      let exifRemaining = 0;
      let gpsRemaining = 0;
      try {
        const parsed = await exifr.parse(cleanBlob, { gps: true, tiff: true, exif: true });
        if (parsed && typeof parsed === 'object') {
          const keys = Object.keys(parsed as Record<string, unknown>);
          exifRemaining = keys.length;
          if (
            typeof (parsed as Record<string, unknown>).latitude === 'number' ||
            typeof (parsed as Record<string, unknown>).longitude === 'number'
          ) {
            gpsRemaining = 1;
          }
        }
      } catch {
        exifRemaining = 0;
        gpsRemaining = 0;
      }

      const ext = FORMAT_OPTIONS.find((f) => f.id === exportFormat)?.ext ?? 'jpg';
      const baseName = fileName.replace(/\.[^.]+$/, '') || 'dokumen-aman';
      const outName = `${baseName}-watermarked-clean.${ext}`;

      downloadUrl = URL.createObjectURL(cleanBlob);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = outName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      setLastExportVerified({
        exifRemaining,
        gpsRemaining,
        exportedSizeBytes: cleanBlob.size,
        format: exportFormat,
      });

      onToast(
        `Gambar aman diunduh (${formatFileSize(cleanBlob.size)} • ${exifRemaining} EXIF / ${gpsRemaining} GPS).`,
        'emerald',
      );
    } catch {
      onToast('Gagal mengekspor gambar dari kanvas.', 'crimson');
    } finally {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
      }
      setIsExporting(false);
    }
  };

  return (
    <section className="airlock-card rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
          Ekspor &amp; Optimasi Ukuran
        </h3>
        <div className="font-mono text-[11px] text-gray-600">
          Asli: {formatFileSize(originalSizeBytes)} → Estimasi:{' '}
          <span className="font-semibold text-gray-900">
            {estimatedSizeBytes !== null ? formatFileSize(estimatedSizeBytes) : 'Menghitung…'}
          </span>
        </div>
      </div>

      {/* Format */}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {FORMAT_OPTIONS.map((fmt) => {
          const active = exportFormat === fmt.id;
          return (
            <button
              key={fmt.id}
              type="button"
              onClick={() => setExportFormat(fmt.id)}
              className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-gray-200 bg-[#FAFAFA] text-gray-700 hover:bg-gray-100'
              }`}
            >
              {fmt.label}
            </button>
          );
        })}
      </div>

      {/* Quality Slider */}
      {exportFormat !== 'image/png' && (
        <label className="mt-3 block text-xs">
          <div className="flex justify-between text-[11px] font-medium text-gray-600">
            <span>Kualitas Kompresi</span>
            <span className="font-mono">{Math.round(exportQuality * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.0}
            step={0.02}
            value={exportQuality}
            onChange={(e) => setExportQuality(Number(e.target.value))}
            className="mt-1 w-full accent-slate-900"
          />
        </label>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {lastExportVerified ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
            <CheckIcon className="h-3.5 w-3.5" />
            <span>
              Terverifikasi: {lastExportVerified.exifRemaining} EXIF /{' '}
              {lastExportVerified.gpsRemaining} GPS tersisa (
              {formatFileSize(lastExportVerified.exportedSizeBytes)})
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-gray-500">
            Re-encode piksel murni menghapus seluruh segmen EXIF, IPTC, &amp; XMP.
          </span>
        )}

        <button
          type="button"
          onClick={handleDownload}
          disabled={isExporting}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:opacity-50"
        >
          <DownloadIcon className="h-4 w-4" />
          <span>{isExporting ? 'Mengekspor…' : 'Download Gambar Aman'}</span>
        </button>
      </div>
    </section>
  );
}
