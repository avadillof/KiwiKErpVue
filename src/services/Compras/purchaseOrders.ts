/** Utilidades del pedido a proveedor (estados y totales), sin dependencias de Vue para poder probarlas aisladas. */

export const ORDER_DRAFT = 'Borrador / Draft';
export const ORDER_CONFIRMED = 'Confirmado / Confirmed';
export const ORDER_CANCELLED = 'Anulado / Cancelled';

export const ORDER_STATES = [
  { label: 'Borrador', value: ORDER_DRAFT },
  { label: 'Confirmado', value: ORDER_CONFIRMED },
  { label: 'Anulado', value: ORDER_CANCELLED },
];

export const isDraftOrder = (state = ''): boolean => state === ORDER_DRAFT;
export const orderStateLabel = (state = ''): string => (isDraftOrder(state) ? 'Borrador' : state === ORDER_CANCELLED ? 'Anulado' : state === ORDER_CONFIRMED ? 'Confirmado' : state);
export const orderStateSeverity = (state = ''): string => (isDraftOrder(state) ? 'warn' : state === ORDER_CANCELLED ? 'danger' : 'success');

export interface OrderLineLike { quantity?: any; priceUnit?: any; tax?: any }

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/** Importe neto de una línea, redondeado a 2 decimales como hace el servidor. */
export const orderLineNet = (line: OrderLineLike): number => round2(Number(line.quantity || 0) * Number(line.priceUnit || 0));

/** Neto, IVA y total: cada línea se redondea por separado (igual que el back). */
export const orderTotals = (lines: OrderLineLike[]): { net: number; tax: number; total: number } => {
  let net = 0; let tax = 0;
  for (const line of lines || []) {
    const lineNet = orderLineNet(line);
    net += lineNet; tax += round2(lineNet * Number(line.tax || 0) / 100);
  }
  net = round2(net); tax = round2(tax);
  return { net, tax, total: round2(net + tax) };
};

const roundQuantity = (value: number): number => Math.round((value + Number.EPSILON) * 1000) / 1000;

/** Error de la cantidad de una línea ('' si es válida). No corrige nunca el valor escrito. */
export const quantityError = (value: any): string => {
  if (value === null || value === undefined || value === '') return 'Indica la cantidad.';
  const n = Number(value);
  if (!Number.isFinite(n)) return 'La cantidad no es válida.';
  if (roundQuantity(n) <= 0) return 'La cantidad debe ser mayor que cero.';
  return '';
};

/** Primer error de una línea (producto y cantidad). Con strict=false solo se informa de una cantidad ya escrita mal. */
export const orderLineError = (line: { productId?: any; quantity?: any }, strict: boolean): string => {
  const quantity = quantityError(line.quantity);
  if (quantity && (strict || (line.quantity !== null && line.quantity !== undefined))) return quantity;
  if (strict && !line.productId) return 'Selecciona un producto.';
  return '';
};

/** Errores de todas las líneas, en el mismo orden; sirve para impedir el envío si alguna falla. */
export const orderLineErrors = (lines: Array<{ productId?: any; quantity?: any }>, strict: boolean): string[] => (lines || []).map(line => orderLineError(line, strict));

/** Códigos de permiso de los pedidos a proveedor; son los mismos que aplica el servidor (PurchaseOrderAccessRules). */
export interface OrderPermissionCodes { nav: string; edit: string; state: string }

export interface OrderAccess { read: boolean; write: boolean; state: boolean }

/** Lectura = acceso a Pedidos; escribir y confirmar/anular exigen además su permiso, igual que el servidor. */
export const orderAccess = (has: (code: string) => boolean, codes: OrderPermissionCodes): OrderAccess => {
  const read = has(codes.nav);
  return { read, write: read && has(codes.edit), state: read && has(codes.state) };
};

export type OrderMenuAction = 'open' | 'edit' | 'confirm' | 'cancel';

/** Acciones de la fila según el estado y los permisos. En esta fase no hay acciones de albarán ni de recepción. */
export const orderMenuActions = (state: string, access: OrderAccess): OrderMenuAction[] => {
  if (!access.read) return [];
  const actions: OrderMenuAction[] = [isDraftOrder(state) && access.write ? 'edit' : 'open'];
  if (isDraftOrder(state) && access.state) actions.push('confirm');
  if (state !== ORDER_CANCELLED && access.state) actions.push('cancel');
  return actions;
};

/** El formulario solo es editable para un pedido nuevo o en borrador y si el usuario puede escribir. */
export const orderEditable = (hasPkid: boolean, state: string, access: OrderAccess): boolean => access.write && (!hasPkid || isDraftOrder(state));
