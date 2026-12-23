import test from "node:test";
import assert from "node:assert/strict";
import { summarizeBlocks } from "../src/services/Fabricacion/blockReasons.ts";

test("resume el material que falta en componentes", () => {
  const [item] = summarizeBlocks(["La OF OF-000148 no está liberada al taller: falta material reservado. TORRE-MATX-001: faltan 1 de 1; VENT-120-PWM: faltan 2 de 2; RAT-MOU: faltan 1 de 1."]);
  assert.equal(item.kind, "material");
  assert.equal(item.label, "Falta material · 3");
  assert.deepEqual(item.parts[2], { code: "RAT-MOU", missing: "1", needed: "1" });
  assert.deepEqual(item.parts[1], { code: "VENT-120-PWM", missing: "2", needed: "2" });
});

test("reconoce la espera por una fase anterior y por una OF hija", () => {
  const items = summarizeBlocks(["PRE-MAT-PC (10) sigue pendiente de finalizar", "la OF hija OF-000149 (TORRE-MATX-001) sigue en fabricación"]);
  assert.deepEqual(items.map((i) => [i.kind, i.label, i.ref]), [["phase", "Espera la fase 10", "PRE-MAT-PC"], ["child", "Espera a la OF hija OF-000149", "TORRE-MATX-001"]]);
});

test("lo que no reconoce se muestra tal cual y sin motivos no devuelve nada", () => {
  assert.deepEqual(summarizeBlocks(["Sin centro de trabajo asignado"]).map((i) => [i.kind, i.label]), [["other", "Sin centro de trabajo asignado"]]);
  assert.deepEqual(summarizeBlocks(null), []);
  assert.equal(summarizeBlocks(["La OF X no está liberada al taller: falta material reservado."])[0].label, "OF sin liberar al taller");
});

test("la espera final de una OF hija ya terminada conserva la hora", () => {
  const text = "Espera obligatoria de la OF hija OF-000153 (SUB-PLACA) tras CUR (80) hasta las 21:28";
  assert.deepEqual(summarizeBlocks([text]).map((i) => [i.kind, i.label]), [["other", text]]);
});
