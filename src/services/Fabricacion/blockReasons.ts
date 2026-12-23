/**
 * Resume los motivos de bloqueo de una fase (texto que calcula el Back) en causas cortas para pintarlas como etiquetas.
 * Solo presenta: no decide nada. Lo que no reconoce se muestra tal cual.
 */

export type BlockKind = "material" | "phase" | "child" | "other";
export type MissingPart = { code: string; missing: string; needed: string };
export type BlockItem = { kind: BlockKind; label: string; text: string; parts?: MissingPart[]; ref?: string };

const MATERIAL = /no está liberada al taller:\s*falta material reservado\.?\s*(.*)$/i;
const PART = /^\s*(.+?):\s*faltan\s+(\d+(?:[.,]\d+)?)\s+de\s+(\d+(?:[.,]\d+)?)/i;
const PHASE = /^(.+?)\s+\((\d+)\)\s+sigue pendiente de finalizar/i;
const CHILD = /OF hija\s+(OF-\S+)\s*\(([^)]+)\)/i;

export function summarizeBlocks(reasons: string[] | null | undefined): BlockItem[] {
  const out: BlockItem[] = [];
  for (const text of reasons ?? []) {
    const material = MATERIAL.exec(text);
    if (material) {
      const parts: MissingPart[] = [];
      for (const piece of material[1].split(";")) {
        const m = PART.exec(piece);
        if (m) parts.push({ code: m[1].trim(), missing: m[2], needed: m[3] });
      }
      out.push({ kind: "material", label: parts.length ? `Falta material · ${parts.length}` : "OF sin liberar al taller", text, parts });
      continue;
    }
    // La OF hija ya ha terminado: lo que falta es que pase su espera, y la hora está en el propio texto.
    const child = /^espera obligatoria/i.test(text) ? null : CHILD.exec(text);
    if (child) {
      out.push({ kind: "child", label: `Espera a la OF hija ${child[1]}`, text, ref: child[2] });
      continue;
    }
    const phase = PHASE.exec(text);
    if (phase) {
      out.push({ kind: "phase", label: `Espera la fase ${phase[2]}`, text, ref: phase[1] });
      continue;
    }
    out.push({ kind: "other", label: text, text });
  }
  return out;
}
