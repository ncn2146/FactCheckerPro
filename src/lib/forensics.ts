import exifr from 'exifr';
import type { ExifReport, ForensicFlag } from '../types/verification';

const SOFTWARE_SIGNATURES: Array<{ pattern: RegExp; label: string; severity: 'warning' | 'critical' }> = [
  { pattern: /photoshop|lightroom|gimp|affinity|snapseed|pixelmator|canva/i, label: 'Image Editing Software Detected', severity: 'warning' },
  { pattern: /midjourney|dall-?e|firefly|stable\s*diffusion|flux|ideogram|imagen|leonardo/i, label: 'Synthetic Generation Signature', severity: 'critical' },
  { pattern: /topaz|remini|gigapixel/i, label: 'AI Enhancement Tool Detected', severity: 'warning' },
];

function computeAspectRatio(width: number, height: number): string {
  if (!width || !height) return '—';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(width, height);
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);
  if (w > 40 || h > 40) {
    return `${(width / height).toFixed(2)}:1`;
  }
  return `${w}:${h}`;
}

async function computeSha256(buffer: ArrayBuffer): Promise<string> {
  try {
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return 'unavailable';
  }
}

function formatDateValue(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val.trim();
  }
  return null;
}

function formatExposureTime(val: unknown): string | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  if (val >= 1) return `${val.toFixed(1)}s`;
  return `1/${Math.round(1 / val)}s`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image for forensic inspection.'));
    img.src = src;
  });
}

export interface ElaCanvasResult {
  meanError: number;
  maxError: number;
  hotRegionPercent: number;
  qualityTested: number;
  summary: string;
}

/**
 * Generates a real pixel-level Error Level Analysis (ELA) difference heatmap
 * by re-encoding the image at a controlled JPEG quality level and amplifying
 * absolute RGB channel differences onto the target canvas.
 */
