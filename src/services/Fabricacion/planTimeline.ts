/**
 * Vista de línea de tiempo del plan: funciones puras que convierten las fases del plan en barras por operario y en la carga de cada día.
 * Solo lee lo que ya calcula el plan; no decide nada ni cambia datos.
 */

export type FinishedWait = { code: string; operation: string | null; end: string; readyAt: string; waitMandatory?: boolean; childOrderCode?: string | null };

export type TimelineRow = {
  pkid: number;
  code: string;
  orderId: number;
  orderCode: string;
  productCode?: string;
  machineId?: number | null;
  resource?: string | null;
  operation: string | null;
  operatorIds: number[];
  status: string;
  start: string | null;
  end: string | null;
  segments?: [string, string][];
  /** Fin más la espera del proceso: cuándo pueden empezar las fases que dependen de esta. */
  readyAt?: string | null;
  /** Fase anterior ya terminada cuya espera todavía corre. Ya no está en el plan, así que su espera se dibuja junto a la fase que la aguarda. */
  finishedWait?: FinishedWait | null;
  publishedAt?: string | null;
  canPin?: boolean;
};

export type BarKind = "running" | "assigned" | "proposal";
export type GroupBy = "operators" | "machines" | "orders";
/** Un tramo de trabajo. `level` es la altura dentro de la fila: las fases que coinciden en el tiempo se apilan. */
export type Bar = { row: TimelineRow; date: string; from: number; to: number; kind: BarKind; conflict: boolean; level: number };
/** Espera del proceso (secado, curado, trabajo externo) que corre al acabar una fase, sin ocupar máquina ni operario. */
export type Wait = { row: TimelineRow; date: string; from: number; to: number; minutes: number; level: number };
export type Lane = { id: number; label: string; sub: string; bars: Bar[]; waits: Wait[]; waitLevels: number; minutes: number; phases: number; levels: number };
export type LaneNames = { operators: Map<number, string>; machines: Map<number, string> };

const pad = (n: number) => String(n).padStart(2, "0");
export const nextDay = (date: string) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const minuteOf = (iso: string, date: string) => (iso.substring(0, 10) > date ? 1440 : iso.substring(0, 10) < date ? 0 : Number(iso.substring(11, 13)) * 60 + Number(iso.substring(14, 16)));

/** Tramos de trabajo de la fase que caen en el día, en minutos desde las 00:00. Un hito sin duración no ocupa barra. */
export function daySpans(row: TimelineRow, date: string): [number, number][] {
  const raw: [string, string][] = row.segments?.length ? row.segments : row.start && row.end ? [[row.start, row.end]] : [];
  const out: [number, number][] = [];
  for (const [a, b] of raw) {
    if (a.substring(0, 10) > date || b.substring(0, 10) < date) continue;
    const from = minuteOf(a, date);
    const to = minuteOf(b, date);
    if (to > from) out.push([from, to]);
  }
  return out;
}

/** Minutos de espera del proceso tras la fase; 0 si no tiene o si aún no hay horario. */
export function waitAfter(row: Pick<TimelineRow, "end" | "readyAt">): number {
  if (!row.end || !row.readyAt || row.readyAt <= row.end) return 0;
  const utc = (iso: string) => Date.parse(`${iso.slice(0, 16)}:00Z`);
  return Math.round((utc(row.readyAt) - utc(row.end)) / 60_000);
}

type WaitSource = Pick<TimelineRow, "code" | "operation" | "end" | "readyAt" | "finishedWait">;

function waitSources<T extends WaitSource>(rows: readonly T[]): T[] {
  return rows.flatMap((row) => row.finishedWait ? [row, { ...row, ...row.finishedWait }] : [row]);
}

/** Esperas visibles en un carril del Secuenciador, apiladas aparte del trabajo. */
export function sequencerWaits(rows: readonly WaitSource[], start: number, end: number, timeOf: (iso: string) => number) {
  const seen = new Set<string>();
  const spans = waitSources(rows).flatMap((row) => {
    const minutes = waitAfter(row);
    if (!minutes || !row.end || !row.readyAt) return [];
    const from = Math.max(start, timeOf(row.end));
    const to = Math.min(end, timeOf(row.readyAt));
    const key = `${row.code} ${row.end} ${row.readyAt}`;
    if (!(to > from) || seen.has(key)) return [];
    seen.add(key);
    return [{ key, row, from, to, minutes }];
  });
  const ends: number[] = [];
  const waits = spans.sort((a, b) => a.from - b.from || a.to - b.to).map((span) => {
    const firstFree = ends.findIndex((previousEnd) => previousEnd <= span.from);
    const level = firstFree < 0 ? ends.length : firstFree;
    ends[level] = span.to;
    return { ...span, level };
  });
  return { waits, levels: ends.length };
}

