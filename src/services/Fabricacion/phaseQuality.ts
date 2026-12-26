import type { InjectionKey } from "vue";

/** Situación de un ensayo: por hacer, hecho sin acta o sin completar, por validar, conforme y no conforme. */
export type TestStatus = "PENDING" | "PERFORMED" | "WAITING" | "OK" | "NOK";
export type TestGroup = { total: number } & Record<TestStatus, number>;
export type PhaseControl = { id: number; name: string; external: boolean; mode: string | null; status: TestStatus; units: number; passed: number; outside: number };
/** Ensayos de una OT. Se cuentan controles: uno por unidad solo está conforme cuando lo están todas. */
export type PhaseTests = { internal: TestGroup; external: TestGroup; controls: PhaseControl[] };
export type DocumentKind = "SUPPLIER" | "REPORT" | "FINAL";
export type DocumentStatus = "TO_REQUEST" | "TO_RECEIVE" | "WAITING" | "APPROVED" | "REJECTED" | "TO_ISSUE" | "TO_SIGN";
/** Documento que se le exige a una OT, a su material o, en su última fase, a su producto. blocks: primer paso que impide; sin valor, no impide nada. */
export type PhaseDocument = {
  kind: DocumentKind; status: DocumentStatus; name: string; subject: string | null; blocks: "RESERVE" | "RELEASE" | "CONSUME" | "LATER" | "SHIP" | "NEVER" | null; reason?: string | null; detail?: string | null; reference?: string | null;
  settled?: "WAIVED" | "CONCESSION" | null; unordered?: boolean; document?: string | null;
  controlId?: number; reportId?: number | null; certificateId?: number | null; purchaseOrderId?: number | null; deliveryId?: number | null;
  /** Certificado propio que ya existe. unlinked: la orden se confirmó antes de que hubiera certificados propios y no lo exige. */
  ownCertificateId?: number | null; unlinked?: boolean;
};
/** Lo que el Back añade a cada OT. testMinutes está dentro de workMinutes. */
export type PhaseQuality = { tests?: PhaseTests | null; documents?: PhaseDocument[]; workMinutes?: number | null; testMinutes?: number | null };
export type QualityPhase = PhaseQuality & { pkid: number; code: string; orderId: number; orderCode: string };
type Look = { label: string; severity: string; icon: string; tone: "ok" | "bad" | "info" | "todo" };

export const TEST_STATUS: Record<TestStatus, Look> = {
  PENDING: { label: "Pendiente", severity: "secondary", icon: "pi pi-circle", tone: "todo" },
  PERFORMED: { label: "Realizado, falta completar", severity: "info", icon: "pi pi-hourglass", tone: "info" },
  WAITING: { label: "Por validar", severity: "info", icon: "pi pi-eye", tone: "info" },
  OK: { label: "Conforme", severity: "success", icon: "pi pi-check-circle", tone: "ok" },
  NOK: { label: "No conforme", severity: "danger", icon: "pi pi-times-circle", tone: "bad" },
};
export const DOCUMENT_STATUS: Record<DocumentStatus, Look> = {
  REJECTED: { label: "Rechazado", severity: "danger", icon: "pi pi-file-excel", tone: "bad" },
  TO_REQUEST: { label: "Pendiente de solicitar", severity: "warn", icon: "pi pi-file-plus", tone: "todo" },
  TO_RECEIVE: { label: "Pendiente de recibir", severity: "warn", icon: "pi pi-file-import", tone: "todo" },
  WAITING: { label: "Por validar", severity: "info", icon: "pi pi-file-edit", tone: "info" },
  TO_ISSUE: { label: "Pendiente de emitir", severity: "secondary", icon: "pi pi-file", tone: "todo" },
  TO_SIGN: { label: "Pendiente de firma", severity: "info", icon: "pi pi-pen-to-square", tone: "info" },
  APPROVED: { label: "Aprobado", severity: "success", icon: "pi pi-file-check", tone: "ok" },
};
export const DOCUMENT_KIND: Record<DocumentKind, string> = { SUPPLIER: "Certificado de proveedor", REPORT: "Acta de inspección externa", FINAL: "Certificado del producto terminado" };

const TEST_ORDER: TestStatus[] = ["NOK", "PENDING", "PERFORMED", "WAITING", "OK"];
const DOCUMENT_ORDER = Object.keys(DOCUMENT_STATUS) as DocumentStatus[];
/** La situación que más pide que alguien actúe. */
export const testState = (t: PhaseTests): TestStatus => TEST_ORDER.find((s) => t.internal[s] + t.external[s] > 0) ?? "PENDING";
export const documentState = (list: PhaseDocument[]): DocumentStatus => DOCUMENT_ORDER.find((s) => list.some((d) => d.status === s)) ?? "TO_REQUEST";

/** «Internos 5/6 · TPI 0/3». */
export const progressText = (t: PhaseTests) => [t.internal.total ? `Internos ${t.internal.OK}/${t.internal.total}` : "", t.external.total ? `TPI ${t.external.OK}/${t.external.total}` : ""].filter(Boolean).join(" · ");
/** Cómo va un grupo: «2 pendientes, 1 por validar». */
export function groupText(g: TestGroup): string {
  const say: [TestStatus, string, string][] = [["NOK", "no conforme", "no conformes"], ["PENDING", "pendiente", "pendientes"], ["PERFORMED", "realizado sin completar", "realizados sin completar"], ["WAITING", "por validar", "por validar"]];
  return say.filter(([s]) => g[s]).map(([s, one, many]) => `${g[s]} ${g[s] === 1 ? one : many}`).join(", ") || "todos conformes";
}
export const testsTitle = (t: PhaseTests) => [`Ensayos: ${progressText(t)}`, ...t.controls.map((c) => `${c.external ? "TPI" : "Interno"} · ${c.name}: ${TEST_STATUS[c.status].label.toLowerCase()}${c.units > 1 && c.status !== "OK" ? ` (${c.passed} de ${c.units} unidades)` : ""}`)].join("\n");

