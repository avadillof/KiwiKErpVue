import type { WorkshopOperator } from "./workshopRole";
import type { PhaseQuality } from "./phaseQuality";
/**
 * Cliente de órdenes de fabricación (fase 1: manual para stock). Reutiliza el cliente Fetch de RR. HH. (sesión del
 * portal y mensajes de error del servidor). Las reglas de negocio son del Back; aquí sólo hay etiquetas y tipos.
 */
export { hrGet as ordGet, hrPost as ordPost, hrMessage as ordMessage } from "@/services/RecursosHumanos/hrApi";

export type OrderMaterial = {
  lineId?: number;
  sequence: number;
  /** Conjuntos fantasma de los que cuelga la pieza, de fuera a dentro; null si es línea directa. */
  via?: string | null;
  viaRevision?: string | null;
  componentCode: string;
  componentDescription: string | null;
  unitQuantity: number | string;
  totalQuantity: number | string;
  uom: string | null;
  availableSequence: number | null;
  consumeSequence: number | null;
  childCode: string | null;
  supply?: "STOCK" | "CHILD" | "SHORT" | null;
  supplyNote?: string | null;
  consumedAt?: string | null;
  consumedQuantity?: number | string | null;
  /** De lo consumido, lo que se fue con unidades desechadas. */
  wasteQuantity?: number | string;
  /** Previsto y no usado: sigue en almacén. */
  leftoverQuantity?: number | string;
  pendingQuantity?: number | string;
};

export type OrderOperation = {
  operators?: number;
  sequence: number;
  phaseCode: string | null;
  phase: string | null;
  description: string | null;
  workCenter: string | null;
  setupMinutes: number | string;
  unitMinutes: number | string;
  waitMinutes: number | string;
  subcontractMinutes: number | string;
  quality: boolean;
  finalOperation: boolean;
  predecessors: number[];
};

export type WorkOrderEvent = { action: string; from: string; to: string; reason: string | null; user: string | null; at: string | null };

export type ManufacturingOrder = OrderQuantities & {
  pkid: number | null;
  code?: string;
  origin?: string;
  status: "DRAFT" | "CONFIRMED" | "FINISHED" | "CANCELLED";
  editable?: boolean;
  cancellable?: boolean;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  /** Se anuló junto a otras en una misma operación. */
  cancelBatch?: { id: number; orders: number } | null;
  productId: number | null;
  productCode?: string;
  productDescription?: string | null;
  quantity: number | null;
  targetDate: string | null;
  priority: number;
  locationId: number | null;
  destination?: string;
  notes: string | null;
  bomRevision?: string | null;
  processCode?: string | null;
  processRevision?: string | null;
  materialPolicy?: string | null;
  createdAt?: string | null;
  createdBy?: string | null;
  confirmedAt?: string | null;
  confirmedBy?: string | null;
  parentCode?: string | null;
  outputAt?: string | null;
  outputSerials?: string | null;
  finishedAt?: string | null;
  materials?: OrderMaterial[];
  operations?: OrderOperation[];
};

/** En qué ha quedado lo previsto en la OF. Las cuentas son del servidor. */
export type OrderQuantities = {
  outputQuantity?: number | string | null; conformingQuantity?: number | string; /** De lo que ha entrado, lo aceptado por concesión. */ concededQuantity?: number | string; scrappedQuantity?: number | string;
  pendingQuantity?: number | string; /** Se cerró sin fabricarlo. */ unmadeQuantity?: number | string; scrappedSerials?: string[]; concededSerials?: string[];
};

export const ORDER_STATUS_LABELS: Record<string, string> = { DRAFT: "Borrador", CONFIRMED: "Confirmada", FINISHED: "Terminada", CANCELLED: "Anulada" };

/** Vista previa de impacto de «Anular OF» (WebGetManufacturingOrderCancelImpact): no cambia nada, solo informa. */
export type OrderCancelImpact = {
  status: string;
  workOrders: { code: string; status: string }[];
  reservations: { productCode: string; quantity: number | string }[];
  requestCode: string | null;
  salesOrders: { orderCode: string; productCode: string }[];
  parent: { code: string; status: string } | null;
  children: { code: string; status: string }[];
  eligible: boolean;
  blockReason: string | null;
  /** Series que ya tiene por un control previo y que quedarán bloqueadas. */
  serials?: number;
};
export const ORDER_ORIGIN_LABELS: Record<string, string> = { STOCK: "Fabricación para stock", COMPONENT: "Componente de otra OF", SALES: "Fabricación para pedido de cliente" };
export const PRIORITY_OPTIONS = [
  { value: 1, label: "1 · Urgente" },
  { value: 2, label: "2 · Alta" },
  { value: 3, label: "3 · Normal" },
  { value: 4, label: "4 · Baja" },
  { value: 5, label: "5 · Muy baja" },
];

