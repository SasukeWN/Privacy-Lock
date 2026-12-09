import exifr from 'exifr';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { generateSyntheticKtpDemo } from '../../demos/ktpDemo.ts';
import {
  calculateSafeCanvasDimensions,
  formatMetadataReport,
} from '../../engines/image/index.ts';
import { useImageStore } from '../../stores/useImageStore.ts';
import { AlertTriangleIcon, SparklesIcon } from '../shared/Icons.tsx';
import type { ToastVariant } from '../shared/Toast.tsx';
import { UploadImageIcon } from './WatermarkIcons.tsx';

interface ImageUploaderProps {
  onToast: (text: string, variant?: ToastVariant) => void;
  compact?: boolean;
}

const ACCEPTED_MIME_RE = /^image\/(jpeg|jpg|png|webp|heic|heif)$/i;
const ACCEPTED_EXT_RE = /\.(jpe?g|png|webp|heic|heif)$/i;

async function decodeImageBitmapSafe(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(blob);
  }
}

export function ImageUploader({ onToast, compact = false }: ImageUploaderProps) {
  const setLoadedImage = useImageStore((s) => s.setLoadedImage);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [heicWarning, setHeicWarning] = useState<string | null>(null);

  const processBlob = useCallback(
    async (
      blob: Blob,
      fileName: string,
      options?: { demoExif?: Record<string, unknown>; isDemoImage?: boolean },
    ) => {
      setIsLoading(true);
      setHeicWarning(null);
      let objectUrl: string | null = null;
      try {
        const isHeic =
          /heic|heif/i.test(blob.type) || /\.(heic|heif)$/i.test(fileName);

        let rawExif: Record<string, unknown> | null = options?.demoExif ?? null;
        if (!rawExif) {
          try {
            const parsed = await exifr.parse(blob, {
              gps: true,
              tiff: true,
              exif: true,
            });
            rawExif = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
          } catch {
            rawExif = null;
          }
        }

        let bitmap: ImageBitmap;
        try {
          bitmap = await decodeImageBitmapSafe(blob);
        } catch {
          if (isHeic) {
            setHeicWarning(
              'Browser ini belum mendukung decoding format HEIC/HEIF secara native. Silakan konversi atau ambil foto dalam format JPEG/PNG/WebP.',
            );
          } else {
            onToast('Gagal membaca file gambar. Pastikan file tidak rusak.', 'crimson');
          }
          return;
        }

        const safeDims = calculateSafeCanvasDimensions(bitmap.width, bitmap.height);
        objectUrl = URL.createObjectURL(blob);
        const metadataReport = formatMetadataReport(rawExif);

        setLoadedImage({
          fileName,
          originalSizeBytes: blob.size,
          sourceObjectUrl: objectUrl,
          imageBitmap: bitmap,
          dimensions: safeDims,
          metadataReport,
          isDemoImage: Boolean(options?.isDemoImage),
        });
        objectUrl = null; // Ownership transferred to store

        if (safeDims.wasDownscaled) {
          onToast(
            `Foto beresolusi tinggi (${safeDims.originalWidth}×${safeDims.originalHeight}px) di-downscale otomatis ke ${safeDims.width}×${safeDims.height}px agar aman di memori browser.`,
            'slate',
          );
        } else if (options?.isDemoImage) {
          onToast('Demo KTP sintetis dimuat beserta simulasi metadata EXIF/GPS.', 'slate');
        } else {
          onToast(
            `Gambar "${fileName}" dimuat lokal (${metadataReport.totalTagsFound} tag EXIF terdeteksi).`,
            'emerald',
          );
        }
      } finally {
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        setIsLoading(false);
      }
    },
    [onToast, setLoadedImage],
  );

  const handleFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) {
        return;
      }
      if (!ACCEPTED_MIME_RE.test(file.type) && !ACCEPTED_EXT_RE.test(file.name)) {
        onToast('Format belum didukung. Gunakan JPEG, PNG, WebP, atau HEIC.', 'crimson');
        return;
      }
      void processBlob(file, file.name);
    },
    [onToast, processBlob],
  );

  // Global clipboard paste support (Ctrl/Cmd + V) while Module B is mounted
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) {
        return;
      }
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            const ext = file.type.split('/')[1] || 'png';
            void processBlob(file, file.name || `clipboard-image.${ext}`);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [processBlob]);

  const handleTryDemo = async () => {
    setIsLoading(true);
    try {
      const demo = await generateSyntheticKtpDemo();
      await processBlob(demo.blob, demo.fileName, {
        demoExif: demo.demoExif,
        isDemoImage: true,
      });
    } catch {
      onToast('Gagal membuat gambar demo KTP sintetis.', 'crimson');
      setIsLoading(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    handleFile(file);
  };

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
        >
          <UploadImageIcon className="h-3.5 w-3.5" />
          <span>Ganti Gambar</span>
        </button>
        <button
          type="button"
          onClick={handleTryDemo}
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
    <div className="space-y-3">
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
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-md ring-4 ring-slate-900/5">
            <UploadImageIcon className="h-7 w-7" />
          </div>

          <h2 className="mt-5 text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            KTP &amp; Image Watermark Studio
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            Tarik &amp; lepas foto KTP/dokumen ke sini, tempel langsung dengan{' '}
            <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
              Ctrl+V
            </kbd>
            , atau pilih dari perangkat. 100% diproses di browser tanpa unggah server.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-600">
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 shadow-2xs">
              Anti-Crop Tiled Grid
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 shadow-2xs">
              Kuas Blur &amp; Pixelate
            </span>
            <span className="rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-emerald-800 shadow-2xs">
              0 EXIF &amp; 0 GPS Tersisa
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4.5 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50"
            >
              <UploadImageIcon className="h-4 w-4" />
              <span>{isLoading ? 'Memproses…' : 'Pilih Foto (JPEG / PNG / WebP)'}</span>
            </button>

            <button
              type="button"
              onClick={handleTryDemo}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-200/90 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 shadow-2xs transition-colors hover:bg-amber-100 disabled:opacity-50"
            >
              <SparklesIcon className="h-4 w-4 text-amber-700" />
              <span>Try Demo (KTP Sintetis)</span>
            </button>
          </div>

          <p className="mt-5 text-[11px] text-slate-400">
            Otomatis menjaga orientasi kamera HP &amp; menormalkan resolusi besar agar aman di Safari iOS.
          </p>
        </div>
      </div>

      {heicWarning && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>{heicWarning}</span>
        </div>
      )}
    </div>
  );
}
