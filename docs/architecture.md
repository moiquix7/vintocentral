# Architecture

VintoCentral is a static single-page application (SPA) written in plain **HTML, CSS and JavaScript
(ES modules)**. There is no build step: the browser loads the files as they are in the repository.
Firebase (Authentication, Firestore, Storage) is loaded from the official CDN (`www.gstatic.com`).

## Layers

```
index.html ─► js/main.js ─► js/app.js
                               │
        ┌──────────────────────┼──────────────────────────┐
        ▼                      ▼                          ▼
   js/core/*              js/modules/*               js/shared/*
 (infrastructure)       (one folder per feature)   (reusable UI helpers)
        │                      │
        └───────► js/config/* ◄┘   (constants, roles, Firebase web config)
```

| Layer | Responsibility | May import |
|-------|----------------|------------|
| `config/` | Constants: roles, permissions, asset conditions, limits, Firebase web config. Pure data. | nothing |
| `core/` | Infrastructure: Firebase SDK (single place that knows the CDN version), router, session, errors, notifications, DOM helper, preferences, collection stores. | `config/` |
| `shared/` | Reusable UI/browser helpers with no domain knowledge: dialogs, camera, image compression, formatting, script loader, charts (KPI tile, bar list, segmented bar). | `core/`, `config/` |
| `modules/<feature>/` | One feature each: `*.model.js` (pure validation/sanitising), `*.service.js` (Firebase access), `*.store.js` (live data), `*.view.js` (DOM). | `core/`, `shared/`, `config/`, and another module's **service/store/model** only (never another module's view). |

Rules that keep **high cohesion / low coupling**:

- Only `core/firebase.js` imports Firebase from the CDN. Everything else imports from it.
- `*.model.js`, `asset-filter.js`, `dashboard.stats.js` and `shared/validation.js` are **pure** (no DOM,
  no Firebase) so they run under Node's test runner.
- Views never call Firestore directly; they call a service.
- A module may also offer **components** (DOM builders without a route, e.g.
  `history/history.timeline.js`) that other modules' views reuse; route views (`*.view.js`) are never
  imported by another module.
- Every view exports `render(container, context)` and may return a cleanup function, which the
  router calls before showing the next view (unsubscribes listeners, stops the camera, ...).

## Feature modules

| Module | Route(s) | Permission |
|--------|----------|------------|
| `auth` | `#/login` (username **or** email + password) | public |
| `profile` | `#/profile` (name, username, photo, phone, email, password) | any signed-in user |
| `home` | `#/home` "Inicio" — overview for every role | `assets.read` |
| `dashboard` | `#/dashboard` "Tablero" (admin and editor only) | `dashboard.view` |
| `presence` | no route — heartbeat of connected users, read by the dashboard | any signed-in user writes its own |
| `history` | `#/history` "Historial" (recent changes of all articles) + a section in the article detail | `history.view` (admin, editor) |
| `assets` | `#/assets`, `#/assets/new`, `#/assets/new/easy` (Modo fácil), `#/assets/:id`, `#/assets/:id/edit` | read / `assets.write` |
| `inventory` | `#/inventory` — inventory-taking grid (see below) | `assets.write` |
| `catalogs` | `#/records` "Registros" (hub) and `#/records/:kind` — tipos de artículo (`assetTypes`), departments (stored as `categories`, with leader history) and locations (see below) | `catalogs.write`; delete: `catalogs.delete` (admin) |
| `reports` | `#/reports` "Reportes" (hub: three large tiles) and `#/reports/:kind` — `assets` *Informe de artículos* (a table without photos, or one card per article with its foto principal), `inventory` *Informe de toma de inventario* and `acms` *Informe ACMS* (official "Inventario de equipos y otros" form) | `reports.view` |
| `users` | `#/users` (list, filters, create / edit / deactivate) and `#/users/:uid` (detail) | `users.manage` |
| `layout` | application shell (header, navigation, preferences) | — |

Interface wording follows the CLAUDE.md terminology: **Artículo** (never "bien"), **Tipo de artículo** (never "categoría"),
**Departamento**, **Ubicación**, **Etiqueta**, **Usuario**. The mapping to collections and fields is
in `docs/data-model.md`.

## Home (`#/home`, "Inicio")

For every signed-in user (viewers land here after sign-in; the logo also leads here).

- **Indicators**: four separate cards (`.kpis--cards`): *Artículos registrados*, *Unidades en total*,
  *Tipos de artículo* and *Ubicaciones activas*. The last two count only the records that have at least
  one article (`countInUse()`), so they agree with the charts below.
- **Bar lists** (units) by Tipo de artículo and by Ubicación. Here the full track is 100 % of the units
  (`barList()`, `scale: 'percent'`), so the bar length matches the percent written next to it. In a narrow
  card the bar goes below its name and number, at full width.
- **Últimos movimientos**: the last 10 articles added or updated, in **chronological order from the newest
  change to the oldest** (the most recent first, marked "Lo más reciente"). Each one answers: **cuándo**
  (date and time), **qué** (badge: *Registrado*, *Modificado* or *Verificado en la toma de inventario*,
  deduced from `createdAt` / `checkedAt` / `updatedAt`, plus the article name as a link to its detail),
  **quién** (person: `updatedByName`, the display name stamped on the article by its last write; for older
  articles without it, the signed-in user's own name when `updatedBy` is their uid, otherwise "Sin
  registro") and **dónde** (pin: ubicación · tipo de artículo). Every event has **Ver** and **Editar** (only with
  `assets.write`). The name is stored on the article because viewers cannot read `users` nor the change
  history. **Ver todo** leads to `#/history` (only with `history.view`).
- **Uses the whole screen**: unlike other pages it has no maximum width. The layout follows the width of
  the content area (container queries on `.wide`, shared with the Tablero, in `rem`, so a larger text size also counts):

  | Content width | Indicators | Charts and movements |
  |---------------|-----------|----------------------|
  | < 36 rem (phones) | 2 × 2 (1 column under 22 rem) | everything in one column |
  | 36–50 rem (tablets) | 2 × 2 | charts side by side, movements below |
  | 50–76 rem (~1280–1600 px screens) | 4 in a row | charts side by side, movements below |
  | ≥ 76 rem (~1700 px screens and up) | 4 in a row | charts on the left, movements on the right |

  The movements are always **one single vertical line** (a continuous rail with one point per event, the
  most recent point filled), at any width. When the card is wide each event is compact: name and badges, then
  cuándo · quién · dónde on one line, with the buttons at the right; when narrow, everything stacks.
  Cards next to each other end at the same height, so no empty area is left (that is why smaller desktops
  keep the movements below: ten in a narrow card would be far taller than the charts). Focus mode keeps a
  single narrow column.
  Nothing scrolls sideways: badges and long names wrap.
