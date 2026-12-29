/**
 * "Modo fácil" of «Registrar artículo» (#/assets/new/easy): senior-friendly (WCAG), one question per
 * screen with shared/stepper.js — progress («Paso 5 de 16» + bar), big «Volver» / «Seguir» buttons and big
 * answer tiles (shared/choice.js). Every field of the full form is asked (CLAUDE.md); optional screens
 * say so and «Seguir» skips them:
 *   ¿Cómo se llama? → ¿Cómo es? (opcional) → ¿Qué tipo de artículo es? → ¿Qué departamento lo cuida? →
 *   ¿Dónde está? → ¿En qué estado está? → ¿Está disponible? → ¿Cuántos hay? → ¿Cuánto vale cada uno?
 *   (opcional) → ¿Cuándo se compró? (opcional) → ¿Qué marca y modelo es? (opcional) → ¿Está empotrado
 *   o asegurado? → ¿Quiere agregar etiquetas? (opcional) → ¿Algo más que anotar? (opcional) →
 *   ¿Tiene fotos? (opcional) → Revise y registre.
 * Saved with createAsset() (same rules as the full form, duplicates refused) → "¡Registrado!".
 */
import { h, icon, mount, pageHeader } from '../../core/dom.js';
import { APP, AVAILABILITY, CONDITIONS, LIMITS } from '../../config/app-config.js';
import { formatCurrency, formatDate, todayIso } from '../../shared/format.js';
import { toNumber } from '../../shared/validation.js';
import { field, input, runSubmit } from '../../shared/form.js';
import { choiceGroup } from '../../shared/choice.js';
import { createStepper } from '../../shared/stepper.js';
import { assetStore } from './asset.store.js';
import { CATALOG_STORES, assetTypeStore, categoryStore, locationStore, catalogLookups, catalogOptions, catalogsReady } from '../catalogs/catalog.store.js';
import { createAsset } from './asset.service.js';
import { sanitizeAsset, validateAsset, isUnavailable, normalizeTags } from './asset.model.js';
import { amountInput, createPhotoState, defaultDepartment, missingCatalogsNotice, photoSection, reviewBox, similarNames } from './asset-form-parts.js';

const L = LIMITS.asset;
const TITLE = 'Registrar artículo · Modo fácil';
const YES_NO = Object.freeze({ no: 'No', yes: 'Sí' });

/** With a single option there is nothing to choose: it comes selected. */
function onlyOption(options, fallback = '') {
  const keys = Object.keys(options);
  return keys.length === 1 ? keys[0] : fallback;
}

/** A yes/no question with its visible text (several of them can share one screen). */
function yesNo(name, question) {
  const group = choiceGroup({ name, label: question, options: YES_NO, value: 'no' });
  return { group, node: h('div', { class: 'field--wide stack-tight' }, h('p', { class: 'easy-subquestion' }, question), group.node) };
}