/** Fecha local yyyy-mm-dd (sin pasar por UTC, que cambiaría el día cerca de medianoche). */
export function toIsoDate(date: Date | null | undefined): string | null {
  if (!date) return null;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function fromIsoDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [year, month, day] = value.substring(0, 10).split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
}

/** Cantidad con coma decimal y hasta 6 decimales, sin redondear. */
export function formatQuantity(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  return Number(value).toLocaleString("es-ES", { maximumFractionDigits: 6 });
}

/** Clave que identifica un intento de alta: un doble clic o un reintento no crea dos borradores. */
export function newRequestKey(): string {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return random.slice(0, 60);
}

/** Validación previa al guardado (el Back repite todas las reglas). Devuelve el mensaje o null. */
export function orderFormError(form: Pick<ManufacturingOrder, "productId" | "quantity" | "targetDate" | "locationId">, today = new Date()): string | null {
  if (!form.productId) return "Selecciona el artículo a fabricar.";
  if (form.quantity === null || form.quantity === undefined || !(form.quantity > 0)) return "La cantidad debe ser mayor que cero.";
  if (!form.targetDate) return "Indica la fecha objetivo.";
  const target = fromIsoDate(form.targetDate);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (target && target < start) return "La fecha objetivo no puede ser anterior a hoy.";
  if (!form.locationId) return "Selecciona la ubicación de destino.";
  return null;
}

// ------------------------------------------------------------------------------------- tablero de taller (OT)
export type WorkOrderStatus = "PENDING" | "READY" | "IN_PROGRESS" | "PAUSED" | "DONE" | "CANCELLED";

export type WorkOrderReport = { quantity: number | string; user: string | null; at: string | null; serials: string | null; deliversOutput: boolean };

export type WorkOrderRow = PhaseQuality & {
  pkid: number;
  code: string;
  status: WorkOrderStatus;
  orderId: number;
  orderCode: string;
  originLabel: string;
  priority: number;
  priorityLabel: string;
  targetDate: string | null;
  productCode: string;
  productDescription: string | null;
  quantity: number | string;
  sequence: number;
  operation: string;
  workCenterId: number | null;
  workCenter: string | null;
  blocked: boolean;
  blockReasons: string[];
  /** Solo le falta superar los controles de calidad que van antes de iniciar: «Iniciar» los abre. */
  previousControls?: boolean;
  /** La OF exige liberación al taller y aún no se puede iniciar por eso (sin liberar o con reserva perdida); el Back da el motivo. */
  releaseBlocked?: boolean;
  releaseBlockReason?: string | null;
  /** Hora a la que acaba una espera obligatoria y se puede iniciar (ISO local), o null. */
  canStartAt?: string | null;
  /** Esperas que son solo margen de planificación: la fase se puede adelantar. */
  marginNotes?: string[];
  alert: string | null;
  atRisk: boolean;
  plan: string;
  startedAt: string | null;
  startedBy: string | null;
  finishedAt: string | null;
  finishedBy: string | null;
  actions: WorkOrderAction[];
  /** Si «Reanudar» no está en actions por falta de recursos vigentes (máquina/operarios), el motivo concreto. */
  resumeBlockReason?: string | null;
  /** Por qué esta persona no puede actuar en la OT: sin permiso, sin empleado vinculado o de otro centro. */
  actionBlockReason?: string | null;
  events?: WorkOrderEvent[];
  /** Avance de la OT: cantidad planificada (la de la OF), registrada con partes y pendiente. */
  plannedQuantity?: number | string;
  reportedQuantity?: number | string;
  pendingQuantity?: number | string;
  /** Unidades de la OF desechadas por Calidad: ya no están pendientes. */
  scrappedQuantity?: number | string;
  reportCount?: number;
  /** Esta operación da entrada al producto terminado en almacén. */
  deliversOutput?: boolean;
  serialized?: boolean;
  /** La OF tiene controles de calidad; cuántas unidades pueden salir de esta fase y cuántos resultados suyos faltan. */
  qualityControls?: boolean;
  qualityConforming?: number | string | null;
  qualityTodo?: number | null;
  reports?: WorkOrderReport[];
};

export type WorkOrderAction = "START" | "REPORT" | "PAUSE" | "RESUME" | "FINISH";
export const WORK_ORDER_ACTIONS: Record<WorkOrderAction, { label: string; icon: string; path: string; done: string }> = {
  START: { label: "Iniciar", icon: "pi pi-play", path: "WebStartManufacturingWorkOrder", done: "iniciada" },
  REPORT: { label: "Registrar parte", icon: "pi pi-plus-circle", path: "WebReportManufacturingWorkOrder", done: "registrada" },
  PAUSE: { label: "Pausar", icon: "pi pi-pause", path: "WebPauseManufacturingWorkOrder", done: "pausada" },
  RESUME: { label: "Reanudar", icon: "pi pi-play", path: "WebResumeManufacturingWorkOrder", done: "reanudada" },
  FINISH: { label: "Terminar", icon: "pi pi-check", path: "WebFinishManufacturingWorkOrder", done: "terminada" },
};
export const WORK_ORDER_ACTION_LABELS: Record<string, string> = {
  START: "Iniciada", REPORT: "Parte registrado", PAUSE: "Pausada", RESUME: "Reanudada", FINISH: "Terminada",
  PRIORITY: "Prioridad manual", MOVE_DAY: "Movida de día", REPLAN_RESOURCE: "Recursos reasignados por el plan",
};

