import { create } from 'zustand';
import type {
  ImageMetadataReport,
  ImageRedactionOp,
  RedactionEffect,
  SafeDimensionsResult,
} from '../engines/image/index.ts';
import type { WatermarkConfig } from '../types/airlock.ts';

export type ImageToolMode = 'NONE' | 'BOX' | 'BRUSH';
export type ImageExportFormat = 'image/jpeg' | 'image/webp' | 'image/png';

const MAX_HISTORY_STEPS = 20;

const DEFAULT_WATERMARK: WatermarkConfig = {
  text: 'VERIFIKASI LAMARAN KERJA',
  includeDate: true,
  pattern: 'TILED_DIAGONAL',
  opacity: 0.35,
  fontSize: 28,
  angleDeg: -30,
  density: 3,
  colorMode: 'DUAL_STROKE',
};

export interface LoadedImagePayload {
  fileName: string;
  originalSizeBytes: number;
  sourceObjectUrl: string;
  imageBitmap: ImageBitmap;
  dimensions: SafeDimensionsResult;
  metadataReport: ImageMetadataReport;
  isDemoImage: boolean;
}

export interface ExportVerificationResult {
  exifRemaining: number;
  gpsRemaining: number;
  exportedSizeBytes: number;
  format: ImageExportFormat;
}

export interface ImageStudioState {
  fileName: string;
  originalSizeBytes: number;
  sourceObjectUrl: string | null;
  imageBitmap: ImageBitmap | null;
  dimensions: SafeDimensionsResult | null;
  metadataReport: ImageMetadataReport | null;
  isDemoImage: boolean;

  watermark: WatermarkConfig;
  redactions: ImageRedactionOp[];
  undoStack: ImageRedactionOp[][];
  redoStack: ImageRedactionOp[][];
  activeTool: ImageToolMode;
  activeEffect: RedactionEffect;
  brushSizeRatio: number;

  exportFormat: ImageExportFormat;
  exportQuality: number;
  estimatedSizeBytes: number | null;
  lastExportVerified: ExportVerificationResult | null;
  wipeVersion: number;

  setLoadedImage: (payload: LoadedImagePayload) => void;
  updateWatermark: (patch: Partial<WatermarkConfig>) => void;
  pushRedaction: (op: ImageRedactionOp) => void;
  undoRedaction: () => void;
  redoRedaction: () => void;
  resetRedactions: () => void;
  setActiveTool: (tool: ImageToolMode) => void;
  setActiveEffect: (effect: RedactionEffect) => void;
  setBrushSizeRatio: (ratio: number) => void;
  setExportFormat: (format: ImageExportFormat) => void;
  setExportQuality: (quality: number) => void;
  setEstimatedSizeBytes: (size: number | null) => void;
  setLastExportVerified: (result: ExportVerificationResult | null) => void;
  wipeSession: () => void;
}

function disposeMediaResources(url: string | null, bitmap: ImageBitmap | null): void {
  if (url) {
    URL.revokeObjectURL(url);
  }
  if (bitmap) {
    try {
      bitmap.close();
    } catch {
      // Ignore if already closed
    }
  }
}

