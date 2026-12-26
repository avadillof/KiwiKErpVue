/** Cliente de fichas técnicas. Las reglas (estados, permisos, qué se puede publicar) son del Back. */
import { inject, type InjectionKey } from "vue";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { HrApiError, hrMessage } from "@/services/RecursosHumanos/hrApi";
import type { SheetDefinition, SheetFields, SheetWord } from "@/libs/sheets/sheetDesign";

export type SheetStatus = "DRAFT" | "CURRENT" | "OBSOLETE";
export type TemplateRevision = { id: number; number: number; status: SheetStatus; version: number; reason: string; createdAt: string; createdBy: string; updatedAt: string; updatedBy: string; publishedAt: string | null; publishedBy: string | null; word: boolean };
export type SheetTemplate = { id: number; code: string; name: string; description: string | null; classId: number | null; className: string | null; classDefault: boolean; productCount: number; current: TemplateRevision | null; draft: TemplateRevision | null; revisions: TemplateRevision[] };
export type TemplateHeader = { code: string; name: string; description: string | null; classId: number | null; classDefault: boolean };
export type SheetRevision = { id: number; number: number; status: SheetStatus; version: number; reason: string; createdAt: string; createdBy: string; publishedAt: string | null; publishedBy: string | null; templateRevision: number; templateId: number; templateCode: string; templateName: string; hasPdf: boolean };
export type SheetRow = { productId: number; productCode: string; productDescription: string; className: string; sheetCode: string; current: SheetRevision | null; draft: SheetRevision | null; changes: string[] };
export type TemplateOption = { id: number; code: string; name: string; className: string | null; classDefault: boolean; published: boolean };
export type ProductSheet = SheetRow & { revisions: SheetRevision[]; templates: TemplateOption[]; ownTemplateId: number | null; proposedTemplateId: number | null };
export type SheetIssue = { level: "ERROR" | "WARNING"; message: string; elementId: string | null };
export type SheetPreview = { pdf: string; pages: number; signature: string; publishable: boolean; issues: SheetIssue[] };
export type ProductOption = { id: number; code: string; description: string; className: string | null };

async function request(root: string, method: string, path: string, body?: unknown): Promise<Response> {
  const form = body instanceof FormData;
  const headers = { ...(useAuthStore().portalRequestConfig().headers as Record<string, string>), ...(body && !form ? { "Content-Type": "application/json" } : {}) };
  const response = await fetch(backendUrl(root + path), { method, headers, body: form ? body : body ? JSON.stringify(body) : undefined });
  if (!response.ok) {
    const text = (await response.text().catch(() => "")).trim();
    throw new HrApiError(text && !text.startsWith("{") ? text : `No se pudo completar la operación (error ${response.status}).`, response.status);
  }
  return response;
}

