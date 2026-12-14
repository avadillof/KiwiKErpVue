import { test } from "node:test";
import assert from "node:assert/strict";
import { customerSummary, day, stamp } from "../src/services/Ventas/trackingPresentation.ts";

// PC-2026/0016: la fecha de entrega es una fecha de calendario. El Front solo la lee como texto, sin pasar por Date ni por zonas horarias.
const line = (committedDate) => ({
  lineId: 1, productCode: "V", productName: "Válvula", ordered: 1, delivered: 0, pending: 1, committedDate, states: [], draftDeliveries: [],
  risks: [], dispatchScheduled: false, manufacturing: null, serials: [], deliveries: [],
});
const order = (committedDate) => ({ code: "PC-2026/0016", committedDate, lines: [line(committedDate)] });

for (const zone of ["Europe/Madrid", "America/Los_Angeles", "Pacific/Auckland"]) {
  test("La fecha de entrega se muestra igual con la zona " + zone, () => {
    const before = process.env.TZ;
    process.env.TZ = zone;
    try {
      assert.equal(day("2026-12-18"), "18/12/2026");
      assert.equal(stamp("2026-12-18"), "18/12/2026");
      assert.match(customerSummary(order("2026-12-18")), /Entrega comprometida para el 18\/12\/2026\./);
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });
}

test("Sin fecha no se inventa un compromiso, ni se confunde con la expedición", () => {
  assert.equal(day(null), "Sin fecha");
  const text = customerSummary(order(null));
  assert.doesNotMatch(text, /comprometida|Fecha acordada/);
  assert.match(text, /expedición aún no está programada/);
});