export type WorkOrderSummary = { ready: number; inProgress: number; blocked: number; atRisk: number; total: number; operator?: WorkshopOperator };

export const WORK_ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendiente",
  READY: "Lista",
  IN_PROGRESS: "En curso",
  PAUSED: "Pausada",
  DONE: "Terminada",
  CANCELLED: "Cancelada",
};

/** Color del Tag de PrimeVue por estado de la OT. */
export function workOrderSeverity(status: string): "success" | "info" | "warn" | "secondary" | "danger" {
  switch (status) {
    case "READY":
      return "success";
    case "IN_PROGRESS":
      return "info";
    case "PENDING":
    case "PAUSED":
      return "warn";
    case "CANCELLED":
      return "danger";
    default:
      return "secondary";
  }
}

export type TraceFamilyItem = { relation: "PARENT" | "CHILD"; pkid: number; code: string; status: string; productCode: string; quantity: number | string };
export type TraceWorkOrder = {
  pkid: number; code: string; status: string; sequence: number; startedAt: string | null; startedBy: string | null;
  finishedAt: string | null; finishedBy: string | null; reportedQuantity: number | string; reportCount: number;
};
export type TraceReport = { workOrder: string; quantity: number | string; user: string | null; at: string | null; serials: string | null; deliversOutput: boolean };
export type TraceEvent = { workOrder: string; action: string; reason: string | null; user: string | null; at: string | null };
export type TraceMovement = {
  at: string | null; type: string; productCode: string; productDescription: string | null; quantity: number | string;
  from: string | null; to: string | null; notes: string | null; serials: string[];
};
export type OrderTrace = ManufacturingOrder & {
  family: TraceFamilyItem[];
  workOrders: TraceWorkOrder[];
  reports: TraceReport[];
  events: TraceEvent[];
  movements: TraceMovement[];
};

export type TraceTimelineItem = { at: string; icon: string; severity: "success" | "info" | "warn" | "secondary" | "danger"; title: string; detail: string | null; user: string | null };

const isNull = (v: string | null | undefined) => !v || v === "null";

/** Une en una sola línea de tiempo (por fecha) los hitos de la OF, los eventos de sus OT, los partes y los movimientos de almacén. */
export function buildTraceTimeline(t: OrderTrace): TraceTimelineItem[] {
  const items: TraceTimelineItem[] = [];
  const add = (at: string | null | undefined, item: Omit<TraceTimelineItem, "at">) => { if (!isNull(at)) items.push({ at: String(at), ...item }); };
  add(t.createdAt, { icon: "pi pi-plus-circle", severity: "secondary", title: "OF creada", detail: null, user: t.createdBy ?? null });
  add(t.confirmedAt, { icon: "pi pi-check-circle", severity: "info", title: "OF confirmada", detail: "Se congelan ruta, lista de materiales y OT", user: t.confirmedBy ?? null });
  for (const e of t.events) {
    add(e.at, { icon: "pi pi-bolt", severity: e.action === "FINISH" ? "success" : e.action === "PAUSE" ? "warn" : "info",
      title: `${e.workOrder} · ${WORK_ORDER_ACTION_LABELS_TRACE[e.action] ?? e.action}`, detail: e.reason, user: e.user });
  }
  for (const r of t.reports) {
    add(r.at, { icon: "pi pi-clipboard", severity: "success", title: `${r.workOrder} · Parte de ${formatQuantity(r.quantity)} uds`,
      detail: r.deliversOutput ? `Entrada a almacén${r.serials ? ` · series ${r.serials}` : ""}` : null, user: r.user });
  }
  for (const m of t.movements) {
    add(m.at, { icon: "pi pi-box", severity: m.type === "RECEIPT" || m.type === "IN" ? "success" : "warn",
      title: `Almacén · ${m.type} ${formatQuantity(m.quantity)} ${m.productCode}`,
      detail: [m.from ? `de ${m.from}` : null, m.to ? `a ${m.to}` : null, m.serials.length ? `series ${m.serials.join(", ")}` : null].filter(Boolean).join(" · ") || null, user: null });
  }
  add(t.finishedAt, { icon: "pi pi-flag", severity: "success", title: "OF terminada", detail: null, user: null });
  return items.sort((a, b) => a.at.localeCompare(b.at));
}

