import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const src = fs.readFileSync(new URL("../src/services/Fabricacion/requirementsApi.ts", import.meta.url), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: "ESNext", target: "ES2020" } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));

test("filtra por estado y mantiene todos con ALL", () => {
  const rows = [{ status: "STOCK" }, { status: "MISSING" }, { status: "ORDERED" }, { status: "MISSING" }];
  assert.equal(m.filterComponents(rows, "ALL").length, 4);
  assert.equal(m.filterComponents(rows, "MISSING").length, 2);
});

test("colores por estado", () => {
  assert.equal(m.reqStatusSeverity("STOCK"), "success");
  assert.equal(m.reqStatusSeverity("ORDERED"), "info");
  assert.equal(m.reqStatusSeverity("MISSING"), "danger");
});
