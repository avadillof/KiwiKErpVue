import { ref } from "vue";

/** Quién es esta persona en el taller y en qué centros puede actuar. Lo dice el Back con el resumen del tablero, y es el Back quien lo comprueba en cada acción. */
export interface WorkshopOperator { manages: boolean; executes: boolean; centerIds: number[]; centerNames: string[]; notice: string | null }

export const workshopOperator = ref<WorkshopOperator | null>(null);

/** ¿Se le ofrecen las acciones de este centro? Mientras no se sepa se ofrecen: si no puede, el Back lo rechaza y dice por qué. */
export function ownCenter(centerId?: number | null) {
  const who = workshopOperator.value;
  return !who || who.manages || centerId == null || who.centerIds.includes(centerId);
}