export async function renderElaHeatmap(
  imageSrc: string,
  targetCanvas: HTMLCanvasElement,
  scaleFactor = 12,
  jpegQuality = 0.75
): Promise<ElaCanvasResult> {
  const img = await loadImageElement(imageSrc);
  const maxDim = 960;
  const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || 640) * ratio));
  const height = Math.max(1, Math.round((img.naturalHeight || 360) * ratio));

  const origCanvas = document.createElement('canvas');
  origCanvas.width = width;
  origCanvas.height = height;
  const origCtx = origCanvas.getContext('2d');
  if (!origCtx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  origCtx.drawImage(img, 0, 0, width, height);
  const origData = origCtx.getImageData(0, 0, width, height).data;

  // Re-encode at controlled JPEG quality
  const recompressedDataUrl = origCanvas.toDataURL('image/jpeg', jpegQuality);
  const recompressedImg = await loadImageElement(recompressedDataUrl);

  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d');
  if (!compCtx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  compCtx.drawImage(recompressedImg, 0, 0, width, height);
  const compData = compCtx.getImageData(0, 0, width, height).data;

  targetCanvas.width = width;
  targetCanvas.height = height;
  const outCtx = targetCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  const outImage = outCtx.createImageData(width, height);
  const out = outImage.data;

  let sumDiff = 0;
  let maxDiff = 0;
  let hotPixels = 0;
  const pixelCount = width * height;

  for (let i = 0; i < origData.length; i += 4) {
    const dr = Math.abs(origData[i] - compData[i]);
    const dg = Math.abs(origData[i + 1] - compData[i + 1]);
    const db = Math.abs(origData[i + 2] - compData[i + 2]);
    const avg = (dr + dg + db) / 3;

    sumDiff += avg;
    if (avg > maxDiff) maxDiff = avg;
    if (avg >= 14) hotPixels += 1;

    // Color-mapped forensic error visualization (deep slate -> amber -> crimson-white)
    const intensity = Math.min(255, avg * scaleFactor);
    if (intensity < 90) {
      out[i] = Math.round(intensity * 0.25);
      out[i + 1] = Math.round(intensity * 0.55);
      out[i + 2] = Math.round(45 + intensity * 1.4);
    } else if (intensity < 180) {
      const t = (intensity - 90) / 90;
      out[i] = Math.round(25 + t * 220);
      out[i + 1] = Math.round(50 + t * 130);
      out[i + 2] = Math.round(170 * (1 - t));
    } else {
      const t = (intensity - 180) / 75;
      out[i] = 250;
      out[i + 1] = Math.round(180 - t * 120 + t * 40);
      out[i + 2] = Math.round(25 + t * 200);
    }
    out[i + 3] = 255;
  }

  outCtx.putImageData(outImage, 0, 0);

  const meanError = Number((sumDiff / pixelCount).toFixed(2));
  const maxError = Number(maxDiff.toFixed(1));
  const hotRegionPercent = Number(((hotPixels / pixelCount) * 100).toFixed(2));

  let summary =
    'Compression error levels appear broadly uniform across the frame; no strong localized re-save anomalies stand out in ELA alone.';
  if (hotRegionPercent > 6) {
    summary =
      'Elevated high-error compression pockets detected. High-contrast edges or spliced overlays may exhibit uneven JPEG error levels—correlate with visual analysis.';
  } else if (hotRegionPercent > 2) {
    summary =
      'Moderate localized compression variance present, often caused by sharp edges, heavy sharpening, or selective post-processing.';
  }

  return {
    meanError,
    maxError,
    hotRegionPercent,
    qualityTested: Math.round(jpegQuality * 100),
    summary,
  };
}

export async function runExifForensics(
  fileOrBlob: Blob,
  fileName: string,
  previewUrl: string,
  claimedDateInput = ''
): Promise<ExifReport> {
  const start = Date.now();
  const buffer = await fileOrBlob.arrayBuffer();
  const sha256 = await computeSha256(buffer);
  const img = await loadImageElement(previewUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  let parsed: Record<string, unknown> | null = null;
  try {
    const result = await exifr.parse(buffer, {
      tiff: true,
      exif: true,
      gps: true,
      xmp: true,
      icc: false,
    });
    if (result && typeof result === 'object') {
      parsed = result as Record<string, unknown>;
    }
  } catch {
    parsed = null;
  }

  const rawTags: Record<string, string> = {};
  if (parsed) {
    for (const [k, v] of Object.entries(parsed)) {
      if (v == null || typeof v === 'object') {
        if (v instanceof Date && !Number.isNaN(v.getTime())) {
          rawTags[k] = v.toISOString();
        }
        continue;
      }
      const str = String(v).trim();
      if (str && str.length <= 140) {
        rawTags[k] = str;
      }
    }
  }

  const cameraMake = rawTags.Make || null;
  const cameraModel = rawTags.Model || null;
  const lensModel = rawTags.LensModel || null;
  const software = rawTags.Software || rawTags.CreatorTool || null;
  const dateTimeOriginal = formatDateValue(parsed?.DateTimeOriginal ?? parsed?.CreateDate);
  const modifyDate = formatDateValue(parsed?.ModifyDate);
  const iso = typeof parsed?.ISO === 'number' ? parsed.ISO : null;
  const exposureTime = formatExposureTime(parsed?.ExposureTime);
  const fNumber =
    typeof parsed?.FNumber === 'number' ? `f/${parsed.FNumber.toFixed(1)}` : null;
  const focalLength =
    typeof parsed?.FocalLength === 'number' ? `${parsed.FocalLength}mm` : null;
  const colorSpace = rawTags.ColorSpace || null;

  const lat = parsed?.latitude;
  const lng = parsed?.longitude;
  const gps =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
      ? { latitude: Number(lat.toFixed(5)), longitude: Number(lng.toFixed(5)) }
      : null;

  const hasExif = Boolean(
    cameraMake || cameraModel || software || dateTimeOriginal || gps || Object.keys(rawTags).length > 3
  );

  const flags: ForensicFlag[] = [];
  if (!hasExif) {
    flags.push({
      severity: 'warning',
      label: 'EXIF Metadata Absent',
      detail:
        'Camera and capture headers are missing. Most social platforms and messaging apps strip EXIF, so absence alone does not prove manipulation.',
    });
  } else {
    flags.push({
      severity: 'info',
      label: 'Capture Headers Present',
      detail: `Parsed ${Object.keys(rawTags).length} embedded metadata tags from the image container.`,
    });
  }

  if (software) {
    for (const sig of SOFTWARE_SIGNATURES) {
      if (sig.pattern.test(software)) {
        flags.push({
          severity: sig.severity,
          label: sig.label,
          detail: `Embedded Software header references "${software}".`,
        });
      }
    }
  }

  if (dateTimeOriginal && modifyDate) {
    const origMs = Date.parse(dateTimeOriginal);
    const modMs = Date.parse(modifyDate);
    if (!Number.isNaN(origMs) && !Number.isNaN(modMs) && modMs - origMs > 24 * 3600 * 1000) {
      const days = Math.round((modMs - origMs) / (24 * 3600 * 1000));
      flags.push({
        severity: 'warning',
        label: 'Post-Capture Modification Gap',
        detail: `File modification timestamp is ${days} days after DateTimeOriginal.`,
      });
    }
  }

  if (dateTimeOriginal && claimedDateInput.trim()) {
    const origMs = Date.parse(dateTimeOriginal);
    const claimedMs = Date.parse(claimedDateInput);
    if (!Number.isNaN(origMs) && !Number.isNaN(claimedMs)) {
      const diffDays = Math.abs(Math.round((claimedMs - origMs) / (24 * 3600 * 1000)));
      if (diffDays > 7) {
        flags.push({
          severity: 'critical',
          label: 'Temporal EXIF Mismatch',
          detail: `Embedded capture date (${dateTimeOriginal.slice(0, 10)}) differs from the claimed date (${claimedDateInput}) by ${diffDays} days.`,
        });
      }
    }
  }

  if (gps) {
    flags.push({
      severity: 'info',
      label: 'GPS Coordinates Embedded',
      detail: `Geo-tag found at ${gps.latitude}, ${gps.longitude}. Cross-check against the caption location.`,
    });
  }

  // Compute baseline ELA metrics offscreen
  const offscreen = document.createElement('canvas');
  let elaMetrics = {
    meanError: 0,
    maxError: 0,
    hotRegionPercent: 0,
    qualityTested: 75,
    summary: 'ELA heatmap ready in the viewer toggle.',
  };
  try {
    elaMetrics = await renderElaHeatmap(previewUrl, offscreen, 12, 0.75);
  } catch {
    // Keep safe baseline if canvas failed
  }

  return {
    fileName,
    mimeType: fileOrBlob.type || 'image/jpeg',
    fileSizeBytes: fileOrBlob.size,
    width,
    height,
    aspectRatio: computeAspectRatio(width, height),
    sha256,
    hasExif,
    cameraMake,
    cameraModel,
    lensModel,
    software,
    dateTimeOriginal,
    modifyDate,
    iso,
    exposureTime,
    fNumber,
    focalLength,
    colorSpace,
    gps,
    rawTags,
    flags,
    elaMetrics,
    durationMs: Date.now() - start,
  };
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read image bytes.'));
    reader.readAsDataURL(blob);
  });
}

export async function createThumbnailDataUrl(src: string, maxWidth = 320): Promise<string> {
  try {
    const img = await loadImageElement(src);
    const scale = Math.min(1, maxWidth / (img.naturalWidth || maxWidth));
    const width = Math.max(1, Math.round((img.naturalWidth || maxWidth) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 200) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return src;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
