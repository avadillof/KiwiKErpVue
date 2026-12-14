export interface JobContext { productCode?: string | null; productName?: string | null; salesOrders?: string[]; customer?: string | null }
export interface GroupingJobRef extends JobContext { pkid: number; code: string | null; startBefore?: string | null }

/** Pedido(s), cliente y pieza de una OT para reconocerla de un vistazo; una OF sin pedido de cliente se indica como stock. */
export function jobContextText(j: JobContext | null | undefined): string {
  if (!j) return "";
  const parts: string[] = [];
  parts.push(j.salesOrders?.length ? `Pedido ${j.salesOrders.join(", ")}` : "Sin pedido de cliente (stock/interna)");
  if (j.customer) parts.push(`Cliente ${j.customer}`);
  if (j.productCode) parts.push(`Pieza ${j.productCode}${j.productName ? ` — ${j.productName}` : ""}`);
  return parts.join(" · ");
}
export interface GroupingSetupChange {
  job: GroupingJobRef; machineId: number; prevBefore: GroupingJobRef | null; prevAfter: GroupingJobRef | null;
  setupBefore: number; setupAfter: number; workBefore: number; workAfter: number; reason: string;
}
export interface GroupingImpact { orderId: number; orderCode: string | null; customer: boolean; before: string; after: string; deltaMinutes: number; targetDate: string | null }
export interface GroupingProposal {
  machineId: number; first: GroupingJobRef; second: GroupingJobRef; variant: "SECOND_UP" | "FIRST_DOWN"; savedMinutes: number;
  between: GroupingJobRef[]; before: GroupingJobRef[]; after: GroupingJobRef[]; moved: GroupingJobRef[]; impacts: GroupingImpact[];
  pairSavedMinutes: number; setupBefore: number; setupAfter: number; setupChanges: GroupingSetupChange[];
}
export interface GroupingRejection { machineId: number; first: GroupingJobRef; second: GroupingJobRef; code: string; message: string; setupChanges?: GroupingSetupChange[] }
export interface GroupingAltPart {
  machineId: number; machine: string | null; first: GroupingJobRef; second: GroupingJobRef; variant: "SECOND_UP" | "FIRST_DOWN";
  before: GroupingJobRef[]; after: GroupingJobRef[];
}
/** Alternativa ya validada por el Back (una agrupación o varias simuladas juntas). */
export interface GroupingAlternative {
  id: string; combined: boolean; savedMinutes: number; pairSavedMinutes: number; movedCount: number; moved: GroupingJobRef[];
  /** Afectadas = cambian horario, duración o preparación; reordenadas = cambian de posición (dato aparte). */
  affectedCount?: number; reorderedCount?: number; reordered?: GroupingJobRef[];
  parts: GroupingAltPart[]; impacts: GroupingImpact[]; setupBefore: number; setupAfter: number;
}
export interface GroupingRecommendation {
  state: "RECOMMEND" | "KEEP"; title: string; text: string; source: "AI" | "CALCULATED"; aiNote?: string | null;
  alternativeId?: string; alternative?: GroupingAlternative;
}
export interface GroupingConflict { seconds: string[]; code: string; message: string }
export interface GroupingResult {
  recommendation?: GroupingRecommendation; alternatives?: GroupingAlternative[]; conflicts?: GroupingConflict[];
  proposals: GroupingProposal[]; rejections: GroupingRejection[]; pairs: number; alreadySavedMinutes: number; possibleSavedMinutes: number;
  toleranceMinutes: number; message: string | null;
}

/** Resumen de una propuesta en una frase (sin IA: sale de los datos). */
export function proposalSummary(p: GroupingProposal): string {
  const mover = p.variant === "SECOND_UP" ? p.second.code : p.first.code;
  const place = p.variant === "SECOND_UP" ? `justo después de ${p.first.code}` : `justo antes de ${p.second.code}, detrás de ${p.between.map((j) => j.code).join(", ")}`;
  return `Mover ${mover} ${place}: ${p.second.code} reutiliza la preparación de ${p.first.code} y ahorra ${p.pairSavedMinutes} min de preparación (neto del candidato completo: ${p.savedMinutes} min; previsto, hasta que el operario lo confirme al iniciar).`;
}

export function deliveryText(i: GroupingImpact): string {
  if (i.deltaMinutes === 0) return "Sin cambio";
  const abs = Math.abs(i.deltaMinutes);
  return i.deltaMinutes < 0 ? `Acaba ${abs} min antes` : `Acaba ${abs} min después`;
}
