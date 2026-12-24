import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftRows, preselected, publishPayload, repeatedProcess } from '../src/services/Fabricacion/routePublish.ts';

const op = (extra = {}) => ({ id: 1, sequence: 10, phaseCode: 'F', phaseName: 'Fase', setupMinutes: 0, unitMinutes: 5, otherMinutes: 0, noTime: false, centerName: 'Torno', centerProblem: null, operators: 1, after: [], ...extra });
const route = (revisionId, operations, processId = revisionId) => ({ revisionId, revision: '0', processId, processCode: `P${processId}`, processDescription: '', change: null, currentRevision: null, productCount: 1, operations, signature: `s${revisionId}` });
const rows = draftRows({ orderCode: 'OF-1', routes: [{ revisionId: 1, products: ['EJE'] }] }, [route(1, [op()]), route(2, [op({ noTime: true }), op({ centerProblem: 'sin centro de trabajo' })]), route(3, []), route(4, [op()], 9), route(5, [op()], 9)]);

test('solo vienen marcadas las rutas sin avisos', () => {
    assert.deepEqual(rows[1].warnings, ['1 fase sin tiempo', '1 fase sin centro utilizable']);
    assert.deepEqual(preselected(rows).map(r => r.revisionId), [1]);
    assert.deepEqual(rows[0].products, ['EJE']);
});
test('se envía la firma de lo revisado y nunca una ruta sin fases', () => {
    assert.deepEqual(publishPayload([rows[0], rows[2]]), { routes: [{ revisionId: 1, signature: 's1' }] });
});
test('detecta dos borradores del mismo proceso', () => {
    assert.equal(repeatedProcess([rows[0], rows[3], rows[4]]), 'P9');
    assert.equal(repeatedProcess([rows[0], rows[3]]), '');
});
