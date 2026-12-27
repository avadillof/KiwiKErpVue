import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const script = `import { plantShort, plantDateTime, plantDate, plantHour } from ${JSON.stringify(new URL("../src/libs/plantTime.ts", import.meta.url).href)};
console.log(JSON.stringify([plantDateTime("2026-12-26T12:39:05"), plantDateTime("2026-12-26 12:39:05.0"), plantDateTime("2026-12-26T11:39:05.000+00:00"), plantDateTime(Date.UTC(2026, 11, 26, 11, 39)),
  plantShort("2026-07-01T10:00:00Z"), plantDate("2027-01-01T00:30:00"), plantHour("2026-03-29T02:30:00"), plantDate("2026-12-26"), plantDate(null), plantDateTime("sin fecha")]));`;

test("la hora de planta es la misma en cualquier ordenador", () => {
  for (const TZ of ["Europe/Madrid", "UTC", "America/New_York", "Asia/Tokyo"]) {
    const out = JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script], { env: { ...process.env, TZ } }));
    assert.deepEqual(out, ["26/12/2026, 12:39", "26/12/2026, 12:39", "26/12/2026, 12:39", "26/12/2026, 12:39", "1/7/26, 12:00", "01/01/2027", "02:30", "26/12/2026", "—", "sin fecha"], TZ);
  }
});
