import React, { useEffect, useRef, useState } from 'react';
import { Upload, Image as ImageIcon, RefreshCw } from 'lucide-react';
import { formatBytes, renderElaHeatmap } from '../lib/forensics';
import type { ExifReport } from '../types/verification';

interface ImageForensicsViewerProps {
  previewUrl: string | null;
  exif: ExifReport | null;
  onSelectFile: (file: File) => void;
  onClearImage?: () => void;
  isLoadingExif?: boolean;
}

type ViewMode = 'original' | 'ela' | 'split';

export const ImageForensicsViewer: React.FC<ImageForensicsViewerProps> = ({
  previewUrl,
  exif,
  onSelectFile,
  isLoadingExif = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const elaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('original');
  const [elaScale, setElaScale] = useState(14);
  const [splitPercent, setSplitPercent] = useState(50);
  const [imageError, setImageError] = useState(false);
  const [elaError, setElaError] = useState<string | null>(null);
  const [elaBusy, setElaBusy] = useState(false);

  useEffect(() => {
    setImageError(false);
    setElaError(null);
  }, [previewUrl]);

  useEffect(() => {
    if (!previewUrl || (viewMode !== 'ela' && viewMode !== 'split') || !elaCanvasRef.current) {
      return;
    }
    let cancelled = false;
    setElaBusy(true);
    setElaError(null);
    renderElaHeatmap(previewUrl, elaCanvasRef.current, elaScale, 0.75)
      .catch((err) => {
        if (!cancelled) {
          setElaError(err instanceof Error ? err.message : 'Unable to generate ELA map.');
        }
      })
      .finally(() => {
        if (!cancelled) setElaBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [previewUrl, viewMode, elaScale]);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    onSelectFile(file);
  };

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {!previewUrl ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`flex min-h-[300px] cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-6 py-12 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
            isDragging
              ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
              : 'border-[#CBC6BC] bg-[#FAFAF8] hover:border-[#8C887E] hover:bg-white'
          }`}
        >
          <Upload className="mb-3 h-6 w-6 text-[#5C5A54]" strokeWidth={1.6} />
          <p className="text-[15px] font-medium text-[#171715]">
            Drop an image to inspect, or click to browse
          </p>
          <p className="mt-1.5 text-xs text-[#6B6860]">
            JPEG, PNG, or WebP up to 8 MB · EXIF &amp; Error Level Analysis run locally
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Forensic View Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DC] bg-[#F2F0EA] p-0.5"
              role="group"
              aria-label="Image inspection mode"
            >
              {(['original', 'ela', 'split'] as ViewMode[]).map((mode) => {
                const label =
                  mode === 'original'
                    ? 'Original'
                    : mode === 'ela'
                      ? 'ELA Map'
                      : 'Split Compare';
                const active = viewMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                      active
                        ? 'bg-white text-[#171715] shadow-xs'
                        : 'text-[#5C5A54] hover:text-[#171715]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-[#5C5A54] transition-colors hover:bg-[#EFECE6] hover:text-[#171715] whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Replace Image
            </button>
          </div>

          {/* Viewport Frame */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`relative aspect-[16/10] w-full overflow-hidden rounded-md border bg-[#1C1B18] ${
              isDragging ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/30' : 'border-[#E5E2DC]'
            }`}
          >
            {imageError ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#EFECE6] px-6 text-center text-[#5C5A54]">
                <ImageIcon className="h-8 w-8 opacity-60" />
                <p className="text-sm font-medium">Image preview unavailable</p>
                <p className="text-xs">{exif?.fileName ?? 'Replace file to continue'}</p>
              </div>
            ) : (
              <>
                <img
                  src={previewUrl}
                  alt={exif?.fileName ?? 'Image under verification'}
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className={`h-full w-full object-contain ${
                    viewMode === 'ela' ? 'invisible' : 'visible'
                  }`}
                />

                {/* ELA Canvas Layer */}
                <canvas
                  ref={elaCanvasRef}
                  aria-label="Error Level Analysis forensic heatmap"
                  className={`pointer-events-none absolute inset-0 h-full w-full object-contain transition-opacity duration-150 ${
                    viewMode === 'original' ? 'opacity-0' : 'opacity-100'
                  }`}
                  style={
                    viewMode === 'split'
                      ? { clipPath: `inset(0 0 0 ${splitPercent}%)` }
                      : undefined
                  }
                />

                {/* Split compare divider line */}
                {viewMode === 'split' && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-px bg-white/90 shadow-sm"
                    style={{ left: `${splitPercent}%` }}
                  />
                )}

                {elaBusy && viewMode !== 'original' && (
                  <div className="pointer-events-none absolute right-3 top-3 rounded bg-black/75 px-2.5 py-1 font-mono-data text-[11px] text-white">
                    Computing ELA...
                  </div>
                )}

                {elaError && viewMode !== 'original' && (
                  <div className="absolute inset-x-4 bottom-4 rounded bg-[#B91C1C]/90 px-3 py-2 text-xs text-white">
                    {elaError}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Sliders when ELA or Split is active */}
          {viewMode !== 'original' && (
            <div className="flex flex-col gap-2.5 border-t border-[#E5E2DC] pt-3">
              <div className="flex items-center justify-between gap-4">
                <label
                  htmlFor="ela-scale-slider"
                  className="text-xs font-medium text-[#4A4842] whitespace-nowrap"
                >
                  ELA Amplification
                </label>
                <input
                  id="ela-scale-slider"
                  type="range"
                  min={4}
                  max={30}
                  step={1}
                  value={elaScale}
                  onChange={(e) => setElaScale(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-[#1D4ED8]"
                />
                <span className="w-9 text-right font-mono-data text-xs text-[#171715]">
                  {elaScale}×
                </span>
              </div>

              {viewMode === 'split' && (
                <div className="flex items-center justify-between gap-4">
                  <label
                    htmlFor="split-compare-slider"
                    className="text-xs font-medium text-[#4A4842] whitespace-nowrap"
                  >
                    Split Position
                  </label>
                  <input
                    id="split-compare-slider"
                    type="range"
                    min={10}
                    max={90}
                    step={1}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer accent-[#1D4ED8]"
                  />
                  <span className="w-9 text-right font-mono-data text-xs text-[#171715]">
                    {splitPercent}%
                  </span>
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-[#6B6860]">
                ELA compares the image against a 75%-quality JPEG re-encode. Brighter amber and
                white regions indicate higher compression delta — useful as a forensic clue, not
                standalone proof of tampering.
              </p>
            </div>
          )}

          {/* Clean unboxed metadata strip */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono-data text-[11px] text-[#6B6860]">
            {isLoadingExif ? (
              <span>Parsing image headers and SHA-256 fingerprint...</span>
            ) : exif ? (
              <>
                <span className="truncate max-w-[180px] text-[#171715]">{exif.fileName}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {exif.width}×{exif.height} ({exif.aspectRatio})
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(exif.fileSizeBytes)}</span>
                <span aria-hidden="true">·</span>
                <span>{exif.hasExif ? 'EXIF found' : 'No EXIF'}</span>
                <span aria-hidden="true">·</span>
                <span>ELA mean {exif.elaMetrics.meanError}</span>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
