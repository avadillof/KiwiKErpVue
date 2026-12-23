import { ordGet, type PlanRow } from "./ordersApi";

/** Historia del plan: fotos diarias que guarda el Back y su comparación con el plan de ahora. */
export type PlanSnapshot = { day: string; takenAt: string };
export type OrderState = "LATER" | "EARLIER" | "SAME" | "LOST" | "FOUND" | "DONE" | "CANCELLED" | "OUT" | "NEW";
export type OrderChange = {
  orderId: number; orderCode: string; productCode: string | null; targetDate: string | null;
  /** Fin previsto en la foto y ahora (en las terminadas, el fin real). */
  before: string | null; after: string | null; deltaMinutes: number | null; lateBefore: boolean; lateAfter: boolean; state: OrderState;
};
export type PlanChanges = { day: string; takenAt: string; now: string; orders: OrderChange[] };
export type HistoryStep = { day: string; finish: string | null; state: OrderState | "FIRST" };
export type SnapshotPhase = { pkid: number; code: string; operation: string | null; start: string | null; end: string | null };

export const listSnapshots = () => ordGet<PlanSnapshot[]>("/WebGetManufacturingPlanSnapshots");
export const planChanges = (day: string) => ordGet<PlanChanges>("/WebGetManufacturingPlanChanges", { day });
export const orderHistory = (orderId: number, day: string) => ordGet<{ steps: HistoryStep[]; phases: SnapshotPhase[] }>(`/WebGetManufacturingPlanOrderHistory/${orderId}`, { day });

export const STATE_LABEL: Record<OrderState, string> = {
  LATER: "Se retrasa", EARLIER: "Se adelanta", SAME: "Mismo día", LOST: "Sin hueco ahora", FOUND: "Ya tiene hueco", DONE: "Terminada", CANCELLED: "Anulada", OUT: "Fuera del plan", NEW: "Nueva",
};
export const STATE_SEVERITY: Record<OrderState, string> = {
  LATER: "warn", EARLIER: "success", SAME: "secondary", LOST: "danger", FOUND: "success", DONE: "success", CANCELLED: "secondary", OUT: "secondary", NEW: "info",
};
const RANK: OrderState[] = ["LOST", "LATER", "EARLIER", "FOUND", "NEW", "DONE", "CANCELLED", "OUT", "SAME"];

/** Primero lo que hay que mirar: las que pasan a llegar tarde, luego las que más se retrasan. */
export function sortChanges(rows: OrderChange[]): OrderChange[] {
  const newlyLate = (row: OrderChange) => Number(row.lateAfter && !row.lateBefore && row.state !== "NEW");
  return [...rows].sort((a, b) => newlyLate(b) - newlyLate(a) || RANK.indexOf(a.state) - RANK.indexOf(b.state)
    || Math.abs(b.deltaMinutes ?? 0) - Math.abs(a.deltaMinutes ?? 0) || a.orderCode.localeCompare(b.orderCode));
}

/** Días naturales entre el fin de antes y el de ahora: «3 días más tarde». Vacío si no cambia de día o falta alguno. */
export function dayShift(before: string | null, after: string | null): string {
  if (!before || !after) return "";
  const days = Math.round((Date.parse(`${after.slice(0, 10)}T00:00:00Z`) - Date.parse(`${before.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
  if (!days) return "";
  return `${Math.abs(days)} ${Math.abs(days) === 1 ? "día" : "días"} ${days > 0 ? "más tarde" : "antes"}`;
}

export type PhaseChange = SnapshotPhase & { now: string | null; state: "SAME" | "LATER" | "EARLIER" | "OUT" | "LOST" };
/** Cada fase de la foto con su inicio de ahora. Las que ya no están en el plan se han terminado o se han quitado de la orden. */
export function phaseChanges(phases: SnapshotPhase[], rows: Pick<PlanRow, "pkid" | "start">[]): PhaseChange[] {
  const current = new Map(rows.map((row) => [row.pkid, row]));
  return phases.map((phase) => {
    const row = current.get(phase.pkid);
    const now = row?.start ?? null;
    const [a, b] = [phase.start?.slice(0, 10) ?? "", now?.slice(0, 10) ?? ""];
    return { ...phase, now, state: !row ? "OUT" : !now ? "LOST" : !a || a === b ? "SAME" : b > a ? "LATER" : "EARLIER" };
  });
}
