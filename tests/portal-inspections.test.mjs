import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const source = readFileSync(new URL("../src/services/Portal/portalInspections.ts", import.meta.url), "utf8").replace(/^import .*backendUrl.*$/m, "const backendUrl = (p) => p;").replace("constructor(message: string, readonly status: number) { super(message); }", "status: number; constructor(message: string, status: number) { super(message); this.status = status; }");
const file = join(mkdtempSync(join(tmpdir(), "pi-")), "p.ts");
writeFileSync(file, source);
const { toCovers, isPending, verdictKey } = await import(file);
const unit = (id, state = "PENDING") => ({ id, name: `S${id}`, state });
const base = { order: "OF-1", name: "Hidro", sampleSize: null };
test("una entrada por veredicto, sin lo que no se marca ni lo ya enviado", () => {
  const i = { ...base, id: 7, perUnit: true, state: null, units: [unit(1), unit(2), unit(3), unit(4, "SENT")] };
  assert.deepEqual(toCovers([i], { [verdictKey(7, 1)]: true, [verdictKey(7, 2)]: false, [verdictKey(7, 4)]: true }, {}), [{ inspectionId: 7, conforming: true, unitIds: [1] }, { inspectionId: 7, conforming: false, unitIds: [2] }]);
});
test("de toda la orden: sin unidades, o las de la muestra", () => {
  const whole = { ...base, id: 8, perUnit: false, state: "PENDING", units: [unit(1, null), unit(2, null)] };
  assert.deepEqual(toCovers([whole], { [verdictKey(8, 0)]: true }, {}), [{ inspectionId: 8, conforming: true, unitIds: [] }]);
  assert.deepEqual(toCovers([{ ...whole, sampleSize: 1 }], { [verdictKey(8, 0)]: false }, { 8: [2] }), [{ inspectionId: 8, conforming: false, unitIds: [2] }]);
  assert.deepEqual(toCovers([whole], {}, {}), []);
});
test("sigue pendiente mientras le quede una unidad", () => {
  assert.equal(isPending({ ...base, perUnit: true, units: [unit(1, "DONE"), unit(2)] }), true);
  assert.equal(isPending({ ...base, perUnit: true, units: [unit(1, "SENT")] }), false);
  assert.equal(isPending({ ...base, perUnit: false, state: "SENT", units: [] }), false);
});
