import type { MonitorJob } from "./monitorTypes";

/** Una pareja de OT que pueden compartir preparación (aviso del plan; no cambia nada). */
export interface SharePair {
  key: string;
  machine: string;
  first: MonitorJob | null;
  next: MonitorJob;
  savingMinutes: number;
  between: number;
  consecutive: boolean;
}

/** Parejas a partir de los trabajos del monitor: la segunda OT trae `setupShare` y apunta a la primera. Ordenadas por la hora de la segunda. */
export function sharePairs(jobs: MonitorJob[]): SharePair[] {
  const byId = new Map<number, MonitorJob>(jobs.map((j) => [j.pkid, j]));
  const pairs: SharePair[] = [];
  for (const job of jobs) {
    const share = job.setupShare;
    if (!share) continue;
    pairs.push({
      key: `${share.afterId}-${job.pkid}`,
      machine: job.resource ?? "Sin máquina",
      first: byId.get(share.afterId) ?? null,
      next: job,
      savingMinutes: share.savingMinutes,
      between: share.between,
      consecutive: share.consecutive,
    });
  }
  return pairs.sort((a, b) => (a.next.start ?? "").localeCompare(b.next.start ?? "") || a.next.pkid - b.next.pkid);
}

/** Totales para el pie del resumen. */
export function shareTotals(pairs: SharePair[]) {
  const total = pairs.reduce((sum, p) => sum + p.savingMinutes, 0);
  const already = pairs.filter((p) => p.consecutive).reduce((sum, p) => sum + p.savingMinutes, 0);
  return { pairs: pairs.length, minutes: total, alreadyMinutes: already, pendingMinutes: total - already };
}
