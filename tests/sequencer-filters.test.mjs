import test from "node:test";
import assert from "node:assert/strict";
import { matchingJobIds } from "../src/services/Fabricacion/sequencerFilters.ts";

const context = {
  isBlocked: job => [2, 4, 5].includes(job.pkid),
  isWaiting: job => job.status === "PENDING",
  late: job => job.lateDays > 0,
  unassignedIds: new Set([5]),
  machineLabels: new Map([[8, "CNC-08 · Torno"]]),
};
const running = Object.freeze({
  pkid: 1, code: "OT-101", orderCode: "OF-001", productCode: "ARO-25", operation: "Fresado",
  machineId: 8, resource: "Mazak", operators: ["Ana López", "José Gil"], status: "IN_PROGRESS",
});
const jobs = Object.freeze([
  running, running,
  { pkid: 2, status: "READY", lateDays: 2 },
  { pkid: 3, status: "READY" },
  { pkid: 4, status: "PENDING" },
  { pkid: 5, status: "PENDING", code: "OT-105", machineId: null, resource: null, lateDays: 3 },
  { pkid: 6, status: "PENDING" },
  { pkid: 7, status: "PAUSED" },
]);

test("combina texto de varios campos, sin acentos ni duplicar OT de varios operarios", () => {
  const query = "  lopez  CNC-08 aro-25   JOSE of-001 mazak ";
  assert.deepEqual(matchingJobIds(jobs, query, "run", context), new Set([1]));
  assert.deepEqual(matchingJobIds(jobs, query, "pause", context), new Set());
  assert.deepEqual(matchingJobIds(jobs, "ot-105", "unassigned", context), new Set([5]));
  assert.deepEqual(matchingJobIds(jobs, "  ", "all", context), new Set([1, 2, 3, 4, 5, 6, 7]));
});

test("separa bloqueos de listas y esperas y limita los retrasos a las OT planificadas", () => {
  const ids = filter => matchingJobIds(jobs, "", filter, context);
  assert.deepEqual(ids("ready"), new Set([3]));
  assert.deepEqual(ids("wait"), new Set([6]));
  assert.deepEqual(ids("blocked"), new Set([2, 4, 5]));
  assert.deepEqual(ids("late"), new Set([2]));
  assert.deepEqual(ids("pause"), new Set([7]));
});

test("las terminadas solo salen en «Todas» y en «Terminadas hoy»", () => {
  const all = [...jobs, { pkid: 9, status: "DONE", code: "OT-109", lateDays: 4 }];
  assert.ok(matchingJobIds(all, "", "all", context).has(9));
  assert.deepEqual(matchingJobIds(all, "", "done", context), new Set([9]));
  for (const filter of ["run", "pause", "ready", "wait", "late", "blocked", "unassigned"]) assert.ok(!matchingJobIds(all, "", filter, context).has(9));
});
