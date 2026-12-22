import test from "node:test";
import assert from "node:assert/strict";
import { workFrames } from "../src/services/Fabricacion/monitorFit.ts";
const near = (a, b) => assert.ok(Math.abs(a.from - b.from) < 1.1 && Math.abs(a.to - b.to) < 1.1, JSON.stringify([a, b]));

test("encuadra solo las horas con trabajo, sin la noche", () => {
  const r = workFrames([{ from: 31, to: 31.3 }, { from: 34, to: 36.2 }], { from: 0, to: 48 }, 72);
  near(r.day, { from: 31, to: 36.2 });
  near(r.all, { from: 31, to: 36.2 });
});
test("con varios días encuadra el que se está viendo, y todo aparte", () => {
  const spans = [{ from: 8, to: 14 }, { from: 32, to: 38 }, { from: 56, to: 60 }];
  near(workFrames(spans, { from: 0, to: 72 }, 72).day, { from: 8, to: 14 });
  near(workFrames(spans, { from: 26, to: 40 }, 72).day, { from: 32, to: 38 });
  near(workFrames(spans, { from: 15, to: 20 }, 72).day, { from: 8, to: 14 });
  near(workFrames(spans, { from: 26, to: 40 }, 72).all, { from: 8, to: 60 });
});
test("una fase corta no se amplía a más de una hora, y una que sigue al día siguiente se corta en su día", () => {
  const short = workFrames([{ from: 10, to: 10.1 }], { from: 0, to: 24 }, 24).day;
  assert.ok(short.to - short.from >= 0.99 && short.to - short.from < 1.05);
  near(workFrames([{ from: 20, to: 30 }], { from: 0, to: 48 }, 48).day, { from: 20, to: 24 });
});
test("sin trabajo en el periodo no hay encuadre", () => {
  assert.equal(workFrames([{ from: 31, to: 32 }], { from: 0, to: 24 }, 24), null);
  assert.equal(workFrames([], { from: 0, to: 24 }, 24), null);
});
