import test from "node:test";
import assert from "node:assert/strict";
import { suggestAssignment } from "../src/services/Fabricacion/assignmentSuggestion.ts";

const base = { pinnedMachineId: null, crewIds: [], machines: [{ id: 1 }, { id: 2 }], operators: [{ id: 7, machineIds: "1,2" }, { id: 8, machineIds: "2" }], plannedMachineId: 1, plannedCrewIds: [7] };

test("sin nada fijado, propone la máquina y el operario del plan", () => {
  assert.deepEqual(suggestAssignment(base), { machineId: 1, crewIds: [7], suggested: true });
});
test("lo ya fijado manda sobre el plan", () => {
  assert.deepEqual(suggestAssignment({ ...base, pinnedMachineId: 2, crewIds: [8] }), { machineId: 2, crewIds: [8], suggested: false });
});
test("con la máquina fijada completa el operario solo si el plan usa esa misma máquina", () => {
  assert.deepEqual(suggestAssignment({ ...base, pinnedMachineId: 1 }).crewIds, [7]);
  assert.deepEqual(suggestAssignment({ ...base, pinnedMachineId: 2 }).crewIds, []);
});
test("no propone a quien no está autorizado ni una máquina no disponible", () => {
  assert.deepEqual(suggestAssignment({ ...base, plannedCrewIds: [8] }).crewIds, []);
  assert.deepEqual(suggestAssignment({ ...base, plannedMachineId: 9 }), { machineId: null, crewIds: [], suggested: false });
  assert.equal(suggestAssignment({ ...base, crewIds: [8] }).machineId, null);
});
test("sin propuesta se queda vacío", () => {
  assert.deepEqual(suggestAssignment({ ...base, plannedMachineId: null, plannedCrewIds: [] }), { machineId: null, crewIds: [], suggested: false });
});
