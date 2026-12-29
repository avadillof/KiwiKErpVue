/** Quién de fuera entra en el apartado de Calidad del Portal. Lo decide el Back en cada petición; aquí solo se autoriza y se retira. */
import { sendTo } from "./certificatesApi";
import type { Inspector } from "./qualityControlsApi";

export type PortalProfileKind = "INSPECTOR" | "SUPPLIER";
/** STALE: el contacto cambió de empresa o de correo, o ya no está activo. No entra. */
export type PortalAccessState = "ACTIVE" | "REVOKED" | "STALE";
export type PortalAccessRow = {
  id: number; contactId: number; contact: string | null; email: string; company: string | null; profile: PortalProfileKind; grantedAt: string; grantedBy: string; revokedAt: string | null; revokedBy: string | null; reason: string | null;
  state: PortalAccessState;
};
/** open: el apartado responde en esta instalación. */
export type PortalAccessList = { open: boolean; written: boolean; rows: PortalAccessRow[] };
export const PORTAL_PROFILE: Record<PortalProfileKind, string> = { INSPECTOR: "Inspector", SUPPLIER: "Proveedor" };
export const PORTAL_STATE: Record<PortalAccessState, { label: string; severity: string }> = {
  ACTIVE: { label: "Autorizado", severity: "success" }, REVOKED: { label: "Retirado", severity: "secondary" }, STALE: { label: "Sin validez", severity: "warn" },
};
const call = async <T>(method: string, path: string, body?: unknown) => (await sendTo("/WebQualityPortalAccess", method, path, body)).json() as Promise<T>;
export const portalAccessApi = {
  list: (contactId?: number) => call<PortalAccessList>("GET", contactId ? `?contactId=${contactId}` : ""),
  contacts: (search: string) => call<Inspector[]>("GET", `/contacts?search=${encodeURIComponent(search)}`),
  grant: (contactId: number, profile: PortalProfileKind) => call<PortalAccessList>("POST", "", { contactId, profile }),
  revoke: (id: number, reason: string) => call<PortalAccessList>("POST", `/${id}/revoke`, { reason }),
  link: (contactId: number) => call<{ email: string }>("POST", `/contacts/${contactId}/link`, {}),
};
