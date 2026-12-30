import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const code = ts.transpileModule(readFileSync(new URL("../src/services/Calidad/testMoments.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const point = (name, moment = null, more = {}) => ({ name, kind: "NUMBER", unit: "bar", min: 24, max: 26, target: null, moment, ...more });
const config = (more = {}) => ({ points: [point("Inicial"), point("Media"), point("Final")], instruments: [{ name: "Manómetro", required: true, moment: null }], evidences: [], conditions: [], needsFile: true, needsInstrument: false, ...more });

test("un ensayo de los de siempre no tiene momentos ni se queja", () => {
  assert.equal(m.byMoments(config()), false);
  assert.equal(m.momentsProblem(config()), "");
});

test("al repartirlo, la primera va al empezar y la última al terminar; al deshacerlo no queda nada", () => {
  const c = config();
  m.setMoments(c, true);
  assert.deepEqual(c.points.map((p) => p.moment), ["START", "DURING", "END"]);
  assert.equal(c.needsFile, false);
  assert.equal(m.momentsProblem(c), "");
  c.conditions.push({ kind: "WAIT", limit: 10 });
  m.setMoments(c, false);
  assert.equal(m.byMoments(c), false);
  assert.deepEqual(c.conditions, []);
});

test("quitar una medida no cambia de qué medidas habla una condición", () => {
  const c = config({ conditions: [{ kind: "DROP", from: 1, to: 3, limit: 0.5 }, { kind: "DROP", from: 2, to: 3, limit: 1 }, { kind: "WAIT", from: null, to: null, limit: 30 }] });
  m.removePoint(c, 1);
  assert.deepEqual(c.conditions.map((k) => [k.kind, k.from, k.to]), [["DROP", 1, 2], ["WAIT", null, null]]);
});

test("dice qué falta por configurar", () => {
  const c = config();
  m.setMoments(c, true);
  c.points[1].moment = null;
  assert.match(m.momentsProblem(c), /qué momento/);
  c.points[1].moment = "END";
  c.evidences = [{ name: "Foto", required: false, moment: "DURING" }];
  assert.match(m.momentsProblem(c), /«Durante»/);
  c.evidences = [];
  c.conditions = [{ kind: "DROP", from: 3, to: 1, limit: 1 }];
  assert.match(m.momentsProblem(c), /posterior/);
});

test("solo se pide lo que falta del momento", () => {
  const c = { ...config({ points: [point("A", "START", { position: 1 }), point("B", "DURING", { position: 2 }), point("C", "DURING", { position: 3 })], evidences: [{ name: "Foto", required: true, moment: "DURING" }] }) };
  const running = { values: [{ position: 1 }, { position: 2 }], moments: [{ id: 7, moment: "DURING" }], files: [{ evidence: "Foto", momentId: 7 }] };
  const need = m.asked(c, "DURING", running);
  assert.deepEqual([need.points.map((p) => p.name), need.evidences], [["C"], []]);
});

test("avisa de lo que está fuera, con los límites dentro", () => {
  assert.equal(m.fails(point("x"), { number: 24, check: null }), false);
  assert.equal(m.fails(point("x"), { number: 23.9, check: null }), true);
  assert.equal(m.fails(point("x", null, { min: null, max: null }), { number: 5, check: false }), true);
  assert.equal(m.waitText(61), "2 min");
});
