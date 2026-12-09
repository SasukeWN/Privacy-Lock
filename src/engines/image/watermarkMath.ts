import type { WatermarkConfig } from '../../types/airlock.ts';

export interface SafeDimensionsResult {
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  scale: number;
  wasDownscaled: boolean;
}

export interface WatermarkStampItem {
  x: number;
  y: number;
  text: string;
  fontSizePx: number;
  angleRad: number;
  isPrimaryStamp: boolean;
}

export interface WatermarkLayoutPlan {
  label: string;
  angleRad: number;
  fontSizePx: number;
  items: WatermarkStampItem[];
  borderRect?: {
    x: number;
    y: number;
    width: number;
    height: number;
    lineWidth: number;
  };
}

export interface WatermarkColorStyle {
  fillStyle: string;
  strokeStyle: string | null;
  lineWidthRatio: number;
}

export type RedactionEffect = 'SOLID_BLACK' | 'PIXELATE' | 'BLUR';

export interface ImageRedactionBoxOp {
  id: string;
  kind: 'BOX';
  effect: RedactionEffect;
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

export interface ImageRedactionBrushOp {
  id: string;
  kind: 'BRUSH';
  effect: RedactionEffect;
  radiusRatio: number;
  points: readonly { xRatio: number; yRatio: number }[];
}

export type ImageRedactionOp = ImageRedactionBoxOp | ImageRedactionBrushOp;

const INDONESIAN_MONTHS: readonly string[] = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MEI',
  'JUN',
  'JUL',
  'AGU',
  'SEP',
  'OKT',
  'NOV',
  'DES',
];

/**
 * Downscales oversized smartphone photos (e.g., 48 MP) proportionally so the
 * longest side stays <= 3840px and total pixels stay <= 16.7 MP (Safari iOS limit).
 */
export function calculateSafeCanvasDimensions(
  originalWidth: number,
  originalHeight: number,
  maxSide = 3840,
  maxPixels = 16_777_216,
): SafeDimensionsResult {
  if (originalWidth <= 0 || originalHeight <= 0) {
    return {
      width: 0,
      height: 0,
      originalWidth,
      originalHeight,
      scale: 1,
      wasDownscaled: false,
    };
  }

  const longest = Math.max(originalWidth, originalHeight);
  const sideScale = longest > maxSide ? maxSide / longest : 1;
  const totalPixels = originalWidth * originalHeight;
  const pixelScale = totalPixels > maxPixels ? Math.sqrt(maxPixels / totalPixels) : 1;
  const scale = Math.min(1, sideScale, pixelScale);

  if (scale >= 1) {
    return {
      width: Math.round(originalWidth),
      height: Math.round(originalHeight),
      originalWidth,
      originalHeight,
      scale: 1,
      wasDownscaled: false,
    };
  }

  return {
    width: Math.max(1, Math.floor(originalWidth * scale)),
    height: Math.max(1, Math.floor(originalHeight * scale)),
    originalWidth,
    originalHeight,
    scale,
    wasDownscaled: true,
  };
}

export function formatIndonesianDate(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = INDONESIAN_MONTHS[date.getMonth()] ?? 'JAN';
  const yyyy = date.getFullYear();
  return `${dd} ${mmm} ${yyyy}`;
}

export function buildWatermarkLabel(
  text: string,
  includeDate: boolean,
  date: Date = new Date(),
): string {
  const clean = text.trim() || 'DOKUMEN PRIBADI';
  return includeDate ? `${clean} • ${formatIndonesianDate(date)}` : clean;
}

export function computeScaledFontSizePx(imageWidth: number, relativeFontSize: number): number {
  const safeWidth = Math.max(100, imageWidth);
  const clampedFont = Math.max(10, Math.min(96, relativeFontSize));
  return Math.max(12, Math.round((clampedFont * safeWidth) / 1000));
}

export function getWatermarkColorStyle(
  colorMode: WatermarkConfig['colorMode'],
  opacity: number,
): WatermarkColorStyle {
  const alpha = Math.max(0.1, Math.min(0.7, opacity));
  switch (colorMode) {
    case 'DUAL_STROKE':
      return {
        fillStyle: `rgba(255, 255, 255, ${alpha})`,
        strokeStyle: `rgba(15, 23, 42, ${Math.min(0.9, alpha * 1.15)})`,
        lineWidthRatio: 0.11,
      };
    case 'DARK':
      return {
        fillStyle: `rgba(15, 23, 42, ${alpha})`,
        strokeStyle: null,
        lineWidthRatio: 0,
      };
    case 'LIGHT':
      return {
        fillStyle: `rgba(255, 255, 255, ${alpha})`,
        strokeStyle: null,
        lineWidthRatio: 0,
      };
    case 'CRIMSON':
      return {
        fillStyle: `rgba(220, 38, 38, ${alpha})`,
        strokeStyle: `rgba(255, 255, 255, ${Math.min(0.75, alpha * 0.85)})`,
        lineWidthRatio: 0.06,
      };
  }
}

/**
 * Computes anti-crop watermark positions in canvas coordinates for either
 * TILED_DIAGONAL or CENTER_STAMP mode.
 */
