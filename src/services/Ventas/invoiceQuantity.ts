/** Validación de «A facturar» por línea de albarán: nunca recorta ni redondea lo escrito; solo informa y bloquea. */
const EPSILON = 0.000001;

export const formatMax = (value: number): string => {
  const n = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6 }).format(n);
};

/** Motivo por el que la cantidad escrita no vale; `null` si es válida (o vacía/0, que significa «no facturar esta línea»). */
export const invoiceLineIssue = (typed: number | null | undefined, pending: number, wholeOnly: boolean): string | null => {
  const quantity = Number(typed || 0);
  if (!Number.isFinite(quantity) || quantity < 0) return 'La cantidad no es válida.';
  if (quantity > Number(pending || 0) + EPSILON) return `Máximo facturable: ${formatMax(Number(pending || 0))}`;
  if (wholeOnly && Math.abs(quantity - Math.round(quantity)) > EPSILON) return 'Debe ser un número entero (artículo con número de serie).';
  return null;
};
