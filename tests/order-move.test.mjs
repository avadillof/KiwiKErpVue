import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../src/services/Fabricacion/orderMove.ts", import.meta.url), "utf8");
const body = source.slice(source.indexOf("export function shiftText")).replace("minutes: number | null): string", "minutes)").replace("export ", "");
const shiftText = new Function(`${body}; return shiftText;`)();
test("cuánto se mueve el fin de una orden", () => {
  assert.equal(shiftText(null), "");
  assert.equal(shiftText(2), "igual");
  assert.equal(shiftText(-40), "40 min antes");
  assert.equal(shiftText(180), "3 h más tarde");
  assert.equal(shiftText(1500), "1 día más tarde");
  assert.equal(shiftText(-7200), "5 días antes");
});
