/** Cliente de los controles de calidad en las órdenes de trabajo. Si un resultado cumple y quién puede seguir lo decide el Back. */
import { backendUrl } from "@/services/backendUrl";
import { HrApiError, hrMessage } from "@/services/RecursosHumanos/hrApi";
import { useAuthStore } from "@/stores/authStore";
import { qualityChanged } from "./qualityLive";
import type { Cover, ReportDetail, ReportInput, ReportRef, ReportRow } from "./inspectionReports";
import { momentsProblem, type Condition, type Moment } from "./testMoments";
import type { Submission } from "@/services/Portal/portalInspections";


export type PointKind = "NUMBER" | "CHECK" | "TEXT";
export type Point = { position?: number; name: string; kind: PointKind; unit: string | null; min: number | null; max: number | null; /** Cota prevista. Sin mínimo ni máximo no hay tolerancia: quien ensaya dice si cumple. */ target: number | null; /** Cuándo se toma. Vacío: el ensayo se anota de una vez. */ moment?: Moment | null };
/** Un instrumento o una evidencia que pide el ensayo. */
export type Requirement = { name: string; required: boolean; moment?: Moment | null };
/** Qué pasa mientras se espera a un organismo externo, dónde se inspecciona y qué. En un control propio, external es falso y lo demás va vacío. */
export type InspectionMode = "HOLD" | "WITNESS" | "DOCUMENT";
export type InspectionPlace = "FACTORY" | "LAB" | "SPECIMEN" | "PAPER";
export type InspectionScope = "UNIT" | "ORDER" | "SOME";
/** Cómo se registra lo que hace un organismo externo: basta su acta o hay que pasar además sus mediciones. */
export type RecordMode = "RESULT" | "MEASURES";
export type Inspection = { external: boolean; /** Vacío: configurada antes de distinguirlo. */ recordMode: RecordMode | null; mode: InspectionMode | null; place: InspectionPlace | null; scope: InspectionScope | null; sampleSize: number | null; body: string | null };
/** Una convocatoria. expected: día en que se espera la respuesta. */
export type Visit = {
  id: number; version: number; whole: boolean; body: string; /** El inspector en el Portal. Un Back anterior no lo envía. */ contactId?: number | null; contactName?: string | null; reference: string | null; expected: string | null; notes: string | null; status: "OPEN" | "DONE" | "CANCELLED";
  specimen: string | null; destination: string | null; specimenAt: string | null; specimenBy: string | null; createdAt: string; createdBy: string;
  /** El inspector ya la ha hecho y falta su acta. */ doneOn: string | null; doneInspector: string | null; doneAt: string | null; doneBy: string | null;
  units: { unitId: number; outAt: string | null; outBy: string | null; backAt: string | null; backBy: string | null; backNote: string | null; /** Salió sin que Almacén lo supiera: todavía la sitúa en su ubicación. */ unmoved: boolean; /** Ubicación de la que salió, si estaba en Almacén. */ origin: string | null }[];
};
export type Situation = "FAILED" | "WAITING" | "PERFORMED" | "LATE" | "OUT" | "UNPLANNED" | "NODATE" | "PLANNED" | "DONE";
export type InspectionRow = { id: number; orderId: number; order: string; orderStatus: string; productCode: string; product: string; name: string; mode: InspectionMode; place: InspectionPlace; scope: InspectionScope; sampleSize: number | null; body: string | null; workOrder: string; status: string; phase: string | null; situation: Situation; expected: string | null; why: string | null; todo: number; waiting: number; failed: number; passed: number; outside: number; performedOn: string | null; late: boolean };
export type QualityControl = { id: number; version: number; code: string; name: string; perUnit: boolean; byQuality: boolean; needsFile: boolean; needsInstrument: boolean; instructions: string | null; active: boolean; uses: number; points: Point[]; method: string | null; instruments: Requirement[]; evidences: Requirement[]; /** Lo que se comprueba entre lecturas. */ conditions: Condition[]; stage?: Stage | null; /** Antes de iniciar y por unidad: se puede empezar con las que ya lo han superado. */ partialStart?: boolean } & Inspection;
/** Cuándo es obligatorio un control respecto a su fase. Un Back anterior no lo envía: es durante. */
export type Stage = "BEFORE" | "DURING" | "END";
export const STAGE: { value: Stage; label: string; help: string }[] = [
  { value: "BEFORE", label: "Antes de iniciar la fase", help: "La orden de trabajo no se puede iniciar hasta superarlo." },
  { value: "DURING", label: "Durante la fase", help: "Se registra con la orden de trabajo en marcha." },
  { value: "END", label: "Al finalizar la fase", help: "Se hace al final, cuando los demás controles de la fase están superados." },
];
/** Configuración de un ensayo, la del catálogo o la propia de una fase. */
export type TestConfig = Omit<QualityControl, "id" | "version" | "code" | "name" | "active" | "uses">;
export type ControlInput = Omit<QualityControl, "id" | "version" | "uses"> & { version?: number };
/** A qué clase o artículo se le hace un control y en qué fase. excluded: el artículo se quita uno que hereda. */
export type ControlRule = { id: number; version: number; controlId: number; classId: number | null; productId: number | null; owner: string; phaseId: number | null; phase: string | null; /** Solo en esa operación; vacío, en todas las de la fase. */ operation?: number | null; excluded: boolean; controlCode: string; controlName: string; /** Configuración propia de esta aplicación; sin ella, la del catálogo. */ config: TestConfig | null };
/** Fases en las que se le puede hacer un ensayo a un artículo. Si no hay ninguna, problem dice por qué. */
export type RoutePhases = { route: string | null; problem: string | null; phases: { id: number; name: string; /** Las veces que sale en su ruta. */ operations?: { sequence: number; name: string }[] }[] };
export type QualitySetup = { controls: QualityControl[]; rules: ControlRule[]; phases: { id: number; name: string }[] };
export type ResultState = "WAITING" | "OK" | "NOK" | "REPEAT" | "CONCESSION" | "WAIVED" | "SCRAPPED" | "RUNNING" | "INTERRUPTED";
export type Result = {
  id: number; unitId: number | null; attempt: number; conforming: boolean | null; state: ResultState; instrument: string | null; notes: string | null; madeAt: string; madeBy: string; reviewedAt: string | null; reviewedBy: string | null; reviewNote: string | null;
  /** Del acta de una inspección externa; sample: unidades de la muestra. */ inspectedOn: string | null; inspector: string | null; reference: string | null; sample: number[];
  /** Expediente: el mismo número en todas las unidades de un ensayo conjunto. missing: evidencias obligatorias que faltan. */ testId: number | null; test: string | null; instruments: { name: string; reference: string; momentId?: number | null }[]; missing: string[]; /** Faltan las mediciones que se exigen de un acta. */ measuresMissing: boolean; report: ReportRef | null;
  values: { position: number; number: number | null; text: string | null; conforming: boolean | null; momentId?: number | null }[]; files: { id: number; name: string; contentType: string; evidence: string | null; addedAt: string | null; addedBy: string | null; momentId?: number | null }[];
  /** Cada vez que se guardó algo de un ensayo por momentos. next: el que toca ahora, si está en curso. */ moments: { id: number; moment: Moment; at: string; by: string; notes: string | null }[]; next: Moment | null; /** Lo que falta para poder anotar el final. */ waitSeconds: number;
  conditions: { position: number; measured: number; conforming: boolean }[]; interruption: { at: string; by: string; reason: string } | null;
};
export type OrderControl = {
  id: number; code: string; name: string; perUnit: boolean; byQuality: boolean; needsFile: boolean; needsInstrument: boolean; instructions: string | null; sequence: number; phase: string | null; workOrderId: number; workOrder: string; status: string;
  /** Unidades que ya han superado los controles de las fases anteriores. */ arriving: number[]; points: Required<Point>[]; results: Result[]; incidents: { id: number; version: number; code: string; unitId: number | null; status: "OPEN" | "CLOSED" }[]; inspections: Visit[]; typeId: number; method: string | null; instruments: Requirement[]; evidences: Requirement[]; conditions: Condition[];
  stage?: Stage | null; partialStart?: boolean; /** Por qué todavía no se le puede hacer a nadie. */ notYet?: string | null; /** Previo sin completar: lo que impide iniciar la OT. */ startProblem?: string | null;
} & Inspection;
export type Unit = { id: number; number: number; serial: string | null; scrapped: boolean; delivered: boolean };
export type OrderControls = { orderId: number; order: string; productCode: string; product: string; status: string; units: Unit[]; controls: OrderControl[] };
export type BoardRow = { id: number; orderId: number; order: string; productCode: string; product: string; code: string; name: string; perUnit: boolean; byQuality: boolean; workOrder: string; workOrderId: number; status: string; todo: number; waiting: number; failed: number; passed: number };
/** Material de una fase empezada que la unidad podía llevar ya puesto. */
export type ScrapLot = { lot: string; locationId: number; location: string; available: number };
export type ScrapMaterial = { materialId: number; code: string; description: string | null; uom: string | null; max: number; serialized: boolean; lotControlled: boolean; serials: string[]; lots: ScrapLot[] };
export type ScrapUse = { materialId: number; quantity?: number; serials?: string[]; lot?: string; locationId?: number };
export type Decision = "RETEST" | "REWORK" | "CONCESSION" | "SCRAP";
export type Measure = { number: number | null; check: boolean | null; text: string | null };
type Measures = ({ position: number } & Partial<Measure>)[];
export type ResultInput = { controlId: number; unitIds: number[]; values: Measures; /** En un ensayo conjunto, lo de cada unidad. */ unitValues?: { unitId: number; values: Measures }[]; instruments?: { name: string; reference: string }[]; /** A cuál corresponde cada archivo, en el mismo orden. */ evidences?: (string | null)[]; instrument: string | null; notes: string | null; inspectedOn?: string; inspector?: string | null; reference?: string | null };

