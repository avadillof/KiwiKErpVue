/**
 * Resume los motivos de bloqueo de una fase (texto que calcula el Back) en causas cortas para pintarlas como etiquetas.
 * Solo presenta: no decide nada. Lo que no reconoce se muestra tal cual.
 * El Back avisa de cada material por dos vías (sin reservar para la OF y sin existencias): aquí se juntan en una sola causa, sin repetir artículos.
 */

export type BlockKind = "material" | "phase" | "child" | "other";
/** `stock`: lo que falta contando las existencias; sin él, solo se sabe que falta por reservar. */
export type MissingPart = { code: string; missing: string; needed: string; stock?: string };
export type BlockItem = { kind: BlockKind; label: string; text: string; parts?: MissingPart[]; ref?: string };

const MATERIAL = /no está liberada al taller:\s*falta material reservado\.?\s*(.*)$/i;
const PART = /^\s*(.+?):\s*faltan\s+(\d+(?:[.,]\d+)?)\s+de\s+(\d+(?:[.,]\d+)?)/i;
const STOCK = /^(?:disponibilidad completa:\s*)?falta\s+(.+?)\s+\(faltan\s+(\d+(?:[.,]\d+)?)\s+de\s+(\d+(?:[.,]\d+)?)\)\.?$/i;
const PHASE = /^(.+?)\s+\((\d+)\)\s+sigue pendiente de finalizar/i;
const CHILD = /OF hija\s+(OF-\S+)\s*\(([^)]+)\)/i;

const amount = (value: string) => Number(value.replace(",", "."));

/** Las existencias que faltan se apuntan en la causa de material que ya haya; si no la hay, forman la suya. */
function addStock(out: BlockItem[], text: string, code: string, missing: string, needed: string) {
  let item = out.find((i) => i.kind === "material" && i.parts?.length);
  if (!item) out.push((item = { kind: "material", label: "", text, parts: [] }));
  const parts = item.parts!, known = parts.find((p) => p.code === code);
  if (!known) parts.push({ code, missing, needed, stock: missing });
  else if (!known.stock || amount(missing) > amount(known.stock)) known.stock = missing;
  item.label = `${parts.every((p) => p.stock) ? "Falta stock" : "Falta material"} · ${parts.length}`;
}

export function summarizeBlocks(reasons: string[] | null | undefined): BlockItem[] {
  const out: BlockItem[] = [];
  const stock: [string, string, string, string][] = [];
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
    const short = STOCK.exec(text);
    if (short) {
      stock.push([text, short[1], short[2], short[3]]);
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
  for (const s of stock) addStock(out, ...s);
  return out;
}
