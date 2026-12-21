/**
 * "Informe de artículos" PDF (common header, signatures and footer in report-layout.js), two formats:
 *   Sin fotos — minimalist table: Fecha de adquisición, Artículo (name + description), Marca, Modelo,
 *               Nro. de serie, Cantidad, Estado, Valor total, Observaciones
 *   Con fotos — one card per article (2 × 2 per page): a large photo (the foto principal) on the left,
 *               name, description, observaciones, Marca, Modelo, Cantidad, Estado and Valor total on the right
 *   signatures — Anciano del Departamento, Líder entrante, Líder saliente
 * Photos are downloaded 4 at a time; a photo (or the logo) that fails never stops the report.
 */
import { loadImageForPdf } from '../../shared/image.js';
import { mapWithConcurrency } from '../../shared/async.js';
import { formatDateTime, todayIso } from '../../shared/format.js';
import { baseTableOptions, COLORS, drawFooters, drawHeader, drawSignatures, loadLogo, loadPdfLibrary, newDocument, PAGE } from './report-layout.js';
import {
  ARTICLE_COLUMN,
  articleCell,
  buildCardFields,
  buildReportRows,
  CARD_REMARKS_LABEL,
  layoutCards,
  principalPhotoUrl,
  REPORT_COLUMNS,
  REPORT_FORMATS,
  SIGNATURES,
  shareLines,
} from './asset-report.model.js';

const REPORT_TITLE = 'Inventario de Articulos';
const DOWNLOADS = 4;

/** Card geometry in mm (A4 landscape): 2 columns, large photo frame, large print. */
const CARD = Object.freeze({
  columns: 2,
  gap: 6,
  height: 64,
  padding: 4,
  photoMm: 56,
  textGap: 6,
  titleSize: 15,
  titleStep: 6.5,
  titleLines: 2,
  descriptionSize: 10.5,
  descriptionStep: 4.8,
  lineSize: 12,
  lineStep: 5.4, // five detail lines (Marca, Modelo, Cantidad, Estado, Valor total)
  radius: 2,
});
const PHOTO_FILL = [246, 248, 246];

/**
 * Downloads the foto principal of every asset that has one.
 * `blocked` counts downloads refused by the browser (missing CORS on the bucket).
 * @returns {Promise<{ images: Array<{ data: string, ratio: number }|null>, failed: number, blocked: number, withPhoto: number }>}
 */
async function collectPhotos(assets, onProgress) {
  const urls = assets.map(principalPhotoUrl);
  const withPhoto = urls.filter(Boolean).length;
  let done = 0;
  let failed = 0;
  let blocked = 0;
  onProgress?.(0, withPhoto);
  const images = await mapWithConcurrency(urls, DOWNLOADS, async (url, index) => {
    if (!url) return null;
    try {
      return await loadImageForPdf(url);
    } catch (error) {
      failed += 1;
      if (error?.code === 'app/image-blocked') blocked += 1;
      console.warn('[VintoCentral] report photo skipped', assets[index]?.id, error?.code, error?.cause ?? error);
      return null;
    } finally {
      onProgress?.(++done, withPhoto);
    }
  });
  return { images, failed, blocked, withPhoto };
}

/**
 * "Sin fotos": the minimalist table. The «Artículo» cell holds the name and the description: AutoTable
 * measures both (in bold, so the row is tall enough) and prints only the name lines in bold; the
 * description lines are printed afterwards in normal weight, right under the name.
 * @returns {number} y under the table
 */
function drawTable(pdf, assets, startY) {
  const base = baseTableOptions(startY);
  const cells = assets.map(articleCell);
  /** row index → { nameCount, lines } of the description still to print */
  const pending = new Map();
  pdf.autoTable({
    ...base,
    rowPageBreak: 'avoid', // a row never splits, so the name / description lines stay together
    head: [[...REPORT_COLUMNS]],
    body: buildReportRows(assets),
    columnStyles: {
      0: { cellWidth: 24 },
      [ARTICLE_COLUMN]: { cellWidth: 'auto', fontStyle: 'bold', valign: 'top' },
      5: { halign: 'right', cellWidth: 18 },
      6: { cellWidth: 22 },
      7: { halign: 'right', cellWidth: 28 },
      8: { cellWidth: 50 },
    },
    willDrawCell: (data) => {
      if (data.section !== 'body' || data.column.index !== ARTICLE_COLUMN) return;
      const cell = cells[data.row.index];
      if (!cell?.description) return;
      pdf.setFont(undefined, 'bold');
      pdf.setFontSize(data.cell.styles.fontSize);
      const width = data.cell.width - data.cell.padding('horizontal');
      const nameCount = Math.min(pdf.splitTextToSize(cell.name, width).length, data.cell.text.length);
      pending.set(data.row.index, { nameCount, lines: data.cell.text.slice(nameCount) });
      data.cell.text = data.cell.text.slice(0, nameCount);
    },
    didDrawCell: (data) => {
      if (data.section !== 'body' || data.column.index !== ARTICLE_COLUMN) return;
      const description = pending.get(data.row.index);
      if (!description?.lines.length) return;
      const fontSize = data.cell.styles.fontSize;
      const fontMm = fontSize / pdf.internal.scaleFactor;
      const lineFactor = pdf.getLineHeightFactor();
      // Same baseline as AutoTable's first line (valign top), moved down by the name lines.
      const firstY = data.cell.y + data.cell.padding('top') + fontMm * (2 - lineFactor) + description.nameCount * fontMm * lineFactor;
      pdf.setFont(undefined, 'normal');
      pdf.setFontSize(fontSize);
      pdf.setTextColor(...COLORS.text);
      description.lines.forEach((line, index) => pdf.text(line.trim(), data.cell.x + data.cell.padding('left'), firstY + index * fontMm * lineFactor));
    },
  });
  return pdf.lastAutoTable.finalY;
}

