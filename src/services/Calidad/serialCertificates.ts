/** Certificados y actas de ensayo de un número de serie, tal como los da Almacén. La situación la decide el Back; aquí solo se nombra. */
export type SerialCertificateStatus = "APPROVED" | "CONCESSION" | "TO_SIGN" | "TO_VALIDATE" | "PREPARING" | "MISSING" | "REJECTED" | "UNTRACKED";
export type SerialCertificate = { kind: "SUPPLIER" | "OWN" | "REPORT" | "NONE"; type: string; status: SerialCertificateStatus; certificateId: number | null; reference: string | null; reason: string | null; orderId?: number; /** Solo en las actas. */ reportId?: number | null; file?: string | null };
type Look = { label: string; severity: "success" | "warn" | "info" | "danger" | "secondary"; icon: string; help: string };

export const SERIAL_CERTIFICATE: Record<SerialCertificateStatus, Look> = {
  APPROVED: { label: "En regla", severity: "success", icon: "pi pi-verified", help: "Validado, o emitido si es propio." },
  CONCESSION: { label: "Con concesión", severity: "success", icon: "pi pi-check-circle", help: "Aceptado con una concesión autorizada." },
  TO_SIGN: { label: "Pendiente de firma", severity: "info", icon: "pi pi-pen-to-square", help: "Validado, falta firmarlo y emitirlo." },
  TO_VALIDATE: { label: "Por validar", severity: "warn", icon: "pi pi-eye", help: "Recibido. Calidad todavía no lo ha validado." },
  PREPARING: { label: "En preparación", severity: "secondary", icon: "pi pi-pencil", help: "Es un borrador o espera validación." },
  MISSING: { label: "Falta", severity: "warn", icon: "pi pi-file-excel", help: "Se exige y todavía no hay ninguno." },
  REJECTED: { label: "No vale", severity: "danger", icon: "pi pi-times-circle", help: "Rechazado o revocado." },
  UNTRACKED: { label: "Sin registrar", severity: "secondary", icon: "pi pi-question-circle", help: "Su artículo lo pide, pero esta serie entró o se fabricó sin exigirlo. Por esto no se retiene." },
};
/** Con varios, el que más urge: es el que decide si la serie está en regla. */
const URGENCY: SerialCertificateStatus[] = ["REJECTED", "MISSING", "TO_VALIDATE", "PREPARING", "TO_SIGN", "UNTRACKED", "CONCESSION", "APPROVED"];
export const worst = (all: SerialCertificate[]): SerialCertificate | undefined => [...all].sort((a, b) => URGENCY.indexOf(a.status) - URGENCY.indexOf(b.status))[0];
const fine = (c: SerialCertificate) => c.status === "APPROVED" || c.status === "CONCESSION";
/** Debajo de la situación: la referencia si solo hay uno; si hay varios, cuántos están en regla. */
export const summary = (all: SerialCertificate[]) => (all.length === 1 ? all[0]!.reference || all[0]!.type : `${all.filter(fine).length} de ${all.length} en regla`);
/** De dónde sale, debajo del nombre. */
export const SERIAL_SOURCE: Record<SerialCertificate["kind"], string> = { OWN: "Certificado propio", SUPPLIER: "Certificado del proveedor", REPORT: "Acta de inspector externo", NONE: "" };
/** Tiene ya un documento que ver. Un certificado propio sin validar todavía no lo tiene. */
export const hasDocument = (c: SerialCertificate) => (c.kind === "OWN" ? !!c.certificateId && c.status !== "PREPARING" : !!(c.certificateId || c.reportId));
