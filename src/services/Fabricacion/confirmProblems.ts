/** Por qué no se puede confirmar una OF: fases sin centro utilizable de su ruta y de las de sus componentes. Solo presentación. */
export type ProblemKind = "NO_CENTER" | "INACTIVE_CENTER" | "NO_MACHINES";
export interface ConfirmProblemItem { sequence: number; phaseCode: string; phaseName: string; problem: string; kind: ProblemKind; centerName: string | null }
export interface ConfirmProblemGroup {
  productId: number;
  productCode: string;
  processId: number;
  processCode: string;
  revisionId: number;
  revision: string;
  items: ConfirmProblemItem[];
}
export interface ConfirmProblems { orderCode: string; productId: number; productCode: string; groups: ConfirmProblemGroup[] }

export interface ProductProblemRow extends ConfirmProblemGroup { main: boolean; kinds: ProblemKind[] }
export interface PhaseProblemRow { key: string; phaseCode: string; phaseName: string; kind: ProblemKind; centerName: string | null; count: number; products: { productId: number; productCode: string; sequences: number[] }[] }

const has = (query: string, ...texts: (string | null)[]) => texts.some((t) => (t ?? "").toLocaleLowerCase("es").includes(query));
const clean = (query: string) => query.trim().toLocaleLowerCase("es");

/** Un artículo que cuelga de varias ramas llega repetido: se corrige una sola vez, así que cuenta una sola vez. */
export const uniqueGroups = (groups: ConfirmProblemGroup[]) => [...new Map(groups.map((g) => [g.productId, g])).values()];

/** Una fila por artículo; el de la orden va primero. */
export function productRows(info: ConfirmProblems, query = ""): ProductProblemRow[] {
  const q = clean(query);
  return uniqueGroups(info.groups)
    .map((g) => ({ ...g, main: g.productId === info.productId, kinds: [...new Set(g.items.map((i) => i.kind))] }))
    .filter((g) => !q || has(q, g.productCode, g.processCode) || g.items.some((i) => has(q, i.phaseCode, i.phaseName, i.centerName)))
    .sort((a, b) => Number(b.main) - Number(a.main));
}

/** Una fila por fase, motivo y centro: enseña cuántas decisiones distintas hay detrás de todas las fases. Las más repetidas, primero. */
export function phaseRows(info: ConfirmProblems, query = ""): PhaseProblemRow[] {
  const q = clean(query);
  const rows = new Map<string, PhaseProblemRow>();
  for (const g of uniqueGroups(info.groups)) {
    for (const i of g.items) {
      const key = `${i.phaseCode}|${i.kind}|${i.centerName ?? ""}`;
      const row = rows.get(key) ?? { key, phaseCode: i.phaseCode, phaseName: i.phaseName, kind: i.kind, centerName: i.centerName, count: 0, products: [] };
      row.count++;
      const product = row.products.find((p) => p.productId === g.productId);
      if (product) product.sequences.push(i.sequence);
      else row.products.push({ productId: g.productId, productCode: g.productCode, sequences: [i.sequence] });
      rows.set(key, row);
    }
  }
  return [...rows.values()]
    .filter((r) => !q || has(q, r.phaseCode, r.phaseName, r.centerName) || r.products.some((p) => has(q, p.productCode)))
    .sort((a, b) => b.count - a.count || a.phaseCode.localeCompare(b.phaseCode, "es"));
}
