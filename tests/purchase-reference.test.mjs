import test from "node:test";
import assert from "node:assert/strict";
import { manufacturingReference, parseManufacturingReference, REFERENCE_MAX } from "../src/services/Compras/purchaseReference.ts";

const orders = (n) => Array.from({ length: n }, (_, i) => `OF-${String(145 + i).padStart(6, "0")}`);

test("guarda todas las órdenes que caben, sin repetir", () => {
  assert.equal(manufacturingReference(["OF-000148", "OF-000149", "OF-000148", " "]), "Fabricación: OF-000148, OF-000149");
  assert.deepEqual(parseManufacturingReference(manufacturingReference(orders(12))), { orders: orders(12), others: [], more: 0 });
});

test("si no caben todas lo dice, sin cortar un código ni pasarse del campo", () => {
  const text = manufacturingReference(orders(30));
  assert.ok(text.length <= REFERENCE_MAX);
  const read = parseManufacturingReference(text);
  assert.ok(read.orders.length >= 11);
  assert.equal(read.orders.length + read.more, 30);
  assert.ok(read.orders.every((code) => /^OF-\d{6}$/.test(code)));
});

test("lo que no son órdenes se deja como texto", () => {
  assert.equal(parseManufacturingReference("Fabricación: Pedido PC-2026/0045"), null);
  assert.equal(parseManufacturingReference("QA-PC-04ENE OF-000142/143/144"), null);
  assert.equal(parseManufacturingReference(null), null);
  assert.deepEqual(parseManufacturingReference("Fabricación: Pedido PC-2026/0045, OF-000150"), { orders: ["OF-000150"], others: ["Pedido PC-2026/0045"], more: 0 });
});
