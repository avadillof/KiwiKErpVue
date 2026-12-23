import { test } from "node:test";
import assert from "node:assert/strict";
import {
  customerSummary,
  deliveryPercent,
  inSituation,
  lineStatus,
  matchingLines,
  phaseBalance,
  productionHeadline,
  qty,
  routeOf,
  stamp,
} from "../src/services/Ventas/trackingPresentation.ts";

const phase = (sequence, operation, state, reportedQuantity = 0) => ({
  sequence,
  operation,
  state,
  plannedQuantity: 5,
  reportedQuantity,
  reasons: [],
  machine: "Máquina interna 7",
});
const phases = [
  phase(30, "Prueba de estanqueidad", "PENDING"),
  phase(10, "Corte", "DONE", 5),
  phase(20, "Montaje", "IN_PROGRESS", 3),
];
const of = { code: "OF-130", status: "CONFIRMED", orderQuantity: 5, assignedQuantity: 5, phases };
const valves = {
  lineId: 1,
  productCode: "VM-50",
  productName: "Válvula de mariposa",
  ordered: 5,
  delivered: 1,
  pending: 4,
  states: [
    { state: "READY", quantity: 1 },
    { state: "IN_PRODUCTION", quantity: 3 },
  ],
  manufacturing: { orders: [of] },
  committedDate: "2026-12-19",
  plannedFinish: "2026-12-17T17:00:00",
  serials: [
    { code: "VM-S01", state: "DELIVERED" },
    { code: "VM-S02", state: "READY" },
  ],
};
const order = {
  code: "PC-101",
  reference: "Álava",
  lines: [valves],
  ordered: 5,
  delivered: 1,
  pending: 4,
  hasReady: true,
  allDelivered: false,
  atRisk: true,
};

test("La barra cuenta solo entregas, aunque haya unidades listas o en taller", () => {
  assert.equal(deliveryPercent(order), 20);
  assert.equal(deliveryPercent({ ...order, delivered: 0 }), 0);
  assert.equal(deliveryPercent({ ...order, ordered: 0 }), 0);
  assert.equal(deliveryPercent({ ...order, delivered: 5 }), 100);
  assert.equal(lineStatus(valves), "1 lista para entregar · 3 en fabricación o por iniciar");
  for (const filter of ["ALL", "OPEN", "RISK", "PRODUCTION", "READY"])
    assert.equal(inSituation(order, filter), true);
  assert.equal(inSituation(order, "DELIVERED"), false);
});

test("Cinco válvulas. Quedan dos partes de montaje y después la prueba, sin sumar operaciones", () => {
  const route = routeOf(of);
  assert.equal(productionHeadline(valves), "Montaje (en curso)");
  assert.deepEqual(
    route.current.map((p) => p.operation),
    ["Montaje"],
  );
  assert.deepEqual(
    route.waiting.map((p) => p.operation),
    ["Prueba de estanqueidad"],
  );
  assert.equal(phaseBalance(route.current[0]), 2);
  assert.equal(phaseBalance(route.done[0]), null);
  assert.equal(phaseBalance({ ...route.current[0], reportedQuantity: null }), null);
  assert.deepEqual(
    of.phases.map((p) => p.sequence),
    [30, 10, 20],
  );
  assert.equal(qty(phaseBalance({ ...route.current[0], reportedQuantity: 4.999999 })), "0,000001");
});

test("Las fases paralelas, bloqueadas o pausadas permanecen visibles. Una cancelada no es trabajo pendiente", () => {
  const batch = {
    ...of,
    phases: [
      ...phases,
      phase(12, "Taladro", "PAUSED"),
      phase(25, "Pulido", "BLOCKED"),
      phase(15, "Limpieza", "CANCELLED"),
    ],
  };
  const route = routeOf(batch);
  assert.deepEqual(
    route.current.map((p) => p.sequence),
    [12, 20, 25],
  );
  assert.deepEqual(
    route.waiting.map((p) => p.sequence),
    [30],
  );
  assert.deepEqual(routeOf({ ...batch, status: "FINISHED" }).current, []);
  assert.deepEqual(routeOf({ ...batch, status: "FINISHED" }).waiting, []);
  assert.deepEqual(routeOf({ ...batch, phases: [] }).current, []);
});

