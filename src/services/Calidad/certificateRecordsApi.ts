/** Cliente de los certificados recibidos, lo que falta por pedir o validar, el material retenido y las incidencias. Las reglas son del Back. */
import { call, send, type Scope, type Step } from "./certificatesApi";
import type { OwnStatus } from "./ownCertificatesApi";

export type NeedState = "PENDING" | "REQUESTED" | "RECEIVED" | "VALIDATED" | "REJECTED" | "CANCELLED";
export type RecordStatus = "RECEIVED" | "VALIDATED" | "REJECTED" | "CANCELLED";
export type Need = {
  id: number; document: string; supplierId: number | null; supplier: string | null; productId: number; productCode: string; productName: string; quantity: number | null; typeId: number; typeCode: string; typeName: string;
  scope: Scope; external: boolean; duePending: Step; dueRejected: Step; status: "PENDING" | "REQUESTED" | "CANCELLED"; state: NeedState; requestedAt: string | null; requestedBy: string | null; requestNotes: string | null;
  cancelReason: string | null; createdAt: string; orderId: number | null; deliveryId: number | null; instructions: string | null; lots: boolean; serials: boolean; received: number; validated: number; target: number;
  certificates: { id: number; reference: string | null; status: RecordStatus }[];
};
/** Por qué está retenida cada cantidad de una recepción. Son partes distintas: revocar una no cambia las demás. */
export type HoldReason = "revoked" | "rejected" | "material" | "checking" | "missing";
/** Qué falló al rechazar. Si es el material, otro documento no lo resuelve. */
export type RejectKind = "DOCUMENT" | "MATERIAL";
/** Un certificado rechazado que otro puede sustituir en una recepción. Sin clasificar: rechazado antes de distinguir documento y material. */
export type Replaceable = { linkId: number; certificateId: number; reference: string | null; revoked: boolean; why: string | null; classified: boolean; quantity: number };
export type ReceptionItem = { batchNeedId: number; batchId: number; serialCode: string | null; quantity: number; left: number; /** Pendiente, sin ningún certificado. */ open: number; replaceable: Replaceable[]; /** Con una sustitución por validar. */ replacing: number; /** Material no conforme por decidir. */ nonconforming: { linkId: number; certificateId: number; reference: string | null; quantity: number }[] } & Record<HoldReason, number>;
/** Lo recibido con un albarán, por artículo, lote y tipo de certificado. */
export type Reception = {
  key: string; deliveryId: number | null; delivery: string; productId: number; productCode: string; productName: string; lotCode: string | null; typeId: number; typeCode: string; typeName: string; scope: Scope; duePending: Step;
  dueRejected: Step; needId: number; document: string; supplierId: number | null; supplier: string | null; receivedAt: string; serials: boolean; quantity: number; used: number; validated: number; items: ReceptionItem[];
};
export type Coverage = { id: number; productId: number; productCode: string; needId: number | null; document: string | null; quantity: number | null; lotCode: string | null; serialCode: string | null; linked: number; free: number | null; rejectedAt: string | null; rejectedBy: string | null; rejectReason: string | null; rejectKind: RejectKind | null };
export type CertificateRecord = {
  id: number; version: number; typeId: number; typeCode: string; typeName: string; reference: string | null; issuedOn: string | null; validUntil: string | null; supplierId: number | null; supplier: string | null; issuer: string | null; notes: string | null;
  status: RecordStatus; revoked: boolean; fileName: string; contentType: string; size: number; receivedAt: string; receivedBy: string; validatedAt: string | null; validatedBy: string | null; closedAt: string | null; closedBy: string | null; closeReason: string | null; rejectKind: RejectKind | null;
  needsReference: boolean; needsDate: boolean; coverage: Coverage[];
};
export type CertificateLink = { id: number; coverageId: number; quantity: number; live: boolean; createdAt: string; createdBy: string; undoneAt: string | null; undoneBy: string | null; undoneReason: string | null; replaceReason: string | null; replacesId: number | null; replacesReference: string | null; replacedBy: { id: number; reference: string | null; quantity: number; status: RecordStatus }[]; delivery: string; productCode: string; lotCode: string | null; serialCode: string | null };
export type Candidate = { coverageId: number; batchNeedId: number; delivery: string; productCode: string; lotCode: string | null; serialCode: string | null; open: number; quantity: number; replaces: Replaceable | null; /** Hay parte pendiente y parte rechazada: lo elige la persona. */ choose: boolean };
/** Qué se cubre: lo pendiente o, con «replacesLinkId», lo que amparaba un certificado rechazado. */
export type Assignment = { batchNeedId: number; quantity: number; replacesLinkId?: number; reason?: string; conforming?: boolean };
export type CertificateDetail = CertificateRecord & { links: CertificateLink[]; history: { action: string; detail: string | null; at: string; user: string }[]; /** Certificados propios que lo usan como evidencia. Un Back anterior no lo envía. */ usedIn?: { id: number; code: string; number: number; status: OwnStatus; productCode: string; deliveredOn: string | null }[]; candidates: Candidate[]; incidents: { id: number; code: string; status: "OPEN" | "CLOSED" }[]; sameFile?: string[] };
export type Incident = {
  id: number; version: number; code: string; kind: string; title: string; description: string | null; certificateId: number | null; status: "OPEN" | "CLOSED"; createdAt: string; createdBy: string; closedAt: string | null; closedBy: string | null; resolution: string | null; /** De una no conformidad de fabricación. */ orderId: number | null; unitId: number | null; lastState: string | null; /** El ensayo lo hace un organismo externo. */ external?: boolean | null; decisions: { action: "RETEST" | "REWORK" | "CONCESSION" | "SCRAP" | "RELEASE"; reason: string; at: string; by: string; /** Producto sobre el que se decidió, en una incidencia de certificado. */ item?: string | null }[];
  items: { kind: "MATERIAL" | "ORDER" | "SERIAL" | "CUSTOMER" | "DELIVERY" | "OWN_CERT"; code: string; productCode: string | null; quantity: number | null; detail: string | null; id?: number; decision?: "RELEASE" | "CONCESSION" | "SCRAP" | null; /** Cantidad que sigue retenida en almacén por esta incidencia. */ held?: number | null }[];
};
export type RetentionSettings = { retention: boolean; changedAt: string | null; changedBy: string | null; batches: number };
export type HeaderInput = { reference: string | null; issuedOn: string | null; validUntil: string | null; supplierId: number | null; issuer: string | null; notes: string | null };
export type RegisterInput = HeaderInput & { typeId: number; received: Assignment[]; expected: { needId: number; quantity?: number; lotCode?: string | null; serialCodes?: string[] }[]; productIds: number[] };

