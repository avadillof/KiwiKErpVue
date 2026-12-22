import test from "node:test";
import assert from "node:assert/strict";
import { planDependencies } from "../src/services/Fabricacion/planDependencies.ts";

test("mantiene las dos ramas del PC al mover una a otro día", () => {
  const preparation = { pkid: 10, orderId: 1, start: "2026-12-22T08:00", predecessors: [160] };
  const tower = { pkid: 20, orderId: 1, start: "2026-12-24T08:00", predecessors: [10] };
  const board = { pkid: 30, orderId: 1, start: "2026-12-23T09:00", predecessors: [10] };
  const wiring = { pkid: 40, orderId: 1, start: "2026-12-24T10:00", predecessors: [20, 30, 30] };
  const post = { pkid: 160, orderId: 2, start: "2026-12-22T07:30", predecessors: [] };
  const jobs = [post, preparation, board, tower, wiring];

  const links = planDependencies(jobs);
  assert.deepEqual(links.get(10).previous, [post]);
  assert.deepEqual(links.get(30).next, [wiring]);
  assert.deepEqual(links.get(20).previous, [preparation]);
  assert.deepEqual(links.get(40).previous, [tower, board]);
  assert.deepEqual(links.get(10).next, [board, tower]);

});

test("mantiene una dependencia sin horario y no inventa enlaces en planes anteriores", () => {
  const pending = { pkid: 10, start: null };
  const waiting = { pkid: 20, start: null, predecessors: [10, 99] };
  const independent = { pkid: 30, start: "2026-12-22T08:00" };
  const links = planDependencies([pending, waiting, independent]);
  assert.deepEqual(links.get(20).previous, [pending]);
  assert.deepEqual(links.get(10).next, [waiting]);
  assert.equal(links.has(30), false);
});