- Built from the in-memory asset store (no extra reads, works for viewers, who cannot read the
  change history). Pure logic in `home.model.js` (tested); totals reuse `dashboard.stats.js`, and the
  KPI tile and bar lists come from `shared/charts.js` (also used by the Tablero).

## Dashboard (`#/dashboard`, "Tablero")

Only **admin** and **editor** (`dashboard.view`); it is their landing page after sign-in.

- KPIs: articles, units, estimated value, **needs attention** (condition *Malo* / *Fuera de
  servicio*, or availability *En reparación* / *Extraviado* / *Se desconoce*) and **users connected now**.
- The **Necesitan atención** card is a link to `#/assets?filtro=atencion`: the article list showing
  only those articles (filter "Solo los que necesitan atención", which the user can turn off), each
  with Ver (its name) and Editar / Eliminar according to the role. `needsAttention()` lives in
  `asset.model.js` (shared by the dashboard and the list). The list opens with the filter already
  applied and its results loaded.
- When at least one article needs attention, the card turns **red** (`kpi(..., { tone: 'alert' })`)
  and pulses softly **3 times** (`pulse: true`), then stays red and still. It pulses only when the
  Tablero opens or the number changes — not on every redraw (presence heartbeats redraw the page),
  so it never flashes continuously. No motion with `prefers-reduced-motion` or in focus mode (the
  red color and the number remain). With 0 articles the card keeps the normal accent color.
- Charts: 100 % segmented bars for *Estado* and *Disponibilidad* (legend with number and %, so
  identity is never color alone) and a horizontal bar list (units) by Tipo de artículo.
- **Artículos por departamento** and **Artículos por ubicación**: horizontal bars — each department /
  location on the **Y axis**, the number of articles on the **X axis**, whose range is written under the
  chart ("Número de artículos · 0 – 60", a round maximum from `shared/chart-scale.js`, tested). **Every**
  department / location is listed, also those with 0 articles (largest first; "Sin departamento" /
  "Sin ubicación" only when some article has none). One series → one color, no legend; every bar has its
  number and a tooltip.
- **Uses the whole screen**, like Inicio (`.wide`: no maximum width, container queries in `rem`):

  | Content width | Indicators | Estado, Disponibilidad | Departamento, ubicación, tipo |
  |---------------|-----------|------------------------|-------------------------------|
  | < 36 rem (phones) | 1 column (2 from 22 rem) | 1 column | 1 column |
  | 36–50 rem (tablets) | 2 columns | side by side | 2 + 1 full width |
  | 50–72 rem | 3 + 2 | side by side | 2 + 1 full width |
  | ≥ 72 rem (~1600 px screens and up) | 3 + 2; 5 in a row from 84 rem (~1800 px) | side by side | 3 in a row |

  Focus mode keeps a single narrow column of charts.
- Quick links to the features the role may use (same permission list as the navigation).
- Pure computations live in `dashboard.stats.js` and `presence.model.js` (tested).
- **Visual style** (`shared/charts.js` + `css/components.css`, shared with Inicio):
  - KPIs are **separate cards** (`.kpis--cards`): label and big value at the left, icon in a small rounded
    box at the right, and an optional **pill**
    (`kpi(..., { badge: { text, tone: 'good' | 'bad' | 'neutral' } })`). Pills only show figures
    derived from the same statistics — no invented trends: *Unidades en total* → % of units
    *Disponible*; *Necesitan atención* → % of the articles.
  - Every chart card has a **title** and a **summary line** (bold total + muted context, e.g.
    "**48** artículos · en 6 departamentos").
  - Bars are slim and rounded over a full track, **one color** (one series: no alternating colors, which
    would suggest a meaning that does not exist), with the value in a column at the right.
    `scale: 'percent'` → the track is 100 % of the units; `scale: 'count'` → 0 to a round maximum. A row
    with 0 shows an empty track. In a narrow card the bar goes below its name and number.

## Connected users (`modules/presence`)

- While signed in, the browser writes `presence/{uid}` = `{ displayName, lastSeen }` every
  2 minutes (only while the tab is visible) and once more when the tab becomes visible.
- A user counts as *connected* when `lastSeen` is within the last 5 minutes
  (`PRESENCE` in `app-config.js`), so a closed browser drops out on its own.
- On sign-out the document is deleted (best effort, at most 2 s so sign-out never hangs:
  `session.beforeSignOut()` hook).

## Change history (`modules/history`)

Audit trail of every change to an article, for **admin** and **editor** (`history.view`).

- Every article write (`asset.service.js`: create, edit, inventory check, delete) adds one entry to
  `assetHistory` **in the same batch** as the article write, so both succeed or both fail.
- Each entry stores who (`by` uid + `byName`), when (`at`, server time), the action (Registró,
  Modificó, Verificó, Eliminó) and the changed fields as readable text (`Estado: Bueno → Malo`).
  Values are stored already described (catalog names, labels), so the history still reads well after
  a location or category is renamed or deleted, and after the article itself is deleted.
- Entries are immutable (rules: no update, no delete) and the rules only accept an entry written
  together with a real article write.
- Article detail → "Historial de cambios": that article's entries in **chronological order**
  (oldest first). `#/history` → the latest changes of all articles (newest first, "Cargar más"),
  with a text filter (article or user) and an action filter; deleted articles are listed too.
- The diff and the entry shape are pure (`history.model.js`, tested); Firestore access is in
  `history.service.js`.
- Articles changed before this feature existed simply have no earlier entries.

## Articles (`#/assets`, "Artículos")

- Table columns: **Nombre** (photo thumbnail + name link to the detail + código), Tipo de artículo,
  Departamento, Ubicación, **Estado / Disponibilidad** (both badges, one under the other), Cant.,
  Valor unit. and a last **Acciones** column: **Editar** (`assets.write`) and **Eliminar**
  (`assets.delete`, admin only — same confirmation as the detail), one under the other. Viewers see no
  Acciones column.
