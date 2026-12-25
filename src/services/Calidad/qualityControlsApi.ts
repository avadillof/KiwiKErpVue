/** Cliente de los controles de calidad en las órdenes de trabajo. Si un resultado cumple y quién puede seguir lo decide el Back. */
import { backendUrl } from "@/services/backendUrl";
import { HrApiError, hrMessage } from "@/services/RecursosHumanos/hrApi";
import { useAuthStore } from "@/stores/authStore";


export type PointKind = "NUMBER" | "CHECK" | "TEXT";
export type Point = { position?: number; name: string; kind: PointKind; unit: string | null; min: number | null; max: number | null };
export type QualityControl = { id: number; version: number; code: string; name: string; perUnit: boolean; byQuality: boolean; needsFile: boolean; needsInstrument: boolean; instructions: string | null; active: boolean; uses: number; points: Point[] };
export type ControlInput = Omit<QualityControl, "id" | "version" | "uses"> & { version?: number };
/** A qué clase o artículo se le hace un control y en qué fase. excluded: el artículo se quita uno que hereda. */
export type ControlRule = { id: number; version: number; controlId: number; classId: number | null; productId: number | null; owner: string; phaseId: number | null; phase: string | null; excluded: boolean; controlCode: string; controlName: string };
export type QualitySetup = { controls: QualityControl[]; rules: ControlRule[]; phases: { id: number; name: string }[] };
export type ResultState = "WAITING" | "OK" | "NOK" | "REPEAT" | "CONCESSION";
export type Result = {
  id: number; unitId: number | null; attempt: number; conforming: boolean; state: ResultState; instrument: string | null; notes: string | null; madeAt: string; madeBy: string; reviewedAt: string | null; reviewedBy: string | null; reviewNote: string | null;
  values: { position: number; number: number | null; text: string | null; conforming: boolean | null }[]; files: { id: number; name: string; contentType: string }[];
};
export type OrderControl = {
  id: number; code: string; name: string; perUnit: boolean; byQuality: boolean; needsFile: boolean; needsInstrument: boolean; instructions: string | null; sequence: number; phase: string | null; workOrderId: number; workOrder: string; status: string;
  /** Unidades que ya han superado los controles de las fases anteriores. */ arriving: number[]; points: Required<Point>[]; results: Result[]; incidents: { id: number; version: number; code: string; unitId: number | null; status: "OPEN" | "CLOSED" }[];
};
export type Unit = { id: number; number: number; serial: string | null; scrapped: boolean; delivered: boolean };
export type OrderControls = { orderId: number; order: string; productCode: string; product: string; status: string; units: Unit[]; controls: OrderControl[] };
export type BoardRow = { id: number; orderId: number; order: string; productCode: string; product: string; code: string; name: string; perUnit: boolean; byQuality: boolean; workOrder: string; workOrderId: number; status: string; todo: number; waiting: number; failed: number; passed: number };
/** Material de una fase empezada que la unidad podía llevar ya puesto. */
export type ScrapLot = { lot: string; locationId: number; location: string; available: number };
export type ScrapMaterial = { materialId: number; code: string; description: string | null; uom: string | null; max: number; serialized: boolean; lotControlled: boolean; serials: string[]; lots: ScrapLot[] };
export type ScrapUse = { materialId: number; quantity?: number; serials?: string[]; lot?: string; locationId?: number };
export type Decision = "RETEST" | "REWORK" | "CONCESSION" | "SCRAP";
export type ResultInput = { controlId: number; unitIds: number[]; values: { position: number; number?: number | null; check?: boolean | null; text?: string | null }[]; instrument: string | null; notes: string | null };

type Look = { label: string; severity: "warn" | "info" | "success" | "danger" | "secondary" };
export const RESULT: Record<ResultState, Look> = {
  WAITING: { label: "Por validar", severity: "info" }, OK: { label: "Conforme", severity: "success" }, NOK: { label: "No conforme", severity: "danger" },
  REPEAT: { label: "A repetir", severity: "warn" }, CONCESSION: { label: "Por concesión", severity: "success" },
};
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
export const passes = (r?: Result) => r?.state === "OK" || r?.state === "CONCESSION";
/** Conformes en todos los controles y sin entregar: las que se pueden elegir en el parte de la última fase. */
export const deliverable = (o: OrderControls) => o.units.filter((u) => !u.scrapped && !u.delivered && o.controls.every((c) => passes(latest(c, c.perUnit ? u.id : null))));

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const form = body instanceof FormData;
  const headers = { ...(useAuthStore().portalRequestConfig().headers as Record<string, string>), ...(body && !form ? { "Content-Type": "application/json" } : {}) };
  const response = await fetch(backendUrl(`/WebQualityControls${path}`), { method, headers, body: form ? body : body ? JSON.stringify(body) : undefined });
  if (!response.ok) {
    const text = (await response.text().catch(() => "")).trim();
    throw new HrApiError(text && !/^[{<]/.test(text) ? text : `No se pudo completar la operación (error ${response.status}).`, response.status);
  }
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
  file: async (id: number) => (await send("GET", `/files/${id}`)).blob(),
};
