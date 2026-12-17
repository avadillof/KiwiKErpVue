import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const code = ts.transpileModule(readFileSync(new URL("../src/services/Fabricacion/laneRows.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { packRows, ancestorsOf } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
const anc = (pairs) => ancestorsOf(new Map(pairs));

test("ramas paralelas de la misma OF no comparten fila aunque no se solapen", () => {
  // 10 -> 20 y 10 -> 30; en la misma máquina: 10, 20 y 30 una detrás de otra.
  const a = anc([[10, []], [20, [10]], [30, [10]]]);
  const { rows, count } = packRows([
    { id: 10, orderId: 1, a: 0, b: 100 }, { id: 20, orderId: 1, a: 100, b: 200 }, { id: 30, orderId: 1, a: 200, b: 300 },
  ], a);
  assert.equal(rows.get(10), 0);
  assert.equal(rows.get(20), 0);
  assert.equal(rows.get(30), 1);
  assert.equal(count, 2);
});

test("una secuencia (cada fase depende de la anterior) sigue en una sola fila", () => {
  const a = anc([[10, []], [20, [10]], [30, [20]]]);
  const { count } = packRows([
    { id: 10, orderId: 1, a: 0, b: 100 }, { id: 20, orderId: 1, a: 100, b: 200 }, { id: 30, orderId: 1, a: 200, b: 300 },
  ], a);
  assert.equal(count, 1);
});

test("la dependencia indirecta cuenta", () => {
  const a = anc([[10, []], [20, [10]], [30, [20]]]);
  const { count } = packRows([{ id: 10, orderId: 1, a: 0, b: 50 }, { id: 30, orderId: 1, a: 60, b: 90 }], a);
  assert.equal(count, 1);
});

test("OF distintas se reparten sólo por tiempo", () => {
  const a = anc([[1, []], [2, []]]);
  const { count } = packRows([{ id: 1, orderId: 1, a: 0, b: 100 }, { id: 2, orderId: 2, a: 100, b: 200 }], a);
  assert.equal(count, 1);
});

test("las que se solapan siguen en filas distintas", () => {
  const a = anc([[1, []], [2, [1]]]);
  const { rows } = packRows([{ id: 1, orderId: 1, a: 0, b: 100 }, { id: 2, orderId: 1, a: 50, b: 150 }], a);
  assert.notEqual(rows.get(1), rows.get(2));
});

test("un ciclo en los datos no cuelga el cálculo", () => {
  const a = anc([[1, [2]], [2, [1]]]);
  assert.doesNotThrow(() => packRows([{ id: 1, orderId: 1, a: 0, b: 10 }, { id: 2, orderId: 1, a: 20, b: 30 }], a));
});