- **No horizontal scroll, at any width**: the table uses `table-layout: fixed` and `width: 100%`, so it
  always fits its area: fixed widths for Nombre, Estado / Disponibilidad, Cant., Valor unit. and Acciones;
  Tipo, Departamento and Ubicación share the rest and their text wraps (Spanish hyphenation). Amounts
  never break ("Bs. 1,200.00" stays on one line). All cells are vertically centred; numbers and their
  headers are right-aligned.
- When the list area is **90 rem** or wider, Nombre gets more room and Editar / Eliminar share one row.
- When the list area is narrower than **66 rem** (container query on `.asset-results`: laptops up to
  ~1440 px with the side menu, tablets, phones, or a larger text size) and in focus mode, every article
  becomes a **card**:
  photo + name on the first line, then Tipo, Departamento, Ubicación, Estado / Disponibilidad, Cant. and
  Valor in an even grid (6 columns when the card is wide, 3 on tablets, 2 on phones), each with its visible label (values left-aligned
  under their labels, numbers too), and the buttons at the bottom.
- Search (also by marca, modelo and nro. de serie), filters and sorting as before, plus the switch
  **Solo los que necesitan atención** (turned on by `#/assets?filtro=atencion`, the dashboard card).
- Amounts (Valor unitario, Valor total, Valor estimado on the Tablero, history) always read
  `Bs. 1,250.50` — see *Currency* in `docs/data-model.md`.

### Article detail — photo viewer

- Each photo opens a **full-screen viewer** (`shared/lightbox.js`, a native `<dialog>` that fills the
  window): the photo as large as it fits, *Anterior* / *Siguiente* (also ← / → keys), "Foto 2 de 4",
  **Pantalla completa** (Fullscreen API, only where the browser supports it), **Descargar** and
  **Cerrar** (also Escape).
- **Descargar** fetches the image and saves it as `<article-name>-foto-N.jpg` (needs the bucket CORS
  policy, docs/deployment.md 4b); if the download is blocked the photo opens in a new tab instead.
- **Eliminar foto** (only `assets.write`: admin, editor) asks for confirmation, removes the photo from
  the article (history entry) and then from Storage (`asset.service.js → removeAssetPhoto()`).
- The lightbox has no domain knowledge: the detail view passes the photos and the delete callback.

### Registrar artículo (`#/assets/new`) — step-by-step form

- A **wizard** (`shared/stepper.js`, see *Step-by-step forms*) with four steps:
  1. **Datos básicos** — Código, Nombre, Descripción, Marca, Modelo, Nro. de serie, Empotrado, Asegurado.
  2. **Clasificación** — Tipo de artículo, Departamento, Ubicación, Etiquetas.
  3. **Estado y valor** — Estado, Disponibilidad, Motivo, Cantidad, Valor (Bs.), Fecha de adquisición, Observaciones.
  4. **Fotos y revisión** — up to 4 photos and a short summary of what will be saved, then *Registrar artículo*.
- **Siguiente** checks only the fields of the current step (same rules as `validateAsset()`); errors
  appear under each field and the step does not advance.
- **Editar artículo** uses the same steps, but every step can be opened directly from the step list and
  *Guardar cambios* is available on every step (nobody has to walk through four steps to fix one field).
- Fields: Código, Nombre, Descripción, Marca, Modelo, Nro. de serie, Empotrado (checkbox),
  Asegurado (checkbox), Tipo de artículo, Departamento, Ubicación, Etiquetas, Estado,
  Disponibilidad, Motivo (only when not available), Observaciones, Cantidad, Valor, Fecha de
  adquisición and up to 4 photos (gallery or camera, compressed before upload).
- **Foto principal** (default photo): the first photo added is the principal one, marked with a
  «Principal» badge. Every other photo has a **Hacer principal** button that moves it to the front;
  the order is saved as is (`photos[0]` = principal, see docs/data-model.md). Removing the principal
  photo makes the next one principal. Same in *Editar artículo* and in *Modo fácil*.
- **Departamento** is pre-filled with the signed-in user's department (`users.departmentId`);
  anyone who can register may change it.
- **Similar names**: while typing the name, a list shows up to 6 existing articles whose name
  contains the typed words (name · ubicación · código). Choosing one shows a notice with links to
  that article (Ver / Editar) so the user can confirm whether it is already registered.
- **Duplicates**: saving is refused when an article with the same name already exists in the same
  location (message under the name field). Also applies when editing.
- After registering, the user returns to the article list (`#/assets`). Editing still returns to
  the detail.
- Pieces shared with the Modo fácil (similar names, photo picker, review summary, default department,
  "Faltan registros" notice) live in `asset-form-parts.js`; each view only composes them.

### Modo fácil – Registrar artículo (`#/assets/new/easy`)

Button **Modo fácil** in the header of *Artículos* (next to *Registrar artículo*) and of the full form
(CLAUDE.md "Button Modo facil - Registrar Articulo", WCAG, senior-friendly). `asset-easy.view.js`:

