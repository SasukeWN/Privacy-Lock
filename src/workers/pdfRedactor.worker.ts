import { buildSanitizedPdf, type FlattenedPageImage } from '../engines/pdf/index.ts';
import type { PdfSanitizationReport, RedactionBox } from '../types/airlock.ts';

export type PdfWorkerInMessage =
  | {
      type: 'START';
      originalBytes: Uint8Array;
      originalFileName: string;
      redactionBoxes: RedactionBox[];
      flattenAllPages: boolean;
    }
  | {
      type: 'FLATTENED_PAGE_DATA';
      pageNumber: number;
      imageBytes: Uint8Array;
      mimeType: 'image/jpeg' | 'image/png';
    }
  | {
      type: 'FLATTENED_PAGE_ERROR';
      pageNumber: number;
      message: string;
    }
  | {
      type: 'CANCEL';
    };

export type PdfWorkerOutMessage =
  | {
      type: 'REQUEST_FLATTEN_PAGE';
      pageNumber: number;
      widthPts: number;
      heightPts: number;
      boxes: RedactionBox[];
    }
  | {
      type: 'PROGRESS';
      completed: number;
      total: number;
    }
  | {
      type: 'COMPLETE';
      sanitizedBytes: Uint8Array;
      report: PdfSanitizationReport;
    }
  | {
      type: 'CANCELLED';
    }
  | {
      type: 'ERROR';
      message: string;
    };

interface WorkerGlobalScopeLike {
  postMessage(message: PdfWorkerOutMessage, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<PdfWorkerInMessage>) => void) | null;
}

const workerScope = self as unknown as WorkerGlobalScopeLike;

let cancelled = false;
let pendingResolve: ((value: FlattenedPageImage) => void) | null = null;
let pendingReject: ((reason: Error) => void) | null = null;

function requestPageFromMainThread(
  pageNumber: number,
  pageBoxes: readonly RedactionBox[],
  widthPts: number,
  heightPts: number,
): Promise<FlattenedPageImage> {
  return new Promise<FlattenedPageImage>((resolve, reject) => {
    pendingResolve = resolve;
    pendingReject = reject;

    const msg: PdfWorkerOutMessage = {
      type: 'REQUEST_FLATTEN_PAGE',
      pageNumber,
      widthPts,
      heightPts,
      boxes: [...pageBoxes],
    };
    workerScope.postMessage(msg);
  });
}

workerScope.onmessage = async (event: MessageEvent<PdfWorkerInMessage>) => {
  const payload = event.data;

  if (payload.type === 'CANCEL') {
    cancelled = true;
    if (pendingReject) {
      pendingReject(new Error('REDACTION_CANCELLED'));
      pendingResolve = null;
      pendingReject = null;
    }
    return;
  }

  if (payload.type === 'FLATTENED_PAGE_DATA') {
    if (pendingResolve) {
      const resolve = pendingResolve;
      pendingResolve = null;
      pendingReject = null;
      resolve({
        imageBytes: payload.imageBytes,
        mimeType: payload.mimeType,
      });
    }
    return;
  }

  if (payload.type === 'FLATTENED_PAGE_ERROR') {
    if (pendingReject) {
      const reject = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      reject(new Error(payload.message));
    }
    return;
  }

  if (payload.type === 'START') {
    cancelled = false;
    try {
      const { sanitizedBytes, report } = await buildSanitizedPdf({
        originalBytes: payload.originalBytes,
        originalFileName: payload.originalFileName,
        redactionBoxes: payload.redactionBoxes,
        flattenAllPages: payload.flattenAllPages,
        shouldCancel: () => cancelled,
        renderFlattenedPage: (pageNumber, pageBoxes, widthPts, heightPts) =>
          requestPageFromMainThread(pageNumber, pageBoxes, widthPts, heightPts),
        onProgress: (completed, total) => {
          const progressMsg: PdfWorkerOutMessage = {
            type: 'PROGRESS',
            completed,
            total,
          };
          workerScope.postMessage(progressMsg);
        },
      });

      const completeMsg: PdfWorkerOutMessage = {
        type: 'COMPLETE',
        sanitizedBytes,
        report,
      };
      workerScope.postMessage(completeMsg, [sanitizedBytes.buffer]);
    } catch (error) {
      if (error instanceof Error && error.message === 'REDACTION_CANCELLED') {
        const cancelMsg: PdfWorkerOutMessage = { type: 'CANCELLED' };
        workerScope.postMessage(cancelMsg);
      } else {
        const errMsg: PdfWorkerOutMessage = {
          type: 'ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal menyusun ulang dokumen PDF teredaksi.',
        };
        workerScope.postMessage(errMsg);
      }
    }
  }
};
