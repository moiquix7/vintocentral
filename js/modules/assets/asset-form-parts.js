/**
 * Building blocks shared by the two ways of registering an article: the full step-by-step form
 * (asset-form.view.js) and the senior-friendly "Modo fácil" (asset-easy.view.js).
 * - similarNames(): existing articles with a similar name, listed while typing (avoids duplicates).
 * - createPhotoState() / photoSection(): up to LIMITS.asset.photos photos, from the device or the camera,
 *   compressed before upload; the first one is the foto principal («Hacer principal» changes it).
 * - reviewBox(): "Revise antes de guardar" summary.
 * - amountInput(): the "Valor unitario" input (Bs., always shown with two decimals).
 * - defaultDepartment(), missingCatalogsNotice().
 */
import { h, icon, inventoryLoader, mount } from '../../core/dom.js';
import { session } from '../../core/session.js';
import { notify, handleError } from '../../core/notify.js';
import { LIMITS } from '../../config/app-config.js';
import { compressImage } from '../../shared/image.js';
import { isCameraSupported, takePhoto } from '../../shared/camera.js';
import { amountInputValue, formatNumber } from '../../shared/format.js';
import { input } from '../../shared/form.js';
import { hasAtMostTwoDecimals, toNumber } from '../../shared/validation.js';
import { assetStore } from './asset.store.js';
import { categoryStore, catalogLookups } from '../catalogs/catalog.store.js';
import { sanitizePhotos, findSimilarAssets, moveToFront } from './asset.model.js';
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

/**
 * Photo state: one ordered list of stored photos ({ photo }) and new ones ({ blob, previewUrl }).
 * The first photo is the foto principal (CLAUDE.md "REGISTRAR ARTICULO" 4): the first one added, until
 * the user picks another with «Hacer principal». The order is saved as is (photos[0] = principal).
 */
export function createPhotoState(existing) {
  let items = sanitizePhotos(existing).map((photo) => ({ photo }));
  const removed = [];
  let pending = Promise.resolve();
  return {
    get count() {
      return items.length;
    },
    /** Read-only view for drawing: { src, isNew } in order (the first is the principal photo). */
    get items() {
      return items.map((item) => ({ src: item.photo ? item.photo.url : item.previewUrl, isNew: !item.photo }));
    },
    /** Stored photos taken out of the list (deleted from Storage after a successful save). */
    removed,
    /** The photos to save, in order: stored ones as { path, url }, new ones as Blobs. */
    ordered() {
      return items.map((item) => item.photo ?? item.blob);
    },
    /** The new photos only, in order (a new article has no stored photos). */
    newBlobs() {
      return items.filter((item) => item.blob).map((item) => item.blob);
    },
    remove(index) {
      const [item] = items.splice(index, 1);
      if (!item) return;
      if (item.photo) removed.push(item.photo);
      else URL.revokeObjectURL(item.previewUrl);
    },
    /** «Hacer principal». */
    makePrincipal(index) {
      items = moveToFront(items, index);
    },
    add(blob) {
      items.push({ blob, previewUrl: URL.createObjectURL(blob) });
    },
    /** Photos still being processed (photoSection's queue). */
    track(work) {
      pending = work.catch(() => {});
    },
    /** Resolves when every selected photo has been processed: await it before saving. */
    whenIdle() {
      return pending;
    },
    dispose() {
      items.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
    },
  };
}

/** Photo picker: gallery, camera, previews, «Principal» / «Hacer principal» and «Quitar». */
export function photoSection(photos) {
  const list = h('ul', { class: 'gallery gallery--edit' });
  const status = h('p', { class: 'hint', role: 'status' });
  const fileInput = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
  const chooseButton = h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => fileInput.click() }, icon('image'), 'Elegir foto');
  const cameraButton = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('camera'), 'Tomar foto');
  // Without getUserMedia, mobile browsers still open the camera through the `capture` attribute.
  const captureInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });

  /** Photos are processed one after another (a queue), so two quick selections never exceed the limit. */
  let queue = Promise.resolve();
  let busy = false;

  function draw() {
    const blocked = busy || photos.count >= L.photos;
    if (!busy) status.textContent = `${photos.count} de ${L.photos} fotos.`;
    chooseButton.disabled = blocked;
    fileInput.disabled = blocked;
    cameraButton.disabled = blocked;
    captureInput.disabled = blocked;
    mount(
      list,
      photos.items.map(({ src, isNew }, index) => {
        const principal = index === 0;
        const label = `Foto ${index + 1}${isNew ? ' (nueva)' : ''}${principal ? ', principal' : ''}`;
        return h(
          'li',
          { class: principal ? 'is-principal' : null },
          h('div', { class: 'gallery-photo' }, h('img', { src, alt: label }), principal ? h('span', { class: 'badge badge--principal' }, icon('star'), 'Principal') : null),
          principal
            ? null
            : h(
                'button',
                { type: 'button', class: 'btn btn-secondary btn-small', 'aria-label': `Hacer principal la foto ${index + 1}`, onclick: () => { photos.makePrincipal(index); draw(); } },
                icon('star'),
                'Hacer principal',
              ),
          h(
            'button',
            { type: 'button', class: 'btn btn-danger btn-small', 'aria-label': `Quitar la foto ${index + 1}`, onclick: () => { photos.remove(index); draw(); } },
            icon('trash'),
            'Quitar',
          ),
        );
      }),
    );
  }

  async function processBlobs(blobs) {
    busy = true;
    draw();
    try {
      for (const [index, blob] of blobs.entries()) {
        if (photos.count >= L.photos) {
          const skipped = blobs.length - index;
          notify.info(`Máximo ${L.photos} fotos por artículo: ${skipped === 1 ? 'una foto no se agregó' : `${skipped} fotos no se agregaron`}.`);
          break;
        }
        const label = blobs.length > 1 ? `Procesando foto ${index + 1} de ${blobs.length}…` : 'Procesando foto…';
        mount(status, inventoryLoader({ label, size: 'small' }));
        try {
          photos.add(await compressImage(blob));
        } catch (error) {
          handleError(error, 'photo');
        }
      }
    } finally {
      busy = false;
      draw();
    }
  }

  /** Queues the photos (gallery, camera or the phone's camera app). */
  function addBlobs(blobs) {
    const list = blobs.filter(Boolean);
    if (!list.length) return queue;
    queue = queue.then(() => processBlobs(list));
    photos.track(queue);
    return queue;
  }

  const onFiles = (event) => {
    addBlobs([...(event.target.files ?? [])]);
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
    h('p', { class: 'hint' }, `Hasta ${L.photos} fotos. Se reducen automáticamente para ahorrar espacio. La foto «Principal» es la que se muestra en listas y reportes; cámbiela con «Hacer principal».`),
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

/**
 * "Valor unitario" input in Bolivianos. Amounts always show two decimals ("150" → "150.00"); values with
 * more decimals are left as typed, so the validation message reports them instead of rounding silently.
 * @param {number|null|undefined} value initial amount (empty when not a number)
 * @param {object} [props] extra input attributes (e.g. a class)
 */
export function amountInput(value, props = {}) {
  const control = input({
    type: 'number',
    inputmode: 'decimal',
    min: 0,
    max: LIMITS.asset.maxValue,
    step: '0.01',
    placeholder: '0.00',
    value: amountInputValue(value),
    ...props,
  });
  control.addEventListener('change', () => {
    const amount = toNumber(control.value);
    if (Number.isFinite(amount) && amount >= 0 && hasAtMostTwoDecimals(amount)) control.value = amountInputValue(amount);
  });
  return control;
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
