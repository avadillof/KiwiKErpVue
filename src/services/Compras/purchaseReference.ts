/** Referencia de los pedidos a proveedor creados desde Fabricación: «Fabricación: OF-000112, OF-000113». Se guarda como texto en el pedido. */

/** Tamaño del campo en el pedido y en el albarán de compra. */
export const REFERENCE_MAX = 145;
const PREFIX = "Fabricación: ";

/** Escribe todos los orígenes que caben. Si alguno se queda fuera, lo dice («y 4 más») en vez de cortarlo sin avisar. */
export function manufacturingReference(sources: string[], max = REFERENCE_MAX): string {
  const all = Array.from(new Set(sources.map((source) => source.trim()).filter(Boolean)));
  for (let shown = all.length; shown > 0; shown--) {
    const text = PREFIX + all.slice(0, shown).join(", ") + (shown < all.length ? ` y ${all.length - shown} más` : "");
    if (text.length <= max) return text;
  }
  return (PREFIX + (all[0] ?? "")).trim().slice(0, max);
}

export type ManufacturingReference = { orders: string[]; others: string[]; more: number };

/** Lee la referencia. Sin ninguna OF (texto escrito a mano o un pedido de venta) devuelve `null` y se muestra tal cual. */
export function parseManufacturingReference(reference: string | null | undefined): ManufacturingReference | null {
  const match = /^\s*Fabricación:\s*(.*)$/is.exec(reference ?? "");
  if (!match) return null;
  const tail = /\s+y (\d+) más\s*$/.exec(match[1]);
  const items = Array.from(new Set((tail ? match[1].slice(0, tail.index) : match[1]).split(",").map((item) => item.trim()).filter(Boolean)));
  const orders = Array.from(new Set(items.flatMap((item) => item.match(/OF-\d+/g) ?? [])));
  if (!orders.length) return null;
  return { orders, others: items.filter((item) => !/OF-\d+/.test(item)), more: tail ? Number(tail[1]) : 0 };
}
