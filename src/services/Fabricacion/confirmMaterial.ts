/** Material de un borrador antes de confirmarlo. Las cifras las calcula el Back; aquí solo se cuentan y se ponen en palabras. */

export type MaterialIncoming = { kind: "PURCHASE" | "CERTIFICATE" | "CHILD"; label: string; quantity: number; date: string | null; reason: string | null };
export type MaterialLine = {
  productId: number; code: string; description: string | null; needed: number;
  /** Lo que le toca a esta orden del stock libre; `committed` es el resto, de órdenes que van antes. */
  free: number; committed: number; reservedByOthers: number; held: number; unidentified: number; identification: "SERIAL" | "LOT" | null;
  /** Lo que fabricará la OF hija que se crea al confirmar. */
  childQuantity: number; incoming: MaterialIncoming[]; draftPurchases: number;
  /** Lo que falta en la mano para liberar, venga o no de camino; `uncovered` es lo que además nadie ha pedido. */
  shortfall: number; uncovered: number; uncoveredHow: "PURCHASE" | "MAKE" | "NONE" | null; expectedDate: string | null;
};
export type MaterialPreview = {
  ready: boolean; token: string; confirmable?: boolean; orderCode: string; productCode: string; quantity: number; releaseRequired: boolean;
  toBuy: boolean; toMake: boolean; canReviewPurchases: boolean; lines: MaterialLine[];
};
export type MaterialChoice = "review" | "confirm" | "back";

/** ¿Hay que preguntar? Con todo disponible no; si la orden no se puede confirmar por otra cosa, tampoco: eso va primero. */
export const needsDecision = (preview: MaterialPreview) => !preview.ready && preview.confirmable !== false;

/** Lo que falta primero, y dentro lo que nadie ha pedido todavía. */
export const sortedLines = (lines: MaterialLine[]) =>
  [...lines].sort((a, b) => Number(b.uncovered > 0) - Number(a.uncovered > 0) || Number(b.shortfall > 0) - Number(a.shortfall > 0) || a.code.localeCompare(b.code));

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

export function headline(preview: MaterialPreview): string {
  const short = preview.lines.filter((line) => line.shortfall > 0).length;
  return `${short === 1 ? "Falta" : "Faltan"} ${many(short, "componente", "componentes")} de ${preview.lines.length} para fabricar ${preview.orderCode}`;
}

/** Por qué no se puede contar con todo lo que hay en Almacén. */
export function stockNotes(line: MaterialLine, quantity: (n: number) => string): string[] {
  const out: string[] = [];
  if (line.reservedByOthers > 0) out.push(`${quantity(line.reservedByOthers)} reservado para otros`);
  if (line.committed > 0) out.push(`${quantity(line.committed)} para órdenes que van antes`);
  if (line.held > 0) out.push(`${quantity(line.held)} retenido por Calidad`);
  if (line.unidentified > 0) out.push(`${quantity(line.unidentified)} sin ${line.identification === "LOT" ? "lote" : "número de serie"}`);
  return out;
}

export const HOW_LABELS = { PURCHASE: "Comprar", MAKE: "Fabricar", NONE: "Sin origen" } as const;

/** La situación nueva, si el Back no ha confirmado porque ha cambiado desde que se miró. */
export function changedPreview(status: number | undefined, message: string): MaterialPreview | null {
  if (status !== 409 || !message.startsWith("{")) return null;
  try {
    return (JSON.parse(message) as { preview?: MaterialPreview }).preview ?? null;
  } catch {
    return null;
  }
}

/**
 * Confirma mirando antes el material. Sin faltas no pregunta. Si el Back no confirma porque la situación ha cambiado, vuelve a preguntar con la nueva. `null` es
 * volver al borrador. Un servidor sin esta comprobación (404) confirma como antes.
 */
export async function confirmWithMaterial<T>(steps: {
  preview: () => Promise<MaterialPreview>;
  confirm: (token: string | null) => Promise<T>;
  ask: (preview: MaterialPreview, changed: boolean) => Promise<MaterialChoice>;
}): Promise<{ order: T; review: boolean } | null> {
  const failure = (error: unknown) => error as { status?: number; message?: string };
  let preview: MaterialPreview | null = null;
  try {
    preview = await steps.preview();
  } catch (error) {
    if (failure(error).status !== 404) throw error;
  }
  for (let changed = false; ; changed = true) {
    const choice = preview && needsDecision(preview) ? await steps.ask(preview, changed) : "confirm";
    if (choice === "back") return null;
    try {
      return { order: await steps.confirm(preview?.token ?? null), review: choice === "review" };
    } catch (error) {
      const fresh = changedPreview(failure(error).status, failure(error).message ?? "");
      if (!fresh) throw error;
      preview = fresh;
    }
  }
}
