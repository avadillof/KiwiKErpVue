import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeCenterProblems } from '../src/services/Fabricacion/routeCenters.ts';
import { draftRows, preselected, publishPayload, repeatedProcess } from '../src/services/Fabricacion/routePublish.ts';

const op = (extra = {}) => ({ id: 1, sequence: 10, phaseCode: 'F', phaseName: 'Fase', setupMinutes: 0, unitMinutes: 5, otherMinutes: 0, noTime: false, centerName: 'Torno', centerProblem: null, operators: 1, after: [], ...extra });
const route = (revisionId, operations, processId = revisionId) => ({ revisionId, revision: '0', processId, processCode: `P${processId}`, processDescription: '', change: null, currentRevision: null, productCount: 1, operations, signature: `s${revisionId}` });
const rows = draftRows({ orderCode: 'OF-1', routes: [{ revisionId: 1, products: ['EJE'] }] }, [route(1, [op()]), route(2, [op({ noTime: true }), op({ centerProblem: 'sin centro de trabajo' })]), route(3, []), route(4, [op()], 9), route(5, [op()], 9)]);

test('solo vienen marcadas las rutas sin avisos', () => {
    assert.deepEqual(rows[1].warnings, ['1 fase sin tiempo', '1 fase sin centro utilizable: no se puede publicar']);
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
test('sin centro utilizable no se publica, aunque se marque', () => {
    assert.equal(rows[1].blocked, true);
    assert.deepEqual(publishPayload([rows[1]]), { routes: [] });
});
test('la regla del centro es la del motor: el externo no necesita máquinas y la opcional solo avisa', () => {
    const centers = [{ pkid: 1, name: 'Torno', activeMachines: 1 }, { pkid: 2, name: 'Vacío', activeMachines: 0 }, { pkid: 3, name: 'Taller externo', external: true, activeMachines: 0 }];
    const step = (sequence, preferredWorkCenterId, optional = false) => ({ sequence, preferredWorkCenterId, optional });
    assert.deepEqual(routeCenterProblems([step(10, 1), step(20, null), step(30, 2), step(40, 3), step(50, 9), step(60, null, true)], centers).map(x => [x.step.sequence, x.problem, x.maybe]),
        [[20, 'Sin centro de trabajo', false], [30, 'El centro no tiene máquinas activas', false], [50, 'Centro inactivo', false], [60, 'Sin centro de trabajo', true]]);
});
