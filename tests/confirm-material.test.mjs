import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const code = ts.transpileModule(readFileSync(new URL("../src/services/Fabricacion/confirmMaterial.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { changedPreview, headline, needsDecision, sortedLines, stockNotes } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const line = (more) => ({ code: "A", needed: 5, free: 5, committed: 0, reservedByOthers: 0, held: 0, unidentified: 0, shortfall: 0, uncovered: 0, ...more });

test("solo se pregunta si falta material y la orden se puede confirmar", () => {
  assert.equal(needsDecision({ ready: true, confirmable: true }), false);
  assert.equal(needsDecision({ ready: false, confirmable: false }), false);
  assert.equal(needsDecision({ ready: false, confirmable: true }), true);
  assert.equal(needsDecision({ ready: false }), true, "la que llega al confirmar no trae ese dato");
});

test("primero lo que nadie ha pedido, luego lo que viene y al final lo completo", () => {
  const lines = [line({ code: "OK" }), line({ code: "VIENE", shortfall: 2 }), line({ code: "NADIE", shortfall: 2, uncovered: 2 })];
  assert.deepEqual(sortedLines(lines).map((l) => l.code), ["NADIE", "VIENE", "OK"]);
  assert.equal(headline({ lines, orderCode: "OF-1" }), "Faltan 2 componentes de 3 para fabricar OF-1");
  assert.equal(headline({ lines: lines.slice(0, 2), orderCode: "OF-1" }), "Falta 1 componente de 2 para fabricar OF-1");
});

test("explica por qué no se cuenta con todo lo que hay", () => {
  assert.deepEqual(stockNotes(line({ reservedByOthers: 4, committed: 1, held: 7, unidentified: 2, identification: "LOT" }), String), ["4 reservado para otros", "1 para órdenes que van antes", "7 retenido por Calidad", "2 sin lote"]);
  assert.deepEqual(stockNotes(line({}), String), []);
});

test("distingue un cambio de situación de cualquier otro conflicto", () => {
  assert.equal(changedPreview(409, JSON.stringify({ message: "x", preview: { token: "n" } })).token, "n");
  assert.equal(changedPreview(409, "La orden ya no está en borrador."), null);
  assert.equal(changedPreview(500, "{}"), null);
  assert.equal(changedPreview(409, "{roto"), null);
});
