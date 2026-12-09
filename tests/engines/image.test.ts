import { describe, expect, it } from 'vitest';
import {
  buildWatermarkLabel,
  calculateSafeCanvasDimensions,
  computeWatermarkLayout,
  denormalizeBox,
  formatFileSize,
  formatIndonesianDate,
  formatMetadataReport,
} from '../../src/engines/image/index.ts';
import type { WatermarkConfig } from '../../src/types/airlock.ts';

describe('Module B Image Pure Engine', () => {
  describe('calculateSafeCanvasDimensions', () => {
    it('keeps dimensions within Safari iOS 3840px and 16.7MP budgets unchanged', () => {
      const res = calculateSafeCanvasDimensions(1920, 1080);
      expect(res.wasDownscaled).toBe(false);
      expect(res.width).toBe(1920);
      expect(res.height).toBe(1080);
      expect(res.scale).toBe(1);
    });

    it('downscales a 48MP smartphone photo (8000x6000) proportionally to max 3840px', () => {
      const res = calculateSafeCanvasDimensions(8000, 6000);
      expect(res.wasDownscaled).toBe(true);
      expect(res.width).toBe(3840);
      expect(res.height).toBe(2880);
      expect(res.width * res.height).toBeLessThanOrEqual(16_777_216);
      expect(res.originalWidth).toBe(8000);
      expect(res.originalHeight).toBe(6000);
    });

    it('enforces the 16.7MP pixel cap even for near-square 4100x4100 or 4096x4096 images', () => {
      const res = calculateSafeCanvasDimensions(3840, 4400);
      expect(res.wasDownscaled).toBe(true);
      expect(Math.max(res.width, res.height)).toBeLessThanOrEqual(3840);
      expect(res.width * res.height).toBeLessThanOrEqual(16_777_216);
    });
  });

  describe('Indonesian date & watermark label formatting', () => {
    it('formats DD MMM YYYY in Indonesian uppercase months', () => {
      const decDate = new Date(2026, 11, 9); // 09 DES 2026
      expect(formatIndonesianDate(decDate)).toBe('09 DES 2026');
      expect(buildWatermarkLabel('VERIFIKASI KOS', true, decDate)).toBe(
        'VERIFIKASI KOS • 09 DES 2026',
      );
      expect(buildWatermarkLabel('VERIFIKASI KOS', false, decDate)).toBe('VERIFIKASI KOS');
    });
  });

  describe('computeWatermarkLayout', () => {
    const baseConfig: WatermarkConfig = {
      text: 'VERIFIKASI LAMARAN KERJA',
      includeDate: true,
      pattern: 'TILED_DIAGONAL',
      opacity: 0.35,
      fontSize: 28,
      angleDeg: -30,
      density: 3,
      colorMode: 'DUAL_STROKE',
    };

    it('generates multi-stamp diagonal grid covering all quadrants', () => {
      const plan = computeWatermarkLayout(1200, 760, baseConfig, 320, new Date(2026, 11, 9));
      expect(plan.items.length).toBeGreaterThan(4);
      expect(plan.borderRect).toBeUndefined();
      expect(plan.items.some((item) => item.x < 600 && item.y < 380)).toBe(true);
      expect(plan.items.some((item) => item.x > 600 && item.y > 380)).toBe(true);
    });

    it('generates a primary central stamp, borderRect, and anti-crop background in CENTER_STAMP mode', () => {
      const plan = computeWatermarkLayout(
        1200,
        760,
        { ...baseConfig, pattern: 'CENTER_STAMP' },
        320,
      );
      const primary = plan.items.filter((i) => i.isPrimaryStamp);
      expect(primary).toHaveLength(1);
      expect(primary[0]?.x).toBe(600);
      expect(primary[0]?.y).toBe(380);
      expect(plan.borderRect).toBeDefined();
      expect(plan.items.length).toBeGreaterThan(1);
    });
  });

  describe('denormalizeBox', () => {
    it('clamps normalized coordinates into pixel space', () => {
      expect(
        denormalizeBox(
          { xRatio: 0.25, yRatio: 0.5, widthRatio: 0.5, heightRatio: 0.25 },
          1000,
          800,
        ),
      ).toEqual({ x: 250, y: 400, width: 500, height: 200 });
    });
  });

  describe('formatMetadataReport & formatFileSize', () => {
    it('formats camera, GPS, date, software, and orientation with zero after-export counts', () => {
      const report = formatMetadataReport({
        Make: 'Apple',
        Model: 'Apple iPhone 15 Pro',
        latitude: -6.208763,
        longitude: 106.845599,
        DateTimeOriginal: new Date('2026-12-09T10:15:30Z'),
        Software: 'iOS 18.2',
        Orientation: 6,
      });

      expect(report.hasGps).toBe(true);
      expect(report.afterExifCount).toBe(0);
      expect(report.afterGpsCount).toBe(0);
      expect(report.fields.find((f) => f.key === 'Camera')?.beforeValue).toBe('Apple iPhone 15 Pro');
      expect(report.fields.find((f) => f.key === 'GPS')?.severity).toBe('HIGH');
      expect(report.fields.find((f) => f.key === 'Orientation')?.beforeValue).toBe('Diputar 90° CW');
    });

    it('handles missing/empty EXIF cleanly', () => {
      const emptyReport = formatMetadataReport(null);
      expect(emptyReport.totalTagsFound).toBe(0);
      expect(emptyReport.hasGps).toBe(false);
      expect(emptyReport.fields).toEqual([]);
    });

    it('formats byte sizes cleanly', () => {
      expect(formatFileSize(0)).toBe('0 B');
      expect(formatFileSize(512)).toBe('512 B');
      expect(formatFileSize(15_360)).toBe('15.0 KB');
      expect(formatFileSize(2 * 1024 * 1024)).toBe('2.00 MB');
    });
  });
});
