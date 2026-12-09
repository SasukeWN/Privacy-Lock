import { create } from 'zustand';
import type { PdfSanitizationReport, RedactionBox } from '../types/airlock.ts';

export type PdfExportDpi = 150 | 200 | 300;

export interface PdfLoadMetadata {
  fileName: string;
  originalBytes: Uint8Array;
  totalPages: number;
  sourceMetadataKeys: string[];
  sourceHasXmp: boolean;
}

export interface PdfStoreState {
  fileName: string;
  originalBytes: Uint8Array | null;
  originalSizeBytes: number;
  totalPages: number;
  currentPage: number;
  zoom: number;
  dpi: PdfExportDpi;
  flattenAllPages: boolean;
  redactionBoxes: RedactionBox[];
  sourceMetadataKeys: string[];
  sourceHasXmp: boolean;
  searchQuery: string;

  isExporting: boolean;
  exportProgress: { completed: number; total: number } | null;
  lastReport: PdfSanitizationReport | null;
  sanitizedObjectUrl: string | null;
  wipeVersion: number;

  setDocument: (payload: PdfLoadMetadata) => void;
  setCurrentPage: (page: number) => void;
  setZoom: (zoom: number) => void;
  setDpi: (dpi: PdfExportDpi) => void;
  setFlattenAllPages: (flatten: boolean) => void;
  addRedactionBox: (box: RedactionBox) => void;
  addRedactionBoxes: (boxes: RedactionBox[]) => void;
  removeRedactionBox: (id: string) => void;
  clearPageRedactions: (pageNumber: number) => void;
  clearAllRedactions: () => void;
  setSearchQuery: (query: string) => void;
  setIsExporting: (exporting: boolean) => void;
  setExportProgress: (progress: { completed: number; total: number } | null) => void;
  setExportResult: (report: PdfSanitizationReport, sanitizedBytes: Uint8Array) => void;
  clearExportResult: () => void;
  wipeSession: () => void;
}

function revokeUrlSafe(url: string | null): void {
  if (url) {
    URL.revokeObjectURL(url);
  }
}

// RAM-only Zustand store: intentionally NO persist middleware and NO web storage.
export const usePdfStore = create<PdfStoreState>((set, get) => ({
  fileName: '',
  originalBytes: null,
  originalSizeBytes: 0,
  totalPages: 0,
  currentPage: 1,
  zoom: 1.0,
  dpi: 200,
  flattenAllPages: false,
  redactionBoxes: [],
  sourceMetadataKeys: [],
  sourceHasXmp: false,
  searchQuery: '',

  isExporting: false,
  exportProgress: null,
  lastReport: null,
  sanitizedObjectUrl: null,
  wipeVersion: 0,

  setDocument: (payload: PdfLoadMetadata) => {
    const prev = get();
    revokeUrlSafe(prev.sanitizedObjectUrl);
    const safeCopy = payload.originalBytes.slice();

    set({
      fileName: payload.fileName,
      originalBytes: safeCopy,
      originalSizeBytes: safeCopy.byteLength,
      totalPages: payload.totalPages,
      currentPage: 1,
      redactionBoxes: [],
      sourceMetadataKeys: payload.sourceMetadataKeys,
      sourceHasXmp: payload.sourceHasXmp,
      searchQuery: '',
      isExporting: false,
      exportProgress: null,
      lastReport: null,
      sanitizedObjectUrl: null,
    });
  },

  setCurrentPage: (page: number) =>
    set((state) => ({
      currentPage: Math.max(1, Math.min(Math.max(1, state.totalPages), page)),
    })),

  setZoom: (zoom: number) =>
    set({
      zoom: Math.max(0.5, Math.min(2.0, Number(zoom.toFixed(2)))),
    }),

  setDpi: (dpi: PdfExportDpi) => set({ dpi }),
  setFlattenAllPages: (flattenAllPages: boolean) => set({ flattenAllPages }),

  addRedactionBox: (box: RedactionBox) =>
    set((state) => ({
      redactionBoxes: [...state.redactionBoxes, box],
    })),

  addRedactionBoxes: (boxes: RedactionBox[]) =>
    set((state) => {
      if (boxes.length === 0) {
        return state;
      }
      const existingIds = new Set(state.redactionBoxes.map((b) => b.id));
      const uniqueNew = boxes.filter((b) => !existingIds.has(b.id));
      return {
        redactionBoxes: [...state.redactionBoxes, ...uniqueNew],
      };
    }),

  removeRedactionBox: (id: string) =>
    set((state) => ({
      redactionBoxes: state.redactionBoxes.filter((b) => b.id !== id),
    })),

  clearPageRedactions: (pageNumber: number) =>
    set((state) => ({
      redactionBoxes: state.redactionBoxes.filter((b) => b.pageNumber !== pageNumber),
    })),

  clearAllRedactions: () => set({ redactionBoxes: [] }),
  setSearchQuery: (searchQuery: string) => set({ searchQuery }),
  setIsExporting: (isExporting: boolean) => set({ isExporting }),
  setExportProgress: (exportProgress: { completed: number; total: number } | null) =>
    set({ exportProgress }),

  setExportResult: (report: PdfSanitizationReport, sanitizedBytes: Uint8Array) => {
    const prev = get();
    revokeUrlSafe(prev.sanitizedObjectUrl);
    const copy = sanitizedBytes.slice();
    const blob = new Blob([copy], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);

    set({
      isExporting: false,
      exportProgress: null,
      lastReport: report,
      sanitizedObjectUrl: url,
    });
  },

  clearExportResult: () => {
    const prev = get();
    revokeUrlSafe(prev.sanitizedObjectUrl);
    set({
      lastReport: null,
      sanitizedObjectUrl: null,
    });
  },

  wipeSession: () => {
    const prev = get();
    revokeUrlSafe(prev.sanitizedObjectUrl);

    set({
      fileName: '',
      originalBytes: null,
      originalSizeBytes: 0,
      totalPages: 0,
      currentPage: 1,
      zoom: 1.0,
      dpi: 200,
      flattenAllPages: false,
      redactionBoxes: [],
      sourceMetadataKeys: [],
      sourceHasXmp: false,
      searchQuery: '',
      isExporting: false,
      exportProgress: null,
      lastReport: null,
      sanitizedObjectUrl: null,
      wipeVersion: prev.wipeVersion + 1,
    });
  },
}));
