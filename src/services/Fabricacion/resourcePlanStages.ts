interface Phase {
  sequence: number;
  predecessors: readonly number[];
}

type StageReservations =
  | { days: Map<number, Date>; issue?: never }
  | { issue: "route" | "calendar"; days?: never };

/** Reparte fechas mínimas por nivel del grafo, conservando las ramas y sus uniones. */
export function reserveOneStagePerDay<T extends Phase>(
  phases: readonly T[],
  startDay: Date,
  canReserve: (phase: T) => boolean,
  isClosed: (phase: T, day: Date) => boolean,
): StageReservations {
  const days = new Map<number, Date>();
  const placed = new Set<number>();
  let pending = [...phases];
  const cursor = new Date(startDay);

  while (pending.length) {
    const stage = pending.filter((phase) => phase.predecessors.every((sequence) => placed.has(sequence)));
    if (!stage.length) return { issue: "route" };

    const reservable = stage.filter(canReserve);
    let skipped = 0;
    while (reservable.some((phase) => isClosed(phase, cursor))) {
      if (++skipped >= 60) return { issue: "calendar" };
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const phase of reservable) days.set(phase.sequence, new Date(cursor));
    for (const phase of stage) placed.add(phase.sequence);
    pending = pending.filter((phase) => !placed.has(phase.sequence));
    cursor.setDate(cursor.getDate() + 1);
  }
  return { days };
}
