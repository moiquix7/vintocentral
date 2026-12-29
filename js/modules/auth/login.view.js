/**
 * Login page ("don't make me think", WCAG, senior-friendly): church photo background, logo, church name
 * (small line) and the title "Control de Inventario" (h1), two large fields with icons, then:
 * - "Recordar mi usuario en este equipo" (remembered-user.js): pre-fills the username on the next visit;
 * - one primary button;
 * - "¿Olvidó su contraseña?": sends the reset email and then shows the steps to follow in plain words;
 * - a friendly help box (APP.loginHelp).
 * Appearance is not offered here: it uses the preferences already saved in the browser.
 * A signed-in user is forwarded to their home page.
 * Not a stepper (documented exception): browsers and password managers fill both fields together.
 */
import { h, icon, mount } from '../../core/dom.js';
import { session } from '../../core/session.js';
import { navigateHome } from '../../core/router.js';
import { APP, LIMITS } from '../../config/app-config.js';
import { brandHeader, copyrightFooter } from '../../shared/brand.js';
import { field, input, runSubmit } from '../../shared/form.js';
import { signIn, requestPasswordReset } from './auth.service.js';
import { getRememberedUser, saveRememberedUser } from './remembered-user.js';

/** Eye button inside the password field that shows/hides the typed text. */
function passwordToggle(password) {
  const button = h('button', { type: 'button', class: 'btn-icon', 'aria-pressed': 'false' });
  const sync = () => {
    const visible = password.type === 'text';
    const label = visible ? 'Ocultar contraseña' : 'Mostrar contraseña';
    button.replaceChildren(icon(visible ? 'eyeOff' : 'eye'));
    button.setAttribute('aria-label', label);
    button.title = label;
    button.setAttribute('aria-pressed', String(visible));
  };
  button.addEventListener('click', () => {
    password.type = password.type === 'password' ? 'text' : 'password';
    sync();
    password.focus();
  });
  sync();
  return button;
}

/**
 * Box shown after "¿Olvidó su contraseña?": what to do next, step by step.
 * Same text whether or not the account exists (the page never reveals which accounts exist).
 */
function resetInstructions() {
  const intro = h('p');
  const node = h(
    'div',
    { class: 'notice login-reset', role: 'status', tabindex: '-1', hidden: true },
    intro,
    h(
      'ol',
      null,
      h('li', null, 'Abra su correo electrónico. Revise también la carpeta «Correo no deseado» o «Spam».'),
      h('li', null, 'Abra el mensaje y pulse el enlace para cambiar la contraseña.'),
      h('li', null, 'Escriba su nueva contraseña y guárdela.'),
      h('li', null, 'Vuelva a esta página e ingrese con su nueva contraseña.'),
    ),
    h('p', { class: 'muted' }, '¿No le llegó el correo en 10 minutos? Pida ayuda al administrador del sistema.'),
  );
  return {
    node,
    show(identifier) {
      intro.replaceChildren('Si ', h('strong', null, identifier), ' está registrado, le enviamos un correo. Siga estos pasos:');
      node.hidden = false;
      node.focus();
    },
    hide() {
      node.hidden = true;
    },
  };
}

/** "¿Necesita ayuda? Contacte al administrador del sistema: …" (APP.loginHelp). */
function helpBox() {
  return h(
    'aside',
    { class: 'login-help', 'aria-label': 'Ayuda para ingresar' },
    icon('chat'),
    h('p', null, h('strong', null, APP.loginHelp.title), ' ', APP.loginHelp.text),
  );
}

export async function render(container) {
  if (session.isAuthenticated) {
    navigateHome();
    return undefined;
  }

  const rememberedUser = getRememberedUser();
  const identifier = input({
    autocomplete: 'username',
    autocapitalize: 'none',
    spellcheck: 'false',
    placeholder: 'Ej.: jperez o jperez@correo.com',
    maxlength: LIMITS.user.email,
    value: rememberedUser,
  });
  const password = input({
    type: 'password',
    autocomplete: 'current-password',
    placeholder: 'Su contraseña',
    maxlength: LIMITS.user.maxPassword,
  });
  const remember = h('input', { type: 'checkbox', name: 'remember', checked: Boolean(rememberedUser) });

  const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Ingresar');
  const forgot = h('button', { type: 'button', class: 'btn btn-link login-forgot' }, '¿Olvidó su contraseña?');
  const reset = resetInstructions();

  const form = h(
    'form',
    { class: 'stack', novalidate: true, 'aria-label': 'Ingreso' },
    field({ label: 'Usuario o correo', name: 'identifier', control: identifier, required: true, icon: 'user' }),
    field({
      label: 'Contraseña',
      name: 'password',
      control: password,
      required: true,
      icon: 'lock',
      action: passwordToggle(password),
    }),
    h('label', { class: 'check-toggle login-remember' }, remember, h('span', null, 'Recordar mi usuario en este equipo')),
    submit,
    forgot,
    reset.node,
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    reset.hide();
    // On success the session listener in app.js moves to the home page.
    await runSubmit(
      form,
      submit,
      async () => {
        await signIn(identifier.value, password.value);
        saveRememberedUser(identifier.value, remember.checked);
      },
      'Ingresando…',
    );
  });

  forgot.addEventListener('click', async () => {
    const typed = identifier.value.trim();
    const ok = await runSubmit(form, forgot, () => requestPasswordReset(identifier.value), 'Enviando…');
    if (ok) reset.show(typed);
  });

  mount(
    container,
    brandHeader(),
    h(
      'main',
      // Absolute URL: a relative url() inside a CSS variable would resolve against css/, not the page.
      { class: 'login', id: 'main', style: `--login-image:url("${new URL(APP.loginBackground, document.baseURI).href}")` },
      h(
        'section',
        { class: 'card login-card' },
        h('img', { src: APP.logo, alt: `Logo de la ${APP.churchName}`, class: 'login-logo', width: '84', height: '84' }),
        h('p', { class: 'login-church' }, APP.churchFullName),
        h('h1', { tabindex: '-1', class: 'login-title' }, h('span', { class: 'login-title-mark' }, APP.systemName)),
        form,
        helpBox(),
      ),
    ),
    copyrightFooter(),
  );
  // A remembered user only needs to type the password.
  (rememberedUser ? password : identifier).focus();
  return undefined;
}
