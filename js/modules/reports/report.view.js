/**
 * One report page (#/reports/:kind): back link «Reportes», title, one line of instructions and the
 * report's step-by-step form. An unknown kind goes back to the hub.
 *   assets    → Informe de artículos (asset-report.card.js)
 *   inventory → Informe de toma de inventario (taking-report.card.js)
 *   acms      → Informe ACMS (acms-report.card.js)
 */
import { h, icon, mount, pageHeader } from '../../core/dom.js';
import { navigate } from '../../core/router.js';
import { assetStore } from '../assets/asset.store.js';
import { CATALOG_STORES, catalogsReady } from '../catalogs/catalog.store.js';
import { REPORTS_PATH, reportKind } from './report-kinds.js';
import { assetReportCard } from './asset-report.card.js';
import { takingReportCard } from './taking-report.card.js';
import { acmsReportCard } from './acms-report.card.js';

const CARDS = Object.freeze({
  assets: assetReportCard,
  inventory: takingReportCard,
  acms: acmsReportCard,
});

export async function render(container, { params = {} } = {}) {
  const kind = reportKind(params.kind);
  if (!kind || !CARDS[kind.slug]) {
    navigate(REPORTS_PATH);
    return undefined;
  }
  await Promise.all([assetStore.whenReady(), catalogsReady()]);
  const card = CARDS[kind.slug]();
  mount(
    container,
    h('a', { href: `#${REPORTS_PATH}`, class: 'btn btn-link back-link' }, icon('back'), 'Reportes'),
    pageHeader(kind.title),
    h('p', { class: 'muted' }, kind.intro),
    card.node,
  );
  card.update();
  const unsubscribers = [assetStore, ...CATALOG_STORES].map((store) => store.subscribe(() => card.update()));
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
