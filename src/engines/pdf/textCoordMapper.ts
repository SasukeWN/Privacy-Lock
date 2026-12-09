import type { DetectionPresetId, RedactionBox } from '../../types/airlock.ts';
import { maskText } from '../pii/index.ts';

export interface PdfTextItemInput {
  str: string;
  transform: readonly number[];
  width: number;
  height: number;
}

export interface PdfPageDimensions {
  width: number;
  height: number;
}

export interface NormalizedRect {
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

export interface TextMatchRange {
  startIndex: number;
  endIndex: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
}

export function clampNormalizedRect(rect: NormalizedRect): NormalizedRect {
  const xRatio = clamp01(rect.xRatio);
  const yRatio = clamp01(rect.yRatio);
  const maxW = 1 - xRatio;
  const maxH = 1 - yRatio;
  return {
    xRatio,
    yRatio,
    widthRatio: Math.max(0, Math.min(maxW, rect.widthRatio)),
    heightRatio: Math.max(0, Math.min(maxH, rect.heightRatio)),
  };
}

/**
 * Converts a single pdf.js TextItem (bottom-left PDF user-space coordinates)
 * into a top-left normalized [0..1] rectangle with slight padding so ascenders
 * and descenders are completely covered by redaction.
 */
export function pdfTextItemToNormalizedRect(
  item: PdfTextItemInput,
  pageDims: PdfPageDimensions,
): NormalizedRect {
  const pageW = Math.max(1, pageDims.width);
  const pageH = Math.max(1, pageDims.height);

  const tx = item.transform[4] ?? 0;
  const ty = item.transform[5] ?? 0;
  const scaleY = Math.hypot(item.transform[2] ?? 0, item.transform[3] ?? 0);
  const rawHeight = item.height > 0 ? item.height : scaleY > 0 ? scaleY : 12;

  const padY = rawHeight * 0.2;
  const topPdfY = ty + rawHeight + padY * 0.5;
  const bottomPdfY = ty - padY;

  const yTopPx = pageH - topPdfY;
  const boxHeightPx = topPdfY - bottomPdfY;

  return clampNormalizedRect({
    xRatio: tx / pageW,
    yRatio: yTopPx / pageH,
    widthRatio: Math.max(0, item.width) / pageW,
    heightRatio: Math.max(2, boxHeightPx) / pageH,
  });
}

interface ItemSpanEntry {
  item: PdfTextItemInput;
  rect: NormalizedRect;
  startIndex: number;
  endIndex: number;
}

function buildJoinedPageText(
  items: readonly PdfTextItemInput[],
  pageDims: PdfPageDimensions,
): { fullText: string; entries: ItemSpanEntry[] } {
  const parts: string[] = [];
  const entries: ItemSpanEntry[] = [];
  let cursor = 0;

  for (const item of items) {
    if (!item.str) {
      continue;
    }
    if (parts.length > 0) {
      parts.push(' ');
      cursor += 1;
    }
    const startIndex = cursor;
    const endIndex = startIndex + item.str.length;
    parts.push(item.str);
    entries.push({
      item,
      rect: pdfTextItemToNormalizedRect(item, pageDims),
      startIndex,
      endIndex,
    });
    cursor = endIndex;
  }

  return { fullText: parts.join(''), entries };
}

/**
 * Maps character offsets in the joined page text to normalized RedactionBox
 * coordinates, proportionally interpolating horizontal sub-spans when a match
 * sits inside a larger pdf.js TextItem.
 */
export function mapPageMatchesToRedactionBoxes(
  pageNumber: number,
  items: readonly PdfTextItemInput[],
  pageDims: PdfPageDimensions,
  ranges: readonly TextMatchRange[],
  source: RedactionBox['source'],
): RedactionBox[] {
  if (ranges.length === 0 || items.length === 0) {
    return [];
  }

  const { entries } = buildJoinedPageText(items, pageDims);
  const boxes: RedactionBox[] = [];

  for (let rIdx = 0; rIdx < ranges.length; rIdx += 1) {
    const range = ranges[rIdx];
    if (range.endIndex <= range.startIndex) {
      continue;
    }

    for (let eIdx = 0; eIdx < entries.length; eIdx += 1) {
      const entry = entries[eIdx];
      const overlapStart = Math.max(range.startIndex, entry.startIndex);
      const overlapEnd = Math.min(range.endIndex, entry.endIndex);
      if (overlapEnd <= overlapStart) {
        continue;
      }

      const itemLen = Math.max(1, entry.endIndex - entry.startIndex);
      const localStartRatio = (overlapStart - entry.startIndex) / itemLen;
      const localWidthRatio = (overlapEnd - overlapStart) / itemLen;

      const xPad = Math.min(0.003, entry.rect.widthRatio * 0.04);
      const rect = clampNormalizedRect({
        xRatio: entry.rect.xRatio + entry.rect.widthRatio * localStartRatio - xPad,
        yRatio: entry.rect.yRatio,
        widthRatio: entry.rect.widthRatio * localWidthRatio + xPad * 2,
        heightRatio: entry.rect.heightRatio,
      });

      if (rect.widthRatio > 0 && rect.heightRatio > 0) {
        boxes.push({
          id: `${source.toLowerCase()}-p${pageNumber}-${rIdx}-${eIdx}`,
          pageNumber,
          xRatio: rect.xRatio,
          yRatio: rect.yRatio,
          widthRatio: rect.widthRatio,
          heightRatio: rect.heightRatio,
          source,
        });
      }
    }
  }

  return boxes;
}

/**
 * Searches a PDF page's extracted text items for a literal keyword (case-insensitive)
 * and returns normalized RedactionBox entries.
 */
export function findKeywordRedactionBoxes(
  pageNumber: number,
  items: readonly PdfTextItemInput[],
  pageDims: PdfPageDimensions,
  keyword: string,
): RedactionBox[] {
  const needle = keyword.trim().toLowerCase();
  if (!needle) {
    return [];
  }

  const { fullText } = buildJoinedPageText(items, pageDims);
  const haystack = fullText.toLowerCase();
  const ranges: TextMatchRange[] = [];

  let searchFrom = 0;
  while (searchFrom < haystack.length) {
    const idx = haystack.indexOf(needle, searchFrom);
    if (idx === -1) {
      break;
    }
    ranges.push({ startIndex: idx, endIndex: idx + needle.length });
    searchFrom = idx + needle.length;
  }

  return mapPageMatchesToRedactionBoxes(pageNumber, items, pageDims, ranges, 'SEARCH');
}

/**
 * Runs the Module A deterministic PII engine over a PDF page's extracted text
 * and converts all active detections into normalized RedactionBox entries.
 */
export function findAutoPiiRedactionBoxes(
  pageNumber: number,
  items: readonly PdfTextItemInput[],
  pageDims: PdfPageDimensions,
  preset: DetectionPresetId = 'PARANOID_MODE',
): RedactionBox[] {
  const { fullText } = buildJoinedPageText(items, pageDims);
  if (!fullText.trim()) {
    return [];
  }

  const result = maskText(fullText, { preset });
  const ranges: TextMatchRange[] = result.matches
    .filter((m) => m.isActive)
    .map((m) => ({ startIndex: m.startIndex, endIndex: m.endIndex }));

  return mapPageMatchesToRedactionBoxes(pageNumber, items, pageDims, ranges, 'AUTO_PII');
}
