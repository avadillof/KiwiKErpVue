import type { MonitorJob } from "./monitorTypes";

export type SequencerFilter = "all" | "run" | "pause" | "ready" | "wait" | "blocked" | "late" | "unassigned" | "done";

interface FilterContext {
  isBlocked: (job: MonitorJob) => boolean;
  isWaiting: (job: MonitorJob) => boolean;
  late: (job: MonitorJob) => boolean;
  unassignedIds: ReadonlySet<number>;
  machineLabels?: ReadonlyMap<number, string>;
}

function matchesState(job: MonitorJob, filter: SequencerFilter, context: FilterContext): boolean {
  if (filter === "all") return true;
  if (filter === "done" || job.status === "DONE") return filter === "done" && job.status === "DONE";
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