1. **One question per screen** with `shared/stepper.js`, and **every field of the full form**
   (CLAUDE.md: "Include all fields required to register an item"); optional screens say so and
   «Seguir» skips them: *¿Cómo se llama el artículo?* (+ similar names) → *¿Cómo es?* (descripción,
   optional) → *¿Qué tipo de artículo es?* → *¿Qué departamento lo cuida?* (pre-filled with the user's) →
   *¿Dónde está?* → *¿En qué estado está?* (Bueno) → *¿Está disponible?* (+ motivo when not) →
   *¿Cuántos hay?* (1) → *¿Cuánto vale cada uno?* (valor unitario in Bs., optional) → *¿Cuándo se
   compró?* (fecha de adquisición, optional) → *¿Qué marca y modelo es?* (marca, modelo, nro. de serie,
   código — optional) → *¿Está empotrado o asegurado?* (Sí / No, default No) → *¿Quiere agregar
   etiquetas?* (optional) → *¿Algo más que anotar?* (observaciones, optional) → *¿Tiene fotos?*
   (optional, gallery or camera) → *Revise y registre* (filled optional fields are listed too).
2. Answers are big radio tiles (`shared/choice.js`, ≥ 56 px); a catalog with a single record comes
   pre-selected. Buttons, text inputs and tiles are enlarged (`.easy-form`).
3. Progress: "Paso 5 de 16 · ¿Dónde está?" and the progress bar — **no numbered step list** (one
   question per screen: the bar is enough; `createStepper({ stepList: false })`). Buttons **Volver** /
   **Seguir**; the last screen shows **Registrar**.
4. Saved with `createAsset()` — the same validation and duplicate check as the full form (an error
   opens the question that holds it). Then a confirmation screen: big ✓ **¡Registrado!**, the
   article name, and *Ver artículo* / *Ir a Artículos* / *Registrar otro*.
- The amount input (two decimals on change) is shared with the full form: `amountInput()` in
  `asset-form-parts.js`.

## Inventory-taking (`#/inventory`)

A grid to walk through the church and verify every article:

- **Round start date** ("Inventario iniciado el", default today, remembered per browser): an article
  counts as *verified* when its `checkedAt` is on or after that date. A progress bar shows
  "N de M verificados".
- Columns: Artículo, Tipo de artículo, Departamento, **Ubicación**, **Estado**, **Disponibilidad**,
  **Motivo / Observaciones**, **Verificado**.
- **Automatic save**: changing a dropdown saves at once; the two text fields save when they lose
  focus (or Enter). Every save writes only the inventory fields and stamps `checkedAt`
  (`asset.service.js → checkAsset()`). The **Verificado** checkbox stamps `checkedAt` for an article
  that needs no change; once verified in the round it stays checked (the date is shown).
- **Motivo** (why the article is not available) is shown only for *Prestado*, *En reparación*,
  *Extraviado* and *Se desconoce*; it is cleared when the article becomes available again. **Observaciones** is free.
- Rows saved while a filter such as *Pendientes* is active stay visible until the filters change,
  so a row does not vanish after its first dropdown change.
- Saves of one row are queued (never two writes of the same row at once); unsaved values survive
  live updates from other users (per-row draft); a failed save marks the row and keeps the values.
- Filters: text, category, department, location, condition, availability and
  *Pendientes / Verificados / Todos*; sort by location (walking order, default), name, category,
  department, condition or availability.
- **Acción propuesta** column: a dropdown — *Ninguna*, **Colocar de baja**, **Reparar**,
  **Reemplazar**, **Donar**, **Vender** — and a comment field ("Comentario sobre la acción"), so the
  person can also just write what should happen. Saved like the other fields (and recorded in the
  history). Filter *Acción propuesta*: todas / con alguna acción / one specific action.
- **Verificado**: every save, or ticking the checkbox, stores `checkedAt` (server time) in the
  article; the history entry records who verified it.
- **Deshacer verificación**: a verified row shows a *Deshacer* button. After confirming, the article's
  `checkedAt` is removed (it becomes *Pendiente* again; values already saved — location, condition… —
  are kept) and the history records "Deshizo la verificación" (`asset.service.js → uncheckAsset()`).
  The row stays listed until the filters change.
- The round start date is kept per browser in `inventory-round.store.js` (shared with the
  inventory-taking report).
- Pure helpers (round date, verified check, progress, proposed-action counts) live in
  `inventory.model.js` and are tested.
- **No horizontal scroll, at any width**: every article is a row-card. Its first line is the article
  (name link, código, tipo · departamento); below it the controls — Ubicación, Estado, Disponibilidad,
  Motivo / Observaciones, Acción propuesta, Verificado — flow in a grid that wraps to as many columns as
  fit (`repeat(auto-fit, minmax(…))`), each with its visible label. Every option is on screen; nothing
  hides behind a sideways scroll.

### Modo fácil (`#/inventory/easy`)

Button **Modo fácil** in the inventory header (CLAUDE.md "Button Modo facil", WCAG, senior-friendly):

1. First screen: *¿Qué ubicación va a revisar?* — big buttons, one per location with its number of pending
   articles (and *Todas*).
2. Then, **one question per screen** for each pending article of that location (walking order by name),
   using `shared/stepper.js`: *¿Dónde está?* (ubicación) → *¿En qué estado está?* → *¿Está disponible?*
   (+ motivo when not) → *¿Qué se debería hacer?* (acción propuesta + comentario) → *¿Alguna observación?*.
   Answers are big radio tiles (whole tile is clickable, ≥ 56 px), pre-filled with the stored values, so
   an article that is fine needs only *Seguir*.
3. Progress: "Artículo 2 de 7" plus the stepper's "Paso 3 de 5" and bars (no numbered step list, as in
   the Modo fácil of Registrar artículo). Buttons **Volver** /
   **Seguir**; the last question shows **Verificar**.
4. After saving (`checkAsset()`, same as the grid) a confirmation screen: big ✓ **¡Verificado!**, the
   article name, and *Siguiente artículo* / *Terminar*. When the location has no pending articles left:
   "¡Listo! Todo verificado en …".
- Shared pure helper `easyQueue()` in `inventory.model.js` (pending articles of a location, by name,
  tested); radio tiles from `shared/choice.js`.

## Records (`#/records`, "Registros")

Admin and editor only (`catalogs.write`). Replaces the former "Catálogos" page (`#/catalogs` no
longer exists; like any unknown route it goes to `#/login`, which forwards a signed-in user home).

- **Hub** `#/records` (`records.view.js`): three large buttons, one per record type —
  **Tipo de artículo**, **Departamento**, **Ubicación** — each with an icon, a one-line hint and
  how many records it has.
- **List page** `#/records/:kind` (`catalog-list.view.js`), `kind` = `asset-types` | `departments` |
  `locations` (defined once in `catalog-kinds.js`; an unknown kind goes back to the hub):
  - Header with "← Registros" and **Agregar** (opens the same form in a dialog as **Editar**). The form
    is a stepper: **1. Nombre** · **2. Descripción** (optional) and, for departments, **3. Líderes**.
    Editing uses free navigation (*Guardar* on every step).
  - **Search** by name, description and (departments) leader names — accent- and case-insensitive.
  - **Filters**: *Uso* (todos / en uso / sin uso) and, for departments, *Líder* (con líder actual /
    sin líder actual).
  - **Sort**: nombre A → Z / Z → A, más / menos artículos, modificados recientemente.
  - Each record shows how many articles use it (counted from the in-memory asset store, no extra
    reads).
  - **Eliminar** only with `catalogs.delete` (admin); the rules enforce it too. A record that is
    still used by an article cannot be deleted.
- Filtering and sorting are pure functions in `catalog-filter.js` (tested).

## Routing

Hash routing (`#/path`) is used so the app works on **GitHub Pages** (which cannot rewrite URLs) and on
Firebase Hosting alike.

