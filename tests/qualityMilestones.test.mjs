import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent('export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(s.startsWith("."))return n(s+".ts",c);throw e}}'));
const { blockingMilestone, milestoneDate, milestoneEffect, stackMarks } = await import("../src/services/Fabricacion/qualityMilestones.ts");
const { promiseInspections, promiseVerdict } = await import("../src/services/Fabricacion/promiseApi.ts");

const ot = (id) => ({ id, code: `OT-1-${id}`, operation: "Montar" });
const m = (o) => ({ id: 1, orderId: 1, name: "TPI", mode: "HOLD", milestone: "PLANNED", at: null, estimated: true, why: null, waiting: [ot(30)], free: [ot(20)], ...o });

test("la fecha distingue espera estimada, resolución real y falta de previsión", () => {
  assert.equal(milestoneDate(m({ at: "2027-01-03T23:59:00" })), "Prevista el 03/01/2027");
  assert.equal(milestoneDate(m({ milestone: "OK", at: "2026-12-25T10:00:00", estimated: false })), "Resuelta el 25/12/2026");
  assert.equal(milestoneDate(m({ milestone: "UNPLANNED" })), "Sin previsión");
});
test("dice qué espera y qué sigue; la documental no retiene la fabricación", () => {
  assert.deepEqual(milestoneEffect(m({})), ["Esperan: OT-1-30 Montar.", "Pueden seguir: OT-1-20 Montar."]);
  assert.match(milestoneEffect(m({ mode: "DOCUMENT", waiting: [] }))[0], /No retiene la fabricación/);
  assert.deepEqual(milestoneEffect(m({ milestone: "OK" })), []);
});
test("solo da acceso desde la OT que espera a una inspección sin previsión", () => {
  assert.equal(blockingMilestone(30, [m({ milestone: "NOK" })])?.name, "TPI");
  assert.equal(blockingMilestone(20, [m({ milestone: "NOK" })]), undefined);
  assert.equal(blockingMilestone(30, [m({ at: "2027-01-03T23:59:00" })]), undefined);
  assert.equal(blockingMilestone(30, [m({ milestone: "WAIVED" })]), undefined);
});
test("los rótulos que se pisan van en líneas distintas y al borde se dibujan hacia la izquierda", () => {
  const { items } = stackMarks([{ x: 100, m: m({ id: 1 }) }, { x: 150, m: m({ id: 2 }) }, { x: 500, m: m({ id: 3 }) }, { x: 980, m: m({ id: 4 }) }], 1000);
  assert.deepEqual(items.map((i) => [i.level, i.left]), [[0, false], [1, false], [0, false], [0, true]]);
});
test("nunca «Llegamos» si la fecha depende de Calidad o de materiales", () => {
  assert.equal(promiseVerdict({ meetsTarget: true }).text, "Llegamos");
  assert.equal(promiseVerdict({ meetsTarget: true, meetsMargin: true }).text, "Llegamos");
  assert.equal(promiseVerdict({ meetsTarget: true, meetsMargin: false }).tone, "is-conditional");
  assert.equal(promiseVerdict({ meetsTarget: true, conditions: ["TPI"] }).tone, "is-conditional");
  assert.equal(promiseVerdict({ meetsTarget: true, conditions: [] }, "UNKNOWN").text, "No se puede asegurar");
  assert.equal(promiseVerdict({ meetsTarget: true, meetsMargin: true }, "UNKNOWN").tone, "is-conditional");
  assert.equal(promiseVerdict({ meetsTarget: false }, "UNKNOWN").text, "No llegamos");
  assert.equal(promiseVerdict({ meetsTarget: true, meetsMargin: true }, "EXPECTED").text, "Llegamos si el material llega a tiempo");
  assert.equal(promiseVerdict({ meetsTarget: false, conditions: ["TPI"] }).text, "No llegamos");
  assert.equal(promiseInspections([{ productCode: "A", inspections: [{ controlId: 1 }] }, { productCode: "A", inspections: [{ controlId: 1 }] }]).length, 1);
});
