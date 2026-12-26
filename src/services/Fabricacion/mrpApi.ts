export interface MrpShortfall { orderCode: string; customer: string; date: string | null; quantity: number }

export interface MrpDemandLine { orderCode: string; customer: string; date: string | null; quantity: number; reserved: number; fromPool: number; missing: number }

export interface MrpProposal {
  demandLines?: MrpDemandLine[];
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
  estimatedRelease: string;
  estimatedEnd: string;
  leadDays: number;
  strategy: string;
  /** false en fabricación externa: entra en el cálculo, pero todavía no se puede solicitar. */
  requestable: boolean;
  late: boolean;
  undatedQuantity: number;
  shortfalls: MrpShortfall[];
}

export interface MrpResult { days: number; today: string; lines: number; dismissedLines?: number; proposals: MrpProposal[]; warnings: string[]; issues?: MrpIssue[] }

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

export const MRP_STRATEGY_LABELS: Record<string, string> = {
  MAKE: "Fabricación interna", SUBCONTRACT: "Fabricación externa", MAKE_OR_BUY: "Fabricación o compra",
};

export interface MrpBucket { label: string; quantity: number; items: number; kind: "late" | "week" | "undated" }

const dayNumber = (iso: string) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);

/**
 * Reparte lo que hay que fabricar según la fecha límite de lanzamiento: lo que ya va tarde, cada semana del horizonte y lo que no tiene fecha.
 * Sirve para ver de un vistazo cuándo se concentra la carga. Los tramos sin nada se conservan para que el eje sea siempre el mismo.
 */
export function mrpBuckets(proposals: Pick<MrpProposal, "quantity" | "late" | "releaseDate">[], today: string, days: number): MrpBucket[] {
  const base = dayNumber(today);
  const weeks = Math.max(1, Math.ceil(days / 7));
  const label = (week: number) => {
    const d = new Date((base + week * 7) * 86400000);
    return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  const out: MrpBucket[] = [{ label: "Atrasado", quantity: 0, items: 0, kind: "late" }];
  for (let w = 0; w < weeks; w++) out.push({ label: label(w), quantity: 0, items: 0, kind: "week" });
  out.push({ label: "Sin fecha", quantity: 0, items: 0, kind: "undated" });
  for (const p of proposals) {
    let index: number;
    if (p.late) index = 0;
    else if (!p.releaseDate) index = out.length - 1;
    else index = 1 + Math.min(weeks - 1, Math.max(0, Math.floor((dayNumber(p.releaseDate) - base) / 7)));
    out[index].quantity += p.quantity;
    out[index].items += 1;
  }
  return out;
}

export interface MrpDismissal {
  id: number; orderCode: string; productCode: string; productDescription: string | null;
  dismissed: number | string; pending: number | string; hidden: number | string; effective: boolean;
  reason: string; createdAt: string | null; createdBy: string | null;
}

export interface MrpIssue { type: string; productCode: string; productDescription: string | null; orderCode: string | null; customer: string | null; lineId?: number | null; detail: string }

export const MRP_ISSUE_LABELS: Record<string, string> = {
  OTHER_UNIT: "Unidad de medida",
  LINE_UNIT: "Unidad de la línea",
  NO_ROUTE: "Sin ruta de fabricación",
  LABORATORY: "En laboratorio",
};
