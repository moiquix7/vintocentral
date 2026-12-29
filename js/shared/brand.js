/**
 * Identity shown on every page (shell, login, start-up error): the project title with the inventory
 * icon at the top left, and the copyright notice (bottom of the side bar, or of the page when there is
 * no side bar). Texts: APP (app-config.js).
 */
import { h, icon } from '../core/dom.js';
import { APP } from '../config/app-config.js';

/** Inventory icon + project title. @param {{ href?: string }} [options] href: makes it a link (home page) */
export function brand({ href = '' } = {}) {
  return h(
    href ? 'a' : 'span',
    { class: 'brand', href: href || null },
    h('span', { class: 'brand-icon', 'aria-hidden': 'true' }, icon('inventory')),
    h('span', { class: 'brand-name' }, APP.name),
  );
}

/** Header with only the project title, for pages without the application shell. */
export function brandHeader() {
  return h('header', { class: 'app-header' }, brand());
}

export function copyrightFooter() {
  return h('footer', { class: 'app-footer' }, h('small', { lang: 'en' }, APP.copyright));
}
