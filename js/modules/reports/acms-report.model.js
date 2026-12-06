/**
 * "Informe ACMS" — pure helpers (no DOM, no Firebase) for the official form "Inventario de equipos y otros":
 * sanitising / validating the form, the article rows (Cantidad, Descripción, Costo, Nº Serie, Ubicación,
 * Observaciones), the total cost and the "Al:" date text. Nothing is stored: the form only feeds the PDF.
 */
import { ACMS_REPORT, CONDITIONS, LIMITS } from '../../config/app-config.js';
import { cleanText, isIsoDate } from '../../shared/validation.js';
import { formatCurrency, formatNumber } from '../../shared/format.js';
import { availabilityOf, isUnavailable } from '../assets/asset.model.js';

const L = LIMITS.acmsReport;

export const ACMS_TITLE = 'INVENTARIO DE EQUIPOS Y OTROS';
export const ACMS_COLUMNS = Object.freeze(['Cantidad', 'Descripción', 'Costo', 'Nº Serie', 'Ubicación', 'Observaciones']);
export const ACMS_PEOPLE_COLUMNS = Object.freeze(['Nº', 'Nombres y apellidos', 'Cargo en la iglesia', 'Firma']);
export const ACMS_TOTAL_LABEL = 'Total costos equipos y otros';

const MONTHS = Object.freeze([
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]);

/**
 * Keeps only the known fields, trimmed and cut to their limits; always ACMS_REPORT.people people.
 * @param {{ church?: string, district?: string, asOf?: string, people?: Array<{ name?: string, role?: string }>,
 *   vote?: string, inventoryDate?: string, pastor?: string }} input
 */
export function sanitizeAcmsForm(input = {}) {
  const people = Array.from({ length: ACMS_REPORT.people }, (_, index) => ({
    name: cleanText(input.people?.[index]?.name, L.personName),
    role: cleanText(input.people?.[index]?.role, L.personRole),
  }));
  return {
    church: cleanText(input.church, L.church),
    district: cleanText(input.district, L.district),
    asOf: typeof input.asOf === 'string' ? input.asOf.trim() : '',
    people,
    vote: cleanText(input.vote, L.vote),
    inventoryDate: typeof input.inventoryDate === 'string' ? input.inventoryDate.trim() : '',
    pastor: cleanText(input.pastor, L.pastor),
  };
}

/**
 * Field name → message. People are optional, but a role without a name is not.
 * @returns {Record<string, string>}
 */
export function validateAcmsForm(form) {
  const errors = {};
  if (!form.church) errors.church = 'Escriba el nombre de la iglesia o grupo.';
  if (!form.district) errors.district = 'Escriba el distrito.';
  if (!isIsoDate(form.asOf)) errors.asOf = 'Elija la fecha del inventario.';
  if (form.inventoryDate && !isIsoDate(form.inventoryDate)) errors.inventoryDate = 'La fecha no es válida.';
  form.people.forEach((person, index) => {
    if (person.role && !person.name) errors[`personName${index}`] = 'Escriba el nombre de esta persona, o borre el cargo.';
  });
  return errors;
}

/** "2026-12-06" → "6 de diciembre de 2026"; invalid → ''. */
export function acmsDateText(isoDate) {
  if (!isIsoDate(isoDate)) return '';
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day} de ${MONTHS[month - 1]} de ${year}`;
}

/** "2026-12-06" → "06/12/2026"; invalid → ''. */
export function acmsShortDate(isoDate) {
  if (!isIsoDate(isoDate)) return '';
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const quantityOf = (asset) => (Number.isInteger(asset.quantity) && asset.quantity > 0 ? asset.quantity : 1);
const unitCents = (asset) => (Number.isFinite(asset.value) && asset.value > 0 ? Math.round(asset.value * 100) : 0);

/** Line cost = unit value × quantity, in Bolivianos (0 when the article has no value). */
export function lineCost(asset) {
  return (unitCents(asset) * quantityOf(asset)) / 100;
}

/** Sum of every line cost, computed in cents so the total has no rounding drift. */
export function totalCost(assets) {
  return assets.reduce((sum, asset) => sum + unitCents(asset) * quantityOf(asset), 0) / 100;
}

/** "Silla plástica (Rimax · Tonga)", or only the name. */
function descriptionText(asset) {
  const details = [text(asset.brand), text(asset.model)].filter(Boolean).join(' · ');
  return details ? `${asset.name} (${details})` : asset.name;
}

/** Condition, "Motivo: …" (only while not available) and the notes, one per line. */
function remarksText(asset) {
  const reason = isUnavailable(availabilityOf(asset)) ? text(asset.unavailableReason) : '';
  return [CONDITIONS[asset.condition] ?? '', reason ? `Motivo: ${reason}` : '', text(asset.notes)].filter(Boolean).join('\n') || '—';
}

/**
 * Article rows in ACMS_COLUMNS order, plus blank rows up to `minRows` (for handwritten additions).
 * @param {{ locationName: (id: string) => string }} lookups
 */
export function buildAcmsRows(assets, lookups, minRows = ACMS_REPORT.minRows) {
  const rows = assets.map((asset) => {
    const cost = lineCost(asset);
    return [
      formatNumber(quantityOf(asset)),
      descriptionText(asset),
      cost > 0 ? formatCurrency(cost) : '—',
      text(asset.serialNumber) || '—',
      lookups.locationName(asset.locationId),
      remarksText(asset),
    ];
  });
  while (rows.length < minRows) rows.push(ACMS_COLUMNS.map(() => ''));
  return rows;
}

/** Rows of the "Personas responsables" table: number, name, role and an empty signature cell. */
export function buildPeopleRows(people) {
  return people.map((person, index) => [String(index + 1), person.name, person.role, '']);
}
