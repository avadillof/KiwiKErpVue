/** Árbol de la lista de materiales: aspecto de cada nodo y resumen. Solo presenta lo que ya trae la lista. */
export type Tracking = "NONE" | "SERIAL" | "LOT";
export type LabelMode = "NO" | "ASK" | "ALWAYS";
/** Control de almacén de un artículo. `serialIssue`: motivo por el que no admite series; null si las admite. */
export type ProductTracking = { tracking: Tracking; serialLabelMode: LabelMode; serialIssue: string | null };
/** Null si el artículo no lleva control (fantasma, consumible, servicio) o si el Back todavía no lo envía. */
export function trackingOf(source: any): ProductTracking | null {
  if (!source?.trackable) return null;
  return { tracking: source.tracking ?? "NONE", serialLabelMode: source.serialLabelMode ?? "NO", serialIssue: source.serialIssue ?? null };
}

/** Texto para el reporte: qué control lleva cada artículo. */
export function trackingText(nature: string, control?: ProductTracking | null): string {
  if (nature === "PHANTOM") return "No aplica";
  if (!control) return "—";
  return control.tracking === "SERIAL" ? "Por serie" : control.tracking === "LOT" ? "Por lote" : "Ninguno";
}

/** Estado de la revisión de una ruta; vacío si no hay ruta. */
export const processStatusText = (status?: string | null) => (({ DRAFT: "Borrador", ACTIVE: "Vigente", OBSOLETE: "Obsoleta" }) as Record<string, string>)[status ?? ""] ?? "";

export type BomTreeNode = {
  key: string;
  data: { level: number; code: string; description: string; quantity: number; unit: string; nature: string; natureLabel: string; process: string; productId?: number | null; control?: ProductTracking | null };
  children?: BomTreeNode[];
};
export type TreeLook = { kind: "phantom" | "made" | "assembly" | "part"; icon: string; severity: "warn" | "info" | "secondary" };

/** El fantasma manda; después, lo que tiene ruta (se fabrica), lo que lleva lista y el resto. */
export function treeLook(node: BomTreeNode): TreeLook {
  if (node.data.nature === "PHANTOM") return { kind: "phantom", icon: "pi pi-clone", severity: "warn" };
  const severity = node.data.nature === "ASSEMBLY" ? "info" : "secondary";
  if (node.data.process) return { kind: "made", icon: "pi pi-cog", severity };
  if (node.data.nature === "ASSEMBLY" || node.children?.length) return { kind: "assembly", icon: "pi pi-sitemap", severity };
  return { kind: "part", icon: "pi pi-box", severity };
}

export function allKeys(nodes: BomTreeNode[]): Record<string, boolean> {
  const keys: Record<string, boolean> = {};
  const visit = (items: BomTreeNode[]) => items.forEach((n) => { if (n.children?.length) { keys[n.key] = true; visit(n.children); } });
  visit(nodes);
  return keys;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export function treeSummary(nodes: BomTreeNode[]): string {
  let physical = 0, phantoms = 0, made = 0;
  const visit = (items: BomTreeNode[]) => items.forEach((n) => {
    const kind = treeLook(n).kind;
    if (kind === "phantom") phantoms++; else physical++;
    if (kind === "made") made++;
    visit(n.children ?? []);
  });
  visit(nodes);
  return [plural(physical, "línea física", "líneas físicas"), made && plural(made, "con ruta", "con ruta"), phantoms && plural(phantoms, "conjunto fantasma", "conjuntos fantasma")].filter(Boolean).join(", ");
}
