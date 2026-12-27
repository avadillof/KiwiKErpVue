/** Textos de confirmación de un albarán de compra según lo que de verdad hará la confirmación. */

export type DeliveryStockMode = 'OFF' | 'ON' | 'UNKNOWN';

/** Solo hay entrada automática en Almacén si el módulo está activo y el ajuste de Compras está encendido. */
export function deliveryStockMode(warehouseEnabled: boolean, entryEnabled: boolean | null | undefined): DeliveryStockMode {
  if (!warehouseEnabled) return 'OFF';
  if (entryEnabled === null || entryEnabled === undefined) return 'UNKNOWN';
  return entryEnabled ? 'ON' : 'OFF';
}

export function confirmDeliveryMessage(mode: DeliveryStockMode): string {
  const base = 'El albarán quedará confirmado y no podrá editarse.';
  if (mode === 'OFF') return `${base} Esta confirmación no generará movimientos de almacén.`;
  if (mode === 'ON') {
    return `${base} Al confirmar entrarán automáticamente en Almacén solo las líneas aptas. Las demás no generarán movimiento y habrá que darles entrada desde el propio albarán.`;
  }
  return base;
}

/** Aviso de la ficha de un borrador: mismo criterio que el diálogo de confirmación. */
export function draftDeliveryNotice(mode: DeliveryStockMode): string {
  if (mode === 'OFF') return 'Este albarán está en borrador. Al confirmarlo no se generarán movimientos de almacén.';
  if (mode === 'ON') return 'Este albarán está en borrador. Al confirmarlo entrarán automáticamente en Almacén solo las líneas aptas; las demás no generarán movimiento.';
  return 'Este albarán está en borrador.';
}

export function confirmedDeliveryToast(moved: number): string {
  return moved > 0 ? 'Lo recibido ha entrado en Almacén.' : 'El albarán ha quedado confirmado.';
}