/** One text line cut to `width` mm ("..." when it does not fit). */
function fitLine(pdf, text, width) {
  const [first, ...rest] = pdf.splitTextToSize(text, width);
  return rest.length ? `${first.replace(/\s+$/, '')}...` : first;
}

/** The photo, whole (contain), centered in the square frame; or a soft placeholder text. */
function drawPhoto(pdf, image, x, y, missingText) {
  const size = CARD.photoMm;
  pdf.setFillColor(...PHOTO_FILL);
  pdf.rect(x, y, size, size, 'F');
  if (image) {
    const width = image.ratio >= 1 ? size : size * image.ratio;
    const height = image.ratio >= 1 ? size / image.ratio : size;
    try {
      pdf.addImage(image.data, 'JPEG', x + (size - width) / 2, y + (size - height) / 2, width, height);
      return;
    } catch (error) {
      console.warn('[VintoCentral] photo could not be drawn', error);
    }
  }
  pdf.setFont(undefined, 'normal');
  pdf.setFontSize(11);
  pdf.setTextColor(...COLORS.muted);
  pdf.text(missingText, x + size / 2, y + size / 2, { align: 'center', baseline: 'middle' });
}

/** Text cut to at most `max` lines of `width` mm; the last kept line ends in "..." when text was left out. */
function clampLines(pdf, text, width, max) {
  if (max <= 0 || !text) return [];
  const lines = pdf.splitTextToSize(text, width);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  kept[max - 1] = fitLine(pdf, `${lines[max - 1]} ${lines[max]}`, width);
  return kept;
}

/**
 * Observations paragraph: the bold label starts the first line, the text follows and wraps.
 * @returns {string[]} the lines (the first one without the label), at most `max`
 */
function remarksLines(pdf, text, width, labelWidth, max) {
  if (max <= 0 || !text) return [];
  // Room for the label on the first line: wrap as if the label were part of the text.
  const placeholder = '\u00a0'.repeat(Math.ceil(labelWidth / Math.max(pdf.getTextWidth('\u00a0'), 0.1)));
  const lines = clampLines(pdf, `${placeholder}${text}`, width, max);
  if (lines.length) lines[0] = lines[0].replace(/^\u00a0+/, '');
  return lines;
}

/**
 * One card: frame, photo on the left; on the right the name (top), the description and the observations
 * (sharing the lines that fit) and Marca / Modelo / Cantidad / Estado / Valor total anchored to the bottom.
 */
