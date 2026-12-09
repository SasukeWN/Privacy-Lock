export type EntityCategory =
  | 'API_KEY'
  | 'DB_URL'
  | 'PRIVATE_KEY'
  | 'JWT'
  | 'HIGH_ENTROPY'
  | 'NIK_ID'
  | 'NPWP_ID'
  | 'CREDIT_CARD'
  | 'PHONE_ID'
  | 'EMAIL'
  | 'IP_ADDRESS'
  | 'BANK_ACCOUNT'
  | 'CUSTOM';

export interface DetectionMatch {
  id: string;
  category: EntityCategory;
  originalValue: string;
  token: string;           // e.g., "[API_KEY_1]"
  startIndex: number;
  endIndex: number;
  confidence: number;      // 0.0 - 1.0
  source: 'REGEX' | 'ENTROPY' | 'VALIDATOR' | 'MANUAL';
  isActive: boolean;       // False jika di-unmask manual oleh user
}

export interface TokenVault {
  tokenToOriginal: Record<string, string>;
  originalToToken: Record<string, string>;
  categoryCounters: Partial<Record<EntityCategory, number>>;
}

export interface WatermarkConfig {
  text: string;
  includeDate: boolean;
  pattern: 'TILED_DIAGONAL' | 'CENTER_STAMP';
  opacity: number;         // 0.1 - 0.7
  fontSize: number;        // px relatif terhadap lebar gambar
  angleDeg: number;        // -60 s/d 60
  density: number;         // 1 (jarang) - 5 (rapat)
  colorMode: 'DUAL_STROKE' | 'DARK' | 'LIGHT' | 'CRIMSON';
}

export interface RedactionBox {
  id: string;
  pageNumber: number;      // 1-based index
  xRatio: number;          // Koordinat ternormalisasi (0.0 - 1.0) independen zoom/DPI
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  source: 'MANUAL' | 'SEARCH' | 'AUTO_PII';
}

export interface PdfSanitizationReport {
  originalFileName: string;
  totalPages: number;
  flattenedPages: number[];
  redactionCount: number;
  strippedMetadataKeys: string[];
  xmpRemoved: boolean;
  originalSizeBytes: number;
  sanitizedSizeBytes: number;
}

export type DetectionPresetId = 'DEV_MODE' | 'LEGAL_MODE' | 'PARANOID_MODE';

export interface PresetConfig {
  id: DetectionPresetId;
  name: string;
  description: string;
  enabledCategories: readonly EntityCategory[];
  entropyThreshold: number;
  aggressiveEntropy: boolean;
}

export interface RawDetectionCandidate {
  category: EntityCategory;
  originalValue: string;
  startIndex: number;
  endIndex: number;
  confidence: number;
  source: DetectionMatch['source'];
}

export interface ManualSelection {
  startIndex: number;
  endIndex: number;
  category?: EntityCategory;
}

export interface MaskOptions {
  preset?: DetectionPresetId;
  enabledCategories?: readonly EntityCategory[];
  customWords?: readonly string[];
  allowlist?: readonly string[];
  manualSelections?: readonly ManualSelection[];
  disabledMatchIds?: readonly string[];
  existingVault?: TokenVault;
  entropyThreshold?: number;
  aggressiveEntropy?: boolean;
}

export interface MaskResult {
  maskedText: string;
  matches: DetectionMatch[];
  vault: TokenVault;
  activeCount: number;
  totalCount: number;
}

export interface RehydrateOptions {
  smartMatch?: boolean;
}

export interface RestoredSpan {
  matchedText: string;
  canonicalToken: string;
  originalValue: string;
  startIndex: number;
  endIndex: number;
  matchType: 'EXACT' | 'FUZZY';
}

export interface RehydrateAudit {
  restoredCount: number;
  exactMatchCount: number;
  fuzzyMatchCount: number;
  unknownTokens: string[];
  restoredSpans: RestoredSpan[];
}

export interface RehydrateResult {
  restoredText: string;
  audit: RehydrateAudit;
}
