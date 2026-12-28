export type GateMode = 'OFF' | 'LOCKS' | 'OBSERVE' | 'SESSION' | 'ENFORCE';
export interface TransitionRow {
  service: string; userId: number | null; userName: string | null; reason: string; origin: string; program: string | null;
  times: number; firstSeen: string; lastSeen: string; permission: string | null; status: 'PENDING' | 'SOLVED' | 'INACTIVE';
}
export interface TransitionReport {
  installation: 'STANDARD_CLOUD' | 'CUSTOM_CLOUD' | 'ON_PREMISE'; mode: GateMode; explicit: boolean; standardMode: GateMode; days: number;
  anonymousServices: string[]; anonymousUntil: string | null; names: Record<string, string>; rows: TransitionRow[];
}

export const MODES: Record<GateMode, { label: string; about: string; severity: string }> = {
  OFF: { label: 'Sin observar', about: 'Todo pide sesión y lo crítico pide su permiso. Del resto no se anota a quién le falta, así que esta lista no se rellena.', severity: 'secondary' },
  LOCKS: { label: 'Sin observar', about: 'Todo pide sesión y lo crítico pide su permiso. Del resto no se anota a quién le falta, así que esta lista no se rellena.', severity: 'secondary' },
  OBSERVE: { label: 'Observando', about: 'Todo pide sesión y lo crítico pide su permiso. Lo demás funciona, y aquí se anota a quién se le rechazaría.', severity: 'info' },
  SESSION: { label: 'Sesión sin excepciones', about: 'Igual que observar, pero ningún programa antiguo puede entrar sin identificarse.', severity: 'warn' },
  ENFORCE: { label: 'Permisos obligatorios', about: 'Cada operación exige su permiso. Lo que falte se rechaza.', severity: 'success' },
};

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
