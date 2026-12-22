import test from "node:test";
import assert from "node:assert/strict";
import { buildDayReport } from "../src/services/Fabricacion/dayReport.ts";

const D = "2026-12-23";
const job = (code, from, to, extra = {}) => ({ pkid: 1, code, orderCode: "OF-1", productCode: "P", operation: "x", resource: "M", start: `${D}T${from}`, end: `${D}T${to}`, status: "PENDING", operators: ["Ana"], lateDays: null, issue: null, ...extra });
const source = (jobs) => ({ now: "2026-12-22T10:20", machines: [{ id: 1, label: "M", operators: ["Ana"], windows: [[`${D}T07:00`, `${D}T15:00`]], jobs }], unassigned: [] });

test("el informe ordena por hora, reparte por operario y conserva cantidad y material", () => {
  const report = buildDayReport(source([job("OT-2", "09:00", "10:00"), job("OT-1", "07:00", "08:00", { quantity: 3, materialBlock: "falta" })]), [], D, "Miércoles");
  assert.deepEqual(report.machines[0].rows.map((r) => r.job.code), ["OT-1", "OT-2"]);
  assert.equal(report.machines[0].rows[0].job.quantity, 3);
  assert.equal(report.operators[0].rows.length, 2);
  assert.equal(report.phases, 2);
});

test("otro día sale vacío", () => {
  assert.equal(buildDayReport(source([job("OT-1", "07:00", "08:00")]), [], "2026-12-24", "Jueves").phases, 0);
});
