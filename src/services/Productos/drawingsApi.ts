/** Cliente de los planos de los artículos. Las reglas (estados, permisos, qué PDF vale) son del Back. */
import { backendUrl } from "@/services/backendUrl";
import { HrApiError, hrMessage } from "@/services/RecursosHumanos/hrApi";
import { useAuthStore } from "@/stores/authStore";

export type DrawingStatus = "DRAFT" | "CURRENT" | "OBSOLETE";
export type DrawingCategory = { id: number; name: string; description: string | null; sortOrder: number; workshop: boolean; active: boolean; drawings: number };
export type DrawingRevision = { id: number; number: number; label: string; status: DrawingStatus; version: number; reason: string; fileName: string; pages: number; size: number; createdAt: string; createdBy: string; publishedAt: string | null; publishedBy: string | null };
export type DrawingProduct = { id: number; code: string; description: string };
export type Drawing = { id: number; code: string; title: string; categoryId: number; categoryName: string; products: DrawingProduct[]; current: DrawingRevision | null; draft: DrawingRevision | null; revisions: DrawingRevision[]; sameFile?: string[] };
/** Orden de fabricación confirmada que lleva el plano; `current` dice si usa la revisión vigente. */
export type DrawingOrder = { code: string | null; label: string; current: boolean };
export type DrawingHeader = { code: string; title: string; categoryId: number; productIds: number[] };
export type CategoryInput = Pick<DrawingCategory, "name" | "description" | "sortOrder" | "workshop" | "active">;

export type ProductFilters = { classes: { id: number; name: string }[]; families: { id: number; name: string }[] };

/** Artículos que admite un plano, y los que se pueden marcar de una vez. */
export const MAX_PRODUCTS = 2000;
export const MAX_PDF = 15 * 1024 * 1024;

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const form = body instanceof FormData;
  const headers = { ...(useAuthStore().portalRequestConfig().headers as Record<string, string>), ...(body && !form ? { "Content-Type": "application/json" } : {}) };
  const response = await fetch(backendUrl(`/WebProductDrawings${path}`), { method, headers, body: form ? body : body ? JSON.stringify(body) : undefined });
  if (!response.ok) {
    const text = (await response.text().catch(() => "")).trim();
    throw new HrApiError(text && !/^[{<]/.test(text) ? text : `No se pudo completar la operación (error ${response.status}).`, response.status);
  }
  return response;
}
const json = async <T>(method: string, path: string, body?: unknown) => (await call(method, path, body)).json() as Promise<T>;
function form(fields: Record<string, string | number>, file?: File | null): FormData {
  const out = new FormData();
  for (const [key, value] of Object.entries(fields)) out.append(key, String(value));
  if (file) out.append("file", file);
  return out;
}

export const drawingMessage = hrMessage;
export const drawingsApi = {
  categories: () => json<DrawingCategory[]>("GET", "/categories"),
  saveCategory: (id: number | null, input: CategoryInput) => json<DrawingCategory[]>(id ? "PUT" : "POST", id ? `/categories/${id}` : "/categories", input),
  deleteCategory: (id: number) => json<DrawingCategory[]>("DELETE", `/categories/${id}`),
  list: (productId?: number) => json<Drawing[]>("GET", `/drawings${productId ? `?productId=${productId}` : ""}`),
  orders: (id: number) => json<DrawingOrder[]>("GET", `/drawings/${id}/orders`),
  products: (query: Record<string, string | number>) => json<{ content: DrawingProduct[]; totalElements: number }>("GET", `/products?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`),
  productsByCode: (codes: string[]) => json<{ found: DrawingProduct[]; missing: string[] }>("POST", "/products/by-code", { codes }),
  productFilters: () => json<ProductFilters>("GET", "/product-filters"),
  create: (header: DrawingHeader, label: string, file: File) => json<Drawing>("POST", "/drawings", form({ code: header.code, title: header.title, categoryId: header.categoryId, productIds: header.productIds.join(","), label }, file)),
  update: (id: number, header: DrawingHeader) => json<Drawing>("PUT", `/drawings/${id}`, header),
  newRevision: (id: number, label: string, reason: string, file: File) => json<Drawing>("POST", `/drawings/${id}/revisions`, form({ label, reason }, file)),
  saveDraft: (id: number, version: number, label: string, reason: string, file: File | null) => json<Drawing>("POST", `/drawings/${id}/draft`, form({ version, label, reason }, file)),
  discardDraft: (id: number, version: number) => json<{ exists: boolean }>("DELETE", `/drawings/${id}/draft?version=${version}`),
  publish: (id: number, version: number) => json<Drawing>("POST", `/drawings/${id}/publish`, { version }),
  retire: (id: number) => json<Drawing>("POST", `/drawings/${id}/retire`, {}),
  pdf: async (revisionId: number) => (await call("GET", `/revisions/${revisionId}/pdf`)).blob(),
};
