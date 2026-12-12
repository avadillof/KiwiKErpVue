/** Elección de lote y ubicación al consumir componentes con control por lote (parte y cierre de una OT). Sin acceso a datos. */

export interface LotOption { lot: string; locationId: number; locationCode: string; available: number | string }
export interface LotSuggestion { lot: string; locationId: number; quantity: number | string }
export interface LotChoice {
  materialId: number;
  componentCode: string;
  componentDescription: string | null;
  required: number | string;
  options: LotOption[];
  suggestion: LotSuggestion[];
}
/** Cantidad elegida por origen (clave lote|ubicación). */
export type LotAmounts = Record<string, number | null | undefined>;
export interface LotPickPayload { lot: string; locationId: number; quantity: string }

const TOLERANCE = 0.000001;

export const lotKey = (o: { lot: string; locationId: number }) => `${o.lot}|${o.locationId}`;
const fmt = (n: number) => String(Math.round(n * 1_000_000) / 1_000_000).replace(".", ",");

/** Cantidades que se rellenan solas: la preselección del servidor (un único origen suficiente). */
export function initialAmounts(choice: LotChoice): LotAmounts {
  const amounts: LotAmounts = {};
  for (const s of choice.suggestion) amounts[lotKey(s)] = Number(s.quantity);
  return amounts;
}

/** Lo elegido hasta ahora (suma de todas las líneas con cantidad). */
export function pickedTotal(amounts: LotAmounts): number {
  return Object.values(amounts).reduce<number>((sum, v) => sum + (v && v > 0 ? v : 0), 0);
}

/** Motivo por el que el reparto no vale (cadena vacía si es correcto). Se revalida siempre en el servidor. */
export function lotPicksError(choice: LotChoice, amounts: LotAmounts): string {
  const required = Number(choice.required);
  let sum = 0;
  let any = false;
  for (const option of choice.options) {
    const value = amounts[lotKey(option)];
    if (value === null || value === undefined || value === 0) continue;
    if (!(value > 0)) return "Las cantidades tienen que ser mayores que cero.";
    any = true;
    if (value > Number(option.available) + TOLERANCE) return `Del lote ${option.lot} en ${option.locationCode} solo hay ${fmt(Number(option.available))} disponibles.`;
    sum += value;
  }
  if (!any) return choice.options.length ? "Elige de qué lote y ubicación sale el material." : "No hay existencias disponibles de este componente (lo reservado no se puede consumir).";
  if (Math.abs(sum - required) > TOLERANCE) return `Has repartido ${fmt(sum)} y hacen falta ${fmt(required)}.`;
  return "";
}

/** Cuerpo que se envía al servidor: {"<material>": [{lot, locationId, quantity}]}. Solo las líneas con cantidad. */
export function lotPicksPayload(choices: LotChoice[], all: Record<number, LotAmounts>): Record<number, LotPickPayload[]> {
  const out: Record<number, LotPickPayload[]> = {};
  for (const choice of choices) {
    const picks: LotPickPayload[] = [];
    for (const option of choice.options) {
      const value = all[choice.materialId]?.[lotKey(option)];
      if (value && value > 0) picks.push({ lot: option.lot, locationId: option.locationId, quantity: String(value) });
    }
    if (picks.length) out[choice.materialId] = picks;
  }
  return out;
}
