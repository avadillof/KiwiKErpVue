/** Tipos y textos de «Necesidades de material» (solo lectura: lo calcula el Back, aquí solo se muestra). */
export interface ReqMake { kind: "MAIN" | "SUB"; productId: number; code: string; description: string | null; quantity: number; neededDate: string | null; releaseDate: string | null; late: boolean; sources: string[] }
export interface ReqPhantom { code: string; parentCode: string; quantity: number }
export interface ReqComponent {
  productId: number; code: string; description: string | null; needed: number; firstDate: string | null; sources: string[];
  physical: number; reserved: number; free: number; reservable: number; onOrder: number; fromOrders: number; missing: number;
  status: "STOCK" | "ORDERED" | "MISSING"; purchasable: boolean; supplier: string | null; leadDays: number | null; leadDefaulted: boolean; orderBy: string | null; impossible: boolean;
}
export interface ReqAlert { type: string; severity: "error" | "warn" | "info"; code: string; text: string }
export interface ReqResult {
  days: number; today: string; makes: ReqMake[]; phantoms: ReqPhantom[]; components: ReqComponent[]; alerts: ReqAlert[];
  summary: { makes: number; phantoms: number; components: number; missing: number; alerts: number };
}

export const REQ_HORIZONS = [
  { value: 7, label: "7 días" }, { value: 15, label: "15 días" }, { value: 30, label: "30 días" }, { value: 60, label: "60 días" }, { value: 90, label: "90 días" },
];

export const REQ_STATUS_LABELS: Record<ReqComponent["status"], string> = { STOCK: "Cubierto", ORDERED: "Pedido en camino", MISSING: "Falta" };

export function reqStatusSeverity(status: ReqComponent["status"]): "success" | "info" | "danger" {
  return status === "STOCK" ? "success" : status === "ORDERED" ? "info" : "danger";
}

export function reqAlertSeverity(severity: ReqAlert["severity"]): "error" | "warn" | "info" {
  return severity === "error" ? "error" : severity === "warn" ? "warn" : "info";
}

/** Filtra los componentes por estado; «ALL» los deja todos. */
export function filterComponents(rows: ReqComponent[], status: "ALL" | ReqComponent["status"]): ReqComponent[] {
  return status === "ALL" ? rows : rows.filter((r) => r.status === status);
}
