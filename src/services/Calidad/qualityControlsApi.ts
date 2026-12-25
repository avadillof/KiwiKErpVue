/** Cliente de los controles de calidad en las órdenes de trabajo. Si un resultado cumple y quién puede seguir lo decide el Back. */
import { backendUrl } from "@/services/backendUrl";
import { HrApiError, hrMessage } from "@/services/RecursosHumanos/hrApi";
import { useAuthStore } from "@/stores/authStore";
import { qualityChanged } from "./qualityLive";


export type PointKind = "NUMBER" | "CHECK" | "TEXT";
export type Point = { position?: number; name: string; kind: PointKind; unit: string | null; min: number | null; max: number | null };
/** Qué pasa mientras se espera a un organismo externo, dónde se inspecciona y qué. En un control propio, external es falso y lo demás va vacío. */
export type InspectionMode = "HOLD" | "WITNESS" | "DOCUMENT";
export type InspectionPlace = "FACTORY" | "LAB" | "SPECIMEN" | "PAPER";
export type InspectionScope = "UNIT" | "ORDER" | "SOME";
export type Inspection = { external: boolean; mode: InspectionMode | null; place: InspectionPlace | null; scope: InspectionScope | null; sampleSize: number | null; body: string | null };
/** Una convocatoria. expected: día en que se espera la respuesta. */
export type Visit = {
  id: number; version: number; whole: boolean; body: string; reference: string | null; expected: string | null; notes: string | null; status: "OPEN" | "DONE" | "CANCELLED";
  specimen: string | null; destination: string | null; specimenAt: string | null; specimenBy: string | null; createdAt: string; createdBy: string;
  units: { unitId: number; outAt: string | null; outBy: string | null; backAt: string | null; backBy: string | null; backNote: string | null }[];
};
export type Situation = "FAILED" | "WAITING" | "LATE" | "OUT" | "UNPLANNED" | "NODATE" | "PLANNED" | "DONE";
export type InspectionRow = { id: number; orderId: number; order: string; orderStatus: string; productCode: string; product: string; name: string; mode: InspectionMode; place: InspectionPlace; scope: InspectionScope; sampleSize: number | null; body: string | null; workOrder: string; status: string; phase: string | null; situation: Situation; expected: string | null; why: string | null; todo: number; waiting: number; failed: number; passed: number; outside: number };
export type QualityControl = { id: number; version: number; code: string; name: string; perUnit: boolean; byQuality: boolean; needsFile: boolean; needsInstrument: boolean; instructions: string | null; active: boolean; uses: number; points: Point[] } & Inspection;
export type ControlInput = Omit<QualityControl, "id" | "version" | "uses"> & { version?: number };
/** A qué clase o artículo se le hace un control y en qué fase. excluded: el artículo se quita uno que hereda. */
export type ControlRule = { id: number; version: number; controlId: number; classId: number | null; productId: number | null; owner: string; phaseId: number | null; phase: string | null; excluded: boolean; controlCode: string; controlName: string };
export type QualitySetup = { controls: QualityControl[]; rules: ControlRule[]; phases: { id: number; name: string }[] };
export type ResultState = "WAITING" | "OK" | "NOK" | "REPEAT" | "CONCESSION" | "WAIVED" | "SCRAPPED";
export type Result = {
  id: number; unitId: number | null; attempt: number; conforming: boolean | null; state: ResultState; instrument: string | null; notes: string | null; madeAt: string; madeBy: string; reviewedAt: string | null; reviewedBy: string | null; reviewNote: string | null;
  /** Del acta de una inspección externa; sample: unidades de la muestra. */ inspectedOn: string | null; inspector: string | null; reference: string | null; sample: number[];
  values: { position: number; number: number | null; text: string | null; conforming: boolean | null }[]; files: { id: number; name: string; contentType: string }[];
};
export type OrderControl = {
  id: number; code: string; name: string; perUnit: boolean; byQuality: boolean; needsFile: boolean; needsInstrument: boolean; instructions: string | null; sequence: number; phase: string | null; workOrderId: number; workOrder: string; status: string;
  /** Unidades que ya han superado los controles de las fases anteriores. */ arriving: number[]; points: Required<Point>[]; results: Result[]; incidents: { id: number; version: number; code: string; unitId: number | null; status: "OPEN" | "CLOSED" }[]; inspections: Visit[];
} & Inspection;
export type Unit = { id: number; number: number; serial: string | null; scrapped: boolean; delivered: boolean };
export type OrderControls = { orderId: number; order: string; productCode: string; product: string; status: string; units: Unit[]; controls: OrderControl[] };
export type BoardRow = { id: number; orderId: number; order: string; productCode: string; product: string; code: string; name: string; perUnit: boolean; byQuality: boolean; workOrder: string; workOrderId: number; status: string; todo: number; waiting: number; failed: number; passed: number };
/** Material de una fase empezada que la unidad podía llevar ya puesto. */
export type ScrapLot = { lot: string; locationId: number; location: string; available: number };
export type ScrapMaterial = { materialId: number; code: string; description: string | null; uom: string | null; max: number; serialized: boolean; lotControlled: boolean; serials: string[]; lots: ScrapLot[] };
export type ScrapUse = { materialId: number; quantity?: number; serials?: string[]; lot?: string; locationId?: number };
export type Decision = "RETEST" | "REWORK" | "CONCESSION" | "SCRAP";
export type ResultInput = { controlId: number; unitIds: number[]; values: { position: number; number?: number | null; check?: boolean | null; text?: string | null }[]; instrument: string | null; notes: string | null; inspectedOn?: string; inspector?: string | null; reference?: string | null };

