/** Los accesos de una persona de fuera al Portal. Los decide el Back en cada petición; aquí se consultan y, en Calidad, se autorizan y se retiran. */
import { sendTo } from "./certificatesApi";
import type { Inspector } from "./qualityControlsApi";

export type PortalProfileKind = "INSPECTOR" | "SUPPLIER";
/** STALE: el contacto cambió de empresa o de correo, o ya no está activo. No entra. */
export type PortalAccessState = "ACTIVE" | "REVOKED" | "STALE";
export type PortalAccessRow = {
  id: number; contactId: number; contact: string | null; email: string; company: string | null; profile: PortalProfileKind; grantedAt: string; grantedBy: string; revokedAt: string | null; revokedBy: string | null; reason: string | null;
  state: PortalAccessState;
};
/** Cómo está cada papel de un contacto. CLOSED: le corresponde, pero el apartado está apagado en el servidor. SUMMONED: entra por estar convocado, donde aún no se exige autorizar. */
export type PortalRoleState = "ACTIVE" | "CLOSED" | "INACTIVE" | "NONE" | "REVOKED" | "STALE" | "SUMMONED" | "UNAVAILABLE";
export type PortalRoleAccess = { role: "CLIENT" | PortalProfileKind; state: PortalRoleState; opens: ("TASKS" | "BILLING" | "INSPECTIONS")[]; access?: PortalAccessRow | null; company?: boolean };
/** open: el apartado de Calidad responde en esta instalación. Lo demás solo llega al pedir un contacto. */
export type PortalAccessList = { open: boolean; written: boolean; rows: PortalAccessRow[]; usable?: boolean; email?: string; canLink?: boolean; accesses?: PortalRoleAccess[] };
export const PORTAL_PROFILE: Record<PortalProfileKind, string> = { INSPECTOR: "Inspector", SUPPLIER: "Proveedor" };
export const PORTAL_STATE: Record<PortalAccessState, { label: string; severity: string }> = {
  ACTIVE: { label: "Autorizado", severity: "success" }, REVOKED: { label: "Retirado", severity: "secondary" }, STALE: { label: "Sin validez", severity: "warn" },
};
export const ROLE_STATE: Record<PortalRoleState, { label: string; severity: string }> = {
  ACTIVE: { label: "Puede entrar", severity: "success" }, SUMMONED: { label: "Entra si está convocado", severity: "success" }, CLOSED: { label: "Apartado cerrado", severity: "warn" }, INACTIVE: { label: "Contacto inactivo", severity: "warn" },
  STALE: { label: "Sin validez", severity: "warn" }, REVOKED: { label: "Retirado", severity: "secondary" }, NONE: { label: "Sin acceso", severity: "secondary" }, UNAVAILABLE: { label: "Todavía no disponible", severity: "secondary" },
};
export const PORTAL_SECTION = { TASKS: "Tareas", BILLING: "Facturas y presupuestos", INSPECTIONS: "Inspecciones" } as const;
const call = async <T>(method: string, path: string, body?: unknown) => (await sendTo("/WebQualityPortalAccess", method, path, body)).json() as Promise<T>;
export const portalAccessApi = {
  list: (contactId?: number) => call<PortalAccessList>("GET", contactId ? `?contactId=${contactId}` : ""),
  contacts: (search: string) => call<Inspector[]>("GET", `/contacts?search=${encodeURIComponent(search)}`),
  grant: (contactId: number, profile: PortalProfileKind) => call<PortalAccessList>("POST", "", { contactId, profile }),
  revoke: (id: number, reason: string) => call<PortalAccessList>("POST", `/${id}/revoke`, { reason }),
  link: (contactId: number) => call<{ email: string }>("POST", `/contacts/${contactId}/link`, {}),
};
