import test from "node:test";
import assert from "node:assert/strict";
import { deliveryFabrication } from "../src/services/Ventas/deliveryFabrication.ts";

const finished = { ready: 0, curing: 1, curingLabel: "Retenido por certificados · CP-1", inProduction: 0, orders: [{ code: "OF-000255", status: "FINISHED" }] };

test("PC-2026/0051: la OF terminada y entregada no figura como retenida", () => {
  const shown = deliveryFabrication({ fulfilment: finished, coverage: { retained: 2, uncovered: 2, fromReserved: 0, fromFreeStock: 0 } });
  assert.equal(shown.waiting, 0);
  assert.deepEqual(shown.orders, ["OF-000255 terminada"]);
});

test("sin el origen de lo que se entrega, lo retenido se sigue avisando", () => {
  const shown = deliveryFabrication({ fulfilment: finished });
  assert.equal(shown.waiting, 1);
  assert.equal(shown.waitingLabel, "Retenido por certificados");
});

test("lo que queda en fabricación y lo listo no cambian", () => {
  const shown = deliveryFabrication({ fulfilment: { ready: 2, inProduction: 3, orders: [{ code: "OF-1", status: "CONFIRMED" }] }, coverage: {} });
  assert.equal(shown.ready, 2);
  assert.equal(shown.inProduction, 3);
  assert.equal(deliveryFabrication({ fulfilment: null }), null);
});