type Look = { label: string; severity: "warn" | "info" | "success" | "danger" | "secondary" };
export const RESULT: Record<ResultState, Look> = {
  WAITING: { label: "Por validar", severity: "info" }, OK: { label: "Conforme", severity: "success" }, NOK: { label: "No conforme", severity: "danger" },
  REPEAT: { label: "A repetir", severity: "warn" }, CONCESSION: { label: "Por concesión", severity: "success" },
  WAIVED: { label: "Con renuncia", severity: "secondary" }, SCRAPPED: { label: "Desechada", severity: "secondary" },
};
export const MODE: { value: InspectionMode; label: string; help: string }[] = [
  { value: "HOLD", label: "Punto de parada", help: "Las fases siguientes esperan a la aprobación." },
  { value: "WITNESS", label: "Punto de presencia", help: "Si el inspector no acude, se puede seguir con una renuncia por escrito." },
  { value: "DOCUMENT", label: "Control documental", help: "Se fabrica sin esperar, pero no se expide hasta tener el certificado." },
];
export const PLACE: { value: InspectionPlace; label: string; help: string }[] = [
  { value: "FACTORY", label: "En fábrica", help: "El inspector viene. No se mueve nada." },
  { value: "LAB", label: "En un laboratorio", help: "Sale la unidad y vuelve la misma." },
  { value: "SPECIMEN", label: "Con una probeta o muestra", help: "Se anota qué se extrae y a dónde va. No tiene que volver." },
  { value: "PAPER", label: "Solo documentos", help: "Se revisa el expediente, no el producto." },
];
export const SCOPE: { value: InspectionScope; label: string }[] = [{ value: "UNIT", label: "Cada unidad" }, { value: "ORDER", label: "Toda la orden de una vez" }, { value: "SOME", label: "Una muestra que representa a todas" }];
export const SITUATION: Record<Situation, Look & { order: number }> = {
  FAILED: { label: "No conforme", severity: "danger", order: 0 }, LATE: { label: "Sin respuesta a tiempo", severity: "danger", order: 1 }, WAITING: { label: "Por validar", severity: "info", order: 2 },
  UNPLANNED: { label: "Sin convocar", severity: "warn", order: 3 }, NODATE: { label: "Sin fecha", severity: "warn", order: 4 }, OUT: { label: "En el laboratorio", severity: "info", order: 5 },
  PLANNED: { label: "Convocada", severity: "secondary", order: 6 }, DONE: { label: "Resuelta", severity: "success", order: 7 },
};
export const named = <T extends string>(list: { value: T; label: string }[], value: T | null) => list.find((x) => x.value === value)?.label ?? "";
export const scopeText = (c: Pick<Inspection, "scope" | "sampleSize">) => (c.scope === "SOME" ? `Una muestra de ${c.sampleSize}` : named(SCOPE, c.scope));
/** Unidades que están ahora mismo en el laboratorio. */
export const outside = (c: OrderControl) => c.inspections.flatMap((v) => v.units.filter((u) => u.outAt && !u.backAt).map((u) => u.unitId));
export const POINT_KINDS: { value: PointKind; label: string }[] = [{ value: "NUMBER", label: "Medida con límites" }, { value: "CHECK", label: "Cumple o no cumple" }, { value: "TEXT", label: "Texto, solo se anota" }];
export const DECISION: Record<Decision | "RELEASE", string> = { RELEASE: "Liberado, cumple", RETEST: "Repetir el ensayo", REWORK: "Reproceso y nuevo ensayo", CONCESSION: "Aceptado por concesión", SCRAP: "Desechado" };
/** Qué se puede hacer con producto terminado que retiene la incidencia de un certificado. */
export const productDecisions = (canResolve: boolean, canConcede: boolean) => [
  ...(canResolve ? [{ value: "RELEASE", label: "Liberar", help: "Se ha comprobado que cumple. Explica cómo." }] : []),
  ...(canConcede ? [{ value: "CONCESSION", label: "Aceptar por concesión", help: "Vale con la desviación, bajo tu autorización." }] : []),
  ...(canResolve ? [{ value: "SCRAP", label: "Desechar", help: "No se podrá usar ni entregar. Sácalo después del almacén." }] : []),
];
export const decisions = (canResolve: boolean, canConcede: boolean, supplier = false) => [
  ...(canResolve ? [
    { value: "RETEST", label: "Repetir el ensayo", help: supplier ? "Sigue retenido hasta validar el certificado del ensayo nuevo." : "Se anota otro intento. El fallido se conserva." },
    { value: "REWORK", label: "Reprocesar y repetir", help: supplier ? "Explica qué se le hace. Sigue retenido hasta validar un certificado nuevo." : "Explica qué se repara. Después se vuelve a controlar." }] : []),
  ...(canConcede ? [{ value: "CONCESSION", label: "Aceptar por concesión", help: "Vale con la desviación, bajo tu autorización." }] : []),
  ...(canResolve && !supplier ? [{ value: "SCRAP", label: "Desechar", help: "Sale de la orden y no se entrega. No se puede deshacer." }] : []),
];
/** Día local en formato aaaa-mm-dd. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plain = (v: number | string) => Number(v).toLocaleString("es-ES", { maximumFractionDigits: 6 });
/** «24 a 26 bar», «como mínimo 24 bar». */
export function limits(p: Pick<Point, "kind" | "unit" | "min" | "max">) {
  if (p.kind !== "NUMBER") return p.kind === "CHECK" ? "Cumple o no" : "Se anota";
  const unit = p.unit ? ` ${p.unit}` : "";
  return p.min != null && p.max != null ? `${plain(p.min)} a ${plain(p.max)}${unit}` : p.min != null ? `Como mínimo ${plain(p.min)}${unit}` : `Como máximo ${plain(p.max!)}${unit}`;
}
export const unitName = (u: Pick<Unit, "serial" | "number">) => u.serial ?? `Unidad ${u.number}`;
/** Lo último de una unidad en un control; sin unidad, de toda la OT. Vienen del más nuevo al más antiguo. */
export const latest = (c: OrderControl, unitId: number | null) => c.results.find((r) => r.unitId === unitId);
export const pending = (c: OrderControl, unitId: number | null) => { const r = latest(c, unitId); return !r || r.state === "REPEAT"; };
export const passes = (r?: Result) => r?.state === "OK" || r?.state === "CONCESSION" || r?.state === "WAIVED";
/** Conformes en todos los controles y sin entregar: las que se pueden elegir en el parte de la última fase. Un control documental pendiente no lo impide. */
export const deliverable = (o: OrderControls) => o.units.filter((u) => !u.scrapped && !u.delivered && o.controls.every((c) => { const r = latest(c, c.perUnit ? u.id : null); return !outside(c).includes(u.id) && (c.mode === "DOCUMENT" ? r?.state !== "NOK" && r?.state !== "SCRAPPED" : passes(r)); }));