function drawCard(pdf, asset, image, missingText, { x, y, width }) {
  pdf.setDrawColor(...COLORS.rule);
  pdf.setLineWidth(0.3);
  pdf.roundedRect(x, y, width, CARD.height, CARD.radius, CARD.radius, 'S');

  const photoX = x + CARD.padding;
  const photoY = y + (CARD.height - CARD.photoMm) / 2;
  drawPhoto(pdf, image, photoX, photoY, missingText);

  const textX = photoX + CARD.photoMm + CARD.textGap;
  const textWidth = x + width - CARD.padding - textX;
  const { title, description, remarks, lines } = buildCardFields(asset);

  // Name
  pdf.setFont(undefined, 'bold');
  pdf.setFontSize(CARD.titleSize);
  pdf.setTextColor(...COLORS.primary);
  const titleLines = clampLines(pdf, title, textWidth, CARD.titleLines);
  const titleTop = photoY + 6;
  titleLines.forEach((line, index) => pdf.text(line, textX, titleTop + index * CARD.titleStep));
  const titleBottom = titleTop + (titleLines.length - 1) * CARD.titleStep;

  // Details, anchored to the bottom of the photo frame
  const detailsTop = photoY + CARD.photoMm - 1.5 - (lines.length - 1) * CARD.lineStep;

  // Description and observations share the space left between the name and the details.
  const middleTop = titleBottom + 5.5;
  const room = detailsTop - 8 - middleTop; // 8 mm: a clear gap above «Marca»
  const middleLines = room >= 0 ? Math.floor(room / CARD.descriptionStep) + 1 : 0;
  pdf.setFontSize(CARD.descriptionSize);
  pdf.setFont(undefined, 'bold');
  const labelText = `${CARD_REMARKS_LABEL} `;
  const labelWidth = pdf.getTextWidth(labelText);
  pdf.setFont(undefined, 'normal');
  const needs = [
    description ? pdf.splitTextToSize(description, textWidth).length : 0,
    remarks ? remarksLines(pdf, remarks, textWidth, labelWidth, Infinity).length : 0,
  ];
  const [descriptionCount, remarksCount] = shareLines(middleLines, needs);

  let lineY = middleTop;
  pdf.setTextColor(...COLORS.text);
  clampLines(pdf, description, textWidth, descriptionCount).forEach((line) => {
    pdf.text(line, textX, lineY);
    lineY += CARD.descriptionStep;
  });
  remarksLines(pdf, remarks, textWidth, labelWidth, remarksCount).forEach((line, index) => {
    if (index === 0) {
      pdf.setFont(undefined, 'bold');
      pdf.setTextColor(...COLORS.muted);
      pdf.text(labelText, textX, lineY);
      pdf.setFont(undefined, 'normal');
      pdf.setTextColor(...COLORS.text);
      pdf.text(line, textX + labelWidth, lineY);
    } else {
      pdf.text(line, textX, lineY);
    }
    lineY += CARD.descriptionStep;
  });

  lines.forEach(([label, value], index) => {
    const lineY = detailsTop + index * CARD.lineStep;
    pdf.setFont(undefined, 'normal');
    pdf.setFontSize(CARD.lineSize);
    pdf.setTextColor(...COLORS.muted);
    const labelText = `${label}: `;
    pdf.text(labelText, textX, lineY);
    const labelWidth = pdf.getTextWidth(labelText);
    pdf.setFont(undefined, 'bold');
    pdf.setTextColor(...COLORS.text);
    pdf.text(fitLine(pdf, value, textWidth - labelWidth), textX + labelWidth, lineY);
  });
}

/** "Con fotos": the cards, 2 × 2 per page. @returns {number} y under the last card */
function drawCards(pdf, assets, images, startY) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const cardWidth = (pageWidth - PAGE.margin * 2 - CARD.gap * (CARD.columns - 1)) / CARD.columns;
  const slots = layoutCards(assets.length, {
    columns: CARD.columns,
    cardWidth,
    cardHeight: CARD.height,
    gap: CARD.gap,
    left: PAGE.margin,
    top: PAGE.margin,
    firstTop: startY,
    bottom: pageHeight - PAGE.margin - PAGE.footerY - 2,
  });
  let page = 0;
  slots.forEach((slot, index) => {
    while (page < slot.page) {
      pdf.addPage();
      page += 1;
    }
    // An article with a photo that could not be downloaded says so; one without photos says "Sin foto".
    const missingText = principalPhotoUrl(assets[index]) ? 'Foto no disponible' : 'Sin foto';
    drawCard(pdf, assets[index], images[index], missingText, { x: slot.x, y: slot.y, width: cardWidth });
  });
  const lastSlot = slots[slots.length - 1];
  return lastSlot ? lastSlot.y + CARD.height : startY;
}

/**
 * @param {{
 *   assets: object[], department: string, filterSummary: string, generatedBy: string,
 *   format?: 'cards'|'table', onProgress?: (done: number, total: number) => void
 * }} input
 *   department: department name, or "Todos los departamentos"; filterSummary: the other filters ('' = none)
 * @returns {Promise<{ failedPhotos: number, blockedPhotos: number, totalPhotos: number }>}
 */
export async function generateAssetReportPdf({ assets, department, filterSummary, generatedBy, format = REPORT_FORMATS.table, onProgress }) {
  const withCards = format === REPORT_FORMATS.cards;
  const jsPDF = await loadPdfLibrary();
  const photos = withCards ? await collectPhotos(assets, onProgress) : { images: [], failed: 0, blocked: 0, withPhoto: 0 };
  const logo = await loadLogo();

  const pdf = newDocument(jsPDF);
  const headerBottom = drawHeader(pdf, {
    title: REPORT_TITLE,
    department,
    generatedBy,
    extraLine: filterSummary ? `Filtros: ${filterSummary}` : '',
    logo,
  });

  const contentBottom = withCards ? drawCards(pdf, assets, photos.images, headerBottom + 6) : drawTable(pdf, assets, headerBottom + 5);

  drawSignatures(pdf, contentBottom, SIGNATURES.map((label) => ({ label })));
  drawFooters(pdf, formatDateTime(new Date()));

  pdf.save(`inventario-${todayIso()}.pdf`);
  return { failedPhotos: photos.failed, blockedPhotos: photos.blocked, totalPhotos: photos.withPhoto };
}
