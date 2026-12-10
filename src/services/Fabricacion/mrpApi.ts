export interface MrpShortfall { orderCode: string; customer: string; date: string | null; quantity: number }

export interface MrpProposal {
  productId: number;
  productCode: string;
  productDescription: string | null;
  demand: number;
  covered: number;
  stock: number;
  openOrders: number;
  requests: number;
  quantity: number;
  neededDate: string | null;
  releaseDate: string | null;
  leadDays: number;
  late: boolean;
  undatedQuantity: number;
  shortfalls: MrpShortfall[];
}

export interface MrpResult { days: number; today: string; lines: number; proposals: MrpProposal[]; warnings: string[] }

export const MRP_HORIZONS = [
  { value: 7, label: "7 días" },
  { value: 15, label: "15 días" },
  { value: 30, label: "30 días" },
  { value: 60, label: "60 días" },
  { value: 90, label: "90 días" },
];

/** Estado de la propuesta para la tabla: tarde (ya debería haberse lanzado), sin fecha o a tiempo. */
export function mrpTiming(p: Pick<MrpProposal, "late" | "releaseDate">): "late" | "undated" | "ok" {
  if (p.late) return "late";
  return p.releaseDate ? "ok" : "undated";
}

/** Texto corto de lo que ya cubre parte de la demanda (para el detalle de la fila). */
export function mrpCoverageText(p: Pick<MrpProposal, "stock" | "openOrders" | "requests">, fmt: (n: number) => string): string {
  return `Stock ${fmt(Math.max(0, p.stock))} · OF abiertas ${fmt(p.openOrders)} · Solicitudes ${fmt(p.requests)}`;
}
