/**
 * Building blocks shared by the two ways of registering an article: the full step-by-step form
 * (asset-form.view.js) and the senior-friendly "Modo fácil" (asset-easy.view.js).
 * - similarNames(): existing articles with a similar name, listed while typing (avoids duplicates).
 * - createPhotoState() / photoSection(): up to LIMITS.asset.photos photos, from the device or the camera,
 *   compressed before upload.
 * - reviewBox(): "Revise antes de guardar" summary.
 * - defaultDepartment(), missingCatalogsNotice().
 */
import { h, icon, inventoryLoader, mount } from '../../core/dom.js';
import { session } from '../../core/session.js';
import { notify, handleError } from '../../core/notify.js';
import { LIMITS } from '../../config/app-config.js';
import { compressImage } from '../../shared/image.js';
import { isCameraSupported, takePhoto } from '../../shared/camera.js';
import { formatNumber } from '../../shared/format.js';
import { assetStore } from './asset.store.js';
import { categoryStore, catalogLookups } from '../catalogs/catalog.store.js';
import { sanitizePhotos, findSimilarAssets } from './asset.model.js';
import { availabilityBadge, conditionBadge } from './asset-ui.js';

const L = LIMITS.asset;

/** The signed-in user's department, if it still exists. */
export function defaultDepartment() {
  const id = session.profile?.departmentId;
  return id && categoryStore.getById(id) ? id : '';
}

/**
 * Existing articles with a similar name, listed while typing. Choosing one shows its main data and a
 * link to open it, so the user can confirm whether the article is already registered.
 * @param {HTMLInputElement} nameInput
 * @param {string|null} excludeId the article being edited
 */
export function similarNames(nameInput, excludeId) {
  const title = h('p', { class: 'similar-title' });
  const list = h('ul', { class: 'similar-list' });
  const chosen = h('div', { class: 'similar-chosen', hidden: true });
  const box = h('section', { class: 'similar field--wide', hidden: true, 'aria-live': 'polite', 'aria-label': 'Artículos con nombre parecido' }, title, list, chosen);

  const where = (asset) => [catalogLookups.locationName(asset.locationId), asset.code].filter(Boolean).join(' · ');

  function choose(asset) {
    mount(
      chosen,
      h('p', null, h('strong', null, 'Ya registrado: '), asset.name),
      h(
        'dl',
        { class: 'details details--compact' },
        [
          ['Código', asset.code || '—'],
          ['Tipo de artículo', catalogLookups.typeName(asset.typeId)],
          ['Departamento', catalogLookups.categoryName(asset.categoryId)],
          ['Ubicación', catalogLookups.locationName(asset.locationId)],
          ['Estado', [conditionBadge(asset.condition), ' ', availabilityBadge(asset)]],
          ['Cantidad', formatNumber(asset.quantity)],
        ].map(([label, value]) => [h('dt', null, label), h('dd', null, value)]),
      ),
      h('p', { class: 'hint' }, 'Si es el mismo artículo, no lo registre de nuevo: ábralo y aumente su cantidad.'),
      h('a', { href: `#/assets/${encodeURIComponent(asset.id)}`, class: 'btn btn-secondary btn-small', target: '_blank', rel: 'noopener' }, 'Ver artículo (pestaña nueva)'),
    );
    chosen.hidden = false;
  }

  function update() {
    const matches = findSimilarAssets(assetStore.getAll(), nameInput.value, { excludeId });
    box.hidden = matches.length === 0;
    chosen.hidden = true;
    title.textContent = matches.length === 1 ? 'Ya existe 1 artículo con un nombre parecido:' : `Ya existen ${matches.length} artículos con un nombre parecido:`;
    mount(
      list,
      matches.map((asset) =>
        h(
          'li',
          null,
          h('button', { type: 'button', class: 'similar-item', onclick: () => choose(asset) }, h('strong', null, asset.name), h('small', { class: 'muted' }, where(asset))),
        ),
      ),
    );
  }

  let debounce = 0;
  nameInput.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(update, 200);
  });
  return { node: box, dispose: () => clearTimeout(debounce) };
}

