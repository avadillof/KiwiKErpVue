/**
 * Datos del plan de un día para los responsables de taller. Funciones puras: reciben lo que devuelve el monitor y las incidencias abiertas y
 * devuelven el informe ya ordenado; el PDF lo dibuja manufacturingDayPlanPdf.
 */

export interface ReportJob {
  pkid: number; code: string; orderCode: string; productCode: string; operation: string | null; resource: string | null;
  start: string | null; end: string | null; status: string; operators: string[]; lateDays: number | null; issue: string | null;
  /** Tramos exactos en que se trabaja (los calcula el plan); si faltan se usa el tramo único inicio–fin. */
  segments?: [string, string][];
  quantity?: number | null; customer?: string | null; materialBlock?: string | null;
}
export interface ReportMachine { id: number; label: string; operators: string[]; windows: [string, string][]; downtimes?: [string, string][]; jobs: ReportJob[] }
export interface ReportSource { now: string; machines: ReportMachine[]; unassigned: ReportJob[] }
export interface ReportIncident { kind: string; resource: string | null; from: string; to: string | null; reason: string }

export interface ReportRow { job: ReportJob; span: string; late: boolean }
export interface ReportMachineBlock { label: string; shifts: string; downtime: string | null; rows: ReportRow[] }
export interface ReportOperatorBlock { name: string; rows: (ReportRow & { machine: string })[] }
export interface DayReport {
  date: string; title: string; generatedAt: string;
  phases: number; machinesWithWork: number; machinesTotal: number; lateOrders: number; unassigned: number; incidents: ReportIncident[];
  machines: ReportMachineBlock[]; operators: ReportOperatorBlock[]; unassignedJobs: ReportJob[];
}

export const REPORT_STATUS: Record<string, string> = { IN_PROGRESS: "En curso", PAUSED: "Pausada", READY: "Lista", PENDING: "Espera a otras fases" };

const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const nextDay = (date: string) => { const d = new Date(`${date}T00:00:00`); d.setDate(d.getDate() + 1); return isoDate(d); };
const hhmm = (iso: string) => iso.substring(11, 16);
const dm = (iso: string) => `${iso.substring(8, 10)}/${iso.substring(5, 7)}`;

/** Una fase cuenta en el día si su tramo planificado se solapa con él. */
export const overlapsDay = (start: string | null, end: string | null, date: string) => !!start && !!end && start < `${nextDay(date)}T00:00` && end > `${date}T00:00`;

/** Tramos de trabajo de la fase que caen en el día, recortados a él; vacío si no trabaja ese día. */
export function daySpans(job: ReportJob, date: string): [string, string][] {
  const dayStart = `${date}T00:00`;
  const dayEnd = `${nextDay(date)}T00:00`;
  const raw: [string, string][] = job.segments?.length ? job.segments : job.start && job.end ? [[job.start, job.end]] : [];
  return raw
    .filter(([a, b]) => a < dayEnd && b > dayStart)
    .map(([a, b]) => [a < dayStart ? dayStart : a, b > dayEnd ? dayEnd : b] as [string, string]);
}

/** «08:00–10:30 · 11:00–15:00»: sólo los tramos en que se trabaja ese día (24:00 si sigue a medianoche). */
export function daySpanLabel(job: ReportJob, date: string): string {
  const dayEnd = `${nextDay(date)}T00:00`;
  return daySpans(job, date).map(([a, b]) => `${hhmm(a)}–${b === dayEnd ? "24:00" : hhmm(b)}`).join(" · ");
}

/** «08:00 – 10:30»; si empieza o acaba otro día, lo indica («ayer 22:00 – 06:00», «… – 11/12 02:00»). */
export function spanLabel(start: string, end: string, date: string): string {
  const s = start.substring(0, 10) < date ? `${dm(start)} ${hhmm(start)}` : hhmm(start);
  const e = end.substring(0, 10) > date ? `${dm(end)} ${hhmm(end)}` : hhmm(end);
  return `${s} – ${e}`;
}

/** Turnos de la máquina que caen en el día, ya unidos si se tocan («06:00–14:00 · 15:00–19:00»). */
function shiftsOf(windows: [string, string][], date: string): string {
  const day = `${date}T00:00`;
  const end = `${nextDay(date)}T00:00`;
  const parts = windows
    .filter(([a, b]) => a < end && b > day)
    .map(([a, b]) => `${a < day ? "00:00" : hhmm(a)}–${b > end ? "24:00" : hhmm(b)}`);
  return parts.length ? parts.join(" · ") : "Sin turno";
}

function downtimeOf(machine: ReportMachine, date: string): string | null {
  const hit = (machine.downtimes ?? []).filter(([a, b]) => overlapsDay(a, b, date));
  return hit.length ? hit.map(([a, b]) => spanLabel(a, b, date)).join(" · ") : null;
}

const byStart = (a: { job: ReportJob; span: string }, b: { job: ReportJob; span: string }) => a.span.localeCompare(b.span) || a.job.code.localeCompare(b.job.code);

export function buildDayReport(source: ReportSource, incidents: ReportIncident[], date: string, longDate: string): DayReport {
  const machines: ReportMachineBlock[] = [];
  const byOperator = new Map<string, (ReportRow & { machine: string })[]>();
  const lateOrders = new Set<string>();
  let phases = 0;
  let withWork = 0;
  for (const m of source.machines) {
    const rows: ReportRow[] = m.jobs
      .filter((j) => daySpans(j, date).length > 0)
      .map((job) => ({ job, span: daySpanLabel(job, date), late: (job.lateDays ?? 0) > 0 }))
      .sort(byStart);
    phases += rows.length;
    if (rows.length) withWork++;
    for (const r of rows) {
      if (r.late) lateOrders.add(r.job.orderCode);
      for (const name of r.job.operators ?? []) {
        if (!byOperator.has(name)) byOperator.set(name, []);
        byOperator.get(name)!.push({ ...r, machine: m.label });
      }
    }
    machines.push({ label: m.label, shifts: shiftsOf(m.windows, date), downtime: downtimeOf(m, date), rows });
  }
  const operators = [...byOperator.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "es"))
    .map(([name, rows]) => ({ name, rows: rows.sort(byStart) }));
  return {
    date, title: longDate, generatedAt: `${dm(source.now)}/${source.now.substring(0, 4)} ${hhmm(source.now)}`,
    phases, machinesWithWork: withWork, machinesTotal: source.machines.length, lateOrders: lateOrders.size, unassigned: source.unassigned.length,
    incidents, machines, operators, unassignedJobs: source.unassigned,
  };
}
