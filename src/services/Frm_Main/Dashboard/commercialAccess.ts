import { PERM } from '../permissions';

/** Qué datos de Ventas y Compras puede ver un usuario: el módulo encendido en la empresa y su permiso en cada apartado. */
export interface CommercialAccess { quotes: boolean; orders: boolean; invoices: boolean; credits: boolean; deliveries: boolean; purchaseDeliveries: boolean; purchaseInvoices: boolean; sales: boolean; purchases: boolean }

export function commercialAccess(security: { isApplicationModuleEnabled: (code: string) => boolean; hasPermission: (code: string) => boolean }): CommercialAccess {
  const sale = (perm: string) => security.isApplicationModuleEnabled('SALES') && security.hasPermission(perm);
  const purchase = (perm: string) => security.isApplicationModuleEnabled('PURCHASES') && security.hasPermission(perm);
  const own = {
    quotes: sale(PERM.SALES_NAV_QUOTES), orders: sale(PERM.SALES_NAV_ORDERS), invoices: sale(PERM.SALES_NAV_INVOICES), credits: sale(PERM.SALES_NAV_CREDIT),
    deliveries: sale(PERM.SALES_NAV_DELIVERY), purchaseDeliveries: purchase(PERM.PURCHASE_NAV_DELIVERY), purchaseInvoices: purchase(PERM.PURCHASE_NAV_INVOICES),
  };
  return {
    ...own,
    sales: own.quotes || own.orders || own.invoices || own.credits,
    purchases: own.purchaseDeliveries || own.purchaseInvoices,
  };
}
