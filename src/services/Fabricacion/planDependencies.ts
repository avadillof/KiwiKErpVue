type PlanPhase = {
  pkid: number;
  predecessors?: number[];
};

export type PhaseDependencies<T> = {
  previous: T[];
  next: T[];
};

export function planDependencies<T extends PlanPhase>(rows: readonly T[]): Map<number, PhaseDependencies<T>> {
  const phases = new Map(rows.map((row) => [row.pkid, row]));
  const dependencies = new Map<number, PhaseDependencies<T>>();
  function links(id: number) {
    let result = dependencies.get(id);
    if (!result) {
      result = { previous: [], next: [] };
      dependencies.set(id, result);
    }
    return result;
  }

  for (const phase of phases.values()) {
    for (const predecessorId of new Set(phase.predecessors)) {
      const predecessor = phases.get(predecessorId);
      if (predecessor && predecessorId !== phase.pkid) {
        links(phase.pkid).previous.push(predecessor);
        links(predecessorId).next.push(phase);
      }
    }
  }
  return dependencies;
}
