/** Respuesta de «¿Cuándo puedo entregar?» (GET /WebGetManufacturingPromise). */
export type PromisePhase = {
  operators?: (string | null)[];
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
  /** El taller acaba en la fecha pedida o antes, sin contar el margen. */
  meetsTarget: boolean | null;
  /** También llega la fecha recomendada, que lleva el margen. */
  meetsMargin?: boolean | null;
  targetDate: string | null;
  problem: string | null;
  /** No hay fecha porque una inspección externa no la tiene. */
  qualityHold?: boolean;
  /** De qué inspecciones depende la fecha. */
  conditions?: string[];
  lines: PromiseLine[];
  warnings: string[];
  affected: PromiseAffected[];
  /** Solo si se pide «Optimizar por lotes». */
  lots?: PromiseLots;
};

/** Un escenario, entero o por lotes. finish es el fin en el taller; recommendedDate, con margen. */
export type PromiseScenario = {
  lots: { line: number; productCode: string; quantity: number | string; start: string | null; productionFinish: string | null; finish: string | null; phases: (PromisePhase & { waitMinutes: number | null; setupMinutes: number })[] }[];
  finish: string | null;
  marginDays: number | null;
  recommendedDate: string | null;
  meetsTarget: boolean | null;
  meetsMargin: boolean | null;
  workMinutes: number;
  setupMinutes: number;
  waitMinutes: number;
  queueMinutes: number;
  bottleneck: { operation: string; machines: number; workMinutes: number } | null;
  affected: PromiseAffected[];
};
export type PromiseLots = {
  /** BETTER: conviene dividir. REQUIRED: hay que dividir por el máximo por lote. NOT_WORTH: no conviene. NOT_POSSIBLE: el proceso o la cantidad no lo permiten. */
  status: "BETTER" | "REQUIRED" | "NOT_WORTH" | "NOT_POSSIBLE";
  reason: string | null;
  skipped: string[];
  whole: PromiseScenario;
  split: PromiseScenario | null;
  savedMinutes: number;
  extraSetupMinutes: number;
  extraWorkMinutes: number;
  tried: { lots: number; sizes: string; finish: string; workMinutes: number }[];
  trials: number;
  exhaustive: boolean;
  notes: string[];
};
export type ProcessSplit = { processId: number; code: string; allowed: boolean; min: number | null; max: number | null; by: string | null; at: string | null };

/** 100 → "1 h 40 min". */
export function promiseMinutes(minutes: number) {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

/** Las inspecciones de todas las líneas, una vez cada una. */
export const promiseInspections = (lines: PromiseLine[]) => [...new Map(lines.flatMap((l) => (l.inspections ?? []).map((i) => [i.controlId, { ...i, productCode: l.productCode }] as const))).values()];
/** Qué se dice de la fecha pedida. Nunca «Llegamos» si faltan materiales o si depende de Calidad. */
export function promiseVerdict(r: Pick<PromiseResult, "meetsTarget" | "meetsMargin" | "conditions">, materials: boolean) {
  if (!r.meetsTarget) return { text: "No llegamos", tone: "is-bad" };
  if (materials) return { text: "Pendiente de materiales", tone: "is-conditional" };
  if (r.conditions?.length) return { text: "Solo si Calidad aprueba a tiempo", tone: "is-conditional" };
  // El taller acaba a tiempo, pero la fecha recomendada se pasa de la pedida: no es un «Llegamos» que se pueda prometer.
  return r.meetsMargin === false ? { text: "Llegamos, pero sin margen", tone: "is-conditional" } : { text: "Llegamos", tone: "is-ok" };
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
