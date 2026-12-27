export interface IntegrationKey {
  id: number; name: string; userId: number; userName: string | null; services: string[];
  expiresAt: string; createdAt: string; lastUsedAt: string | null; status: 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'REVOKED';
}
export interface AssignableService { service: string; permission: string }
export interface ServiceGroup { label: string; items: { label: string; value: string }[] }

const AREAS: [RegExp, RegExp, string][] = [
  [/^SALES|^INV/, /sales|invoice|charge/i, 'Ventas'],
  [/^PURCHASE/, /purchas|supplier/i, 'Compras'],
  [/^WAREHOUSE/, /warehouse|stock|location|tooling|albaran/i, 'Almacén'],
  [/^PROSER|MODULE:PRODUCTS/, /product|categor|label/i, 'Productos'],
  [/^MANUFACTURING/, /manufactur|technicalsheet|routing|shopfloor|plan/i, 'Fabricación'],
  [/^TASK/, /task|calendar/i, 'Tareas y calendario'],
  [/^ENTI|MODULE:ENTITIES/, /entit|contact/i, 'Clientes, proveedores y contactos'],
  [/^CERTIFICATES/, /quality|inspection/i, 'Calidad'],
  [/^HR/, /Hr[A-Z]|Employee|Vacation|Payroll|Expense/, 'Recursos humanos'],
  [/^REPORTING/, /report/i, 'Informes'],
];

/** Por el permiso que pide y, si lo comprueba el propio servicio, por su nombre: lo más propio de un área antes que lo general. */
function area(service: string, permission: string): string {
  const byPath = [AREAS[8], AREAS[7], AREAS[4], AREAS[1], AREAS[2], AREAS[5], AREAS[9], AREAS[0], AREAS[3], AREAS[6]];
  return AREAS.find(([test]) => test.test(permission))?.[2] ?? byPath.find(([, test]) => test.test(service))?.[2] ?? 'Otros';
}

/** Los servicios por área, para elegirlos. Primero lo que solo consulta. */
export function groupServices(services: AssignableService[]): ServiceGroup[] {
  const groups = new Map<string, ServiceGroup>();
  for (const { service, permission } of services) {
    const label = area(service, permission);
    if (!groups.has(label)) groups.set(label, { label, items: [] });
    const [method, path] = service.split(' ');
    groups.get(label)!.items.push({ label: `${method === 'GET' ? 'Consulta' : 'Cambio'}  ${path}`, value: service });
  }
  const order = [...AREAS.map(([, , label]) => label), 'Otros'];
  for (const group of groups.values()) group.items.sort((a, b) => Number(!a.label.startsWith('Consulta')) - Number(!b.label.startsWith('Consulta')) || a.value.localeCompare(b.value));
  return [...groups.values()].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
}

/** Día local, sin pasar por UTC. */
export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export const KEY_STATUS: Record<IntegrationKey['status'], { label: string; severity: string }> = {
  ACTIVE: { label: 'Activa', severity: 'success' },
  EXPIRING: { label: 'Caduca pronto', severity: 'warn' },
  EXPIRED: { label: 'Caducada', severity: 'secondary' },
  REVOKED: { label: 'Revocada', severity: 'danger' },
};