- A route may carry a query after `?` (e.g. `#/assets?filtro=atencion`); the router matches the
  path without it and passes `query` (`URLSearchParams`) to the view next to `params`.
- Unknown route → redirect to `#/login` (project rule). The login page forwards an already
  signed-in user to their **home**: `#/dashboard` for admin/editor, `#/home` for viewer
  (`homePath()` in `app.js`, given to the router).
- Route without session → `#/login`.
- Route without permission → home with a message.
- `404.html` sends any non-hash URL (e.g. `/vintocentral/anything`) back to `#/login`.

## Roles

| Role | Can do |
|------|--------|
| `admin` | Everything, including deleting assets and managing users. |
| `editor` | Dashboard, register and update assets, inventory-taking, create and edit records (no delete), reports, change history. |
| `viewer` | Home page, view assets and reports (no dashboard, no history). |

The role lives in `users/{uid}` (Firestore). The UI hides what a role cannot do, and the **security
rules enforce it** (`firestore.rules`, `storage.rules`) — the UI is never the only barrier.

## Error handling

- `core/errors.js` turns any thrown value into an `AppError` with a friendly Spanish message
  (Firebase error codes are mapped one by one).
- Services throw `AppError`/`ValidationError`; views catch them and show a toast or inline field errors.
- Global `error` and `unhandledrejection` handlers catch anything that escaped.
- Startup failures (no network, Firebase not configured) show a dedicated screen instead of a blank page.

## Users (`#/users`, admin only)

- **Nuevo usuario** button → dialog with a two-step form: **1. Datos de la persona** (name, username,
  email) and **2. Acceso** (role, department, temporary password). The account is created with an
  isolated Auth instance so the admin stays signed in.
- Table: **Usuario** (@username), **Nombre** (avatar + link to the detail), **Rol**, **Estado**
  (Activo / Inactivo badge) and a last **Acciones** column: **Editar** (dialog with two steps, free
  navigation: **1. Rol** and **2. Departamento**; *Guardar* on both),
  **Desactivar** / **Reactivar** (with confirmation) and **Restablecer contraseña** (sends the Firebase
  reset email). The admin cannot change their own role or deactivate themself (UI + rules).
- **Same layout as Artículos, no horizontal scroll at any width**: on a wide area (computer) a grid
  with `table-layout: fixed` that always fits (fixed widths for Rol, Estado and Acciones — the three
  buttons one under the other —; Usuario and Nombre share the rest and wrap). When the list area is
  narrower than **52 rem** (container query on `.user-results`: tablets, phones, or a larger text size)
  and in focus mode, every user becomes a **card**: avatar + name on the first line, then Usuario, Rol
  and Estado with their visible labels (from **80 rem** the table shows the buttons in one row; cards: 3 columns; on phones Usuario takes its own line and Rol / Estado
  share the next), and the buttons at the bottom.
- Search (name, username, email), filters *Rol* and *Estado*, sort by nombre, usuario, rol or estado.
  Pure logic in `user-filter.js` (tested).
- **Detail** `#/users/:uid`: username, name, email, phone, role, status, department, account creation
  date; the articles the person **registered** and the ones they **modified last** (from the in-memory
  asset store, no extra reads), each with a link; and a link to the *Historial* filtered by the
  person's name (`#/history?texto=<name>`).

## Profile (`#/profile`, "Mi perfil")

Every card with data to save is a step-by-step form (`shared/stepper.js`, compact, inside the card):

- **Datos personales** (free navigation, *Guardar perfil* on both steps): **1. Sus datos** (name,
  username, **phone**; role and department read-only) · **2. Su foto** (optional, gallery or camera).
- **Correo electrónico**: shows the current email; **1. Nuevo correo** · **2. Confirme con su
  contraseña**, then a verification link goes to the new address (see `docs/data-model.md` → users).
  A notice explains that the change applies after opening the link and that the next sign-in must use
  the new email.
- **Cambiar contraseña**: **1. Contraseña actual** · **2. Nueva contraseña** (new + repeat).
- After a successful change the form goes back to step 1 with empty fields (`stepper.reset()`).
- Apariencia (unchanged): live switches, nothing to save, so no steps.

## PDF reports

`#/reports` is a **hub** like *Registros*: three large tiles (icon, title, one short line) that lead to
`#/reports/assets`, `#/reports/inventory` and `#/reports/acms` (the ACMS tile shows the IASD logo,
`APP.logo`, as its icon). Kinds are defined once in `report-kinds.js` (hub tiles, routes and page titles);
`report.view.js` renders one report page (back link «Reportes», title, one line of instructions and the
report's step-by-step form); an unknown kind goes back to the hub. Every report form is a stepper
(CLAUDE.md rule), with short instructions and icons instead of long paragraphs.

The first two reports share the same design (header, footer, minimalist table):

1. **Informe de artículos** (`asset-report.card.js` + `asset-report.model.js` + `report.service.js`) —
   a 2-step form (`shared/stepper.js`, inside the card):
   1. **Artículos** — filters: tipo, departamento, ubicación, estado, disponibilidad; live count. A
      selection without articles cannot go on.
   2. **Formato** — two answer tiles (`shared/choice.js`): *Con fotos* (default) or *Sin fotos*.
      The step says how many articles have a photo; button **Descargar PDF**.
   - *Con fotos* prints each article's **foto principal** (`photos[0]`, chosen in the article form
     with *Hacer principal*); articles without photo print "Sin foto".

   PDF content by format (common header, signatures and footer below):
   - **Sin fotos** — the minimalist table: Fecha de adquisición, **Artículo** (the name in bold and, under
     it, the description in normal weight), Marca, Modelo, Nro. de serie, Cantidad, Estado, **Valor total**
     and **Observaciones** ("Motivo: …" only while the article is not available, and its notes, one per
     line; "—" when empty — the same text as the inventory-taking report, from `remarkLines()` in
     `asset.model.js`).
   - **Valor total** = unit value × quantity (`totalValueOf()` in `asset.model.js`, computed in cents;
     the same amount as the *Costo* of the ACMS report), printed `Bs. 1,234.50`; "—" when the article has
     no value.
   - **Con fotos** — one **card per article**, 2 columns × 2 rows per page (senior-friendly): a large
     photo (56 mm square frame, whole photo shown, not cropped) on the left and, on the right, the
     article name (bold, large, up to 2 lines); under it the **description** and the **Observaciones**
     (bold label, then the same text as the table column: "Motivo: …" while not available and the notes,
     joined in one paragraph); and *Marca*, *Modelo*, *Cantidad*, *Estado* and *Valor total* in large
     print, anchored to the bottom of the card. Description and observations share the lines that fit
     between the name and the details (2 with a 2-line name, 3 with a 1-line name): `shareLines()` gives them out in
     turns, description first, and a text that needs fewer lines leaves the rest to the other; "..."
     when a text is cut; an empty text takes no line.
     Card positions are computed by the pure helper `layoutCards()` (tested).
