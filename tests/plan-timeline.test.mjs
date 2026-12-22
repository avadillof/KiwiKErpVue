import test from "node:test";
import assert from "node:assert/strict";
import { axisOf, dayLanes, daySpans, kindOf, weekLoad } from "../src/services/Fabricacion/planTimeline.ts";

const row = (pkid, ops, start, end, extra = {}) => ({ pkid, code: `OT-${pkid}`, orderCode: "OF-1", operation: "x", operatorIds: ops, status: "PENDING", start, end, ...extra });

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
