import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  computeWatermarkLayout,
  denormalizeBox,
  getWatermarkColorStyle,
  type ImageRedactionBrushOp,
  type ImageRedactionOp,
} from '../../engines/image/index.ts';
import {
  useImageStore,
  type ImageExportFormat,
} from '../../stores/useImageStore.ts';

export interface ImageCanvasHandle {
  exportCleanBlob: (format: ImageExportFormat, quality: number) => Promise<Blob>;
}

interface DraftBox {
  kind: 'BOX';
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

interface DraftBrush {
  kind: 'BRUSH';
  points: { xRatio: number; yRatio: number }[];
}

type DraftOp = DraftBox | DraftBrush;

function applyPixelateRegion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  blockSize: number,
): void {
  if (w < 2 || h < 2) {
    return;
  }
  const smallW = Math.max(1, Math.round(w / blockSize));
  const smallH = Math.max(1, Math.round(h / blockSize));

  const temp = document.createElement('canvas');
  temp.width = smallW;
  temp.height = smallH;
  const tctx = temp.getContext('2d');
  if (!tctx) {
    temp.width = 0;
    temp.height = 0;
    return;
  }

  try {
    tctx.drawImage(ctx.canvas, x, y, w, h, 0, 0, smallW, smallH);
    const prevSmoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(temp, 0, 0, smallW, smallH, x, y, w, h);
    ctx.imageSmoothingEnabled = prevSmoothing;
  } finally {
    temp.width = 0;
    temp.height = 0;
  }
}

function applyBlurRegion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  blurPx: number,
): void {
  if (w < 2 || h < 2) {
    return;
  }
  const pad = Math.ceil(blurPx * 2);
  const sx = Math.max(0, x - pad);
  const sy = Math.max(0, y - pad);
  const sw = Math.min(ctx.canvas.width - sx, w + pad * 2);
  const sh = Math.min(ctx.canvas.height - sy, h + pad * 2);

  const temp = document.createElement('canvas');
  temp.width = sw;
  temp.height = sh;
  const tctx = temp.getContext('2d');
  if (!tctx) {
    temp.width = 0;
    temp.height = 0;
    return;
  }

  try {
    const supportsCssFilter = typeof (tctx as { filter?: unknown }).filter === 'string';
    if (supportsCssFilter) {
      tctx.filter = `blur(${blurPx}px)`;
      tctx.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      tctx.filter = 'none';
    } else {
      // Fallback downscale-upscale blur if ctx.filter is unavailable
      const scaleW = Math.max(1, Math.round(sw / Math.max(4, blurPx)));
      const scaleH = Math.max(1, Math.round(sh / Math.max(4, blurPx)));
      const mini = document.createElement('canvas');
      mini.width = scaleW;
      mini.height = scaleH;
      const mctx = mini.getContext('2d');
      if (mctx) {
        mctx.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, scaleW, scaleH);
        tctx.drawImage(mini, 0, 0, scaleW, scaleH, 0, 0, sw, sh);
        mini.width = 0;
        mini.height = 0;
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(temp, x - sx, y - sy, w, h, x, y, w, h);
    ctx.restore();
  } finally {
    temp.width = 0;
    temp.height = 0;
  }
}

function getBrushBoundingBox(
  op: Pick<ImageRedactionBrushOp, 'points' | 'radiusRatio'>,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number; radiusPx: number } {
  const radiusPx = Math.max(6, Math.round(op.radiusRatio * Math.min(width, height)));
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (const pt of op.points) {
    const px = pt.xRatio * width;
    const py = pt.yRatio * height;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }

  const x = Math.max(0, Math.floor(minX - radiusPx));
  const y = Math.max(0, Math.floor(minY - radiusPx));
  const right = Math.min(width, Math.ceil(maxX + radiusPx));
  const bottom = Math.min(height, Math.ceil(maxY + radiusPx));
  return { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y), radiusPx };
}

function drawBrushClipPath(
  ctx: CanvasRenderingContext2D,
  points: readonly { xRatio: number; yRatio: number }[],
  width: number,
  height: number,
  radiusPx: number,
): void {
  ctx.beginPath();
  for (const pt of points) {
    const px = pt.xRatio * width;
    const py = pt.yRatio * height;
    ctx.moveTo(px + radiusPx, py);
    ctx.arc(px, py, radiusPx, 0, Math.PI * 2);
  }
}

