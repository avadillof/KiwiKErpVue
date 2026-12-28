import { ordGet, ordPost } from "@/services/Fabricacion/ordersApi";

/** Un cambio del escenario tal y como lo espera el servidor. */
export type SimChange =
  | { type: "MACHINE_DOWN"; machineId: number; from: string; to: string }
  | { type: "OPERATOR_ABSENT"; employeeId: number; from: string; to: string }
  | { type: "EXTRA_OPERATORS"; centerId: number; count: number }
  | { type: "PRIORITY"; orderId: number; priority: number }
  | { type: "DUE_DATE"; orderId: number; date: string }
  | { type: "SPEEDUP"; centerId: number; percent: number };

export type SimChangeType = SimChange["type"];

export interface SimOptions {
  machines: { id: number; label: string; centerId: number }[];
  centers: { id: number; name: string }[];
  operators: { id: number; name: string }[];
  orders: { orderId: number; orderCode: string; productCode: string; priorityLabel: string; targetDate: string | null }[];
  today: string;
}

export interface SimOrderRow {
  orderId: number; orderCode: string; productCode: string; targetDate: string | null;
  baseFinish: string | null; scenarioFinish: string | null; baseLateDays: number | null; scenarioLateDays: number | null;
  scenarioIssue: string | null; effect: "IMPROVED" | "WORSE" | "SAME";
}

export interface SimTotals { orders: number; late: number; lateDays: number; unplanned: number; lastFinish: string | null }
export interface SimSummary {
  base: SimTotals; scenario: SimTotals; improved: number; worse: number; same: number;
  machines: { id: number; label: string; baseLoad: number; scenarioLoad: number }[];
  baseBottleneck: string | null; scenarioBottleneck: string | null;
}

export interface SimResult<Monitor = any> { base: Monitor; scenario: Monitor; summary: SimSummary; orders: SimOrderRow[] }

export const SIM_TYPES: { value: SimChangeType; label: string; icon: string; hint: string }[] = [
  { value: "MACHINE_DOWN", label: "Máquina parada", icon: "pi pi-ban", hint: "Una máquina no está disponible en un periodo." },
  { value: "OPERATOR_ABSENT", label: "Operario ausente", icon: "pi pi-user-minus", hint: "Un operario no trabaja en un periodo." },
  { value: "EXTRA_OPERATORS", label: "Operarios extra", icon: "pi pi-user-plus", hint: "Más operarios en un centro, con el turno de uno de sus operarios." },
  { value: "PRIORITY", label: "Prioridad de una OF", icon: "pi pi-sort-amount-up", hint: "Cambia la prioridad de una OF (sólo afecta a sus fases sin empezar)." },
  { value: "DUE_DATE", label: "Fecha objetivo", icon: "pi pi-calendar", hint: "Adelanta o retrasa la fecha objetivo de una OF." },
  { value: "SPEEDUP", label: "Reducir tiempos", icon: "pi pi-bolt", hint: "Reduce un porcentaje los tiempos de las fases de un centro." },
];

export const SIM_PRIORITIES = [
  { label: "Máxima", value: 0 }, { label: "Urgente", value: 1 }, { label: "Alta", value: 2 },
  { label: "Normal", value: 3 }, { label: "Baja", value: 4 }, { label: "Muy baja", value: 5 },
];

export const MAX_SIM_CHANGES = 20;

