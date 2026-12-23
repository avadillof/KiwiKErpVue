import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve: (s, c, next) => (/ordersApi$/.test(s) ? { url: "data:text/javascript,export const ordGet = null;", shortCircuit: true } : next(s, c)) });
const { dayShift, phaseChanges, sortChanges } = await import("../src/services/Fabricacion/planHistory.ts");

test("el cambio se mide en días de calendario, no en horas", () => {
  assert.equal(dayShift("2026-12-28T14:00", "2026-12-29T07:10"), "1 día más tarde");
  assert.equal(dayShift("2027-01-02T07:00", "2026-12-31T14:00"), "2 días antes");
  assert.equal(dayShift("2026-12-28T07:00", "2026-12-28T14:00"), "");
  assert.equal(dayShift(null, "2026-12-28T14:00"), "");
});
test("primero las que pasan a llegar tarde y las que más se retrasan", () => {
  const row = (orderCode, state, deltaMinutes, lateBefore = false, lateAfter = false) => ({ orderCode, state, deltaMinutes, lateBefore, lateAfter });
  const sorted = sortChanges([row("A", "SAME", 5), row("B", "LATER", 1440), row("C", "LATER", 9000), row("D", "LATER", 1440, false, true), row("E", "NEW", null, false, true), row("F", "LOST", null)]);
  assert.deepEqual(sorted.map((r) => r.orderCode), ["D", "F", "C", "B", "E", "A"]);
});
test("cada fase se compara con el plan de ahora", () => {
  const phase = (pkid, start) => ({ pkid, code: `OT-${pkid}`, operation: "F", start, end: start });
  const out = phaseChanges([phase(1, "2026-12-28T07:00"), phase(2, "2026-12-28T08:00"), phase(3, "2026-12-28T09:00"), phase(4, "2026-12-28T10:00")],
    [{ pkid: 1, start: "2026-12-29T07:00" }, { pkid: 2, start: "2026-12-28T12:00" }, { pkid: 3, start: null }]);
  assert.deepEqual(out.map((p) => p.state), ["LATER", "SAME", "LOST", "OUT"]);
});
