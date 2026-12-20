/** Seguimiento de pedidos a proveedor: tipos, textos y filtros. Solo presentación: la situación de cada pedido la calcula el Back. */
export type TrackSituation = "DRAFT" | "LATE" | "PARTIAL" | "WAITING" | "RECEIVED";
export type TrackFilter = "ALL" | "LATE" | "SOON" | "WAITING" | "PARTIAL" | "RECEIVED" | "DRAFT" | "NOTSENT";

export interface TrackLine { lineId: number; productCode: string; description: string; ordered: number; received: number; pending: number; inDraftReceipt: number; percent: number }
export interface TrackDelivery { pkid: number; code: string; date: string | null; draft: boolean; supplierCode: string | null; total: number; quantity: number }
export interface TrackOrder {
  pkid: number; code: string; createDate: string | null; supplierId: number; supplierName: string; draft: boolean; reference: string | null;
  expectedDate: string | null; sentDate: string | null; notSent: boolean; total: number; situation: TrackSituation; daysLate: number; daysToArrival: number | null;
  dueSoon: boolean; ordered: number; received: number; pending: number; percent: number; lines: TrackLine[]; deliveries: TrackDelivery[];
}
export interface TrackSummary { late: number; dueSoon: number; waiting: number; partial: number; received: number; draft: number; notSent: number; pendingUnits: number }
export interface TrackResult { today: string; truncated: boolean; summary: TrackSummary; orders: TrackOrder[] }

export const SITUATION_LABELS: Record<TrackSituation, string> = { DRAFT: "Borrador", LATE: "Atrasado", PARTIAL: "Llega parcial", WAITING: "Esperando", RECEIVED: "Recibido" };

export function situationSeverity(s: TrackSituation): "secondary" | "danger" | "warn" | "info" | "success" {
  return s === "LATE" ? "danger" : s === "PARTIAL" ? "warn" : s === "WAITING" ? "info" : s === "RECEIVED" ? "success" : "secondary";
}

/** Texto de la llegada: «Llega hoy», «Llega en 3 días», «6 días de retraso», «Sin fecha de entrega». */
export function etaText(o: Pick<TrackOrder, "situation" | "daysLate" | "daysToArrival" | "expectedDate">): string {
  if (o.situation === "RECEIVED") return "Recibido";
  if (o.situation === "DRAFT") return "Sin pedir todavía";
  if (o.situation === "LATE") return o.daysLate === 1 ? "1 día de retraso" : `${o.daysLate} días de retraso`;
  if (o.daysToArrival == null) return "Sin fecha de entrega";
  if (o.daysToArrival === 0) return "Llega hoy";
  return o.daysToArrival === 1 ? "Llega mañana" : `Llega en ${o.daysToArrival} días`;
}

const norm = (v: string | null | undefined) => (v ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Filtra por tarjeta (situación), proveedor y texto (pedido, proveedor, referencia, artículo o albarán). */
export function filterOrders(orders: TrackOrder[], filter: TrackFilter, supplierId: number | null, query: string): TrackOrder[] {
  const q = norm(query.trim());
  return orders.filter((o) => {
    if (supplierId != null && o.supplierId !== supplierId) return false;
    if (filter === "LATE" && o.situation !== "LATE") return false;
    if (filter === "SOON" && !o.dueSoon) return false;
    if (filter === "WAITING" && o.situation !== "WAITING") return false;
    if (filter === "PARTIAL" && o.situation !== "PARTIAL") return false;
    if (filter === "RECEIVED" && o.situation !== "RECEIVED") return false;
    if (filter === "DRAFT" && o.situation !== "DRAFT") return false;
    if (filter === "NOTSENT" && !o.notSent) return false;
    if (!q) return true;
    const haystack = [o.code, o.supplierName, o.reference, ...o.lines.map((l) => `${l.productCode} ${l.description}`), ...o.deliveries.map((d) => `${d.code} ${d.supplierCode ?? ""}`)].map(norm).join(" ");
    return haystack.includes(q);
  });
}

/** Proveedores presentes en los pedidos, ordenados por nombre, para el selector. */
export function supplierOptions(orders: TrackOrder[]): { label: string; value: number }[] {
  const map = new Map<number, string>();
  for (const o of orders) map.set(o.supplierId, o.supplierName);
  return [...map.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "es"));
}
