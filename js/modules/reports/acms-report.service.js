/**
 * "Informe ACMS" PDF: a copy of the official paper form "Inventario de equipos y otros", A4 portrait.
 *   header      — IASD symbol + "Iglesia Adventista del Séptimo Día" (left), title (center), ACMS logo (right)
 *   fields      — Iglesia/Grupo, Distrito and "Al:" on dotted lines (+ a muted line with the filters, if any)
 *   table       — Cantidad, Descripción, Costo, Nº Serie, Ubicación, Observaciones + "Total costos equipos y otros"
 *   people      — Personas responsables que efectuaron el inventario (Nº, nombres, cargo, firma)
 *   closing     — Registro de voto; signature lines "Fecha de Inventario" and "VºBº Pastor Distrital"
 * Rows, total and texts come from acms-report.model.js (pure, tested); only this file touches jsPDF.
 */
import { ACMS_REPORT } from '../../config/app-config.js';
import { formatCurrency, formatDateTime, todayIso } from '../../shared/format.js';
import { COLORS, PAGE, drawFooters, loadLogo, loadPdfLibrary } from './report-layout.js';
import {
  ACMS_COLUMNS,
  ACMS_PEOPLE_COLUMNS,
  ACMS_TITLE,
  ACMS_TOTAL_LABEL,
  acmsDateText,
  acmsShortDate,
  buildAcmsRows,
  buildPeopleRows,
  totalCost,
} from './acms-report.model.js';

/** Navy lines and a soft blue-grey header, like the printed form. */
const FORM = Object.freeze({ ink: [38, 56, 110], line: [70, 86, 140], headFill: [218, 224, 238] });
/** Logo heights in mm (the width follows each image's aspect ratio). */
const LOGO_MM = Object.freeze({ iasd: 12, acms: 11 });
/** Height kept free after the article table for the people table, the vote and the signatures. */
const CLOSING_BLOCK_MM = 100;

function tableOptions(startY) {
  return {
    startY,
    theme: 'grid',
    showHead: 'everyPage',
    styles: { fontSize: 8.5, cellPadding: 1.8, textColor: COLORS.text, lineColor: FORM.line, lineWidth: 0.2, valign: 'middle', minCellHeight: 7 },
    headStyles: { fillColor: FORM.headFill, textColor: FORM.ink, fontStyle: 'bold', halign: 'center', fontSize: 7.5 },
    margin: { left: PAGE.margin, right: PAGE.margin, top: PAGE.margin, bottom: PAGE.margin + PAGE.footerY },
  };
}

function drawHeader(pdf, logos) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const right = pageWidth - PAGE.margin;

  let churchX = PAGE.margin;
  if (logos.iasd) {
    pdf.addImage(logos.iasd.data, 'PNG', PAGE.margin, 9, LOGO_MM.iasd * logos.iasd.ratio, LOGO_MM.iasd);
    churchX += LOGO_MM.iasd * logos.iasd.ratio + 2;
  }
  pdf.setFont(undefined, 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...FORM.ink);
  pdf.text(['Iglesia Adventista', 'del Séptimo Día'], churchX, 14);

  pdf.setFont(undefined, 'bold');
  pdf.setFontSize(14);
  pdf.text(ACMS_TITLE, pageWidth / 2, 17, { align: 'center' });

  if (logos.acms) {
    const width = LOGO_MM.acms * logos.acms.ratio;
    pdf.addImage(logos.acms.data, 'PNG', right - width, 9.5, width, LOGO_MM.acms);
  } else {
    pdf.setFontSize(13);
    pdf.text('ACMS', right, 17, { align: 'right' });
  }
}

