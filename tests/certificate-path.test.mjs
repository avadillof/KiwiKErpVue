import test from "node:test";
import assert from "node:assert/strict";
import { certificatePath, gapText } from "../src/services/Calidad/certificatePath.ts";

test("cuenta el recorrido del primer paso al último, con lo que se tardó", () => {
  const path = certificatePath([
    { action: "VALIDATED", detail: null, at: "2026-12-26T10:00:00", user: "canas" },
    { action: "LINKED", detail: "1 recepción", at: "2026-12-23T18:00:00", user: "aruiz" },
    { action: "RECEIVED", detail: "EN-7781", at: "2026-12-23T18:00:00", user: "aruiz" },
  ]);
  assert.deepEqual(path.map((s) => s.label), ["Recibido y registrado", "Aplicado al material", "Validado"]);
  assert.deepEqual(path.map((s) => s.gap), ["", "", "3 días después"]);
});
test("el tiempo entre pasos se dice en horas dentro del mismo día y nunca si es menos de una hora", () => {
  assert.equal(gapText("2026-12-26T09:00:00", "2026-12-26T09:40:00"), "");
  assert.equal(gapText("2026-12-26T09:00:00", "2026-12-26T11:00:00"), "2 horas después");
  assert.equal(gapText("2026-12-25T22:00:00", "2026-12-26T08:00:00"), "1 día después");
});
test("un paso que no conoce se enseña tal cual", () => {
  assert.equal(certificatePath([{ action: "OTRO", detail: null, at: "2026-12-26T09:00:00", user: "x" }])[0].label, "OTRO");
});
