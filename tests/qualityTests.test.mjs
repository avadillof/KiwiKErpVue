import assert from "node:assert/strict";
import test from "node:test";
import { setupSections } from "../src/services/Calidad/setupSections.ts";

test("la configuración llama «Artículos y fases» a dónde se hace cada ensayo", () => {
  const section = setupSections({ types: [], requirements: [], retention: false, controls: [], rules: [{ excluded: false }] }).find((s) => s.key === "rules");
  assert.equal(section.label, "Artículos y fases");
  assert.match(section.description, /varias fases/);
});
