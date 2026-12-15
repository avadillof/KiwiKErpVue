import { test } from "node:test";
import assert from "node:assert/strict";
import { invoiceLineIssue } from "../src/services/Ventas/invoiceQuantity.ts";

test("con 2 pendientes, 3 se rechaza con el máximo real", () => {
  assert.equal(invoiceLineIssue(3, 2, true), "Máximo facturable: 2");
});
test("2 sobre 1 pendiente (albarán con borrador activo)", () => {
  assert.equal(invoiceLineIssue(2, 1, true), "Máximo facturable: 1");
});
test("igual al pendiente y vacío/0 son válidos", () => {
  assert.equal(invoiceLineIssue(2, 2, true), null);
  assert.equal(invoiceLineIssue(null, 2, true), null);
  assert.equal(invoiceLineIssue(0, 2, false), null);
});
test("decimales en artículo de serie no se redondean: se avisan", () => {
  assert.ok(invoiceLineIssue(1.5, 2, true));
  assert.equal(invoiceLineIssue(1.5, 2, false), null);
});
