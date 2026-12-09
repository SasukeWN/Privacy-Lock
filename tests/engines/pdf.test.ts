import { PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  buildSanitizedPdf,
  findAutoPiiRedactionBoxes,
  findKeywordRedactionBoxes,
  inspectPdfMetadata,
  pdfTextItemToNormalizedRect,
  type PdfTextItemInput,
} from '../../src/engines/pdf/index.ts';
import type { RedactionBox } from '../../src/types/airlock.ts';

// Minimal valid 1x1 white PNG bytes for testing flattened page embedding
const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xff, 0xff, 0x3f,
  0x00, 0x05, 0xfe, 0x02, 0xfe, 0xdc, 0xcc, 0x59, 0xe7, 0x00, 0x00, 0x00,
  0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

describe('Module C PDF Pure Engine', () => {
  describe('textCoordMapper', () => {
    const pageDims = { width: 600, height: 800 };

    it('converts bottom-left pdf.js TextItem coordinates to top-left normalized [0..1] ratios', () => {
      const item: PdfTextItemInput = {
        str: '3603120508050001',
        transform: [1, 0, 0, 1, 60, 700],
        width: 120,
        height: 12,
      };
      const rect = pdfTextItemToNormalizedRect(item, pageDims);
      expect(rect.xRatio).toBeCloseTo(0.1, 4);
      expect(rect.widthRatio).toBeCloseTo(0.2, 4);
      expect(rect.yRatio).toBeGreaterThan(0);
      expect(rect.yRatio).toBeLessThan(0.15);
      expect(rect.heightRatio).toBeGreaterThan(12 / 800);
    });

    it('finds keyword matches across text items and interpolates sub-ranges', () => {
      const items: PdfTextItemInput[] = [
        { str: 'NIK Karyawan: 3603120508050001 aktif', transform: [1, 0, 0, 1, 50, 650], width: 250, height: 12 },
        { str: 'Hubungi admin@contoh.id segera', transform: [1, 0, 0, 1, 50, 620], width: 200, height: 12 },
      ];

      const keywordBoxes = findKeywordRedactionBoxes(1, items, pageDims, '3603120508050001');
      expect(keywordBoxes).toHaveLength(1);
      expect(keywordBoxes[0]?.source).toBe('SEARCH');
      expect(keywordBoxes[0]?.xRatio).toBeGreaterThan(50 / 600);
      expect(keywordBoxes[0]?.widthRatio).toBeLessThan(250 / 600);
    });

    it('detects PII automatically across page text items via Module A engine', () => {
      const items: PdfTextItemInput[] = [
        { str: 'NIK: 3603120508050001', transform: [1, 0, 0, 1, 50, 700], width: 160, height: 12 },
        { str: 'Email: dandy@klien.co.id', transform: [1, 0, 0, 1, 50, 670], width: 170, height: 12 },
      ];

      const piiBoxes = findAutoPiiRedactionBoxes(2, items, pageDims);
      expect(piiBoxes).toHaveLength(2);
      expect(piiBoxes.every((b) => b.pageNumber === 2 && b.source === 'AUTO_PII')).toBe(true);
    });
  });

  describe('pdfSanitizer (True Destructive Redaction & Metadata Stripping)', () => {
    it('flattens redacted pages, strips all 8 Info keys + XMP stream, and produces an accurate audit report', async () => {
      const src = await PDFDocument.create({ updateMetadata: false });
      const font = await src.embedFont(StandardFonts.Helvetica);

      src.setTitle('Secret Contract');
      src.setAuthor('Dandy');
      src.setSubject('Internal');
      src.setKeywords(['secret', 'nik']);
      src.setCreator('Confidential App');
      src.setProducer('Acme PDF');
      src.setCreationDate(new Date('2026-12-09T08:00:00Z'));
      src.setModificationDate(new Date('2026-12-09T08:30:00Z'));

      const xmpStream = src.context.stream('<x:xmpmeta/>', {
        Type: PDFName.of('Metadata'),
        Subtype: PDFName.of('XML'),
      });
      src.catalog.set(PDFName.of('Metadata'), src.context.register(xmpStream));

      const p1 = src.addPage([595, 842]);
      p1.drawText('NIK: 3603120508050001', { x: 50, y: 700, size: 12, font, color: rgb(0, 0, 0) });

      const p2 = src.addPage([595, 842]);
      p2.drawText('Halaman bersih tanpa redaksi', { x: 50, y: 700, size: 12, font, color: rgb(0, 0, 0) });

      const originalBytes = await src.save();
      const beforeSnap = await inspectPdfMetadata(originalBytes);
      expect(beforeSnap.presentInfoKeys).toHaveLength(8);
      expect(beforeSnap.hasXmp).toBe(true);

      const redactions: RedactionBox[] = [
        {
          id: 'r1',
          pageNumber: 1,
          xRatio: 0.08,
          yRatio: 0.15,
          widthRatio: 0.35,
          heightRatio: 0.04,
          source: 'MANUAL',
        },
      ];

      const flattenedCalls: number[] = [];
      const { sanitizedBytes, report } = await buildSanitizedPdf({
        originalBytes,
        originalFileName: 'kontrak.pdf',
        redactionBoxes: redactions,
        flattenAllPages: false,
        renderFlattenedPage: async (pageNumber) => {
          flattenedCalls.push(pageNumber);
          return {
            imageBytes: TINY_PNG_BYTES,
            mimeType: 'image/png',
          };
        },
      });

      expect(flattenedCalls).toEqual([1]);
      expect(report.totalPages).toBe(2);
      expect(report.flattenedPages).toEqual([1]);
      expect(report.redactionCount).toBe(1);
      expect(report.xmpRemoved).toBe(true);
      expect(report.strippedMetadataKeys).toHaveLength(8);

      const afterSnap = await inspectPdfMetadata(sanitizedBytes);
      expect(afterSnap.presentInfoKeys).toEqual([]);
      expect(afterSnap.hasXmp).toBe(false);
    });
  });
});
