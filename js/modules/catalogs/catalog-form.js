/**
 * Form, dialogs and leader summary shared by the "Registros" list pages.
 * The same dialog creates (no item) or edits (with item) a record of any kind. It is a step-by-step form
 * (shared/stepper.js): 1. Nombre · 2. Descripción · 3. Líderes (departments only). Editing: free navigation.
 */
import { h } from '../../core/dom.js';
import { notify, handleError } from '../../core/notify.js';
import { LIMITS } from '../../config/app-config.js';
import { field, input, runSubmit } from '../../shared/form.js';
import { openModal, confirmDialog } from '../../shared/dialog.js';
import { createStepper } from '../../shared/stepper.js';
import { leadersOf, currentLeaders, periodText, sanitizeCatalogItem, validateCatalogItem } from './catalog.model.js';
import { leadersEditor } from './leaders-editor.js';

const L = LIMITS.catalog;

/**
 * @param {object} item current values (empty when adding)
 * @param {{ intro: string, withLeader: boolean }} kind intro: one-line explanation with examples;
 *   withLeader: departments also get the leader history
 * @returns {{ steps: object[], values: () => object }}
 */
function itemSteps(item, { intro, withLeader }) {
  const controls = {
    name: input({ maxlength: L.name, value: item.name ?? '', autocomplete: 'off' }),
    description: input({ maxlength: L.description, value: item.description ?? '', autocomplete: 'off' }),
  };
  const steps = [
    {
      title: 'Nombre',
      instructions: `Escriba el nombre como todos lo conocen. ${intro}`,
      fields: ['name'],
      nodes: [field({ label: 'Nombre', name: 'name', control: controls.name, required: true })],
    },
    {
      title: 'Descripción',
      instructions: 'Opcional. Una frase corta que ayude a reconocerlo. Si no hace falta, siga.',
      fields: ['description'],
      nodes: [field({ label: 'Descripción', name: 'description', control: controls.description, hint: 'Opcional' })],
    },
  ];
  const leaders = withLeader ? leadersEditor(leadersOf(item)) : null;
  if (leaders) {
    steps.push({
      title: 'Líderes',
      instructions: 'Opcional. Agregue un líder por cada gestión; deje «Actualidad» si sigue en el cargo.',
      fields: ['leaders'],
      // Same structure as field() so form.js can show the "leaders" error under it.
      nodes: [
        h(
          'div',
          { class: 'field field--wide', dataset: { field: 'leaders' } },
          h('span', { class: 'field-label' }, 'Líderes del departamento'),
          leaders.node,
          h('p', { class: 'field-error', hidden: true }),
        ),
      ],
    });
  }
  return {
    steps,
    values: () => ({
      ...Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.value])),
      ...(leaders ? { leaders: leaders.values() } : {}),
    }),
  };
}

/**
 * Opens the add / edit dialog.
 * @param {{ slug: string, noun: string, added: string, service: object, withLeader: boolean }} kind
 * @param {object|null} item null = add a new record
 */
export function openItemForm(kind, item = null) {
  const editing = Boolean(item);
  const title = `${editing ? 'Editar' : 'Agregar'} ${kind.noun}`;
  return openModal((close) => {
    const { steps, values } = itemSteps(item ?? {}, kind);
    const stepper = createStepper({
      label: title,
      steps,
      submitLabel: editing ? 'Guardar' : 'Agregar',
      compact: true,
      freeNavigation: editing,
      cancel: h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => close(false) }, 'Cancelar'),
      // Same rules as the service (duplicate names included), checked step by step.
      validateStep: () => validateCatalogItem(sanitizeCatalogItem(values(), { withLeader: kind.withLeader }), kind.store.getAll(), item?.id ?? null),
      onSubmit: async () => {
        const action = editing ? () => kind.service.update(item.id, values()) : () => kind.service.create(values());
        if (await runSubmit(stepper.form, stepper.submitButton, action, 'Guardando…', { onInvalid: stepper.revealErrors })) {
          notify.success(editing ? 'Cambios guardados.' : kind.added);
          close(true);
        }
      },
    });
    return { title, body: stepper.form, actions: [] };
  });
}

/** Asks first; the service refuses records still used by an article (friendly message). */
export async function removeItem(kind, item) {
  const confirmed = await confirmDialog({
    title: `Eliminar ${kind.noun}`,
    message: `¿Eliminar "${item.name}"? Esta acción no se puede deshacer.`,
    confirmText: 'Eliminar',
    danger: true,
  });
  if (!confirmed) return;
  try {
    await kind.service.remove(item.id);
    notify.success('Eliminado.');
  } catch (error) {
    handleError(error, `remove ${kind.slug}`);
  }
}

/** Current leader(s) in the palette color, plus a collapsible full history. */
export function leaderSummary(item) {
  const leaders = leadersOf(item);
  if (!leaders.length) return h('small', { class: 'muted block' }, 'Sin líder registrado');
  const current = currentLeaders(leaders);
  const headline = current.length
    ? `Líder: ${current.map((l) => `${l.name} (${periodText(l)})`).join(', ')}`
    : `Último líder: ${leaders[0].name} (${periodText(leaders[0])})`;
  return h(
    'div',
    { class: 'leader-summary' },
    h('small', { class: 'block leader-line' }, headline),
    leaders.length > 1
      ? h(
          'details',
          { class: 'leader-history' },
          h('summary', null, `Ver historial (${leaders.length} líderes)`),
          h('ol', null, leaders.map((l) => h('li', null, h('strong', null, l.name), ` · ${periodText(l)}`))),
        )
      : null,
  );
}
