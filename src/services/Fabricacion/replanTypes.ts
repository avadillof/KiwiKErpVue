import type { GroupingJobRef } from "./groupingTypes";

export interface ReplanPlacement { machine?: string | null; start?: string | null; end?: string | null; issue?: string | null }
export interface ReplanJob extends GroupingJobRef {
  before: ReplanPlacement; after: ReplanPlacement; timeChanged: boolean; resourceChanged: boolean; reordered: boolean;
  reassigned?: boolean; operatorsBefore?: string[]; operatorsAfter?: string[];
}
export type ReplanOrderState = "KEEPS_DATE" | "RECOVERS" | "LOSES" | "LATE_BETTER" | "LATE_SAME" | "LATE_WORSE" | "NO_DATE" | "NO_TARGET";
export interface ReplanOrder {
  orderId: number; orderCode: string | null; customer: boolean; targetDate: string | null; before: string | null; after: string | null;
  deltaMinutes: number | null; state: ReplanOrderState; delayedWithinCommitment: boolean; marginMinutes?: number | null;
}
export interface ReplanGroup { machine: string | null; first: GroupingJobRef; second: GroupingJobRef; minutes: number; isNew: boolean }
export interface ReplanRescue { active: boolean; rescued: ReplanOrder[]; delayed: ReplanOrder[] }
export interface ReplanApply {
  applicable: boolean; reason: string | null; planVersion: string; candidateCode: string | null; signature: string | null; days: number;
  optimizeResources?: boolean;
  lastApplication?: { id: number; by: string; at: string | null; label: string | null; savedMinutes: number };
}
export interface ReplanCandidate {
  id: string | null; code: string; label: string; valid: boolean; rejectCode: string | null; rejectMessage: string | null;
  customerLateOrders: number; customerLateMinutes: number; internalLateOrders: number; unassigned: number; setupSavedMinutes: number;
  affectedCount: number; reorderedCount: number; resourceChangedCount: number;
  rankingReason?: string | null;
  finishGain?: number; workshopGain?: number; setupDelta?: number; reassignedCount?: number;
  crewLoad?: ReplanCrewLoad[]; orders?: ReplanOrder[];
}
export interface ReplanCrewLoad { id: string; operator: string; jobsBefore: number; jobsAfter: number; minutesBefore: number; minutesAfter: number }
export interface ReplanDetail {
  candidateId: string | null; label: string; keep: boolean; affectedCount: number; reorderedCount: number; resourceChangedCount: number;
  jobs: ReplanJob[]; orders: ReplanOrder[]; unassigned: (GroupingJobRef & { root: boolean; issue: string })[];
  setupBefore: number; setupAfter: number; setupSavedMinutes: number; groups?: ReplanGroup[]; rescue?: ReplanRescue;
  finishGain?: number; workshopGain?: number; reassignedCount?: number;
  crewLoad?: ReplanCrewLoad[];
}
export interface ReplanResult {
  horizonDays: number; simulation: boolean; saved: boolean; baseline: ReplanCandidate; candidates: ReplanCandidate[]; detail: ReplanDetail;
  optimizeResources?: boolean; resourceReason?: string | null;
  unavoidable: { orderId: number; orderCode: string | null; finish: string | null; due: string | null; lateMinutes: number; blockedJob: GroupingJobRef | null; issue: string | null; reason: string }[];
  decisions: { job: GroupingJobRef; machine: string | null; message: string; dependents: GroupingJobRef[] }[];
  rescued: string[]; apply?: ReplanApply;
  recommendation: { state: "RECOMMEND" | "KEEP" | "KEEP_WITH_RISK"; title: string; text: string; source: "AI" | "CALCULATED"; aiNote?: string | null; candidateId?: string };
}

export const orderStateText: Record<ReplanOrderState, string> = {
  KEEPS_DATE: "Mantiene su fecha", RECOVERS: "Recupera su fecha", LOSES: "Pierde su fecha", LATE_BETTER: "Sigue tarde, pero menos",
  LATE_SAME: "Sigue tarde", LATE_WORSE: "Más tarde", NO_DATE: "Sin fecha prevista", NO_TARGET: "Sin fecha comprometida",
};
