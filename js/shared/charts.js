/**
 * Eye-friendly chart building blocks (no domain knowledge): KPI tile, horizontal bar list and 100 %
 * segmented bar with legend. Numbers are always text; bars are
 * decorative and carry a tooltip, so nothing depends on color alone.
 * Styles: css/components.css (.kpis, .kpi, .chart-card, .bars, .stackbar, .legend).
 */
import { h, icon } from '../core/dom.js';
import { formatNumber, percentOf } from './format.js';
import { niceScale } from './chart-scale.js';

const BADGE_TONES = Object.freeze(['good', 'bad', 'neutral']);

/**
 * One tile of the KPI strip (`<section class="kpis">`).
 * @param {string} label
 * @param {string | Node} value already formatted (or a loader)
 * @param {{ tone?: string, iconName?: string, detail?: Node | null, href?: string, linkText?: string, pulse?: boolean,
 *   badge?: { text: string, tone?: 'good' | 'bad' | 'neutral' } | null }} [options]
 *   tone: '' | 'warn' | 'alert' (red). href: the whole tile becomes a link (e.g. to the list behind the
 *   number); linkText is read after the value. pulse: a short, soft pulse to draw the eye (3 cycles, none
 *   with reduced motion or focus mode) — the caller decides when, so redraws do not repeat it.
 *   badge: small pill next to the value; only for figures derived from real data (never invented trends).
 */
export function kpi(label, value, { tone = '', iconName = '', detail = null, href = '', linkText = '', pulse = false, badge = null } = {}) {
  const classes = `kpi${tone ? ` kpi--${tone}` : ''}${href ? ' kpi--link' : ''}${pulse ? ' kpi--pulse' : ''}`;
  const badgeTone = BADGE_TONES.includes(badge?.tone) ? badge.tone : 'neutral';
  const content = [
    iconName ? h('span', { class: 'kpi-icon', 'aria-hidden': 'true' }, icon(iconName)) : null,
    h('p', { class: 'kpi-label' }, label),
    h(
      'div',
      { class: 'kpi-row' },
      h('p', { class: 'kpi-value' }, value),
      badge?.text ? h('span', { class: `kpi-badge kpi-badge--${badgeTone}` }, badge.text) : null,
    ),
    detail,
    href && linkText ? h('span', { class: 'kpi-link' }, linkText, ' →') : null,
  ];
  return href ? h('a', { class: classes, href }, content) : h('div', { class: classes }, content);
}

function shareText(units, total) {
  return `${formatNumber(units)} unidades · ${percentOf(units, total)} %`;
}

/**
 * Card shell shared by every chart: title, optional summary line (bold total + muted context), body.
 * @param {string} title
 * @param {{ total?: number | null, totalText?: string, context?: string, className?: string, style?: string }} summary
 * @param {...(Node | Node[] | null)} body
 */
function chartCard(title, { total = null, totalText = '', context = '', className = '', style = '' }, ...body) {
  const titleId = `chart-${Math.random().toString(36).slice(2, 8)}`;
  return h(
    'section',
    { class: `card chart-card${className ? ` ${className}` : ''}`, 'aria-labelledby': titleId, style: style || null },
    h(
      'header',
      { class: 'chart-head' },
      h('h2', { id: titleId }, title),
      total !== null
        ? h('p', { class: 'chart-summary' }, h('strong', null, formatNumber(total)), totalText ? ` ${totalText}` : '', context ? h('span', { class: 'muted' }, ` · ${context}`) : null)
        : null,
    ),
    body,
  );
}

const noData = () => h('p', { class: 'muted' }, 'Sin datos todavía.');

/**
 * Card with a horizontal bar per row: the name on the Y axis, the amount on the X axis. Single series →
 * one color, no legend: the title names it. Each row writes its number, so nothing depends on the bar.
 * @param {string} title
 * @param {Array<{ label: string, units: number }>} rows in display order (largest first is the caller's choice)
 * @param {{ item?: [string, string], unit?: [string, string], scale?: 'percent' | 'count', axisLabel?: string }} [options]
 *   item: singular / plural of a row (summary line); unit: singular / plural of what is counted;
 *   scale: 'percent' → the full track is 100 % of the total and each row shows its percent,
 *   'count' → the track goes from 0 to a round maximum; axisLabel: writes the X axis (name and range) below.
 */
export function barList(title, rows, { item = ['grupo', 'grupos'], unit = ['unidad', 'unidades'], scale = 'percent', axisLabel = '' } = {}) {
  const plural = (value, [one, many]) => `${formatNumber(value)} ${value === 1 ? one : many}`;
  const total = rows.reduce((sum, row) => sum + row.units, 0);
  if (rows.length === 0) return chartCard(title, {}, noData());

  const byPercent = scale === 'percent';
  const full = byPercent ? Math.max(1, total) : niceScale(Math.max(...rows.map((row) => row.units))).max;
  return chartCard(
    title,
    { total, totalText: total === 1 ? unit[0] : unit[1], context: `en ${plural(rows.length, item)}` },
    h(
      'ul',
      { class: `bars bars--${scale}` },
      rows.map((row) =>
        h(
          'li',
          { title: `${row.label}: ${plural(row.units, unit)} · ${percentOf(row.units, total)} %` },
          h('span', { class: 'bar-label' }, row.label),
          h(
            'span',
            { class: 'bar-track', 'aria-hidden': 'true' },
            row.units > 0 ? h('span', { class: 'bar-fill', style: `width:${(row.units / full) * 100}%` }) : null,
          ),
          h('span', { class: 'bar-value' }, formatNumber(row.units), byPercent ? h('small', { class: 'muted' }, ` ${percentOf(row.units, total)} %`) : null),
        ),
      ),
    ),
    axisLabel
      ? h('p', { class: 'bar-axis' }, h('span', null, axisLabel), h('span', null, byPercent ? '0 – 100 %' : `0 – ${formatNumber(full)}`))
      : null,
  );
}

/**
 * Card with a 100 % segmented bar for a fixed, ordered list. Empty values are left out; the legend
 * lists every shown value with its number and percent. Segment color: class `seg--{kind}-{key}`.
 * @param {string} title
 * @param {Array<{ key: string, label: string, units: number }>} rows
 * @param {string} kind e.g. 'condition', 'availability'
 */
export function segmentedBar(title, rows, kind) {
  const shown = rows.filter((row) => row.units > 0);
  const total = shown.reduce((sum, row) => sum + row.units, 0);
  return chartCard(
    title,
    { total: total ? total : null, totalText: total === 1 ? 'unidad' : 'unidades' },
    total === 0
      ? noData()
      : [
          h(
            'div',
            { class: 'stackbar', 'aria-hidden': 'true' },
            shown.map((row) =>
              h('span', {
                class: `stackbar-seg seg--${kind}-${row.key}`,
                style: `flex-grow:${row.units}`,
                title: `${row.label}: ${shareText(row.units, total)}`,
              }),
            ),
          ),
          h(
            'ul',
            { class: 'legend' },
            shown.map((row) =>
              h(
                'li',
                { title: `${row.label}: ${shareText(row.units, total)}` },
                h('span', { class: `legend-swatch seg--${kind}-${row.key}`, 'aria-hidden': 'true' }),
                h('span', { class: 'legend-label' }, row.label),
                h('span', { class: 'legend-value' }, formatNumber(row.units), h('small', { class: 'muted' }, ` ${percentOf(row.units, total)} %`)),
              ),
            ),
          ),
        ],
  );
}
