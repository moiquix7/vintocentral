/**
 * "Mi perfil": photo, name, username, phone, email, password and appearance. Available to every signed-in
 * user. Role and department are shown read-only (only the administrator changes them).
 * Every card that saves data is a step-by-step form (shared/stepper.js, compact, inside the card).
 */
import { h, icon, mount, pageHeader } from '../../core/dom.js';
import { session } from '../../core/session.js';
import { notify, handleError } from '../../core/notify.js';
import { LIMITS, ROLES } from '../../config/app-config.js';
import { field, input, runSubmit } from '../../shared/form.js';
import { avatar } from '../../shared/avatar.js';
import { compressImage } from '../../shared/image.js';
import { isCameraSupported, takePhoto } from '../../shared/camera.js';
import { appearanceControls } from '../../shared/appearance.js';
import { createStepper } from '../../shared/stepper.js';
import { updateProfile, changePassword, requestEmailChange } from './profile.service.js';
import { catalogLookups, catalogsReady } from '../catalogs/catalog.store.js';
import { sanitizeProfileUpdate, validateProfileUpdate, validateEmailChange, validatePasswordChange } from '../users/user.model.js';

const L = LIMITS.user;

function photoEditor(profile) {
  const state = { blob: null, previewUrl: '', remove: false };
  const preview = h('div', { class: 'avatar-preview' });
  const fileInput = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
  const captureInput = h('input', { type: 'file', accept: 'image/*', capture: 'user', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
  const removeButton = h('button', { type: 'button', class: 'btn btn-secondary btn-small' }, icon('trash'), 'Quitar foto');

  function draw() {
    const src = state.previewUrl || (state.remove ? '' : profile.photoUrl);
    mount(preview, avatar(profile, { size: 112, src }));
    removeButton.hidden = !src;
  }

  function setPreview(blob) {
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.blob = blob;
    state.previewUrl = blob ? URL.createObjectURL(blob) : '';
    draw();
  }

  async function useFile(file) {
    if (!file) return;
    try {
      state.remove = false;
      setPreview(await compressImage(file, LIMITS.profileImage));
    } catch (error) {
      handleError(error, 'profile photo');
    }
  }

  const onFiles = (event) => {
    useFile(event.target.files[0]);
    event.target.value = '';
  };
  fileInput.addEventListener('change', onFiles);
  captureInput.addEventListener('change', onFiles);
  removeButton.addEventListener('click', () => {
    state.remove = true;
    setPreview(null);
  });

  const choose = h('button', { type: 'button', class: 'btn btn-secondary btn-small', onclick: () => fileInput.click() }, icon('image'), 'Elegir foto');
  const camera = h('button', { type: 'button', class: 'btn btn-secondary btn-small' }, icon('camera'), 'Tomar foto');
  camera.addEventListener('click', async () => {
    if (!isCameraSupported()) {
      captureInput.click();
      return;
    }
    try {
      await useFile(await takePhoto({ facing: 'user' }));
    } catch (error) {
      handleError(error, 'camera');
    }
  });

  draw();
  return {
    node: h('div', { class: 'photo-editor' }, preview, h('div', { class: 'button-row' }, choose, camera, removeButton, fileInput, captureInput)),
    changes: () => ({ newPhoto: state.blob, removePhoto: state.remove && !state.blob }),
    dispose: () => state.previewUrl && URL.revokeObjectURL(state.previewUrl),
  };
}

/** Card with a title and a compact stepper inside (every Mi perfil form follows this shape). */
function formCard(title, ...nodes) {
  return h('section', { class: 'card form-card' }, h('h2', null, title), nodes);
}

/** Datos personales: 1. Sus datos · 2. Su foto. Free navigation: "Guardar perfil" on both steps. */
function profileForm(profile, photo) {
  const displayName = input({ maxlength: L.displayName, value: profile.displayName, autocomplete: 'name' });
  const username = input({ maxlength: L.usernameMax, value: profile.username, autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' });
  const phone = input({ type: 'tel', inputmode: 'tel', maxlength: L.phone, value: profile.phone, autocomplete: 'tel', placeholder: 'Ej.: +591 70012345' });
  const department = profile.departmentId ? catalogLookups.categoryName(profile.departmentId) : 'Sin departamento';
  const values = () => ({ displayName: displayName.value, username: username.value, phone: phone.value });

  const stepper = createStepper({
    label: 'Datos del perfil',
    submitLabel: 'Guardar perfil',
    compact: true,
    freeNavigation: true,
    steps: [
      {
        title: 'Sus datos',
        instructions: 'Revise su nombre, su nombre de usuario y su teléfono.',
        fields: ['displayName', 'username', 'phone'],
        nodes: [
          field({ label: 'Nombre completo', name: 'displayName', control: displayName, required: true }),
          field({
            label: 'Nombre de usuario',
            name: 'username',
            control: username,
            required: true,
            hint: profile.username ? 'Con este nombre ingresa al sistema.' : 'Aún no tiene uno. Elija uno para ingresar sin escribir su correo.',
          }),
          field({ label: 'Teléfono', name: 'phone', control: phone, hint: 'Opcional. Para que el administrador pueda comunicarse con usted.' }),
          h('p', { class: 'muted' }, `Rol: ${ROLES[profile.role]} · Departamento: ${department} (los cambia el administrador)`),
        ],
      },
      {
        title: 'Su foto',
        instructions: 'Opcional. Elija una foto o tómela con la cámara. Si no quiere cambiarla, pulse «Guardar perfil».',
        fields: [],
        nodes: [photo.node],
      },
    ],
    validateStep: () => validateProfileUpdate(sanitizeProfileUpdate(values())),
    onSubmit: async () => {
      const ok = await runSubmit(stepper.form, stepper.submitButton, () => updateProfile(values(), photo.changes()), 'Guardando…', {
        onInvalid: stepper.revealErrors,
      });
      if (ok) notify.success('Perfil actualizado.');
    },
  });
  return formCard('Datos personales', stepper.form);
}

/**
 * Email: 1. Nuevo correo · 2. Confirme con su contraseña. A verification link goes to the new address;
 * the change applies once it is opened.
 */
function emailForm(profile) {
  const newEmail = input({ type: 'email', maxlength: L.email, autocomplete: 'email', placeholder: 'nuevo@correo.com' });
  const emailPassword = input({ type: 'password', autocomplete: 'current-password', maxlength: L.maxPassword });
  const notice = h('p', { class: 'notice', role: 'status', hidden: true });
  const values = () => ({ newEmail: newEmail.value, currentPassword: emailPassword.value });

  const stepper = createStepper({
    label: 'Cambiar correo electrónico',
    submitLabel: 'Cambiar correo',
    compact: true,
    steps: [
      {
        title: 'Nuevo correo',
        instructions: 'Escriba su correo nuevo. Le enviaremos un enlace a ese correo para confirmarlo.',
        fields: ['newEmail'],
        nodes: [
          h('p', null, 'Correo actual: ', h('strong', null, profile.email)),
          field({ label: 'Nuevo correo', name: 'newEmail', control: newEmail, required: true }),
        ],
      },
      {
        title: 'Confirme con su contraseña',
        instructions: 'Por seguridad, escriba la contraseña con la que ingresa ahora.',
        fields: ['emailPassword'],
        nodes: [field({ label: 'Contraseña actual', name: 'emailPassword', control: emailPassword, required: true })],
      },
    ],
    validateStep: () => validateEmailChange({ ...values(), currentEmail: profile.email }).errors,
    onSubmit: async () => {
      let sentTo = '';
      const ok = await runSubmit(
        stepper.form,
        stepper.submitButton,
        async () => {
          sentTo = await requestEmailChange(values());
        },
        'Enviando…',
        { onInvalid: stepper.revealErrors },
      );
      if (!ok) return;
      stepper.reset();
      notice.textContent = `Le enviamos un enlace a ${sentTo}. Ábralo para confirmar el cambio. Después, el sistema le pedirá ingresar de nuevo: la primera vez use su correo nuevo (no su nombre de usuario).`;
      notice.hidden = false;
      notify.success('Revise su correo nuevo para confirmar el cambio.');
    },
  });
  return formCard('Correo electrónico', stepper.form, notice);
}

/** Password: 1. Contraseña actual · 2. Nueva contraseña (new + repeat). */
function passwordForm() {
  const currentPassword = input({ type: 'password', autocomplete: 'current-password', maxlength: L.maxPassword });
  const newPassword = input({ type: 'password', autocomplete: 'new-password', maxlength: L.maxPassword });
  const confirmPassword = input({ type: 'password', autocomplete: 'new-password', maxlength: L.maxPassword });
  const values = () => ({ currentPassword: currentPassword.value, newPassword: newPassword.value, confirmPassword: confirmPassword.value });

  const stepper = createStepper({
    label: 'Cambiar contraseña',
    submitLabel: 'Cambiar contraseña',
    compact: true,
    steps: [
      {
        title: 'Contraseña actual',
        instructions: 'Escriba la contraseña con la que ingresa ahora.',
        fields: ['currentPassword'],
        nodes: [field({ label: 'Contraseña actual', name: 'currentPassword', control: currentPassword, required: true })],
      },
      {
        title: 'Nueva contraseña',
        instructions: `Escriba la nueva contraseña dos veces (mínimo ${L.minPassword} caracteres).`,
        fields: ['newPassword', 'confirmPassword'],
        nodes: [
          field({ label: 'Nueva contraseña', name: 'newPassword', control: newPassword, required: true, hint: `Mínimo ${L.minPassword} caracteres.` }),
          field({ label: 'Repita la nueva contraseña', name: 'confirmPassword', control: confirmPassword, required: true }),
        ],
      },
    ],
    validateStep: () => validatePasswordChange(values()),
    onSubmit: async () => {
      const ok = await runSubmit(stepper.form, stepper.submitButton, () => changePassword(values()), 'Guardando…', { onInvalid: stepper.revealErrors });
      if (ok) {
        notify.success('Contraseña cambiada.');
        stepper.reset();
      }
    },
  });
  return formCard('Cambiar contraseña', stepper.form);
}

export async function render(container) {
  await catalogsReady();
  const profile = session.profile;
  const photo = photoEditor(profile);
  const appearance = appearanceControls();
  mount(
    container,
    pageHeader('Mi perfil'),
    h(
      'div',
      { class: 'card-columns' },
      profileForm(profile, photo),
      emailForm(profile),
      passwordForm(),
      h('section', { class: 'card' }, h('h2', null, 'Apariencia'), appearance.node),
    ),
  );
  return () => {
    photo.dispose();
    appearance.dispose();
  };
}
