/**
 * Browser-side image compression: every photo is resized (max side 1600 px) and re-encoded
 * as JPEG before upload, so Storage never receives oversized files.
 * Works with photos from phones (gallery or camera, including files without a MIME type) and computers.
 */
import { LIMITS } from '../config/app-config.js';
import { AppError } from '../core/errors.js';

/** Image extensions accepted when the browser gives the file no MIME type (some Android galleries). */
const IMAGE_EXTENSION = /\.(jpe?g|jfif|png|webp|gif|heic|heif|avif|bmp)$/i;
const HEIC = /^image\/hei[cf]$|\.hei[cf]$/i;

/**
 * True when a selected file looks like an image: an image/* type, or no type and an image extension.
 * Pure helper (tested).
 * @param {{ type?: string, name?: string }} file
 */
export function isImageFile(file) {
  const type = String(file?.type ?? '').toLowerCase();
  if (type) return type.startsWith('image/');
  return IMAGE_EXTENSION.test(String(file?.name ?? ''));
}

/** True for HEIC/HEIF photos (iPhone), by type or by extension. Pure helper (tested). */
export function isHeic(file) {
  return HEIC.test(String(file?.type ?? '')) || HEIC.test(String(file?.name ?? ''));
}

/**
 * @param {Blob} file
 * @param {{ maxSide: number, quality: number }} [options] defaults to asset photos (LIMITS.image)
 * @returns {Promise<Blob>} JPEG blob
 */
export async function compressImage(file, { maxSide, quality } = LIMITS.image) {
  if (!(file instanceof Blob) || !isImageFile(file)) {
    throw new AppError('El archivo no es una foto. Elija una imagen (JPG, PNG, WEBP o HEIC).', { code: 'app/image-type' });
  }
  if (file.size > LIMITS.image.maxInputBytes) {
    const megabytes = Math.round(LIMITS.image.maxInputBytes / (1024 * 1024));
    throw new AppError(`La imagen es demasiado grande (máximo ${megabytes} MB).`, { code: 'app/image-size' });
  }

  const source = await decode(file);
  try {
    return await canvasToJpeg(drawScaled(source, maxSide), quality);
  } finally {
    source.close?.();
  }
}

/**
 * The decoded image (ImageBitmap or <img>) on a canvas: whole picture, aspect ratio kept, at most
 * `maxSide` px, white background (transparent PNGs become white, not black, in JPEG).
 */
function drawScaled(source, maxSide) {
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (!width || !height) throw new AppError('No se pudo leer la imagen. Pruebe con otra foto.', { code: 'app/image-decode' });
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new AppError('Su navegador no puede procesar imágenes.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Decodes honouring EXIF orientation (phone photos are stored sideways with an orientation tag):
 * createImageBitmap first, then an <img> element (older Safari, formats createImageBitmap rejects).
 */
async function decode(file) {
  let firstError = null;
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (error) {
      firstError = error;
    }
  }
  try {
    return await loadImageElement(file);
  } catch (error) {
    const cause = firstError ?? error;
    if (isHeic(file)) {
      throw new AppError(
        'Esta computadora no puede abrir fotos HEIC del iPhone. Súbala desde el mismo teléfono, o en el iPhone elija Ajustes › Cámara › Formatos › «Más compatible».',
        { code: 'app/image-heic', cause },
      );
    }
    throw new AppError('No se pudo leer la imagen. Pruebe con otra foto.', { code: 'app/image-decode', cause });
  }
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = (error) => {
      URL.revokeObjectURL(url);
      reject(error);
    };
    image.src = url;
  });
}

/**
 * Downloads an image for a PDF: the whole photo (not cropped), scaled to at most `maxSide` px and
 * re-encoded as JPEG on a white background. The server must allow CORS (Storage needs a bucket policy).
 * @param {string} url
 * @param {{ maxSide?: number, quality?: number }} [options]
 * @returns {Promise<{ data: string, ratio: number }>} "data:image/jpeg;base64,..." and width / height
 */
export async function loadImageForPdf(url, { maxSide = 600, quality = 0.8 } = {}) {
  const source = await decode(await download(url));
  try {
    const canvas = drawScaled(source, maxSide);
    return { data: canvas.toDataURL('image/jpeg', quality), ratio: canvas.width / canvas.height };
  } finally {
    source.close?.();
  }
}

/** fetch() of an image; the error code tells a CORS block (or no network) from an HTTP error. */
async function download(url) {
  let response;
  try {
    response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  } catch (cause) {
    // fetch() rejects with a TypeError when the server does not allow CORS (or there is no network).
    const code = navigator.onLine === false ? 'app/image-offline' : 'app/image-blocked';
    throw new AppError('No se pudo descargar la foto.', { code, cause });
  }
  if (!response.ok) {
    throw new AppError('No se pudo descargar la foto.', { code: `app/image-http-${response.status}` });
  }
  return response.blob();
}

export function canvasToJpeg(canvas, quality = LIMITS.image.quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new AppError('No se pudo procesar la imagen.'))),
      'image/jpeg',
      quality,
    );
  });
}