/** La fase anterior cuya espera marca la primera hora posible de esta. Nada si lo que manda es el fin de otra fase sin espera. */
export function limitingWait<T extends Pick<TimelineRow, "end" | "readyAt">>(previous: readonly T[]): T | null {
  let last: T | null = null;
  const ready = (row: T) => row.readyAt ?? row.end ?? "";
  for (const row of previous) if (!last || ready(row) > ready(last)) last = row;
  return last && waitAfter(last) > 0 ? last : null;
}

export function kindOf(row: TimelineRow): BarKind {
  if (row.status === "IN_PROGRESS" || row.status === "PAUSED") return "running";
  return row.publishedAt ? "assigned" : "proposal";
}

function lanesOf(row: TimelineRow, by: GroupBy, names: LaneNames): { id: number; label: string; sub: string }[] {
  if (by === "orders") return [{ id: row.orderId, label: row.orderCode, sub: row.productCode ?? "" }];
  if (by === "machines") {
    if (row.machineId == null) return [{ id: 0, label: "Sin máquina", sub: "" }];
    return [{ id: row.machineId, label: collapseLabel(names.machines.get(row.machineId) ?? row.resource ?? `Máquina ${row.machineId}`), sub: "" }];
  }
  const ids = row.operatorIds.length ? row.operatorIds : [0];
  return ids.map((id) => ({ id, label: id ? names.operators.get(id) ?? `Operario ${id}` : "Sin operario asignado", sub: "" }));
}

/** «MAQUINA-A-1 · MAQUINA-A-1» se dice una sola vez cuando código y nombre coinciden. */
export function collapseLabel(label: string): string {
  const parts = label.split(" · ");
  return parts.length === 2 && parts[0].trim() === parts[1].trim() ? parts[0].trim() : label;
}

/** Filas con las fases que trabajan en los días indicados. Solo por operario tiene sentido avisar de solape: nadie está en dos sitios a la vez. */
export function buildLanes(rows: TimelineRow[], dates: string[], by: GroupBy, names: LaneNames): Lane[] {
  const lanes = new Map<number, Lane>();
  for (const row of rows) {
    const spans = dates.flatMap((date) => daySpans(row, date).map(([from, to]) => ({ date, from, to })));
    if (!spans.length) continue;
    for (const target of lanesOf(row, by, names)) {
      const lane = lanes.get(target.id) ?? { ...target, bars: [], waits: [], waitLevels: 0, minutes: 0, phases: 0, levels: 1 };
      for (const span of spans) {
        lane.bars.push({ row, ...span, kind: kindOf(row), conflict: false, level: 0 });
        lane.minutes += span.to - span.from;
      }
      lane.phases++;
      lanes.set(target.id, lane);
    }
  }
  // La espera se pinta en las filas que ya tienen trabajo esos días: por sí sola no crea fila ni cuenta como carga.
  const drawn = new Set<string>();
  for (const row of waitSources(rows)) {
    const minutes = waitAfter(row);
    if (!minutes) continue;
    const spans = dates.flatMap((date) => daySpans({ ...row, segments: undefined, start: row.end, end: row.readyAt! }, date).map(([from, to]) => ({ date, from, to })));
    for (const target of lanesOf(row, by, names)) for (const span of spans) {
      const key = `${target.id} ${row.code} ${span.date}`; // dos fases que esperan a la misma no la dibujan dos veces
      if (drawn.has(key)) continue;
      drawn.add(key);
      lanes.get(target.id)?.waits.push({ row, ...span, minutes, level: 0 });
    }
  }
  for (const lane of lanes.values()) {
    lane.waits.sort((a, b) => a.date.localeCompare(b.date) || a.from - b.from || a.to - b.to);
    lane.waitLevels = stack(lane.waits);
    lane.bars.sort((a, b) => a.date.localeCompare(b.date) || a.from - b.from || a.to - b.to);
    if (by === "operators" && lane.id) markConflicts(lane.bars);
    lane.levels = stack(lane.bars);
  }
  const first = (lane: Lane) => `${lane.bars[0].date} ${pad(Math.floor(lane.bars[0].from / 60))}${pad(lane.bars[0].from % 60)}`;
  return [...lanes.values()].sort((a, b) => Number(!a.id) - Number(!b.id)
    || (by === "orders" ? first(a).localeCompare(first(b)) : 0) || a.label.localeCompare(b.label, "es"));
}

