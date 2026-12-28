import { daySpanLabel } from "./dayReport";
import { ordGet, type PlanRow } from "./ordersApi";
import { ownCenter } from "./workshopRole";
import { setMilestones, type Milestone } from "./qualityMilestones";

type PlanPage = { content: PlanRow[]; totalPages: number; milestones?: Milestone[] };

// La API sirve como máximo 200 filas. Orden estable por OT aunque el motor recalcule las horas entre páginas.
export async function loadAgendaRows(): Promise<PlanRow[]> {
  const page = (index: number) => ordGet<PlanPage>("/WebGetManufacturingPlan", { page: index, size: 200, sort: "code" });
  const first = await page(0);
  setMilestones(first.milestones);
  const rows = new Map<number, PlanRow>();
  for (let index = 0; index < first.totalPages; index++) {
    const data = index === 0 ? first : await page(index);
    for (const row of data.content) rows.set(row.pkid, row);
  }
  return [...rows.values()];
}

export function canAssign(row: PlanRow) {
  return row.canPin && ownCenter(row.centerId) && (row.status === "PENDING" || row.status === "READY");
}

export function hasSchedule(row: PlanRow) {
  return !!row.start || !!row.segments?.length;
}

export function phaseCount(count: number) {
  return count === 1 ? "1 fase" : `${count} fases`;
}

export function crewIds(row: PlanRow) {
  return row.operatorIds.length ? row.operatorIds : [0];
}

export type AgendaDay = { date: string; label: string };
export type AgendaSlot = AgendaDay & { time: string };
export type AgendaEntry = { row: PlanRow; slots: AgendaSlot[] };
export type AgendaGroup = { id: number; name: string; entries: AgendaEntry[] };

/** Los tramos pertenecen a la OT. En una propuesta el equipo puede relevarse de un turno al siguiente. */
function slotsInRange(row: PlanRow, days: AgendaDay[]): AgendaSlot[] {
  const slots: AgendaSlot[] = [];
  for (const day of days) {
    const time = daySpanLabel(row, day.date);
    if (time) {
      slots.push({ ...day, time });
    } else if (!row.segments?.length && row.start?.startsWith(day.date) && (!row.end || row.start === row.end)) {
      // Un hito a las 00:00 no se solapa con el intervalo del día.
      slots.push({ ...day, time: row.start.slice(11, 16) });
    }
  }
  return slots;
}

export function operatorSchedule(
  rows: PlanRow[],
  days: AgendaDay[],
  names: Map<number, string>,
  operator: number | null,
) {
  const groups = new Map<number, AgendaGroup>();
  const dayCounts = new Map<string, number>();
  const unscheduled: PlanRow[] = [];
  let count = 0;
  for (const row of rows) {
    if (!hasSchedule(row)) {
      unscheduled.push(row);
      continue;
    }
    const slots = slotsInRange(row, days);
    if (!slots.length) continue;
    // Una OT cuenta una sola vez en el periodo aunque ocupe varios días o requiera varias personas.
    count++;
    for (const slot of slots) dayCounts.set(slot.date, (dayCounts.get(slot.date) ?? 0) + 1);
    for (const id of crewIds(row)) {
      if (operator != null && id !== operator) continue;
      const group = groups.get(id) ?? { id, name: names.get(id) ?? `Operario ${id}`, entries: [] as AgendaEntry[] };
      group.entries.push({ row, slots });
      groups.set(id, group);
    }
  }
  const buckets = [...groups.values()].sort((a, b) =>
    Number(!a.id) - Number(!b.id) || a.name.localeCompare(b.name, "es"),
  );
  for (const bucket of buckets) {
    bucket.entries.sort((a, b) => a.slots[0].date.localeCompare(b.slots[0].date)
      || a.slots[0].time.localeCompare(b.slots[0].time) || a.row.code.localeCompare(b.row.code));
  }
  // Primero los problemas propios. Detrás, las OT que esperan a otra fase.
  unscheduled.sort((a, b) => Number(!!a.issueInherited) - Number(!!b.issueInherited) || a.code.localeCompare(b.code));
  return { buckets, count, dayCounts, unscheduled };
}
