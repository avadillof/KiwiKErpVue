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
    return `${base} Al confirmar entrarán automáticamente en Almacén solo las líneas aptas. Las demás no generarán movimiento y habrá que darles entrada desde Almacén.`;
  }
  return base;
}

export function confirmedDeliveryToast(moved: number): string {
  return moved > 0 ? 'Lo recibido ha entrado en Almacén.' : 'El albarán ha quedado confirmado.';
}