type Look = { label: string; severity: "warn" | "info" | "success" | "danger" | "secondary" };
export const NEED: Record<NeedState, Look> = {
  PENDING: { label: "Por pedir", severity: "warn" }, REQUESTED: { label: "Pedido", severity: "info" }, RECEIVED: { label: "Por validar", severity: "info" },
  VALIDATED: { label: "Validado", severity: "success" }, REJECTED: { label: "Rechazado", severity: "danger" }, CANCELLED: { label: "Anulado", severity: "secondary" },
};
export const RECORD: Record<RecordStatus, Look> = { RECEIVED: { label: "Por validar", severity: "info" }, VALIDATED: { label: "Validado", severity: "success" }, REJECTED: { label: "Rechazado", severity: "danger" }, CANCELLED: { label: "Anulado", severity: "secondary" } };
export const recordLook = (c: Pick<CertificateRecord, "status" | "revoked">): Look => (c.revoked ? { label: "Revocado", severity: "danger" } : RECORD[c.status]);
/** Lo que no se puede hacer con el material mientras falta: el primer paso y todos los siguientes. */
export const BLOCKS: Record<Step, string> = { RESERVE: "No se puede reservar ni usar", RELEASE: "No se puede llevar al taller", CONSUME: "No se puede consumir ni entregar", SHIP: "No se puede entregar", NEVER: "Solo avisa" };
export const HOLD: Record<HoldReason, Look> = {
  revoked: { label: "Certificado revocado", severity: "danger" }, rejected: { label: "Certificado rechazado", severity: "danger" }, material: { label: "Material no conforme", severity: "danger" },
  checking: { label: "Por validar", severity: "info" }, missing: { label: "Pendiente de certificado", severity: "warn" },
};
export const HOLDS = Object.keys(HOLD) as HoldReason[];
/** Lo que se puede retirar por rechazo: nunca lo que solo está pendiente. El material no conforme se retira aparte. */
export const refusedLeft = (i: ReceptionItem, material: boolean) => (material ? Number(i.material) : Number(i.revoked) + Number(i.rejected));
export const certificateName = (c: { reference: string | null; certificateId?: number | null; id?: number | null }) => c.reference || `registro ${c.certificateId ?? c.id}`;
export const REJECT_KINDS: { value: RejectKind; label: string; help: string }[] = [
  { value: "DOCUMENT", label: "El documento", help: "Está mal o no corresponde. Otro certificado podrá sustituirlo." },
  { value: "MATERIAL", label: "El material", help: "No cumple. Otro certificado no lo resuelve: seguirá retenido hasta que Calidad decida." },
];
export const heldBy = (items: ReceptionItem[], reason: HoldReason) => items.reduce((n, i) => n + Number(i[reason]), 0);
export const amount = (v: number | string | null | undefined) => Number(v || 0).toLocaleString("es-ES", { maximumFractionDigits: 6 });
export const MAX_FILE = 15 * 1024 * 1024;

