/** Corrección en bloque de los centros de las rutas de una OF: un centro por fase, aplicado a todos los procesos. El Back vuelve a comprobarlo todo. */
export type BulkCenter = { id: number; code: string; name: string; external: boolean; machines: number; maxOperators: number | null };
export type BulkOperation = { id: number; revisionId: number; sequence: number; phase: string; phaseId: number; centerName: string | null; problem: string; operators: number };
export type BulkRoute = { revisionId: number; revision: string; status: string; processCode: string; processDescription: string | null; productCount: number; newRevision: string | null; canFix: boolean };
export type BulkPreview = { routes: BulkRoute[]; operations: BulkOperation[]; phases: Record<string, { allowedCenterIds: number[]; preferredCenterId: number | null }>; centers: BulkCenter[] };
export type BulkResult = { routes: { revisionId: number; revision: string; processCode: string; previousRevision: string; status: string; products: number }[] };

export type PhaseChoice = { key: string; phase: string; phaseId: number; problem: string; centerName: string | null; count: number; routes: number; operators: number };
export type Chosen = Record<string, number | null>;
export type RoutePlan = BulkRoute & { phases: number; missing: number; ready: boolean };

const keyOf = (o: BulkOperation) => `${o.phaseId}|${o.problem}|${o.centerName ?? ""}`;
const fixableIds = (p: BulkPreview) => new Set(p.routes.filter((r) => r.canFix).map((r) => r.revisionId));

/** Una fila por fase distinta, la más repetida primero. Las rutas obsoletas no se pueden corregir y no cuentan. */
export function phaseChoices(preview: BulkPreview): PhaseChoice[] {
  const fixable = fixableIds(preview);
  const rows = new Map<string, PhaseChoice & { seen: Set<number> }>();
  for (const o of preview.operations) {
    if (!fixable.has(o.revisionId)) continue;
    const key = keyOf(o);
    const row = rows.get(key) ?? { key, phase: o.phase, phaseId: o.phaseId, problem: o.problem, centerName: o.centerName, count: 0, routes: 0, operators: 1, seen: new Set<number>() };
    row.count++;
    row.seen.add(o.revisionId);
    row.routes = row.seen.size;
    row.operators = Math.max(row.operators, Number(o.operators) || 1);
    rows.set(key, row);
  }
  return [...rows.values()].map(({ seen: _seen, ...row }) => row).sort((a, b) => b.count - a.count || a.phase.localeCompare(b.phase, "es"));
}

/** Por qué un centro no vale para una fase, o vacío si vale. */
export function centerReason(center: BulkCenter, operators: number): string {
  if (!center.external && !Number(center.machines)) return "sin máquinas";
  if (center.maxOperators != null && operators > center.maxOperators) return `admite ${center.maxOperators} de ${operators} operarios`;
  return "";
}

/** Primero los centros que el catálogo admite para la fase (★). */
export function centerOptions(preview: BulkPreview, row: PhaseChoice) {
  const allowed = new Set(preview.phases[String(row.phaseId)]?.allowedCenterIds ?? []);
  return preview.centers
    .map((c) => {
      const reason = centerReason(c, row.operators);
      return { id: c.id, label: `${allowed.has(c.id) ? "★ " : ""}${c.name}${reason ? ` (${reason})` : c.external ? " (externo)" : ""}`, disabled: !!reason, rank: allowed.has(c.id) ? 0 : 1 };
    })
    .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, "es"));
}

/** Solo se propone lo que ya está decidido en el catálogo de fases: su centro preferente, si se puede usar. */
export function suggested(preview: BulkPreview, rows: PhaseChoice[]): Chosen {
  const chosen: Chosen = {};
  for (const row of rows) {
    const center = preview.centers.find((c) => c.id === preview.phases[String(row.phaseId)]?.preferredCenterId);
    if (center && !centerReason(center, row.operators)) chosen[row.key] = center.id;
  }
  return chosen;
}

/** Qué pasaría con cada proceso. Un proceso solo se corrige si todas sus fases tienen centro elegido. */
export function routePlans(preview: BulkPreview, chosen: Chosen): RoutePlan[] {
  return preview.routes
    .map((r) => {
      const ops = preview.operations.filter((o) => o.revisionId === r.revisionId);
      const missing = ops.filter((o) => !chosen[keyOf(o)]).length;
      return { ...r, phases: ops.length, missing, ready: r.canFix && ops.length > 0 && missing === 0 };
    })
    .filter((r) => r.phases > 0)
    .sort((a, b) => Number(b.ready) - Number(a.ready) || a.processCode.localeCompare(b.processCode, "es"));
}

export function bulkPayload(preview: BulkPreview, chosen: Chosen) {
  return {
    routes: routePlans(preview, chosen).filter((r) => r.ready).map((r) => ({
      revisionId: r.revisionId,
      centers: Object.fromEntries(preview.operations.filter((o) => o.revisionId === r.revisionId).map((o) => [String(o.id), chosen[keyOf(o)] as number])),
    })),
  };
}
