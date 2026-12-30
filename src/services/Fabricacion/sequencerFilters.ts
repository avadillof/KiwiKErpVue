import type { MonitorJob } from "./monitorTypes";

export type SequencerFilter = "all" | "run" | "pause" | "ready" | "wait" | "blocked" | "late" | "unassigned";

interface FilterContext {
  isBlocked: (job: MonitorJob) => boolean;
  isWaiting: (job: MonitorJob) => boolean;
  late: (job: MonitorJob) => boolean;
  unassignedIds: ReadonlySet<number>;
  machineLabels?: ReadonlyMap<number, string>;
  /** «Mostrar terminadas hoy»: sin él, lo terminado no se ve. */
  showFinished?: boolean;
}

/** Lo terminado hoy, una vez cada OT y sin repetir ninguna que siga en el plan. `now` es la hora del servidor: pasada la medianoche, lo de ayer deja de contar. */
export function finishedToday(completed: readonly MonitorJob[] | undefined, now: string | undefined, planned: { has(id: number): boolean }): MonitorJob[] {
  const seen = new Set<number>();
  return (completed ?? []).filter((job) => {
    if (job.status !== "DONE" || planned.has(job.pkid) || seen.has(job.pkid) || (now && job.end?.slice(0, 10) !== now.slice(0, 10))) return false;
    seen.add(job.pkid);
    return true;
  });
}

function matchesState(job: MonitorJob, filter: SequencerFilter, context: FilterContext): boolean {
  if (job.status === "CANCELLED") return false;
  // Una terminada no está en curso, lista ni bloqueada: solo cabe en «Todas», y si se han pedido.
  if (job.status === "DONE") return filter === "all" && !!context.showFinished;
  if (filter === "all") return true;
  if (filter === "blocked") return context.isBlocked(job);
  const unassigned = context.unassignedIds.has(job.pkid);
  if (filter === "unassigned") return unassigned;
  if (unassigned) return false;

  switch (filter) {
    case "run": return job.status === "IN_PROGRESS";
    case "pause": return job.status === "PAUSED";
    case "ready": return job.status === "READY" && !context.isBlocked(job);
    case "wait": return context.isWaiting(job) && !context.isBlocked(job);
    case "late": return context.late(job);
  }
}

const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** Devuelve cada OT una sola vez aunque se muestre en varias filas de operarios. */
export function matchingJobIds(
  jobs: readonly MonitorJob[],
  query: string,
  filter: SequencerFilter,
  context: FilterContext,
): Set<number> {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const ids = new Set<number>();
  for (const job of jobs) {
    if (!matchesState(job, filter, context)) continue;
    if (terms.length) {
      const machine = job.machineId == null ? null : context.machineLabels?.get(job.machineId);
      const text = normalize([
        job.code, job.orderCode, job.productCode, job.operation, job.resource, machine, ...(job.operators ?? []),
      ].join(" "));
      if (!terms.every(term => text.includes(term))) continue;
    }
    ids.add(job.pkid);
  }
  return ids;
}
