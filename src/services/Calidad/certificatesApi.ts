/** Cliente de los tipos de certificado y sus requisitos. Qué se exige a cada artículo lo resuelve el Back. */
import { backendUrl } from "@/services/backendUrl";
import { HrApiError, hrMessage } from "@/services/RecursosHumanos/hrApi";
import { useAuthStore } from "@/stores/authStore";
import { qualityChanged } from "./qualityLive";

export type Origin = "SUPPLIER" | "LABORATORY" | "INTERNAL" | "EXTERNAL_INSPECTION";
export type Scope = "PRODUCT" | "RECEIPT" | "LOT" | "SERIAL" | "ORDER" | "WORK_ORDER";
export type Step = "RESERVE" | "RELEASE" | "CONSUME" | "SHIP" | "NEVER";
export type Signature = { party: "EXTERNAL" | "COMPANY"; title: string };
export type CertificateType = {
  id: number; version: number; code: string; name: string; description: string | null; origin: Origin; scope: Scope;
  needsReference: boolean; needsDate: boolean; instructions: string | null; duePending: Step; dueRejected: Step; active: boolean; uses: number; signatures: Signature[];
  /** Solo para los que emite la empresa. */
  templateId: number | null; grouping: Grouping; checkMaterials: boolean; checkTests: boolean; checkExternal: boolean; /** Quien lo prepara no lo valida ni registra la firma de la empresa. */ separatePeople: boolean;
};
export type Grouping = "UNIT" | "LOT" | "ORDER" | "GROUP";
export type TypeInput = Omit<CertificateType, "id" | "version" | "uses"> & { version?: number };
/** Un requisito ya resuelto. `own` es lo que tiene escrito: vacío, vale lo del tipo. */
export type Requirement = {
  id: number; version: number; classId: number | null; productId: number | null; typeId: number; typeCode: string; typeName: string; typeActive: boolean; origin: Origin;
  excluded: boolean; onPurchase: boolean; onManufacture: boolean; external: boolean; scope: Scope; duePending: Step; dueRejected: Step; notes: string | null;
  own: { external: boolean | null; scope: Scope | null; duePending: Step | null; templateId: number | null };
};
export type ClassRequirement = Requirement & { className: string };
export type ProductRequirement = Requirement & { inherited: boolean; className: string | null; hidesClass: string | null; warnings: string[] };
export type ProductCertificates = { id: number; code: string; description: string; className: string; flagged: boolean; required: number; /** EXEMPT: todo lo que le pedían se ha quitado a propósito. UNSET: nadie ha decidido nada. */ state: "REQUIRED" | "EXEMPT" | "UNSET"; lines: ProductRequirement[] };
export type ClassOption = { id: number; name: string };
export type RequirementInput = { version?: number; classId?: number; productId?: number; typeId?: number; excluded: boolean; onPurchase: boolean; onManufacture: boolean; external: boolean | null; scope: Scope | null; duePending: Step | null; notes: string | null; templateId: number | null };

const options = <T extends string>(labels: Record<T, string>) => (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
export const ORIGIN: Record<Origin, string> = { SUPPLIER: "Proveedor", LABORATORY: "Laboratorio", INTERNAL: "Interno", EXTERNAL_INSPECTION: "Inspección externa" };
export const SCOPE: Record<Scope, string> = { PRODUCT: "El artículo", RECEIPT: "Cada recepción", LOT: "Cada lote", SERIAL: "Cada número de serie", ORDER: "Cada orden de fabricación", WORK_ORDER: "Cada fase (OT)" };
export const STEP: Record<Step, string> = { RESERVE: "Reservarlo", RELEASE: "Liberarlo al taller", CONSUME: "Consumirlo", SHIP: "Expedirlo", NEVER: "Nada, solo avisa" };
export const PARTY: Record<Signature["party"], string> = { EXTERNAL: "Externa", COMPANY: "De tu empresa" };
export const GROUPING: Record<Grouping, string> = { UNIT: "Una unidad por certificado", LOT: "Un lote por certificado", ORDER: "Una orden por certificado", GROUP: "Varias órdenes del mismo artículo" };
export const GROUPINGS = options(GROUPING);
export const ORIGINS = options(ORIGIN);
/** El alcance dice qué tiene que estar cubierto, no cuántos documentos hacen falta. */
export const SCOPES = options(SCOPE).map((o) => (o.value === "LOT" || o.value === "SERIAL" ? { ...o, label: `${o.label} (un documento puede cubrir varios)` } : o));
export const STEPS = options(STEP);
export const PARTIES = options(PARTY);
export const moment = (r: Pick<Requirement, "onPurchase" | "onManufacture">) => (r.onPurchase && r.onManufacture ? "Al comprar y al fabricar" : r.onPurchase ? "Al comprar" : "Al fabricar");

/** También lo usan certificateRecordsApi y ownCertificatesApi. */
export const send = (method: string, path: string, body?: unknown) => sendTo("/WebQualityCertificates", method, path, body);
export async function sendTo(root: string, method: string, path: string, body?: unknown): Promise<Response> {
  const form = body instanceof FormData;
  const headers = { ...(useAuthStore().portalRequestConfig().headers as Record<string, string>), ...(body && !form ? { "Content-Type": "application/json" } : {}) };
  const response = await fetch(backendUrl(root + path), { method, headers, body: form ? body : body ? JSON.stringify(body) : undefined });
  if (!response.ok) {
    const text = (await response.text().catch(() => "")).trim();
    throw new HrApiError(text && !/^[{<]/.test(text) ? text : `No se pudo completar la operación (error ${response.status}).`, response.status);
  }
  // Un certificado que se registra, se valida o se rechaza cambia lo que se puede reservar, liberar y empezar.
  if (method !== "GET" && root !== "/WebQualityPortalAccess") qualityChanged();
  return response;
}
export const call = async <T>(method: string, path: string, body?: unknown) => (await send(method, path, body)).json() as Promise<T>;
export const certificateMessage = hrMessage;
export const certificatesApi = {
  types: () => call<CertificateType[]>("GET", "/types"),
  saveType: (id: number | null, input: TypeInput) => call<CertificateType[]>(id ? "PUT" : "POST", id ? `/types/${id}` : "/types", input),
  deleteType: (id: number) => call<CertificateType[]>("DELETE", `/types/${id}`),
  classes: () => call<{ classes: ClassOption[]; requirements: ClassRequirement[] }>("GET", "/classes"),
  products: () => call<ProductCertificates[]>("GET", "/products"),
  product: (id: number) => call<ProductCertificates>("GET", `/products/${id}`),
  saveRequirement: (id: number | null, input: RequirementInput) => call<unknown>(id ? "PUT" : "POST", id ? `/requirements/${id}` : "/requirements", input),
  deleteRequirement: (id: number, version: number) => call<unknown>("DELETE", `/requirements/${id}?version=${version}`),
};
