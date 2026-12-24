import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, free, obstacles, route, standingPoint } from '../src/libs/warehouse/warehousePlan.ts';

const loc = (id, code, parentId = null, type = 'STORAGE') => ({ id, code, name: code, parentId, type });
const stock = (locationId, n = 1) => Array.from({ length: n }, (_, i) => ({ locationId, productId: i + 1, code: `P${i}`, description: '', physical: 1, reserved: 0 }));
const at = (plan, id) => plan.cells.find(c => c.id === id);
const overlap = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.01 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 0.01;
function check(plan, locations) {
    const leaves = locations.filter(l => !locations.some(x => x.parentId === l.id));
    assert.deepEqual(leaves.filter(l => !at(plan, l.id)), [], 'todas las ubicaciones finales tienen sitio');
    for (const list of [plan.zones, plan.racks]) list.forEach((a, i) => list.slice(i + 1).forEach(b => assert.ok(!overlap(a, b), `${a.label ?? a.code} pisa a ${b.label ?? b.code}`)));
    for (const c of plan.cells) {
        const z = plan.zones.find(x => x.id === c.zoneId);
        assert.ok(Math.abs(c.x - z.x) + c.w / 2 <= z.w / 2 + 0.01 && Math.abs(c.z - z.z) + c.d / 2 <= z.d / 2 + 0.01, `${c.code} se sale de su zona`);
        if (c.rack !== null) assert.ok(plan.racks[c.rack], 'estantería conocida');
    }
}
/** Zona con pasillos, columnas y niveles escritos en el código, más recepción y expedición. */
const big = [loc(1, 'ALM'), loc(2, 'REC', null, 'RECEIVING'), loc(3, 'EXP', null, 'SHIPPING')];
let id = 10;
for (const a of 'ABCD') for (let c = 1; c <= 9; c++) for (let n = 1; n <= 4; n++) big.push(loc(id++, `${a}-${String(c).padStart(2, '0')}-${n}`, 1));

test('el código dice la estantería, la columna y el nivel', () => {
    const plan = buildPlan(big, []);
    check(plan, big);
    assert.equal(plan.racks.length, 4);
    assert.ok(plan.racks.every(r => r.bays === 9 && r.levels === 4));
    const [a, up, next] = ['A-01-1', 'A-01-2', 'A-02-1'].map(c => plan.cells.find(x => x.code === c));
    assert.ok(up.y > a.y && up.x === a.x && next.x > a.x && next.y === a.y);
});
test('la jerarquía manda cuando hay estantería, columna y hueco', () => {
    const list = [loc(1, 'Z'), loc(2, 'E1', 1), loc(3, 'E1C1', 2), loc(4, 'E1C2', 2), loc(5, 'H1', 3), loc(6, 'H2', 3), loc(7, 'H3', 4)];
    const plan = buildPlan(list, []);
    check(plan, list);
    assert.equal(plan.racks.length, 1);
    assert.ok(at(plan, 6).y > at(plan, 5).y && at(plan, 7).x > at(plan, 5).x);
});
test('un almacén con una sola ubicación crece con lo que guarda', () => {
    const list = [loc(1, 'STOCK')];
    const few = buildPlan(list, stock(1, 3)), many = buildPlan(list, stock(1, 60));
    check(few, list); check(many, list);
    assert.equal(few.racks[0].bays, 1);
    assert.equal(many.racks[0].bays, 4);
    assert.ok(at(many, 1).slots.length >= 60);
});
test('lo guardado en una zona sin decir la posición también se ve', () => {
    const list = [loc(1, 'ALM'), loc(2, 'A1', 1), loc(3, 'A2', 1)];
    assert.equal(at(buildPlan(list, []), 1), undefined);
    const plan = buildPlan(list, stock(1, 2));
    check(plan, list);
    assert.equal(at(plan, 1).rack, null);
});
test('códigos sin orden, padres que faltan o en círculo, y sin ubicaciones', () => {
    const list = [loc(1, 'Taller viejo'), loc(2, 'X', 99), loc(3, 'C', 4), loc(4, 'D', 3), loc(5, 'Rincón 3', 1), loc(6, 'Mesa', 1, 'QUALITY')];
    const plan = buildPlan(list, []);
    for (const i of [2, 5, 6]) assert.ok(at(plan, i));
    assert.ok(at(plan, 3) || at(plan, 4));
    assert.deepEqual(buildPlan([], []).cells, []);
});
test('se llega andando a cualquier ubicación sin atravesar estanterías', () => {
    const rows = big.flatMap(l => stock(l.id, 3)), plan = buildPlan(big, rows), blocked = obstacles(plan, i => rows.filter(r => r.locationId === i).length);
    assert.ok(free(plan, blocked, plan.door.x, plan.door.z), 'la puerta está libre');
    for (const c of plan.cells) {
        const goal = standingPoint(c), path = route(plan, blocked, plan.door, goal);
        assert.ok(path.length >= 2, `sin camino a ${c.code}`);
        assert.ok(free(plan, blocked, goal.x, goal.z), `sin sitio delante de ${c.code}`);
        path.slice(1).forEach((b, i) => { const a = path[i]; for (let t = 0.1; t < 1; t += 0.1) assert.ok(free(plan, blocked, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t), `atraviesa algo camino de ${c.code}`); });
    }
});
