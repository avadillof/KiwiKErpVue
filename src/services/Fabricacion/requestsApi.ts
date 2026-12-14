export type RequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CONVERTED" | "CANCELLED";
export type RequestAction = "APPROVE" | "REJECT" | "CANCEL";

export interface ManufacturingRequest {
  pkid: number | null;
  code?: string;
  status: RequestStatus;
  source: string;
  productId: number | null;
  productCode?: string;
  productDescription?: string | null;
  quantity: number | string | null;
  neededDate: string | null;
  priority: number;
  priorityLabel?: string;
  locationId: number | null;
  destination?: string;
  reason: string | null;
  createdBy?: string;
  createdAt?: string;
  decidedBy?: string | null;
  decidedAt?: string | null;
  decisionNote?: string | null;
  orderId?: number | null;
  orderCode?: string | null;
  salesOrders?: { pkid: number; code: string; customer: string }[];
  customers?: string[];
  launch?: { rank: number; of: number; level: "LATE" | "NOW" | "SOON" | "LATER"; marginDays: number; leadDays: number | null; reasons: string[] };
}

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  PENDING: "Pendiente", APPROVED: "Aprobada", REJECTED: "Rechazada", CONVERTED: "Convertida en OF", CANCELLED: "Cancelada",
};
export const REQUEST_STATUS_SEVERITY: Record<RequestStatus, "warn" | "info" | "danger" | "success" | "secondary"> = {
  PENDING: "warn", APPROVED: "info", REJECTED: "danger", CONVERTED: "success", CANCELLED: "secondary",
};
export const REQUEST_SOURCES = [
  { value: "MANUAL", label: "Manual" },
  { value: "SALES", label: "Pedido de venta" },
  { value: "REPLENISH", label: "Reposición de stock" },
  { value: "OTHER", label: "Otro" },
];
export const REQUEST_SOURCE_LABELS: Record<string, string> = Object.fromEntries(REQUEST_SOURCES.map((s) => [s.value, s.label]));

export const REQUEST_ACTION_TEXT: Record<RequestAction, { header: string; button: string; icon: string; noteLabel: string; noteRequired: boolean; intro: string }> = {
  APPROVE: { header: "Aprobar solicitud", button: "Aprobar", icon: "pi pi-check", noteLabel: "Nota (opcional)", noteRequired: false,
    intro: "Al aprobarla se podrá crear la orden de fabricación. No se crea nada automáticamente." },
  REJECT: { header: "Rechazar solicitud", button: "Rechazar", icon: "pi pi-times", noteLabel: "Motivo del rechazo *", noteRequired: true,
    intro: "Una solicitud rechazada no se reabre: quien la hizo tendrá que crear otra." },
  CANCEL: { header: "Cancelar solicitud", button: "Cancelar solicitud", icon: "pi pi-ban", noteLabel: "Motivo de la cancelación *", noteRequired: true,
    intro: "Una solicitud cancelada no se reabre." },
};

/** Acciones que admite cada estado: las mismas reglas que aplica el servidor, para ocultar lo que no procede. */
export const requestCan = (status: RequestStatus) => ({
  edit: status === "PENDING",
  approve: status === "PENDING",
  reject: status === "PENDING",
  cancel: status === "PENDING" || status === "APPROVED",
  convert: status === "APPROVED",
  openOrder: status === "CONVERTED",
});

/** Primer problema del formulario, o null si se puede enviar. */
export function requestFormError(f: Pick<ManufacturingRequest, "productId" | "quantity" | "neededDate" | "locationId" | "reason">): string | null {
  if (!f.productId) return "Selecciona el artículo a fabricar.";
  if (f.quantity === null || f.quantity === "" || !(Number(f.quantity) > 0)) return "Indica una cantidad mayor que cero.";
  if (!f.neededDate) return "Indica la fecha en que se necesita.";
  if (!f.locationId) return "Selecciona la ubicación de destino.";
  if ((f.reason ?? "").length > 300) return "El motivo admite hasta 300 caracteres.";
  return null;
}
