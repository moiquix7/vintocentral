/**
 * Takes a photo with the device camera (getUserMedia) inside a modal.
 * Resolves with a JPEG Blob, or null if the user cancels.
 * Requires HTTPS (GitHub Pages / Firebase Hosting) or localhost.
 *
 * Phones and computers:
 * - the video is started explicitly (muted + playsInline + play()): iPhone/iPad show a black box otherwise;
 * - «Capturar» stays disabled ("Preparando cámara…") until the first frame arrives;
 * - when the requested camera (rear / front) does not exist, e.g. a laptop webcam, any camera is used.
 */
import { h, icon } from '../core/dom.js';
import { AppError } from '../core/errors.js';
import { openModal } from './dialog.js';
import { canvasToJpeg } from './image.js';

export function isCameraSupported() {
  return Boolean(navigator.mediaDevices?.getUserMedia) && window.isSecureContext;
}

const FALLBACK_HINT = ' Puede usar «Elegir foto»: en el celular también permite tomarla con la cámara.';
const CAMERA_ERRORS = Object.freeze({
  NotAllowedError: 'Permiso de cámara denegado. Habilítelo en la configuración del navegador.',
  SecurityError: 'El navegador no permite usar la cámara en esta página.',
  NotFoundError: 'No se encontró una cámara en este dispositivo.',
  NotReadableError: 'La cámara está siendo usada por otra aplicación. Ciérrela e intente de nuevo.',
  AbortError: 'La cámara no se pudo iniciar.',
});
/** Errors worth a second try with "any camera" (the requested one does not exist or is not compatible). */
const RETRY_ANY_CAMERA = new Set(['OverconstrainedError', 'NotFoundError', 'NotReadableError', 'TypeError']);

/** @param {'environment'|'user'} facing rear camera (articles) or front camera (profile) */
async function requestStream(facing) {
  const preferred = { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } };
  try {
    return await navigator.mediaDevices.getUserMedia({ video: preferred, audio: false });
  } catch (first) {
    if (RETRY_ANY_CAMERA.has(first?.name)) {
      try {
        return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (second) {
        throw cameraError(second);
      }
    }
    throw cameraError(first);
  }
}

function cameraError(cause) {
  const message = (CAMERA_ERRORS[cause?.name] ?? 'No se pudo abrir la cámara.') + FALLBACK_HINT;
  return new AppError(message, { code: 'app/camera', cause });
}

/** Current video frame as a JPEG Blob. */
function captureFrame(video) {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new AppError('Su navegador no puede procesar imágenes.');
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvasToJpeg(canvas, 0.92);
}

/**
 * @param {{ facing?: 'environment'|'user' }} [options]
 * @returns {Promise<Blob|null>}
 */
export async function takePhoto({ facing = 'environment' } = {}) {
  if (!isCameraSupported()) {
    throw new AppError(`La cámara no está disponible en este navegador.${FALLBACK_HINT}`, { code: 'app/camera' });
  }
  const stream = await requestStream(facing);
  const video = h('video', { class: 'camera-video', autoplay: true, playsinline: true, muted: true });
  // Properties, not only attributes: iOS Safari only autoplays a muted, inline video.
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;

  const status = h('p', { class: 'hint', role: 'status' }, 'Preparando cámara…');
  const captureButton = h('button', { type: 'button', class: 'btn btn-primary', disabled: true }, icon('camera'), 'Capturar');
  const ready = () => {
    if (!video.videoWidth) return;
    captureButton.disabled = false;
    status.textContent = 'Cuando la imagen se vea bien, presione «Capturar».';
  };
  video.addEventListener('loadedmetadata', ready);
  video.addEventListener('playing', ready);
  video.play().catch((error) => console.warn('[VintoCentral] camera preview could not autoplay', error));

  try {
    const blob = await openModal((close) => {
      captureButton.addEventListener('click', async () => {
        if (!video.videoWidth) return; // disabled until ready; double safety
        captureButton.disabled = true;
        try {
          close(await captureFrame(video));
        } catch (error) {
          console.warn('[VintoCentral] camera capture failed', error);
          status.textContent = 'No se pudo capturar la foto. Intente de nuevo.';
          captureButton.disabled = false;
        }
      });
      return {
        title: 'Tomar foto',
        body: h('div', { class: 'stack-tight' }, video, status),
        actions: [h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => close(null) }, 'Cancelar'), captureButton],
      };
    });
    return blob instanceof Blob ? blob : null;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
}