/** Fecha local AAAA-MM-DD sin pasar por UTC (evita el desfase de un día). */
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shortDate = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");
const period = (from: string, to: string) => (from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`);

/** Texto corto de un cambio para su chip. */
export function describeChange(change: SimChange, options: SimOptions): string {
  const machine = (id: number) => options.machines.find((m) => m.id === id)?.label.split(" · ")[0] ?? `Máquina ${id}`;
  const center = (id: number) => options.centers.find((c) => c.id === id)?.name ?? `Centro ${id}`;
  const order = (id: number) => options.orders.find((o) => o.orderId === id)?.orderCode ?? `OF ${id}`;
  switch (change.type) {
    case "MACHINE_DOWN": return `${machine(change.machineId)} parada ${period(change.from, change.to)}`;
    case "OPERATOR_ABSENT": return `${options.operators.find((o) => o.id === change.employeeId)?.name ?? "Operario"} ausente ${period(change.from, change.to)}`;
    case "EXTRA_OPERATORS": return `+${change.count} operario${change.count === 1 ? "" : "s"} en ${center(change.centerId)}`;
    case "PRIORITY": return `${order(change.orderId)} → ${SIM_PRIORITIES.find((p) => p.value === change.priority)?.label ?? change.priority}`;
    case "DUE_DATE": return `${order(change.orderId)} objetivo ${shortDate(change.date)}`;
    case "SPEEDUP": return `−${change.percent} % tiempos en ${center(change.centerId)}`;
  }
}

/** Minutos de diferencia entre dos fechas ISO locales (yyyy-MM-ddTHH:mm); positivo si el escenario termina más tarde. */
function minutesBetween(base: string, scenario: string): number {
  return Math.round((Date.parse(scenario) - Date.parse(base)) / 60000);
}

const durationText = (minutes: number) => {
  const m = Math.abs(minutes);
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h >= 24) return `${Math.round(h / 24)} d`;
  return h > 0 ? `${h} h${rest ? ` ${rest} min` : ""}` : `${rest} min`;
};

/** OF cuya hora de fin cambia entre el plan actual y el escenario (aunque el día o el retraso sean los mismos). */
export function finishShifts(orders: SimOrderRow[]) {
  return orders
    .filter((o) => o.baseFinish && o.scenarioFinish && o.baseFinish !== o.scenarioFinish)
    .map((o) => ({ orderCode: o.orderCode, minutes: minutesBetween(o.baseFinish as string, o.scenarioFinish as string) }))
    .filter((o) => o.minutes !== 0);
}

/**
 * Frase de lectura del resultado, calculada con las cifras que devuelve el servidor. Si ninguna OF cambia de retraso pero sí de hora de fin,
 * lo dice (no afirma que «no cambia nada» cuando la tabla muestra cambios de hora).
 */
export function headline(summary: SimSummary, orders: SimOrderRow[] = []): string {
  const parts: string[] = [];
  const lateDiff = summary.scenario.late - summary.base.late;
  if (lateDiff < 0) parts.push(`${-lateDiff} OF${-lateDiff === 1 ? "" : "s"} dejan de llegar tarde`);
  else if (lateDiff > 0) parts.push(lateDiff === 1 ? "1 OF más llega tarde" : `${lateDiff} OF más llegan tarde`);
  const daysDiff = summary.scenario.lateDays - summary.base.lateDays;
  if (daysDiff < 0) parts.push(`${daysDiff} d de retraso`.replace("-", "−"));
  else if (daysDiff > 0) parts.push(`+${daysDiff} d de retraso`);
  const unplanned = summary.scenario.unplanned - summary.base.unplanned;
  if (unplanned > 0) parts.push(`${unplanned} OF sin fecha calculada`);
  else if (unplanned < 0) parts.push(`${-unplanned} OF recuperan fecha calculada`);
  if (summary.baseBottleneck !== summary.scenarioBottleneck && summary.scenarioBottleneck) parts.push(`el cuello de botella pasa a ${summary.scenarioBottleneck.split(" · ")[0]}`);
  const shifts = finishShifts(orders);
  if (parts.length) return parts.join(" · ");
  if (!shifts.length) return "El escenario no cambia el plan de ninguna OF.";
  const biggest = shifts.reduce((a, b) => (Math.abs(b.minutes) > Math.abs(a.minutes) ? b : a));
  return `No cambia ningún retraso ni día de entrega, pero ${shifts.length} OF ${shifts.length === 1 ? "cambia" : "cambian"} de hora de fin `
    + `(la mayor: ${biggest.orderCode}, ${biggest.minutes > 0 ? "+" : "−"}${durationText(biggest.minutes)}).`;
}

export const simOptions = () => ordGet<SimOptions>("/WebGetManufacturingSimulatorOptions");
export const simulate = (changes: SimChange[], days: number) => ordPost<SimResult>("/WebSimulateManufacturingPlan", { changes, days });

// ------------------------------------------------------------------------------------------ incidencias de recursos

export type IncidentKind = "MACHINE" | "OPERATOR";

export interface Incident { id: number; kind: IncidentKind; resourceId: number; resource: string | null; from: string; to: string | null; reason: string; by: string | null }
export interface AffectedWorkOrder { pkid: number; code: string; orderCode: string; productCode: string; operation: string | null; center: string | null; /** Puedes detenerla: gestionas órdenes o trabajas en su centro. */ mine: boolean }
export interface IncidentImpact { resource: string; summary: SimSummary; orders: SimOrderRow[]; affected: AffectedWorkOrder[] }
export interface IncidentInput { kind: IncidentKind; resourceId: number; from: string; to: string | null; reason?: string }

/** Fecha y hora local AAAA-MM-DDTHH:mm sin pasar por UTC. */
export const toIsoDateTime = (d: Date) => `${toIsoDate(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export const listIncidents = () => ordGet<Incident[]>("/WebGetManufacturingIncidents");
export const incidentImpact = (input: IncidentInput) => ordPost<IncidentImpact>("/WebGetManufacturingIncidentImpact", input);
export const createIncident = (input: IncidentInput, pauseWorkOrders: number[]) => ordPost<{ id: number; paused: number }>("/WebCreateManufacturingIncident", { ...input, pauseWorkOrders });
export const closeIncident = (id: number, resolution: string) => ordPost(`/WebCloseManufacturingIncident/${id}`, { resolution, recovered: true });