test("Búsqueda por referencia, artículo, OF y serie sin cruzar líneas del mismo producto", () => {
  const other = { ...valves, lineId: 2, serials: undefined, manufacturing: null, states: [] };
  const two = { ...order, lines: [other, valves] };
  assert.deepEqual(matchingLines(two, "alava VALVULA"), two.lines);
  assert.deepEqual(matchingLines(two, "válvulas de mariposa"), two.lines);
  for (const query of ["pc-101 vm-s02", "of-130 mariposa", "VM-S01"])
    assert.deepEqual(matchingLines(two, query), [valves]);
  assert.deepEqual(matchingLines(two, "VM-S05"), []);
});

test("El resumen separa fechas, excluye notas internas y nunca promete expedición por el fin previsto", () => {
  const summary = customerSummary(order);
  assert.match(summary, /Entregadas 1 de 5/);
  assert.match(summary, /Montaje \(en curso\)/);
  assert.match(summary, /Prueba de estanqueidad/);
  assert.match(summary, /Fin previsto de fabricación el 17\/12\/2026/);
  assert.match(summary, /Entrega comprometida para el 19\/12\/2026/);
  assert.match(summary, /expedición aún no está programada/);
  assert.match(summary, /Serie entregada · VM-S01/);
  assert.doesNotMatch(summary, /Máquina interna|VM-S02|OF-130/);
  assert.equal(stamp("fecha inválida"), "—");
});

test("Sin plan o con OF compartida no se atribuyen al cliente las cantidades de toda la OF", () => {
  const shared = { ...of, sharedWithLines: 2, orderQuantity: 100, finishedQuantity: 36 };
  const summary = customerSummary({
    ...order,
    lines: [{ ...valves, plannedFinish: null, manufacturing: { orders: [shared] } }],
  });
  assert.match(summary, /Lote compartido/);
  assert.match(summary, /Sin fecha de fin de fabricación/);
  assert.doesNotMatch(summary, /100|36/);
});

test("Servicio sin albarán y fabricación por lanzar se distinguen de las expediciones", () => {
  const service = {
    productName: "Consultoría",
    ordered: 1,
    delivered: 0,
    pending: 1,
    service: { registered: false, note: "Nota privada" },
    states: [{ state: "SERVICE_PENDING", quantity: 1 }],
  };
  const summary = customerSummary({ ...order, lines: [service] });
  assert.match(summary, /Sin prestación registrada/);
  assert.doesNotMatch(summary, /expedición|fabricación|Nota privada|Entregadas/);
  assert.equal(inSituation({ ...order, lines: [service] }, "PRODUCTION"), false);
  assert.equal(
    inSituation({ ...order, lines: [{ states: [{ state: "PENDING_LAUNCH", quantity: 1 }] }] }, "PRODUCTION"),
    true,
  );
});

test("El resumen incluye todas las series entregadas aun con la línea cerrada y excluye las reservas", () => {
  const served = {
    ...valves,
    ordered: 2,
    delivered: 2,
    pending: 0,
    states: [],
    serials: [
      { code: "SN-101", state: "DELIVERED", deliveryCode: "ALB-01" },
      { code: "SN-102", state: "DELIVERED", deliveryCode: "ALB-02" },
      { code: "SN-103", state: "READY" },
    ],
  };
  const summary = customerSummary({ ...order, lines: [served] });
  assert.match(summary, /Series entregadas · SN-101, SN-102/);
  assert.doesNotMatch(summary, /SN-103|ALB-/);
});

test("Una entrega parcial sin serie confirmada nunca toma la de otra línea o una reserva", () => {
  for (const serials of [
    undefined,
    [],
    [{ code: "RESERVADA", state: "READY" }],
    [{ code: " ", state: "DELIVERED" }],
  ]) {
    const summary = customerSummary({ ...order, lines: [{ ...valves, serials }] });
    assert.match(summary, /Entregadas 1 de 5/);
    assert.doesNotMatch(summary, /Serie entregada|RESERVADA/);
  }
  const summary = customerSummary({ ...order, lines: [{ ...valves, delivered: 0 }] });
  assert.doesNotMatch(summary, /Serie entregada|VM-S01/);
});
