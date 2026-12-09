import { useRef } from 'react';
import { useImageStore } from '../../stores/useImageStore.ts';
import type { ToastVariant } from '../shared/Toast.tsx';
import { BrushToolbar } from './BrushToolbar.tsx';
import { ExifInspector } from './ExifInspector.tsx';
import { ExportControls } from './ExportControls.tsx';
import { ImageCanvas, type ImageCanvasHandle } from './ImageCanvas.tsx';
import { ImageUploader } from './ImageUploader.tsx';
import { WatermarkControls } from './WatermarkControls.tsx';

interface WatermarkStudioProps {
  onToast: (text: string, variant?: ToastVariant) => void;
}

export function WatermarkStudio({ onToast }: WatermarkStudioProps) {
  const imageBitmap = useImageStore((s) => s.imageBitmap);
  const fileName = useImageStore((s) => s.fileName);
  const dimensions = useImageStore((s) => s.dimensions);
  const canvasRef = useRef<ImageCanvasHandle | null>(null);

  if (!imageBitmap || !dimensions) {
    return <ImageUploader onToast={onToast} />;
  }

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="airlock-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-gray-900">{fileName}</p>
          <p className="font-mono text-[11px] text-gray-500">
            {dimensions.width} × {dimensions.height} px
            {dimensions.wasDownscaled
              ? ` (di-downscale dari ${dimensions.originalWidth}×${dimensions.originalHeight}px)`
              : ''}
          </p>
        </div>
        <ImageUploader onToast={onToast} compact />
      </div>

      {/* Mobile-First Sticky Top Preview (<768px) + Desktop 2-Column Studio */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="airlock-card sticky top-[61px] z-20 h-[40vh] min-h-[240px] rounded-2xl p-2 md:top-[78px] md:col-span-7 md:h-[calc(100vh-140px)] md:min-h-[460px]">
          <ImageCanvas ref={canvasRef} />
        </div>

        <div className="space-y-4 md:col-span-5">
          <BrushToolbar />
          <WatermarkControls />
          <ExifInspector />
          <ExportControls canvasRef={canvasRef} onToast={onToast} />
        </div>
      </div>
    </div>
  );
}

export default WatermarkStudio;
