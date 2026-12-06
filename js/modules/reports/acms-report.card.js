/**
 * "Informe ACMS" card of the reports page: a 4-step form (shared/stepper.js) that fills in the official
 * form "Inventario de equipos y otros" and downloads it as PDF (acms-report.service.js).
 *   1. Iglesia y fecha · 2. Artículos (filters + live count) · 3. Responsables · 4. Voto y firmas
 * Nothing is stored: the values only feed the PDF.
 */
import { h } from '../../core/dom.js';
import { ValidationError } from '../../core/errors.js';
import { notify } from '../../core/notify.js';
import { ACMS_REPORT, LIMITS } from '../../config/app-config.js';
import { field, input, runSubmit, select } from '../../shared/form.js';
import { createStepper } from '../../shared/stepper.js';
import { formatCurrency, formatNumber, todayIso } from '../../shared/format.js';
import { assetStore } from '../assets/asset.store.js';
import { categoryStore, locationStore, catalogLookups, catalogOptions } from '../catalogs/catalog.store.js';
import { EMPTY_FILTERS, filterAssets, sortAssets } from '../assets/asset-filter.js';
import { sanitizeAcmsForm, totalCost, validateAcmsForm } from './acms-report.model.js';
import { generateAcmsReportPdf } from './acms-report.service.js';

const L = LIMITS.acmsReport;
const NO_ARTICLES = 'No hay artículos con estos filtros. Elija otro departamento o ubicación.';

const text = (props) => input({ autocomplete: 'off', ...props });

function peopleControls() {
  return Array.from({ length: ACMS_REPORT.people }, () => ({
    name: text({ maxlength: L.personName, autocomplete: 'name' }),
    role: text({ maxlength: L.personRole }),
  }));
}

