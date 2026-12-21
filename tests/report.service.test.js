import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARTICLE_COLUMN,
  REPORT_COLUMNS,
  REPORT_FORMATS,
  SIGNATURES,
  articleCell,
  buildCardFields,
  buildReportRows,
  layoutCards,
  principalPhotoUrl,
  shareLines,
  totalValueText,
} from '../js/modules/reports/asset-report.model.js';

test('report columns follow CLAUDE.md "Asset report"', () => {
  assert.deepEqual(REPORT_COLUMNS, ['Fecha de adquisición', 'Artículo', 'Marca', 'Modelo', 'Nro. de serie', 'Cantidad', 'Estado', 'Valor total', 'Observaciones']);
  assert.equal(REPORT_COLUMNS[ARTICLE_COLUMN], 'Artículo');
  assert.deepEqual(SIGNATURES, ['Anciano del Departamento', 'Líder entrante', 'Líder saliente']);
  assert.deepEqual(Object.values(REPORT_FORMATS).sort(), ['cards', 'table']);
});

test('report rows: one value per column, "—" for missing data', () => {
  const [full, old, repair] = buildReportRows([
    { name: 'Consola', description: ' Mezcladora\n10 canales ', acquisitionDate: '2024-03-15', brand: 'Yamaha', model: ' MG10XU ', serialNumber: 'SN-1', quantity: 2, condition: 'good', value: 1250.5, notes: ' Con estuche ' },
    { name: 'Banca', quantity: 40, condition: 'fair', value: 0 },
    { name: 'Proyector', quantity: 1, condition: 'poor', availability: 'in_repair', unavailableReason: 'Lámpara quemada', notes: 'Enviado al técnico' },
  ]);
  assert.equal(full.length, REPORT_COLUMNS.length);
  assert.notEqual(full[0], '—', 'acquisition date is formatted');
  assert.deepEqual(full.slice(1), ['Consola\nMezcladora 10 canales', 'Yamaha', 'MG10XU', 'SN-1', '2', 'Bueno', 'Bs. 2,501.00', 'Con estuche']);
  assert.deepEqual(old, ['—', 'Banca', '—', '—', '—', '40', 'Regular', '—', '—'], 'no description, no value');
  assert.equal(repair.at(-1), 'Motivo: Lámpara quemada\nEnviado al técnico', 'observaciones: reason (not available) + notes');
});

test('article cell: the name and the description in one paragraph', () => {
  assert.deepEqual(articleCell({ name: 'Consola', description: ' Mezcladora\r\n de 10  canales ' }), { name: 'Consola', description: 'Mezcladora de 10 canales' });
  assert.deepEqual(articleCell({ name: 'Banca' }), { name: 'Banca', description: '' });
});

test('total value = unit value × quantity, "—" without value', () => {
  assert.equal(totalValueText({ value: 0.1, quantity: 3 }), 'Bs. 0.30');
  assert.equal(totalValueText({ value: 150, quantity: 1 }), 'Bs. 150.00');
  assert.equal(totalValueText({ value: 0, quantity: 5 }), '—');
  assert.equal(totalValueText({ quantity: 5 }), '—');
});

test('card fields: name, description, brand, model, quantity, condition and total value', () => {
  assert.deepEqual(buildCardFields({ name: 'Consola', description: ' Mezcladora de\n10 canales\r\n  con USB ', brand: 'Yamaha', model: ' MG10XU ', quantity: 2, condition: 'good', serialNumber: 'SN-1', value: 100 }), {
    title: 'Consola',
    description: 'Mezcladora de 10 canales con USB',
    remarks: '',
    lines: [['Marca', 'Yamaha'], ['Modelo', 'MG10XU'], ['Cantidad', '2'], ['Estado', 'Bueno'], ['Valor total', 'Bs. 200.00']],
  });
  assert.equal(buildCardFields({ name: 'Banca', quantity: 40 }).description, '', 'no description: nothing printed');
  assert.deepEqual(buildCardFields({ name: 'Banca', quantity: 40, condition: 'unknown' }).lines, [['Marca', '—'], ['Modelo', '—'], ['Cantidad', '40'], ['Estado', '—'], ['Valor total', '—']]);
});

const photo = (n) => ({ path: `p/${n}.jpg`, url: `https://x/${n}.jpg` });

test('cards print the foto principal (the first photo); null without photos', () => {
  assert.equal(principalPhotoUrl({ id: 'a', photos: [photo(1), photo(2)] }), 'https://x/1.jpg');
  assert.equal(principalPhotoUrl({ id: 'b', photos: [{ path: 'p/broken' }, photo(3)] }), 'https://x/3.jpg', 'entries without URL are skipped');
  assert.equal(principalPhotoUrl({ id: 'c' }), null);
  assert.equal(principalPhotoUrl({ id: 'd', photos: [] }), null);
});

test('card layout: 2 columns, rows fill the page, then a new page starting at the top', () => {
  const grid = { columns: 2, cardWidth: 130, cardHeight: 64, gap: 6, left: 14, top: 14, firstTop: 45, bottom: 186 };
  const slots = layoutCards(9, grid);
  assert.equal(slots.length, 9);
  assert.deepEqual(slots.slice(0, 4), [
    { page: 0, x: 14, y: 45 },
    { page: 0, x: 150, y: 45 },
    { page: 0, x: 14, y: 115 },
    { page: 0, x: 150, y: 115 },
  ]);
  assert.deepEqual(slots[4], { page: 1, x: 14, y: 14 });
  assert.deepEqual(slots[7], { page: 1, x: 150, y: 84 });
  assert.deepEqual(slots[8], { page: 2, x: 14, y: 14 });
  slots.forEach((slot) => assert.ok(slot.y + grid.cardHeight <= grid.bottom, 'every card fits above the footer'));
  assert.deepEqual(layoutCards(0, grid), []);
});

test('card observations: reason (not available) and notes in one paragraph', () => {
  const card = buildCardFields({ name: 'Proyector', quantity: 1, condition: 'poor', availability: 'in_repair', unavailableReason: 'Lámpara quemada', notes: 'Enviado\nal técnico' });
  assert.equal(card.remarks, 'Motivo: Lámpara quemada · Enviado al técnico');
  assert.equal(buildCardFields({ name: 'Silla', quantity: 1, availability: 'available', unavailableReason: 'viejo motivo' }).remarks, '', 'no reason while available');
});

test('description and observations share the free lines in turns', () => {
  assert.deepEqual(shareLines(3, [5, 5]), [2, 1]);
  assert.deepEqual(shareLines(4, [5, 5]), [2, 2]);
  assert.deepEqual(shareLines(4, [1, 5]), [1, 3], 'a short description leaves its lines to the observations');
  assert.deepEqual(shareLines(4, [0, 2]), [0, 2], 'no description, no line');
  assert.deepEqual(shareLines(3, [0, 0]), [0, 0]);
  assert.deepEqual(shareLines(0, [3, 3]), [0, 0]);
});
