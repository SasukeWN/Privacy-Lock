export {
  PDF_INFO_KEYS,
  buildSanitizedPdf,
  inspectPdfMetadata,
  stripPdfMetadata,
  type BuildSanitizedPdfParams,
  type FlattenedPageImage,
  type PdfMetadataSnapshot,
  type RenderFlattenedPageFn,
} from './pdfSanitizer.ts';
export {
  clampNormalizedRect,
  findAutoPiiRedactionBoxes,
  findKeywordRedactionBoxes,
  mapPageMatchesToRedactionBoxes,
  pdfTextItemToNormalizedRect,
  type NormalizedRect,
  type PdfPageDimensions,
  type PdfTextItemInput,
  type TextMatchRange,
} from './textCoordMapper.ts';