export type MomentInput = { controlId: number; testId: number | null; moment: Moment; requestKey: string; unitIds: number[]; values: Measures; unitValues?: { unitId: number; values: Measures }[]; instruments: { name: string; reference: string }[]; evidences: string[]; notes: string | null };

type Look = { label: string; severity: "warn" | "info" | "success" | "danger" | "secondary" };
export const RESULT: Record<ResultState, Look> = {
  WAITING: { label: "Por validar", severity: "info" }, OK: { label: "Conforme", severity: "success" }, NOK: { label: "No conforme", severity: "danger" },
  REPEAT: { label: "A repetir", severity: "warn" }, CONCESSION: { label: "Por concesión", severity: "success" },
  RUNNING: { label: "En curso", severity: "info" }, INTERRUPTED: { label: "Interrumpido", severity: "secondary" },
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
export const RECORD: { value: RecordMode; label: string; help: string }[] = [
  { value: "RESULT", label: "Acta y resultado", help: "Basta con lo que declara el inspector. Sus mediciones quedan en el acta; pasarlas es opcional." },
  { value: "MEASURES", label: "Acta, resultado y mediciones", help: "Además hay que pasar las mediciones que indiques. Sin ellas no se puede validar." },
];
export const SCOPE: { value: InspectionScope; label: string }[] = [{ value: "UNIT", label: "Cada unidad" }, { value: "ORDER", label: "Toda la orden de una vez" }, { value: "SOME", label: "Una muestra que representa a todas" }];
export const SITUATION: Record<Situation, Look & { order: number }> = {
  FAILED: { label: "No conforme", severity: "danger", order: 0 }, LATE: { label: "Sin respuesta a tiempo", severity: "danger", order: 1 }, WAITING: { label: "Por validar", severity: "info", order: 2 },
  PERFORMED: { label: "Realizada, falta el acta", severity: "warn", order: 2.5 }, UNPLANNED: { label: "Sin convocar", severity: "warn", order: 3 }, NODATE: { label: "Sin fecha", severity: "warn", order: 4 }, OUT: { label: "En el laboratorio", severity: "info", order: 5 },
  PLANNED: { label: "Convocada", severity: "secondary", order: 6 }, DONE: { label: "Resuelta", severity: "success", order: 7 },
};
export const named = <T extends string>(list: { value: T; label: string }[], value: T | null) => list.find((x) => x.value === value)?.label ?? "";
export const scopeText = (c: Pick<Inspection, "scope" | "sampleSize">) => (c.scope === "SOME" ? `Una muestra de ${c.sampleSize}` : named(SCOPE, c.scope));
/** Unidades que están ahora mismo en el laboratorio. */
export const outside = (c: OrderControl) => c.inspections.flatMap((v) => v.units.filter((u) => u.outAt && !u.backAt).map((u) => u.unitId));
export const POINT_KINDS: { value: PointKind; label: string }[] = [{ value: "NUMBER", label: "Medida" }, { value: "CHECK", label: "Cumple o no cumple" }, { value: "TEXT", label: "Texto, solo se anota" }];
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
export function limits(p: Pick<Point, "kind" | "unit" | "min" | "max" | "target">) {
  if (p.kind !== "NUMBER") return p.kind === "CHECK" ? "Cumple o no" : "Se anota";
  const unit = p.unit ? ` ${p.unit}` : "", target = p.target == null ? "" : `${plain(p.target)}${unit}`;
  if (judged(p)) return target ? `${target}, sin tolerancia definida` : "Sin tolerancia definida";
  const range = p.min != null && p.max != null ? `${plain(p.min)} a ${plain(p.max)}${unit}` : p.min != null ? `Como mínimo ${plain(p.min)}${unit}` : `Como máximo ${plain(p.max!)}${unit}`;
  return target ? `${target} (${range.charAt(0).toLowerCase()}${range.slice(1)})` : range;
}
/** Medida sin límites: hay que decir si cumple. */
export const judged = (p: Pick<Point, "kind" | "min" | "max">) => p.kind === "NUMBER" && p.min == null && p.max == null;
/** «17,8 bar», o el texto anotado. */
export const amount = (v: Result["values"][number], p?: Pick<Point, "unit">) => (v.number != null ? `${plain(v.number)}${p?.unit ? ` ${p.unit}` : ""}` : (v.text ?? "—"));
export const emptyConfig = (external: boolean): TestConfig => ({ instructions: "", method: "", perUnit: true, byQuality: false, needsInstrument: false, needsFile: false, points: external ? [] : [{ name: "", kind: "NUMBER", unit: null, min: null, max: null, target: null, moment: null }], instruments: [], evidences: [], conditions: [], external, mode: "HOLD", place: "FACTORY", scope: "UNIT", sampleSize: null, body: "", recordMode: external ? "RESULT" : null, stage: "DURING", partialStart: false });
/** Comprobación que se añade sola al guardar una inspección que no tiene otra. */
const AUTO = "Resultado de la inspección";
const num = (v: number | null) => (v == null ? null : Number(v));
/** Copia para editarla. */
export const editable = (c: TestConfig): TestConfig => ({ instructions: c.instructions, method: c.method, perUnit: c.perUnit, byQuality: c.byQuality, needsInstrument: c.needsInstrument, needsFile: c.needsFile, external: c.external, mode: c.mode ?? "HOLD", place: c.place ?? "FACTORY", scope: c.scope ?? "UNIT", sampleSize: c.sampleSize, body: c.body, recordMode: c.external ? (c.recordMode ?? (c.points.some((p) => p.name !== AUTO) ? "MEASURES" : "RESULT")) : null, instruments: c.instruments.map((r) => ({ ...r })), evidences: c.evidences.map((r) => ({ ...r })), conditions: (c.conditions ?? []).map((k) => ({ ...k, limit: num(k.limit) })), stage: c.stage ?? "DURING", partialStart: !!c.partialStart,
  points: c.points.filter((p) => !(c.external && p.kind === "CHECK" && p.name === AUTO)).map((p) => ({ ...p, min: num(p.min), max: num(p.max), target: num(p.target) })) });
/** Lo que falta por rellenar en una configuración, o vacío. */
export function configProblem(c: TestConfig) {
  if (c.points.some((p) => !p.name.trim()) || [...c.instruments, ...c.evidences].some((r) => !r.name.trim())) return "Completa los campos marcados.";
  if (c.external && c.scope === "SOME" && !c.sampleSize) return "Indica cuántas unidades tiene la muestra.";
  if (c.external && c.recordMode === "MEASURES" && !c.points.length) return "Añade qué mediciones hay que pasar, o elige «Acta y resultado».";
  if (!c.external && !c.points.some((p) => p.kind !== "TEXT")) return "Añade al menos una medida o una comprobación: son las que deciden si cumple.";
  return c.external ? "" : momentsProblem(c);
}
export const unitName = (u: Pick<Unit, "serial" | "number">) => u.serial ?? `Unidad ${u.number}`;
/** Lo último de una unidad en un control; sin unidad, de toda la OT. Vienen del más nuevo al más antiguo. */
export const latest = (c: OrderControl, unitId: number | null) => c.results.find((r) => r.unitId === unitId);
export const pending = (c: OrderControl, unitId: number | null) => { const r = latest(c, unitId); return !r || ["REPEAT", "RUNNING", "INTERRUPTED"].includes(r.state); };
export const passes = (r?: Result) => r?.state === "OK" || r?.state === "CONCESSION" || r?.state === "WAIVED";
/** Conformes en todos los controles y sin entregar: las que se pueden elegir en el parte de la última fase. Un control documental pendiente no lo impide. */
export const deliverable = (o: OrderControls) => o.units.filter((u) => !u.scrapped && !u.delivered && o.controls.every((c) => { const r = latest(c, c.perUnit ? u.id : null); return !outside(c).includes(u.id) && (c.mode === "DOCUMENT" ? r?.state !== "NOK" && r?.state !== "SCRAPPED" : passes(r)); }));

export type TestOrder = { id: number; order: string; productCode: string; product: string; status: string };
export type CellStatus = "RUNNING" | "PENDING" | "HELD" | "DONE" | "WAITING" | "OK" | "NOK" | "NA" | "RESOLVED";
/** Un ensayo en una unidad. whole: es de toda la orden y sale igual en todas las filas. */
export type TestCell = { controlId: number; status: CellStatus; state: ResultState | null; test: string | null; attempts: number; whole: boolean; note: string | null };
/** Una unidad; con id negativo, todavía sin identificar. number vacío: la orden entera. */
export type TestRow = { id: number; number: number | null; serial: string | null; scrapped: boolean; delivered: boolean; cells: TestCell[]; total: number; done: number };
/** total y done: ensayos exigidos y superados. Uno de toda la orden cuenta una vez. */
export type TestMatrix = { order: OrderControls; rows: TestRow[]; total: number; done: number; tests: number };
export const CELL: Record<CellStatus, Look & { icon: string }> = {
  RUNNING: { label: "En curso", severity: "info", icon: "pi pi-play" }, PENDING: { label: "Pendiente", severity: "secondary", icon: "pi pi-circle" }, HELD: { label: "Retenido", severity: "warn", icon: "pi pi-lock" }, DONE: { label: "Realizado", severity: "warn", icon: "pi pi-paperclip" },
  WAITING: { label: "Por validar", severity: "info", icon: "pi pi-hourglass" }, OK: { label: "Conforme", severity: "success", icon: "pi pi-check" }, NOK: { label: "No conforme", severity: "danger", icon: "pi pi-times" },
  NA: { label: "No aplica", severity: "secondary", icon: "pi pi-minus" }, RESOLVED: { label: "Resuelto", severity: "success", icon: "pi pi-check-circle" },
};
/** Nombre de una fila de la matriz. */
export const rowName = (r: Pick<TestRow, "serial" | "number">) => r.serial ?? (r.number == null ? "Toda la orden" : `Unidad ${r.number}`);
/** Lo que falta en una fila: por hacer, por validar o por resolver. */
export const rowOpen = (r: TestRow) => r.done < r.total;

/** Un contacto con correo, que puede entrar en el Portal. */
export type Inspector = { id: number; name: string; email: string; company: string };
/** Acta que un inspector ha enviado desde el Portal y está por revisar o ya revisada. */
/** Lo que dice el análisis de un documento que llega de fuera. Que sea seguro solo significa que se puede ver: no valida su contenido. */
export type AnalysisState = "WAITING" | "CLEAN" | "REJECTED" | "FAILED";
export type FileAnalysis = { fileId: number; state: AnalysisState; message: string; reason: string | null; detail: string | null; pages: number; /** Páginas con algo que no se ha podido dibujar. */ incomplete: number[]; /** Firmas que lleva, sin comprobar. */ signatures: number; analyzedAt: string | null; nextAt: string | null; sha256: string };
export const ANALYSIS: Record<AnalysisState | "NONE", { label: string; severity: string; icon: string }> = {
  WAITING: { label: "Analizando", severity: "info", icon: "pi pi-hourglass" }, CLEAN: { label: "Archivo seguro", severity: "success", icon: "pi pi-shield" }, REJECTED: { label: "Archivo rechazado", severity: "danger", icon: "pi pi-ban" }, FAILED: { label: "Análisis fallido", severity: "warn", icon: "pi pi-exclamation-triangle" }, NONE: { label: "Sin análisis", severity: "secondary", icon: "pi pi-minus" },
};
/** Ha superado el análisis y espera a que alguien la revise. */
export const isReviewable = (s: PortalSubmission) => s.status === "SENT" && s.analysis?.state === "CLEAN";
export type PortalSubmission = Omit<Submission, "analysis"> & { /** Nulo en las que se revisaron antes de haber análisis. */ analysis: FileAnalysis | null; contact: string | null; body: string; reviewedBy: string | null; reportId: number | null };
export type VisitInput = { contactId?: number | null; body: string; reference: string | null; expected: string | null; notes: string | null };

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
  routePhases: (productId: number) => call<RoutePhases>("GET", `/setup/products/${productId}/phases`),
  saveRule: (id: number | null, input: { version?: number; controlId?: number; classId?: number; productId?: number; phaseId: number | null; operation?: number | null; excluded: boolean; config?: TestConfig | null }) => call<QualitySetup>(id ? "PUT" : "POST", `/setup/rules${id ? `/${id}` : ""}`, input),
  deleteRule: (id: number, version: number) => call<QualitySetup>("DELETE", `/setup/rules/${id}?version=${version}`),
  board: () => call<BoardRow[]>("GET", "/board"),
  order: (id: number) => call<OrderControls>("GET", `/orders/${id}`),
  record: (input: ResultInput, files: File[]) => { const form = new FormData(); form.append("data", JSON.stringify(input)); for (const f of files) form.append("files", f); return call<OrderControls>("POST", "/results", form); },
  /** Da su serie a cada unidad para poder hacerle un control antes de iniciar la OT. Repetirlo no asigna otras. */
  identify: (controlId: number) => call<OrderControls>("POST", `/controls/${controlId}/units`),
  /** Guarda un momento de un ensayo. Con la misma requestKey no se repite. */
  moment: (input: MomentInput, files: File[]) => { const form = new FormData(); form.append("data", JSON.stringify(input)); for (const f of files) form.append("files", f); return call<OrderControls>("POST", "/moments", form); },
  interrupt: (testId: number, reason: string) => call<OrderControls>("POST", `/tests/${testId}/interrupt`, { reason }),
  fail: (testId: number, reason: string | null) => call<OrderControls>("POST", `/tests/${testId}/fail`, { reason }),
  attach: (id: number, files: File[], evidences: (string | null)[]) => { const form = new FormData(); form.append("data", JSON.stringify({ evidences })); for (const f of files) form.append("files", f); return call<OrderControls>("POST", `/results/${id}/files`, form); },
  orders: (query: string) => call<TestOrder[]>("GET", `/orders?query=${encodeURIComponent(query)}`),
  matrix: (id: number) => call<TestMatrix>("GET", `/orders/${id}/matrix`),
  review: (id: number, accepted: boolean, reason: string | null) => call<OrderControls>("POST", `/results/${id}/review`, { accepted, reason }),
  dispose: (id: number, version: number, action: Decision, reason: string, used?: ScrapUse[]) => call<OrderControls>("POST", `/incidents/${id}/dispose`, { version, action, reason, ...(used?.length ? { used } : {}) }),
  scrapMaterials: (id: number) => call<ScrapMaterial[]>("GET", `/incidents/${id}/materials`),
  inspections: () => call<InspectionRow[]>("GET", "/inspections"),
  plan: (input: VisitInput & { controlId: number; unitIds: number[] }) => call<OrderControls>("POST", "/inspections", input),
  changeVisit: (v: Visit, input: VisitInput) => call<OrderControls>("PUT", `/inspections/${v.id}`, { version: v.version, ...input }),
  visit: (v: Visit, action: "out" | "back" | "store" | "specimen" | "cancel", input: Record<string, unknown>) => call<OrderControls>("POST", `/inspections/${v.id}/${action}`, { version: v.version, ...input }),
  /** El inspector ha terminado; falta el acta. others: las demás convocatorias que hizo en la misma visita. */
  done: (v: Visit, input: { doneOn: string; inspector: string | null; expected: string | null; others: { id: number; version: number }[] }) => call<OrderControls>("POST", `/inspections/${v.id}/done`, { version: v.version, ...input }),
  inspectors: (search: string) => call<Inspector[]>("GET", `/inspectors?search=${encodeURIComponent(search)}`),
  invite: (id: number) => call<{ email: string }>("POST", `/inspections/${id}/invite`, {}),
  submissions: () => call<PortalSubmission[]>("GET", "/submissions"),
  submissionFile: async (id: number) => (await send("GET", `/submissions/${id}/file`)).blob(),
  submissionPage: async (id: number, page: number) => (await send("GET", `/submissions/${id}/pages/${page}`)).blob(),
  analyzeSubmission: (id: number) => call<PortalSubmission[]>("POST", `/submissions/${id}/analyze`),
  reportPages: (id: number) => call<{ external: boolean; fileName?: string; analysis?: FileAnalysis | null }>("GET", `/reports/${id}/pages`),
  reportPage: async (id: number, page: number) => (await send("GET", `/reports/${id}/pages/${page}`)).blob(),
  acceptSubmission: (s: PortalSubmission) => call<ReportDetail>("POST", `/submissions/${s.id}/accept`, { version: s.version }),
  returnSubmission: (s: PortalSubmission, reason: string) => call<PortalSubmission[]>("POST", `/submissions/${s.id}/return`, { version: s.version, reason }),
  reports: () => call<ReportRow[]>("GET", "/reports"),
  report: (id: number) => call<ReportDetail>("GET", `/reports/${id}`),
  registerReport: (input: ReportInput, file: File) => { const form = new FormData(); form.append("data", JSON.stringify(input)); form.append("file", file); return call<ReportDetail>("POST", "/reports", form); },
  extendReport: (id: number, covers: Cover[]) => call<ReportDetail>("POST", `/reports/${id}/covers`, { covers }),
  reviewReport: (id: number, resultIds: number[], accepted: boolean, reason: string | null) => call<ReportDetail>("POST", `/reports/${id}/review`, { resultIds, accepted, reason }),
  reportFile: async (id: number) => (await send("GET", `/reports/${id}/file`)).blob(),
  measures: (testId: number, input: Pick<Cover, "unitValues" | "values" | "instruments">) => call<OrderControls>("POST", `/tests/${testId}/measures`, input),
  waive: (input: { controlId: number; unitIds: number[]; reason: string; authorizedBy: string }, files: File[]) => { const form = new FormData(); form.append("data", JSON.stringify(input)); for (const f of files) form.append("files", f); return call<OrderControls>("POST", "/waivers", form); },
  file: async (id: number) => (await send("GET", `/files/${id}`)).blob(),
};
