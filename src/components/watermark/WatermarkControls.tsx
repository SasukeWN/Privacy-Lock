import { formatIndonesianDate } from '../../engines/image/index.ts';
import { useImageStore } from '../../stores/useImageStore.ts';
import type { WatermarkConfig } from '../../types/airlock.ts';

const QUICK_TEMPLATES: readonly string[] = [
  'VERIFIKASI LAMARAN KERJA',
  'VERIFIKASI SEWA / KOS',
  'VERIFIKASI PERBANKAN',
];

const COLOR_MODES: readonly {
  id: WatermarkConfig['colorMode'];
  label: string;
  swatchClass: string;
}[] = [
  { id: 'DUAL_STROKE', label: 'Auto Dual-Stroke', swatchClass: 'bg-white border-slate-900' },
  { id: 'DARK', label: 'Dark', swatchClass: 'bg-slate-900 border-slate-900' },
  { id: 'LIGHT', label: 'Light', swatchClass: 'bg-white border-gray-300' },
  { id: 'CRIMSON', label: 'Crimson', swatchClass: 'bg-red-600 border-red-700' },
];

export function WatermarkControls() {
  const watermark = useImageStore((s) => s.watermark);
  const updateWatermark = useImageStore((s) => s.updateWatermark);

  const todayFormatted = formatIndonesianDate();

  return (
    <section className="airlock-card rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
          Watermark Anti-Crop
        </h3>
        <span className="font-mono text-[11px] text-gray-500">
          {watermark.pattern === 'TILED_DIAGONAL' ? 'Tiled Grid' : 'Center Stamp'}
        </span>
      </div>

      {/* Quick Templates */}
      <div className="mt-3">
        <span className="block text-[11px] font-medium text-gray-500">
          Template Cepat Keperluan (Indonesia)
        </span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {QUICK_TEMPLATES.map((tpl) => {
            const selected = watermark.text === tpl;
            return (
              <button
                key={tpl}
                type="button"
                onClick={() => updateWatermark({ text: tpl })}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  selected
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-gray-200 bg-[#FAFAFA] text-gray-700 hover:bg-gray-100'
                }`}
              >
                {tpl}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Text & Auto Date */}
      <div className="mt-3 space-y-2">
        <label className="block">
          <span className="block text-[11px] font-medium text-gray-500">Teks Watermark Kustom</span>
          <input
            type="text"
            value={watermark.text}
            onChange={(e) => updateWatermark({ text: e.target.value })}
            placeholder="Misal: VERIFIKASI LAYANAN FINTECH"
            className="mt-1 w-full rounded-lg border border-gray-200 bg-[#FAFAFA] px-3 py-1.5 text-xs font-medium text-gray-900 focus:border-slate-400 focus:bg-white focus:outline-none"
          />
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700">
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              checked={watermark.includeDate}
              onChange={(e) => updateWatermark({ includeDate: e.target.checked })}
              className="peer sr-only"
            />
            <span className="h-5 w-9 rounded-full bg-slate-200 transition-colors peer-checked:bg-slate-900 peer-focus-visible:ring-2 peer-focus-visible:ring-slate-900/30" />
            <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-4" />
          </span>
          <span>
            Sematkan tanggal hari ini otomatis (
            <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">{todayFormatted}</code>)
          </span>
        </label>
      </div>

      {/* Pattern Mode */}
      <div className="mt-4">
        <span className="block text-[11px] font-medium text-gray-500">Mode Pola Anti-Crop</span>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => updateWatermark({ pattern: 'TILED_DIAGONAL' })}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              watermark.pattern === 'TILED_DIAGONAL'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-gray-200 bg-[#FAFAFA] text-gray-700 hover:bg-gray-100'
            }`}
          >
            Tiled Diagonal Grid
          </button>
          <button
            type="button"
            onClick={() => updateWatermark({ pattern: 'CENTER_STAMP' })}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              watermark.pattern === 'CENTER_STAMP'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-gray-200 bg-[#FAFAFA] text-gray-700 hover:bg-gray-100'
            }`}
          >
            Center Stamp + Latar
          </button>
        </div>
      </div>

      {/* Precision Visual Sliders */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block text-xs">
          <div className="flex justify-between text-[11px] font-medium text-gray-600">
            <span>Opacity</span>
            <span className="font-mono">{Math.round(watermark.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={0.7}
            step={0.02}
            value={watermark.opacity}
            onChange={(e) => updateWatermark({ opacity: Number(e.target.value) })}
            className="mt-1 w-full accent-slate-900"
          />
        </label>

        <label className="block text-xs">
          <div className="flex justify-between text-[11px] font-medium text-gray-600">
            <span>Ukuran Font</span>
            <span className="font-mono">{watermark.fontSize}px</span>
          </div>
          <input
            type="range"
            min={14}
            max={56}
            step={1}
            value={watermark.fontSize}
            onChange={(e) => updateWatermark({ fontSize: Number(e.target.value) })}
            className="mt-1 w-full accent-slate-900"
          />
        </label>

        <label className="block text-xs">
          <div className="flex justify-between text-[11px] font-medium text-gray-600">
            <span>Kepadatan (Density)</span>
            <span className="font-mono">{watermark.density} / 5</span>
          </div>
          <input
            type="range"
            min={1}
            max={5}
            step={1}
            value={watermark.density}
            onChange={(e) => updateWatermark({ density: Number(e.target.value) })}
            className="mt-1 w-full accent-slate-900"
          />
        </label>

        <label className="block text-xs">
          <div className="flex justify-between text-[11px] font-medium text-gray-600">
            <span>Sudut Rotasi</span>
            <span className="font-mono">{watermark.angleDeg}°</span>
          </div>
          <input
            type="range"
            min={-60}
            max={60}
            step={1}
            value={watermark.angleDeg}
            onChange={(e) => updateWatermark({ angleDeg: Number(e.target.value) })}
            className="mt-1 w-full accent-slate-900"
          />
        </label>
      </div>

      {/* Color Mode */}
      <div className="mt-4">
        <span className="block text-[11px] font-medium text-gray-500">Mode Warna Teks</span>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {COLOR_MODES.map((mode) => {
            const active = watermark.colorMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => updateWatermark({ colorMode: mode.id })}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-gray-200 bg-[#FAFAFA] text-gray-700 hover:bg-gray-100'
                }`}
              >
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full border ${mode.swatchClass}`} />
                <span className="truncate">{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
