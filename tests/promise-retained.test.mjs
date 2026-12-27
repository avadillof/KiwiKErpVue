import test from "node:test";
import assert from "node:assert/strict";
import { partialOrigin, retainedDate } from "../src/services/Fabricacion/promiseApi.ts";

const held = (x = {}) => ({ type: "INSPECTION", quantity: 22, reserved: false, reasons: ["Falta la inspección"], date: null, conditional: true, ...x });

test("el origen separa stock, fabricado retenido y por fabricar, y suma lo pedido", () => {
  assert.equal(partialOrigin({ stock: 13, make: 87, ifReleased: 22, retained: [held()] }), "13 en stock; 22 ya fabricadas, retenidas; 65 por fabricar");
  assert.equal(partialOrigin({ stock: 0, make: 100, ifReleased: 100, retained: [held({ quantity: 120 })] }), "100 ya fabricadas, retenidas");
  assert.equal(partialOrigin({ stock: 13, make: 87 }), "13 en stock; 87 por fabricar");
});

test("«Todas por fabricar» solo si no hay ninguna unidad retenida, tampoco de otro pedido", () => {
  assert.equal(partialOrigin({ stock: 0, make: 100 }), "Todas por fabricar");
  assert.equal(partialOrigin({ stock: 0, make: 100, ifReleased: 0, retained: [] }), "Todas por fabricar");
  assert.equal(partialOrigin({ stock: 0, make: 100, ifReleased: 0, retained: [held({ reserved: true })] }), "100 por fabricar");
});

test("la fecha de liberación dice de qué depende", () => {
  assert.deepEqual(retainedDate(held()), { text: "Sin fecha", note: null });
  assert.deepEqual(retainedDate(held({ date: "2027-01-10" })), { text: "Podría salir el 10/01/2027", note: "Si Calidad lo aprueba" });
  assert.deepEqual(retainedDate(held({ type: "WAIT", date: "2026-12-28T08:30", conditional: false })), { text: "Disponible el 28/12/2026 08:30", note: null });
  assert.equal(retainedDate(held({ type: "SCRAP" })).text, "No se liberará");
});
