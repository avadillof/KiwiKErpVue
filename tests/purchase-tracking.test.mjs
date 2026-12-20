import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const src = fs.readFileSync(new URL("../src/services/Compras/purchaseTracking.ts", import.meta.url), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: "ESNext", target: "ES2020" } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));

const order = (over) => ({ pkid: 1, code: "PP-2026/0001", supplierId: 1, supplierName: "IONOS Cloud S.L.U.", reference: null, situation: "WAITING", daysLate: 0, daysToArrival: null, dueSoon: false, notSent: false, expectedDate: null, lines: [], deliveries: [], ...over });

test("texto de llegada según la situación", () => {
  assert.equal(m.etaText(order({ situation: "LATE", daysLate: 6 })), "6 días de retraso");
  assert.equal(m.etaText(order({ situation: "LATE", daysLate: 1 })), "1 día de retraso");
  assert.equal(m.etaText(order({ daysToArrival: 0 })), "Llega hoy");
  assert.equal(m.etaText(order({ daysToArrival: 3 })), "Llega en 3 días");
  assert.equal(m.etaText(order({ daysToArrival: null })), "Sin fecha de entrega");
  assert.equal(m.etaText(order({ situation: "DRAFT" })), "Sin pedir todavía");
});

test("filtra por tarjeta, proveedor y texto sin tildes", () => {
  const list = [
    order({ pkid: 1, situation: "LATE", lines: [{ productCode: "RAT-MOU", description: "Ratón lógico" }] }),
    order({ pkid: 2, supplierId: 2, supplierName: "Otro", dueSoon: true, deliveries: [{ code: "AL-9", supplierCode: "X" }] }),
    order({ pkid: 3, notSent: true }),
  ];
  assert.deepEqual(m.filterOrders(list, "LATE", null, "").map((o) => o.pkid), [1]);
  assert.deepEqual(m.filterOrders(list, "SOON", null, "").map((o) => o.pkid), [2]);
  assert.deepEqual(m.filterOrders(list, "NOTSENT", null, "").map((o) => o.pkid), [3]);
  assert.deepEqual(m.filterOrders(list, "ALL", 2, "").map((o) => o.pkid), [2]);
  assert.deepEqual(m.filterOrders(list, "ALL", null, "raton logico").map((o) => o.pkid), [1]);
  assert.deepEqual(m.filterOrders(list, "ALL", null, "al-9").map((o) => o.pkid), [2]);
});

test("proveedores únicos y ordenados", () => {
  const opts = m.supplierOptions([order({ supplierId: 2, supplierName: "Zeta" }), order({ supplierId: 1, supplierName: "Alfa" }), order({ supplierId: 2, supplierName: "Zeta" })]);
  assert.deepEqual(opts.map((o) => o.label), ["Alfa", "Zeta"]);
});