export function acmsReportCard() {
  const church = text({ maxlength: L.church, value: ACMS_REPORT.church });
  const district = text({ maxlength: L.district, value: ACMS_REPORT.district });
  const asOf = input({ type: 'date', value: todayIso() });
  const category = select(catalogOptions(categoryStore), { placeholder: 'Todos' });
  const place = select(catalogOptions(locationStore), { placeholder: 'Todas' });
  const people = peopleControls();
  const vote = text({ maxlength: L.vote, placeholder: 'Ej.: Voto 2026-15 de la junta de iglesia' });
  const inventoryDate = input({ type: 'date', value: todayIso() });
  const pastor = text({ maxlength: L.pastor, autocomplete: 'name' });
  const preview = h('p', { class: 'lead', role: 'status' });

  // "Fecha de inventario" follows "Al" until the user changes it.
  let inventoryDateEdited = false;
  inventoryDate.addEventListener('change', () => {
    inventoryDateEdited = true;
  });
  asOf.addEventListener('change', () => {
    if (!inventoryDateEdited) inventoryDate.value = asOf.value;
  });

  // Alphabetical, like the article list.
  const selection = () =>
    sortAssets(filterAssets(assetStore.getAll(), { ...EMPTY_FILTERS, categoryId: category.value, locationId: place.value }, catalogLookups), 'name:asc');
  const filterSummary = () =>
    [
      category.value ? `Departamento: ${catalogLookups.categoryName(category.value)}` : '',
      place.value ? `Ubicación: ${catalogLookups.locationName(place.value)}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

  const values = () =>
    sanitizeAcmsForm({
      church: church.value,
      district: district.value,
      asOf: asOf.value,
      people: people.map((person) => ({ name: person.name.value, role: person.role.value })),
      vote: vote.value,
      inventoryDate: inventoryDate.value,
      pastor: pastor.value,
    });
  const errorsOf = () => {
    const errors = validateAcmsForm(values());
    if (selection().length === 0) errors.acmsCategoryId = NO_ARTICLES;
    return errors;
  };

  const steps = [
    {
      title: 'Iglesia y fecha',
      instructions: 'Revise el nombre de la iglesia, el distrito y la fecha del inventario.',
      fields: ['church', 'district', 'asOf'],
      nodes: h(
        'div',
        { class: 'form-grid field--wide' },
        field({ label: 'Iglesia/Grupo', name: 'church', control: church, required: true }),
        field({ label: 'Distrito', name: 'district', control: district, required: true }),
        field({ label: 'Inventario al', name: 'asOf', control: asOf, required: true, hint: 'Se imprime como «Al: 6 de diciembre de 2026».' }),
      ),
    },
    {
      title: 'Artículos',
      instructions: 'Elija qué artículos entran en el reporte. Deje «Todos» para incluir toda la iglesia.',
      fields: ['acmsCategoryId'],
      nodes: h(
        'div',
        { class: 'form-grid field--wide' },
        field({ label: 'Departamento', name: 'acmsCategoryId', control: category }),
        field({ label: 'Ubicación', name: 'acmsLocationId', control: place }),
        h('div', { class: 'field--wide' }, preview),
      ),
    },
    {
      title: 'Responsables',
      instructions: `Escriba hasta ${ACMS_REPORT.people} personas que hicieron el inventario. Puede dejar filas vacías: quedan en blanco para llenarlas a mano.`,
      fields: people.map((_, index) => `personName${index}`),
      nodes: h(
        'div',
        { class: 'form-grid field--wide' },
        people.map((person, index) => [
          field({ label: `${index + 1}. Nombres y apellidos`, name: `personName${index}`, control: person.name }),
          field({ label: `${index + 1}. Cargo en la iglesia`, name: `personRole${index}`, control: person.role }),
        ]),
      ),
    },
    {
      title: 'Voto y firmas',
      instructions: 'Datos opcionales del pie del formulario. Luego presione «Descargar PDF».',
      fields: ['vote', 'inventoryDate', 'pastor'],
      nodes: h(
        'div',
        { class: 'form-grid field--wide' },
        field({ label: 'Registro de voto', name: 'vote', control: vote, wide: true }),
        field({ label: 'Fecha de inventario', name: 'inventoryDate', control: inventoryDate, hint: 'Va sobre la línea «Fecha de Inventario».' }),
        field({ label: 'Pastor distrital', name: 'pastor', control: pastor, hint: 'Opcional. Su nombre va sobre la línea «VºBº Pastor Distrital».' }),
      ),
    },
  ];

  const stepper = createStepper({
    label: 'Informe ACMS',
    steps,
    submitLabel: 'Descargar PDF',
    compact: true,
    validateStep: errorsOf,
    onSubmit: async () => {
      const done = await runSubmit(
        stepper.form,
        stepper.submitButton,
        async () => {
          const errors = errorsOf();
          if (Object.keys(errors).length) throw new ValidationError(errors);
          await generateAcmsReportPdf({ assets: selection(), form: values(), filterSummary: filterSummary(), lookups: catalogLookups });
        },
        'Preparando reporte…',
        { onInvalid: stepper.revealErrors },
      );
      if (done) notify.success('Reporte descargado.');
    },
  });

  function update() {
    const assets = selection();
    preview.textContent = assets.length
      ? `El reporte incluirá ${formatNumber(assets.length)} artículo${assets.length === 1 ? '' : 's'} · costo total ${formatCurrency(totalCost(assets))}.`
      : NO_ARTICLES;
  }
  [category, place].forEach((control) => control.addEventListener('change', update));

  const node = h(
    'section',
    { class: 'card stack' },
    h('h2', null, 'Informe ACMS (PDF)'),
    h(
      'p',
      { class: 'muted' },
      'El formulario oficial «Inventario de equipos y otros»: iglesia, distrito y fecha; una tabla con cantidad, descripción, costo, nro. de serie, ubicación y observaciones, con el total de costos; las personas responsables del inventario, el registro de voto y las firmas.',
    ),
    stepper.form,
  );
  return { node, update };
}
