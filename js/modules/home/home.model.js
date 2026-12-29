/** Home page: latest article activity and record counts. Pure (no DOM, no Firebase). */

/** What happened in an article's latest write, with the label shown on the home timeline. */
export const ACTIVITY = Object.freeze({
  created: 'Registrado',
  updated: 'Modificado',
  checked: 'Verificado en la toma de inventario',
});

export const RECENT_COUNT = 10;

/** Firestore Timestamp, Date or millis → millis; anything else → null. */
function toMillis(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return Number.isFinite(value) ? value : null;
}

/**
 * Kind of the article's latest write: created (createdAt = updatedAt), verified in an
 * inventory-taking (checkedAt = updatedAt) or updated.
 * @returns {'created' | 'updated' | 'checked'}
 */
export function activityOf(asset) {
  const updated = toMillis(asset?.updatedAt);
  if (updated === null || toMillis(asset?.createdAt) === updated) return 'created';
  if (toMillis(asset?.checkedAt) === updated) return 'checked';
  return 'updated';
}

export const UNKNOWN_WRITER = 'Sin registro';

/**
 * Who made the article's latest write ("quién"): the name stamped on it (`updatedByName`); for articles
 * written before that field existed, the signed-in user's own name when the uid matches; else UNKNOWN_WRITER.
 * @param {{ uid?: string, name?: string }} [me] the signed-in user
 */
export function writerOf(asset, me = {}) {
  const stamped = typeof asset?.updatedByName === 'string' ? asset.updatedByName.trim() : '';
  if (stamped) return stamped;
  const writer = asset?.updatedBy ?? asset?.createdBy;
  if (writer && writer === me.uid && me.name) return me.name;
  return UNKNOWN_WRITER;
}

/**
 * How many catalog records (tipos, ubicaciones) have at least one article. Groups without a valid record
 * ("Sin tipo", "Sin ubicación") are not counted.
 * @param {Array<{ key: string }>} groups rows of `computeStats()` (byType, byLocation)
 * @param {(id: string) => object | null} getRecord
 */
export function countInUse(groups, getRecord) {
  return groups.filter((group) => group.key && getRecord(group.key)).length;
}

/**
 * The `count` most recently added or updated articles, in chronological order from the newest
 * change to the oldest (the most recent first). Articles without any date are ignored.
 * @returns {Array<{ asset: object, at: number, activity: 'created' | 'updated' | 'checked' }>}
 */
export function recentActivity(assets, count = RECENT_COUNT) {
  return assets
    .map((asset) => ({ asset, at: toMillis(asset.updatedAt) ?? toMillis(asset.createdAt) }))
    .filter((item) => item.at !== null)
    .sort((a, b) => b.at - a.at)
    .slice(0, count)
    .map((item) => ({ ...item, activity: activityOf(item.asset) }));
}
