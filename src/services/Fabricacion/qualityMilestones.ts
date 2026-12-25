import type { InjectionKey } from "vue";
import { ref } from "vue";

/** Situación de una inspección externa en el plan. */
export type MilestoneStatus = "UNPLANNED" | "PLANNED" | "WAITING" | "OK" | "NOK" | "WAIVED";
type PhaseRef = { id: number; code: string; operation: string | null };
/** Inspección externa como hito: no ocupa máquina ni operario. at: cuándo se resolvió o, si estimated, cuándo se espera; sin valor, sin previsión. */
export type Milestone = {
  id: number; orderId: number; order: string; productCode: string; name: string; mode: "HOLD" | "WITNESS" | "DOCUMENT"; body: string | null; phase: string | null; workOrder: string; workOrderId: number;
  milestone: MilestoneStatus; late: boolean; expected: string | null; why: string | null; at: string | null; estimated: boolean; waiting: PhaseRef[]; free: PhaseRef[];
};
type Look = { label: string; severity: string; icon: string };
export const MILESTONE: Record<MilestoneStatus, Look> = {
  UNPLANNED: { label: "Sin convocar", severity: "warn", icon: "pi pi-calendar-plus" },
  PLANNED: { label: "Convocada", severity: "info", icon: "pi pi-calendar" },
  WAITING: { label: "Por validar", severity: "info", icon: "pi pi-file-check" },
  OK: { label: "Conforme", severity: "success", icon: "pi pi-verified" },
  NOK: { label: "No conforme", severity: "danger", icon: "pi pi-times-circle" },
  WAIVED: { label: "Resuelta por renuncia autorizada", severity: "secondary", icon: "pi pi-file-edit" },
};
/** Los últimos que ha dado el plan. Los deja quien carga el plan y los leen las fichas y el panel, para que todas las vistas digan lo mismo. */
export const milestones = ref<Milestone[]>([]);
export const setMilestones = (found?: Milestone[]) => { if (found) milestones.value = found; };
/** Abre el detalle de una inspección. Lo ofrece el tablero. */
export const OPEN_INSPECTION: InjectionKey<(orderId: number, controlId: number) => void> = Symbol("inspección");

const day = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
export const pendingMilestone = (m: Milestone) => !["OK", "WAIVED"].includes(m.milestone);
/** «Prevista el 03/01/2027», «Resuelta el 25/12/2026» o «Sin previsión». */
export const milestoneDate = (m: Milestone) => (m.at ? `${m.estimated ? "Prevista" : "Resuelta"} el ${day(m.at)}` : "Sin previsión");
const phases = (list: PhaseRef[]) => list.map((p) => `${p.code} ${p.operation ?? ""}`.trim()).join(", ");
/** Qué espera a la inspección y qué puede seguir. */
export function milestoneEffect(m: Milestone): string[] {
  if (!pendingMilestone(m)) return [];
  return [
    m.mode === "DOCUMENT" ? "No retiene la fabricación. No se puede expedir sin el certificado." : m.waiting.length ? `Esperan: ${phases(m.waiting)}.` : "La orden no se cierra hasta que se resuelva.",
    m.mode !== "DOCUMENT" && m.free.length ? `Pueden seguir: ${phases(m.free)}.` : "",
  ].filter(Boolean);
}
export const milestoneTitle = (m: Milestone) => [`${m.name} · ${m.order} · ${MILESTONE[m.milestone].label}`, `${milestoneDate(m)}${m.at || !m.why ? "" : `: ${m.why}`}.`, ...milestoneEffect(m), "No ocupa máquina ni operario."].join("\n");
/** La inspección sin previsión que impide colocar una fase. */
export const blockingMilestone = (workOrderId: number, list: Milestone[]) => list.find((m) => pendingMilestone(m) && !m.at && m.waiting.some((p) => p.id === workOrderId));

export type Mark = { x: number; m: Milestone };
export const MARK_H = 30;
/** Ancho aproximado del rótulo con su rombo. */
const markWidth = (m: Milestone) => Math.min(380, 44 + (m.name.length + MILESTONE[m.milestone].label.length + 1) * 6.8);
/** Reparte los hitos en líneas para que los rótulos no se pisen. Una espera acaba al final del día: su rótulo va a la izquierda para no invadir el siguiente; también cerca del borde derecho. */
export function stackMarks(marks: Mark[], width: number) {
  const ends: number[] = [];
  const items = [...marks].sort((a, b) => a.x - b.x).map((mark) => {
    const size = markWidth(mark.m), left = mark.x > size && (mark.x > width - size || !!mark.m.at?.includes("T23:59")), from = left ? mark.x - size : mark.x - 12, to = left ? mark.x + 12 : mark.x + size;
    let level = ends.findIndex((end) => end <= from);
    if (level < 0) level = ends.length;
    ends[level] = to;
    return { ...mark, left, level };
  });
  return { items, height: Math.max(1, ends.length) * MARK_H + 14 };
}
