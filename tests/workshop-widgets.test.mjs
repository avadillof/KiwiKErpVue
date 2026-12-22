import assert from "node:assert/strict";
import test from "node:test";
import { resourceCapacity, workshopView } from "../src/services/Fabricacion/workshopWidgets.ts";

const day = "2026-12-24";
const at = (hhmm) => `${day}T${hhmm}`;
const job = (pkid, machineId, operatorIds, times = ["08:00", "09:00"], extra = {}) => ({
  pkid, code: `OT-${pkid}`, machineId, operatorIds, operators: [], operatorsNeeded: 1,
  orderId: pkid, orderCode: `OF-${pkid}`, status: "READY",
  start: at(times[0]), end: at(times[1]), ...extra,
});
const ot = (pkid, extra = {}) => ({ pkid, code: `OT-${pkid}`, orderCode: `OF-${pkid}`, status: "READY", priority: 1, blockReasons: [], ...extra });

test("calcula capacidad, paradas y hueco efectivo sin sumar solapes", () => {
  const [resource] = resourceCapacity([
    { id: 1, label: "Cabina", windows: [[at("08:00"), at("12:00")], [at("13:00"), at("16:00")]], downtimes: [[at("10:00"), at("10:30")]] },
  ], [job(1, 1, [1]), job(2, 1, [2], ["08:30", "09:30"])], day, at("09:10"), false);
  assert.deepEqual([resource.available, resource.busy, resource.free, resource.next, resource.nextMinutes], [390, 90, 300, "09:30", 30]);
});

test("muestra la hija que bloquea, respeta recursos al marcar paralelos y compara el historial completo", () => {
  const data = {
    day, now: at("07:00"),
    machines: [{ jobs: [job(1, 1, [1]), job(2, 2, [2]), job(3, 3, [1]), job(4, 4, [4])] }],
    unassigned: [],
    workOrders: [ot(1), ot(2), ot(3), ot(4, { status: "PENDING", blocked: true, blockingChildren: [1], blockReasons: ["Falta la hija"] })],
    orders: [{ orderId: 1, orderCode: "OF-1", targetDate: day, finish: at("09:00") }],
    completed: [
      { pkid: 5, finishedAt: at("07:15"), centerId: 1, center: "Taller", actualMinutes: 45, standardMinutes: 30 },
      { pkid: 6, finishedAt: at("07:25"), centerId: 1, center: "Taller", actualMinutes: null, standardMinutes: 30 },
    ],
  };
  const view = workshopView(data);
  assert.deepEqual(view.ready[0].parallel, ["OT-2"]);
  assert.equal(view.blocked[0].kind, "OF hija");
  assert.equal(view.blocked[0].children[0].finish, at("09:00"));
  assert.equal(view.finished.length, 2);
  assert.equal(view.deliveries[0].margin, 0);
  assert.deepEqual(view.deviations("center").map(({ sample, delta, percent }) => [sample, delta, percent]), [[1, 15, 50]]);
});
