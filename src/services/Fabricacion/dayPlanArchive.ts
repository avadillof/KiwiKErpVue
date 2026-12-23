import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { ordGet, ordPost } from "./ordersApi";

export type ArchivedDayPlan = {
  id: number; day: string; version: number; code: string; deliveredTo: string | null; phases: number; orders: string | null; hash: string; size: number; createdBy: string; createdAt: string;
};
export type PreparedDayPlan = { existing: ArchivedDayPlan | null; version: number; code: string; user: string; at: string };

export const prepareDayPlan = (day: string, content: string) => ordPost<PreparedDayPlan>("/WebPrepareManufacturingDayPlan", { day, content });

/** Empleado en alta al que se le puede entregar el plan. */
export type DayPlanRecipient = { id: number; code: string; name: string; jobTitle: string | null };
export const listDayPlanRecipients = () => ordGet<DayPlanRecipient[]>("/WebGetManufacturingDayPlanRecipients");

/** Planes entregados a taller entre dos días. El Back sirve 100 por página. */
export async function listDayPlans(from: string, to: string): Promise<ArchivedDayPlan[]> {
  const out: ArchivedDayPlan[] = [];
  for (let page = 0; page < 5; page++) {
    const { content } = await ordGet<{ content: ArchivedDayPlan[] }>("/WebGetManufacturingDayPlans", { from, to, page, size: 100 });
    out.push(...content);
    if (content.length < 100) break;
  }
  return out;
}

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export async function archiveDayPlan(input: { day: string; version: number; content: string; deliveredToId: number | null; deliveredTo: string; phases: number; orders: string[] }, pdf: Blob): Promise<ArchivedDayPlan> {
  return ordPost<ArchivedDayPlan>("/WebArchiveManufacturingDayPlan", { ...input, pdf: await toBase64(pdf) });
}

/** El PDF tal como se archivó. */
export async function fetchArchivedPdf(id: number): Promise<Blob> {
  const response = await fetch(backendUrl(`/WebGetManufacturingDayPlanPdf/${id}`), { headers: { ...(useAuthStore().portalRequestConfig().headers as Record<string, string>) } });
  if (!response.ok) throw new Error((await response.text()) || "No se pudo abrir el plan archivado.");
  return response.blob();
}
