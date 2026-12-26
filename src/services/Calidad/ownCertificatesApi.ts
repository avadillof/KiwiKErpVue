/** Certificados que emite la empresa. Qué falta y qué se puede hacer en cada paso lo decide el Back. */
import { sendTo, type Grouping, type Signature, type Step } from "./certificatesApi";
import { PERM } from "@/services/Frm_Main/permissions";
import type { ProductOption, SheetIssue } from "@/services/Fabricacion/technicalSheetsApi";

export type OwnStatus = "DRAFT" | "REVIEW" | "SIGNING" | "ISSUED" | "DELIVERED" | "REJECTED" | "REVOKED" | "REPLACED" | "CANCELLED";
export type OwnCertificate = {
  id: number; code: string; typeId: number; typeCode: string; typeName: string; productId: number; productCode: string; product: string;
  revisionId: number; number: number; status: OwnStatus; version: number; customerId: number | null; customer: string | null; salesOrderId: number | null; salesOrder: string | null;
  date: string | null; createdAt: string; createdBy: string; preparedBy: string | null; validatedAt: string | null; validatedBy: string | null; issuedAt: string | null; issuedBy: string | null;
  closeReason: string | null; closedAt: string | null; closedBy: string | null; template: string | null; signatures: number; signed: number; notes: string | null; reason: string | null; separatePeople: boolean; hasPdf: boolean;
  orders: { id: number; code: string }[]; serials: string[]; lots: string[]; quantity: number;
  /** Evidencias que han dejado de valer después de validarlo. */
  problems: string[];
};
export type OwnLine = { orderId: number; order: string; serialId: number | null; serial: string | null; lotId: number | null; lot: string | null; quantity: number };
export type OwnSigner = Signature & { position: number; signer: string | null; signedOn: string | null; fileName: string | null; sha256: string | null; /** Falso: en el PDF no se lee el código del certificado. */ recognised: boolean | null; registeredAt: string | null; registeredBy: string | null };
export type OwnEvidence = { kind: "MATERIAL" | "RESULT" | "OWN"; referenceId: number; certificateId: number | null; label: string };
export type OwnRevision = OwnCertificate & { lines: OwnLine[]; signers: OwnSigner[]; evidence: OwnEvidence[]; deliveries: { deliveredOn: string; recipient: string; means: string | null; notes: string | null; registeredAt: string; registeredBy: string }[] };
export type OwnDetail = { id: number; code: string; revisions: OwnRevision[]; log: { action: string; detail: string | null; at: string; user: string }[]; incidents: { id: number; code: string; status: string; title: string }[] };
export type OwnChecks = { ready: boolean; template: string | null; checks: { area: "UNITS" | "MATERIAL" | "TESTS"; message: string; blocks: boolean }[] };
export type OwnType = { id: number; code: string; name: string; required: boolean; grouping: Grouping; template: string | null; signatures: Signature[] };
export type OwnUnit = { serialId: number | null; serial: string | null; lotId: number | null; lot: string | null; quantity: number; /** Ya ha entrado en almacén. */ made: boolean; /** Certificado del mismo tipo que ya la ampara. */ taken: string | null; /** Lo que ha dado la orden, con lo ya certificado. */ total: number; drafts: OwnDraft[] };
/** Certificado sin validar que pide las mismas unidades. */
export type OwnDraft = { code: string; quantity: number };
export type OwnOrder = { orderId: number; order: string; status: string; route: string | null; bom: string | null; customerId: number | null; customer: string | null; salesOrderId: number | null; salesOrder: string | null; units: OwnUnit[] };
export type OwnNeedStatus = "REJECTED" | "APPROVED" | "TO_SIGN" | "WAITING" | "TO_ISSUE";
export type OwnNeed = { typeId: number; type: string; status: OwnNeedStatus; covered: number; total: number; /** Validadas, emitidas o no. */ validated: number; /** Sin ningún certificado validado. */ pending: number; drafts: OwnDraft[]; /** Entre todos piden más unidades de las que hay. */ overlap: boolean; serial: boolean; blocks: Step | null; reason: string | null; ownCertificateId: number | null; reference: string | null };
export type OwnMissing = OwnNeed & { orderId: number; order: string; finished: boolean; productId: number; productCode: string; product: string };
export type OwnInput = { version?: number; typeId?: number; productId?: number; customerId: number | null; salesOrderId: number | null; date: string; notes: string | null; lines: Pick<OwnLine, "orderId" | "serialId" | "lotId" | "quantity">[] };
export type OwnPreview = { pdf: string; pages: number; signature: string; publishable: boolean; issues: SheetIssue[] };
export type OwnFilter = { orderId?: number; serialId?: number; salesOrderId?: number };
/** De qué se enseñan. Con artículo, se puede preparar uno desde ahí. */
export type OwnAbout = OwnFilter & { title: string; product?: ProductOption };

