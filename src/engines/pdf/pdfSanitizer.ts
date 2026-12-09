import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import type { PdfSanitizationReport, RedactionBox } from '../../types/airlock.ts';

export const PDF_INFO_KEYS = [
  'Title',
  'Author',
  'Subject',
  'Keywords',
  'Creator',
  'Producer',
  'CreationDate',
  'ModDate',
] as const;

export interface PdfMetadataSnapshot {
  presentInfoKeys: string[];
  hasXmp: boolean;
  values: Record<string, string>;
}

export interface FlattenedPageImage {
  imageBytes: Uint8Array;
  mimeType: 'image/jpeg' | 'image/png';
}

export type RenderFlattenedPageFn = (
  pageNumber: number,
  pageBoxes: readonly RedactionBox[],
  widthPts: number,
  heightPts: number,
) => Promise<FlattenedPageImage>;

export interface BuildSanitizedPdfParams {
  originalBytes: Uint8Array;
  originalFileName: string;
  redactionBoxes: readonly RedactionBox[];
  flattenAllPages: boolean;
  renderFlattenedPage: RenderFlattenedPageFn;
  onProgress?: (completedPages: number, totalPages: number) => void;
  shouldCancel?: () => boolean;
}

function readInfoValues(doc: PDFDocument): Record<string, string> {
  const values: Record<string, string> = {};
  const title = doc.getTitle();
  const author = doc.getAuthor();
  const subject = doc.getSubject();
  const keywords = doc.getKeywords();
  const creator = doc.getCreator();
  const producer = doc.getProducer();
  const creationDate = doc.getCreationDate();
  const modDate = doc.getModificationDate();

  if (title) values.Title = title;
  if (author) values.Author = author;
  if (subject) values.Subject = subject;
  if (keywords) values.Keywords = keywords;
  if (creator) values.Creator = creator;
  if (producer) values.Producer = producer;
  if (creationDate) values.CreationDate = creationDate.toISOString();
  if (modDate) values.ModDate = modDate.toISOString();

  return values;
}

/**
 * Inspects standard Info Dictionary keys and XMP Catalog Metadata stream
 * on a PDF byte array without mutating the source buffer.
 */
export async function inspectPdfMetadata(pdfBytes: Uint8Array): Promise<PdfMetadataSnapshot> {
  const doc = await PDFDocument.load(pdfBytes.slice(), {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const values = readInfoValues(doc);
  const presentInfoKeys = PDF_INFO_KEYS.filter((key) => values[key] !== undefined);
  const hasXmp = doc.catalog.has(PDFName.of('Metadata'));

  return {
    presentInfoKeys: [...presentInfoKeys],
    hasXmp,
    values,
  };
}

/**
 * Strips all standard Info Dictionary metadata keys and removes any XMP
 * Metadata stream from the PDF catalog.
 */
export function stripPdfMetadata(pdfDoc: PDFDocument): {
  strippedMetadataKeys: string[];
  xmpRemoved: boolean;
} {
  const beforeValues = readInfoValues(pdfDoc);
  const strippedMetadataKeys = PDF_INFO_KEYS.filter((k) => beforeValues[k] !== undefined);

  pdfDoc.setTitle('');
  pdfDoc.setAuthor('');
  pdfDoc.setSubject('');
  pdfDoc.setKeywords([]);
  pdfDoc.setCreator('');
  pdfDoc.setProducer('');

  const infoRef = pdfDoc.context.trailerInfo.Info;
  if (infoRef) {
    const infoObj = pdfDoc.context.lookup(infoRef);
    if (infoObj instanceof PDFDict) {
      for (const key of PDF_INFO_KEYS) {
        infoObj.delete(PDFName.of(key));
      }
    }
    delete pdfDoc.context.trailerInfo.Info;
  }

  const hasXmp = pdfDoc.catalog.has(PDFName.of('Metadata'));
  if (hasXmp) {
    pdfDoc.catalog.delete(PDFName.of('Metadata'));
  }

  // Strip embedded attachments / AcroForm references if present
  if (pdfDoc.catalog.has(PDFName.of('AcroForm'))) {
    pdfDoc.catalog.delete(PDFName.of('AcroForm'));
  }

  return {
    strippedMetadataKeys: [...strippedMetadataKeys],
    xmpRemoved: hasXmp,
  };
}

/**
 * Reconstructs a sanitized PDF sequentially page-by-page:
 * - Pages containing RedactionBoxes (or all pages if flattenAllPages / encrypted)
 *   are rasterized via `renderFlattenedPage` and embedded as flat pixel images
 *   with zero underlying text/vector layers (True Destructive Redaction).
 * - Unredacted pages are copied cleanly with annotations stripped.
 * - All Info Dictionary metadata and XMP streams are permanently removed.
 */
export async function buildSanitizedPdf(
  params: BuildSanitizedPdfParams,
): Promise<{ sanitizedBytes: Uint8Array; report: PdfSanitizationReport }> {
  const {
    originalBytes,
    originalFileName,
    redactionBoxes,
    flattenAllPages,
    renderFlattenedPage,
    onProgress,
    shouldCancel,
  } = params;

  const safeInputCopy = originalBytes.slice();
  const sourceSnapshot = await inspectPdfMetadata(safeInputCopy);

  const srcDoc = await PDFDocument.load(safeInputCopy, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const outDoc = await PDFDocument.create({ updateMetadata: false });
  const totalPages = srcDoc.getPageCount();

  const boxesByPage = new Map<number, RedactionBox[]>();
  for (const box of redactionBoxes) {
    const existing = boxesByPage.get(box.pageNumber) ?? [];
    existing.push(box);
    boxesByPage.set(box.pageNumber, existing);
  }

  const flattenedPages: number[] = [];

  for (let i = 0; i < totalPages; i += 1) {
    if (shouldCancel?.()) {
      throw new Error('REDACTION_CANCELLED');
    }

    const pageNumber = i + 1;
    const srcPage = srcDoc.getPage(i);
    const { width: widthPts, height: heightPts } = srcPage.getSize();
    const pageBoxes = boxesByPage.get(pageNumber) ?? [];
    const mustFlatten = flattenAllPages || pageBoxes.length > 0 || srcDoc.isEncrypted;

    if (mustFlatten) {
      const rendered = await renderFlattenedPage(pageNumber, pageBoxes, widthPts, heightPts);
      if (shouldCancel?.()) {
        throw new Error('REDACTION_CANCELLED');
      }

      const embedded =
        rendered.mimeType === 'image/png'
          ? await outDoc.embedPng(rendered.imageBytes)
          : await outDoc.embedJpg(rendered.imageBytes);

      const outPage = outDoc.addPage([widthPts, heightPts]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: widthPts,
        height: heightPts,
      });
      flattenedPages.push(pageNumber);
    } else {
      const [copiedPage] = await outDoc.copyPages(srcDoc, [i]);
      copiedPage.node.delete(PDFName.of('Annots'));
      outDoc.addPage(copiedPage);
    }

    onProgress?.(pageNumber, totalPages);
  }

  stripPdfMetadata(outDoc);
  const sanitizedBytes = await outDoc.save({ useObjectStreams: true });

  const report: PdfSanitizationReport = {
    originalFileName,
    totalPages,
    flattenedPages,
    redactionCount: redactionBoxes.length,
    strippedMetadataKeys: sourceSnapshot.presentInfoKeys,
    xmpRemoved: sourceSnapshot.hasXmp,
    originalSizeBytes: originalBytes.byteLength,
    sanitizedSizeBytes: sanitizedBytes.byteLength,
  };

  return {
    sanitizedBytes,
    report,
  };
}
