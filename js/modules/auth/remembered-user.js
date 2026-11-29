/**
 * "Recordar mi usuario en este equipo": the last username/email used to sign in, kept in this browser
 * only when the user asks for it. The password is never stored.
 * Every storage access is guarded: private windows or blocked site data simply mean "nothing remembered".
 */
import { LIMITS } from '../../config/app-config.js';

const STORAGE_KEY = 'vintocentral.rememberedUser';

/** @returns {string} the remembered username/email, or '' when none (or storage is unavailable) */
export function getRememberedUser() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return typeof value === 'string' ? value.trim().slice(0, LIMITS.user.email) : '';
  } catch {
    return '';
  }
}

/**
 * Called after a successful sign-in: stores the identifier when `remember` is checked, forgets it otherwise.
 * @param {string} identifier what the user typed (username or email)
 * @param {boolean} remember state of the checkbox
 */
export function saveRememberedUser(identifier, remember) {
  try {
    const value = String(identifier ?? '').trim().slice(0, LIMITS.user.email);
    if (remember && value) localStorage.setItem(STORAGE_KEY, value);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable (private window, blocked site data): signing in still works, nothing is remembered.
  }
}
