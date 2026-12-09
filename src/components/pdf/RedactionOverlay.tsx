import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { usePdfStore } from '../../stores/usePdfStore.ts';
import type { RedactionBox } from '../../types/airlock.ts';
import { XIcon } from '../shared/Icons.tsx';

interface RedactionOverlayProps {
  pageNumber: number;
}

interface DraftBox {
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

const SOURCE_LABELS: Record<RedactionBox['source'], string> = {
  MANUAL: 'Manual',
  SEARCH: 'Search',
  AUTO_PII: 'Auto PII',
};

export function RedactionOverlay({ pageNumber }: RedactionOverlayProps) {
  const redactionBoxes = usePdfStore((s) => s.redactionBoxes);
  const addRedactionBox = usePdfStore((s) => s.addRedactionBox);
  const removeRedactionBox = usePdfStore((s) => s.removeRedactionBox);

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ xRatio: number; yRatio: number } | null>(null);
  const [draftBox, setDraftBox] = useState<DraftBox | null>(null);

  const pageBoxes = redactionBoxes.filter((b) => b.pageNumber === pageNumber);

  const getRatioPoint = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = overlayRef.current;
    if (!el) {
      return { xRatio: 0, yRatio: 0 };
    }
    const rect = el.getBoundingClientRect();
    return {
      xRatio: Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width))),
      yRatio: Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pt = getRatioPoint(event);
    dragStartRef.current = pt;
    setDraftBox({
      xRatio: pt.xRatio,
      yRatio: pt.yRatio,
      widthRatio: 0,
      heightRatio: 0,
    });
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) {
      return;
    }
    const pt = getRatioPoint(event);
    const start = dragStartRef.current;
    setDraftBox({
      xRatio: Math.min(start.xRatio, pt.xRatio),
      yRatio: Math.min(start.yRatio, pt.yRatio),
      widthRatio: Math.abs(pt.xRatio - start.xRatio),
      heightRatio: Math.abs(pt.yRatio - start.yRatio),
    });
  };

  const commitDraft = () => {
    if (dragStartRef.current && draftBox) {
      if (draftBox.widthRatio >= 0.01 && draftBox.heightRatio >= 0.008) {
        addRedactionBox({
          id: `manual-p${pageNumber}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber,
          xRatio: draftBox.xRatio,
          yRatio: draftBox.yRatio,
          widthRatio: draftBox.widthRatio,
          heightRatio: draftBox.heightRatio,
          source: 'MANUAL',
        });
      }
    }
    dragStartRef.current = null;
    setDraftBox(null);
  };

  return (
    <div
      ref={overlayRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={commitDraft}
      onPointerCancel={commitDraft}
      style={{ touchAction: 'none' }}
      title="Tarik kotak untuk menandai area redaksi permanen"
      className="absolute inset-0 cursor-crosshair select-none"
    >
      {pageBoxes.map((box) => (
        <div
          key={box.id}
          style={{
            left: `${box.xRatio * 100}%`,
            top: `${box.yRatio * 100}%`,
            width: `${box.widthRatio * 100}%`,
            height: `${box.heightRatio * 100}%`,
          }}
          className="group absolute border-2 border-red-600 bg-slate-950/85 shadow-xs"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              removeRedactionBox(box.id);
            }}
            aria-label={`Hapus kotak redaksi (${SOURCE_LABELS[box.source]})`}
            className="absolute -right-2 -top-2 hidden h-4 w-4 items-center justify-center rounded-full bg-red-600 text-white shadow-xs group-hover:flex"
          >
            <XIcon className="h-2.5 w-2.5" />
          </button>
          <span className="pointer-events-none hidden px-1 font-mono text-[9px] text-red-200 group-hover:inline">
            {SOURCE_LABELS[box.source]}
          </span>
        </div>
      ))}

      {draftBox && (
        <div
          style={{
            left: `${draftBox.xRatio * 100}%`,
            top: `${draftBox.yRatio * 100}%`,
            width: `${draftBox.widthRatio * 100}%`,
            height: `${draftBox.heightRatio * 100}%`,
          }}
          className="pointer-events-none absolute border-2 border-dashed border-red-500 bg-red-500/25"
        />
      )}
    </div>
  );
}
