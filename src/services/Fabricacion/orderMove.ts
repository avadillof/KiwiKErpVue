import { ordPost } from "./ordersApi";

export type MoveScope = "ORDER" | "TREE";

export type MoveChange = {
  orderId: number; orderCode: string; productCode: string | null; moved: boolean; targetDate: string | null;
  startBefore: string | null; startAfter: string | null; finishBefore: string | null; finishAfter: string | null;
  deltaMinutes: number | null; lateDaysBefore: number; lateDaysAfter: number; getsLate: boolean;
};
export type MoveResult = {
  day: string | null; scope: MoveScope; movedStart: string | null; movedPhases: number; keptPhases: number; orders: MoveChange[];
  /** Órdenes que pasan a incumplir su fecha (o la incumplen por más días). */
  late: string[];
  /** Fases que se quedarían sin hueco: con alguna, el Back no guarda. */
  lost: string[];
  conflicts: string[];
  warnings: string[];
};

/** Día nulo = quitar el día: la orden vuelve a colocarse lo antes posible. La vista previa no guarda nada. */
export const previewMove = (orderId: number, day: string | null, scope: MoveScope) =>
  ordPost<MoveResult>(`/WebPreviewMoveManufacturingOrder/${orderId}`, { day, scope });
export const saveMove = (orderId: number, day: string | null, scope: MoveScope, acceptLate: boolean) =>
  ordPost<MoveResult>(`/WebMoveManufacturingOrder/${orderId}`, { day, scope, acceptLate });

/** «2 días más tarde», «3 h antes», «igual»: cuánto se mueve el fin de una orden. */
export function shiftText(minutes: number | null): string {
  if (minutes === null) return "";
  const abs = Math.abs(minutes);
  if (abs < 5) return "igual";
  const days = Math.round(abs / 1440);
  const amount = abs >= 1440 ? `${days} ${days === 1 ? "día" : "días"}` : abs >= 60 ? `${Math.round(abs / 60)} h` : `${abs} min`;
  return `${amount} ${minutes > 0 ? "más tarde" : "antes"}`;
}
