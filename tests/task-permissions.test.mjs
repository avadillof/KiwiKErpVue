import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const code = readFileSync(new URL("../src/services/Tasks/taskPermissions.ts", import.meta.url), "utf8").replace(/import \{ PERM \}.*\n/, "const PERM = new Proxy({}, { get: (_, k) => k });\n");
const p = await import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(code, { compilerOptions: { module: "ESNext", target: "ES2022" } }).outputText).toString("base64")}`);
const can = (...codes) => (c) => codes.includes(c);
const mine = { pkid: 1, creatorPkid: 5, userPkid: 9 }, assigned = { pkid: 2, creatorPkid: 9, userPkid: 5 }, other = { pkid: 3, creatorPkid: 9, userPkid: 8 };

test("ver todas solo deja mirar", () => {
  const c = can("TASK_EDIT", "TASK_DELETE", "TASK_VIEW_ALL");
  for (const f of [p.canEditTask, p.canReassignTask, p.canDeleteTask, p.canAddHours]) assert.equal(f(other, 5, c), false);
  assert.equal(p.canEditTask(mine, 5, c), true);
  assert.equal(p.canEditTask(assigned, 5, c), true);
});
test("reasignar es del responsable o de su permiso", () => {
  assert.equal(p.canReassignTask(mine, 5, can("TASK_EDIT")), true);
  assert.equal(p.canReassignTask(assigned, 5, can("TASK_EDIT")), false);
  assert.equal(p.canReassignTask(assigned, 5, can("TASK_EDIT", "TASK_REASSIGN_OTHERS")), true);
  assert.equal(p.canReassignTask(other, 5, can("TASK_EDIT", "TASK_EDIT_OTHERS")), false);
  assert.equal(p.canSetResponsible({ pkid: null, creatorPkid: 5, userPkid: null }, 5, can("TASK_EDIT")), false);
});
test("las horas de otro piden su permiso también en la tarea propia", () => {
  assert.equal(p.canTouchHours(mine, 5, 5, can("TASK_EDIT")), true);
  assert.equal(p.canTouchHours(mine, 9, 5, can("TASK_EDIT", "TASK_EDIT_OTHERS")), false);
  assert.equal(p.canTouchHours(mine, 9, 5, can("TASK_EDIT", "TASK_HOURS_OTHERS")), true);
});
