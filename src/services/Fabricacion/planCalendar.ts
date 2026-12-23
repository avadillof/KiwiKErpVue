import type { ArchivedDayPlan } from "./dayPlanArchive";
import { daySpans, nextDay, type TimelineRow } from "./planTimeline";

/** Barra de fechas de Planificación: resume cada día del plan. Solo lee lo que ya calcula el Back. */
type Row = TimelineRow & { issue?: string | null; materialBlock?: string | null; lateDays?: number | null };
export type FinishedDay = { day: string; phases: number; orders: number; minutes: number };
export type CalendarDay = {
  date: string; phases: number; orders: number; minutes: number;
  /** Fases de ese día con material pendiente o con un aviso del plan. */
  blocked: number;
  finished: number; finishedMinutes: number;
  /** Órdenes que acaban ese día, pasada su fecha objetivo. */
  late: string[];
  /** Planes entregados a taller para ese día, el más reciente primero. */
  plans: ArchivedDayPlan[];
};

/** Lo que calcula el plan y lo que guarda el resumen del taller. */
export const DAYS_BACK = 29;
export const DAYS_AHEAD = 60;

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function calendarDays(today: string, rows: Row[], finished: FinishedDay[], plans: ArchivedDayPlan[]): CalendarDay[] {
  const days = new Map<string, CalendarDay & { ids: Set<number> }>();
  for (let i = -DAYS_BACK; i <= DAYS_AHEAD; i++) {
    const date = addDays(today, i);
    days.set(date, { date, phases: 0, orders: 0, minutes: 0, blocked: 0, finished: 0, finishedMinutes: 0, late: [], plans: [], ids: new Set() });
  }
  const last = addDays(today, DAYS_AHEAD);
  const ends = new Map<number, { code: string; end: string; late: boolean }>();
  for (const row of rows) {
    const start = row.segments?.[0]?.[0] ?? row.start;
    const end = row.segments?.[row.segments.length - 1]?.[1] ?? row.end ?? start;
    if (!start || !end) continue;
    const finish = row.readyAt && row.readyAt > end ? row.readyAt : end;
    const order = ends.get(row.orderId);
    if (!order || finish > order.end) ends.set(row.orderId, { code: row.orderCode, end: finish, late: (row.lateDays ?? 0) > 0 });
    for (let date = start.slice(0, 10); date <= end.slice(0, 10) && date <= last; date = nextDay(date)) {
      const day = days.get(date);
      if (!day) continue;
      const spans = daySpans(row, date);
      // Un hito sin duración también es una fase de ese día.
      if (!spans.length && start !== end) continue;
      day.phases++;
      day.ids.add(row.orderId);
      day.minutes += spans.reduce((sum, [from, to]) => sum + to - from, 0);
      if (row.materialBlock || row.issue) day.blocked++;
    }
  }
  for (const order of ends.values()) if (order.late) days.get(order.end.slice(0, 10))?.late.push(order.code);
  for (const item of finished) {
    const day = days.get(item.day);
    if (day) { day.finished = item.phases; day.finishedMinutes = item.minutes; }
  }
  for (const plan of plans) days.get(plan.day)?.plans.push(plan);
  return [...days.values()].map(({ ids, ...day }) => ({ ...day, orders: ids.size, late: day.late.sort(), plans: day.plans.sort((a, b) => b.version - a.version) }));
}