export async function render(container) {
  await Promise.all([assetStore.whenReady(), catalogsReady()]);
  const back = h('a', { href: '#/assets', class: 'btn btn-secondary' }, icon('back'), 'Volver a Artículos');

  if (CATALOG_STORES.some((store) => !store.getAll().length)) {
    mount(container, pageHeader(TITLE, back), missingCatalogsNotice());
    return undefined;
  }

  const body = h('div', { class: 'stack easy-form' });
  mount(container, pageHeader(TITLE, back), body);
  let disposeForm = () => {};

  /** The questions. Built fresh for each article ("Registrar otro"). */
  function showForm() {
    disposeForm();
    const types = catalogOptions(assetTypeStore);
    const departments = catalogOptions(categoryStore);
    const locations = catalogOptions(locationStore);

    const texts = {
      name: input({ maxlength: L.name, autocomplete: 'off', class: 'easy-input', placeholder: 'Ej.: Silla plástica blanca' }),
      description: h('textarea', { rows: '3', maxlength: L.description, placeholder: 'Ej.: Color blanco, con brazos' }),
      unavailableReason: input({ maxlength: L.unavailableReason, autocomplete: 'off', placeholder: 'Ej.: Prestado a jóvenes' }),
      quantity: input({ type: 'number', inputmode: 'numeric', min: 1, max: L.maxQuantity, step: 1, value: 1, class: 'easy-input' }),
      brand: input({ maxlength: L.brand, autocomplete: 'off', placeholder: 'Ej.: Yamaha' }),
      model: input({ maxlength: L.model, autocomplete: 'off', placeholder: 'Ej.: MG10XU' }),
      serialNumber: input({ maxlength: L.serialNumber, autocomplete: 'off', spellcheck: 'false' }),
      code: input({ maxlength: L.code, autocomplete: 'off', placeholder: 'Ej.: SILLA-001' }),
      value: amountInput(null, { class: 'easy-input' }),
      acquisitionDate: input({ type: 'date', max: todayIso(), class: 'easy-input' }),
      tags: input({ maxlength: L.tags * (L.tagLength + 2), autocomplete: 'off', placeholder: 'Ej.: donación, jóvenes' }),
      notes: h('textarea', { rows: '3', maxlength: L.notes, placeholder: 'Ej.: Tiene una pata floja' }),
    };
    const answers = {
      typeId: choiceGroup({ name: 'typeId', label: '¿Qué tipo de artículo es?', options: types, value: onlyOption(types) }),
      categoryId: choiceGroup({ name: 'categoryId', label: '¿Qué departamento lo cuida?', options: departments, value: defaultDepartment() || onlyOption(departments) }),
      locationId: choiceGroup({ name: 'locationId', label: '¿Dónde está?', options: locations, value: onlyOption(locations) }),
      condition: choiceGroup({ name: 'condition', label: '¿En qué estado está?', options: CONDITIONS, value: 'good' }),
      availability: choiceGroup({ name: 'availability', label: '¿Está disponible?', options: AVAILABILITY, value: 'available' }),
    };
    const builtIn = yesNo('builtIn', '¿Está fijo al edificio (empotrado)?');
    const insured = yesNo('insured', '¿Tiene seguro (asegurado)?');

    const reasonField = field({ label: '¿Por qué no está disponible?', name: 'unavailableReason', control: texts.unavailableReason, wide: true, hint: 'Opcional.' });
    const syncReason = (value) => {
      reasonField.hidden = !isUnavailable(value);
    };
    answers.availability.onChange(syncReason);
    syncReason(answers.availability.value());

    const photos = createPhotoState([]);
    const similar = similarNames(texts.name, null);
    const review = reviewBox();
    disposeForm = () => {
      similar.dispose();
      photos.dispose();
    };

    const values = () => ({
      ...Object.fromEntries(Object.entries(texts).map(([name, control]) => [name, control.value])),
      ...Object.fromEntries(Object.entries(answers).map(([name, group]) => [name, group.value()])),
      builtIn: builtIn.group.value() === 'yes',
      insured: insured.group.value() === 'yes',
    });

    const reviewRows = (v) => {
      const optional = (label, value) => (value ? [[label, value]] : []);
      const amount = toNumber(v.value);
      return [
        ['Nombre', v.name || '—'],
        ...optional('Descripción', v.description.trim()),
        ['Tipo de artículo', v.typeId ? catalogLookups.typeName(v.typeId) : '—'],
        ['Departamento', v.categoryId ? catalogLookups.categoryName(v.categoryId) : '—'],
        ['Ubicación', v.locationId ? catalogLookups.locationName(v.locationId) : '—'],
        ['Estado', CONDITIONS[v.condition] ?? '—'],
        ['Disponibilidad', AVAILABILITY[v.availability] ?? '—'],
        ...optional('Motivo', isUnavailable(v.availability) ? v.unavailableReason : ''),
        ['Cantidad', v.quantity || '—'],
        ['Valor unitario', amount === null ? 'Sin valor' : formatCurrency(amount)],
        ...optional('Fecha de adquisición', v.acquisitionDate ? formatDate(v.acquisitionDate) : ''),
        ...optional('Marca', v.brand),
        ...optional('Modelo', v.model),
        ...optional('Nro. de serie', v.serialNumber),
        ...optional('Código', v.code),
        ['Empotrado', v.builtIn ? 'Sí' : 'No'],
        ['Asegurado', v.insured ? 'Sí' : 'No'],
        ...optional('Etiquetas', normalizeTags(v.tags).join(', ')),
        ...optional('Observaciones', v.notes.trim()),
        ['Fotos', `${photos.count} de ${L.photos}`],
      ];
    };

    const steps = [
      {
        title: '¿Cómo se llama el artículo?',
        instructions: 'Escriba su nombre. Si ya existe uno parecido, se lo mostraremos para no repetirlo.',
        fields: ['name'],
        nodes: [field({ label: 'Nombre del artículo', name: 'name', control: texts.name, required: true, wide: true }), similar.node],
      },
      {
        title: '¿Cómo es?',
        instructions: 'Opcional. Descríbalo en pocas palabras: color, material, tamaño. Si no, pulse «Seguir».',
        fields: ['description'],
        nodes: [field({ label: 'Descripción', name: 'description', control: texts.description, wide: true, hint: `Máximo ${L.description} caracteres.` })],
      },
      { title: '¿Qué tipo de artículo es?', instructions: 'Elija una opción.', fields: ['typeId'], nodes: [answers.typeId.node] },
      { title: '¿Qué departamento lo cuida?', instructions: 'Ya marcamos el suyo; cámbielo si es de otro departamento.', fields: ['categoryId'], nodes: [answers.categoryId.node] },
      { title: '¿Dónde está?', instructions: 'Elija la ubicación donde está ahora.', fields: ['locationId'], nodes: [answers.locationId.node] },
      { title: '¿En qué estado está?', instructions: 'Mírelo bien y elija una opción.', fields: ['condition'], nodes: [answers.condition.node] },
      { title: '¿Está disponible?', instructions: 'Si no está disponible, puede contar por qué.', fields: ['availability', 'unavailableReason'], nodes: [answers.availability.node, reasonField] },
      {
        title: '¿Cuántos hay?',
        instructions: 'Escriba cuántas unidades iguales hay en este lugar.',
        fields: ['quantity'],
        nodes: [field({ label: 'Cantidad', name: 'quantity', control: texts.quantity, required: true, wide: true, hint: `Un número entero entre 1 y ${L.maxQuantity}.` })],
      },
      {
        title: '¿Cuánto vale cada uno?',
        instructions: 'Opcional. Valor aproximado de una unidad, en bolivianos. Si no sabe, pulse «Seguir».',
        fields: ['value'],
        nodes: [
          field({
            label: `Valor unitario (${APP.currencySymbol})`,
            name: 'value',
            control: texts.value,
            prefix: APP.currencySymbol,
            wide: true,
            hint: 'Con dos decimales como máximo. Ej.: 150.50',
          }),
        ],
      },
      {
        title: '¿Cuándo se compró?',
        instructions: 'Opcional. Elija la fecha en que llegó a la iglesia. Si no sabe, pulse «Seguir».',
        fields: ['acquisitionDate'],
        nodes: [field({ label: 'Fecha de adquisición', name: 'acquisitionDate', control: texts.acquisitionDate, wide: true })],
      },
      {
        title: '¿Qué marca y modelo es?',
        instructions: 'Opcional. Copie lo que vea en el artículo o en su placa. Si no tiene, pulse «Seguir».',
        fields: ['brand', 'model', 'serialNumber', 'code'],
        nodes: [
          field({ label: 'Marca', name: 'brand', control: texts.brand }),
          field({ label: 'Modelo', name: 'model', control: texts.model }),
          field({ label: 'Nro. de serie', name: 'serialNumber', control: texts.serialNumber }),
          field({ label: 'Código de inventario', name: 'code', control: texts.code }),
        ],
      },
      { title: '¿Está empotrado o asegurado?', instructions: 'Si no sabe, deje «No».', fields: ['builtIn', 'insured'], nodes: [builtIn.node, insured.node] },
      {
        title: '¿Quiere agregar etiquetas?',
        instructions: 'Opcional. Palabras para agruparlo, separadas por comas. Si no, pulse «Seguir».',
        fields: ['tags'],
        nodes: [field({ label: 'Etiquetas', name: 'tags', control: texts.tags, wide: true, hint: `Máximo ${L.tags}.` })],
      },
      {
        title: '¿Algo más que anotar?',
        instructions: 'Opcional. Un comentario sobre su estado. Si no, pulse «Seguir».',
        fields: ['notes'],
        nodes: [field({ label: 'Observaciones', name: 'notes', control: texts.notes, wide: true, hint: `Máximo ${L.notes} caracteres.` })],
      },
      { title: '¿Tiene fotos?', instructions: 'Opcional. Elija una foto o tómela con la cámara.', fields: [], nodes: [photoSection(photos)] },
      { title: 'Revise y registre', instructions: 'Si todo está bien, pulse «Registrar». Para corregir, pulse «Volver».', fields: [], nodes: [review.node] },
    ];
    const lastStep = steps.length - 1;

    const stepper = createStepper({
      label: 'Registrar artículo, modo fácil',
      steps,
      submitLabel: 'Registrar',
      labels: { back: 'Volver', next: 'Seguir' },
      stepList: false, // one question per screen: the status line and the bar are enough
      validateStep: () => validateAsset(sanitizeAsset(values())),
      onStepChange: (index) => {
        if (index === lastStep) review.update(reviewRows(values()));
      },
      onSubmit: async () => {
        const input = values();
        let savedId = null;
        const ok = await runSubmit(
          stepper.form,
          stepper.submitButton,
          async () => {
            await photos.whenIdle(); // a photo still being processed is saved too
            savedId = await createAsset(input, photos.newBlobs());
          },
          'Registrando…',
          { onInvalid: stepper.revealErrors },
        );
        if (ok) registered(savedId, sanitizeAsset(input).name);
      },
    });

    mount(body, stepper.form);
    stepper.focusFirstField();
  }

  /** Final screen: "¡Registrado!" */
  function registered(id, name) {
    disposeForm();
    disposeForm = () => {};
    mount(
      body,
      h(
        'section',
        { class: 'card easy-done', role: 'status' },
        h('span', { class: 'easy-done-mark', 'aria-hidden': 'true' }, icon('check')),
        h('h2', { tabindex: '-1' }, '¡Registrado!'),
        h('p', { class: 'lead' }, `${name} quedó registrado.`),
        h(
          'div',
          { class: 'button-row' },
          h('a', { href: `#/assets/${encodeURIComponent(id)}`, class: 'btn btn-secondary' }, 'Ver artículo'),
          h('a', { href: '#/assets', class: 'btn btn-secondary' }, 'Ir a Artículos'),
          h('button', { type: 'button', class: 'btn btn-primary', onclick: showForm }, icon('plus'), 'Registrar otro'),
        ),
      ),
    );
    body.querySelector('h2').focus();
  }

  showForm();
  return () => disposeForm();
}