export const sheetMessage = hrMessage;
const TECHNICAL = "/WebTechnicalSheets";
/** Las plantillas de certificados usan las mismas rutas, en su sitio y con sus permisos. */
function clientOf(root: string) {
const call = (method: string, path: string, body?: unknown) => request(root, method, path, body);
const json = async <T>(method: string, path: string, body?: unknown) => (await call(method, path, body)).json() as Promise<T>;
return {
  /** Para los textos: una plantilla de certificado o una de ficha técnica. */
  certificate: root !== TECHNICAL,
  templates: () => json<SheetTemplate[]>("GET", "/templates"),
  design: async (revisionId: number) => (await json<{ definition: SheetDefinition }>("GET", `/template-revisions/${revisionId}`)).definition,
  fields: (classId: number | null) => json<SheetFields>("GET", `/fields${classId ? `?classId=${classId}` : ""}`),
  createTemplate: (header: TemplateHeader, definition: SheetDefinition) => json<SheetTemplate>("POST", "/templates", { ...header, definition }),
  copyTemplate: (header: TemplateHeader, copyRevisionId: number) => json<SheetTemplate>("POST", "/templates", { ...header, copyRevisionId }),
  updateTemplate: (id: number, header: TemplateHeader) => json<SheetTemplate>("PUT", `/templates/${id}`, header),
  saveDesign: (id: number, version: number, definition: SheetDefinition) => json<SheetTemplate>("PUT", `/templates/${id}/draft`, { version, definition }),
  newTemplateRevision: (id: number, reason: string) => json<SheetTemplate>("POST", `/templates/${id}/revisions`, { reason }),
  discardTemplateDraft: (id: number, version: number) => json<{ exists: boolean }>("DELETE", `/templates/${id}/draft?version=${version}`),
  publishTemplate: (id: number, version: number) => json<SheetTemplate>("POST", `/templates/${id}/publish`, { version }),
  retireTemplate: (id: number) => json<SheetTemplate>("POST", `/templates/${id}/retire`, {}),
  previewDesign: (definition: SheetDefinition, productId: number) => json<SheetPreview>("POST", "/templates/preview", { definition, productId }),
  uploadImage: async (file: File) => { const form = new FormData(); form.append("file", file); return (await json<{ id: string }>("POST", "/images", form)).id; },
  /** Comprueba y guarda el Word del cliente; todavía no crea ni cambia ninguna plantilla. */
  uploadWord: async (file: File) => { const form = new FormData(); form.append("file", file); return (await json<{ definition: SheetWord }>("POST", "/word", form)).definition; },
  word: async (revisionId: number) => (await call("GET", `/template-revisions/${revisionId}/word`)).blob(),
  /** Descarga el Word ya subido, guardado o no en una plantilla, con una página al final que lista los campos de la clase. */
  saveWordWithFields: async (word: SheetWord, classId: number | null) => saveBlob(await (await call("GET", `/word/${word.archivo}/fields${classId ? `?classId=${classId}` : ""}`)).blob(), word.nombre.replace(/(\.docx)?$/i, " con campos.docx")),
  /** El Word en PDF, con los campos resaltados, para enseñarlo en pantalla. */
  wordOutline: async (archivo: string, classId: number | null) => (await call("GET", `/word/${archivo}/pdf${classId ? `?classId=${classId}` : ""}`)).blob(),
  wordExample: async () => (await call("GET", "/word-example")).blob(),
  image: async (id: string) => (await call("GET", `/images/${id}`)).blob(),
  sheets: () => json<SheetRow[]>("GET", "/sheets"),
  products: (search: string) => json<ProductOption[]>("GET", `/products?search=${encodeURIComponent(search)}`),
  product: (id: number) => json<ProductSheet>("GET", `/products/${id}`),
  assignTemplate: (id: number, templateId: number | null) => json<ProductSheet>("PUT", `/products/${id}/template`, { templateId }),
  createDraft: (id: number, templateId: number, reason: string) => json<ProductSheet>("POST", `/products/${id}/draft`, { templateId, reason }),
  changeTemplate: (id: number, templateId: number, version: number) => json<ProductSheet>("PUT", `/products/${id}/draft`, { templateId, version }),
  discardDraft: (id: number, version: number) => json<ProductSheet>("DELETE", `/products/${id}/draft?version=${version}`),
  previewDraft: (id: number) => json<SheetPreview>("GET", `/products/${id}/draft/preview`),
  publish: (id: number, version: number, signature: string) => json<ProductSheet>("POST", `/products/${id}/publish`, { version, signature }),
  pdf: async (revisionId: number) => (await call("GET", `/revisions/${revisionId}/pdf`)).blob(),
};
}
export const sheetsApi = clientOf(TECHNICAL);
export const certificateTemplatesApi = clientOf("/WebCertificateTemplates");
export const SHEETS_API: InjectionKey<typeof sheetsApi> = Symbol("plantillas");
/** El cliente de la pantalla en la que está el diseñador. */
export const useSheetsApi = () => inject(SHEETS_API, sheetsApi);

export const STATUS: Record<SheetStatus, { label: string; severity: string }> = {
  DRAFT: { label: "Borrador", severity: "warn" }, CURRENT: { label: "Vigente", severity: "success" }, OBSOLETE: { label: "Obsoleta", severity: "secondary" },
};
export const rev = (n: number) => `Rev. ${String(n).padStart(2, "0")}`;
export const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—");
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const pdfBlob = (base64: string) => new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "application/pdf" });
