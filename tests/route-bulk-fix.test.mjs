import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bulkPayload, centerOptions, phaseChoices, routePlans, suggested } from '../src/services/Fabricacion/routeBulkFix.ts';

const op = (id, revisionId, phaseId, extra = {}) => ({ id, revisionId, sequence: id * 10, phase: `F${phaseId}`, phaseId, centerName: null, problem: 'Sin centro de trabajo', operators: 1, ...extra });
const route = (revisionId, status = 'ACTIVE') => ({ revisionId, revision: '01', status, processCode: `P${revisionId}`, processDescription: '', productCount: 1, newRevision: status === 'ACTIVE' ? '02' : null, canFix: status !== 'OBSOLETE' });
const preview = {
    routes: [route(1), route(2, 'DRAFT'), route(3, 'OBSOLETE')],
    operations: [op(1, 1, 7), op(2, 1, 8, { operators: 2 }), op(3, 2, 7), op(4, 3, 7)],
    phases: { 7: { allowedCenterIds: [5], preferredCenterId: 5 }, 8: { allowedCenterIds: [5], preferredCenterId: 5 } },
    centers: [{ id: 5, code: 'A', name: 'Torno', external: false, machines: 1, maxOperators: 1 }, { id: 6, code: 'B', name: 'Banco', external: false, machines: 2, maxOperators: 3 }, { id: 9, code: 'C', name: 'Vacío', external: false, machines: 0, maxOperators: null }],
};
const rows = phaseChoices(preview);

test('una decisión por fase distinta; la ruta obsoleta no cuenta', () => {
    assert.deepEqual(rows.map(r => [r.phase, r.count, r.routes, r.operators]), [['F7', 2, 2, 1], ['F8', 1, 1, 2]]);
});
test('no deja elegir centros sin máquinas o sin sitio para los operarios, ni los propone', () => {
    assert.deepEqual(centerOptions(preview, rows[1]).map(o => [o.id, o.disabled]), [[5, true], [6, false], [9, true]]);
    assert.deepEqual(suggested(preview, rows), { [rows[0].key]: 5 });
});
test('solo se envían los procesos con todas sus fases elegidas', () => {
    const half = { [rows[0].key]: 5 };
    assert.deepEqual(routePlans(preview, half).map(r => [r.processCode, r.ready, r.missing]), [['P2', true, 0], ['P1', false, 1], ['P3', false, 0]]);
    assert.deepEqual(bulkPayload(preview, half), { routes: [{ revisionId: 2, centers: { 3: 5 } }] });
    assert.deepEqual(bulkPayload(preview, { ...half, [rows[1].key]: 6 }).routes[0], { revisionId: 1, centers: { 1: 5, 2: 6 } });
});
