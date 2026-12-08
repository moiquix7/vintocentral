/**
 * The three reports, defined once: the hub tiles (`#/reports`), the routes `#/reports/:kind` and the
 * report pages all read from here. Order = order of the hub tiles. Short texts, icons first
 * (CLAUDE.md "less text, more icons"). No DOM: the report page maps each kind to its form.
 */
export const REPORTS_PATH = '/reports';

export const REPORT_KINDS = Object.freeze({
  assets: Object.freeze({
    title: 'Informe de artículos',
    hint: 'Con fotos o sin fotos.',
    intro: 'Elija los artículos y el formato. Al final, tres firmas.',
    icon: 'image',
  }),
  inventory: Object.freeze({
    title: 'Informe de toma de inventario',
    hint: 'Verificados, pendientes y acciones.',
    intro: 'Elija los artículos y la fecha de inicio del inventario. Al final, dos firmas.',
    icon: 'check',
  }),
  acms: Object.freeze({
    title: 'Informe ACMS',
    hint: 'Formulario oficial «Inventario de equipos y otros».',
    intro: 'Complete los 4 pasos y descargue el formulario oficial.',
    /** The tile shows the IASD logo (APP.logo) instead of an icon. */
    logo: true,
  }),
});

export const reportPath = (slug) => `${REPORTS_PATH}/${slug}`;

/** The report kind of a route parameter, or null when it does not exist. */
export function reportKind(slug) {
  return Object.hasOwn(REPORT_KINDS, slug) ? { slug, ...REPORT_KINDS[slug] } : null;
}