2. **Informe de toma de inventario** (`taking-report.card.js` + `taking-report.service.js`) — a 2-step
   form: **1. Artículos** (departamento, ubicación; live count, a selection without articles cannot go
   on) · **2. Fecha** (*Inventario iniciado el*, default: the round date of the inventory-taking page;
   live "N verificados y M pendientes") → **Descargar PDF**. After the header a **summary**: round date,
   verified *N de M (P %)*, pending, and the count of each proposed action. Table: Artículo, Cantidad,
   Ubicación, Estado, Disponibilidad, Verificado (date or "Pendiente"), Acción propuesta (+ comment),
   Observaciones (reason + notes). **Two signatures**: the signed-in user (name printed under the line,
   "Responsable de la toma de inventario") and one left blank ("Nombre y firma").

3. **Informe ACMS** (`acms-report.card.js` + `acms-report.model.js` + `acms-report.service.js`) — a
   copy of the church's official paper form **"Inventario de equipos y otros"** (IASD logo left,
   title centered, ACMS logo right), **A4 portrait**. Filled in with a 4-step form (`shared/stepper.js`,
   inside the card):
   1. **Iglesia y fecha** — *Iglesia/Grupo* (default `ACMS_REPORT.church`), *Distrito* (default
      `ACMS_REPORT.district`) and *Al* (inventory as of; default today, printed "6 de diciembre de 2026").
   2. **Artículos** — optional Departamento and Ubicación filters; live count and total cost. A
      selection without articles cannot go on.
   3. **Responsables** — up to 5 people (*Nombres y apellidos*, *Cargo en la iglesia*), all optional;
      empty rows stay blank on the PDF to be filled in by hand.
   4. **Voto y firmas** — *Registro de voto* (optional), *Fecha de inventario* (default = the *Al* date)
      and the district pastor's name (optional). Button **Descargar PDF**.

   PDF content, in the form's order: header; *Iglesia/Grupo*, *Distrito* and *Al* on dotted lines;
   table **Cantidad, Descripción, Costo, Nº Serie, Ubicación, Observaciones** (bordered grid like the
   paper form, at least 10 rows: blank rows are added for handwritten additions); **Total costos equipos
   y otros** under the Costo column (last page only); *Personas responsables que efectuaron el
   inventario* (Nº, Nombres y apellidos, Cargo en la iglesia, Firma — 5 rows); *Registro de voto*; and two
   signature lines: *Fecha de inventario* and *VºBº Pastor Distrital*. Page footer as in the other reports.
   - **Descripción** = name + brand / model when present; **Costo** = unit value × quantity
     (`Bs. 1,234.50`; "—" when the article has no value); **Observaciones** = condition, the reason when
     not available, and the notes.
   - Logos, as on the paper form: left the **IASD symbol without the circle**
     (`ACMS_REPORT.iasdLogo` = `static/img/logo-iasd-symbol.png`) next to "Iglesia Adventista del
     Séptimo Día"; right the **ACMS logo** ("Adventist Church Management System",
     `ACMS_REPORT.logo` = `static/img/logo-acms.png`). Both keep their aspect ratio (fixed height).
     The image files are already prepared for the form: transparent background, the ACMS logo painted
     in the form's navy ink (`FORM.ink`, rgb 38 56 110) instead of its original teal, and the IASD
     symbol in its own navy. A replacement file should be prepared the same way.
     A logo that cannot be loaded never stops the report: the IASD side then shows only the text and the
     ACMS side the word "ACMS". The circular `APP.logo` is still used by the other reports and the app.
   - This report follows the official form instead of the common header and signatures below.
   - Sanitising / validation (limits in `LIMITS.acmsReport`), rows, total and the date text are pure
     helpers in `acms-report.model.js` (tested). Nothing is stored: the form only feeds the PDF.

Common design (CLAUDE.md "REPORT DESIGN") of reports 1 and 2; drawing helpers shared by all in `report-layout.js`:

