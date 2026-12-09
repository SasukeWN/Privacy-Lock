import { useImageStore } from '../../stores/useImageStore.ts';
import { CheckIcon, ShieldLockIcon } from '../shared/Icons.tsx';

export function ExifInspector() {
  const metadataReport = useImageStore((s) => s.metadataReport);
  const lastExportVerified = useImageStore((s) => s.lastExportVerified);
  const isDemoImage = useImageStore((s) => s.isDemoImage);

  if (!metadataReport) {
    return null;
  }

  return (
    <section className="airlock-card rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
            Inspektor EXIF &amp; Metadata Scrubber
          </h3>
          {isDemoImage && (
            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
              Simulasi Demo
            </span>
          )}
        </div>

        {lastExportVerified ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            <CheckIcon className="h-3 w-3" />
            <span>
              Metadata Dibersihkan: {lastExportVerified.exifRemaining} EXIF /{' '}
              {lastExportVerified.gpsRemaining} GPS tersisa
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
            <ShieldLockIcon className="h-3 w-3" />
            <span>Akan dibersihkan 100% saat ekspor</span>
          </span>
        )}
      </div>

      {metadataReport.fields.length === 0 ? (
        <p className="mt-2.5 rounded-lg border border-gray-100 bg-[#FAFAFA] px-3 py-2 text-xs text-gray-600">
          Tidak ditemukan tag EXIF / GPS pada file gambar asli. Ekspor kanvas tetap memastikan 0 metadata tersisa.
        </p>
      ) : (
        <div className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-200 bg-[#FAFAFA]">
          {metadataReport.fields.map((field) => (
            <div
              key={field.key}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
            >
              <div>
                <span className="font-semibold text-gray-800">{field.label}</span>
                <p className="font-mono text-[11px] text-gray-600">{field.beforeValue}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                    field.severity === 'HIGH'
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : field.severity === 'MEDIUM'
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-gray-200 bg-white text-gray-600'
                  }`}
                >
                  {field.severity === 'HIGH' ? 'Risiko Tinggi' : 'Terdeteksi'}
                </span>
                <span className="font-mono text-[11px] font-semibold text-emerald-700">
                  → {field.afterValue}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
