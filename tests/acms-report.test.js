import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACMS_REPORT } from '../js/config/app-config.js';
import {
  ACMS_COLUMNS,
  acmsDateText,
  acmsShortDate,
  buildAcmsRows,
  buildPeopleRows,
  lineCost,
  sanitizeAcmsForm,
  totalCost,
  validateAcmsForm,
} from '../js/modules/reports/acms-report.model.js';

const lookups = { locationName: (id) => ({ hall: 'Salón principal' })[id] ?? 'Sin ubicación' };

test('ACMS columns follow the official form, in order', () => {
  assert.deepEqual(ACMS_COLUMNS, ['Cantidad', 'Descripción', 'Costo', 'Nº Serie', 'Ubicación', 'Observaciones']);
});

test('ACMS rows: description with brand/model, line cost, remarks, blank rows up to the minimum', () => {
  const rows = buildAcmsRows(
    [
      { name: 'Consola', brand: 'Yamaha', model: 'MG10XU', serialNumber: ' SN-1 ', value: 1250.5, quantity: 2, locationId: 'hall', condition: 'good', notes: 'Con funda' },
      { name: 'Banca', value: 0, quantity: 40, condition: 'fair', availability: 'in_repair', unavailableReason: 'Pata rota' },
    ],
    lookups,
    4,
  );
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], ['2', 'Consola (Yamaha · MG10XU)', 'Bs. 2,501.00', 'SN-1', 'Salón principal', 'Bueno\nCon funda']);
  assert.deepEqual(rows[1], ['40', 'Banca', '—', '—', 'Sin ubicación', 'Regular\nMotivo: Pata rota']);
  assert.deepEqual(rows[3], ['', '', '', '', '', '']);
});

test('ACMS rows: no padding beyond the real articles when there are more than the minimum', () => {
  const assets = Array.from({ length: ACMS_REPORT.minRows + 2 }, (_, i) => ({ name: `A${i}`, quantity: 1, condition: 'good' }));
  assert.equal(buildAcmsRows(assets, lookups).length, ACMS_REPORT.minRows + 2);
});

test('costs: unit value × quantity, total in cents without drift', () => {
  assert.equal(lineCost({ value: 0.1, quantity: 3 }), 0.3);
  assert.equal(lineCost({ quantity: 5 }), 0);
  assert.equal(totalCost([{ value: 0.1, quantity: 1 }, { value: 0.2, quantity: 1 }, { value: 10, quantity: 2 }]), 20.3);
  assert.equal(totalCost([]), 0);
});

test('dates: "Al" text in Spanish and the short form for the signature line', () => {
  assert.equal(acmsDateText('2026-12-06'), '6 de diciembre de 2026');
  assert.equal(acmsDateText('2026-02-30'), '');
  assert.equal(acmsShortDate('2026-01-09'), '09/01/2026');
  assert.equal(acmsShortDate(''), '');
});

test('form: sanitised to known fields, always the configured number of people', () => {
  const form = sanitizeAcmsForm({ church: '  Vinto   Central ', district: 'Vinto Sur', asOf: '2026-12-06', people: [{ name: ' Ana ', role: 'Tesorera', extra: 'x' }], hacker: true });
  assert.equal(form.church, 'Vinto Central');
  assert.equal(form.people.length, ACMS_REPORT.people);
  assert.deepEqual(form.people[0], { name: 'Ana', role: 'Tesorera' });
  assert.equal('hacker' in form, false);
  assert.deepEqual(validateAcmsForm(form), {});
});

test('form: church, district and date required; a role needs a name', () => {
  const errors = validateAcmsForm(sanitizeAcmsForm({ asOf: 'ayer', inventoryDate: '2026-13-01', people: [{}, { role: 'Secretario' }] }));
  assert.deepEqual(Object.keys(errors).sort(), ['asOf', 'church', 'district', 'inventoryDate', 'personName1']);
});

test('people rows: number, name, role and an empty signature cell', () => {
  assert.deepEqual(buildPeopleRows([{ name: 'Ana', role: 'Tesorera' }, { name: '', role: '' }]), [
    ['1', 'Ana', 'Tesorera', ''],
    ['2', '', '', ''],
  ]);
});