function markConflicts(bars: Bar[]) {
  let widest: Bar | null = null;
  for (const bar of bars) {
    if (widest && widest.date === bar.date && bar.from < widest.to && bar.row.pkid !== widest.row.pkid) {
      widest.conflict = true;
      bar.conflict = true;
    }
    if (!widest || widest.date !== bar.date || bar.to > widest.to) widest = bar;
  }
}

/** Reparte las fases en alturas. Cada fase ocupa de su primer a su último tramo, para que la línea que los une no pase por debajo de otra. */
function stack(bars: (Bar | Wait)[]): number {
  if (!bars.length) return 0;
  const at = (date: string, minute: number) => `${date} ${String(minute).padStart(4, "0")}`;
  const jobs = new Map<number, { start: string; end: string }>();
  for (const bar of bars) {
    const start = at(bar.date, bar.from);
    const end = at(bar.date, bar.to);
    const job = jobs.get(bar.row.pkid);
    if (!job) jobs.set(bar.row.pkid, { start, end });
    else if (end > job.end) job.end = end;
  }
  const free: string[] = [];
  const level = new Map<number, number>();
  for (const [id, job] of jobs) {
    let n = free.findIndex((end) => end <= job.start);
    if (n < 0) n = free.length;
    free[n] = job.end;
    level.set(id, n);
  }
  for (const bar of bars) bar.level = level.get(bar.row.pkid) ?? 0;
  return Math.max(1, free.length);
}

/** Horas que se dibujan de cada día: las del trabajo, y como mínimo de 07:00 a 15:00. Horas enteras; la noche no ocupa pantalla. */
export function axisOf(lanes: Lane[]): { from: number; to: number } {
  let from = 7 * 60;
  let to = 15 * 60;
  for (const lane of lanes) {
    for (const bar of lane.bars) {
      from = Math.min(from, bar.from);
      to = Math.max(to, bar.to);
    }
  }
  return { from: Math.max(0, Math.floor(from / 60) * 60), to: Math.min(1440, Math.ceil(to / 60) * 60) };
}

/** Colores para distinguir órdenes. No se usan el verde, el azul claro ni el rojo de los estados. */
export const ORDER_COLORS = ["#7c3aed", "#ea7a0c", "#0891a6", "#d6338a", "#8a5a2b", "#1e3a8a", "#b89400", "#475569", "#a21caf", "#5b7f00"];

type OrderColorRef = Pick<TimelineRow, "orderId"> & Partial<Pick<TimelineRow, "orderCode">>;

/** El número de OF mantiene el color aunque otro día, filtro o vista muestre un conjunto distinto de órdenes. */
export function orderColor(order: OrderColorRef): string {
  const sequence = /^OF-(\d+)$/i.exec(order.orderCode ?? "")?.[1];
  const key = sequence ? Number(sequence) - 1 : order.orderId - 1;
  const index = ((key % ORDER_COLORS.length) + ORDER_COLORS.length) % ORDER_COLORS.length;
  return ORDER_COLORS[index]!;
}

export function orderColors(rows: OrderColorRef[]): Map<number, string> {
  return new Map(rows.map((row) => [row.orderId, orderColor(row)]));
}

const STEPS = [5, 10, 15, 30, 60, 120, 240];
/** Minutos entre marcas de hora: el paso más pequeño que deja al menos 56 px. Con el día entero muy lejos, solo la primera hora. */
export function tickStep(pxPerHour: number): number {
  return STEPS.find((step) => (step / 60) * pxPerHour >= 56) ?? 1440;
}

/** Minutos de trabajo previstos de cada operario en cada día (la OT cuenta una vez por persona que la hace). */
export function weekLoad(rows: TimelineRow[], dates: string[]): Map<number, Map<string, number>> {
  const out = new Map<number, Map<string, number>>();
  for (const date of dates) {
    for (const lane of buildLanes(rows, [date], "operators", { operators: new Map(), machines: new Map() })) {
      const byDay = out.get(lane.id) ?? new Map<string, number>();
      byDay.set(date, lane.minutes);
      out.set(lane.id, byDay);
    }
  }
  return out;
}

export function hours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
