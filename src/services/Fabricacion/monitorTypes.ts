import type { PhaseQuality } from "./phaseQuality";
import type { FinishedWait } from "./planTimeline";

interface SetupShare { afterId: number; afterCode: string; savingMinutes: number; between: number; consecutive: boolean }
interface SetupShareNext { nextId: number; nextCode: string; savingMinutes: number; between: number; consecutive: boolean }
interface SetupReuse { state: "PLANNED" | "CONFIRMED" | "DECLINED"; fromId: number | null; fromCode: string | null; minutes: number; fullWorkMinutes?: number }
export interface MonitorJob extends PhaseQuality {
  pkid: number; code: string; orderId: number; orderCode: string; productCode: string; operation: string | null;
  resource: string | null; machineId: number | null; start: string | null; end: string | null; startedAt: string | null; status: string;
  operators: string[]; operatorsNeeded: number; orderFinish: string | null; deliveryFinish?: string | null; /** Por qué no se puede prever la entrega, y de qué inspección depende si tiene fecha. */ deliveryHold?: string | null; deliveryCondition?: string | null; deliveryLateDays?: number | null; /** La OF no tiene fecha fiable: parte de su material espera un certificado. */ certificateHold?: string | null; lastPhaseEnd?: string | null; finalWaitMinutes?: number; waitMinutes?: number; predecessors?: number[]; targetDate: string | null; lateDays: number | null; issue: string | null; issueInherited?: boolean;
  centerId?: number | null; canPin?: boolean; noTimes?: boolean; pinnedMachineId?: number | null; crewFixed?: boolean; reservedDay?: string | null; childFloor?: string | null; delaysParent?: string | null; segments?: [string, string][];
  productName?: string | null; salesOrders?: string[]; customer?: string | null;
  setupShare?: SetupShare; setupShareNext?: SetupShareNext; setupReuse?: SetupReuse;
  appliedPlan?: { id: number; by: string | null; at: string | null } | null;
  readyAt?: string | null;
  finishedWait?: FinishedWait | null;
}
