/**
 * Application shell for signed-in pages: header (logo, user menu), navigation filtered by
 * permission, and <main id="main"> where views render.
 * The user menu (avatar button) holds: Mi perfil, appearance (theme, colors, focus mode,
 * text size) and Salir. A sun/moon button next to it switches light ↔ dark in one tap.
 * Side menu (touch friendly): on narrow screens a "Menú" button opens it as a drawer over the page
 * (backdrop, Cerrar button, swipe left, Escape; the page behind is inert and does not scroll).
 */
import { h, icon, mount } from '../../core/dom.js';
import { session, endSession } from '../../core/session.js';
import { navigate } from '../../core/router.js';
import { APP, ROLES } from '../../config/app-config.js';
import { avatar } from '../../shared/avatar.js';
import { appearanceControls, themeToggle } from '../../shared/appearance.js';
import { NAV_ITEMS } from '../../config/navigation.js';

let shell = null; // { root, main, nav, key, menu, toggle, drawer }

/** Same breakpoint as css/layout.css: at or under it the side menu is a drawer. */
const DRAWER_QUERY = '(max-width: 800px)';
/** Horizontal finger movement (px) to the left that closes the drawer. */
const SWIPE_CLOSE_PX = 60;

export function shellKey(profile) {
  return profile ? [profile.uid, profile.role, profile.displayName, profile.username, profile.photoUrl].join('|') : '';
}

function buildNav() {
  return h(
    'ul',
    { class: 'nav-list' },
    NAV_ITEMS.filter((item) => session.can(item.permission)).map((item) =>
      h('li', null, h('a', { href: `#${item.path}`, dataset: { path: item.path } }, icon(item.icon), h('span', null, item.label))),
    ),
  );
}

/** Disclosure dropdown: button[aria-expanded] + panel. Closes on Escape, outside click or navigation. */
function userMenu(profile) {
  const appearance = appearanceControls();
  const button = h(
    'button',
    { type: 'button', class: 'user-button', 'aria-expanded': 'false', 'aria-controls': 'user-menu', 'aria-haspopup': 'true' },
    avatar(profile, { size: 38 }),
    h('span', { class: 'user-button-name' }, profile.displayName),
    icon('chevron'),
  );
  button.setAttribute('aria-label', `Menú de usuario: ${profile.displayName}`);

  const close = (returnFocus = false) => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  };
  const open = () => {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    panel.querySelector('a, button, input, select')?.focus();
  };

  const panel = h(
    'div',
    { class: 'user-menu', id: 'user-menu', hidden: true },
    h(
      'div',
      { class: 'user-menu-head' },
      avatar(profile, { size: 52 }),
      h(
        'div',
        null,
        h('strong', null, profile.displayName),
        profile.username ? h('small', { class: 'muted block' }, `@${profile.username}`) : null,
        h('small', { class: 'muted block' }, ROLES[profile.role]),
      ),
    ),
    h(
      'button',
      { type: 'button', class: 'menu-item', onclick: () => { close(); navigate('/profile'); } },
      icon('user'),
      'Mi perfil',
    ),
    h('div', { class: 'menu-section' }, h('p', { class: 'menu-title' }, 'Apariencia'), appearance.node),
    h('button', { type: 'button', class: 'menu-item menu-item--danger', onclick: () => endSession() }, icon('logout'), 'Salir'),
  );

  button.addEventListener('click', () => (panel.hidden ? open() : close()));
  const onKey = (event) => {
    if (event.key === 'Escape' && !panel.hidden) close(true);
  };
  const onOutside = (event) => {
    if (!panel.hidden && !wrapper.contains(event.target)) close();
  };
  document.addEventListener('keydown', onKey);
  document.addEventListener('click', onOutside);

  const wrapper = h('div', { class: 'user-box' }, button, panel);
  return {
    node: wrapper,
    close,
    dispose() {
      appearance.dispose();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onOutside);
    },
  };
}

/**
 * Drawer behaviour of the side menu on narrow screens. While open: backdrop, body scroll locked and the
 * rest of the page inert (keyboard and screen readers stay in the menu). Closes with Cerrar, the
 * backdrop, a swipe to the left, Escape, choosing a page, or when the screen becomes wide.
 * @param {{ nav: HTMLElement, button: HTMLElement, closeButton: HTMLElement, backdrop: HTMLElement, behind: () => HTMLElement[] }} parts
 */
