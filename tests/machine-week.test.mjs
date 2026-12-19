import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const load = (file) => ts.transpileModule(readFileSync(new URL(`../src/services/Fabricacion/${file}.ts`, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const url = (code) => "data:text/javascript;base64," + Buffer.from(code).toString("base64");
const dayReport = await import(url(load("dayReport")));
const delay = await import(url(load("reservationDelay")));
const code = load("machineWeek").replace('"./dayReport"', JSON.stringify(url(load("dayReport")))).replace('"./reservationDelay"', JSON.stringify(url(load("reservationDelay"))));
const { machineWeek, minutesInDay, cellState, toPlan } = await import(url(code));
void dayReport; void delay;

const machine = (jobs) => ({ id: 1, label: "M1", operators: ["Ana"], windows: [["2026-12-21T07:00", "2026-12-21T15:00"], ["2026-12-22T07:00", "2026-12-22T15:00"]], jobs });
const job = (over) => ({ pkid: 1, code: "OT-1", orderCode: "OF-1", productCode: "P", operation: "Corte", resource: "M1", start: "2026-12-21T07:00", end: "2026-12-21T11:00", status: "READY", operators: [], lateDays: null, issue: null, canPin: true, ...over });

test("minutos de turno del día y días sin turno", () => {
  assert.equal(minutesInDay(machine([]).windows, "2026-12-21"), 480);
  assert.equal(minutesInDay(machine([]).windows, "2026-12-23"), 0);
});
test("estados de la celda según carga", () => {
  assert.equal(cellState(0, 0), "closed");
  assert.equal(cellState(480, 0), "free");
  assert.equal(cellState(480, 240), "busy");
  assert.equal(cellState(480, 450), "full");
  assert.equal(cellState(480, 600), "over");
});
test("la parrilla reparte la OT por días y marca el retraso sobre el día previsto", () => {
  const rows = machineWeek([machine([job({ start: "2026-12-21T13:00", end: "2026-12-22T09:00", segments: [["2026-12-21T13:00", "2026-12-21T15:00"], ["2026-12-22T07:00", "2026-12-22T09:00"]], reservedDay: "2026-12-21" }), job({ pkid: 2, code: "OT-2", start: "2026-12-22T09:00", end: "2026-12-22T10:00", reservedDay: "2026-12-21" })])], ["2026-12-21", "2026-12-22", "2026-12-23"]);
  const [mon, tue, wed] = rows[0].cells;
  assert.equal(mon.plannedMinutes, 120);
  assert.equal(tue.plannedMinutes, 180);
  assert.equal(mon.items.length, 1);
  assert.equal(tue.items.length, 2);
  assert.equal(tue.items[1].delayDays, 1);
  assert.equal(wed.state, "closed");
});
test("por planificar: solo fases abiertas sin día previsto", () => {
  const list = toPlan([job({}), job({ pkid: 2, reservedDay: "2026-12-22" }), job({ pkid: 3, status: "IN_PROGRESS" }), job({ pkid: 4, canPin: false })]);
  assert.deepEqual(list.map((j) => j.pkid), [1]);
});
