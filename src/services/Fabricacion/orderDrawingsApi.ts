/** Cliente de los planos de una orden de fabricación. Qué revisión se congela, quién la cambia y qué ve el taller lo decide el Back. */
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { HrApiError, hrGet, hrMessage, hrPost } from "@/services/RecursosHumanos/hrApi";

export type NewerRevision = { revisionId: number; label: string; reason: string; publishedAt: string | null };
export type OrderDrawing = {
  drawingId: number; revisionId: number; code: string; title: string; categoryName: string; label: string; addedAt: string; addedBy: string;
  /** Vacío: congelado al confirmar. Con texto: alguien lo cambió después. */
  reason: string | null;
  pages: number; size: number; workshop: boolean; state: "CURRENT" | "NEWER" | "RETIRED"; newer: NewerRevision | null;
  previous: { revisionId: number; label: string; addedAt: string; replacedAt: string }[];
};
export type MissingDrawing = { drawingId: number; code: string; title: string; categoryName: string; newer: NewerRevision };
export type OrderDrawings = { orderCode: string; items: OrderDrawing[]; missing: MissingDrawing[]; canUpdate: boolean };

/** Lo que se puede abrir: un plano de la orden en una revisión concreta. */
export type DrawingView = { revisionId: number; code: string; title: string; label: string; note?: string; warn?: string };

export const orderDrawingsMessage = hrMessage;
export const orderDrawingsApi = {
  list: (orderId: number, workshop = false) => hrGet<OrderDrawings>(`/WebGetManufacturingOrderDrawings/${orderId}${workshop ? "?workshop=true" : ""}`),
  apply: (orderId: number, revisionIds: number[], reason: string) => hrPost<OrderDrawings>(`/WebApplyManufacturingOrderDrawings/${orderId}`, { revisionIds, reason }),
  async pdf(orderId: number, revisionId: number): Promise<Blob> {
    const response = await fetch(backendUrl(`/WebGetManufacturingOrderDrawingPdf/${orderId}/${revisionId}`), { headers: useAuthStore().portalRequestConfig().headers as Record<string, string> });
    if (!response.ok) {
      const text = (await response.text().catch(() => "")).trim();
      throw new HrApiError(text && !/^[{<]/.test(text) ? text : `No se pudo abrir el plano (error ${response.status}).`, response.status);
    }
    return new Blob([await response.arrayBuffer()], { type: "application/pdf" });
  },
};

export const viewOf = (d: OrderDrawing): DrawingView => ({
  revisionId: d.revisionId, code: d.code, title: d.title, label: d.label,
  warn: d.state === "NEWER" ? `Existe la Rev. ${d.newer!.label}. Esta orden sigue con la Rev. ${d.label} mientras nadie la cambie.` : d.state === "RETIRED" ? "Este plano se ha dejado de usar. Consulta antes de fabricar con él." : undefined,
});
