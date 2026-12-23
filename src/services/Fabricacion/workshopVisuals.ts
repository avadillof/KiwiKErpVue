import { resourceCapacity, type WorkshopData, type workshopView } from "./workshopWidgets";

/** Lo que dibuja el resumen del taller: agrupa datos que ya calculan el Back y `workshopView`; no decide nada. */
export type View = ReturnType<typeof workshopView>;
export type Blocked = View["blocked"][number];
export type Delivery = View["deliveries"][number];
type Capacity = ReturnType<typeof resourceCapacity>[number];

const DAY = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
export const plusDays = (date: string, days: number) => new Date(utc(date) + days * DAY).toISOString().slice(0, 10);

/** Hay que hacer algo (pedir material, liberar, asignar recursos) o basta con esperar a que acabe lo anterior. */
const ACTION: Record<string, string> = { Material: "Falta material", Liberación: "Fases de OF sin liberar", Recursos: "Sin hueco, máquina u operario" };
const WAIT: Record<string, string> = { "OF hija": "Esperan a una OF hija", Espera: "Secado o espera del proceso", "Fase previa": "Esperan su turno en la ruta" };
export type BlockGroup = { kind: string; label: string; action: boolean; rows: Blocked[]; percent: number };
export function blockGroups(blocked: Blocked[]): BlockGroup[] {
  const groups = new Map<string, Blocked[]>();
  for (const row of blocked) groups.set(row.kind, [...(groups.get(row.kind) ?? []), row]);
  const top = Math.max(1, ...[...groups.values()].map((rows) => rows.length));
  return [...groups].map(([kind, rows]) => ({ kind, label: ACTION[kind] ?? WAIT[kind] ?? kind, action: kind in ACTION, rows, percent: Math.round((rows.length / top) * 100) }))
    .sort((a, b) => Number(b.action) - Number(a.action) || b.rows.length - a.rows.length);
}

export type LoadRow = { id: number; label: string; cells: (Capacity & { date: string })[]; percent: number };
/** Ocupación de cada máquina en los próximos días. Primero las más cargadas. Los días sin ningún turno no se dibujan. */
export function loadGrid(data: Pick<WorkshopData, "capacityMachines" | "now">, jobs: View["jobs"], days = 7): { dates: string[]; rows: LoadRow[] } {
  const today = data.now.slice(0, 10);
  const all = Array.from({ length: days }, (_, i) => plusDays(today, i));
  const byDay = all.map((date) => new Map(resourceCapacity(data.capacityMachines, jobs, date, data.now, false).map((row) => [row.id, { ...row, date }])));
  const used = all.map((_, i) => i).filter((i) => [...byDay[i].values()].some((cell) => cell.available || cell.busy));
  const rows = data.capacityMachines.map((machine) => {
    const cells = used.map((i) => byDay[i].get(machine.id)!);
    const available = cells.reduce((sum, cell) => sum + cell.available, 0);
    return { id: machine.id, label: machine.label ?? machine.name ?? String(machine.id), cells, percent: available ? Math.round((cells.reduce((sum, cell) => sum + cell.busy, 0) / available) * 100) : 0 };
  });
  return { dates: used.map((i) => all[i]), rows: rows.sort((a, b) => b.percent - a.percent || a.label.localeCompare(b.label, "es")) };
}

/** Fases terminadas por día, hasta hoy incluido, y la media de los días en que se terminó alguna (sin contar hoy, que está a medias). */
export function rhythm(completed: WorkshopData["completed"], today: string, days = 14) {
  const counts = new Map<string, number>();
  for (const row of completed) counts.set(row.finishedAt.slice(0, 10), (counts.get(row.finishedAt.slice(0, 10)) ?? 0) + 1);
  const points = Array.from({ length: days }, (_, i) => { const date = plusDays(today, i - days + 1); return { date, count: counts.get(date) ?? 0 }; });
  const worked = points.filter((point) => point.count && point.date !== today);
  return { points, average: worked.length ? Math.round(worked.reduce((sum, point) => sum + point.count, 0) / worked.length) : null };
}

export type DeliveryBar = Delivery & { target: number; end: number | null };
/** Posición (0–100) del fin previsto y de la fecha objetivo de cada orden en una escala común. Lo más ajustado, primero. */
export function deliveryScale(deliveries: Delivery[], today: string) {
  const dates = deliveries.flatMap((row) => [row.targetDate!, ...(row.finish ? [row.finish] : [])]).map(utc);
  const from = Math.min(utc(today), ...dates);
  const to = Math.max(from + 7 * DAY, ...dates);
  const at = (iso: string) => ((utc(iso) - from) / (to - from)) * 100;
  const rows: DeliveryBar[] = deliveries.map((row) => ({ ...row, target: at(row.targetDate!), end: row.finish ? at(row.finish) : null }))
    .sort((a, b) => (a.margin ?? -Infinity) - (b.margin ?? -Infinity) || a.targetDate!.localeCompare(b.targetDate!));
  return { rows, today: at(today), from: new Date(from).toISOString().slice(0, 10), to: new Date(to).toISOString().slice(0, 10) };
}

export type Headline = { tone: "ok" | "warn" | "bad"; title: string; facts: string[] };
/** El estado en una frase: rojo si algo llega tarde o se queda sin sitio; ámbar si hay que mover algo; verde si solo queda trabajar. */
export function headline(view: View, unassigned: number): Headline {
  const late = view.deliveries.filter((row) => row.margin !== null && row.margin < 0).length;
  const lost = view.deliveries.filter((row) => row.margin === null).length;
  const facts: string[] = [];
  const say = (n: number, one: string, many: string) => { if (n) facts.push(`${n} ${n === 1 ? one : many}`); };
  say(late, "orden llega tarde", "órdenes llegan tarde");
  say(lost, "orden con fecha objetivo no tiene fin previsto", "órdenes con fecha objetivo no tienen fin previsto");
  say(unassigned, "fase sin máquina", "fases sin máquina");
  const bad = facts.length > 0;
  const groups = blockGroups(view.blocked).filter((group) => group.action);
  const of = (kind: string) => groups.find((group) => group.kind === kind)?.rows.length ?? 0;
  say(of("Material"), "fase sin material", "fases sin material");
  say(of("Liberación"), "fase por liberar al taller", "fases por liberar al taller");
  say(of("Recursos"), "fase sin recursos", "fases sin recursos");
  if (bad) return { tone: "bad", title: late ? "Hay entregas en riesgo" : "Hay trabajo sin sitio en el plan", facts };
  if (facts.length) return { tone: "warn", title: "Se llega a las entregas, con cosas por resolver", facts };
  if (!view.jobs.length) return { tone: "ok", title: "No hay trabajo abierto en el taller", facts };
  return { tone: "ok", title: "Todo en marcha", facts: [view.deliveries.length ? "Se llega a todas las entregas y nada espera material ni liberación" : "Nada espera material ni liberación"] };
}
