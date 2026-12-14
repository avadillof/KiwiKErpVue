import { nextTick } from "vue";

export async function focusLastOrderLine(table?: HTMLElement) {
  await nextTick();
  const row = table?.querySelector<HTMLElement>(
    ".p-datatable-tbody > tr:last-child",
  );
  if (!row) return;

  // El buscador es de solo lectura y puede estar deshabilitado hasta elegir proveedor.
  const target = row.querySelector<HTMLElement>("input:enabled");
  target?.focus({ preventScroll: true });
  (target ?? row).scrollIntoView({ block: "nearest", inline: "nearest" });
}
