import axios from 'axios';
import { backendUrl } from './backendUrl';

export type GateMode = 'OFF' | 'LOCKS' | 'OBSERVE' | 'SESSION' | 'ENFORCE';
export interface TransitionRow {
  kind: 'USER' | 'PROGRAM'; service: string; title: string | null; userId: number | null; userName: string | null; reason: string; origin: string; program: string | null;
  times: number; lastSeen: string; permission: string | null; status: 'PENDING' | 'SOLVED' | 'INACTIVE' | 'DENIED' | 'WORKS';
  decision?: string; decidedBy?: string | null; decidedAt?: string;
}
export interface TransitionReport {
  installation: 'STANDARD_CLOUD' | 'CUSTOM_CLOUD' | 'ON_PREMISE'; mode: GateMode; explicit: boolean; modeProblem?: string | null; standardMode: GateMode; newInstallationsMode: GateMode | null; days: number;
  anonymousServices: string[]; anonymousUntil: string | null; names: Record<string, string>; rows: TransitionRow[];
}

export const MODES: Record<GateMode, { label: string; about: string; severity: string }> = {
  OFF: { label: 'Sin observar', about: 'Todo pide sesión y lo crítico pide su permiso. Del resto no se anota a quién le falta, así que esta lista no se rellena.', severity: 'secondary' },
  LOCKS: { label: 'Sin observar', about: 'Todo pide sesión y lo crítico pide su permiso. Del resto no se anota a quién le falta, así que esta lista no se rellena.', severity: 'secondary' },
  OBSERVE: { label: 'Observando', about: 'Todo pide sesión y lo crítico pide su permiso. Lo demás funciona, y aquí se anota a quién se le rechazaría.', severity: 'info' },
  SESSION: { label: 'Sesión sin excepciones', about: 'Igual que observar, pero ningún programa antiguo puede entrar sin identificarse.', severity: 'warn' },
  ENFORCE: { label: 'Permisos obligatorios', about: 'Cada operación exige su permiso. Aquí se ve lo que se ha rechazado o no se ha enseñado.', severity: 'success' },
};

/** Qué le pasa a quien no tiene el permiso. */
export const REASONS: Record<string, string> = {
  'sin-permiso': 'Se le rechazaría', rechazado: 'Se le ha rechazado', 'se-ocultaria': 'No lo vería', oculto: 'No lo ve',
  'sin-sesion': 'Se rechaza: no se identifica', 'sin-sesion-permitido': 'Entra sin identificarse, por ahora', 'con-contrasena': 'Entra con usuario y contraseña', 'clave-rechazada': 'Su clave no llega a esto',
};
export const STATUS: Record<TransitionRow['status'], { label: string; severity: string }> = {
  PENDING: { label: 'Pendiente', severity: 'warn' }, SOLVED: { label: 'Resuelto', severity: 'success' }, DENIED: { label: 'No se concede', severity: 'secondary' },
  INACTIVE: { label: 'Usuario inactivo', severity: 'secondary' }, WORKS: { label: 'Seguiría funcionando', severity: 'info' },
};

export async function decide(service: string, userId: number, decision: 'DENY' | 'REVIEW', reason = ''): Promise<void> {
  await axios.post(backendUrl('/WebSecurityTransition/decisions'), { service, userId, decision, reason });
}

export function decisionError(e: unknown): string {
  return axios.isAxiosError(e) && e.response?.status === 400 && typeof e.response.data === 'string' ? e.response.data : 'No se ha podido guardar. Inténtalo de nuevo.';
}

/** «A|B&C» con los nombres que se ven al dar permisos. */
export function permissionText(expression: string | null, names: Record<string, string>): string {
  if (!expression) return '';
  const one = (code: string) => {
    if (code === 'ADMIN') return 'Ser administrador';
    if (code.startsWith('SELF:')) return 'Ser el propio usuario';
    if (code.startsWith('MODULE:')) return `Módulo ${code.slice(7)}`;
    return names[code] || code;
  };
  return expression.split('&').map((part) => part.split('|').map(one).join(' o ')).join(', y además ');
}
