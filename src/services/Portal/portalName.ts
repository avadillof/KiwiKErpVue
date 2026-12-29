/** Cómo se llama el Portal en pantallas y mensajes. Es uno solo para clientes, proveedores e inspectores. */
export const PORTAL_NAME = "Portal de Colaboración";
export const PORTAL_BRAND = `KiwiKERP · ${PORTAL_NAME}`;

export type PortalRole = "CLIENT" | "SUPPLIER" | "INSPECTOR";
const ROLES: Record<PortalRole, string> = { CLIENT: "Cliente", SUPPLIER: "Proveedor", INSPECTOR: "Inspector" };

/** Los que dice el servidor en cada momento. Solo informan: lo que se puede abrir va aparte. Un Back anterior no los envía. */
export function portalRoles(session: { roles?: PortalRole[]; client?: boolean; inspector?: boolean }): string[] {
  const roles = session.roles ?? [...(session.client ? (["CLIENT"] as const) : []), ...(session.inspector ? (["INSPECTOR"] as const) : [])];
  return roles.map((r) => ROLES[r]).filter(Boolean);
}
