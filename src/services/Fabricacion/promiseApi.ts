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
  materials: PromiseMaterials;
  /** Entrega contando con cuándo llega el material; null si no se sabe. earliestFinish y recommendedDate son las teóricas del taller. */
  viable: { finish: string; marginDays: number; recommendedDate: string; meetsTarget: boolean | null; meetsMargin: boolean | null } | null;
  /** Solo si se pide «Optimizar por lotes». */
  lots?: PromiseLots;
  /** Cuántas unidades llegan a la fecha pedida, con su margen, y qué pasa con el resto. Solo si se indica esa fecha. */
  partial?: PromisePartial;
};

/** COMPLETE: llegan todas. PARTIAL: llega una parte. UNSURE: ninguna que se pueda asegurar. */
export type PartialStatus = "COMPLETE" | "PARTIAL" | "UNSURE";
export type PartialReason = { type: "TPI" | "COMPONENT" | "CERTIFICATE" | "CAPACITY" | "OPERATORS" | "WAIT" | "TEST" | "SPLIT" | "OTHERS"; text: string };
export type PartialLine = {
  line: number;
  productCode: string;
  asked: number | string;
  /** Terminado, libre y que se puede expedir ya. */
  stock: number | string;
  make: number | string;
  deliverable: number | string;
  pending: number | string;
  /** Próxima entrega de lo pendiente, con margen; null si no se sabe. */
  next: string | null;
  undated: number | string;
  /** Proceso que no se divide: lo que llegaría si se pidiera solo eso. */
  alone: number | string | null;
  status: PartialStatus;
  reasons: PartialReason[];
  /** Ya fabricado y sin poder salir. No cuenta como entregable ni baja lo que el plan fabrica. */
  retained?: PartialRetained[];
  /** De lo que falta, cuánto cubriría lo retenido si se liberase. */
  ifReleased?: number | string;
};
export type PartialRetained = {
  type: "INSPECTION" | "LABORATORY" | "CERTIFICATE" | "INCIDENT" | "SCRAP" | "WAIT" | "STORED";
  quantity: number | string;
  /** De otro pedido u otra orden. */
  reserved: boolean;
  reasons: string[];
  /** Cuándo dejaría de estar retenido; null si no se sabe. */
  date: string | null;
  /** La fecha depende de lo que resuelva Calidad; si no, es una espera que acaba sola. */
  conditional: boolean;
};
export type PartialDelivery = { line: number; productCode: string; source: "STOCK" | "MAKE"; date: string | null; finish: string | null; quantity: number | string; cumulative: number | string; onTime: boolean; orders: (number | string)[]; conditions: string[] };
export type PromisePartial = { status: PartialStatus; lines: PartialLine[]; deliveries: PartialDelivery[]; exact: boolean; affected: string[] };
export const PARTIAL_STATUS: Record<PartialStatus, { label: string; severity: string }> = {
  COMPLETE: { label: "Entrega completa", severity: "success" },
  PARTIAL: { label: "Entrega parcial", severity: "warn" },
  UNSURE: { label: "No se puede asegurar", severity: "danger" },
};
export const RETAINED_TYPE: Record<PartialRetained["type"], string> = {
  INSPECTION: "Inspección", LABORATORY: "Laboratorio", CERTIFICATE: "Certificado", INCIDENT: "Incidencia", SCRAP: "Desechado", WAIT: "Espera", STORED: "Calidad",
};
const units = (n: number | string) => Number(n).toLocaleString("es-ES", { maximumFractionDigits: 6 });
/** De dónde sale lo pedido: en stock, hecho pero retenido y por fabricar. Suma lo solicitado. */
export function partialOrigin(l: Pick<PartialLine, "stock" | "make" | "ifReleased" | "retained">) {
  const stock = Number(l.stock), held = Number(l.ifReleased ?? 0), make = Math.round((Number(l.make) - held) * 1e6) / 1e6;
  if (!stock && !held && !l.retained?.length) return "Todas por fabricar";
  return [stock > 0 && `${units(stock)} en stock`, held > 0 && `${units(held)} ya ${held === 1 ? "fabricada, retenida" : "fabricadas, retenidas"}`, make > 0 && `${units(make)} por fabricar`].filter(Boolean).join("; ");
}
/** Cuándo dejaría de estar retenido, y bajo qué condición. */
export function retainedDate(r: PartialRetained): { text: string; note: string | null } {
  if (r.type === "SCRAP") return { text: "No se liberará", note: null };
  if (!r.date) return { text: "Sin fecha", note: null };
  return r.conditional ? { text: `Podría salir el ${promiseDate(r.date, true)}`, note: "Si Calidad lo aprueba" } : { text: `Disponible el ${promiseDate(r.date, true)}`, note: null };
}
export const PARTIAL_REASON: Record<PartialReason["type"], string> = {
  TPI: "Inspección", COMPONENT: "Componente", CERTIFICATE: "Certificado", CAPACITY: "Capacidad", OPERATORS: "Operarios", WAIT: "Espera", TEST: "Ensayos", SPLIT: "Lotes", OTHERS: "Otras órdenes",
};

export type PromiseMaterials = {
  /** READY: está todo. EXPECTED: falta algo con llegada fiable. UNKNOWN: de algo no se sabe cuándo llega. */
  status: "READY" | "EXPECTED" | "UNKNOWN";
  arrival: string | null;
  lines: { code: string; description: string | null; needed: number | string; available: number | string; missing: number | string; expectedDate: string | null; source: string | null; reason: string | null }[];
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
/**
 * Qué se dice de la fecha pedida. Se mira la entrega viable, no la teórica del taller: sin saber cuándo llegan los componentes no se afirma que lleguemos.
 */
export function promiseVerdict(r: Pick<PromiseResult, "meetsTarget" | "meetsMargin" | "conditions">, materials: PromiseMaterials["status"] = "READY") {
  if (!r.meetsTarget) return { text: "No llegamos", tone: "is-bad" };
  if (materials === "UNKNOWN") return { text: "No se puede asegurar", tone: "is-conditional" };
  if (r.conditions?.length) return { text: "Solo si Calidad aprueba a tiempo", tone: "is-conditional" };
  // El taller acaba a tiempo, pero la fecha recomendada se pasa de la pedida: no es un «Llegamos» que se pueda prometer.
  if (r.meetsMargin === false) return { text: "Llegamos, pero sin margen", tone: "is-conditional" };
  return materials === "EXPECTED" ? { text: "Llegamos si el material llega a tiempo", tone: "is-conditional" } : { text: "Llegamos", tone: "is-ok" };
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
