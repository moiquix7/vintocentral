import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isHeic, isImageFile } from '../js/shared/image.js';

test('image files: any image/* type, or no type with an image extension (Android galleries)', () => {
  assert.ok(isImageFile({ type: 'image/jpeg', name: 'a.jpg' }));
  assert.ok(isImageFile({ type: 'image/jpg', name: 'a' }), 'non-standard type sent by some phones');
  assert.ok(isImageFile({ type: 'image/heic', name: 'IMG_0001.HEIC' }));
  assert.ok(isImageFile({ type: '', name: 'IMG_20261208.JPG' }));
  assert.ok(isImageFile({ type: '', name: 'foto.jfif' }));
  assert.equal(isImageFile({ type: '', name: 'documento.pdf' }), false);
  assert.equal(isImageFile({ type: 'application/pdf', name: 'foto.jpg' }), false, 'the type wins over the name');
  assert.equal(isImageFile({ type: 'video/mp4', name: 'v.mp4' }), false);
  assert.equal(isImageFile(null), false);
});

test('HEIC detection by type or extension', () => {
  assert.ok(isHeic({ type: 'image/heic', name: 'x' }));
  assert.ok(isHeic({ type: 'image/heif', name: 'x' }));
  assert.ok(isHeic({ type: '', name: 'IMG_0001.HEIC' }));
  assert.equal(isHeic({ type: 'image/jpeg', name: 'a.jpg' }), false);
});
