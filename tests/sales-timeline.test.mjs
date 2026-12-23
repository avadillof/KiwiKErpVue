import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTimeline, dateLabel } from "../src/services/Ventas/trackingPresentation.ts";

const order = { code: "PV-1", reference: "R-9", createdAt: "2026-12-01 09:00:00" };
const ph = (pkid, sequence, operation, state, extra = {}) => ({
  pkid, sequence, operation, state, reasons: [], waitsForPreviousPhase: false, workCenter: "Mecanizado", machine: null,
  plannedStart: null, plannedEnd: null, startedAt: null, finishedAt: null, plannedQuantity: 2, reportedQuantity: null, ...extra,
});
const of = (phases, extra = {}) => ({
  orderId: 7, code: "OF-7", status: "CONFIRMED", assignedQuantity: 2, orderQuantity: 2, sharedWithLines: 0, finishedQuantity: null,
  plannedFinish: null, forecast: "OK", phases, ...extra,
});
const line = (extra = {}) => ({
  lineId: 1, productCode: "V", productName: "Válvula", ordered: 2, delivered: 0, pending: 2, committedDate: "2026-12-20", states: [],
  draftDeliveries: [], risks: [], dispatchScheduled: false, manufacturing: null, serials: [], deliveries: [], ...extra,
});

test("Va del pedido a la entrega, pasando por la OF y sus fases en orden", () => {
  const l = line({
    manufacturing: { requestedNotLaunched: 0, orders: [of([ph(2, 20, "Montaje", "IN_PROGRESS", { startedAt: "2026-12-05 08:00:00" }), ph(1, 10, "Corte", "DONE", { finishedAt: "2026-12-04 10:00:00" })])] },
  });
  const keys = buildTimeline(order, l).map((s) => s.key);
  assert.deepEqual(keys, ["order", "of7", "ph1", "ph2", "pending"]);
});

test("Lo real y lo previsto no se confunden: una fase pendiente solo tiene fecha prevista", () => {
  const l = line({ manufacturing: { requestedNotLaunched: 0, orders: [of([ph(1, 10, "Corte", "DONE", { finishedAt: "2026-12-04 10:00:00" }), ph(2, 20, "Montaje", "PENDING", { plannedStart: "2026-12-06 09:00:00" })])] } });
  const steps = buildTimeline(order, l);
  assert.equal(steps.find((s) => s.key === "ph1").dateKind, "real");
  assert.equal(steps.find((s) => s.key === "ph2").dateKind, "planned");
  assert.match(dateLabel(steps.find((s) => s.key === "ph2")), /^Previsto /);
  assert.equal(dateLabel({ date: null, dateKind: "planned" }), "Sin fecha prevista");
});

test("Cada albarán lleva sus series y su OF de origen, sin cruzar entregas", () => {
  const l = line({
    delivered: 2, pending: 0,
    manufacturing: { requestedNotLaunched: 0, orders: [of([], { status: "FINISHED" })] },
    deliveries: [{ code: "ALB-1", date: "2026-12-10 12:00:00", quantity: 1 }, { code: "ALB-2", date: "2026-12-12 12:00:00", quantity: 1 }],
    serials: [
      { code: "S-001", state: "DELIVERED", orderId: 7, deliveryCode: "ALB-1" },
      { code: "S-002", state: "DELIVERED", orderId: null, deliveryCode: "ALB-2" },
    ],
  });
  const steps = buildTimeline(order, l);
  const a1 = steps.find((s) => s.key === "dlALB-1");
  const a2 = steps.find((s) => s.key === "dlALB-2");
  assert.deepEqual(a1.serials, [{ code: "S-001", note: "Fabricada en OF-7" }]);
  assert.deepEqual(a2.serials, [{ code: "S-002", note: "" }]);
  assert.ok(!steps.some((s) => s.key === "pending"));
});