/** "Label: value" written over a dotted line that ends at `endX`. */
function drawLineField(pdf, { label, value, x, y, endX }) {
  pdf.setFont(undefined, 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(...COLORS.text);
  pdf.text(label, x, y);
  const lineStart = x + pdf.getTextWidth(label) + 1.5;
  pdf.setDrawColor(...COLORS.muted);
  pdf.setLineWidth(0.25);
  pdf.setLineDashPattern([0.4, 0.9], 0);
  pdf.line(lineStart, y + 1, endX, y + 1);
  pdf.setLineDashPattern([], 0);
  if (!value) return;
  pdf.setFont(undefined, 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(...FORM.ink);
  pdf.text(pdf.splitTextToSize(value, endX - lineStart - 2)[0], lineStart + 2, y - 0.3);
}

/** Iglesia/Grupo, Distrito and "Al:"; returns the y where the article table may start. */
function drawFormFields(pdf, form, filterSummary) {
  const right = pdf.internal.pageSize.getWidth() - PAGE.margin;
  drawLineField(pdf, { label: 'Iglesia/Grupo:', value: form.church, x: PAGE.margin, y: 30, endX: right });
  drawLineField(pdf, { label: 'Distrito:', value: form.district, x: PAGE.margin, y: 38, endX: 118 });
  drawLineField(pdf, { label: 'Al:', value: acmsDateText(form.asOf), x: 122, y: 38, endX: right });
  if (!filterSummary) return 43;
  pdf.setFont(undefined, 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...COLORS.muted);
  pdf.text(pdf.splitTextToSize(`Filtros: ${filterSummary}`, right - PAGE.margin)[0], PAGE.margin, 44.5);
  return 47;
}

function drawArticleTable(pdf, startY, assets, lookups) {
  const base = tableOptions(startY);
  // No border and NO fill: a white fill would paint over the bottom line of the last row.
  const noBorder = { lineWidth: 0, fillColor: false };
  pdf.autoTable({
    ...base,
    head: [ACMS_COLUMNS.map((column) => column.toUpperCase())],
    body: buildAcmsRows(assets, lookups),
    foot: [[
      { content: ACMS_TOTAL_LABEL.toUpperCase(), colSpan: 2, styles: { ...noBorder, halign: 'right' } },
      { content: formatCurrency(totalCost(assets)), styles: { fillColor: FORM.headFill, halign: 'right' } },
      { content: '', colSpan: 3, styles: noBorder },
    ]],
    showFoot: 'lastPage',
    footStyles: { textColor: FORM.ink, fontStyle: 'bold', fontSize: 8, fillColor: false },
    columnStyles: {
      0: { cellWidth: 20, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 25, halign: 'right' },
      3: { cellWidth: 25 },
      4: { cellWidth: 28 },
      5: { cellWidth: 36 },
    },
  });
  return pdf.lastAutoTable.finalY;
}

function drawPeople(pdf, top, people) {
  pdf.setFont(undefined, 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(...COLORS.text);
  pdf.text('Personas responsables que efectuaron el inventario:', PAGE.margin, top);
  pdf.autoTable({
    ...tableOptions(top + 3),
    head: [ACMS_PEOPLE_COLUMNS.map((column) => column.toUpperCase())],
    body: buildPeopleRows(people),
    styles: { ...tableOptions(0).styles, minCellHeight: 8 },
    columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 'auto' }, 2: { cellWidth: 55 }, 3: { cellWidth: 45 } },
  });
  return pdf.lastAutoTable.finalY;
}

/** One signature: the value above the line (when known) and the caption below it. */
function drawSignature(pdf, { center, y, value, caption }) {
  const half = 30;
  pdf.setDrawColor(...COLORS.muted);
  pdf.setLineWidth(0.3);
  pdf.line(center - half, y, center + half, y);
  pdf.setFont(undefined, 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(...FORM.ink);
  pdf.text(value, center, y - 2, { align: 'center' });
  pdf.setFont(undefined, 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(...COLORS.text);
  pdf.text(caption, center, y + 5, { align: 'center' });
}

function drawClosing(pdf, top, form) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  drawLineField(pdf, { label: 'Registro de voto:', value: form.vote, x: PAGE.margin, y: top, endX: 118 });
  const lineY = top + 24;
  drawSignature(pdf, { center: pageWidth * 0.27, y: lineY, value: acmsShortDate(form.inventoryDate) || '/          /', caption: 'Fecha de Inventario' });
  drawSignature(pdf, { center: pageWidth * 0.73, y: lineY, value: form.pastor, caption: 'VºBº Pastor Distrital' });
}

/**
 * @param {{ assets: object[], form: ReturnType<typeof import('./acms-report.model.js').sanitizeAcmsForm>,
 *   filterSummary: string, lookups: { locationName: (id: string) => string } }} input
 *   form: already sanitised and validated; filterSummary: department / location filters ('' = none)
 */
export async function generateAcmsReportPdf({ assets, form, filterSummary, lookups }) {
  const jsPDF = await loadPdfLibrary();
  const [iasd, acms] = await Promise.all([loadLogo(ACMS_REPORT.iasdLogo), loadLogo(ACMS_REPORT.logo)]);

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawHeader(pdf, { iasd, acms });
  const tableTop = drawFormFields(pdf, form, filterSummary);
  let y = drawArticleTable(pdf, tableTop, assets, lookups) + 9;

  const pageHeight = pdf.internal.pageSize.getHeight();
  if (y + CLOSING_BLOCK_MM > pageHeight - PAGE.margin - PAGE.footerY) {
    pdf.addPage();
    y = PAGE.margin + 6;
  }
  y = drawPeople(pdf, y, form.people) + 11;
  drawClosing(pdf, y, form);

  drawFooters(pdf, formatDateTime(new Date()));
  pdf.save(`acms-inventario-${todayIso()}.pdf`);
}
