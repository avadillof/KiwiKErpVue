import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve: (s, c, next) => next(/^\.\.?\//.test(s) && !/\.[a-z]+$/.test(s) ? `${s}.ts` : s, c) });
const { blockGroups, deliveryScale, headline, loadGrid, rhythm } = await import("../src/services/Fabricacion/workshopVisuals.ts");

const blocked = (...kinds) => kinds.map((kind) => ({ kind }));
const delivery = (orderCode, targetDate, finish) => ({ orderCode, targetDate, finish, margin: finish ? (Date.parse(targetDate) - Date.parse(finish.slice(0, 10))) / 86400000 : null });
const view = (extra) => ({ jobs: [{}], blocked: [], deliveries: [], ...extra });

test("esperar el turno no es un problema: lo que pide actuar va primero", () => {
  const groups = blockGroups(blocked("Fase previa", "Fase previa", "Fase previa", "Material", "OF hija", "OF hija"));
  assert.deepEqual(groups.map((g) => [g.kind, g.action, g.percent]), [["Material", true, 33], ["Fase previa", false, 100], ["OF hija", false, 67]]);
});
test("el titular: rojo por entregas o sitio, ámbar por material o liberación, verde si solo queda esperar", () => {
  assert.equal(headline(view({ deliveries: [delivery("A", "2026-12-24", "2026-12-26T09:00")] }), 0).tone, "bad");
  assert.deepEqual(headline(view({ deliveries: [delivery("A", "2026-12-24", null)], blocked: blocked("Material") }), 0).facts, ["1 orden con fecha objetivo no tiene fin previsto", "1 fase sin material"]);
  assert.equal(headline(view({}), 2).tone, "bad");
  assert.equal(headline(view({ blocked: blocked("Liberación", "Liberación") }), 0).tone, "warn");
  assert.equal(headline(view({ blocked: blocked("Fase previa", "Espera", "OF hija") }), 0).tone, "ok");
  assert.equal(headline(view({ jobs: [] }), 0).title, "No hay trabajo abierto en el taller");
});
test("la carga va por máquina y día, sin los días en que nadie trabaja", () => {
  const machine = (id, days) => ({ id, label: `M${id}`, windows: days.map((d) => [`2026-12-${d}T08:00`, `2026-12-${d}T12:00`]) });
  const job = { machineId: 2, operatorIds: [], start: "2026-12-24T08:00", end: "2026-12-24T10:00" };
  const grid = loadGrid({ now: "2026-12-23T07:00", capacityMachines: [machine(1, [23, 24, 28]), machine(2, [24, 28])] }, [job]);
  assert.deepEqual(grid.dates, ["2026-12-23", "2026-12-24", "2026-12-28"]);
  assert.deepEqual(grid.rows.map((r) => [r.label, r.percent, r.cells.map((c) => c.percent)]), [["M2", 25, [null, 50, 0]], ["M1", 0, [0, 0, 0]]]);
});
test("el ritmo no baja la media por hoy ni por los días cerrados", () => {
  const at = (d, n) => Array.from({ length: n }, () => ({ finishedAt: `2026-12-${d}T10:00` }));
  const { points, average } = rhythm([...at(21, 10), ...at(22, 20), ...at(23, 1)], "2026-12-23");
  assert.equal(points.length, 14);
  assert.equal(points[13].count, 1);
  assert.equal(average, 15);
});
test("las entregas comparten escala y empiezan por la más ajustada", () => {
  const scale = deliveryScale([delivery("A", "2027-01-02", "2026-12-24T09:00"), delivery("B", "2026-12-28", "2026-12-30T09:00"), delivery("C", "2026-12-30", null)], "2026-12-23");
  assert.deepEqual(scale.rows.map((r) => r.orderCode), ["C", "B", "A"]);
  assert.equal(scale.today, 0);
  assert.equal(scale.rows[1].target, 50);
  assert.equal(scale.rows[1].end, 70);
  assert.equal(scale.rows[0].end, null);
});
