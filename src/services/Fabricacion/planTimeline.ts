/**
 * Vista de línea de tiempo del plan: funciones puras que convierten las fases del plan en barras por operario y en la carga de cada día.
 * Solo lee lo que ya calcula el plan; no decide nada ni cambia datos.
 */

export type TimelineRow = {
  pkid: number;
  code: string;
  orderCode: string;
  operation: string | null;
  operatorIds: number[];
  status: string;
  start: string | null;
  end: string | null;
  segments?: [string, string][];
  publishedAt?: string | null;
  canPin?: boolean;
};

export type BarKind = "running" | "assigned" | "proposal";
export type Bar = { row: TimelineRow; from: number; to: number; kind: BarKind; conflict: boolean };
export type Lane = { id: number; bars: Bar[]; minutes: number };

const pad = (n: number) => String(n).padStart(2, "0");
export const nextDay = (date: string) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const minuteOf = (iso: string, date: string) => (iso.substring(0, 10) > date ? 1440 : iso.substring(0, 10) < date ? 0 : Number(iso.substring(11, 13)) * 60 + Number(iso.substring(14, 16)));

/** Tramos de trabajo de la fase que caen en el día, en minutos desde las 00:00. Un hito sin duración no ocupa barra. */
export function daySpans(row: TimelineRow, date: string): [number, number][] {
  const raw: [string, string][] = row.segments?.length ? row.segments : row.start && row.end ? [[row.start, row.end]] : [];
  const out: [number, number][] = [];
  for (const [a, b] of raw) {
    if (a.substring(0, 10) > date || b.substring(0, 10) < date) continue;
    const from = minuteOf(a, date);
    const to = minuteOf(b, date);
    if (to > from) out.push([from, to]);
  }
  return out;
}

export function kindOf(row: TimelineRow): BarKind {
  if (row.status === "IN_PROGRESS" || row.status === "PAUSED") return "running";
  return row.publishedAt ? "assigned" : "proposal";
}

/** Una barra por operario con trabajo ese día; si dos barras del mismo operario se pisan, las dos se marcan como conflicto. */
export function dayLanes(rows: TimelineRow[], date: string, names: Map<number, string>): Lane[] {
  const lanes = new Map<number, Lane>();
  for (const row of rows) {
    const spans = daySpans(row, date);
    if (!spans.length) continue;
    const ids = row.operatorIds.length ? row.operatorIds : [0];
    for (const id of ids) {
      const lane = lanes.get(id) ?? { id, bars: [], minutes: 0 };
      for (const [from, to] of spans) {
        lane.bars.push({ row, from, to, kind: kindOf(row), conflict: false });
        lane.minutes += to - from;
      }
      lanes.set(id, lane);
    }
  }
  for (const lane of lanes.values()) {
    lane.bars.sort((a, b) => a.from - b.from || a.to - b.to);
    for (let i = 1; i < lane.bars.length; i++) {
      const prev = lane.bars[i - 1];
      const bar = lane.bars[i];
      if (bar.from < prev.to && bar.row.pkid !== prev.row.pkid) {
        prev.conflict = true;
        bar.conflict = true;
      }
    }
  }
  return [...lanes.values()].sort((a, b) => Number(!a.id) - Number(!b.id) || (names.get(a.id) ?? "").localeCompare(names.get(b.id) ?? "", "es"));
}

/** Tramo de horas que se dibuja: el del trabajo del día con un margen, y como mínimo de 07:00 a 15:00. Horas enteras. */
export function axisOf(lanes: Lane[]): { from: number; to: number } {
  let from = 7 * 60;
  let to = 15 * 60;
  for (const lane of lanes) {
    for (const bar of lane.bars) {
      from = Math.min(from, bar.from);
      to = Math.max(to, bar.to);
    }
  }
  return { from: Math.max(0, Math.floor(from / 60) * 60), to: Math.min(1440, Math.ceil(to / 60) * 60) };
}

/** Minutos de trabajo previstos de cada operario en cada día (la OT cuenta una vez por persona que la hace). */
export function weekLoad(rows: TimelineRow[], dates: string[]): Map<number, Map<string, number>> {
  const out = new Map<number, Map<string, number>>();
  for (const date of dates) {
    for (const lane of dayLanes(rows, date, new Map())) {
      const byDay = out.get(lane.id) ?? new Map<string, number>();
      byDay.set(date, lane.minutes);
      out.set(lane.id, byDay);
    }
  }
  return out;
}

export function hours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}
