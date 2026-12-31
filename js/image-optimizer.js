/**
 * Client-side Image Validation & Optimization Helper
 * - Enforces allowed MIME types and raw size limits
 * - Resizes oversized photos to maxDimension while preserving aspect ratio
 * - Converts to WebP (or JPEG fallback) for fast website loading
 */

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB pre-optimization
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB post-optimization (matches Supabase Storage limit)

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateImageFile(file) {
  if (!file) {
    throw new Error('No file selected.');
  }
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error(`Unsupported file type (${file.type || 'unknown'}). Allowed: JPG, PNG, WebP, AVIF.`);
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error(`File "${file.name}" exceeds the 15 MB raw upload limit (${formatBytes(file.size)}).`);
  }
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Unable to decode image "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Image compression failed.'));
        else resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

/**
 * Optimizes an image file for web performance.
 * @param {File} file
 * @param {{ maxWidth?: number, maxHeight?: number, quality?: number, preferWebp?: boolean }} options
 */
export async function optimizeImageForWeb(file, options = {}) {
  validateImageFile(file);

  const {
    maxWidth = 1800,
    maxHeight = 1800,
    quality = 0.84,
    preferWebp = true,
  } = options;

  const img = await loadImageElement(file);
  const origWidth = img.naturalWidth || img.width;
  const origHeight = img.naturalHeight || img.height;

  const scale = Math.min(1, maxWidth / origWidth, maxHeight / origHeight);
  const targetWidth = Math.max(1, Math.round(origWidth * scale));
  const targetHeight = Math.max(1, Math.round(origHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser canvas context unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const targetMime = preferWebp ? 'image/webp' : (file.type === 'image/png' ? 'image/png' : 'image/jpeg');
  let blob = await canvasToBlob(canvas, targetMime, quality);

  // Fallback to JPEG if browser cannot encode WebP
  let finalMime = targetMime;
  if (blob.type !== targetMime) {
    finalMime = 'image/jpeg';
    blob = await canvasToBlob(canvas, finalMime, quality);
  }

  // If optimized result is still larger than raw (e.g. already tiny compressed PNG/JPG) and no resize occurred, keep original
  let finalBlob = blob;
  if (scale === 1 && blob.size > file.size && file.size <= MAX_UPLOAD_BYTES) {
    finalBlob = file;
    finalMime = file.type;
  }

  if (finalBlob.size > MAX_UPLOAD_BYTES) {
    // Re-compress with lower quality to stay under 5 MB limit
    finalBlob = await canvasToBlob(canvas, 'image/webp', 0.72);
    finalMime = finalBlob.type;
    if (finalBlob.size > MAX_UPLOAD_BYTES) {
      throw new Error(`Optimized image is still ${formatBytes(finalBlob.size)} (max 5 MB). Please choose a smaller image.`);
    }
  }

  const ext = finalMime === 'image/webp' ? 'webp' : finalMime === 'image/png' ? 'png' : 'jpg';
  const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'image';
  const optimizedFile = new File([finalBlob], `${baseName}.${ext}`, { type: finalMime });

  return {
    file: optimizedFile,
    width: targetWidth,
    height: targetHeight,
    originalSize: file.size,
    optimizedSize: optimizedFile.size,
    savedPercent: Math.max(0, Math.round((1 - optimizedFile.size / file.size) * 100)),
    mimeType: finalMime,
  };
}

export function slugifyFilename(name) {
  return String(name || 'media')
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'media';
}
