/**
 * Asset persistence: Firestore document + photos in Storage (assets/{assetId}/...).
 * Uploads happen before the document write; if the write fails, the new uploads are removed,
 * so Storage never keeps orphan photos.
 * Every write also adds a change-history entry in the same batch (history.service.js), so the
 * article and its history always agree.
 */
import {
  db,
  storage,
  collection,
  doc,
  getDoc,
  writeBatch,
  serverTimestamp,
  deleteField,
  storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from '../../core/firebase.js';
import { session } from '../../core/session.js';
import { AppError, ValidationError, toAppError, isNotFound } from '../../core/errors.js';
import { COLLECTIONS, LIMITS } from '../../config/app-config.js';
import {
  sanitizeAsset,
  validateAsset,
  mergeUploadedPhotos,
  sanitizePhotos,
  sanitizeInventoryUpdate,
  validateInventoryUpdate,
  findDuplicateAsset,
  writerName,
} from './asset.model.js';
import { assetStore } from './asset.store.js';
import { catalogLookups } from '../catalogs/catalog.store.js';
import { addHistoryToBatch } from '../history/history.service.js';
import { diffAssets, uncheckChange } from '../history/history.model.js';

/**
 * Sanitises, validates and refuses duplicates (same name in the same location, checked against the
 * live asset list).
 * @param {object} input raw form values
 * @param {string|null} excludeId the article being edited (null when creating)
 */
function prepare(input, excludeId) {
  const asset = sanitizeAsset(input);
  const errors = validateAsset(asset);
  if (!errors.name && !errors.locationId) {
    const duplicate = findDuplicateAsset(assetStore.getAll(), asset, excludeId);
    if (duplicate) {
      const where = catalogLookups.locationName(asset.locationId);
      const code = duplicate.code ? ` (código ${duplicate.code})` : '';
      errors.name = `Ya existe "${duplicate.name}"${code} en ${where}. Si son más unidades, aumente su cantidad.`;
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return asset;
}

function checkPhotoCount(count) {
  if (count > LIMITS.asset.photos) {
    throw new AppError(`Máximo ${LIMITS.asset.photos} fotos por artículo.`, { code: 'app/photo-limit' });
  }
}

/** Stamps of every article write: when, who (uid, checked by the rules) and who (name, for the home page). */
function writeStamp() {
  return { updatedAt: serverTimestamp(), updatedBy: session.user.uid, updatedByName: writerName(session.profile?.displayName) };
}

/** Who is writing, for the history entry. */
function author() {
  return { by: session.user.uid, byName: session.profile?.displayName ?? '' };
}

/** Current stored article; a missing one is reported as a friendly error. */
async function requireAsset(id) {
  const current = await getAsset(id);
  if (!current) throw new AppError('El artículo no existe o fue eliminado.', { code: 'app/not-found' });
  return current;
}

async function uploadPhoto(assetId, blob) {
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const path = `${COLLECTIONS.assets}/${assetId}/${name}`;
  const reference = storageRef(storage, path);
  await uploadBytes(reference, blob, { contentType: 'image/jpeg' });
  return { path, url: await getDownloadURL(reference) };
}

async function uploadAll(assetId, blobs) {
  const uploaded = [];
  try {
    for (const blob of blobs) uploaded.push(await uploadPhoto(assetId, blob));
    return uploaded;
  } catch (error) {
    await removePhotos(uploaded);
    throw error;
  }
}

/** Best effort: a photo that is already gone is not an error. */
async function removePhotos(photos) {
  const results = await Promise.allSettled(photos.map((p) => deleteObject(storageRef(storage, p.path))));
  results
    .filter((r) => r.status === 'rejected' && !isNotFound(r.reason))
    .forEach((r) => console.warn('[VintoCentral] photo cleanup failed', r.reason));
}

export async function getAsset(id) {
  try {
    const snapshot = await getDoc(doc(db, COLLECTIONS.assets, id));
    return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
  } catch (error) {
    throw toAppError(error);
  }
}

/**
 * @param {object} input raw form values
 * @param {Blob[]} newPhotos compressed JPEG blobs, in order (the first is the foto principal)
 * @returns {Promise<string>} new asset id
 */
export async function createAsset(input, newPhotos = []) {
  const asset = prepare(input, null);
  checkPhotoCount(newPhotos.length);
  const reference = doc(collection(db, COLLECTIONS.assets));
  let photos = [];
  try {
    photos = await uploadAll(reference.id, newPhotos);
    const uid = session.user.uid;
    const batch = writeBatch(db);
    batch.set(reference, {
      ...asset,
      photos,
      createdAt: serverTimestamp(),
      createdBy: uid,
      ...writeStamp(),
    });
    addHistoryToBatch(batch, { assetId: reference.id, assetName: asset.name, action: 'create', changes: [], ...author() });
    await batch.commit();
    return reference.id;
  } catch (error) {
    await removePhotos(photos);
    throw toAppError(error);
  }
}

/**
 * @param {string} id
 * @param {object} input raw form values
 * @param {{ photos: Array<Blob|{path: string, url: string}>, removedPhotos: Array<{path: string}> }} photoChanges
 *   photos: the article's photos in the order chosen in the form (the first is the foto principal):
 *   stored ones as { path, url }, new ones as compressed JPEG Blobs (uploaded here)
 */
export async function updateAsset(id, input, { photos = [], removedPhotos = [] } = {}) {
  const asset = prepare(input, id);
  checkPhotoCount(photos.length);
  const newPhotos = photos.filter((photo) => photo instanceof Blob);
  let uploaded = [];
  try {
    const before = await requireAsset(id);
    uploaded = await uploadAll(id, newPhotos);
    const data = { ...asset, photos: mergeUploadedPhotos(photos, uploaded) };
    const changes = diffAssets(before, data, catalogLookups);
    const batch = writeBatch(db);
    batch.update(doc(db, COLLECTIONS.assets, id), { ...data, ...writeStamp() });
    // Saving without real changes is not worth a history entry.
    if (changes.length) addHistoryToBatch(batch, { assetId: id, assetName: asset.name, action: 'update', changes, ...author() });
    await batch.commit();
  } catch (error) {
    await removePhotos(uploaded);
    throw toAppError(error);
  }
  await removePhotos(removedPhotos);
}

/**
 * Inventory-taking: saves location, condition, availability, its reason and the notes, and marks the
 * article as verified now (checkedAt). Nothing else in the document changes.
 * @param {string} id
 * @param {{ locationId: string, condition: string, availability: string, unavailableReason?: string, notes?: string }} input
 */
export async function checkAsset(id, input) {
  const update = sanitizeInventoryUpdate(input);
  const errors = validateInventoryUpdate(update);
  if (Object.keys(errors).length) throw new ValidationError(errors);
  try {
    const before = await requireAsset(id);
    const batch = writeBatch(db);
    batch.update(doc(db, COLLECTIONS.assets, id), {
      ...update,
      checkedAt: serverTimestamp(),
      ...writeStamp(),
    });
    // Logged even without changes: "verified on this date by this person" is itself worth auditing.
    const changes = diffAssets(before, update, catalogLookups);
    addHistoryToBatch(batch, { assetId: id, assetName: before.name, action: 'check', changes, ...author() });
    await batch.commit();
  } catch (error) {
    throw toAppError(error);
  }
}

/**
 * Undoes the inventory verification: removes `checkedAt`, so the article is pending again. The values saved
 * during the inventory-taking (location, condition…) are kept. Recorded as an "uncheck" history entry.
 * @param {string} id
 */
export async function uncheckAsset(id) {
  try {
    const before = await requireAsset(id);
    if (!before.checkedAt) throw new AppError('Este artículo no está verificado.', { code: 'app/not-checked' });
    const batch = writeBatch(db);
    batch.update(doc(db, COLLECTIONS.assets, id), { checkedAt: deleteField(), ...writeStamp() });
    addHistoryToBatch(batch, { assetId: id, assetName: before.name, action: 'uncheck', changes: [uncheckChange(before)], ...author() });
    await batch.commit();
  } catch (error) {
    throw toAppError(error);
  }
}

/**
 * Removes one photo from an article (article detail → photo viewer): the article is updated without it,
 * with a history entry, and then the file is removed from Storage (best effort).
 * @param {string} id article id
 * @param {string} path Storage path of the photo
 */
export async function removeAssetPhoto(id, path) {
  let removed = null;
  try {
    const before = await requireAsset(id);
    const photos = sanitizePhotos(before.photos);
    removed = photos.find((photo) => photo.path === path) ?? null;
    if (!removed) throw new AppError('La foto ya no existe en este artículo.', { code: 'app/not-found' });
    const data = { photos: photos.filter((photo) => photo.path !== path) };
    const batch = writeBatch(db);
    batch.update(doc(db, COLLECTIONS.assets, id), { ...data, ...writeStamp() });
    addHistoryToBatch(batch, { assetId: id, assetName: before.name, action: 'update', changes: diffAssets(before, data, catalogLookups), ...author() });
    await batch.commit();
  } catch (error) {
    throw toAppError(error);
  }
  await removePhotos([removed]);
}

/**
 * Deletes the document first (so the asset disappears even if photo cleanup fails), then its photos.
 * The history keeps a "deleted" entry with the article's name.
 */
export async function deleteAsset(asset) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, COLLECTIONS.assets, asset.id));
    addHistoryToBatch(batch, { assetId: asset.id, assetName: asset.name, action: 'delete', changes: [], ...author() });
    await batch.commit();
  } catch (error) {
    throw toAppError(error);
  }
  await removePhotos(sanitizePhotos(asset.photos));
}
