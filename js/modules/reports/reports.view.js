/**
 * "Reportes" hub (#/reports): three large tiles, one per report, each leading to its own page
 * (#/reports/:kind, report.view.js). Same look as the "Registros" hub. The ACMS tile shows the IASD logo.
 */
import { h, icon, mount, pageHeader } from '../../core/dom.js';
import { APP } from '../../config/app-config.js';
import { REPORT_KINDS, reportPath } from './report-kinds.js';

function tileIcon(kind) {
  return kind.logo ? h('img', { src: APP.logo, alt: '', class: 'record-tile-logo', width: 48, height: 48 }) : icon(kind.icon);
}

export function render(container) {
  mount(
    container,
    pageHeader('Reportes'),
    h('p', { class: 'muted' }, 'Elija un reporte. Se descarga en PDF.'),
    h(
      'ul',
      { class: 'record-hub', 'aria-label': 'Reportes disponibles' },
      Object.entries(REPORT_KINDS).map(([slug, kind]) =>
        h(
          'li',
          null,
          h(
            'a',
            { href: `#${reportPath(slug)}`, class: 'record-tile' },
            tileIcon(kind),
            h('strong', { class: 'record-tile-title' }, kind.title),
            h('span', { class: 'record-tile-hint' }, kind.hint),
            h('span', { class: 'record-tile-count' }, icon('download'), 'PDF'),
          ),
        ),
      ),
    ),
  );
}