const query = (values: Record<string, unknown>) => { const q = new URLSearchParams(Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)])).toString(); return q ? `?${q}` : ""; };
export const recordsApi = {
  settings: () => call<RetentionSettings>("GET", "/settings"),
  saveSettings: (retention: boolean) => call<RetentionSettings>("PUT", "/settings", { retention }),
  needs: (filter: { orderId?: number; deliveryId?: number } = {}) => call<Need[]>("GET", `/needs${query(filter)}`),
  request: (ids: number[], notes: string | null) => call<unknown>("POST", "/needs/request", { ids, notes }),
  cancelNeed: (id: number, reason: string) => call<unknown>("POST", `/needs/${id}/cancel`, { reason }),
  receptions: (filter: { orderId?: number; deliveryId?: number; needId?: number; typeId?: number; all?: boolean } = {}) => call<Reception[]>("GET", `/receptions${query(filter)}`),
  places: (batchId: number) => call<{ id: number; name: string; free: number }[]>("GET", `/receptions/${batchId}/places`),
  remove: (batchId: number, input: { locationId: number; quantity: number; reason: string; material: boolean }) => call<unknown>("POST", `/receptions/${batchId}/remove`, input),
  list: (orderId?: number) => call<CertificateRecord[]>("GET", `/records${query({ orderId })}`),
  get: (id: number) => call<CertificateDetail>("GET", `/records/${id}`),
  register: (input: RegisterInput, file: File) => { const form = new FormData(); form.append("data", JSON.stringify(input)); form.append("file", file); return call<CertificateDetail>("POST", "/records", form); },
  edit: (id: number, input: HeaderInput & { version: number }) => call<CertificateDetail>("PUT", `/records/${id}`, input),
  link: (id: number, links: (Assignment & { coverageId: number })[]) => call<CertificateDetail>("POST", `/records/${id}/links`, { links }),
  unlink: (id: number, link: number, reason: string) => call<CertificateDetail>("POST", `/records/${id}/links/${link}/undo`, { reason }),
  validate: (id: number, version: number) => call<CertificateDetail>("POST", `/records/${id}/validate`, { version }),
  reject: (id: number, version: number, kind: RejectKind, reason: string) => call<CertificateDetail>("POST", `/records/${id}/reject`, { version, kind, reason }),
  rejectLine: (id: number, line: number, input: { version: number; quantity: number | null; kind: RejectKind; reason: string }) => call<CertificateDetail>("POST", `/records/${id}/lines/${line}/reject`, input),
  cancel: (id: number, version: number, reason: string) => call<CertificateDetail>("POST", `/records/${id}/cancel`, { version, reason }),
  dispose: (link: number, input: { action: string; quantity: number; reason: string }) => call<unknown>("POST", `/links/${link}/dispose`, input),
  document: async (id: number) => (await send("GET", `/records/${id}/document`)).blob(),
  incidents: () => call<Incident[]>("GET", "/incidents"),
  decideProducts: (id: number, input: { version: number; items: number[]; action: string; reason: string }) => call<unknown>("POST", `/incidents/${id}/products`, input),
  closeIncident: (id: number, version: number, resolution: string) => call<unknown>("POST", `/incidents/${id}/close`, { version, resolution }),
};
