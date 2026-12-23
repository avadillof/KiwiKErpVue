import test from "node:test";
import assert from "node:assert/strict";
import { axisOf, buildLanes, collapseLabel, daySpans, hours, kindOf, limitingWait, ORDER_COLORS, orderColor, orderColors, sequencerWaits, tickStep, waitAfter, weekLoad } from "../src/services/Fabricacion/planTimeline.ts";

const dayLanes = (rows, date, operators) => buildLanes(rows, [date], "operators", { operators, machines: new Map() });
const row = (pkid, ops, start, end, extra = {}) => ({ pkid, code: `OT-${pkid}`, orderId: 1, orderCode: "OF-1", operation: "x", operatorIds: ops, status: "PENDING", start, end, ...extra });

test("el Secuenciador recorta, deduplica y apila esperas del proceso", () => {
  const time = (hhmm) => `2026-12-22T${hhmm}:00Z`;
  const finishedWait = { code: "OT-1", operation: "Curado", end: time("08:49"), readyAt: time("09:14") };
  const rows = [
    row(2, [1], time("08:58"), time("09:03"), { readyAt: time("09:18"), finishedWait }),
    row(3, [1], time("09:22"), time("09:25"), { finishedWait }),
    row(4, [1], time("09:25"), time("09:27"), { readyAt: time("09:32") }),
  ];
  const { waits, levels } = sequencerWaits(rows, Date.parse(time("09:00")), Date.parse(time("09:16")), Date.parse);
  assert.equal(levels, 2);
  assert.deepEqual(waits.map(({ row, from, to, minutes, level }) => [row.code, from, to, minutes, level]), [
    ["OT-1", Date.parse(time("09:00")), Date.parse(time("09:14")), 25, 0],
    ["OT-2", Date.parse(time("09:03")), Date.parse(time("09:16")), 15, 1],
  ]);
});

test("recorta los tramos al día y descarta los hitos sin duración", () => {
  assert.deepEqual(daySpans(row(1, [1], "2026-12-21T18:41", "2026-12-22T07:17"), "2026-12-22"), [[0, 437]]);
  assert.deepEqual(daySpans(row(2, [1], "2026-12-22T07:00", "2026-12-22T07:00"), "2026-12-22"), []);
  assert.deepEqual(daySpans(row(3, [1], "2026-12-22T07:00", "2026-12-22T10:00", { segments: [["2026-12-22T07:00", "2026-12-22T07:10"], ["2026-12-22T09:00", "2026-12-22T09:20"]] }), "2026-12-22"), [[420, 430], [540, 560]]);
});

test("clasifica en curso, asignada y propuesta", () => {
  assert.equal(kindOf(row(1, [1], null, null, { status: "IN_PROGRESS" })), "running");
  assert.equal(kindOf(row(1, [1], null, null, { publishedAt: "2026-12-21T10:00" })), "assigned");
  assert.equal(kindOf(row(1, [1], null, null)), "proposal");
});

test("marca como conflicto lo que se pisa en el mismo operario y suma sus minutos", () => {
  const rows = [row(1, [7], "2026-12-22T08:00", "2026-12-22T09:00"), row(2, [7], "2026-12-22T08:30", "2026-12-22T09:30"), row(3, [8], "2026-12-22T08:00", "2026-12-22T09:00")];
  const lanes = dayLanes(rows, "2026-12-22", new Map([[7, "Ana"], [8, "Blas"]]));
  assert.equal(lanes.length, 2);
  assert.equal(lanes[0].minutes, 120);
  assert.deepEqual(lanes[0].bars.map((b) => b.conflict), [true, true]);
  assert.deepEqual(lanes[1].bars.map((b) => b.conflict), [false]);
});

test("una fase sin operario va a la fila 0, al final", () => {
  const lanes = dayLanes([row(1, [], "2026-12-22T08:00", "2026-12-22T09:00"), row(2, [3], "2026-12-22T08:00", "2026-12-22T09:00")], "2026-12-22", new Map([[3, "Ana"]]));
  assert.deepEqual(lanes.map((l) => l.id), [3, 0]);
});