type Look = { label: string; severity: "warn" | "info" | "success" | "danger" | "secondary" };
export const OWN_STATUS: Record<OwnStatus, Look> = {
  DRAFT: { label: "Borrador", severity: "secondary" }, REVIEW: { label: "Pendiente de validación", severity: "warn" }, SIGNING: { label: "Pendiente de firma", severity: "info" }, ISSUED: { label: "Firmado y emitido", severity: "success" },
  DELIVERED: { label: "Entregado", severity: "success" }, REJECTED: { label: "Rechazado", severity: "danger" }, REVOKED: { label: "Revocado", severity: "danger" }, REPLACED: { label: "Sustituido", severity: "secondary" }, CANCELLED: { label: "Descartado", severity: "secondary" },
};
export const ownLook = (c: Pick<OwnCertificate, "status" | "signatures" | "signed">): Look => (c.status !== "SIGNING" || c.signed < c.signatures ? OWN_STATUS[c.status] : { label: "Pendiente de emitir", severity: "info" });
export const NEED_STATUS: Record<OwnNeedStatus, Look> = {
  REJECTED: { label: "No vale", severity: "danger" }, TO_ISSUE: { label: "Sin preparar", severity: "warn" }, WAITING: { label: "En preparación", severity: "secondary" }, TO_SIGN: { label: "Pendiente de firma", severity: "info" }, APPROVED: { label: "Emitido", severity: "success" },
};
export const LOG_ACTION: Record<string, string> = {
  CREATED: "Creado", CHANGED: "Cambiado", SUBMITTED: "Enviado a validación", REOPENED: "Devuelto a borrador", CANCELLED: "Descartado", VALIDATED: "Validado", REJECTED: "Rechazado", SIGNATURE_REFUSED: "Firma denegada", SIGNED: "Firma registrada", ISSUED: "Emitido",
  DELIVERED: "Entregado", REVOKED: "Revocado", REPLACED: "Sustituido", REVISED: "Revisión nueva",
};
export const EVIDENCE_KIND: Record<OwnEvidence["kind"], string> = { MATERIAL: "Certificado de material", RESULT: "Ensayo o inspección", OWN: "Certificado propio de un componente" };
export const AREA: Record<OwnChecks["checks"][number]["area"], string> = { UNITS: "Unidades", MATERIAL: "Materiales y certificados", TESTS: "Ensayos e inspecciones" };
export const ownFile = (c: Pick<OwnCertificate, "code" | "number">) => `${c.code} Rev ${String(c.number).padStart(2, "0")}.pdf`;
const n = (v: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 6 }).format(Number(v));
/** «CER-000006 (1) y CER-000007 (2)». */
export const draftsText = (drafts: OwnDraft[]) => new Intl.ListFormat("es-ES").format(drafts.map((d) => `${d.code} (${n(d.quantity)})`));
export const overlapText = (need: Pick<OwnNeed, "drafts" | "pending">) => `Borradores solapados: ${draftsText(need.drafts)}. ${need.pending > 0 ? `Quedan ${n(need.pending)} por certificar y no llega para todos.` : "No queda ninguna unidad por certificar."} Cambia la cantidad o descarta el que sobre.`;
/** «3 series», «lote L1» o «20 uds.». */
export function unitsText(c: Pick<OwnCertificate, "serials" | "lots" | "quantity">): string {
  if (c.serials.length) return c.serials.length === 1 ? `Serie ${c.serials[0]}` : `${c.serials.length} series`;
  const units = `${n(c.quantity)} uds.`;
  return c.lots.length ? `${units}, ${c.lots.length === 1 ? "lote" : "lotes"} ${c.lots.slice(0, 2).join(", ")}${c.lots.length > 2 ? "…" : ""}` : units;
}

