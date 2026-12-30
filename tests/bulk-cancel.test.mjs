import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const code = ts.transpileModule(readFileSync(new URL("../src/services/Fabricacion/bulkCancel.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { cancelSections, excludedKind, workOrderCount } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const order = (pkid, parentId = null) => ({ pkid, code: `OF-${pkid}`, parentId, workOrders: [{}, {}], reservations: [], sales: [] });
const preview = (more = {}) => ({ orders: [], excluded: [], reservations: [], sales: [], children: [], token: null, ...more });
const status = (p, key, removed = 0) => cancelSections(p, removed).find((s) => s.key === key);

test("sin nada afectado, todos los apartados lo dicen y ninguno avisa", () => {
  assert.deepEqual(cancelSections(preview(), 0).map((s) => [s.status, !!s.warn]), [["0 órdenes", false], ["Ninguna", false], ["Sin hijas pendientes", false], ["Nada reservado", false], ["Ninguno", false]]);
});

test("cuenta las que se anulan, las quitadas y sus OT", () => {
  const p = preview({ orders: [order(1), order(2)] });
  assert.equal(status(p, "orders", 1).status, "2 órdenes, 1 quitada");
  assert.equal(workOrderCount(p), 4);
});

test("una hija que sigue adelante avisa; la que va con su madre, no", () => {
  assert.deepEqual([status(preview({ orders: [order(1), order(2, 1)] }), "related")].map((s) => [s.status, s.warn]), [["1 hija va con su madre", false]]);
  assert.equal(status(preview({ orders: [order(1)], children: [{ pkid: 2 }] }), "related").warn, true);
});

test("un pedido con dos líneas es un solo pedido", () => {
  assert.equal(status(preview({ sales: [{ orderCode: "PV-1" }, { orderCode: "PV-1" }] }), "sales").status, "1 pedido");
});

test("un motivo que esta versión no conoce también se enseña", () => {
  assert.equal(excludedKind("OTRO").label, "No se puede");
});