// RAM-only Zustand store: intentionally NO persist middleware and NO web storage.
export const useImageStore = create<ImageStudioState>((set, get) => ({
  fileName: '',
  originalSizeBytes: 0,
  sourceObjectUrl: null,
  imageBitmap: null,
  dimensions: null,
  metadataReport: null,
  isDemoImage: false,

  watermark: { ...DEFAULT_WATERMARK },
  redactions: [],
  undoStack: [],
  redoStack: [],
  activeTool: 'NONE',
  activeEffect: 'BLUR',
  brushSizeRatio: 0.035,

  exportFormat: 'image/jpeg',
  exportQuality: 0.85,
  estimatedSizeBytes: null,
  lastExportVerified: null,
  wipeVersion: 0,

  setLoadedImage: (payload: LoadedImagePayload) => {
    const prev = get();
    disposeMediaResources(prev.sourceObjectUrl, prev.imageBitmap);

    set({
      fileName: payload.fileName,
      originalSizeBytes: payload.originalSizeBytes,
      sourceObjectUrl: payload.sourceObjectUrl,
      imageBitmap: payload.imageBitmap,
      dimensions: payload.dimensions,
      metadataReport: payload.metadataReport,
      isDemoImage: payload.isDemoImage,
      redactions: [],
      undoStack: [],
      redoStack: [],
      estimatedSizeBytes: null,
      lastExportVerified: null,
    });
  },

  updateWatermark: (patch: Partial<WatermarkConfig>) => {
    set((state) => ({
      watermark: { ...state.watermark, ...patch },
      lastExportVerified: null,
    }));
  },

  pushRedaction: (op: ImageRedactionOp) => {
    set((state) => {
      const nextUndo = [...state.undoStack, state.redactions].slice(-MAX_HISTORY_STEPS);
      return {
        redactions: [...state.redactions, op],
        undoStack: nextUndo,
        redoStack: [],
        lastExportVerified: null,
      };
    });
  },

  undoRedaction: () => {
    set((state) => {
      if (state.undoStack.length === 0) {
        return state;
      }
      const previous = state.undoStack[state.undoStack.length - 1];
      const nextUndo = state.undoStack.slice(0, -1);
      const nextRedo = [...state.redoStack, state.redactions].slice(-MAX_HISTORY_STEPS);
      return {
        redactions: previous,
        undoStack: nextUndo,
        redoStack: nextRedo,
        lastExportVerified: null,
      };
    });
  },

  redoRedaction: () => {
    set((state) => {
      if (state.redoStack.length === 0) {
        return state;
      }
      const next = state.redoStack[state.redoStack.length - 1];
      const nextRedo = state.redoStack.slice(0, -1);
      const nextUndo = [...state.undoStack, state.redactions].slice(-MAX_HISTORY_STEPS);
      return {
        redactions: next,
        undoStack: nextUndo,
        redoStack: nextRedo,
        lastExportVerified: null,
      };
    });
  },

  resetRedactions: () => {
    set((state) => {
      if (state.redactions.length === 0) {
        return state;
      }
      const nextUndo = [...state.undoStack, state.redactions].slice(-MAX_HISTORY_STEPS);
      return {
        redactions: [],
        undoStack: nextUndo,
        redoStack: [],
        lastExportVerified: null,
      };
    });
  },

  setActiveTool: (tool: ImageToolMode) => set({ activeTool: tool }),
  setActiveEffect: (effect: RedactionEffect) => set({ activeEffect: effect }),
  setBrushSizeRatio: (ratio: number) =>
    set({ brushSizeRatio: Math.max(0.01, Math.min(0.12, ratio)) }),
  setExportFormat: (format: ImageExportFormat) =>
    set({ exportFormat: format, lastExportVerified: null }),
  setExportQuality: (quality: number) =>
    set({
      exportQuality: Math.max(0.5, Math.min(1.0, quality)),
      lastExportVerified: null,
    }),
  setEstimatedSizeBytes: (size: number | null) => set({ estimatedSizeBytes: size }),
  setLastExportVerified: (result: ExportVerificationResult | null) =>
    set({ lastExportVerified: result }),

  wipeSession: () => {
    const prev = get();
    disposeMediaResources(prev.sourceObjectUrl, prev.imageBitmap);

    set({
      fileName: '',
      originalSizeBytes: 0,
      sourceObjectUrl: null,
      imageBitmap: null,
      dimensions: null,
      metadataReport: null,
      isDemoImage: false,
      watermark: { ...DEFAULT_WATERMARK },
      redactions: [],
      undoStack: [],
      redoStack: [],
      activeTool: 'NONE',
      activeEffect: 'BLUR',
      brushSizeRatio: 0.035,
      exportFormat: 'image/jpeg',
      exportQuality: 0.85,
      estimatedSizeBytes: null,
      lastExportVerified: null,
      wipeVersion: prev.wipeVersion + 1,
    });
  },
}));
