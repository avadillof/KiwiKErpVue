import type { FichaSection } from "@/services/Productos/fichaSections";

/** Anular varias OF a la vez. Qué se puede anular y en qué orden lo decide el Back; aquí solo se cuenta y se agrupa lo que responde. */
type Quantity = number | string;
type Base = { pkid: number; code: string; status: string; productCode: string; productDescription: string | null; quantity: Quantity; targetDate: string | null; parentId: number | null; parentCode: string | null };
export type CancelOrder = Base & { workOrders: { code: string; status: string }[]; reservations: { productCode: string; quantity: Quantity }[]; sales: string[] };
export type CancelExcluded = Base & { kind: string; reason: string };
export type CancelReservation = { productCode: string; productDescription: string | null; quantity: Quantity; orders: string[] };
export type CancelSale = { lineId: number; orderCode: string; customer: string; productCode: string; deliveryDate: string | null; quantity: Quantity; orders: string[] };
export type CancelChild = { pkid: number; code: string; status: string; parentCode: string; productCode: string };
export type CancelPreview = { orders: CancelOrder[]; excluded: CancelExcluded[]; reservations: CancelReservation[]; sales: CancelSale[]; children: CancelChild[]; token: string | null; /** Series que ya tenían por un control previo: quedan bloqueadas. */ serials?: number };
export type CancelResult = { batchId: number; orders: number; workOrders: number; reservations: number; alreadyApplied: boolean };

/** Los filtros del listado de órdenes, con los nombres que entiende el Back. */
export type OrderFilter = { query?: string; status?: string; scope?: string; tree?: string; origin?: string; from?: string; to?: string };
/** Qué se quiere anular: unas órdenes marcadas o todas las del filtro. text lo dice con palabras. */
export type CancelScope = { ids?: number[]; filter?: OrderFilter; text: string };

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const EXCLUDED_KINDS: Record<string, { label: string; severity: string }> = {
  STARTED: { label: "Empezada", severity: "warn" },
  RECORDS: { label: "Con registros", severity: "warn" },
  PARENT: { label: "La necesita su madre", severity: "info" },
  FINISHED: { label: "Terminada", severity: "secondary" },
  DRAFT: { label: "En borrador", severity: "secondary" },
  CANCELLED: { label: "Ya anulada", severity: "secondary" },
};
export const excludedKind = (kind: string) => EXCLUDED_KINDS[kind] ?? { label: "No se puede", severity: "secondary" };

export const workOrderCount = (p: CancelPreview) => p.orders.reduce((n, o) => n + o.workOrders.length, 0);

/** Apartados de la vista previa. Los que no tienen nada también salen: que no haya pedidos afectados es parte de la respuesta. */
export function cancelSections(p: CancelPreview, removed: number): FichaSection[] {
  const orders = "Órdenes", effects = "Qué cambia";
  const pairs = p.orders.filter((o) => o.parentId && p.orders.some((m) => m.pkid === o.parentId)).length;
  return [
    { key: "orders", group: orders, label: "Se anulan", icon: "pi pi-ban", description: "Desmarca las que quieras conservar. Al hacerlo se vuelve a calcular todo.", status: count(p.orders.length, "orden", "órdenes") + (removed ? `, ${count(removed, "quitada", "quitadas")}` : "") },
    { key: "excluded", group: orders, label: "Se quedan fuera", icon: "pi pi-shield", description: "Estaban en tu selección, pero no se pueden anular. No se tocan.", status: p.excluded.length ? count(p.excluded.length, "orden", "órdenes") : "Ninguna", warn: p.excluded.length > 0 },
    { key: "related", group: orders, label: "Madres e hijas", icon: "pi pi-sitemap", description: "Una madre se anula antes que sus hijas. Las hijas que no has elegido siguen adelante.", status: p.children.length ? count(p.children.length, "hija sigue adelante", "hijas siguen adelante") : pairs ? count(pairs, "hija va con su madre", "hijas van con su madre") : "Sin hijas pendientes", warn: p.children.length > 0 },
    { key: "reservations", group: effects, label: "Material que se libera", icon: "pi pi-bookmark", description: "Deja de estar reservado para estas órdenes. No se mueve del almacén.", status: p.reservations.length ? count(p.reservations.length, "artículo", "artículos") : "Nada reservado" },
    { key: "sales", group: effects, label: "Pedidos sin cubrir", icon: "pi pi-shopping-cart", description: "El pedido no cambia. Su necesidad vuelve a salir en el MRP y ahí decides si se fabrica de nuevo.", status: p.sales.length ? count(new Set(p.sales.map((s) => s.orderCode)).size, "pedido", "pedidos") : "Ninguno", warn: p.sales.length > 0 },
  ];
}
