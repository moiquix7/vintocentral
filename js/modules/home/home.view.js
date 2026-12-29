/**
 * Home page "Inicio" (#/home, every role): overview indicators (articles, units, types and locations in
 * use), units by type and by location, and "Últimos movimientos": the last 10 articles added or updated,
 * from the newest change to the oldest (cuándo, qué, quién y dónde), with links to view them and, with
 * permission, to edit them. It uses the full width of the screen (see docs/architecture.md, "Home").
 * Everything comes from the in-memory stores: no extra reads.
 */
import { h, icon, mount, overviewHeader } from '../../core/dom.js';
import { session } from '../../core/session.js';
import { assetStore } from '../assets/asset.store.js';
import { CATALOG_STORES, assetTypeStore, catalogLookups, catalogsReady, locationStore } from '../catalogs/catalog.store.js';
import { computeStats } from '../dashboard/dashboard.stats.js';
import { barList, kpi } from '../../shared/charts.js';
import { formatDateTime, formatNumber } from '../../shared/format.js';
import { ACTIVITY, RECENT_COUNT, countInUse, recentActivity, writerOf } from './home.model.js';

const hiddenLabel = (label) => h('span', { class: 'visually-hidden' }, `${label}: `);

/** One fact of a movement: an icon and its text, with a hidden label for screen readers. */
function fact(iconName, label, content) {
  return h('span', { class: 'activity-fact' }, icon(iconName), h('span', null, hiddenLabel(label), content));
}

/** One point of the vertical line: qué, then cuándo · quién · dónde, and its Ver / Editar buttons. */
function activityItem({ asset, at, activity }, isLatest, canWrite, me) {
  const href = `#/assets/${encodeURIComponent(asset.id)}`;
  const date = new Date(at);
  return h(
    'li',
    { class: `activity-item${isLatest ? ' activity-item--latest' : ''}` },
    h(
      'div',
      { class: 'activity-what' },
      h('a', { href, class: 'row-link' }, asset.name),
      h('span', { class: `badge badge--activity-${activity}` }, ACTIVITY[activity]),
      isLatest ? h('span', { class: 'badge badge--latest' }, 'Lo más reciente') : null,
    ),
    h(
      'div',
      { class: 'activity-facts' },
      fact('clock', 'Cuándo', h('time', { datetime: date.toISOString() }, formatDateTime(date))),
      fact('user', 'Quién', writerOf(asset, me)),
      fact('pin', 'Dónde', `${catalogLookups.locationName(asset.locationId)} · ${catalogLookups.typeName(asset.typeId)}`),
    ),
    h(
      'div',
      { class: 'activity-actions' },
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
    { class: 'card home-recent', 'aria-labelledby': 'recent-title' },
    h(
      'header',
      { class: 'home-recent-head' },
      h('h2', { id: 'recent-title' }, 'Últimos movimientos'),
      session.can('history.view')
        ? h('a', { href: '#/history', class: 'home-recent-all', 'aria-label': 'Ver todo el historial' }, 'Ver todo')
        : null,
    ),
    h('p', { class: 'hint' }, `Los últimos ${RECENT_COUNT} cambios, del más nuevo al más antiguo.`),
    recent.length
      ? h('ol', { class: 'activity' }, recent.map((item, index) => activityItem(item, index === 0, canWrite, me)))
      : h('p', { class: 'muted' }, 'Todavía no hay artículos registrados.'),
  );
}

function indicators(stats) {
  return h(
    'section',
    { class: 'kpis kpis--cards', 'aria-label': 'Resumen del inventario' },
    kpi('Artículos registrados', formatNumber(stats.totalRecords), { iconName: 'box' }),
    kpi('Unidades en total', formatNumber(stats.totalUnits), { iconName: 'layers' }),
    kpi('Tipos de artículo', formatNumber(countInUse(stats.byType, assetTypeStore.getById)), { iconName: 'shapes' }),
    kpi('Ubicaciones activas', formatNumber(countInUse(stats.byLocation, locationStore.getById)), { iconName: 'pin' }),
  );
}

function draw(container) {
  const assets = assetStore.getAll();
  const stats = computeStats(assets, catalogLookups);
  const canWrite = session.can('assets.write');
  mount(
    container,
    h(
      'div',
      { class: 'wide' },
      overviewHeader(
        `Hola, ${session.profile.displayName}`,
        'Resumen del inventario y movimientos recientes.',
        h('a', { href: '#/assets', class: 'btn btn-secondary' }, icon('search'), 'Buscar artículos'),
        canWrite ? h('a', { href: '#/assets/new', class: 'btn btn-primary' }, icon('plus'), 'Registrar artículo') : null,
      ),
      indicators(stats),
      h(
        'div',
        { class: 'home-grid' },
        h(
          'div',
          { class: 'home-charts' },
          barList('Artículos por tipo (unidades)', stats.byType, { item: ['tipo', 'tipos'] }),
          barList('Artículos por ubicación (unidades)', stats.byLocation, { item: ['ubicación', 'ubicaciones'] }),
        ),
        recentSection(assets, canWrite),
      ),
    ),
  );
}

export async function render(container) {
  await Promise.all([assetStore.whenReady(), catalogsReady()]);
  draw(container);
  const redraw = () => draw(container);
  const unsubscribers = [assetStore, ...CATALOG_STORES].map((store) => store.subscribe(redraw));
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
