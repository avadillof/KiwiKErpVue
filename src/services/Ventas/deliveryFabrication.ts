/** Lo que manda el Back de las órdenes de una línea del albarán. `curing` es lo reservado para la línea que aún no puede salir, no lo que falta de sus órdenes. */
export interface LineFulfilment {
  ready?: number | string;
  curing?: number | string;
  curingLabel?: string;
  inProduction?: number | string;
  orders?: Array<{ code: string; status: string }>;
}

const STATUS: Record<string, string> = { DRAFT: "en borrador", CONFIRMED: "confirmada", FINISHED: "terminada" };

/**
 * Columna «Fabricación» de «Preparar albarán». Con el origen de lo que se entrega (`coverage`), lo retenido y lo que espera se dice solo allí: aquí parecería que
 * lo retenido es lo que hicieron estas órdenes, cuando puede estar entregado.
 */
export function deliveryFabrication(line: { fulfilment?: LineFulfilment | null; coverage?: unknown }) {
  const f = line.fulfilment;
  if (!f) return null;
  const waiting = line.coverage ? 0 : Number(f.curing) || 0;
  return {
    ready: Number(f.ready) || 0,
    waiting,
    waitingLabel: f.curingLabel?.startsWith("Retenido") ? "Retenido por certificados" : "Pendiente de curado",
    inProduction: Number(f.inProduction) || 0,
    orders: (f.orders ?? []).map((o) => `${o.code} ${STATUS[o.status] ?? ""}`.trim()),
  };
}
