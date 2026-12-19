import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const code = ts.transpileModule(readFileSync(new URL("../src/services/Fabricacion/reservationDelay.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { reservationDelayDays } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

test("colocada el mismo día reservado o antes no hay retraso", () => {
  assert.equal(reservationDelayDays("2026-12-22", "2026-12-22T07:00"), 0);
  assert.equal(reservationDelayDays("2026-12-22", "2026-12-21T07:00"), 0);
});
test("colocada después cuenta los días naturales", () => {
  assert.equal(reservationDelayDays("2026-12-22", "2026-12-24T07:00"), 2);
  assert.equal(reservationDelayDays("2026-12-30", "2027-01-02T07:00"), 3);
});
test("sin día reservado o sin inicio no se inventa nada", () => {
  assert.equal(reservationDelayDays(null, "2026-12-24T07:00"), 0);
  assert.equal(reservationDelayDays("2026-12-22", null), 0);
});
