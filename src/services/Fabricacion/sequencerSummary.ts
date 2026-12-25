/** Resumen del Secuenciador: ocupación de cada máquina, retrasos y fin previsto, calculados con los mismos datos que dibuja el plan. */
export interface SeqJob {
  pkid: number; orderCode: string; productCode: string; start: string | null; end: string | null; status: string;
  lateDays: number | null; deliveryLateDays?: number | null; targetDate: string | null; segments?: [string, string][];
}
export interface SeqMachine { id: number; label: string; windows: [string, string][]; jobs: SeqJob[] }
export interface SeqData { from: string; to: string; machines: SeqMachine[]; unassigned: { noTimes?: boolean }[] }

export interface MachineLoad { id: number; label: string; availableMinutes: number; busyMinutes: number; percent: number | null; jobs: number }
export interface LateOrder { orderCode: string; productCode: string; lateDays: number; targetDate: string | null }
export interface SeqSummary {
  loads: MachineLoad[];
  averagePercent: number | null;
  busiest: MachineLoad | null;
  idleMachines: number;
  lateOrders: LateOrder[];
  unassigned: number;
  withoutTimes: number;
  planEnd: string | null;
}

const ms = (iso: string) => Date.parse(iso);
const overlapMinutes = (aStart: number, aEnd: number, from: number, to: number) => Math.max(0, Math.min(aEnd, to) - Math.max(aStart, from)) / 60000;

/** Tramos en los que la fase ocupa la máquina: los exactos del plan si vienen, y si no el rango entero. */
function spans(job: SeqJob): [string, string][] {
  if (job.segments && job.segments.length) return job.segments;
  return job.start && job.end ? [[job.start, job.end]] : [];
}

export function sequencerSummary(data: SeqData): SeqSummary {
  const from = ms(data.from);
  const to = ms(data.to);
  const loads: MachineLoad[] = data.machines.map((m) => {
    const available = m.windows.reduce((s, [a, b]) => s + overlapMinutes(ms(a), ms(b), from, to), 0);
    const busy = m.jobs.reduce((s, j) => s + spans(j).reduce((t, [a, b]) => t + overlapMinutes(ms(a), ms(b), from, to), 0), 0);
    return {
      id: m.id, label: m.label, availableMinutes: Math.round(available), busyMinutes: Math.round(busy), jobs: m.jobs.length,
      percent: available > 0 ? Math.min(100, Math.round((busy / available) * 100)) : null,
    };
  });
  const measurable = loads.filter((l) => l.percent != null);
  const totalAvailable = measurable.reduce((s, l) => s + l.availableMinutes, 0);
  const totalBusy = measurable.reduce((s, l) => s + Math.min(l.busyMinutes, l.availableMinutes), 0);
  const busiest = measurable.reduce<MachineLoad | null>((best, l) => (best == null || (l.percent ?? 0) > (best.percent ?? 0) ? l : best), null);

  // Una OF tarde se cuenta una vez, con su peor retraso, aunque tenga varias fases en el periodo.
  const late = new Map<string, LateOrder>();
  let planEnd: string | null = null;
  for (const m of data.machines) {
    for (const j of m.jobs) {
      const days = Math.max(j.lateDays ?? 0, j.deliveryLateDays ?? 0);
      if (days > 0) {
        const known = late.get(j.orderCode);
        if (!known || days > known.lateDays) late.set(j.orderCode, { orderCode: j.orderCode, productCode: j.productCode, lateDays: days, targetDate: j.targetDate });
      }
      if (j.end && (planEnd == null || ms(j.end) > ms(planEnd))) planEnd = j.end;
    }
  }
  return {
    loads,
    averagePercent: totalAvailable > 0 ? Math.round((totalBusy / totalAvailable) * 100) : null,
    busiest,
    idleMachines: loads.filter((l) => l.jobs === 0).length,
    lateOrders: [...late.values()].sort((a, b) => b.lateDays - a.lateDays),
    unassigned: data.unassigned.length,
    withoutTimes: data.unassigned.filter((u) => u.noTimes).length,
    planEnd,
  };
}