/** Quién puede consultarlos: los mismos permisos que comprueba el Back. */
const VIEW = [PERM.CERTIFICATES_VIEW, PERM.CERTIFICATES_SETUP, PERM.CERTIFICATES_REGISTER, PERM.CERTIFICATES_VALIDATE, PERM.OWN_CERTIFICATES_PREPARE, PERM.OWN_CERTIFICATES_VALIDATE, PERM.OWN_CERTIFICATES_SIGN, PERM.OWN_CERTIFICATES_ISSUE, PERM.OWN_CERTIFICATES_REVOKE, PERM.OWN_CERTIFICATES_DELIVER];
export const canSeeOwn = (security: { hasPermission: (p: string) => boolean }) => VIEW.some((p) => security.hasPermission(p));

const call = async <T>(method: string, path: string, body?: unknown) => (await sendTo("/WebOwnCertificates", method, path, body)).json() as Promise<T>;
const blob = async (path: string) => (await sendTo("/WebOwnCertificates", "GET", path)).blob();
const step = (action: string) => (r: Pick<OwnRevision, "revisionId" | "version">, input: Record<string, unknown> = {}) => call<OwnDetail>("POST", `/revisions/${r.revisionId}/${action}`, { version: r.version, ...input });
export const ownApi = {
  list: (filter: OwnFilter = {}) => call<OwnCertificate[]>("GET", `?${new URLSearchParams(Object.entries(filter).filter(([, v]) => v).map(([k, v]) => [k, String(v)]))}`),
  missing: () => call<OwnMissing[]>("GET", "/missing"),
  required: (orderId: number) => call<OwnNeed[]>("GET", `/orders/${orderId}/required`),
  detail: (id: number) => call<OwnDetail>("GET", `/${id}`),
  checks: (revisionId: number) => call<OwnChecks>("GET", `/revisions/${revisionId}/checks`),
  types: (productId: number) => call<OwnType[]>("GET", `/products/${productId}/types`),
  units: (productId: number, typeId: number, certificateId = 0) => call<OwnOrder[]>("GET", `/products/${productId}/units?typeId=${typeId}&certificateId=${certificateId}`),
  customers: (search: string) => call<{ customers: { id: number; name: string; code: string | null }[]; orders: { id: number; code: string; customerId: number; customer: string }[] }>("GET", `/customers?search=${encodeURIComponent(search)}`),
  create: (input: OwnInput) => call<OwnDetail>("POST", "", input),
  save: (revisionId: number, input: OwnInput) => call<OwnDetail>("PUT", `/revisions/${revisionId}`, input),
  preview: (revisionId: number) => call<OwnPreview>("GET", `/revisions/${revisionId}/preview`),
  submit: step("submit"), reopen: step("reopen"), discard: step("discard"), revise: step("revise"), validate: step("validate"), reject: step("reject"), issue: step("issue"), revoke: step("revoke"), deliver: step("deliveries"),
  sign: (r: Pick<OwnRevision, "revisionId" | "version">, input: { position: number; signer: string; signedOn: string; sameContent: boolean }, file: File) => {
    const form = new FormData();
    form.append("data", JSON.stringify({ version: r.version, ...input }));
    form.append("file", file);
    return call<OwnDetail>("POST", `/revisions/${r.revisionId}/signatures`, form);
  },
  /** El original o, con posición, el que se registró con esa firma. */
  pdf: (revisionId: number, position?: number) => blob(`/revisions/${revisionId}/pdf${position ? `?position=${position}` : ""}`),
  copy: (revisionId: number) => blob(`/revisions/${revisionId}/copy`),
};
