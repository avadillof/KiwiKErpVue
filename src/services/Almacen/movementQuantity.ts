/**
 * Cantidad de un movimiento de Almacén según la unidad de stock del producto. Se valida lo que el usuario ha escrito, tal cual: nunca se
 * convierte, trunca ni redondea en silencio. «Unidad» (categoría UNIT): solo enteros. Unidad fraccionable (kg, m…): positiva y hasta
 * 6 decimales. La regla (INTEGER / DECIMAL) la manda el Back según la unidad guardada del producto; el Back vuelve a validar siempre.
 */
export type QuantityRule = "INTEGER" | "DECIMAL";

export const INTEGER_MESSAGE = "Este producto se mide en unidades y solo admite cantidades enteras";
export const INTEGER_POSITIVE_MESSAGE = "Introduce una cantidad entera positiva";
export const DECIMAL_MESSAGE = "Introduce una cantidad positiva de hasta 6 decimales";

export type QuantityCheck = { ok: true; value: string; display: string } | { ok: false; error: string };

export const ruleOfProduct = (product: { quantityRule?: string } | null | undefined): QuantityRule =>
  product?.quantityRule === "INTEGER" ? "INTEGER" : "DECIMAL";

/**
 * {@code raw} es el texto original del campo. Acepta la coma (interfaz española) o el punto como separador decimal; no admite separadores
 * de miles, signos, exponentes ni espacios dentro del número. {@code value} es el número exacto en formato del Back (punto decimal).
 */
export function checkMovementQuantity(raw: unknown, rule: QuantityRule): QuantityCheck {
  const text = String(raw ?? "").trim();
  const invalid: QuantityCheck = { ok: false, error: rule === "INTEGER" ? INTEGER_POSITIVE_MESSAGE : DECIMAL_MESSAGE };
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(text);
  if (!m) return invalid;
  const integer = m[1].replace(/^0+(?=\d)/, "");
  const fraction = (m[2] ?? "").replace(/0+$/, ""); // los ceros finales no cambian el valor exacto
  if (!/[1-9]/.test(integer + fraction)) return invalid; // cero
  if (rule === "INTEGER") {
    if (fraction) return { ok: false, error: INTEGER_MESSAGE };
    return { ok: true, value: integer, display: integer };
  }
  if (fraction.length > 6) return invalid;
  const value = fraction ? `${integer}.${fraction}` : integer;
  return { ok: true, value, display: value.replace(".", ",") };
}
