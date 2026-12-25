import type { Milestone } from "./qualityMilestones";
import type { SeqData, SeqJob } from "./sequencerSummary";

type Interval = [string, string];
type Span = [number, number];
type Resource = { id: number; label?: string; name?: string; windows: Interval[]; downtimes?: Interval[] };
type LiveOrder = {
  pkid: number; code: string; orderId: number; orderCode: string; operation: string;
  status: string; priority: number; targetDate: string | null; blocked: boolean; blockReasons: string[];
  blockingChildren?: number[]; materialShort?: boolean; releaseBlocked?: boolean; canStartAt?: string | null;
};
type Job = SeqJob & {
  code: string; orderId: number; operation: string | null; machineId: number | null; resource: string | null;
  operatorIds: number[]; operators: string[]; operatorsNeeded: number; workMinutes: number | null;
  noTimes?: boolean;
  issue: string | null; issueInherited?: boolean; predecessors?: number[];
};
type Delivery = {
  orderId: number; orderCode: string; productCode: string; targetDate: string | null; finish: string | null;
  issue: string | null; /** Entrega contando la espera de Calidad. */ deliveryFinish?: string | null; deliveryHold?: string | null; deliveryCondition?: string | null;
};
type Completed = {
  pkid: number; code: string; orderCode: string; phaseCode: string | null; operation: string | null;
  centerId: number | null; center: string | null; finishedAt: string; standardMinutes: number | null; actualMinutes: number | null;
};
export type WorkshopData = Omit<SeqData, "machines" | "unassigned"> & {
  day: string; now: string; historyFrom: string;
  machines: (Resource & { jobs: Job[]; label: string })[]; unassigned: Job[];
  capacityMachines: Resource[]; capacityOperators: Resource[];
  workOrders: LiveOrder[]; orders: Delivery[]; completed: Completed[]; milestones?: Milestone[];
};
export type PlanningFocus = { day?: string; query?: string; group?: "machines" | "operators" | "orders" };

const DAY = 86_400_000;
const minute = 60_000;
const time = (stamp: string) => Date.parse(stamp.length === 10 ? stamp : `${stamp.replace(" ", "T")}Z`);
const dayOf = (stamp?: string | null) => stamp?.slice(0, 10) ?? "";
const jobSpans = (row: Job): Interval[] => row.segments?.length ? row.segments : row.start && row.end ? [[row.start, row.end]] : [];

function merged(spans: Interval[], from: number, to: number): Span[] {
  const sorted = spans.map(([start, end]): Span => [Math.max(from, time(start)), Math.min(to, time(end))])
    .filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
  const union: Span[] = [];
  for (const span of sorted) {
    const last = union[union.length - 1];
    if (last && last[1] >= span[0]) last[1] = Math.max(last[1], span[1]);
    else union.push(span);
  }
  return union;
}

function subtract(windows: Span[], taken: Span[]): Span[] {
  const result: Span[] = [];
  for (const [from, to] of windows) {
    let start = from;
    for (const [a, b] of taken) {
      if (b <= start) continue;
      if (a >= to) break;
      if (a > start) result.push([start, a]);
      start = Math.max(start, b);
    }
    if (to > start) result.push([start, to]);
  }
  return result;
}
const duration = (spans: Span[]) => Math.round(spans.reduce((sum, [a, b]) => sum + b - a, 0) / minute);

export function resourceCapacity(resources: Resource[], jobs: Job[], day: string, now: string, operator: boolean) {
  const from = time(day);
  const to = from + DAY;
  const byResource = new Map<number, Interval[]>();
  for (const job of jobs) {
    const ids = operator ? job.operatorIds : job.machineId === null ? [] : [job.machineId];
    for (const id of ids) {
      const current = byResource.get(id) ?? [];
      current.push(...jobSpans(job));
      byResource.set(id, current);
    }
  }
  return resources.map((resource) => {
    const windows = subtract(merged(resource.windows, from, to), merged(resource.downtimes ?? [], from, to));
    const planned = merged(byResource.get(resource.id) ?? [], from, to);
    const free = subtract(windows, planned);
    const available = duration(windows);
    const busy = duration(planned);
    const next = free.find(([, end]) => end - Math.max(from, time(now)) >= minute);
    const nextStart = next ? Math.max(next[0], from, Math.ceil(time(now) / minute) * minute) : null;
    return {
      id: resource.id, label: resource.label ?? resource.name ?? String(resource.id), available, busy,
      free: duration(free), percent: available ? Math.round(busy / available * 100) : null,
      next: nextStart === null ? null : new Date(nextStart).toISOString().slice(11, 16),
      nextMinutes: next && nextStart !== null ? Math.round((next[1] - nextStart) / minute) : null,
    };
  }).sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1) || a.label.localeCompare(b.label, "es"));
}

