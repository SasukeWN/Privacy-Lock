import { formatFileSize } from '../../engines/image/index.ts';
import type { PdfSanitizationReport } from '../../types/airlock.ts';
import { CheckIcon, ShieldLockIcon, XIcon } from '../shared/Icons.tsx';
import { DownloadPdfIcon } from './PdfIcons.tsx';

interface AuditModalProps {
  report: PdfSanitizationReport | null;
  downloadUrl: string | null;
  onClose: () => void;
}

export function AuditModal({ report, downloadUrl, onClose }: AuditModalProps) {
  if (!report || !downloadUrl) {
    return null;
  }

  const baseName = report.originalFileName.replace(/\.pdf$/i, '') || 'dokumen';
  const outFileName = `${baseName}-redacted-clean.pdf`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-audit-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldLockIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 id="pdf-audit-modal-title" className="text-sm font-bold text-gray-900">
                Laporan Audit Sanitasi PDF
              </h2>
              <p className="text-xs text-gray-500">
                True Destructive Redaction selesai secara lokal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup laporan audit"
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-[#FAFAFA] text-xs">
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-gray-600">Area Redaksi Permanen</span>
            <span className="font-mono font-semibold text-gray-900">
              {report.redactionCount} kotak
            </span>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-gray-600">Halaman Di-Flatten (Teks Dihancurkan)</span>
            <span className="font-mono font-semibold text-emerald-700">
              {report.flattenedPages.length > 0
                ? `Hal. ${report.flattenedPages.join(', ')} (${report.flattenedPages.length}/${report.totalPages})`
                : `0/${report.totalPages} (hanya sanitasi metadata)`}
            </span>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-gray-600">Stream Metadata XMP</span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700">
              <CheckIcon className="h-3.5 w-3.5" />
              {report.xmpRemoved ? 'Dihapus Permanen' : 'Tidak Ada (Bersih)'}
            </span>
          </div>

          <div className="px-3.5 py-2.5">
            <div className="flex items-center justify-between">
              <span className="text-gray-600">Info Dictionary Dihapus</span>
              <span className="font-mono font-semibold text-gray-900">
                {report.strippedMetadataKeys.length} field
              </span>
            </div>
            {report.strippedMetadataKeys.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {report.strippedMetadataKeys.map((key) => (
                  <span
                    key={key}
                    className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-800"
                  >
                    {key}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-gray-600">Perbandingan Ukuran File</span>
            <span className="font-mono font-semibold text-gray-900">
              {formatFileSize(report.originalSizeBytes)} →{' '}
              {formatFileSize(report.sanitizedSizeBytes)}
            </span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Tutup
          </button>
          <a
            href={downloadUrl}
            download={outFileName}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
          >
            <DownloadPdfIcon className="h-4 w-4" />
            <span>Unduh PDF Aman</span>
          </a>
        </div>
      </div>
    </div>
  );
}
