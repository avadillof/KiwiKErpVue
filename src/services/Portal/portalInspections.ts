/** Apartado «Inspecciones» del Portal: lo que un inspector externo tiene pendiente y las actas que envía. Enviar no registra ni aprueba nada: lo revisa la empresa. */
import { backendUrl } from "@/services/backendUrl";
import { portalDenied, portalExpired, portalHeaders } from "@/services/Portal/portalClient";

export type PortalUnit = { id: number; name: string; /** Vacío si el ensayo es de toda la orden. */ state: "PENDING" | "SENT" | "DONE" | null };
export type PortalInspection = {
  id: number; order: string; productCode: string; product: string; name: string; mode: string | null; place: string | null; scope: string; sampleSize: number | null; reference: string | null;
  expected: string | null; doneOn: string | null; perUnit: boolean; method: string | null; state: "PENDING" | "SENT" | "DONE" | null; units: PortalUnit[];
  /** Unidades que le tocan y aún no están identificadas: se ve la convocatoria, pero el acta tiene que esperar. */ waiting?: number;
};
export type SubmissionState = "SENT" | "ACCEPTED" | "RETURNED" | "WITHDRAWN" | "REJECTED";
export type SubmissionLine = { name: string; order: string; productCode: string; conforming: boolean; units: string[] };
export type Submission = {
  id: number; version: number; reference: string; inspector: string | null; testedOn: string; notes: string | null; fileName: string; contentType: string; status: SubmissionState; sentAt: string; reviewedAt: string | null; reason: string | null;
  /** Número con el que la empresa la registró. */ report: string | null; lines: SubmissionLine[];
  /** Comprobación automática del archivo. Hasta que termina, ni la empresa lo ve ni se puede descargar. */ analysis?: { state: "WAITING" | "CLEAN" | "REJECTED"; message: string | null } | null;
};
export type PortalInspections = { inspections: PortalInspection[]; submissions: Submission[]; /** Lo abre un administrador: solo mira. */ readOnly?: boolean };
export type SubmissionCover = { inspectionId: number; conforming: boolean; unitIds: number[] };
export type SubmissionInput = { reference: string; testedOn: string; inspector: string | null; notes: string | null; covers: SubmissionCover[] };

export const SUBMISSION: Record<SubmissionState, { label: string; severity: string }> = {
  SENT: { label: "Por revisar", severity: "info" }, ACCEPTED: { label: "Aceptada", severity: "success" }, RETURNED: { label: "Devuelta", severity: "danger" }, WITHDRAWN: { label: "Retirada", severity: "secondary" }, REJECTED: { label: "No admitida", severity: "danger" },
};
/** Enviada, pero el archivo aún no ha superado el análisis. */
export const isChecking = (s: { status: SubmissionState; analysis?: { state: string } | null }) => s.status === "SENT" && s.analysis?.state !== "CLEAN";
export const submissionLook = (s: Parameters<typeof isChecking>[0]) => (isChecking(s) ? { label: "Comprobando el archivo", severity: "secondary" } : SUBMISSION[s.status]);
export const PORTAL_PLACE: Record<string, string> = { FACTORY: "En fábrica", LAB: "En tu laboratorio", SPECIMEN: "Sobre probeta o muestra", PAPER: "Revisión documental" };
/** Convocada, a la espera de que la empresa identifique las unidades. */
export const isWaiting = (i: PortalInspection) => (i.waiting ?? 0) > 0;
/** Le queda algo por hacer, aunque todavía no pueda enviar el acta. */
export const isPending = (i: PortalInspection) => isWaiting(i) || canSend(i);
/** Ya se puede enviar su acta. */
export const canSend = (i: PortalInspection) => !isWaiting(i) && (i.perUnit ? i.units.some((u) => u.state === "PENDING") : i.state === "PENDING");
/** Una casilla por unidad; con 0, toda la orden. */
export const verdictKey = (inspection: number, unit: number) => `${inspection}:${unit}`;
/** Una entrada por inspección y veredicto. Sin marcar, el acta no la ampara. */
export function toCovers(list: PortalInspection[], verdicts: Record<string, boolean | null | undefined>, samples: Record<number, number[]>): SubmissionCover[] {
  const out: SubmissionCover[] = [];
  for (const i of list) for (const conforming of [true, false]) {
    if (!i.perUnit) { if (verdicts[verdictKey(i.id, 0)] === conforming) out.push({ inspectionId: i.id, conforming, unitIds: i.sampleSize ? (samples[i.id] ?? []) : [] }); continue; }
    const unitIds = i.units.filter((u) => u.state === "PENDING" && verdicts[verdictKey(i.id, u.id)] === conforming).map((u) => u.id);
    if (unitIds.length) out.push({ inspectionId: i.id, conforming, unitIds });
  }
  return out;
}

export class PortalError extends Error { constructor(message: string, readonly status: number) { super(message); } }
async function send(method: string, path = "", body?: FormData) {
  let response: Response;
  try { response = await fetch(backendUrl(`/WebPortalInspections${path}`), { method, headers: portalHeaders(), body }); } catch { throw new PortalError("No hay conexión con el Portal. Inténtalo de nuevo.", 0); }
  if (response.ok) return response;
  if (response.status === 401) portalExpired.value++;
  if (response.status === 403) portalDenied.value++;
  const text = await response.text().catch(() => "");
  if (response.status === 403) { try { const said = JSON.parse(text)?.message; if (said) throw new PortalError(said, 403); } catch (e) { if (e instanceof PortalError) throw e; } }
  throw new PortalError(text && text.length < 400 && !/^\s*[<{]/.test(text) ? text : "No se ha podido completar. Inténtalo de nuevo.", response.status);
}
export const portalInspectionsApi = {
  mine: async () => (await send("GET")).json() as Promise<PortalInspections>,
  submit: async (input: SubmissionInput, file: File) => { const form = new FormData(); form.append("data", JSON.stringify(input)); form.append("file", file); return (await send("POST", "/submissions", form)).json() as Promise<PortalInspections>; },
  withdraw: async (id: number) => (await send("POST", `/submissions/${id}/withdraw`)).json() as Promise<PortalInspections>,
  file: async (id: number) => (await send("GET", `/submissions/${id}/file`)).blob(),
};
