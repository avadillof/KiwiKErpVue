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

export interface OrderLineLike { quantity?: any; priceUnit?: any; tax?: any; discount?: any }

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/** Importe bruto de una línea (cantidad x coste, sin descuento). */
const lineGross = (line: OrderLineLike): number => Number(line.quantity || 0) * Number(line.priceUnit || 0);

/** Importe neto de una línea con su descuento, redondeado a 2 decimales como hace el servidor. */
export const orderLineNet = (line: OrderLineLike): number => round2(lineGross(line) * (1 - Number(line.discount || 0) / 100));

/** Descuento total de las líneas (bruto menos neto). */
export const orderDiscountTotal = (lines: OrderLineLike[]): number => {
  let discount = 0;
  for (const line of lines || []) discount += round2(lineGross(line)) - orderLineNet(line);
  return round2(discount);
};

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

/** Error del descuento de una línea ('' si es válido o está vacío). Tampoco se corrige solo. */
export const discountError = (value: any): string => {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? '' : 'El descuento debe estar entre 0 y 100.';
};

/** Datos de «Proveedores del producto» para un producto y el proveedor del pedido (los devuelve el servidor). */
export interface SupplierInfo {
  productId?: number; linkCount: number; linked: boolean; supplierReference?: string | null; supplierDescription?: string | null;
  price?: number | null; minimumOrder?: number | null; leadTimeDays?: number | null; status?: string | null; preferred?: boolean;
}

/** Motivo por el que el producto no puede pedirse a este proveedor ('' si puede). Producto sin proveedores en su ficha: se permite. */
export const supplierLineIssue = (info?: SupplierInfo | null): string => {
  if (!info) return '';
  if (info.linkCount > 0 && !info.linked) return 'Este proveedor no figura entre los proveedores de la ficha del producto.';
  if (info.linked && String(info.status || '').toUpperCase() === 'BLOCKED') return 'Proveedor bloqueado para este producto.';
  return '';
};

/** Avisos que no impiden guardar: sin proveedores en la ficha, proveedor provisional y pedido mínimo. */
export const supplierLineWarnings = (info: SupplierInfo | null | undefined, quantity: any): string[] => {
  if (!info) return [];
  const warnings: string[] = [];
  if (info.linkCount === 0) warnings.push('Producto sin proveedores en su ficha: se puede pedir a cualquiera.');
  if (info.linked && String(info.status || '').toUpperCase() === 'PROVISIONAL') warnings.push('Proveedor provisional, aún no homologado.');
  const minimum = info.minimumOrder;
  if (info.linked && minimum !== null && minimum !== undefined && Number(quantity) > 0 && Number(quantity) < Number(minimum)) warnings.push(`Pedido mínimo del proveedor: ${minimum}.`);
  return warnings;
};

/** Plazo de entrega mayor de las líneas (días) o null si ninguna lo indica. */
export const maxLeadTimeDays = (infos: Array<SupplierInfo | null | undefined>): number | null => {
  let max: number | null = null;
  for (const info of infos) {
    const days = info && info.linked && info.leadTimeDays !== null && info.leadTimeDays !== undefined ? Number(info.leadTimeDays) : null;
    if (days !== null && Number.isFinite(days) && days >= 0 && (max === null || days > max)) max = days;
  }
  return max;
};

/** Fecha de entrega sugerida: la fecha base más el mayor plazo de los proveedores (sin horas). */
export const suggestedDeliveryDate = (base: Date, infos: Array<SupplierInfo | null | undefined>): Date | null => {
  const days = maxLeadTimeDays(infos);
  if (days === null) return null;
  const date = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  date.setDate(date.getDate() + days);
  return date;
};

/** Primer error de una línea (producto y cantidad). Con strict=false solo se informa de una cantidad ya escrita mal. */
export const orderLineError = (line: { productId?: any; quantity?: any; discount?: any; supplierInfo?: SupplierInfo | null }, strict: boolean): string => {
  const quantity = quantityError(line.quantity);
  if (quantity && (strict || (line.quantity !== null && line.quantity !== undefined))) return quantity;
  const discount = discountError(line.discount);
  if (discount) return discount;
  const supplier = supplierLineIssue(line.supplierInfo);
  if (supplier) return supplier;
  if (strict && !line.productId) return 'Selecciona un producto.';
  return '';
};

/** Errores de todas las líneas, en el mismo orden; sirve para impedir el envío si alguna falla. */
export const orderLineErrors = (lines: Array<{ productId?: any; quantity?: any; discount?: any; supplierInfo?: SupplierInfo | null }>, strict: boolean): string[] => (lines || []).map(line => orderLineError(line, strict));

/** Códigos de permiso de los pedidos a proveedor; son los mismos que aplica el servidor (PurchaseOrderAccessRules). */
export interface OrderPermissionCodes { nav: string; edit: string; state: string; notes: string; docs: string; deliveryNav?: string; deliveryEdit?: string }

export interface OrderAccess { read: boolean; write: boolean; state: boolean; notes: boolean; docs: boolean; deliveries: boolean; receive: boolean }

/** Lectura = acceso a Pedidos; escribir y confirmar/anular exigen además su permiso, igual que el servidor. */
export const orderAccess = (has: (code: string) => boolean, codes: OrderPermissionCodes): OrderAccess => {
  const read = has(codes.nav);
  const deliveries = read && !!codes.deliveryNav && has(codes.deliveryNav);
  // Recibir (generar un albarán desde el pedido) = acceso a Pedidos + acceso a Albaranes + crear albarán; como en el servidor.
  return { read, write: read && has(codes.edit), state: read && has(codes.state), notes: read && has(codes.notes), docs: read && has(codes.docs), deliveries, receive: deliveries && !!codes.deliveryEdit && has(codes.deliveryEdit) };
};

