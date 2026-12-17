/**
 * Cliente de máquinas y operarios autorizados de Fabricación. Reutiliza el cliente Fetch de RR. HH. (sesión del portal y
 * mensajes de error del servidor); aquí sólo viven las etiquetas y los tipos de la pantalla. Las reglas son del Back.
 */
export { hrGet as mfgGet, hrPost as mfgPost, hrMessage as mfgMessage } from "@/services/RecursosHumanos/hrApi";

export type MachineOperator = {
  employeeId: number;
  code: string;
  name: string;
  jobTitle: string | null;
  eligible: boolean;
  reason: string | null;
  authorizedAt: string | null;
  authorizedBy: string | null;
};

export type Machine = {
  pkid: number | null;
  code: string;
  name: string;
  description: string | null;
  workCenterId: number | null;
  workCenterName?: string;
  maxOperators: number | null;
  active: boolean;
  assignable?: boolean;
  authorizedCount?: number;
  eligibleCount?: number;
  operators?: MachineOperator[];
};

export const MAX_OPERATORS_LIMIT = 999;

/** Aviso previo en pantalla; el servidor repite la validación y manda siempre. */
export function maxOperatorsError(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Indica el máximo de operarios simultáneos.";
  const number = Number(value);
  if (!Number.isInteger(number)) return "El máximo de operarios debe ser un número entero.";
  if (number < 1) return "El máximo de operarios debe ser al menos 1.";
  if (number > MAX_OPERATORS_LIMIT) return `El máximo de operarios no puede superar ${MAX_OPERATORS_LIMIT}.`;
  return "";
}

/** Fecha y hora de autorización (el Back la envía como "yyyy-MM-dd HH:mm:ss"). */
export function formatAuthorizedAt(value: string | null): string {
  if (!value) return "—";
  const [date, time] = value.replace("T", " ").split(" ");
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}${time ? ` ${time.substring(0, 5)}` : ""}`;
}

export type MachineSummary = {
  total: number;
  active: number;
  inactive: number;
  withoutOperators: number;
  operators: number;
  working: number;
  centers: Array<{ center: string; active: number; inactive: number }>;
  uncovered: Array<{ pkid: number; code: string; name: string; authorized: number }>;
};
