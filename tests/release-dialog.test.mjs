import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

const code = ts.transpileModule(readFileSync(new URL("../src/services/Fabricacion/releaseDialog.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { componentRows, holdRows, releaseVerdict } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const c = (code, needed, reserved, free, missing) => ({ productId: 1, code, needed, reserved, free, canReserveNow: 0, missing });
const base = { orderId: 1, orderCode: "OF-1", status: "CONFIRMED", releaseRequired: true, released: false, canReserve: true, canRelease: false, startBlock: "x" };

test("los componentes que faltan salen primero y con estado claro", () => {
  const rows = componentRows([c("B", 10, 10, 0, 0), c("A", 20, 0, 0, 20), c("C", 5, 0, 5, 0)]);
  assert.deepEqual(rows.map((r) => [r.code, r.label]), [["A", "Falta"], ["C", "Hay material"], ["B", "Reservado"]]);
});
test("veredicto: falta material, hay material, ya liberada", () => {
  const miss = releaseVerdict({ ...base, components: [c("A", 20, 0, 0, 20), c("B", 5, 0, 5, 0)] });
  assert.equal(miss.severity, "warn");
  assert.match(miss.title, /faltan 1 de 2/);
  const ok = releaseVerdict({ ...base, canRelease: true, components: [c("B", 5, 0, 5, 0)] });
  assert.equal(ok.severity, "success");
  assert.match(ok.text, /Reservar y liberar/);
  const done = releaseVerdict({ ...base, released: true, startBlock: null, components: [c("B", 5, 5, 0, 0)] });
  assert.match(done.title, /ya está liberada/);
  const draft = releaseVerdict({ ...base, status: "DRAFT", components: [] });
  assert.match(draft.title, /no se puede liberar/);
});

test("lo que cubre una OF hija se muestra como «Se fabrica» y no como falta de compra", () => {
  const child = { ...c("TORRE", 20, 0, 0, 20), childOrderCode: "OF-115" };
  const rows = componentRows([child, c("RAT", 20, 0, 0, 5)]);
  assert.deepEqual(rows.map((r) => [r.code, r.label]), [["RAT", "Falta"], ["TORRE", "Se fabrica · OF-115"]]);
  const only = releaseVerdict({ ...base, components: [child, c("B", 5, 5, 0, 0)] });
  assert.match(only.title, /se fabrica/);
  assert.match(only.text, /nada que comprar/);
});

test("lo que está en Almacén sin serie se concilia, no se compra", () => {
  const c = { productId: 9, code: "QA-COB", needed: 1, reserved: 0, free: 0, canReserveNow: 0, missing: 1, onOrder: 0, unidentified: 1, identification: "SERIAL" };
  assert.equal(componentRows([c])[0].label, "Pendiente de conciliar series");
  assert.equal(componentRows([{ ...c, identification: "LOT" }])[0].label, "Pendiente de identificar lote");
  assert.equal(componentRows([{ ...c, missing: 2, needed: 2 }])[0].label, "Falta");
  const v = releaseVerdict({ status: "CONFIRMED", released: false, canRelease: false, canReserve: false, startBlock: null, components: [c] });
  assert.match(v.title, /en Almacén sin identificar/);
  assert.match(v.text, /No es una falta de compra/);
});

test("lo que está en Almacén sin su certificado se dice así, no como falta de compra", () => {
  const held = (reason) => ({ ...c("MINA", 1, 0, 0, 1), certificate: "MINA: hay existencias...", certificateHolds: [{ reason, type: "Certificado 3.1", document: "ALP-1", quantity: 1, needId: 4 }] });
  const madera = c("MADERA", 1, 1, 0, 0);
  assert.equal(componentRows([held("MISSING")])[0].label, "Falta el certificado");
  assert.equal(componentRows([held("TO_VALIDATE")])[0].label, "Certificado sin validar");
  const v = releaseVerdict({ ...base, canReserve: false, components: [held("MISSING"), madera] });
  assert.match(v.title, /falta el certificado de MINA/);
  assert.match(v.text, /no hay que comprarlo/);
  // Reservado del todo, pero el certificado no deja empezar.
  const reserved = { ...held("REVOKED"), reserved: 1, missing: 0 };
  assert.match(releaseVerdict({ ...base, canReserve: false, components: [reserved] }).title, /no vale/);
  // Si además falta comprar algo, manda eso.
  const both = releaseVerdict({ ...base, canReserve: false, components: [held("MISSING"), c("COLA", 2, 0, 0, 2)] });
  assert.match(both.title, /faltan 2 de 2/);
  assert.deepEqual(holdRows([held("TO_VALIDATE"), held("MISSING"), madera]).map((h) => h.reason), ["MISSING", "TO_VALIDATE"]);
  // Un Back anterior solo manda el texto.
  assert.equal(componentRows([{ ...held("MISSING"), certificateHolds: undefined }])[0].label, "Retenido por certificados");
});
