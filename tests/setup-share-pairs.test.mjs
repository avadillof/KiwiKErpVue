import test from "node:test";
import assert from "node:assert/strict";
import { sharePairs, shareTotals } from "../src/services/Fabricacion/setupSharePairs.ts";

const job = (pkid, code, start, extra = {}) => ({ pkid, code, start, resource: "QA09-MAQ-01", productCode: "P", operation: "MEC", ...extra });

test("la segunda OT enlaza con la primera y salen ordenadas por hora", () => {
  const jobs = [
    job(1, "OT-1", "2026-12-14T08:00"),
    job(2, "OT-2", "2026-12-14T10:00", { setupShare: { afterId: 1, afterCode: "OT-1", savingMinutes: 45, between: 0, consecutive: true } }),
    job(4, "OT-4", "2026-12-15T10:00", { setupShare: { afterId: 3, afterCode: "OT-3", savingMinutes: 5, between: 2, consecutive: false } }),
    job(3, "OT-3", "2026-12-15T08:00"),
  ];
  const pairs = sharePairs(jobs);
  assert.deepEqual(pairs.map((p) => [p.first?.code, p.next.code]), [["OT-1", "OT-2"], ["OT-3", "OT-4"]]);
  assert.equal(pairs[1].consecutive, false);
});

test("si la primera no está en la lista no falla y first es null", () => {
  const pairs = sharePairs([job(2, "OT-2", "2026-12-14T10:00", { setupShare: { afterId: 9, afterCode: "OT-9", savingMinutes: 45, between: 0, consecutive: true } })]);
  assert.equal(pairs[0].first, null);
});

test("sin avisos no hay parejas", () => {
  assert.equal(sharePairs([job(1, "OT-1", "2026-12-14T08:00")]).length, 0);
});

test("totales: ahorro total, ya consecutivas y pendientes de reordenar", () => {
  const t = shareTotals([
    { savingMinutes: 45, consecutive: true },
    { savingMinutes: 5, consecutive: false },
  ]);
  assert.deepEqual(t, { pairs: 2, minutes: 50, alreadyMinutes: 45, pendingMinutes: 5 });
});
