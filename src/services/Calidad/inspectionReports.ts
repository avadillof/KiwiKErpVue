/** Actas de organismos externos: un solo documento que ampara varios ensayos y series. Qué ampara y si aprueba lo decide el Back. */
import { latest, outside, pending, RESULT, type Measure, type OrderControl, type OrderControls, type ResultState, type Unit } from "./qualityControlsApi";
import type { PathLog } from "./certificatePath";

/** El acta que respalda un resultado. */
export type ReportRef = { id: number; code: string; reference: string; body: string; name: string; contentType: string; receivedOn: string };
export type ReportHeader = { id: number; code: string; body: string; inspector: string | null; reference: string; testedOn: string; receivedOn: string; notes: string | null; fileName: string; contentType: string; createdAt: string; createdBy: string };
export type ReportRow = ReportHeader & { orders: string[]; serials: string[]; total: number; waiting: number; failed: number; passed: number };
export type ReportLine = {
  resultId: number; testId: number; test: string; orderId: number; order: string; productCode: string; controlId: number; control: string; phase: string | null; unitId: number | null; serial: string | null; number: number | null; attempt: number;
  /** Es el último intento: si no, ya hay otro posterior. */ current: boolean; state: ResultState; missing: string[]; measuresMissing: boolean; measured: boolean; reviewedBy: string | null; reviewNote: string | null;
};
export type ReportDetail = ReportHeader & { lines: ReportLine[]; /** Un Back anterior no lo envía. */ history?: PathLog[] };
export type Measures = Record<number, Measure>;
type Listed = ({ position: number } & Partial<Measure>)[];
/** Un ensayo con un mismo veredicto para unas unidades. */
export type Cover = { controlId: number; unitIds: number[]; conforming: boolean; unitValues?: { unitId: number; values: Listed }[]; values?: Listed; instruments?: { name: string; reference: string }[] };
export type ReportInput = { body: string; inspector: string | null; reference: string; testedOn: string; receivedOn: string; notes: string | null; covers: Cover[] };

/** Comprobación que se añadía sola: es la conformidad del acta, no una medición. */
export const VERDICT = "Resultado de la inspección";
export const measurable = (c: Pick<OrderControl, "points">) => c.points.filter((p) => p.name !== VERDICT);
/** Exige pasar las mediciones del acta. Las configuradas antes de distinguirlo, si pedían alguna. */
export const transcribes = (c: Pick<OrderControl, "points" | "recordMode">) => c.recordMode === "MEASURES" || (!c.recordMode && measurable(c).length > 0);
export const blankMeasures = (c: Pick<OrderControl, "points">): Measures => Object.fromEntries(measurable(c).map((p) => [p.position, { number: null, check: null, text: null }]));
const filled = (m?: Measure) => !!m && (m.number != null || m.check != null || !!m.text?.trim());
export const anyMeasure = (m: Measures) => Object.values(m).some(filled);
export const listMeasures = (m: Measures): Listed => Object.entries(m).filter(([, v]) => filled(v)).map(([position, v]) => ({ position: Number(position), ...v }));

/** Clave de una celda: ensayo y unidad (0, toda la orden). */
export const cellKey = (control: number, unit: number) => `${control}:${unit}`;
/** Por qué no se puede amparar esa unidad en ese ensayo, o vacío si se puede. */
export function coverProblem(o: OrderControls, c: OrderControl, u: Unit | null): string {
  const last = latest(c, u ? u.id : null);
  if (!pending(c, u ? u.id : null)) return last ? RESULT[last.state].label : "";
  if (["PENDING", "READY"].includes(c.status)) return "Fase sin iniciar";
  if (c.status === "CANCELLED") return "Fase anulada";
  if (u && !c.arriving.includes(u.id)) return "No ha llegado";
  if (u && u.delivered && c.mode !== "DOCUMENT") return "Entregada";
  const sent = (id: number) => outside(c).includes(id) || c.inspections.some((v) => v.status === "OPEN" && v.units.some((x) => x.unitId === id && x.outAt));
  if (c.place === "LAB" && !(u ? sent(u.id) : o.units.some((x) => sent(x.id)))) return "Falta la salida";
  if (c.place === "SPECIMEN" && !c.inspections.some((v) => v.status === "OPEN" && v.specimenAt && (v.whole || !u || v.units.some((x) => x.unitId === u.id)))) return "Falta la probeta";
  return "";
}
export const externals = (o: OrderControls) => o.controls.filter((c) => c.external);
export const lineName = (l: Pick<ReportLine, "serial" | "number">) => l.serial ?? (l.number == null ? "Toda la orden" : `Unidad ${l.number}`);
/** Se puede validar ya. */
export const ready = (l: ReportLine) => l.state === "WAITING" && !l.missing.length && !l.measuresMissing;