/** Photo state: existing (already in Storage) + new (local blobs with preview URLs). */
export function createPhotoState(existing) {
  const kept = sanitizePhotos(existing);
  const removed = [];
  const added = []; // { blob, previewUrl }
  return {
    get count() {
      return kept.length + added.length;
    },
    kept,
    removed,
    added,
    removeKept(index) {
      removed.push(...kept.splice(index, 1));
    },
    removeAdded(index) {
      const [item] = added.splice(index, 1);
      if (item) URL.revokeObjectURL(item.previewUrl);
    },
    add(blob) {
      added.push({ blob, previewUrl: URL.createObjectURL(blob) });
    },
    dispose() {
      added.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    },
  };
}

/** Photo picker: gallery, camera, previews and «Quitar». */
export function photoSection(photos) {
  const list = h('ul', { class: 'gallery gallery--edit' });
  const status = h('p', { class: 'hint', role: 'status' });
  const fileInput = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
  const chooseButton = h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => fileInput.click() }, icon('image'), 'Elegir foto');
  const cameraButton = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('camera'), 'Tomar foto');
  // Without getUserMedia, mobile browsers still open the camera through the `capture` attribute.
  const captureInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });

  function draw() {
    const full = photos.count >= L.photos;
    status.textContent = `${photos.count} de ${L.photos} fotos.`;
    chooseButton.disabled = full;
    fileInput.disabled = full;
    cameraButton.disabled = full;
    captureInput.disabled = full;
    const item = (src, label, onRemove) =>
      h(
        'li',
        null,
        h('img', { src, alt: label }),
        h('button', { type: 'button', class: 'btn btn-danger btn-small', onclick: onRemove }, icon('trash'), 'Quitar'),
      );
    mount(
      list,
      photos.kept.map((p, i) => item(p.url, `Foto guardada ${i + 1}`, () => { photos.removeKept(i); draw(); })),
      photos.added.map((p, i) => item(p.previewUrl, `Foto nueva ${i + 1}`, () => { photos.removeAdded(i); draw(); })),
    );
  }

  async function addBlobs(blobs) {
    for (const blob of blobs) {
      if (photos.count >= L.photos) {
        notify.info(`Máximo ${L.photos} fotos por artículo.`);
        break;
      }
      try {
        mount(status, inventoryLoader({ label: 'Procesando foto…', size: 'small' }));
        photos.add(await compressImage(blob));
      } catch (error) {
        handleError(error, 'photo');
      }
    }
    draw();
  }

  const onFiles = (event) => {
    addBlobs([...event.target.files]);
    event.target.value = '';
  };
  fileInput.addEventListener('change', onFiles);
  captureInput.addEventListener('change', onFiles);
  cameraButton.addEventListener('click', async () => {
    if (!isCameraSupported()) {
      captureInput.click();
      return;
    }
    try {
      const blob = await takePhoto();
      if (blob) await addBlobs([blob]);
    } catch (error) {
      handleError(error, 'camera');
    }
  });

  draw();
  return h(
    'div',
    { class: 'field--wide stack-tight' },
    h('p', { class: 'hint' }, `Hasta ${L.photos} fotos. Se reducen automáticamente para ahorrar espacio.`),
    list,
    status,
    h('div', { class: 'button-row' }, chooseButton, fileInput, cameraButton, captureInput),
  );
}

/**
 * "Revise antes de guardar": the data as it will be saved. Each view decides which rows to show.
 * @returns {{ node: HTMLElement, update: (rows: Array<[string, string]>) => void }}
 */
export function reviewBox() {
  const list = h('dl', { class: 'details details--compact' });
  const node = h('section', { class: 'field--wide review', 'aria-label': 'Resumen' }, h('h3', null, 'Revise antes de guardar'), list);
  const update = (rows) => mount(list, rows.map(([label, value]) => [h('dt', null, label), h('dd', null, String(value))]));
  return { node, update };
}

export function missingCatalogsNotice() {
  return h(
    'section',
    { class: 'card empty-state' },
    h('h2', null, 'Faltan registros'),
    h('p', null, 'Antes de registrar un artículo, cree al menos un tipo de artículo, un departamento y una ubicación.'),
    h('a', { href: '#/records', class: 'btn btn-primary' }, 'Ir a registros'),
  );
}
