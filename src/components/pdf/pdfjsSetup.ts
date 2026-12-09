import { GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let isConfigured = false;

/**
 * Configures pdfjs-dist to load its worker exclusively from the local Vite
 * bundled asset (zero external CDN requests, offline-ready).
 */
export function ensurePdfWorkerConfigured(): void {
  if (!isConfigured) {
    GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    isConfigured = true;
  }
}
