/**
 * Application constants. Pure data: no DOM, no Firebase.
 * Field limits here must match firestore.rules and storage.rules.
 */

export const APP = Object.freeze({
  /** Project title: header of every page and browser tab. */
  name: 'IASD Vinto Central - Inventario',
  /** Footer of every page. */
  copyright: 'Copyright © 2026 IASD Vinto Central. All rights reserved.',
  churchName: 'Iglesia Adventista del Séptimo Día',
  /** Login page heading (h1) and subtitle. */
  churchFullName: 'Iglesia Adventista del Séptimo Día Vinto - Central',
  systemName: 'Control de Inventario',
  locale: 'es-BO',
  /** Bolivianos, always written before the amount with two decimals: "Bs. 100.00" (shared/format.js). */
  currencySymbol: 'Bs.',
  /** Single logo file used by the login, error screens and reports (favicon: index.html). */
  logo: 'static/img/logo-iasd.png',
  loginBackground: 'static/img/login-bg.jpg',
  /** Friendly help shown on the login page for anyone who cannot sign in. */
  loginHelp: Object.freeze({
    title: '¿Necesita ayuda?',
    text: 'Contacte al administrador del sistema: Secretario o tesorero de la iglesia.',
  }),
});

/**
 * "Informe ACMS" (official form "Inventario de equipos y otros"): defaults of the form fields and logos.
 * iasdLogo: IASD symbol without the circle (left of the header); logo: ACMS logo (right).
 * '' (or a file that cannot be loaded) = no image: only the church text / the word "ACMS".
 */
export const ACMS_REPORT = Object.freeze({
  church: 'Vinto Central',
  district: 'Vinto Sur',
  iasdLogo: 'static/img/logo-iasd-symbol.png',
  logo: 'static/img/logo-acms.png',
  /** Rows of the "Personas responsables" table, and minimum rows of the article table (blank ones are added). */
  people: 5,
  minRows: 10,
});

export const ROLES = Object.freeze({
  admin: 'Administrador',
  editor: 'Editor',
  viewer: 'Consulta',
});

export const PERMISSIONS_BY_ROLE = Object.freeze({
  admin: ['dashboard.view', 'assets.read', 'assets.write', 'assets.delete', 'catalogs.write', 'catalogs.delete', 'reports.view', 'history.view', 'users.manage'],
  editor: ['dashboard.view', 'assets.read', 'assets.write', 'catalogs.write', 'reports.view', 'history.view'],
  viewer: ['assets.read', 'reports.view'],
});

/** Asset conditions, ordered from best to worst. */
export const CONDITIONS = Object.freeze({
  new: 'Nuevo',
  good: 'Bueno',
  fair: 'Regular',
  poor: 'Malo',
  out_of_service: 'Fuera de servicio',
});

/** Availability of an article, ordered from most to least usable. Missing on old articles = available. */
export const AVAILABILITY = Object.freeze({
  available: 'Disponible',
  in_use: 'En uso',
  loaned: 'Prestado',
  in_repair: 'En reparación',
  missing: 'Extraviado',
  /** Whereabouts or state not known: counts as not available. */
  unknown: 'Se desconoce',
});

export const DEFAULT_AVAILABILITY = 'available';

/** Availability values that mean "not available": only these keep a reason (unavailableReason). */
export const UNAVAILABLE = Object.freeze(['loaned', 'in_repair', 'missing', 'unknown']);

/** Action proposed for an article during the inventory-taking ('' = none). */
export const PROPOSED_ACTIONS = Object.freeze({
  dispose: 'Colocar de baja',
  repair: 'Reparar',
  replace: 'Reemplazar',
  donate: 'Donar',
  sell: 'Vender',
});

/** The dashboard flags an article as "needs attention" when its condition or availability is one of these. */
export const ATTENTION_CONDITIONS = Object.freeze(['poor', 'out_of_service']);
export const ATTENTION_AVAILABILITY = Object.freeze(['in_repair', 'missing', 'unknown']);

/** Connected users: heartbeat interval and how recent the last one must be to count as connected. */
export const PRESENCE = Object.freeze({ heartbeatMs: 2 * 60 * 1000, onlineWindowMs: 5 * 60 * 1000 });

export const LIMITS = Object.freeze({
  asset: {
    code: 30,
    name: 120,
    description: 500,
    brand: 60,
    model: 60,
    serialNumber: 60,
    unavailableReason: 200,
    notes: 500,
    proposedActionNote: 200,
    tags: 10,
    tagLength: 30,
    photos: 4,
    maxValue: 1_000_000_000,
    maxQuantity: 100_000,
  },
  catalog: { name: 60, description: 200, leader: 80, maxLeaders: 30, firstYear: 1950 },
  user: { email: 254, displayName: 80, phone: 20, minPassword: 8, maxPassword: 128, usernameMin: 3, usernameMax: 30 },
  image: { maxInputBytes: 40 * 1024 * 1024, maxSide: 1600, quality: 0.8 },
  profileImage: { maxSide: 512, quality: 0.85 },
  /** Informe ACMS form fields (nothing is stored: they only feed the PDF). */
  acmsReport: { church: 80, district: 80, personName: 80, personRole: 60, vote: 120, pastor: 80 },
  /** Change history: changes per entry, length of each described value, entries per page. */
  history: { changes: 20, text: 200, pageSize: 100 },
});

export const COLLECTIONS = Object.freeze({
  assets: 'assets',
  /** UI "Departamentos" (technical name kept to avoid a data migration). */
  categories: 'categories',
  /** UI "Tipos de artículo": type of asset (furniture, equipment, vehicles…). */
  assetTypes: 'assetTypes',
  locations: 'locations',
  users: 'users',
  usernames: 'usernames',
  presence: 'presence',
  assetHistory: 'assetHistory',
});

/** Username format (must match validUsername() in firestore.rules). */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;
/** Phone format (must match validPhone() in firestore.rules): digits, spaces, + - ( ). Empty = none. */
export const PHONE_PATTERN = /^[0-9+() -]{0,20}$/;
