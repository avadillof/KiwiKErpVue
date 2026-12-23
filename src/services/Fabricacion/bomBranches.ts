/**
 * Un componente puede estar en varias ramas de una estructura: como línea directa y dentro de subconjuntos o conjuntos fantasma. Cada rama es una necesidad
 * real y todas se suman; lo que no puede es repetirse dentro de una misma lista.
 */
type TreeLine = { componentId: number | string | null; componentCode?: string; quantity: number | string; children?: TreeLine[] };
export type BomBranch = { origin: string; quantity: number };

/** Por componente, en qué otras líneas directas está incluido y cuántas unidades aporta cada una por unidad fabricada. */
export function innerBranches(lines: TreeLine[]): Map<string, BomBranch[]> {
  const found = new Map<string, BomBranch[]>();
  for (const line of lines) {
    const totals = new Map<string, number>();
    const visit = (children: TreeLine[] | undefined, factor: number) => (children ?? []).forEach((child) => {
      const quantity = factor * (Number(child.quantity) || 0);
      if (child.componentId != null) totals.set(String(child.componentId), (totals.get(String(child.componentId)) ?? 0) + quantity);
      visit(child.children, quantity);
    });
    visit(line.children, Number(line.quantity) || 0);
    for (const [component, quantity] of totals) found.set(component, [...(found.get(component) ?? []), { origin: line.componentCode ?? "", quantity: Number(quantity.toPrecision(12)) }]);
  }
  return found;
}

/** Componentes que aparecen más de una vez en la misma lista. */
export function repeatedComponents(lines: TreeLine[]): string[] {
  const seen = new Set<string>(); const repeated = new Set<string>();
  for (const line of lines) {
    if (line.componentId == null) continue;
    const key = String(line.componentId);
    if (seen.has(key)) repeated.add(line.componentCode || key);
    seen.add(key);
  }
  return [...repeated];
}

export type NeedBranch = { via: string | null; quantity: string | number; sequence: number | null };
const format = (value: number | string) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 6 }).format(Number(value) || 0);

/** «2 directo en fase 10, 2 en CONJUNTO en fase 20». Vacío si el material sale de una sola rama. */
export const branchText = (branches?: NeedBranch[] | null) => ((branches ?? []).length < 2 ? "" : branches!
  .map((b) => `${format(b.quantity)} ${b.via ? `en ${b.via}` : "directo"}${b.sequence == null ? "" : ` (fase ${b.sequence})`}`).join("\n"));
/** «En BLOQUE > INTERIOR (rev. 01 > 02)»: conjunto fantasma del que sale una línea de la OF. */
export const viaText = (line: { via?: string | null; viaRevision?: string | null }) => (line.via ? `En ${line.via}${line.viaRevision ? ` (rev. ${line.viaRevision})` : ""}` : "");
export const innerBranchText = (branches?: BomBranch[]) => (branches ?? []).map((b) => `${format(b.quantity)} en ${b.origin}`).join(" + ");