function sideDrawer({ nav, button, closeButton, backdrop, behind }) {
  const media = window.matchMedia(DRAWER_QUERY);
  let touchStart = null;

  const isOpen = () => nav.classList.contains('is-open');
  const setBehind = (inert) => behind().forEach((node) => (node.inert = inert));

  function open() {
    nav.classList.add('is-open');
    backdrop.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    document.body.classList.add('nav-locked');
    setBehind(true);
    (nav.querySelector('a[aria-current="page"]') ?? nav.querySelector('a'))?.focus();
  }

  function close({ returnFocus = false } = {}) {
    if (!isOpen()) return;
    nav.classList.remove('is-open');
    backdrop.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('nav-locked');
    setBehind(false);
    if (returnFocus) button.focus();
  }

  const onKey = (event) => {
    if (event.key === 'Escape' && isOpen()) close({ returnFocus: true });
  };
  const onMedia = () => {
    if (!media.matches) close();
  };
  const onTouchStart = (event) => {
    const touch = event.touches[0];
    touchStart = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event) => {
    if (!touchStart) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;
    touchStart = null;
    if (dx < -SWIPE_CLOSE_PX && Math.abs(dx) > Math.abs(dy)) close({ returnFocus: true });
  };

  button.addEventListener('click', () => (isOpen() ? close({ returnFocus: true }) : open()));
  closeButton.addEventListener('click', () => close({ returnFocus: true }));
  backdrop.addEventListener('click', () => close({ returnFocus: true }));
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) close();
  });
  nav.addEventListener('touchstart', onTouchStart, { passive: true });
  nav.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('keydown', onKey);
  media.addEventListener('change', onMedia);

  return {
    close,
    dispose() {
      close();
      document.removeEventListener('keydown', onKey);
      media.removeEventListener('change', onMedia);
    },
  };
}

function build(root) {
  const profile = session.profile;
  const closeButton = h('button', { type: 'button', class: 'btn btn-secondary nav-close' }, icon('close'), 'Cerrar');
  const nav = h(
    'nav',
    { class: 'app-nav', id: 'app-nav', 'aria-label': 'Menú principal' },
    h('div', { class: 'nav-head' }, h('span', { class: 'nav-head-title' }, 'Menú'), closeButton),
    buildNav(),
  );
  const backdrop = h('div', { class: 'nav-backdrop', hidden: true, 'aria-hidden': 'true' });
  const menuButton = h(
    'button',
    { type: 'button', class: 'btn btn-secondary menu-button', 'aria-expanded': 'false', 'aria-controls': 'app-nav' },
    icon('menu'),
    'Menú',
  );

  const main = h('main', { id: 'main', class: 'app-main', tabindex: '-1' });
  const skip = h('a', { href: '#', class: 'skip-link' }, 'Saltar al contenido');
  skip.addEventListener('click', (event) => {
    event.preventDefault();
    main.querySelector('h1')?.focus();
  });

  const menu = userMenu(profile);
  const toggle = themeToggle();
  const header = h(
    'header',
    { class: 'app-header' },
    menuButton,
    h(
      'a',
      { class: 'brand', href: '#/home' },
      h('img', { src: APP.logo, alt: '', width: '36', height: '36', class: 'brand-logo' }),
      h('span', { class: 'brand-name' }, APP.name),
    ),
    h('div', { class: 'header-actions' }, toggle.node, menu.node),
  );
  mount(root, skip, header, h('div', { class: 'app-body' }, nav, main), backdrop);
  const drawer = sideDrawer({ nav, button: menuButton, closeButton, backdrop, behind: () => [skip, header, main] });
  return { root, main, nav, key: shellKey(profile), menu, toggle, drawer };
}

/** Returns the <main> element, (re)building the shell when missing or when the profile changed. */
export function ensureShell(root) {
  const key = shellKey(session.profile);
  if (!shell || shell.root !== root || !root.contains(shell.main) || shell.key !== key) {
    disposeShell();
    shell = build(root);
  }
  shell.menu.close();
  shell.drawer.close();
  return shell.main;
}

function disposeShell() {
  shell?.menu.dispose();
  shell?.toggle.dispose();
  shell?.drawer.dispose();
}

export function destroyShell() {
  disposeShell();
  shell = null;
}

/** Highlights the navigation entry that matches the current path. */
export function setActiveNav(path) {
  if (!shell) return;
  shell.nav.querySelectorAll('a').forEach((link) => {
    const active = path === link.dataset.path || path.startsWith(`${link.dataset.path}/`);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
