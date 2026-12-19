import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const code = ts.transpileModule(readFileSync(new URL("../src/services/Fabricacion/resourcePlanImpact.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { impacts } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const p = (sequence, day, estimatedEnd, predecessors = []) => ({ sequence, phaseCode: "F" + sequence, day, estimatedEnd, predecessors });

test("una fase que empieza antes de que acabe su previa se avisa", () => {
  const out = impacts([p(10, "2026-12-21", "2026-12-22"), p(20, "2026-12-22", "2026-12-23", [10]), p(30, "2026-12-21", "2026-12-21", [20])], null);
  assert.equal(out.length, 1);
  assert.match(out[0], /fase 30/);
  assert.match(out[0], /23\/12\/2026/);
});

test("sin choques entre fases no hay avisos", () => {
  assert.deepEqual(impacts([p(10, "2026-12-21", "2026-12-21"), p(20, "2026-12-22", "2026-12-22", [10])], null), []);
});

test("la última fase que acaba después del objetivo se avisa y las intermedias no", () => {
  const out = impacts([p(10, "2026-12-21", "2026-12-30"), p(20, "2026-12-31", "2026-12-31", [10])], "2026-12-25");
  assert.equal(out.length, 1);
  assert.match(out[0], /fase 20/);
  assert.match(out[0], /25\/12\/2026/);
});

test("sin estimación o sin día no se inventa nada", () => {
  assert.deepEqual(impacts([p(10, null, null), p(20, "2026-12-22", null, [10])], "2026-12-25"), []);
});
