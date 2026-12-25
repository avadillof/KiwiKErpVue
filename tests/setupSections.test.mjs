import assert from "node:assert/strict";
import test from "node:test";
import { setupSections } from "../src/services/Calidad/setupSections.ts";

const facts = { types: [{ active: true }, { active: false }], requirements: [{ classId: 1, excluded: false }, { classId: 1, excluded: false }, { classId: 2, excluded: true }], products: [{ state: "UNSET" }, { state: "SET" }], retention: true, controls: [{ external: false, active: true, uses: 1 }, { external: true, active: true, uses: 0 }, { external: true, active: false, uses: 0 }], rules: [{ excluded: false }] };
const status = (f) => Object.fromEntries(setupSections(f).map((s) => [s.key, `${s.status}${s.warn ? " !" : ""}`]));

test("cada apartado resume lo suyo y avisa de lo que falta", () => {
  assert.deepEqual(status(facts), { types: "1 activo", classes: "1 clase", products: "1 sin configurar !", retention: "Activado", factory: "1 activo", external: "1 sin aplicar !", rules: "1 asignación" });
});
test("sin nada configurado no avisa de nada", () => {
  assert.deepEqual(status({ types: [], requirements: [], products: [], retention: false, controls: [], rules: [] }), { types: "Ninguno", classes: "Ninguno", products: "0 artículos", retention: "Apagado", factory: "Ninguno", external: "Ninguna", rules: "En ningún sitio" });
});
test("las inspecciones van en femenino", () => {
  assert.equal(status({ ...facts, controls: [{ external: true, active: true, uses: 1 }, { external: true, active: true, uses: 2 }] }).external, "2 activas");
});