function applyRedactionOp(
  ctx: CanvasRenderingContext2D,
  op: ImageRedactionOp,
  width: number,
  height: number,
): void {
  const blockSize = Math.max(8, Math.round(Math.min(width, height) * 0.018));
  const blurRadius = Math.max(10, Math.round(Math.min(width, height) * 0.022));

  if (op.kind === 'BOX') {
    const rect = denormalizeBox(op, width, height);
    if (op.effect === 'SOLID_BLACK') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    } else if (op.effect === 'PIXELATE') {
      applyPixelateRegion(ctx, rect.x, rect.y, rect.width, rect.height, blockSize);
    } else {
      applyBlurRegion(ctx, rect.x, rect.y, rect.width, rect.height, blurRadius);
    }
    return;
  }

  if (op.points.length === 0) {
    return;
  }

  const bounds = getBrushBoundingBox(op, width, height);

  if (op.effect === 'SOLID_BLACK') {
    ctx.save();
    ctx.fillStyle = '#0F172A';
    drawBrushClipPath(ctx, op.points, width, height, bounds.radiusPx);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Copy canvas snapshot before clipping brush mask to apply pixelate/blur inside strokes
  const scratch = document.createElement('canvas');
  scratch.width = bounds.w;
  scratch.height = bounds.h;
  const sctx = scratch.getContext('2d');
  if (!sctx) {
    scratch.width = 0;
    scratch.height = 0;
    return;
  }

  try {
    sctx.drawImage(
      ctx.canvas,
      bounds.x,
      bounds.y,
      bounds.w,
      bounds.h,
      0,
      0,
      bounds.w,
      bounds.h,
    );

    if (op.effect === 'PIXELATE') {
      applyPixelateRegion(sctx, 0, 0, bounds.w, bounds.h, blockSize);
    } else {
      applyBlurRegion(sctx, 0, 0, bounds.w, bounds.h, blurRadius);
    }

    ctx.save();
    drawBrushClipPath(ctx, op.points, width, height, bounds.radiusPx);
    ctx.clip();
    ctx.drawImage(scratch, bounds.x, bounds.y);
    ctx.restore();
  } finally {
    scratch.width = 0;
    scratch.height = 0;
  }
}

