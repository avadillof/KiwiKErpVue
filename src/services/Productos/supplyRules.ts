/**
 * Qué estrategia de suministro admite un artículo según su clase y su tipo logístico. Es la regla de la ficha del producto; la usan la ficha y el asistente
 * CAD. El Back la comprueba siempre al guardar (ManufacturingItemPolicy).
 */
export const GENERIC_CLASS = "PRODUCT";

export const SUPPLY_STRATEGIES = [
  { label: "Producto estándar", value: "STANDARD" },
  { label: "Compra directa", value: "BUY" },
  { label: "Fabricación interna", value: "MAKE" },
  { label: "Fabricación externa", value: "SUBCONTRACT" },
  { label: "Fabricación o compra", value: "MAKE_OR_BUY" },
];

/** Las que implican fabricar. */
export const MANUFACTURING_STRATEGIES = ["MAKE", "SUBCONTRACT", "MAKE_OR_BUY"];

export const isManufacturingStrategy = (strategy?: string | null) => MANUFACTURING_STRATEGIES.includes(String(strategy ?? ""));

/** La clase general «Producto» no dice qué es el artículo: no basta para fabricarlo. */
export const isSpecializedClass = (technicalClass?: { code?: string | null } | null) => !!technicalClass && technicalClass.code !== GENERIC_CLASS;

/** Solo lo almacenable y con clase especializada se puede fabricar. */
export const strategiesFor = (technicalClass: { code?: string | null } | null | undefined, storable: boolean) =>
  isSpecializedClass(technicalClass) && storable ? SUPPLY_STRATEGIES : SUPPLY_STRATEGIES.filter((item) => !isManufacturingStrategy(item.value));

export const strategyLabel = (strategy?: string | null) => SUPPLY_STRATEGIES.find((item) => item.value === (strategy || "STANDARD"))?.label ?? String(strategy);
