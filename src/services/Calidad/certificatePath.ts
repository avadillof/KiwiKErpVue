/** Recorrido de un certificado: los pasos que ya guarda el Back en su historial, contados en orden y con palabras de la calle. Solo presenta. */
export type PathLog = { action: string; detail: string | null; at: string; user: string };
export type PathTone = "neutral" | "good" | "bad" | "warn";
export type PathStep = PathLog & { label: string; icon: string; tone: PathTone; gap: string };

const STEPS: Record<string, [label: string, icon: string, tone?: PathTone]> = {
  CREATED: ["Creado", "pi pi-plus"], CHANGED: ["Datos cambiados", "pi pi-pencil"], SUBMITTED: ["Enviado a validación", "pi pi-send"], REOPENED: ["Devuelto a borrador", "pi pi-undo", "warn"], VALIDATED: ["Validado", "pi pi-check", "good"],
  SIGNED: ["Firma registrada", "pi pi-pen-to-square", "good"], SIGNATURE_REFUSED: ["Firma denegada", "pi pi-times", "bad"], ISSUED: ["Emitido", "pi pi-verified", "good"], DELIVERED: ["Entregado", "pi pi-inbox", "good"],
  REVISED: ["Revisión nueva", "pi pi-copy"], REPLACED: ["Sustituido", "pi pi-arrow-right-arrow-left", "warn"], REPLACES: ["Sustituye a otro", "pi pi-arrow-right-arrow-left"], REJECTED: ["Rechazado", "pi pi-times", "bad"], REVOKED: ["Revocado", "pi pi-ban", "bad"],
  CANCELLED: ["Descartado", "pi pi-trash", "warn"], EVIDENCE_LOST: ["Una evidencia dejó de valer", "pi pi-exclamation-triangle", "bad"],
  RECEIVED: ["Recibido y registrado", "pi pi-download"], LINKED: ["Aplicado al material", "pi pi-link"], UNLINKED: ["Quitado de una recepción", "pi pi-minus-circle", "warn"], LINE_REJECTED: ["Rechazada una parte", "pi pi-times", "bad"],
  RETEST: ["Se repite el ensayo", "pi pi-refresh", "warn"], REWORK: ["Se reprocesa", "pi pi-wrench", "warn"], CONCESSION: ["Aceptado con concesión", "pi pi-check-circle", "warn"],
  FROM_PORTAL: ["Enviada desde el Portal", "pi pi-globe"], REGISTERED: ["Acta recibida y registrada", "pi pi-download"], COVERS: ["Ensayos amparados", "pi pi-list-check"],
};
const HOUR = 3_600_000;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** «3 días después». Menos de una hora no se dice: es el mismo rato. */
export function gapText(from: string, to: string): string {
  const ms = new Date(to).getTime() - new Date(from).getTime();
  if (!(ms >= HOUR)) return "";
  const days = Math.round((new Date(to.slice(0, 10)).getTime() - new Date(from.slice(0, 10)).getTime()) / (24 * HOUR));
  return days ? `${plural(days, "día", "días")} después` : `${plural(Math.floor(ms / HOUR), "hora", "horas")} después`;
}
/** Del primero al último. El Back los da al revés; dos con la misma hora conservan el orden en que se guardaron. */
export function certificatePath(log: PathLog[]): PathStep[] {
  const steps = [...log].reverse();
  return steps.map((l, i) => {
    const [label, icon, tone = "neutral"] = STEPS[l.action] ?? [l.action, "pi pi-circle"];
    return { ...l, label, icon, tone, gap: i ? gapText(steps[i - 1]!.at, l.at) : "" };
  });
}
