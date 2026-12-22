import test from "node:test";
import assert from "node:assert/strict";
import { reserveOneStagePerDay } from "../src/services/Fabricacion/resourcePlanStages.ts";

const start = new Date(2026, 11, 28);
const pc = [
  { sequence: 40, predecessors: [20, 30] },
  { sequence: 20, predecessors: [10] },
  { sequence: 10, predecessors: [] },
  { sequence: 30, predecessors: [10] },
];
const reserveAll = () => true;
const openEveryDay = () => false;

test("reserva las dos ramas del PC el mismo día y el cableado en la etapa siguiente", () => {
  const { days } = reserveOneStagePerDay(pc, start, reserveAll, openEveryDay);
  assert.deepEqual(days.get(10), new Date(2026, 11, 28));
  assert.deepEqual(days.get(20), new Date(2026, 11, 29));
  assert.deepEqual(days.get(30), days.get(20));
  assert.deepEqual(days.get(40), new Date(2026, 11, 30));
  assert.deepEqual(start, new Date(2026, 11, 28));
});

test("mueve la etapa completa al primer día permitido para las dos ramas", () => {
  const { days } = reserveOneStagePerDay(pc, start, reserveAll, (phase, day) =>
    (phase.sequence === 20 && day.getDate() === 29)
      || (phase.sequence === 30 && day.getDate() === 30),
  );
  assert.deepEqual(days.get(20), new Date(2026, 11, 31));
  assert.deepEqual(days.get(30), days.get(20));
  assert.deepEqual(days.get(40), new Date(2027, 0, 1));
});

test("mantiene la etapa de una fase externa sin reservarla", () => {
  const route = [
    { sequence: 10, predecessors: [] },
    { sequence: 20, predecessors: [10] },
    { sequence: 30, predecessors: [20] },
  ];
  const { days } = reserveOneStagePerDay(route, start, (phase) => phase.sequence !== 20, openEveryDay);
  assert.equal(days.has(20), false);
  assert.deepEqual(days.get(30), new Date(2026, 11, 30));
});

test("no devuelve fechas parciales si la ruta es circular o una etapa carece de día común", () => {
  const cycle = [...pc, { sequence: 50, predecessors: [50] }];
  assert.deepEqual(reserveOneStagePerDay(cycle, start, reserveAll, openEveryDay), { issue: "route" });
  assert.deepEqual(reserveOneStagePerDay(pc, start, reserveAll, (phase) => phase.sequence === 30), { issue: "calendar" });
});
