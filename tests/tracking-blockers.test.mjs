import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const code = ts.transpileModule(readFileSync(new URL("../src/services/Ventas/trackingBlockers.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { summarizeBlockers } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const release = "La OF OF-000111 no está liberada al taller: falta material reservado. TORRE-MATX-001: faltan 12 de 12; SUB-PLACA-I5-001: faltan 12 de 12; VENT-120-PWM: faltan 24 de 24; RAT-MOU: faltan 12 de 12.";

test("el mismo bloqueo repetido en varias fases sale una sola vez", () => {
  const s = summarizeBlockers([
    [release, "Disponibilidad completa: falta PSU-650W-80P (faltan 12 de 12)", "Disponibilidad completa: falta VENT-120-PWM (faltan 24 de 24)"],
    [release, "PRE-MAT-PC (10) sigue pendiente de finalizar", "la OF hija OF-000112 (TORRE-MATX-001) sigue pendiente de terminar"],
    [release],
  ]);
  assert.equal(s.notReleased, true);
  assert.deepEqual(s.missing.map((m) => m.code), ["TORRE-MATX-001", "SUB-PLACA-I5-001", "VENT-120-PWM", "RAT-MOU", "PSU-650W-80P"]);
  assert.equal(s.missing.find((m) => m.code === "VENT-120-PWM").missing, 24);
  assert.deepEqual(s.waitsFor, ["la OF hija OF-000112 (TORRE-MATX-001)", "la fase 10"]);
  assert.deepEqual(s.other, []);
});

test("sin bloqueos no hay nada que mostrar y lo desconocido se conserva", () => {
  const empty = summarizeBlockers([[], []]);
  assert.equal(empty.notReleased, false);
  assert.equal(empty.missing.length, 0);
  const odd = summarizeBlockers([["La máquina está averiada"], ["La máquina está averiada"]]);
  assert.deepEqual(odd.other, ["La máquina está averiada"]);
});

test("las cantidades con coma decimal se leen bien", () => {
  const s = summarizeBlockers([["Disponibilidad completa: falta TUBO-1 (faltan 2,5 de 10)"]]);
  assert.equal(s.missing[0].missing, 2.5);
  assert.equal(s.missing[0].of, 10);
});

test("sin el prefijo «Disponibilidad completa» también se reconoce y varias fases se resumen en una frase", () => {
  const s = summarizeBlockers([
    ["falta PSU-650W-80P (faltan 12 de 12)", "PRE-MAT-PC (10) sigue pendiente de finalizar"],
    ["falta PSU-650W-80P (faltan 12 de 12)", "ENS-PC (20) sigue pendiente de finalizar", "MON-PC (30) sigue pendiente de finalizar"],
  ]);
  assert.deepEqual(s.missing.map((m) => m.code), ["PSU-650W-80P"]);
  assert.deepEqual(s.other, []);
  assert.deepEqual(s.waitsFor, ["las fases 10, 20 y 30"]);
});
