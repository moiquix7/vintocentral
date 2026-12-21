/**
 * Pure helpers of the "Informe de artículos" (no DOM, no PDF library), tested in tests/report.service.test.js.
 *   - formats: "Sin fotos" → minimalist table · "Con fotos" → one card per article with a large photo
 *   - both show the name, the description and the value of all the units (unit value × quantity)
 *   - table rows, card texts, the photo of each card (the foto principal) and the card positions on the pages
 */
import { CONDITIONS } from '../../config/app-config.js';
import { formatCurrency, formatDate, formatNumber } from '../../shared/format.js';
import { remarkLines, totalValueOf } from '../assets/asset.model.js';

export const REPORT_COLUMNS = Object.freeze([
  'Fecha de adquisición',
  'Artículo',
  'Marca',
  'Modelo',
  'Nro. de serie',
  'Cantidad',
  'Estado',
  'Valor total',
  'Observaciones',
]);
/** Index of the «Artículo» column: the name (bold) and, under it, the description. */
export const ARTICLE_COLUMN = 1;
export const SIGNATURES = Object.freeze(['Anciano del Departamento', 'Líder entrante', 'Líder saliente']);

/** Report formats (CLAUDE.md "REPORT DESIGN"). */
export const REPORT_FORMATS = Object.freeze({ cards: 'cards', table: 'table' });

const orDash = (value) => (typeof value === 'string' && value.trim() ? value.trim() : '—');

/** A text in one paragraph ('' when empty). */
const oneParagraph = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/** Value of all the units ("Bs. 1,234.50"), or "—" when the article has no value. */
export function totalValueText(asset) {
  const total = totalValueOf(asset);
  return total > 0 ? formatCurrency(total) : '—';
}

/**
 * The «Artículo» cell: the name and, when there is one, the description (one paragraph).
 * The PDF prints the name in bold and the description under it in normal weight.
 * @returns {{ name: string, description: string }}
 */
export function articleCell(asset) {
  return { name: orDash(asset.name), description: oneParagraph(asset.description) };
}

/** Text of the «Artículo» cell: the name and, on the next line, the description (when there is one). */
export function articleCellText(asset) {
  const { name, description } = articleCell(asset);
  return description ? `${name}\n${description}` : name;
}

/** Table rows ("Sin fotos"), in REPORT_COLUMNS order. */
export function buildReportRows(assets) {
  return assets.map((asset) => [
    asset.acquisitionDate ? formatDate(asset.acquisitionDate) : '—',
    articleCellText(asset),
    orDash(asset.brand),
    orDash(asset.model),
    orDash(asset.serialNumber),
    formatNumber(asset.quantity),
    CONDITIONS[asset.condition] ?? '—',
    totalValueText(asset),
    remarkLines(asset).join('\n') || '—',
  ]);
}

/** Card label of the observations (CLAUDE.md "REPORT DESIGN": observation). */
export const CARD_REMARKS_LABEL = 'Observaciones:';

/**
 * Texts of one card ("Con fotos"): the name, the description and the observations (one paragraph each,
 * '' when empty) and five labelled lines (Marca, Modelo, Cantidad, Estado, Valor total).
 * @returns {{ title: string, description: string, remarks: string, lines: Array<[string, string]> }}
 */
export function buildCardFields(asset) {
  return {
    title: orDash(asset.name),
    description: oneParagraph(asset.description),
    remarks: remarkLines(asset).join(' · ').replace(/\s+/g, ' '),
    lines: [
      ['Marca', orDash(asset.brand)],
      ['Modelo', orDash(asset.model)],
      ['Cantidad', formatNumber(asset.quantity)],
      ['Estado', CONDITIONS[asset.condition] ?? '—'],
      ['Valor total', totalValueText(asset)],
    ],
  };
}

/** Photos of an asset that have a download URL. */
export function photosOf(asset) {
  return Array.isArray(asset?.photos) ? asset.photos.filter((photo) => typeof photo?.url === 'string' && photo.url) : [];
}

/** URL of the article's foto principal (the first photo, chosen with «Hacer principal»), or null. */
export function principalPhotoUrl(asset) {
  return photosOf(asset)[0]?.url ?? null;
}

/**
 * Shares `total` text lines between paragraphs that need `needs[i]` lines each: one line in turns,
 * in order (the first paragraph first), never more than a paragraph needs.
 * @param {number} total
 * @param {number[]} needs
 * @returns {number[]} lines given to each paragraph
 */
export function shareLines(total, needs) {
  const given = needs.map(() => 0);
  let left = Math.max(0, Math.floor(total));
  while (left > 0) {
    let progressed = false;
    for (let index = 0; index < needs.length && left > 0; index += 1) {
      if (given[index] < needs[index]) {
        given[index] += 1;
        left -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return given;
}

/**
 * Card positions, filling rows left to right and pages top to bottom.
 * The first page starts under the header (`firstTop`), the next ones at `top`.
 * @param {number} count
 * @param {{ columns: number, cardWidth: number, cardHeight: number, gap: number, left: number, top: number, firstTop: number, bottom: number }} grid
 *   bottom: the lowest y a card may reach
 * @returns {Array<{ page: number, x: number, y: number }>} page is 0-based
 */
export function layoutCards(count, { columns, cardWidth, cardHeight, gap, left, top, firstTop, bottom }) {
  const rowsFrom = (start) => Math.max(1, Math.floor((bottom - start + gap) / (cardHeight + gap)));
  const firstRows = rowsFrom(firstTop);
  const otherRows = rowsFrom(top);
  const slots = [];
  let page = 0;
  let row = 0;
  for (let index = 0; index < count; index += 1) {
    const column = index % columns;
    if (index > 0 && column === 0) {
      row += 1;
      if (row >= (page === 0 ? firstRows : otherRows)) {
        page += 1;
        row = 0;
      }
    }
    const start = page === 0 ? firstTop : top;
    slots.push({ page, x: left + column * (cardWidth + gap), y: start + row * (cardHeight + gap) });
  }
  return slots;
}
