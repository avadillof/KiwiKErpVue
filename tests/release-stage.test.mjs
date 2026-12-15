import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseStage, lostReservation, otherBlockReasons } from "../src/services/Fabricacion/releaseStage.ts";

const c = (needed, reserved, missing, canReserveNow = 0) => ({ productId: 1, code: "PASTA", needed, reserved, free: 0, canReserveNow, missing });

test("OF-000067: 0 reservadas y faltan 5 → pendiente de material (las 10 previstas no cuentan)", () => {
  assert.equal(releaseStage({ released: false, components: [c("15", "0", "5", "10")] }), "PENDING_MATERIAL");
});
test("Todo el material libre pero sin reservar → disponible sin reservar", () => {
  assert.equal(releaseStage({ released: false, components: [c("15", "0", "0", "15")] }), "AVAILABLE");
});
test("Todo reservado y sin liberar → reservada sin liberar", () => {
  assert.equal(releaseStage({ released: false, components: [c("15", "15", "0")] }), "RESERVED");
});
test("Liberada → liberada, aunque falte algo (se avisa aparte)", () => {
  assert.equal(releaseStage({ released: true, components: [c("15", "10", "5")] }), "RELEASED");
  assert.equal(lostReservation({ released: true, releaseRequired: true, startBlock: "La OF ha perdido material reservado" }), "La OF ha perdido material reservado");
  assert.equal(lostReservation({ released: true, releaseRequired: true, startBlock: null }), null);
});
test("Sin componentes por reservar → reservada (nada que reservar)", () => {
  assert.equal(releaseStage({ released: false, components: [] }), "RESERVED");
});
test("El motivo de liberación no se repite en la lista de bloqueos", () => {
  assert.deepEqual(otherBlockReasons(["A", "B"], "B"), ["A"]);
  assert.deepEqual(otherBlockReasons(["A"], null), ["A"]);
});