export type OrderMenuAction = 'open' | 'edit' | 'confirm' | 'receive' | 'print' | 'send' | 'trace' | 'notes' | 'documents' | 'cancel';

/** Recepción global de un pedido: SIN_RECEPCION, PARCIAL o COMPLETA (la calcula el servidor). */
export const RECEIPT_COMPLETE = 'COMPLETA';

/** Acciones de la fila según el estado y los permisos. «Generar albarán» sale en pedidos confirmados; se deshabilita con {@link canReceiveMore}. */
/** ¿Queda algo por recibir que no esté ya en un albarán en borrador? Si el servidor no lo dice, se mira solo si está todo recibido. */
export const canReceiveMore = (hasReceivable?: boolean | null, receiptProgress?: string | null): boolean =>
  receiptProgress === RECEIPT_COMPLETE ? false : hasReceivable !== false;

export const orderMenuActions = (state: string, access: OrderAccess): OrderMenuAction[] => {
  if (!access.read) return [];
  const actions: OrderMenuAction[] = [isDraftOrder(state) && access.write ? 'edit' : 'open'];
  if (isDraftOrder(state) && access.state) actions.push('confirm');
  if (state === ORDER_CONFIRMED && access.receive) actions.push('receive');
  // Imprimir (también el borrador, con marca de borrador) y enviar al proveedor (solo confirmado, requiere poder escribir).
  if (state !== ORDER_CANCELLED) actions.push('print');
  if (state !== ORDER_CANCELLED && access.write) actions.push('send');
  if (state !== ORDER_DRAFT) actions.push('trace');
  if (access.notes) actions.push('notes');
  if (access.docs) actions.push('documents');
  if (state !== ORDER_CANCELLED && access.state) actions.push('cancel');
  return actions;
};

/** El formulario solo es editable para un pedido nuevo o en borrador y si el usuario puede escribir. */
export const orderEditable = (hasPkid: boolean, state: string, access: OrderAccess): boolean => access.write && (!hasPkid || isDraftOrder(state));

/** Seguimiento de la recepción de un pedido ya confirmado (la recepción por línea llega en la fase 3). */
export const orderProgress = (lines: Array<{ quantity?: any; received?: any }>): { pendingLines: number; pendingUnits: number; receivedUnits: number; orderedUnits: number; completedLines: number } => {
  let pendingLines = 0; let pendingUnits = 0; let receivedUnits = 0; let orderedUnits = 0; let completedLines = 0;
  for (const line of lines || []) {
    const ordered = Number(line.quantity || 0); const received = Number(line.received || 0);
    const pending = Math.max(0, Math.round((ordered - received + Number.EPSILON) * 1000) / 1000);
    orderedUnits += ordered; receivedUnits += received;
    if (pending > 0) { pendingLines += 1; pendingUnits += pending; } else completedLines += 1;
  }
  const r3 = (v: number) => Math.round((v + Number.EPSILON) * 1000) / 1000;
  return { pendingLines, pendingUnits: r3(pendingUnits), receivedUnits: r3(receivedUnits), orderedUnits: r3(orderedUnits), completedLines };
};

// ---- Fase 3: recepción (albarán generado desde el pedido) ----

/** Error de la cantidad a recibir de una línea ('' si es válida). 0 es válido y significa «no recibo esta línea». */
export const receiptQuantityError = (value: any, receivable: any): string => {
  if (value === null || value === undefined || value === '') return 'Indica una cantidad (0 si no la recibes).';
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 'La cantidad no puede ser negativa.';
  const max = Number(receivable || 0);
  if (Math.round(n * 1000) / 1000 > max + 0.0001) return `Solo quedan ${max} por recibir.`;
  return '';
};

/** Líneas que se envían al generar el albarán: las de cantidad mayor que cero. Nunca corrige una cantidad. */
export const receiptPayload = (lines: Array<{ pkid?: any; receiveQuantity?: any }>): Array<{ orderLineId: number; quantity: number }> =>
  (lines || []).filter(l => Number(l.receiveQuantity) > 0).map(l => ({ orderLineId: Number(l.pkid), quantity: Math.round(Number(l.receiveQuantity) * 1000) / 1000 }));

/** Primer problema de todo el formulario de recepción ('' si se puede generar el albarán). */
export const receiptFormError = (supplierCode: string, lines: Array<{ pkid?: any; receiveQuantity?: any; receivable?: any }>): string => {
  if (!String(supplierCode || '').trim()) return 'Indica el nº de albarán del proveedor.';
  for (const line of lines || []) { const error = receiptQuantityError(line.receiveQuantity, line.receivable); if (error) return error; }
  return receiptPayload(lines).length ? '' : 'Indica la cantidad que recibes de al menos una línea.';
};

export const receiptStateLabel = (progress?: string | null): string => progress === RECEIPT_COMPLETE ? 'Recibido' : progress === 'PARCIAL' ? 'Parcial' : 'Sin recibir';
export const receiptStateSeverity = (progress?: string | null): string => progress === RECEIPT_COMPLETE ? 'success' : progress === 'PARCIAL' ? 'warn' : 'secondary';
