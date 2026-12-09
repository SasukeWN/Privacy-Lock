import type { RedactionEffect } from '../../engines/image/index.ts';
import { useImageStore, type ImageToolMode } from '../../stores/useImageStore.ts';
import { RotateCcwIcon } from '../shared/Icons.tsx';
import { BoxSelectIcon, BrushIcon, RedoIcon, UndoIcon } from './WatermarkIcons.tsx';

const TOOLS: readonly { id: ImageToolMode; label: string }[] = [
  { id: 'NONE', label: 'Geser / Lihat' },
  { id: 'BOX', label: 'Kotak Sensor' },
  { id: 'BRUSH', label: 'Kuas Sensor' },
];

const EFFECTS: readonly { id: RedactionEffect; label: string }[] = [
  { id: 'BLUR', label: 'Gaussian Blur' },
  { id: 'PIXELATE', label: 'Pixelate' },
  { id: 'SOLID_BLACK', label: 'Solid Black' },
];

export function BrushToolbar() {
  const activeTool = useImageStore((s) => s.activeTool);
  const activeEffect = useImageStore((s) => s.activeEffect);
  const brushSizeRatio = useImageStore((s) => s.brushSizeRatio);
  const redactions = useImageStore((s) => s.redactions);
  const undoStack = useImageStore((s) => s.undoStack);
  const redoStack = useImageStore((s) => s.redoStack);

  const setActiveTool = useImageStore((s) => s.setActiveTool);
  const setActiveEffect = useImageStore((s) => s.setActiveEffect);
  const setBrushSizeRatio = useImageStore((s) => s.setBrushSizeRatio);
  const undoRedaction = useImageStore((s) => s.undoRedaction);
  const redoRedaction = useImageStore((s) => s.redoRedaction);
  const resetRedactions = useImageStore((s) => s.resetRedactions);

  return (
    <section className="airlock-card rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
          Sensor Selektif (Tanda Tangan / Wajah / QR)
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={undoRedaction}
            disabled={undoStack.length === 0}
            title="Undo (maks 20 langkah)"
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-[11px] font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <UndoIcon className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={redoRedaction}
            disabled={redoStack.length === 0}
            title="Redo"
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-[11px] font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <RedoIcon className="h-3.5 w-3.5" />
            <span>Redo</span>
          </button>
          <button
            type="button"
            onClick={resetRedactions}
            disabled={redactions.length === 0}
            title="Reset seluruh sensor"
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100 disabled:opacity-40"
          >
            <RotateCcwIcon className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Tool Mode */}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {TOOLS.map((tool) => {
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveTool(tool.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-gray-200 bg-[#FAFAFA] text-gray-700 hover:bg-gray-100'
              }`}
            >
              {tool.id === 'BOX' && <BoxSelectIcon className="h-3.5 w-3.5" />}
              {tool.id === 'BRUSH' && <BrushIcon className="h-3.5 w-3.5" />}
              <span>{tool.label}</span>
            </button>
          );
        })}
      </div>

      {/* Effect & Brush Size */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {EFFECTS.map((effect) => (
            <button
              key={effect.id}
              type="button"
              onClick={() => setActiveEffect(effect.id)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                activeEffect === effect.id
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {effect.label}
            </button>
          ))}
        </div>

        {activeTool === 'BRUSH' && (
          <label className="flex items-center gap-2 text-[11px] font-medium text-gray-600">
            <span>Ukuran Kuas</span>
            <input
              type="range"
              min={0.015}
              max={0.09}
              step={0.005}
              value={brushSizeRatio}
              onChange={(e) => setBrushSizeRatio(Number(e.target.value))}
              className="w-24 accent-slate-900"
            />
          </label>
        )}
      </div>
    </section>
  );
}
