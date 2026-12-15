import { MAX_IMAGE_DATA_URL_CHARS } from './richText';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
export const MAX_RAW_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB raw upload ceiling

export interface PreparedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  approxBytes: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Berkas tidak dapat dimuat sebagai gambar.'));
    img.src = src;
  });
}

function encodeCanvasImage(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/jpeg' | 'image/png',
  quality?: number
): string | null {
  try {
    const url = canvas.toDataURL(mime, quality);
    if (!url.startsWith(`data:${mime};base64,`)) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

/**
 * Validates, resizes, and compresses an uploaded raster image (PNG, JPG/JPEG, WebP)
 * so it remains crisp in the editor and exports while fitting safely inside Firestore limits.
 */
export async function prepareUploadedImage(
  file: File,
  maxAllowedDataUrlChars = MAX_IMAGE_DATA_URL_CHARS
): Promise<PreparedImageResult> {
  const mime = (file.type || '').toLowerCase();
  const validMime = ALLOWED_IMAGE_MIME_TYPES.has(mime);
  const validExt = ALLOWED_IMAGE_EXTENSIONS.test(file.name || '');

  if (!validMime && !validExt) {
    throw new Error('Format gambar harus PNG, JPG/JPEG, atau WebP.');
  }
  if (mime === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) {
    throw new Error('Format SVG tidak didukung demi keamanan.');
  }
  if (file.size <= 0) {
    throw new Error('Berkas gambar kosong.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Ukuran file gambar terlalu besar (maksimal 5 MB).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadHtmlImage(rawDataUrl);
  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);

  // If already a small PNG/JPEG/WebP under budget and reasonable dimensions, keep directly
  const preferredBudget = Math.min(maxAllowedDataUrlChars, 88000);
  if (
    rawDataUrl.length <= preferredBudget &&
    natW <= 1080 &&
    natH <= 1080 &&
    /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawDataUrl)
  ) {
    const normalizedUrl = rawDataUrl.replace(/^data:image\/jpg;/i, 'data:image/jpeg;');
    return {
      dataUrl: normalizedUrl,
      width: natW,
      height: natH,
      approxBytes: normalizedUrl.length,
    };
  }

  const maxSides = [960, 760, 580];
  const qualities = [0.82, 0.7, 0.56];

  for (const maxSide of maxSides) {
    const scale = Math.min(1, maxSide / Math.max(natW, natH));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Peramban tidak mendukung pemrosesan gambar.');
    }

    // Preserve PNG transparency if small enough, otherwise draw on warm white for JPEG
    if (mime === 'image/png') {
      ctx.clearRect(0, 0, targetW, targetH);
      const pngCandidate = encodeCanvasImage(canvas, 'image/png');
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const pngEncoded = encodeCanvasImage(canvas, 'image/png');
      if (pngEncoded && pngEncoded.length <= preferredBudget) {
        return {
          dataUrl: pngEncoded,
          width: targetW,
          height: targetH,
          approxBytes: pngEncoded.length,
        };
      }
      void pngCandidate;
    } else {
      ctx.drawImage(img, 0, 0, targetW, targetH);
    }

    // Try WebP first (supports transparency too), then JPEG fallback
    for (const q of qualities) {
      const webpUrl = encodeCanvasImage(canvas, 'image/webp', q);
      if (webpUrl && webpUrl.length <= preferredBudget) {
        return {
          dataUrl: webpUrl,
          width: targetW,
          height: targetH,
          approxBytes: webpUrl.length,
        };
      }

      // Draw opaque warm paper background before JPEG so transparent PNGs don't turn black
      const jpegCanvas = document.createElement('canvas');
      jpegCanvas.width = targetW;
      jpegCanvas.height = targetH;
      const jCtx = jpegCanvas.getContext('2d');
      if (jCtx) {
        jCtx.fillStyle = '#FFFFFF';
        jCtx.fillRect(0, 0, targetW, targetH);
        jCtx.drawImage(img, 0, 0, targetW, targetH);
        const jpegUrl = encodeCanvasImage(jpegCanvas, 'image/jpeg', q);
        if (jpegUrl && jpegUrl.length <= preferredBudget) {
          return {
            dataUrl: jpegUrl,
            width: targetW,
            height: targetH,
            approxBytes: jpegUrl.length,
          };
        }
      }
    }
  }

  throw new Error(
    'Gambar masih terlalu besar setelah dikompresi atau ruang penyimpanan bab ini hampir penuh. Coba pilih gambar lebih kecil atau gunakan URL gambar.'
  );
}
