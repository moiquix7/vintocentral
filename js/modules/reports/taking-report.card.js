/**
 * "Informe de toma de inventario" form: 2 steps (shared/stepper.js) that download the PDF
 * (taking-report.service.js).
 *   1. Artículos — departamento, ubicación + live count (a selection without articles cannot go on)
 *   2. Fecha     — «Inventario iniciado el» (default: the round date of the inventory-taking page)
 *                  + live "N verificados y M pendientes"
 */
import { h } from '../../core/dom.js';
import { ValidationError } from '../../core/errors.js';
import { notify } from '../../core/notify.js';
import { session } from '../../core/session.js';
import { field, input, runSubmit, select } from '../../shared/form.js';
import { createStepper } from '../../shared/stepper.js';
import { formatNumber, todayIso } from '../../shared/format.js';
import { assetStore } from '../assets/asset.store.js';
import { categoryStore, locationStore, catalogLookups, catalogOptions } from '../catalogs/catalog.store.js';
import { EMPTY_FILTERS, filterAssets, sortAssets } from '../assets/asset-filter.js';
import { inventoryProgress, normalizeRoundStart } from '../inventory/inventory.model.js';
import { loadRoundStart } from '../inventory/inventory-round.store.js';
import { generateTakingReportPdf } from './taking-report.service.js';

const ALL_DEPARTMENTS = 'Todos los departamentos';
const NO_ARTICLES = 'No hay artículos con estos filtros. Elija otro departamento o ubicación.';

const plural = (count, word) => `${formatNumber(count)} ${word}${count === 1 ? '' : 's'}`;

export function takingReportCard() {
  const category = select(catalogOptions(categoryStore), { placeholder: 'Todos' });
  const place = select(catalogOptions(locationStore), { placeholder: 'Todas' });
  const roundStart = input({ type: 'date', max: todayIso(), value: loadRoundStart() });
  const countPreview = h('p', { class: 'lead', role: 'status' });
  const progressPreview = h('p', { class: 'lead', role: 'status' });

  const roundDate = () => normalizeRoundStart(roundStart.value, todayIso());
  // Walking order, as in the inventory-taking grid.
  const selection = () =>
    sortAssets(
      filterAssets(assetStore.getAll(), { ...EMPTY_FILTERS, categoryId: category.value, locationId: place.value }, catalogLookups),
      'location:asc',
      catalogLookups,
    );
  const errorsOf = () => (selection().length ? {} : { takingCategoryId: NO_ARTICLES });

  const steps = [
    {
      title: 'Artículos',
      instructions: 'Elija qué artículos entran. Deje «Todos» para toda la iglesia.',
      fields: ['takingCategoryId'],
      nodes: h(
        'div',
        { class: 'form-grid field--wide' },
        field({ label: 'Departamento', name: 'takingCategoryId', control: category }),
        field({ label: 'Ubicación', name: 'takingLocationId', control: place }),
        h('div', { class: 'field--wide' }, countPreview),
      ),
    },
    {
      title: 'Fecha',
      instructions: 'Revise la fecha de inicio del inventario y presione «Descargar PDF».',
      fields: ['takingRoundStart'],
      nodes: h(
        'div',
        { class: 'form-grid field--wide' },
        field({ label: 'Inventario iniciado el', name: 'takingRoundStart', control: roundStart, hint: 'La misma fecha de la página Toma de inventario.' }),
        h('div', { class: 'field--wide' }, progressPreview),
      ),
    },
  ];

  const stepper = createStepper({
    label: 'Informe de toma de inventario',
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
          await generateTakingReportPdf({
            assets: selection(),
            roundStart: roundDate(),
            department: category.value ? catalogLookups.categoryName(category.value) : ALL_DEPARTMENTS,
            filterSummary: place.value ? `Ubicación: ${catalogLookups.locationName(place.value)}` : '',
            generatedBy: session.profile.displayName,
            lookups: catalogLookups,
          });
        },
        'Preparando reporte…',
        { onInvalid: stepper.revealErrors },
      );
      if (done) notify.success('Reporte descargado.');
    },
  });

  function update() {
    roundStart.value = roundDate();
    const assets = selection();
    countPreview.textContent = assets.length ? `El reporte incluirá ${plural(assets.length, 'artículo')}.` : NO_ARTICLES;
    const { checked, total } = inventoryProgress(assets, roundStart.value);
    progressPreview.textContent = `${formatNumber(checked)} verificados y ${formatNumber(total - checked)} pendientes.`;
  }
  [category, place, roundStart].forEach((control) => control.addEventListener('change', update));

  return { node: h('section', { class: 'card stack' }, stepper.form), update };
}