export type VisitInput = { body: string; reference: string | null; expected: string | null; notes: string | null };

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const form = body instanceof FormData;
  const headers = { ...(useAuthStore().portalRequestConfig().headers as Record<string, string>), ...(body && !form ? { "Content-Type": "application/json" } : {}) };
  const response = await fetch(backendUrl(`/WebQualityControls${path}`), { method, headers, body: form ? body : body ? JSON.stringify(body) : undefined });
  if (!response.ok) {
    const text = (await response.text().catch(() => "")).trim();
    throw new HrApiError(text && !/^[{<]/.test(text) ? text : `No se pudo completar la operación (error ${response.status}).`, response.status);
  }
  if (method !== "GET") qualityChanged(); // el plan, los bloqueos y las fichas abiertas se vuelven a cargar solos
  return response;
}
const call = async <T>(method: string, path: string, body?: unknown) => (await send(method, path, body)).json() as Promise<T>;
export const qualityMessage = hrMessage;
export const qualityApi = {
  setup: () => call<QualitySetup>("GET", "/setup"),
  products: (query: string) => call<{ id: number; code: string; name: string }[]>("GET", `/setup/products?query=${encodeURIComponent(query)}`),
  saveControl: (id: number | null, input: ControlInput) => call<QualitySetup>(id ? "PUT" : "POST", `/setup/controls${id ? `/${id}` : ""}`, input),
  deleteControl: (id: number) => call<QualitySetup>("DELETE", `/setup/controls/${id}`),
  saveRule: (id: number | null, input: { version?: number; controlId?: number; classId?: number; productId?: number; phaseId: number | null; excluded: boolean }) => call<QualitySetup>(id ? "PUT" : "POST", `/setup/rules${id ? `/${id}` : ""}`, input),
  deleteRule: (id: number, version: number) => call<QualitySetup>("DELETE", `/setup/rules/${id}?version=${version}`),
  board: () => call<BoardRow[]>("GET", "/board"),
  order: (id: number) => call<OrderControls>("GET", `/orders/${id}`),
  record: (input: ResultInput, files: File[]) => { const form = new FormData(); form.append("data", JSON.stringify(input)); for (const f of files) form.append("files", f); return call<OrderControls>("POST", "/results", form); },
  review: (id: number, accepted: boolean, reason: string | null) => call<OrderControls>("POST", `/results/${id}/review`, { accepted, reason }),
  dispose: (id: number, version: number, action: Decision, reason: string, used?: ScrapUse[]) => call<OrderControls>("POST", `/incidents/${id}/dispose`, { version, action, reason, ...(used?.length ? { used } : {}) }),
  scrapMaterials: (id: number) => call<ScrapMaterial[]>("GET", `/incidents/${id}/materials`),
  inspections: () => call<InspectionRow[]>("GET", "/inspections"),
  plan: (input: VisitInput & { controlId: number; unitIds: number[] }) => call<OrderControls>("POST", "/inspections", input),
  changeVisit: (v: Visit, input: VisitInput) => call<OrderControls>("PUT", `/inspections/${v.id}`, { version: v.version, ...input }),
  visit: (v: Visit, action: "out" | "back" | "specimen" | "cancel", input: Record<string, unknown>) => call<OrderControls>("POST", `/inspections/${v.id}/${action}`, { version: v.version, ...input }),
  waive: (input: { controlId: number; unitIds: number[]; reason: string; authorizedBy: string }, files: File[]) => { const form = new FormData(); form.append("data", JSON.stringify(input)); for (const f of files) form.append("files", f); return call<OrderControls>("POST", "/waivers", form); },
  file: async (id: number) => (await send("GET", `/files/${id}`)).blob(),
};
