import test from 'node:test';
import assert from 'node:assert/strict';
import { withMark } from '../src/services/knownDevice.ts';

test('una marca por usuario, la última delante y con límite', () => {
  assert.deepEqual(withMark(['5.1.a.b', '6.1.a.b'], '6.2.c.d'), ['6.2.c.d', '5.1.a.b']);
  assert.deepEqual(withMark(['55.1.a.b'], '5.2.c.d'), ['5.2.c.d', '55.1.a.b']);
  const many = Array.from({ length: 25 }, (_, i) => `${i}.1.a.b`).reduce((marks, mark) => withMark(marks, mark), []);
  assert.equal(many.length, 20);
  assert.equal(many[0], '24.1.a.b');
});
