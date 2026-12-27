import test from "node:test";
import assert from "node:assert/strict";
import { MOVEMENT_TYPES, manualMovementTypes } from "../src/services/Almacen/manualMovements.ts";

const types = (...codes) => manualMovementTypes((code) => codes.includes(code)).map((t) => t.value);
const AUTOMATIC = ["PURCHASE_RECEIPT", "PRODUCTION_OUTPUT", "PRODUCTION_CONSUMPTION", "SALES_DELIVERY"];

test("ni con todos los permisos se ofrecen los movimientos automáticos", () => {
  const all = manualMovementTypes(() => true).map((t) => t.value);
  assert.deepEqual(all, ["OPENING", "RETURN", "TRANSFER", "ISSUE", "ADJUSTMENT_IN", "ADJUSTMENT_OUT"]);
  for (const type of AUTOMATIC) assert.ok(MOVEMENT_TYPES.some((t) => t.value === type), "el historial sigue mostrando su nombre");
});

test("cada permiso ofrece su clase, y sin el general ninguna", () => {
  assert.deepEqual(types("WAREHOUSE_GEN_0004", "WAREHOUSE_GEN_0007"), ["RETURN"]);
  assert.deepEqual(types("WAREHOUSE_GEN_0004", "WAREHOUSE_GEN_0008"), ["ISSUE"]);
  assert.deepEqual(types("WAREHOUSE_GEN_0004", "WAREHOUSE_GEN_0009"), ["TRANSFER"]);
  assert.deepEqual(types("WAREHOUSE_GEN_0004", "WAREHOUSE_GEN_0010"), ["OPENING", "ADJUSTMENT_IN", "ADJUSTMENT_OUT"]);
  assert.deepEqual(types("WAREHOUSE_GEN_0007", "WAREHOUSE_GEN_0008", "WAREHOUSE_GEN_0010"), []);
});
