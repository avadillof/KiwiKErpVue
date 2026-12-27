import test from "node:test";
import assert from "node:assert/strict";
import { addFigures, buildTimeline, lineFigures, lineStatus, mrpText, orderSegments } from "../src/services/Ventas/trackingPresentation.ts";

const bal = (x = {}) => ({ made: 1, available: 0, retained: 0, curing: 0, inProduction: 0, toLaunch: 4, reserved: 0, reservedByOthers: 0, retainedReason: null, curingLabel: null, mrpMissing: 4, ...x });
const line = (x = {}) => ({ lineId: 1, productCode: "QA-CERT-F3-FAB-261225", ordered: 18, delivered: 14, pending: 4, states: [], draftDeliveries: [], risks: [], manufacturing: null, balance: bal(), ...x });

test("PC-2026/0051: 18 pedidas, 14 entregadas, 4 pendientes y 1 fabricada que no se suma", () => {
  const f = lineFigures(line());
  assert.equal(f.made, 1);
  assert.equal(f.delivered + f.available + f.retained + f.curing + f.production + f.waiting, 18);
  assert.deepEqual(orderSegments(f).map((s) => [s.label, s.value]), [["Entregadas", 14], ["Pendientes de lanzar o material", 4]]);
});

test("las etiquetas del gráfico son siempre texto, también las retenidas", () => {
  const f = lineFigures(line({ balance: bal({ available: 1, retained: 1, curing: 1, inProduction: 1, toLaunch: 0 }) }));
  const parts = orderSegments(f);
  assert.ok(parts.every((s) => typeof s.label === "string"));
  assert.ok(parts.some((s) => s.label === "Retenidas" && s.value === 1));
  assert.equal(Math.round(parts.reduce((n, s) => n + s.percent, 0)), 100);
  assert.equal(addFigures([f, f]).retained, 2);
});

test("sin las cuentas del Back se reparte con los estados del seguimiento", () => {
  const f = lineFigures(line({ balance: undefined, curing: { label: "Retenido: falta validar X", mandatory: true, availableAt: null }, states: [{ state: "READY", quantity: 1 }, { state: "CURING", quantity: 2 }, { state: "PENDING_LAUNCH", quantity: 1 }] }));
  assert.deepEqual([f.available, f.retained, f.curing, f.waiting], [1, 2, 0, 1]);
});

test("lo previsto por el MRP no se presenta como entregable", () => {
  assert.equal(mrpText(bal()), "El MRP propone fabricar 4.");
  assert.match(mrpText(bal({ mrpMissing: 0 })), /no propone fabricar más.*Todavía no se pueden entregar/);
  assert.match(mrpText(bal({ mrpMissing: 3 })), /propone fabricar 3\. La otra está prevista/);
  assert.match(mrpText(bal({ toLaunch: 0, available: 4 })), /otros pedidos van antes/);
  assert.equal(mrpText(bal({ mrpMissing: null })), "");
  assert.equal(lineStatus(line({ balance: bal({ available: 1, toLaunch: 3 }) })), "1 disponible ahora · 3 pendientes de lanzar o de material");
});

test("una OF terminada lleva su fin real en la línea de tiempo", () => {
  const of = { orderId: 255, code: "OF-000255", status: "FINISHED", assignedQuantity: 1, orderQuantity: 1, sharedWithLines: 0, producedForLine: 1, finishedQuantity: 1, finishedAt: "2026-12-27T13:10:00", plannedFinish: null, forecast: "NONE", phases: [] };
  const step = buildTimeline({ code: "PC-2026/0051" }, line({ manufacturing: { requestedNotLaunched: 0, orders: [of] } })).find((s) => s.key === "offin255");
  assert.deepEqual([step.details, step.date, step.dateKind], [["1 fabricada"], "2026-12-27T13:10:00", "real"]);
});
