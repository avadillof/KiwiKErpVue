/** Respuesta de «¿Cuándo puedo entregar?» (GET /WebGetManufacturingPromise). */
export type PromisePhase = {
  operation: string | null;
  resource: string | null;
  start: string | null;
  end: string | null;
  workMinutes: number | null;
  issue: string | null;
  noTimes: boolean | null;
};

export type PromiseAffected = {
  orderCode: string | null;
  productCode: string | null;
  targetDate: string | null;
  baseFinish: string | null;
  newFinish: string | null;
  baseLateDays: number | null;
  newLateDays: number | null;
};

/** OF confirmada del artículo con la ruta congelada desactualizada o sin centro; `canRefresh` dice si se puede actualizar a la revisión vigente. */
export type PromiseOrder = {
  id: number;
  code: string;
  quantity: number | string;
  reason: string;
  canRefresh: boolean;
  refreshIssue: string | null;
};

export type PromiseInspection = { controlId: number; name: string; mode: "HOLD" | "WITNESS" | "DOCUMENT"; body: string | null; expected: string | null };

export type PromiseLine = {
  productId: number;
  productCode: string;
  productDescription: string | null;
  quantity: number | string;
  earliestFinish: string | null;
  earliestDate: string | null;
  problem: string | null;
  phases: PromisePhase[];
  orders?: PromiseOrder[];
  /** Inspecciones externas obligatorias del artículo. expected: respuesta supuesta en esta consulta. */
  inspections?: PromiseInspection[];
};

export type PromiseResult = {
  priority: number;
  marginPercent: number;
  earliestFinish: string | null;
  earliestDate: string | null;
  marginDays: number | null;
  recommendedDate: string | null;
  meetsTarget: boolean | null;
  targetDate: string | null;
  problem: string | null;
  /** No hay fecha porque una inspección externa no la tiene. */
  qualityHold?: boolean;
  /** De qué inspecciones depende la fecha. */
  conditions?: string[];
  lines: PromiseLine[];
  warnings: string[];
  affected: PromiseAffected[];
};

/** Las inspecciones de todas las líneas, una vez cada una. */
export const promiseInspections = (lines: PromiseLine[]) => [...new Map(lines.flatMap((l) => (l.inspections ?? []).map((i) => [i.controlId, { ...i, productCode: l.productCode }] as const))).values()];
/** Qué se dice de la fecha pedida. Nunca «Llegamos» si faltan materiales o si depende de Calidad. */
export function promiseVerdict(r: Pick<PromiseResult, "meetsTarget" | "conditions">, materials: boolean) {
  if (!r.meetsTarget) return { text: "No llegamos", tone: "is-bad" };
  if (materials) return { text: "Pendiente de materiales", tone: "is-conditional" };
  return r.conditions?.length ? { text: "Solo si Calidad aprueba a tiempo", tone: "is-conditional" } : { text: "Llegamos", tone: "is-ok" };
}

/** "2026-12-10" o "2026-12-10T08:30" → "10/12/2026" (con hora si la trae). */
export function promiseDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const [d, t] = value.replace(" ", "T").split("T");
  const [y, m, day] = d.split("-");
  if (!y || !m || !day) return value;
  const date = `${day}/${m}/${y}`;
  return withTime && t ? `${date} ${t.substring(0, 5)}` : date;
}

/** Vista previa de «Corregir la ruta» (GET /WebGetManufacturingRouteFixPreview). */
export type RouteFixOperation = { id: number; sequence: number; phase: string; centerId: number | null; centerName: string | null; problem: string | null; allowedCenterIds?: number[]; preferredCenterId?: number | null };
export type RouteFixCenter = { id: number; code: string; name: string; external: boolean; machines: number };
export type RouteFixPreview = {
  revisionId: number;
  revision: string;
  status: string;
  processId: number;
  processCode: string;
  processDescription: string;
  products: { id: number; code: string; description: string | null }[];
  productCount: number;
  operations: RouteFixOperation[];
  pendingOperations: number;
  centers: RouteFixCenter[];
  canFix: boolean;
};
export type RouteFixResult = { revisionId: number; revision: string; processCode: string; previousRevision: string; status?: string; products: number };
