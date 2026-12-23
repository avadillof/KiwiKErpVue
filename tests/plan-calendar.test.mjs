import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve: (s, c, next) => next(/^\.\.?\//.test(s) && !/\.[a-z]+$/.test(s) ? `${s}.ts` : s, c) });
const { addDays, calendarDays } = await import("../src/services/Fabricacion/planCalendar.ts");

const row = (pkid, orderId, start, end, extra = {}) => ({ pkid, code: `OT-${pkid}`, orderId, orderCode: `OF-${orderId}`, operation: "F", operatorIds: [1], status: "READY", start, end, ...extra });
const at = (days, date) => days.find((day) => day.date === date);

test("va de 29 días atrás a 60 adelante, también al cambiar de año y de hora", () => {
  const days = calendarDays("2026-12-23", [], [], []);
  assert.equal(days.length, 90);
  assert.equal(days[0].date, "2026-11-24");
  assert.equal(days[89].date, "2027-02-21");
  assert.equal(new Set(days.map((day) => day.date)).size, 90);
  assert.equal(addDays("2027-03-27", 2), "2027-03-29");
});
test("cuenta la fase en cada día que trabaja, no en los que está parada", () => {
  const split = row(1, 7, "2026-12-23T14:00", "2026-12-28T08:00", { segments: [["2026-12-23T14:00", "2026-12-23T15:00"], ["2026-12-28T07:00", "2026-12-28T08:00"]], materialBlock: "Falta" });
  const days = calendarDays("2026-12-23", [split, row(2, 7, "2026-12-23T08:00", "2026-12-23T08:30"), row(3, 8, "2026-12-23T09:00", "2026-12-23T09:00"), row(4, 8, null, null)], [], []);
  const { phases, orders, minutes, blocked } = at(days, "2026-12-23");
  assert.deepEqual({ phases, orders, minutes, blocked }, { phases: 3, orders: 2, minutes: 90, blocked: 1 });
  assert.equal(at(days, "2026-12-25").phases, 0);
  assert.equal(at(days, "2026-12-28").minutes, 60);
});
test("marca la orden tarde solo el día en que acaba, contando su espera final", () => {
  const days = calendarDays("2026-12-23", [row(1, 7, "2026-12-23T08:00", "2026-12-23T09:00", { lateDays: 2 }), row(2, 7, "2026-12-24T08:00", "2026-12-24T09:00", { lateDays: 2, readyAt: "2026-12-25T09:00" })], [], []);
  assert.deepEqual(days.filter((day) => day.late.length).map((day) => [day.date, day.late]), [["2026-12-25", ["OF-7"]]]);
});
test("añade lo terminado y los planes archivados, el último primero", () => {
  const days = calendarDays("2026-12-23", [], [{ day: "2026-12-22", phases: 4, orders: 2, minutes: 50 }, { day: "2020-01-01", phases: 1, orders: 1, minutes: 1 }], [{ id: 1, day: "2026-12-22", version: 1 }, { id: 2, day: "2026-12-22", version: 2 }]);
  assert.equal(at(days, "2026-12-22").finished, 4);
  assert.deepEqual(at(days, "2026-12-22").plans.map((plan) => plan.id), [2, 1]);
});
