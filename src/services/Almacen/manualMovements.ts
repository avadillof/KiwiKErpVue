import { PERM } from "../Frm_Main/permissions.ts";

/** Todos los tipos, para mostrar el historial. */
export const MOVEMENT_TYPES = [
  { value: "OPENING", label: "Existencia inicial" },
  { value: "PURCHASE_RECEIPT", label: "Recepción de compra" },
  { value: "PRODUCTION_OUTPUT", label: "Entrada de fabricación" },
  { value: "RETURN", label: "Devolución recibida" },
  { value: "TRANSFER", label: "Transferencia" },
  { value: "ISSUE", label: "Salida manual" },
  { value: "PRODUCTION_CONSUMPTION", label: "Consumo de fabricación" },
  { value: "SALES_DELIVERY", label: "Salida de venta" },
  { value: "ADJUSTMENT_IN", label: "Ajuste positivo" },
  { value: "ADJUSTMENT_OUT", label: "Ajuste negativo" },
];

/** Los que se registran a mano y su permiso. Los demás los escribe el Back al recibir, fabricar o entregar, y rechaza que lleguen de aquí. */
const MANUAL: Record<string, string> = {
  OPENING: PERM.WAREHOUSE_INVENTORY,
  ADJUSTMENT_IN: PERM.WAREHOUSE_INVENTORY,
  ADJUSTMENT_OUT: PERM.WAREHOUSE_INVENTORY,
  RETURN: PERM.WAREHOUSE_ENTRIES,
  ISSUE: PERM.WAREHOUSE_ISSUES,
  TRANSFER: PERM.WAREHOUSE_TRANSFERS,
};

/** Los movimientos que puede registrar: el permiso general y, dentro, el de cada clase. */
export function manualMovementTypes(can: (code: string) => boolean) {
  return can(PERM.WAREHOUSE_MOVEMENTS) ? MOVEMENT_TYPES.filter((t) => MANUAL[t.value] && can(MANUAL[t.value]!)) : [];
}
