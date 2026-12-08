/**
 * "Informe de artículos" card of the reports page: a 2-step form (shared/stepper.js) that downloads the
 * PDF (report.service.js).
 *   1. Artículos — filters + live count
 *   2. Formato   — Con fotos (one card per article with its foto principal) or Sin fotos (minimalist table)
 */
import { h } from '../../core/dom.js';
import { ValidationError } from '../../core/errors.js';
import { notify } from '../../core/notify.js';
import { session } from '../../core/session.js';
import { AVAILABILITY, CONDITIONS } from '../../config/app-config.js';
import { field, runSubmit, select } from '../../shared/form.js';
import { choiceGroup } from '../../shared/choice.js';
import { createStepper } from '../../shared/stepper.js';
import { formatNumber } from '../../shared/format.js';
import { assetStore } from '../assets/asset.store.js';
import { assetTypeStore, categoryStore, locationStore, catalogLookups, catalogOptions } from '../catalogs/catalog.store.js';
import { EMPTY_FILTERS, filterAssets, sortAssets } from '../assets/asset-filter.js';
import { principalPhotoUrl, REPORT_FORMATS } from './asset-report.model.js';
import { generateAssetReportPdf } from './report.service.js';

const ALL_DEPARTMENTS = 'Todos los departamentos';
const NO_ARTICLES = 'No hay artículos con estos filtros. Cambie algún filtro o elija «Todos».';
const FORMAT_OPTIONS = Object.freeze({
  [REPORT_FORMATS.cards]: 'Con fotos: una tarjeta por artículo, con su foto grande',
  [REPORT_FORMATS.table]: 'Sin fotos: una tabla sencilla',
});

const plural = (count, word) => `${formatNumber(count)} ${word}${count === 1 ? '' : 's'}`;

/** Message after the download when some photos could not be included (null = all fine). */
function photoOutcomeMessage({ failedPhotos, blockedPhotos, totalPhotos }) {
  if (!failedPhotos) return null;
  if (blockedPhotos) {
    return 'El reporte salió sin fotos porque Firebase Storage todavía no permite descargarlas (falta configurar CORS). El administrador debe hacerlo una sola vez: docs/deployment.md, paso 4b.';
  }
  if (failedPhotos === totalPhotos) {
    return 'El reporte se descargó sin fotos: no se pudieron descargar. Revise su conexión e intente de nuevo.';
  }
  return `El reporte se descargó, pero ${failedPhotos} de ${totalPhotos} fotos no se pudieron incluir (dicen «Foto no disponible»).`;
}

export function assetReportCard() {
  const type = select(catalogOptions(assetTypeStore), { placeholder: 'Todas' });
  const category = select(catalogOptions(categoryStore), { placeholder: 'Todos' });
  const place = select(catalogOptions(locationStore), { placeholder: 'Todas' });
  const condition = select(CONDITIONS, { placeholder: 'Todos' });
  const availability = select(AVAILABILITY, { placeholder: 'Toda' });
  const format = choiceGroup({ name: 'reportFormat', label: '¿Cómo quiere el reporte?', options: FORMAT_OPTIONS, value: REPORT_FORMATS.cards });
  const preview = h('p', { class: 'lead', role: 'status' });
  const formatNote = h('p', { class: 'muted', role: 'status' });

  const selection = () =>
    sortAssets(
      filterAssets(
        assetStore.getAll(),
        { ...EMPTY_FILTERS, typeId: type.value, categoryId: category.value, locationId: place.value, condition: condition.value, availability: availability.value },
        catalogLookups,
      ),
      'name:asc',
    );
  const describeOtherFilters = () =>
    [
      type.value ? `Tipo de artículo: ${catalogLookups.typeName(type.value)}` : '',
      place.value ? `Ubicación: ${catalogLookups.locationName(place.value)}` : '',
      condition.value ? `Estado: ${CONDITIONS[condition.value]}` : '',
      availability.value ? `Disponibilidad: ${AVAILABILITY[availability.value]}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  const errorsOf = () => (selection().length ? {} : { reportTypeId: NO_ARTICLES });

  /** Step 2: what the chosen format will print. */
  function describeFormat() {
    const assets = selection();
    const withoutPhoto = assets.filter((asset) => !principalPhotoUrl(asset)).length;
    formatNote.textContent =
      format.value() === REPORT_FORMATS.cards
        ? `Cada tarjeta muestra la foto principal del artículo (se elige en el artículo con «Hacer principal»).${withoutPhoto ? ` ${plural(withoutPhoto, 'artículo')} sin foto dirá${withoutPhoto === 1 ? '' : 'n'} «Sin foto».` : ''}`
        : 'El reporte será una tabla sencilla, sin fotos.';
  }
  format.onChange(describeFormat);

  const steps = [
    {
      title: 'Artículos',
      instructions: 'Elija qué artículos entran en el reporte. Deje «Todos» para incluir toda la iglesia.',
      fields: ['reportTypeId'],
      nodes: h(
        'div',
        { class: 'form-grid field--wide' },
        field({ label: 'Tipo de artículo', name: 'reportTypeId', control: type }),
        field({ label: 'Departamento', name: 'reportCategoryId', control: category }),
        field({ label: 'Ubicación', name: 'reportLocationId', control: place }),
        field({ label: 'Estado', name: 'reportCondition', control: condition }),
        field({ label: 'Disponibilidad', name: 'reportAvailability', control: availability }),
        h('div', { class: 'field--wide' }, preview),
      ),
    },
    {
      title: 'Formato',
      instructions: 'Elija con fotos o sin fotos. Luego presione «Descargar PDF».',
      fields: ['reportFormat'],
      nodes: h('div', { class: 'stack field--wide' }, format.node, formatNote),
    },
  ];

  const stepper = createStepper({
    label: 'Informe de artículos',
    steps,
    submitLabel: 'Descargar PDF',
    compact: true,
    validateStep: errorsOf,
    onStepChange: (index) => {
      if (index === steps.length - 1) describeFormat();
    },
    onSubmit: async () => {
      let outcome = null;
      const done = await runSubmit(
        stepper.form,
        stepper.submitButton,
        async () => {
          const errors = errorsOf();
          if (Object.keys(errors).length) throw new ValidationError(errors);
          const progressText = stepper.submitButton.querySelector('.inv-loader-text');
          outcome = await generateAssetReportPdf({
            assets: selection(),
            department: category.value ? catalogLookups.categoryName(category.value) : ALL_DEPARTMENTS,
            filterSummary: describeOtherFilters(),
            generatedBy: session.profile.displayName,
            format: format.value(),
            onProgress: (count, total) => {
              if (total && progressText) progressText.textContent = `Preparando fotos ${count} de ${total}…`;
            },
          });
        },
        'Preparando reporte…',
        { onInvalid: stepper.revealErrors },
      );
      if (!done) return;
      const warning = outcome && photoOutcomeMessage(outcome);
      if (warning) notify.info(warning);
      else notify.success('Reporte descargado.');
    },
  });

  function update() {
    const assets = selection();
    if (!assets.length) {
      preview.textContent = NO_ARTICLES;
    } else {
      const withPhoto = assets.filter((asset) => principalPhotoUrl(asset)).length;
      preview.textContent = `El reporte incluirá ${plural(assets.length, 'artículo')}, ${formatNumber(withPhoto)} con foto.`;
    }
    describeFormat();
  }
  [type, category, place, condition, availability].forEach((control) => control.addEventListener('change', update));

  const node = h('section', { class: 'card stack' }, stepper.form);
  return { node, update };
}