test("Listo para entregar muestra sus series sin presentarlas como entregadas", () => {
  const l = line({ states: [{ state: "READY", quantity: 1 }], serials: [{ code: "S-9", state: "READY", orderId: 7, deliveryCode: null, readyAt: "2026-12-08 10:00:00" }], manufacturing: { requestedNotLaunched: 0, orders: [of([], { status: "FINISHED" })] } });
  const steps = buildTimeline(order, l);
  const ready = steps.find((s) => s.key === "ready");
  assert.equal(ready.serials[0].code, "S-9");
  assert.equal(ready.state, "current");
  assert.ok(!steps.some((s) => s.key.startsWith("dl")));
});

test("Una fase bloqueada se ve en rojo con su motivo y el pedido vencido avisa", () => {
  const l = line({ risks: ["PAST_DUE"], manufacturing: { requestedNotLaunched: 0, orders: [of([ph(1, 10, "Corte", "BLOCKED", { reasons: ["falta PASTA"] })])] } });
  const steps = buildTimeline(order, l);
  assert.equal(steps.find((s) => s.key === "ph1").state, "alert");
  assert.deepEqual(steps.find((s) => s.key === "ph1").warnings, ["falta PASTA"]);
  assert.equal(steps.find((s) => s.key === "pending").state, "alert");
});

test("Pendiente de lanzar y backend antiguo sin albaranes: entrega agrupada sin inventar fecha", () => {
  const l = line({ delivered: 1, pending: 1, states: [{ state: "PENDING_LAUNCH", quantity: 1 }], deliveries: undefined, serials: [{ code: "S-1", state: "DELIVERED", orderId: null, deliveryCode: "ALB-5" }] });
  const steps = buildTimeline({ ...order, createdAt: null }, l);
  assert.equal(steps[0].date, null);
  assert.ok(steps.some((s) => s.key === "launch" && s.state === "todo"));
  const d = steps.find((s) => s.key === "dl");
  assert.equal(d.date, null);
  assert.equal(d.serials[0].note, "Albarán ALB-5");
});

test("Cada serie explica su origen: fabricada en una OF o del stock de Almacén", () => {
  const l = line({
    delivered: 2, pending: 0,
    deliveries: [{ code: "ALB-1", date: "2026-12-10 12:00:00", quantity: 2 }],
    serials: [
      { code: "S-1", state: "DELIVERED", orderId: 7, deliveryCode: "ALB-1", origin: { kind: "MANUFACTURING", label: "Fabricada en OF-7" } },
      { code: "S-2", state: "DELIVERED", orderId: null, deliveryCode: "ALB-1", origin: { kind: "STOCK", label: "Del stock de Almacén · entrada manual" } },
    ],
  });
  const a = buildTimeline(order, l).find((s) => s.key === "dlALB-1");
  assert.deepEqual(a.serials.map((x) => x.note), ["Fabricada en OF-7", "Del stock de Almacén · entrada manual"]);
});

test("Lo fabricado que sigue curando no se presenta como listo para entregar", () => {
  const l = line({
    states: [{ state: "READY", quantity: 1 }, { state: "CURING", quantity: 2 }],
    curing: { mandatory: true, availableAt: "2026-12-08T21:28", label: "En espera obligatoria" },
    serials: [{ code: "S-9", state: "READY", orderId: 7, deliveryCode: null }, { code: "S-10", state: "CURING", orderId: 7, deliveryCode: null }],
  });
  const steps = buildTimeline(order, l);
  const curing = steps.find((s) => s.key === "curing");
  assert.deepEqual([curing.title, curing.date, curing.dateKind, curing.serials.map((s) => s.code)], ["Fabricado, pendiente de curado", "2026-12-08T21:28", "planned", ["S-10"]]);
  assert.deepEqual(steps.find((s) => s.key === "ready").serials.map((s) => s.code), ["S-9"]);
});

test("Una espera no obligatoria solo avisa: sigue listo para entregar", () => {
  const l = line({ states: [{ state: "READY", quantity: 1 }], curing: { mandatory: false, availableAt: "2026-12-08T21:28", label: "Espera no obligatoria hasta el 08/12 a las 21:28" } });
  const steps = buildTimeline(order, l);
  assert.ok(!steps.some((s) => s.key === "curing"));
  assert.match(steps.find((s) => s.key === "ready").warnings[0], /no obligatoria/);
});