export const ImageCanvas = forwardRef<ImageCanvasHandle>(function ImageCanvas(_props, ref) {
  const imageBitmap = useImageStore((s) => s.imageBitmap);
  const dimensions = useImageStore((s) => s.dimensions);
  const watermark = useImageStore((s) => s.watermark);
  const redactions = useImageStore((s) => s.redactions);
  const activeTool = useImageStore((s) => s.activeTool);
  const activeEffect = useImageStore((s) => s.activeEffect);
  const brushSizeRatio = useImageStore((s) => s.brushSizeRatio);
  const exportFormat = useImageStore((s) => s.exportFormat);
  const exportQuality = useImageStore((s) => s.exportQuality);
  const wipeVersion = useImageStore((s) => s.wipeVersion);

  const pushRedaction = useImageStore((s) => s.pushRedaction);
  const setEstimatedSizeBytes = useImageStore((s) => s.setEstimatedSizeBytes);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{ xRatio: number; yRatio: number } | null>(null);
  const [draftOp, setDraftOp] = useState<DraftOp | null>(null);

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    if (!imageBitmap || !dimensions || dimensions.width <= 0 || dimensions.height <= 0) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }

    const { width, height } = dimensions;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(imageBitmap, 0, 0, width, height);

    // Apply committed redactions
    for (const op of redactions) {
      applyRedactionOp(ctx, op, width, height);
    }

    // Apply live draft stroke/box while dragging
    if (draftOp) {
      if (draftOp.kind === 'BOX') {
        applyRedactionOp(
          ctx,
          {
            id: 'draft',
            effect: activeEffect,
            ...draftOp,
          },
          width,
          height,
        );
        const rect = denormalizeBox(draftOp, width, height);
        ctx.save();
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = Math.max(2, Math.round(width * 0.0025));
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
      } else if (draftOp.points.length > 0) {
        applyRedactionOp(
          ctx,
          {
            id: 'draft',
            kind: 'BRUSH',
            effect: activeEffect,
            radiusRatio: brushSizeRatio,
            points: draftOp.points,
          },
          width,
          height,
        );
      }
    }

    // Compute and draw anti-crop watermark overlay
    const basePlan = computeWatermarkLayout(width, height, watermark);
    ctx.save();
    ctx.font = `700 ${basePlan.fontSizePx}px system-ui, -apple-system, sans-serif`;
    const measuredWidth = ctx.measureText(basePlan.label).width;
    ctx.restore();

    const plan = computeWatermarkLayout(width, height, watermark, measuredWidth);
    const colorStyle = getWatermarkColorStyle(watermark.colorMode, watermark.opacity);

    if (plan.borderRect) {
      ctx.save();
      ctx.strokeStyle = colorStyle.fillStyle;
      ctx.lineWidth = plan.borderRect.lineWidth;
      ctx.strokeRect(
        plan.borderRect.x,
        plan.borderRect.y,
        plan.borderRect.width,
        plan.borderRect.height,
      );
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    for (const item of plan.items) {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.angleRad);
      ctx.font = `${item.isPrimaryStamp ? '800' : '700'} ${item.fontSizePx}px system-ui, -apple-system, sans-serif`;

      if (colorStyle.strokeStyle && colorStyle.lineWidthRatio > 0) {
        ctx.strokeStyle = colorStyle.strokeStyle;
        ctx.lineWidth = Math.max(1.5, item.fontSizePx * colorStyle.lineWidthRatio);
        ctx.strokeText(item.text, 0, 0);
      }
      ctx.fillStyle = colorStyle.fillStyle;
      ctx.fillText(item.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }, [
    activeEffect,
    brushSizeRatio,
    dimensions,
    draftOp,
    imageBitmap,
    redactions,
    watermark,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  // Reset canvas buffer on wipeVersion change or unmount
  useEffect(() => {
    return () => {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [wipeVersion]);

  // Real-time debounced file size estimation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageBitmap || !dimensions) {
      setEstimatedSizeBytes(null);
      return;
    }

    const timer = setTimeout(() => {
      const target = canvasRef.current;
      if (!target || target.width === 0 || target.height === 0) {
        return;
      }
      target.toBlob(
        (blob) => {
          setEstimatedSizeBytes(blob ? blob.size : null);
        },
        exportFormat,
        exportFormat === 'image/png' ? undefined : exportQuality,
      );
    }, 220);

    return () => clearTimeout(timer);
  }, [
    dimensions,
    exportFormat,
    exportQuality,
    imageBitmap,
    redactions,
    setEstimatedSizeBytes,
    watermark,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      exportCleanBlob: (format: ImageExportFormat, quality: number) =>
        new Promise<Blob>((resolve, reject) => {
          const canvas = canvasRef.current;
          if (!canvas || canvas.width === 0 || canvas.height === 0) {
            reject(new Error('Tidak ada gambar aktif untuk diekspor.'));
            return;
          }
          renderCanvas();
          canvas.toBlob(
            (blob) => {
              if (blob) {
                resolve(blob);
              } else {
                reject(new Error('Gagal mengenkode gambar dari kanvas.'));
              }
            },
            format,
            format === 'image/png' ? undefined : quality,
          );
        }),
    }),
    [renderCanvas],
  );

  const getRelativePoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { xRatio: 0, yRatio: 0 };
    }
    const rect = canvas.getBoundingClientRect();
    const xRatio = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    const yRatio = Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(1, rect.height)));
    return { xRatio, yRatio };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'NONE' || !imageBitmap) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pt = getRelativePoint(event);
    dragStartRef.current = pt;

    if (activeTool === 'BOX') {
      setDraftOp({
        kind: 'BOX',
        xRatio: pt.xRatio,
        yRatio: pt.yRatio,
        widthRatio: 0,
        heightRatio: 0,
      });
    } else {
      setDraftOp({
        kind: 'BRUSH',
        points: [pt],
      });
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current || activeTool === 'NONE') {
      return;
    }
    const pt = getRelativePoint(event);
    if (activeTool === 'BOX') {
      const start = dragStartRef.current;
      setDraftOp({
        kind: 'BOX',
        xRatio: Math.min(start.xRatio, pt.xRatio),
        yRatio: Math.min(start.yRatio, pt.yRatio),
        widthRatio: Math.abs(pt.xRatio - start.xRatio),
        heightRatio: Math.abs(pt.yRatio - start.yRatio),
      });
    } else {
      setDraftOp((prev) => {
        if (!prev || prev.kind !== 'BRUSH') {
          return prev;
        }
        const last = prev.points[prev.points.length - 1];
        if (last && Math.hypot(pt.xRatio - last.xRatio, pt.yRatio - last.yRatio) < 0.004) {
          return prev;
        }
        return {
          kind: 'BRUSH',
          points: [...prev.points, pt],
        };
      });
    }
  };

  const commitDraft = () => {
    if (!dragStartRef.current || !draftOp) {
      dragStartRef.current = null;
      setDraftOp(null);
      return;
    }

    if (draftOp.kind === 'BOX') {
      if (draftOp.widthRatio >= 0.008 && draftOp.heightRatio >= 0.008) {
        pushRedaction({
          id: `box-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'BOX',
          effect: activeEffect,
          xRatio: draftOp.xRatio,
          yRatio: draftOp.yRatio,
          widthRatio: draftOp.widthRatio,
          heightRatio: draftOp.heightRatio,
        });
      }
    } else if (draftOp.points.length > 0) {
      pushRedaction({
        id: `brush-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'BRUSH',
        effect: activeEffect,
        radiusRatio: brushSizeRatio,
        points: draftOp.points,
      });
    }

    dragStartRef.current = null;
    setDraftOp(null);
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg bg-[repeating-conic-gradient(#f3f4f6_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={commitDraft}
        onPointerCancel={commitDraft}
        style={{ touchAction: activeTool === 'NONE' ? 'auto' : 'none' }}
        className={`max-h-full max-w-full rounded shadow-sm ${
          activeTool === 'NONE' ? 'cursor-default' : 'cursor-crosshair'
        }`}
      />
    </div>
  );
});