- jsPDF + AutoTable are loaded from cdnjs only when a report is generated.
- Design, A4 landscape, minimalist:
  - **Header** — left: report title, *Departamento* (the department filter, or "Todos los
    departamentos"), report date and *Reportado por*; right: the IASD logo (`APP.logo`) and the
    church name. A muted line lists the other filters only when some are applied. If the logo cannot
    be loaded the report is still produced without it.
  - **Table** — minimalist: plain style, soft header, thin row separators. Columns per report (see
    above); the articles report *Con fotos* prints cards instead of the table.
  - **Signatures** after the table / cards (on a new page if they do not fit): in the articles report three
    lines labelled *Anciano del Departamento*, *Líder entrante* and *Líder saliente*; in the
    inventory-taking report the two described above.
  - **Footer** on every page: generation date (left) and "Página X de Y" (right).
- With *Con fotos*, the chosen photo of each article is downloaded (`fetch`, 4 at a time, progress
  shown on the button), scaled to at most 600 px (JPEG, white background, aspect ratio kept —
  `loadImageForPdf()` in `shared/image.js`) and drawn centered in the card's photo frame.
- A photo that cannot be downloaded never stops the report: its card shows "Foto no disponible" and
  the user is told how many were left out.
- Downloading requires a **CORS policy on the bucket** (`storage-cors.json`, docs/deployment.md 4b):
  without it Storage returns photos without `Access-Control-Allow-Origin` and `fetch` fails with a
  network `TypeError`. The app reports that case separately (code `app/image-blocked`) so the message
  names the real cause.

## "Don't allow excess data"

Data is limited in three places:

1. **Forms** — `maxlength`, `min`/`max`, limited photo count.
2. **Models** — `sanitize*()` keeps only whitelisted fields, trims and truncates strings, normalises
   tags; `validate*()` rejects invalid values.
3. **Security rules** — `keys().hasOnly([...])`, string length and type checks, image size/type limits.

Photos are resized in the browser (max 1600 px, JPEG) before upload.

## Photos: gallery and camera (phones, tablets and computers)

One pipeline for article photos (`asset-form-parts.js` → `photoSection`) and the profile photo
(`profile.view.js`): **pick or capture → `compressImage()` → preview → upload on save**.

- **Elegir foto** — `<input type="file" accept="image/*">`. On phones the system sheet also offers
  the camera, so it is always a working fallback.
- **Tomar foto** — on browsers with `getUserMedia` over HTTPS / localhost (`shared/camera.js`): a
  modal with the live camera (rear camera for articles, front camera for the profile). The video is
  started explicitly (`muted` + `playsInline` + `play()`, required by iPhone/iPad) and **Capturar**
  stays disabled with "Preparando cámara…" until the first frame arrives. When the requested camera
  does not exist (desktop webcams) it retries with any camera. Without `getUserMedia` the button opens
  `<input capture>` (the phone's own camera app). Errors (permission denied, no camera, camera in use)
  get a plain message that points to **Elegir foto**.
- **`compressImage()`** (`shared/image.js`) accepts any `image/*` file and also files with an **empty
  type but an image extension** (some Android galleries and cloud pickers send no type). Max input
  40 MB (`LIMITS.image.maxInputBytes`; phones with 50–108 MP cameras). Decoding: `createImageBitmap`
  with EXIF orientation (`imageOrientation: 'from-image'`), falling back to an `<img>` element. HEIC
  photos (iPhone) that the computer's browser cannot read get a specific message (send the photo from
  the phone or use "Más compatible" in the iPhone camera settings). Output: JPEG, max side 1600 px
  (profile 512 px) — always far below the Storage rule limits (5 MB / 2 MB, `image/jpeg`).
- **Several photos at once** are processed one after another (a queue), the buttons are disabled while
  a photo is being processed, and photos beyond the maximum (4) are skipped with a notice — two quick
  selections can never exceed the limit.
- **Upload** happens on save (`asset.service.js`): every photo is uploaded as `image/jpeg`; if any
  upload or the document write fails, the photos already uploaded are removed (no orphans).

## Step-by-step forms (`shared/stepper.js`)

CLAUDE.md: *all forms must be responsive, with a stepper form and wizard-style navigation, with clear
instructions and progress indicators*. Every data-entry form uses one reusable component (no domain
knowledge): Registrar / Editar artículo, both Modo fácil, Nuevo usuario, Editar usuario, the Registros
dialog (tipo de artículo, departamento, ubicación) and the three cards of Mi perfil.

- **Progress**: "Paso 2 de 4 · Clasificación" and a progress bar, plus a numbered step list (done ✓ /
  current / next) when it helps. The current step has `aria-current="step"`; the heading of a new step
  receives focus. `focusFirstField()` puts it on the first field instead (when a form opens).
- **Step list** (`stepList` option): shown by default up to 5 steps; hidden with more steps and in both
  Modo fácil screens (`stepList: false`, one question per screen — the status line and the bar are
  enough, nothing to decode).
- **One step visible at a time**, each with its title and a one-sentence instruction in plain words.
- **Anterior** / **Siguiente** buttons (large, always in the same place); the last step shows the save
  button. Enter in a field means *Siguiente* (never a premature save).
- **Validation per step**: the caller gives `validateStep()` (usually the model's `validate*()`); only
  errors of the current step's fields are shown. If saving fails with a validation error (e.g. a
  duplicate name detected by the service), the form jumps to the step that holds the first invalid
  field (`runSubmit(..., { onInvalid })`).
- `freeNavigation` (editing): every step can be opened from the list and the save button is shown on
  every step.
- `reset()`: empties the fields and returns to step 1 (forms that stay on screen after saving, e.g.
  Cambiar contraseña).
- **No horizontal scroll, at any width (PC, tablet, phone)**: the step list wraps onto more rows; on
  phones (≤ 700 px) it shows only the numbers (the status line names the step). Each panel is a `<fieldset>` with
  `min-width: 0` (its default `min-content` would push the content out of the screen), answer tiles use
  `minmax(min(100%, 14rem), 1fr)` and long words wrap without being cut. The shell grid uses
  `minmax(0, 1fr)` + `.app-main { min-width: 0 }`, so any page shrinks to the screen instead of
  widening it.
  - Fields never set a minimum width: inputs / selects / textareas have `min-width: 0` (a text input's
    default width, ~20 characters, did not fit inside a card on a 320 px phone) and `.field` is one
    `minmax(0, 1fr)` column.
  - Phones (≤ 700 px): the **Anterior / Siguiente** row is two equal columns that can shrink
    (`minmax(0, 1fr)`, smaller side padding, the label may wrap), and a card that frames a stepper
    (e.g. the report forms) uses a smaller padding.
  - Checked at 320, 360 and 414 px wide (e.g. *Informe ACMS → 3. Responsables*, ten fields): every
    field and button stays inside the screen.
- Not steppers (they are not data-entry forms): the **login** (two fields that browsers and password
  managers fill together; a separate password step would hide the username they need), search /
  filter / sort bars, the report option cards (live count + download), the inventory grid (saves on
  change) and the appearance switches (apply at once).

## Interface

- **Project title on every page** (`shared/brand.js`, `brand()`): top left, the inventory icon and
  `APP.name` ("IASD Vinto Central - Inventario"), in the shell header, the login page and the start-up error
  screen. On phones it takes its own line above the Menú button, so it is never cut.
- **Copyright on every page** (`copyrightFooter()`, text in `APP.copyright`): at the bottom of the **left
  side bar**, under the menu, always in view while the page scrolls. On narrow screens the side bar is the
  Menú drawer, so the notice is at the bottom of the drawer. Pages without a side bar (login, start-up
  error, 404) show it at the bottom of the page.
- **Every page uses the whole screen**: `.app-main` has no maximum width. The extra room is used, not left
  empty: tables widen their name column and put the buttons in a row, forms show up to 4 fields per row,
  Registros lists and Mi perfil cards flow into columns, Historial writes what changed at the right of each change, and the data of an article or a user is shown in
  2 or 3 pairs of columns. Only the **focus mode** (chosen by the user) keeps a narrow column.
- **Initial focus**: the router moves the focus to the page title (screen readers announce the page) unless
  the page already put it somewhere: the **search bar** in Artículos and Usuarios, the **first field** in
  Registrar artículo and its Modo fácil (`stepper.focusFirstField()`), the username or password in the login.
- Logo: one file, path in `APP.logo` (`js/config/app-config.js`) and the favicon in `index.html`.
- Login page (WCAG, senior-friendly): church photo background (`static/img/login-bg.jpg`) under a
  soft overlay. Follows "don't make me think": logo, the church name (`APP.churchFullName`) as a small
  line above, the title `h1` "Control de Inventario" (`APP.systemName`), two large fields with a
  visible label and a leading icon (user, lock), a show/hide-password eye button inside the password
  field, then:
  - **Recordar mi usuario en este equipo** (checkbox, big target): when checked, a successful sign-in
    stores the typed username/email in this browser (`auth/remembered-user.js`, `localStorage`, every
    access in try/catch) and the next visit pre-fills it, ticks the box and puts the focus on the
    password. Unchecking it and signing in forgets it. The password is never stored.
  - one primary button **Ingresar**;
  - **¿Olvidó su contraseña?**: sends the Firebase reset email for the typed username/email (asks for
    it under the field when empty) and then shows a box with the steps in plain words: revise su correo
    (también «correo no deseado») → abra el enlace → escriba la nueva contraseña → vuelva e ingrese.
    The same text whether or not the account exists (it does not reveal accounts).
  - a friendly help box: **«¿Necesita ayuda? Contacte al administrador del sistema: Secretario o
    tesorero de la iglesia.»** (`APP.loginHelp`).
  No appearance options on this page.
- **User menu** (avatar button in the header): Mi perfil, appearance, focus mode, text size, Salir.
- **Theme**: Sistema / Claro / Oscuro, in the user menu; a sun/moon button in the header switches
  light ↔ dark in one tap (it shows the mode it will switch to). **Palette**: five soft palettes (teal, salvia, lavanda,
  terracota, cielo); each sets `--primary*`, `--accent`, `--label`, `--bg` for light and dark, all
  with AA contrast. Buttons, links, labels and focus rings take their color from these tokens.
- Appearance is chosen in the user menu (or Mi perfil) and applies everywhere at once; the login
  page uses the preferences already saved in the browser.
- **Focus mode (ADHD-friendly)**: larger spacing, no animations, stronger focus ring, one column,
  cards instead of tables, secondary information hidden.
- **Text size**: normal / large / extra large (for older users).
- **Senior-friendly**: large touch targets and text, one task per screen, step-by-step forms with plain
  instructions, confirmations before anything that cannot be undone, and visible text next to every
  icon.
- Preferences are saved per browser (`localStorage`) and applied by a tiny inline script in
  `index.html` before the first paint (no flash of the wrong theme); `core/preferences.js` owns them
  afterwards. Both use the same storage key and value names.
- **Side menu, touch friendly (phone, tablet and touch-screen PCs)**:
  - Large rows: ≥ 52 px (≥ 56 px with `pointer: coarse`), bigger icons, a gap between rows so a finger
    does not hit the neighbour, a visible pressed state (`:active`, touch has no hover) and
    `touch-action: manipulation` (no double-tap zoom delay).
  - On wide screens the list stays **sticky** while the page scrolls, so it is always within reach.
  - Under 800 px the header shows a **Menú** button (icon + word, at the left). It opens the menu as a
    **side drawer** over the page: a dimmed backdrop, the head "Menú" with a big **Cerrar** button,
    the page behind is `inert` and does not scroll. It closes with Cerrar, a tap on the backdrop,
    **swiping it to the left**, Escape, choosing a page, or when the screen becomes wide; the focus
    returns to the Menú button. No slide animation with *prefers-reduced-motion* or in focus mode.
- **WCAG, high contrast and large fonts**: base text 18 px (large 20 px, extra large 22 px), secondary
  text (`--muted`) ≥ 7:1 (AAA) in both themes, and the border of every control (inputs, dropdowns,
  answer tiles, secondary buttons, step buttons) uses `--border-strong` (≥ 3:1, WCAG 1.4.11); the
  softer `--border` is left for decorative dividers. Hints and small buttons are never below 0.95 rem.
- **Responsive**: one layout from 320 px phones to desktops — side navigation becomes a drawer
  under 800 px, grids collapse to one column, tables become cards, wide tables scroll inside
  their card, the user menu becomes a full-width sheet on phones.
- Large touch targets (≥ 44 px; ≥ 52 px on touch screens via `@media (pointer: coarse)`), visible
  labels, inline errors, skip link, `aria-live` notifications, focus moved on every navigation (see
  *Initial focus*).
- Dropdowns (`<select>`): full width, tall, 2 px border, large text and a chevron in the palette
  color; the user menu is wide with tall rows. The chosen text stays on **one line** (never wraps
  or spills over the border); option labels are kept short (e.g. "Actualidad", not
  "Actualidad (sigue)") so they fit.
- **Loading indicator** (`inventoryLoader()` in `core/dom.js`, styles `.inv-loader`): an inventory
  box whose lid bobs gently while a scan line sweeps its barcode label, always with a text
  ("Cargando…", "Guardando…"). Two sizes: `large` (pages, `role="status"`) and `small` (inside buttons
  and messages). Used everywhere the user waits: app start (`index.html` keeps a static copy of the
  same SVG), page changes slower than 250 ms (the router shows it in the content area **only while the new
  page has drawn nothing yet**: a page that draws its frame first and then waits for Firestore — Historial,
  Usuarios — keeps its frame and shows its own loader inside it; the router never replaces it), every
  `runSubmit()` button (save, sign in, create user, records), deleting an article, the PDF report,
  photo processing, the change history, the inventory grid while a row saves, the user list and the
  connected-users tile. Built with `createElementNS` (never `innerHTML`). The animation stops (static
  icon + text) with *prefers-reduced-motion* and in focus mode.
- Forms placed inside narrow cards adapt to the **card width**, not the screen width (CSS container
  queries). Example: the department leader editor shows Desde / Hasta / Quitar in one row only
  when the card is wide; otherwise Desde and Hasta share a row and Quitar goes below; in very
  narrow cards everything stacks.
- The **open list** uses the browser's customizable select (`appearance: base-select`, Chrome/Edge
  135+) so it takes the palette: border and checked option in `--primary`, hover in
  `--primary-soft`, 48 px rows. It is wrapped in `@supports`, so browsers without it (Firefox,
  older Safari) keep their native list — still a plain `<select>`, no JavaScript, fully accessible.