const WORK_ORDER_ACTION_LABELS_TRACE: Record<string, string> = { START: "Iniciada", REPORT: "Parte registrado", PAUSE: "Pausada", RESUME: "Reanudada", FINISH: "Terminada", PRIORITY: "Prioridad manual", MOVE_DAY: "Movida de día" };

export type ReportQuantityCheck = { ok: true; value: number; error: null } | { ok: false; value: null; error: string };

const MICRO = 1_000_000;

/**
 * Valida el texto que escribió el operario para un parte, sin corregirlo nunca: lo que no vale se rechaza con su motivo.
 * Los pendientes se usan sólo para validar, no para recortar el valor. En artículos con serie sólo se admiten enteros; en los
 * demás, hasta 6 decimales (coma o punto como separador decimal, nunca los dos).
 */
// ------------------------------------------------------------------------------------- planificación por operario (PLAN-01)

/** Una fila por fase abierta del plan (`/WebGetManufacturingPlan`): máquina, operarios y horario calculados por el motor. */
export type PlanRow = PhaseQuality & {
  operation: string | null;
  lateDays: number | null;
  /** Entrega contando a Calidad: fecha, por qué no la hay, de qué depende y días de retraso. */
  deliveryFinish?: string | null; deliveryHold?: string | null; deliveryCondition?: string | null; deliveryLateDays?: number | null;
  segments?: [string, string][];
  issueInherited?: boolean;
  predecessors?: number[];
  reservedDay?: string | null;
  readyAt?: string | null;
  /** La espera de la fase es obligatoria; si no, es solo margen de planificación. */
  waitMandatory?: boolean;
  /** Fase anterior ya terminada cuya espera todavía corre (contada desde su fin real). */
  finishedWait?: { code: string; operation: string | null; end: string; readyAt: string; waitMinutes: number; waitMandatory: boolean; childOrderCode?: string | null } | null;
  pkid: number;
  code: string;
  orderId: number;
  orderCode: string;
  productCode: string;
  resource: string | null;
  machineId: number | null;
  /** Centro de trabajo de la fase. */
  centerId?: number | null;
  operators: string[];
  operatorIds: number[];
  operatorsNeeded: number;
  status: WorkOrderStatus;
  start: string | null;
  end: string | null;
  issue: string | null;
  pinnedMachineId: number | null;
  crewFixed: boolean;
  canPin: boolean;
  /** Última publicación (ver Dlg_PublicarRecursos): lo previsto, aunque luego ejecute otra persona. Null si nunca se publicó. */
  publishedMachineId: number | null;
  publishedEmployeeIds: number[] | null;
  publishedAt: string | null;
  /** Motivo real de material cuando está pendiente de liberación/reserva; null en cualquier otro bloqueo (reutiliza el bloqueo existente). */
  materialBlock: string | null;
};

export type PlanOperator = { id: number; name: string };

/** Cuerpo de `/WebPublishManufacturingWorkOrders`: lo que había cuando se revisó (expected*), para detectar si cambió. */
export type PublishBatchItem = {
  workOrderId: number;
  machineId: number | null;
  employeeIds: number[];
  expectedMachineId: number | null;
  expectedEmployeeIds: number[];
};

export const PUBLISH_WORK_ORDERS_PATH = "/WebPublishManufacturingWorkOrders";

export function checkReportQuantity(text: string | null | undefined, pending: number | string | null | undefined, serialized: boolean): ReportQuantityCheck {
  const fail = (error: string): ReportQuantityCheck => ({ ok: false, value: null, error });
  const raw = (text ?? "").trim();
  if (raw === "") return fail("Indica la cantidad buena a registrar.");
  if (/^-/.test(raw)) return fail("La cantidad debe ser mayor que cero.");
  if (!/^\d+([.,]\d+)?$/.test(raw)) return fail("Escribe sólo cifras, sin letras ni separadores de miles.");
  const [whole, decimals = ""] = raw.split(/[.,]/);
  if (decimals !== "" && serialized) return fail("Este artículo lleva serie: sólo se admiten unidades enteras.");
  if (decimals.length > 6) return fail("La cantidad admite como máximo 6 decimales.");
  const micro = Number(whole) * MICRO + Number((decimals + "000000").slice(0, 6));
  if (micro <= 0) return fail("La cantidad debe ser mayor que cero.");
  const left = Math.round(Number(pending ?? 0) * MICRO);
  if (micro > left) {
    const shown = formatQuantity(Number(pending ?? 0));
    return fail(left <= 0 ? "No quedan unidades pendientes." : `Solo quedan ${shown} ${Number(pending) === 1 ? "unidad pendiente" : "unidades pendientes"}.`);
  }
  return { ok: true, value: micro / MICRO, error: null };
}
