/** De quién es cada cosa en Calidad. El mismo nombre, icono y color en todas las pantallas. */
import type { Incident } from "./certificateRecordsApi";

export type Origin = "supplier" | "inspector" | "internal" | "own";
export const ORIGIN: Record<Origin, { label: string; one: string; icon: string }> = {
  supplier: { label: "Proveedores", one: "Proveedor", icon: "pi pi-truck" },
  inspector: { label: "Inspectores externos", one: "Inspector externo", icon: "pi pi-id-card" },
  internal: { label: "Pruebas internas", one: "Prueba interna", icon: "pi pi-cog" },
  own: { label: "Certificados propios", one: "Certificado propio", icon: "pi pi-verified" },
};
/** Nulo: un Back anterior no dice si el ensayo era interno o externo. */
export function originOf(i: Pick<Incident, "kind" | "external">): Origin | null {
  if (i.kind === "CERTIFICATE") return "supplier";
  if (i.kind === "OWN_CERTIFICATE") return "own";
  return i.external == null ? null : i.external ? "inspector" : "internal";
}
