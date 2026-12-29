import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNKNOWN_WRITER, activityOf, countInUse, recentActivity, writerOf } from '../js/modules/home/home.model.js';

const ts = (millis) => ({ toMillis: () => millis });

test('activity: created, verified in an inventory-taking, or updated', () => {
  assert.equal(activityOf({ createdAt: ts(5), updatedAt: ts(5) }), 'created');
  assert.equal(activityOf({ createdAt: ts(5), updatedAt: ts(9), checkedAt: ts(9) }), 'checked');
  assert.equal(activityOf({ createdAt: ts(5), updatedAt: ts(9), checkedAt: ts(7) }), 'updated');
  assert.equal(activityOf({}), 'created');
});

test('the last N articles, newest first, ignoring undated ones', () => {
  const assets = Array.from({ length: 13 }, (_, i) => ({ id: String(i), createdAt: ts(i), updatedAt: ts(i * 10) }));
  assets.push({ id: 'no-date' });
  const recent = recentActivity(assets, 10);
  assert.equal(recent.length, 10);
  assert.deepEqual(recent.map((item) => item.asset.id), ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3']);
  assert.equal(recent[0].activity, 'updated');
  assert.ok(recent.every((item, index) => index === 0 || recent[index - 1].at >= item.at), 'newest change first');
  assert.deepEqual(recentActivity([], 10), []);
});

test('who: the stamped name, else my own name for my writes, else "Sin registro"', () => {
  const me = { uid: 'u1', name: 'Ana' };
  assert.equal(writerOf({ updatedBy: 'u2', updatedByName: ' Pedro ' }, me), 'Pedro');
  assert.equal(writerOf({ updatedBy: 'u1' }, me), 'Ana', 'older article written by me');
  assert.equal(writerOf({ createdBy: 'u1' }, me), 'Ana');
  assert.equal(writerOf({ updatedBy: 'u2' }, me), UNKNOWN_WRITER);
  assert.equal(writerOf({}, undefined), UNKNOWN_WRITER);
});

test('records in use: only groups that belong to an existing record', () => {
  const records = new Map([['t1', {}], ['t2', {}], ['unused', {}]]);
  const getRecord = (id) => records.get(id) ?? null;
  assert.equal(countInUse([{ key: 't1' }, { key: 't2' }, { key: '' }, { key: 'deleted' }], getRecord), 2);
  assert.equal(countInUse([], getRecord), 0);
});