test("el eje cubre el trabajo con horas enteras y como mínimo de 07:00 a 15:00", () => {
  assert.deepEqual(axisOf([]), { from: 420, to: 900 });
  const lanes = dayLanes([row(1, [1], "2026-12-22T06:20", "2026-12-22T16:10")], "2026-12-22", new Map());
  assert.deepEqual(axisOf(lanes), { from: 360, to: 1020 });
});

test("la carga semanal suma los minutos de cada operario por día", () => {
  const rows = [row(1, [1], "2026-12-22T08:00", "2026-12-22T09:00"), row(2, [1], "2026-12-23T08:00", "2026-12-23T08:30")];
  const load = weekLoad(rows, ["2026-12-22", "2026-12-23", "2026-12-24"]);
  assert.equal(load.get(1).get("2026-12-22"), 60);
  assert.equal(load.get(1).get("2026-12-23"), 30);
  assert.equal(load.get(1).get("2026-12-24"), undefined);
});

test("apila lo que coincide, también cuando una fase partida deja huecos en medio", () => {
  const split = row(1, [1], null, null, { segments: [["2026-12-22T08:00", "2026-12-22T08:10"], ["2026-12-22T09:00", "2026-12-22T09:10"]] });
  const between = row(2, [1], "2026-12-22T08:20", "2026-12-22T08:40");
  const after = row(3, [1], "2026-12-22T09:10", "2026-12-22T09:30");
  const [lane] = dayLanes([split, between, after], "2026-12-22", new Map());
  assert.equal(lane.levels, 2);
  assert.deepEqual(lane.bars.map((b) => [b.row.pkid, b.level, b.conflict]), [[1, 0, false], [2, 1, false], [1, 0, false], [3, 0, false]]);
});

test("detecta el solape con una fase larga aunque haya otra corta en medio", () => {
  const rows = [row(1, [1], "2026-12-22T08:00", "2026-12-22T10:00"), row(2, [1], "2026-12-22T08:10", "2026-12-22T08:20"), row(3, [1], "2026-12-22T09:00", "2026-12-22T09:30")];
  assert.deepEqual(dayLanes(rows, "2026-12-22", new Map())[0].bars.map((b) => b.conflict), [true, true, true]);
});

test("agrupa por orden y por máquina sin avisar de solapes de personas", () => {
  const names = { operators: new Map(), machines: new Map([[5, "M-1 · M-1"]]) };
  const rows = [row(1, [1], "2026-12-22T09:00", "2026-12-22T10:00", { orderId: 20, orderCode: "OF-20", machineId: 5 }), row(2, [1], "2026-12-23T08:00", "2026-12-23T09:00", { orderId: 10, orderCode: "OF-10", machineId: 5 }), row(3, [], "2026-12-22T09:00", "2026-12-22T10:00", { orderId: 20, orderCode: "OF-20" })];
  const orders = buildLanes(rows, ["2026-12-22", "2026-12-23"], "orders", names);
  assert.deepEqual(orders.map((l) => [l.label, l.phases, l.levels]), [["OF-20", 2, 2], ["OF-10", 1, 1]]);
  assert.ok(orders.every((l) => l.bars.every((b) => !b.conflict)));
  assert.deepEqual(buildLanes(rows, ["2026-12-22", "2026-12-23"], "machines", names).map((l) => l.label), ["M-1", "Sin máquina"]);
});

test("textos y paso de la escala", () => {
  assert.equal(hours(36), "36 min");
  assert.equal(hours(208), "3 h 28 min");
  assert.equal(collapseLabel("A · B"), "A · B");
  assert.equal(tickStep(1600), 5);
  assert.equal(tickStep(100), 60);
  assert.equal(tickStep(5), 1440);
});

test("cada orden tiene su color, estable y distinto del de sus vecinas", () => {
  const ids = Array.from({ length: 25 }, (_, i) => ({ orderId: 140 + i }));
  const colors = orderColors([...ids].reverse());
  assert.equal(colors.size, 25);
  for (let i = 1; i < 25; i++) assert.notEqual(colors.get(140 + i), colors.get(139 + i));
  assert.equal(new Set(ORDER_COLORS).size, ORDER_COLORS.length);
  assert.equal(orderColors([{ orderId: 5 }, { orderId: 5 }]).size, 1);
});