export function computeWatermarkLayout(
  width: number,
  height: number,
  config: WatermarkConfig,
  measuredTextWidth?: number,
  date: Date = new Date(),
): WatermarkLayoutPlan {
  const label = buildWatermarkLabel(config.text, config.includeDate, date);
  const fontSizePx = computeScaledFontSizePx(width, config.fontSize);
  const clampedAngleDeg = Math.max(-60, Math.min(60, config.angleDeg));
  const angleRad = (clampedAngleDeg * Math.PI) / 180;

  if (width <= 0 || height <= 0) {
    return { label, angleRad, fontSizePx, items: [] };
  }

  const estimatedTextWidth = measuredTextWidth ?? label.length * fontSizePx * 0.58;
  const density = Math.max(1, Math.min(5, Math.round(config.density)));
  const items: WatermarkStampItem[] = [];

  if (config.pattern === 'CENTER_STAMP') {
    const primaryFontSize = Math.max(16, Math.round(fontSizePx * 1.55));
    const cx = width / 2;
    const cy = height / 2;

    items.push({
      x: cx,
      y: cy,
      text: label,
      fontSizePx: primaryFontSize,
      angleRad,
      isPrimaryStamp: true,
    });

    // Add a subtle background anti-crop grid at reduced scale
    const bgFontSize = Math.max(11, Math.round(fontSizePx * 0.62));
    const bgTextWidth = estimatedTextWidth * 0.62;
    const stepX = Math.max(bgTextWidth + bgFontSize * 2.2, width * (0.48 - density * 0.05));
    const stepY = Math.max(bgFontSize * 3.4, height * (0.38 - density * 0.04));

    const halfDiag = Math.ceil(Math.hypot(width, height) / 2) + stepX;
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    const margin = Math.max(bgTextWidth, bgFontSize * 4);

    let rowIdx = 0;
    for (let u = -halfDiag; u <= halfDiag; u += stepY) {
      const rowOffset = rowIdx % 2 === 0 ? 0 : stepX * 0.5;
      for (let t = -halfDiag - rowOffset; t <= halfDiag; t += stepX) {
        const x = cx + t * cosA - u * sinA;
        const y = cy + t * sinA + u * cosA;
        // Skip center zone so background grid doesn't collide with main stamp
        const nearCenter = Math.hypot(x - cx, y - cy) < primaryFontSize * 2.2;
        if (
          !nearCenter &&
          x >= -margin &&
          x <= width + margin &&
          y >= -margin &&
          y <= height + margin
        ) {
          items.push({
            x,
            y,
            text: label,
            fontSizePx: bgFontSize,
            angleRad,
            isPrimaryStamp: false,
          });
        }
      }
      rowIdx += 1;
    }

    const inset = Math.max(8, Math.round(Math.min(width, height) * 0.02));
    return {
      label,
      angleRad,
      fontSizePx,
      items,
      borderRect: {
        x: inset,
        y: inset,
        width: Math.max(1, width - inset * 2),
        height: Math.max(1, height - inset * 2),
        lineWidth: Math.max(2, Math.round(fontSizePx * 0.14)),
      },
    };
  }

  // TILED_DIAGONAL: dense bricked grid covering entire diagonal span
  const spacingFactor = 1.65 - (density - 1) * 0.18; // 1.65 (sparse) -> 0.93 (dense)
  const stepX = Math.max(
    estimatedTextWidth + fontSizePx * 1.2 * spacingFactor,
    fontSizePx * 5,
  );
  const stepY = Math.max(fontSizePx * 2.6 * spacingFactor, fontSizePx * 1.9);

  const cx = width / 2;
  const cy = height / 2;
  const halfDiag = Math.ceil(Math.hypot(width, height) / 2) + stepX;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const margin = Math.max(estimatedTextWidth * 0.7, fontSizePx * 3);

  let rowIndex = 0;
  for (let u = -halfDiag; u <= halfDiag; u += stepY) {
    const rowOffset = rowIndex % 2 === 0 ? 0 : stepX * 0.5;
    for (let t = -halfDiag - rowOffset; t <= halfDiag; t += stepX) {
      const x = cx + t * cosA - u * sinA;
      const y = cy + t * sinA + u * cosA;
      if (x >= -margin && x <= width + margin && y >= -margin && y <= height + margin) {
        items.push({
          x,
          y,
          text: label,
          fontSizePx,
          angleRad,
          isPrimaryStamp: false,
        });
      }
    }
    rowIndex += 1;
  }

  return {
    label,
    angleRad,
    fontSizePx,
    items,
  };
}

export function denormalizeBox(
  op: Pick<ImageRedactionBoxOp, 'xRatio' | 'yRatio' | 'widthRatio' | 'heightRatio'>,
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number } {
  const x = Math.max(0, Math.min(width, Math.round(op.xRatio * width)));
  const y = Math.max(0, Math.min(height, Math.round(op.yRatio * height)));
  const w = Math.max(1, Math.min(width - x, Math.round(op.widthRatio * width)));
  const h = Math.max(1, Math.min(height - y, Math.round(op.heightRatio * height)));
  return { x, y, width: w, height: h };
}