export function workshopView(data: WorkshopData) {
  const jobs = [...new Map([...data.machines.flatMap((machine) => machine.jobs), ...data.unassigned].map((job) => [job.pkid, job])).values()];
  const byId = new Map(jobs.map((job) => [job.pkid, job]));
  const byOrder = new Map(data.orders.map((order) => [order.orderId, order]));
  const rank = (a: LiveOrder, b: LiveOrder) =>
    (byId.get(a.pkid)?.start ?? "9999").localeCompare(byId.get(b.pkid)?.start ?? "9999")
    || a.priority - b.priority || a.code.localeCompare(b.code);
  const ready = data.workOrders.filter((ot) => ot.status === "READY" && !ot.blocked).sort(rank)
    .map((ot) => ({ ot, plan: byId.get(ot.pkid) }));
  const starts = new Map<string, typeof ready>();
  for (const row of ready) {
    const plan = row.plan;
    if (plan?.start && plan.machineId !== null && plan.operatorIds.length > 0 && plan.operatorIds.length >= plan.operatorsNeeded) {
      const group = starts.get(plan.start) ?? [];
      group.push(row);
      starts.set(plan.start, group);
    }
  }
  const readyWithParallel = ready.map((row) => {
    const plan = row.plan;
    const parallel = plan?.start ? (starts.get(plan.start) ?? []).filter(({ ot, plan: other }) =>
      ot.pkid !== row.ot.pkid && plan.machineId !== null && plan.operatorIds.length > 0
      && plan.operatorIds.length >= plan.operatorsNeeded && other!.machineId !== plan.machineId
      && !other!.operatorIds.some((id) => plan.operatorIds.includes(id))).map(({ ot }) => ot.code) : [];
    return { ...row, parallel };
  });

  const blocked = data.workOrders.filter((ot) => ot.status === "PENDING" && (ot.blocked || !!byId.get(ot.pkid)?.issue))
    .map((ot) => {
      const plan = byId.get(ot.pkid);
      const children = (ot.blockingChildren ?? []).map((id) => byOrder.get(id)).filter((o): o is Delivery => !!o);
      const kind = children.length ? "OF hija" : ot.materialShort ? "Material" : ot.canStartAt ? "Espera"
        : ot.releaseBlocked ? "Liberación" : plan?.issue && !plan.issueInherited ? "Recursos" : "Fase previa";
      return { ot, plan, children, kind, reasons: [...new Set([...ot.blockReasons, ...(plan?.issue ? [plan.issue] : [])])] };
    }).sort((a, b) => Number(a.kind === "Fase previa") - Number(b.kind === "Fase previa") || rank(a.ot, b.ot));

  const dayJobs = jobs.filter((job) => jobSpans(job).some(([start, end]) => time(start) < time(data.day) + DAY && time(end) > time(data.day))
    || dayOf(job.start) === data.day).sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
  const finished = data.completed.filter((row) => dayOf(row.finishedAt) === data.day).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  const running = dayJobs.filter((job) => job.status === "IN_PROGRESS" || job.status === "PAUSED");
  const pending = dayJobs.filter((job) => job.status === "READY" || job.status === "PENDING");
  const deliveries = data.orders.filter((row) => row.targetDate).map((row) => ({
    ...row, finish: row.deliveryHold ? null : row.deliveryFinish ?? row.finish,
  })).map((row) => ({
    ...row, margin: row.finish ? (time(row.targetDate!) - time(dayOf(row.finish))) / DAY : null,
  })).sort((a, b) => a.targetDate!.localeCompare(b.targetDate!) || (a.margin ?? -Infinity) - (b.margin ?? -Infinity));
  const deviations = (by: "center" | "phase") => {
    const groups = new Map<string, { key: string; label: string; sample: number; standard: number; actual: number }>();
    for (const row of data.completed) {
      if (row.actualMinutes === null || !row.standardMinutes || row.standardMinutes <= 0) continue;
      const key = by === "center" ? String(row.centerId) : (row.phaseCode || row.operation || "");
      if (!key) continue;
      const label = by === "center" ? (row.center ?? "Sin centro") : [row.phaseCode, row.operation].filter(Boolean).join(" · ");
      const item = groups.get(key) ?? { key, label, sample: 0, standard: 0, actual: 0 };
      item.sample++;
      item.standard += row.standardMinutes;
      item.actual += row.actualMinutes;
      groups.set(key, item);
    }
    return [...groups.values()].map((item) => ({
      ...item, delta: Math.round(item.actual - item.standard), percent: Math.round((item.actual / item.standard - 1) * 100),
    })).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || b.sample - a.sample);
  };
  return { jobs, blocked, ready: readyWithParallel, dayJobs, finished, running, pending, deliveries, deviations };
}