test("el Planificador y el Secuenciador conservan el color de la OF al cambiar las órdenes visibles", () => {
  const tower = { orderId: 281, orderCode: "OF-000152" };
  const board = { orderId: 352, orderCode: "OF-000153" };
  assert.equal(orderColors([tower, board]).get(tower.orderId), orderColor(tower));
  assert.equal(orderColors([board]).get(board.orderId), orderColor(board));
  assert.equal(orderColor(tower), "#ea7a0c");
  assert.equal(orderColor(board), "#0891a6");
});

test("la espera del proceso se ve en la fila de la fase, pero no es trabajo ni solape", () => {
  const cure = row(1, [1], "2026-12-22T13:33", "2026-12-22T13:40", { readyAt: "2026-12-22T14:05" });
  const other = row(2, [1], "2026-12-22T13:40", "2026-12-22T13:48", { readyAt: "2026-12-22T13:48" });
  const [lane] = dayLanes([cure, other], "2026-12-22", new Map());
  assert.deepEqual(lane.waits.map((w) => [w.row.pkid, w.from, w.to, w.minutes, w.level]), [[1, 820, 845, 25, 0]]);
  assert.equal(lane.minutes, 15);
  assert.equal(lane.levels, 1);
  assert.equal(lane.waitLevels, 1);
  assert.ok(lane.bars.every((b) => !b.conflict));
});

test("una espera larga sigue al día siguiente solo en filas con trabajo, y dos a la vez se apilan", () => {
  const long = row(1, [1], "2026-12-22T13:00", "2026-12-22T14:00", { readyAt: "2026-12-23T10:00" });
  const short = row(2, [1], "2026-12-22T14:00", "2026-12-22T14:10", { readyAt: "2026-12-22T14:30" });
  const [lane] = dayLanes([long, short], "2026-12-22", new Map());
  assert.deepEqual(lane.waits.map((w) => [w.from, w.to, w.level]), [[840, 1440, 0], [850, 870, 1]]);
  assert.equal(dayLanes([long, short], "2026-12-23", new Map()).length, 0);
  const next = dayLanes([long, row(3, [1], "2026-12-23T10:00", "2026-12-23T11:00")], "2026-12-23", new Map())[0];
  assert.deepEqual(next.waits.map((w) => [w.from, w.to, w.minutes]), [[0, 600, 1200]]);
});

test("solo se culpa a la espera cuando es ella la que marca la hora", () => {
  const cure = { end: "2026-12-22T13:40", readyAt: "2026-12-22T14:05" };
  assert.equal(waitAfter(cure), 25);
  assert.equal(waitAfter({ end: "2026-12-22T13:40", readyAt: null }), 0);
  assert.equal(limitingWait([{ end: "2026-12-22T13:50", readyAt: "2026-12-22T13:50" }, cure]), cure);
  assert.equal(limitingWait([cure, { end: "2026-12-22T15:00", readyAt: "2026-12-22T15:00" }]), null);
  assert.equal(limitingWait([]), null);
});

test("la espera de una fase ya terminada se dibuja una vez, junto a las fases que la aguardan", () => {
  const finishedWait = { code: "OT-80", operation: "Curado", end: "2026-12-22T13:40", readyAt: "2026-12-22T14:05" };
  const a = row(1, [1], "2026-12-22T14:16", "2026-12-22T14:22", { finishedWait, readyAt: "2026-12-22T14:22" });
  const b = row(2, [1], "2026-12-22T14:22", "2026-12-22T14:30", { finishedWait });
  const [lane] = dayLanes([a, b], "2026-12-22", new Map());
  assert.deepEqual(lane.waits.map((w) => [w.row.code, w.row.operation, w.from, w.to, w.minutes]), [["OT-80", "Curado", 820, 845, 25]]);
  assert.equal(lane.phases, 2);
  assert.equal(lane.minutes, 14);
});
