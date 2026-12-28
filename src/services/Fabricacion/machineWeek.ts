// Parrilla «máquinas × días» de la agenda de planificación. Funciones puras sobre lo que devuelve el monitor del taller.
import { daySpans, nextDay, type ReportJob } from "./dayReport";
import { reservationDelayDays } from "./reservationDelay";
import { ownCenter } from "./workshopRole";

export interface WeekJob extends ReportJob {
  centerId?: number | null; canPin?: boolean; reservedDay?: string | null; machineId?: number | null; orderId?: number;
}
export interface WeekMachine { id: number; label: string; operators: string[]; windows: [string, string][]; downtimes?: [string, string][]; jobs: WeekJob[] }

export type CellState = "closed" | "free" | "busy" | "full" | "over";
export interface CellItem {
  pkid: number; code: string; orderCode: string; operation: string | null; time: string; status: string;
  editable: boolean; reservedDay: string | null; delayDays: number;
}
export interface DayCell { date: string; shiftMinutes: number; plannedMinutes: number; downtimeMinutes: number; state: CellState; items: CellItem[] }
export interface MachineRow { id: number; label: string; operators: string[]; cells: DayCell[]; plannedMinutes: number }

/** Minutos desde una referencia fija, sin zona horaria: los instantes del monitor son hora local sin desfase. */
const mins = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +iso.slice(11, 13), +iso.slice(14, 16)) / 60000;
const hhmm = (iso: string) => iso.substring(11, 16);

/** Minutos de las ventanas que caen en el día. */
export function minutesInDay(windows: [string, string][] | undefined, date: string): number {
  const from = `${date}T00:00`;
  const to = `${nextDay(date)}T00:00`;
  let total = 0;
  for (const [a, b] of windows ?? []) {
    const start = a < from ? from : a;
    const end = b > to ? to : b;
    if (start < end) total += mins(end) - mins(start);
  }
  return total;
}

export function cellState(shift: number, planned: number): CellState {
  if (shift <= 0) return "closed";
  if (planned <= 0) return "free";
  const ratio = planned / shift;
  return ratio > 1 ? "over" : ratio >= 0.9 ? "full" : "busy";
}

export function machineWeek(machines: WeekMachine[], dates: string[]): MachineRow[] {
  return machines.map((machine) => {
    let total = 0;
    const cells = dates.map((date) => {
      const shift = minutesInDay(machine.windows, date);
      const items: CellItem[] = [];
      let planned = 0;
      for (const job of machine.jobs) {
        const spans = daySpans(job, date);
        if (!spans.length) continue;
        for (const [a, b] of spans) planned += mins(b) - mins(a);
        items.push({
          pkid: job.pkid, code: job.code, orderCode: job.orderCode, operation: job.operation,
          time: spans.map(([a, b]) => `${hhmm(a)}–${b.startsWith(nextDay(date)) ? "24:00" : hhmm(b)}`).join(" · "),
          status: job.status, editable: !!job.canPin && ownCenter(job.centerId) && (job.status === "PENDING" || job.status === "READY"),
          reservedDay: job.reservedDay ?? null, delayDays: reservationDelayDays(job.reservedDay, job.start),
        });
      }
      items.sort((x, y) => x.time.localeCompare(y.time) || x.code.localeCompare(y.code));
      total += planned;
      return { date, shiftMinutes: shift, plannedMinutes: planned, downtimeMinutes: minutesInDay(machine.downtimes, date), state: cellState(shift, planned), items };
    });
    return { id: machine.id, label: machine.label, operators: machine.operators, cells, plannedMinutes: total };
  });
}

/** Fases abiertas que aún no tienen día previsto y se pueden planificar, de la más urgente a la menos. */
export function toPlan(jobs: WeekJob[]): WeekJob[] {
  return jobs.filter((j) => !!j.canPin && (j.status === "PENDING" || j.status === "READY") && !j.reservedDay)
    .sort((a, b) => (a.start ?? "9").localeCompare(b.start ?? "9") || a.code.localeCompare(b.code));
}
