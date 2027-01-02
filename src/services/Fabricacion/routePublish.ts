/** Publicar en bloque las rutas en borrador de una OF. El Back rechaza lo que haya cambiado desde que se revisó. */
export type DraftOperation = { id: number; sequence: number; phaseCode: string; phaseName: string; setupMinutes: number; unitMinutes: number; otherMinutes: number; noTime: boolean; centerName: string | null; centerProblem: string | null; operators: number; after: number[] };
export type DraftRoute = { revisionId: number; revision: string; processId: number; processCode: string; processDescription: string | null; change: string | null; currentRevision: string | null; productCount: number; operations: DraftOperation[]; signature: string };
export type OrderDraftRoutes = { orderCode: string; routes: { revisionId: number; products: string[] }[] };
export type DraftRow = DraftRoute & { products: string[]; warnings: string[]; blocked: boolean };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function draftRows(order: OrderDraftRoutes, routes: DraftRoute[]): DraftRow[] {
  const products = new Map(order.routes.map((r) => [r.revisionId, r.products]));
  const drafts = new Map<number, number>();
  for (const r of routes) drafts.set(r.processId, (drafts.get(r.processId) ?? 0) + 1);
  return routes.map((r) => {
    const noTime = r.operations.filter((o) => o.noTime).length;
    const noCenter = r.operations.filter((o) => o.centerProblem).length;
    // Sin dónde hacerse no se publica: el Back tampoco lo admite.
    const blocked = !r.operations.length || !!noCenter;
    const warnings = [
      !r.operations.length && "Sin fases: no se puede publicar",
      noTime && `${plural(noTime, "fase", "fases")} sin tiempo`,
      noCenter && `${plural(noCenter, "fase", "fases")} sin centro utilizable: no se puede publicar`,
      (drafts.get(r.processId) ?? 0) > 1 && "Hay otro borrador del mismo proceso",
    ].filter((w): w is string => !!w);
    return { ...r, products: products.get(r.revisionId) ?? [], warnings, blocked };
  });
}

/** Vienen marcadas solo las que no tienen avisos; las demás las marca la persona después de mirarlas. */
export const preselected = (rows: DraftRow[]) => rows.filter((r) => !r.warnings.length);
/** De un mismo proceso solo puede quedar una vigente. */
export const repeatedProcess = (rows: DraftRow[]) => rows.find((r, i) => rows.findIndex((x) => x.processId === r.processId) !== i)?.processCode ?? "";
export const publishPayload = (rows: DraftRow[]) => ({ routes: rows.filter((r) => !r.blocked).map((r) => ({ revisionId: r.revisionId, signature: r.signature })) });
