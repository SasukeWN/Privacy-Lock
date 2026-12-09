export interface ExifMetadataField {
  key: string;
  label: string;
  beforeValue: string;
  afterValue: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface ImageMetadataReport {
  totalTagsFound: number;
  hasGps: boolean;
  gpsCoordinates: { latitude: number; longitude: number } | null;
  fields: ExifMetadataField[];
  afterExifCount: 0;
  afterGpsCount: 0;
  verificationBadge: string;
}

const ORIENTATION_LABELS: Record<number, string> = {
  1: 'Normal (0°)',
  2: 'Flip Horizontal',
  3: 'Diputar 180°',
  4: 'Flip Vertikal',
  5: 'Transpose',
  6: 'Diputar 90° CW',
  7: 'Transverse',
  8: 'Diputar 270° CW',
};

function formatDateValue(raw: unknown): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().replace('T', ' ').slice(0, 19);
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return null;
}

function asNonEmptyString(raw: unknown): string | null {
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return null;
}

/**
 * Converts raw `exifr.parse()` output into a structured Before/After metadata
 * audit report for the EXIF Inspector UI.
 */
export function formatMetadataReport(
  rawExif: Record<string, unknown> | null | undefined,
): ImageMetadataReport {
  const verificationBadge = 'Metadata Dibersihkan: 0 EXIF / 0 GPS tersisa';
  if (!rawExif || typeof rawExif !== 'object') {
    return {
      totalTagsFound: 0,
      hasGps: false,
      gpsCoordinates: null,
      fields: [],
      afterExifCount: 0,
      afterGpsCount: 0,
      verificationBadge,
    };
  }

  const fields: ExifMetadataField[] = [];
  const rawKeys = Object.keys(rawExif).filter((k) => rawExif[k] !== undefined && rawExif[k] !== null);

  // Camera / Device
  const make = asNonEmptyString(rawExif.Make);
  const model = asNonEmptyString(rawExif.Model);
  if (make || model) {
    const camera =
      make && model
        ? model.toLowerCase().startsWith(make.toLowerCase())
          ? model
          : `${make} ${model}`
        : (model ?? make ?? '');
    fields.push({
      key: 'Camera',
      label: 'Perangkat / Kamera',
      beforeValue: camera,
      afterValue: 'Dihapus',
      severity: 'MEDIUM',
    });
  }

  // GPS Coordinates
  const lat = typeof rawExif.latitude === 'number' && Number.isFinite(rawExif.latitude)
    ? rawExif.latitude
    : null;
  const lon = typeof rawExif.longitude === 'number' && Number.isFinite(rawExif.longitude)
    ? rawExif.longitude
    : null;

  let gpsCoordinates: { latitude: number; longitude: number } | null = null;
  if (lat !== null && lon !== null) {
    gpsCoordinates = { latitude: lat, longitude: lon };
    fields.push({
      key: 'GPS',
      label: 'Koordinat Lokasi GPS',
      beforeValue: `${lat.toFixed(6)}, ${lon.toFixed(6)}`,
      afterValue: '0 GPS tersisa',
      severity: 'HIGH',
    });
  }

  // Capture Date
  const dateStr =
    formatDateValue(rawExif.DateTimeOriginal) ??
    formatDateValue(rawExif.CreateDate) ??
    formatDateValue(rawExif.ModifyDate);
  if (dateStr) {
    fields.push({
      key: 'DateTimeOriginal',
      label: 'Tanggal Pengambilan',
      beforeValue: dateStr,
      afterValue: 'Dihapus',
      severity: 'MEDIUM',
    });
  }

  // Software / Editor
  const software = asNonEmptyString(rawExif.Software);
  if (software) {
    fields.push({
      key: 'Software',
      label: 'Software / OS',
      beforeValue: software,
      afterValue: 'Dihapus',
      severity: 'LOW',
    });
  }

  // Orientation
  const orientationVal = rawExif.Orientation;
  if (typeof orientationVal === 'number' && Number.isFinite(orientationVal)) {
    fields.push({
      key: 'Orientation',
      label: 'Orientasi Kamera',
      beforeValue: ORIENTATION_LABELS[orientationVal] ?? `Kode ${orientationVal}`,
      afterValue: 'Dinormalisasi ke piksel',
      severity: 'LOW',
    });
  } else if (typeof orientationVal === 'string' && orientationVal.trim()) {
    fields.push({
      key: 'Orientation',
      label: 'Orientasi Kamera',
      beforeValue: orientationVal.trim(),
      afterValue: 'Dinormalisasi ke piksel',
      severity: 'LOW',
    });
  }

  // Lens Model if present
  const lens = asNonEmptyString(rawExif.LensModel);
  if (lens) {
    fields.push({
      key: 'LensModel',
      label: 'Lensa',
      beforeValue: lens,
      afterValue: 'Dihapus',
      severity: 'LOW',
    });
  }

  return {
    totalTagsFound: Math.max(fields.length, rawKeys.length),
    hasGps: gpsCoordinates !== null,
    gpsCoordinates,
    fields,
    afterExifCount: 0,
    afterGpsCount: 0,
    verificationBadge,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}
