/**
 * Home page "Inicio" (#/home, every role): overview indicators (articles, units, by category, by
 * location) and "Últimos movimientos", a vertical timeline of the last 10 articles added or updated,
 * from the newest change to the oldest: cuándo, qué, quién y dónde (one icon per line), with links to
 * view them and, with permission, to edit them.
 * Everything comes from the in-memory stores: no extra reads.
 */
import { h, icon, mount, pageHeader } from '../../core/dom.js';
import { session } from '../../core/session.js';
import { assetStore } from '../assets/asset.store.js';
import { CATALOG_STORES, catalogLookups, catalogsReady } from '../catalogs/catalog.store.js';
import { computeStats } from '../dashboard/dashboard.stats.js';
import { barList, kpi } from '../../shared/charts.js';
import { formatDateTime, formatNumber } from '../../shared/format.js';
import { ACTIVITY, RECENT_COUNT, recentActivity, writerOf } from './home.model.js';

/** One line of the timeline point: an icon and its text, with a hidden label for screen readers. */
function infoLine(iconName, label, ...content) {
  return h('p', { class: 'timeline-line' }, icon(iconName), h('span', { class: 'visually-hidden' }, `${label}: `), ...content);
}

function activityItem({ asset, at, activity }, isLatest, canWrite, me) {
  const href = `#/assets/${encodeURIComponent(asset.id)}`;
  return h(
    'li',
    { class: `timeline-item timeline-item--${activity}${isLatest ? ' timeline-item--latest' : ''}` },
    h(
      'p',
      { class: 'timeline-head' },
      h('span', { class: `badge badge--activity-${activity}` }, ACTIVITY[activity]),
      isLatest ? h('span', { class: 'badge badge--latest' }, 'Lo más reciente') : null,
    ),
    h('p', { class: 'timeline-asset' }, h('a', { href, class: 'row-link' }, asset.name)),
    infoLine('clock', 'Cuándo', h('time', { datetime: new Date(at).toISOString() }, formatDateTime(new Date(at)))),
    infoLine('user', 'Quién', h('span', { class: 'timeline-who' }, writerOf(asset, me))),
    infoLine('pin', 'Dónde', `${catalogLookups.locationName(asset.locationId)} · ${catalogLookups.typeName(asset.typeId)}`),
    h(
      'div',
      { class: 'button-row timeline-actions' },
      h('a', { href, class: 'btn btn-secondary btn-small', 'aria-label': `Ver ${asset.name}` }, icon('eye'), 'Ver'),
      canWrite
        ? h('a', { href: `${href}/edit`, class: 'btn btn-secondary btn-small', 'aria-label': `Editar ${asset.name}` }, icon('edit'), 'Editar')
        : null,
    ),
  );
}

function recentSection(assets, canWrite) {
  const recent = recentActivity(assets, RECENT_COUNT);
  const me = { uid: session.user?.uid, name: session.profile?.displayName };
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'recent-title' },
    h('h2', { id: 'recent-title' }, 'Últimos movimientos'),
    h('p', { class: 'hint' }, `Los últimos ${RECENT_COUNT} cambios, del más nuevo al más antiguo.`),
    recent.length
      ? h('ol', { class: 'timeline' }, recent.map((item, index) => activityItem(item, index === 0, canWrite, me)))
      : h('p', { class: 'muted' }, 'Todavía no hay artículos registrados.'),
  );
}

function draw(container) {
  const assets = assetStore.getAll();
  const stats = computeStats(assets, catalogLookups);
  const canWrite = session.can('assets.write');
  mount(
    container,
    pageHeader(
      `Hola, ${session.profile.displayName}`,
      h('a', { href: '#/assets', class: 'btn btn-secondary' }, icon('search'), 'Buscar artículos'),
      canWrite ? h('a', { href: '#/assets/new', class: 'btn btn-primary' }, icon('plus'), 'Registrar artículo') : null,
    ),
    h(
      'section',
      { class: 'kpis', 'aria-label': 'Resumen del inventario' },
      kpi('Artículos registrados', formatNumber(stats.totalRecords), { iconName: 'box' }),
      kpi('Unidades en total', formatNumber(stats.totalUnits), { iconName: 'layers' }),
    ),
    h('div', { class: 'grid-2' }, barList('Artículos por tipo (unidades)', stats.byType, { item: ['tipo', 'tipos'] }), barList('Artículos por ubicación (unidades)', stats.byLocation, { item: ['ubicación', 'ubicaciones'] })),
    recentSection(assets, canWrite),
  );
}

export async function render(container) {
  await Promise.all([assetStore.whenReady(), catalogsReady()]);
  draw(container);
  const redraw = () => draw(container);
  const unsubscribers = [assetStore, ...CATALOG_STORES].map((store) => store.subscribe(redraw));
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
