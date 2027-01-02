/** La misma regla con la que el Back publica una ruta y confirma una orden: un centro externo no necesita máquinas propias; los demás, al menos una activa. */
export type RouteCenter = { pkid: number; name: string; active?: boolean; external?: boolean; activeMachines?: number };
export type RouteStep = { sequence: number; preferredWorkCenterId: number | null; optional?: boolean };

/** Por qué no sirve el centro de esa fase, o vacío. `centers` lleva solo los activos. */
export function centerProblem(step: RouteStep, centers: RouteCenter[]): string {
  if (!step.preferredWorkCenterId) return "Sin centro de trabajo";
  const center = centers.find((c) => c.pkid === step.preferredWorkCenterId);
  if (!center || center.active === false) return "Centro inactivo";
  return !center.external && !center.activeMachines ? "El centro no tiene máquinas activas" : "";
}

/**
 * Lo que impide publicar la ruta. Una opcional se señala (`maybe`), pero no impide desde aquí: si todos sus artículos la omiten no necesita centro, y eso lo sabe el Back.
 */
export function routeCenterProblems<T extends RouteStep>(steps: T[], centers: RouteCenter[]) {
  return steps.map((step) => ({ step, problem: centerProblem(step, centers), maybe: !!step.optional })).filter((x) => x.problem);
}
