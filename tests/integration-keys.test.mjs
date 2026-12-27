import test from 'node:test';
import assert from 'node:assert/strict';
import { groupServices, isoDay } from '../src/services/integrationKeys.ts';

test('los servicios salen por área y primero los de consulta', () => {
  const groups = groupServices([
    { service: 'POST /WebSaveDelivery', permission: 'WAREHOUSE_GEN_0004' },
    { service: 'GET /WebQualityRecords', permission: 'OWN' },
    { service: 'GET /WebGetStock', permission: 'WAREHOUSE_GEN_0003' },
    { service: 'GET /WebOther', permission: 'SESSION' },
  ]);
  assert.deepEqual(groups.map((group) => group.label), ['Almacén', 'Calidad', 'Otros']);
  assert.deepEqual(groups[0].items.map((item) => item.value), ['GET /WebGetStock', 'POST /WebSaveDelivery']);
});

test('el día de caducidad es el local', () => assert.equal(isoDay(new Date(2027, 0, 1, 0, 5)), '2027-01-01'));