export const documentLabel = (d: PhaseDocument) => (d.settled === "WAIVED" ? "Resuelto por renuncia" : d.settled === "CONCESSION" ? "Resuelto por concesión" : d.kind === "FINAL" && !d.unlinked ? { TO_ISSUE: "Sin preparar", WAITING: "En preparación", APPROVED: "Emitido" }[d.status as string] ?? DOCUMENT_STATUS[d.status].label : DOCUMENT_STATUS[d.status].label);
/** Qué impide. Son las reglas de Calidad que ya se aplican; aquí solo se cuentan. */
export function documentEffect(d: PhaseDocument): string {
  if (d.kind === "FINAL" && d.unlinked) return "Pertenece al producto terminado. Esta orden se confirmó antes de que hubiera certificados propios: no se le exige.";
  if (d.status === "APPROVED") return "";
  if (d.kind === "FINAL") return { RESERVE: "No retiene la fabricación. El producto terminado no se puede reservar ni expedir.", RELEASE: "No retiene la fabricación. El producto terminado no se puede llevar al taller ni expedir.", CONSUME: "No retiene la fabricación. El producto terminado no se puede consumir ni expedir.", SHIP: "No retiene la fabricación. Impide expedir." }[d.blocks as string] ?? "Solo avisa. No impide nada.";
  if (d.kind === "REPORT") return d.blocks === "SHIP" ? "No retiene la fabricación. Impide expedir." : "Retiene las fases posteriores.";
  switch (d.blocks) {
    case "RESERVE": return "Bloquea el inicio: su material no se puede reservar.";
    case "RELEASE": return "Bloquea el inicio: la orden no se puede liberar al taller con ese material.";
    case "CONSUME": return "Impide consumir ese material en esta OT.";
    case "SHIP": return "No retiene la fabricación. Impide expedir.";
    default: return "Solo avisa. No impide nada.";
  }
}
export const documentTitle = (d: PhaseDocument) => [`${DOCUMENT_KIND[d.kind]}: ${d.name}`, d.subject, `${documentLabel(d)}${d.reason ? `. Motivo: ${d.reason}` : ""}`, documentEffect(d)].filter(Boolean).join("\n");
export const documentsTitle = (list: PhaseDocument[]) => list.map(documentTitle).join("\n\n");

const minutes = (n: number) => `${new Intl.NumberFormat("es-ES").format(n)} min`;
/** Desglose de la duración; nada si no se ha indicado cuánto de ella es ensayo. */
export function breakdown(p: PhaseQuality) {
  const work = Number(p.workMinutes ?? 0), test = Number(p.testMinutes ?? 0);
  return p.tests && work > 0 && test > 0 ? { work, test: Math.min(test, work), make: work - Math.min(test, work) } : null;
}
export const breakdownText = (p: PhaseQuality) => { const b = breakdown(p); return b ? `${minutes(b.make)} de fabricación + ${minutes(b.test)} de ensayo = ${minutes(b.work)}` : ""; };

const at = (iso: string) => Date.parse(`${iso.slice(0, 16)}:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
/** Dónde se dibuja el ensayo: al final del trabajo, contando hacia atrás por sus tramos. Es orientativo; la ruta no dice en qué momento se hace. */
export function testSpans(p: PhaseQuality & { start?: string | null; end?: string | null; segments?: [string, string][] }): [string, string][] {
  let left = (breakdown(p)?.test ?? 0) * 60_000;
  const out: [string, string][] = [];
  const spans = p.segments?.length ? p.segments : p.start && p.end ? [[p.start, p.end] as [string, string]] : [];
  for (const [from, to] of [...spans].sort((a, b) => b[0].localeCompare(a[0]))) {
    if (left <= 0) break;
    const size = Math.min(left, at(to) - at(from));
    if (size <= 0) continue;
    out.unshift([iso(at(to) - size), iso(at(to))]);
    left -= size;
  }
  return out;
}

/** Por qué no vale un tiempo de ensayo; lo mismo que comprueba el Back al guardar. */
export function testTimeProblem(setup: number | null, unit: number | null, fixed: number | null, perUnit: number | null): string {
  if ((setup == null && unit == null) || (!fixed && !perUnit)) return "";
  if ((perUnit ?? 0) > (unit ?? 0)) return "El ensayo por unidad no puede superar el tiempo por unidad: está incluido en él.";
  return (fixed ?? 0) + (perUnit ?? 0) > (setup ?? 0) + (unit ?? 0) ? "El ensayo no puede durar más que la operación: está incluido en ella." : "";
}

/** Lo que se abre desde los distintivos. Lo ofrece el tablero; sin permiso, solo se ve el texto. */
export type PhaseQualityActions = { canTests: () => boolean; canOpen: (d: PhaseDocument) => boolean; tests: (p: QualityPhase) => void; matrix: (p: QualityPhase) => void; document: (p: QualityPhase, d: PhaseDocument) => void };
export const PHASE_QUALITY: InjectionKey<PhaseQualityActions> = Symbol("calidad de la fase");
