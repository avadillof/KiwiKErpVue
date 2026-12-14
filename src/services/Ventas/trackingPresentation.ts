import type { TrackingLine, TrackingOf, TrackingOrder, TrackingPhase, TrackingState } from "./trackingTypes";

const numberFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 6 });
const dateTime = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const qty = (value: number | null | undefined) => (value == null ? "—" : numberFormat.format(value));
export const day = (value: string | null) => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? match[3] + "/" + match[2] + "/" + match[1] : "Sin fecha";
};

export function stamp(value: string | null) {
  if (!value) return "—";
  if (value.length === 10) return day(value);
  const instant = new Date(value.replace(" ", "T"));
  return Number.isNaN(instant.getTime()) ? "—" : dateTime.format(instant);
}

// Un parte mide trabajo en una fase de la OF. Nunca se suman los partes de fases distintas.
export function phaseBalance(phase: TrackingPhase) {
  if (
    phase.state === "DONE" ||
    phase.state === "CANCELLED" ||
    phase.reportedQuantity == null ||
    phase.plannedQuantity == null
  )
    return null;
  return Math.max(0, phase.plannedQuantity - phase.reportedQuantity);
}

export function routeOf(of: TrackingOf) {
  const phases = of.phases.filter((p) => p.state !== "CANCELLED").sort((a, b) => a.sequence - b.sequence);
  const done = phases.filter((p) => p.state === "DONE");
  const finished = ["FINISHED", "DONE", "CLOSED"].includes(of.status);
  const current = finished
    ? []
    : phases.filter((p) => ["IN_PROGRESS", "PAUSED", "BLOCKED"].includes(p.state));
  const waiting = finished ? [] : phases.filter((p) => p.state === "PENDING");
  return { current, waiting, done, finished };
}

export const hasState = (line: TrackingLine, state: TrackingState) =>
  line.states.some((s) => s.state === state && s.quantity > 0);

export function tracksProduction(line: TrackingLine) {
  return hasState(line, "IN_PRODUCTION") || hasState(line, "PENDING_LAUNCH");
}

export function deliveryPercent(order: TrackingOrder) {
  return order.ordered > 0 ? Math.max(0, Math.min(100, (100 * order.delivered) / order.ordered)) : 0;
}

export type Situation = "ALL" | "OPEN" | "RISK" | "PRODUCTION" | "READY" | "DELIVERED";

export function inSituation(order: TrackingOrder, situation: Situation) {
  switch (situation) {
    case "OPEN":
      return order.pending > 0;
    case "RISK":
      return order.atRisk;
    case "PRODUCTION":
      return order.lines.some(tracksProduction);
    case "READY":
      return order.hasReady;
    case "DELIVERED":
      return order.allDelivered;
    default:
      return true;
  }
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function matchingLines(order: TrackingOrder, query: string) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return order.lines;
  return order.lines.filter((line) => {
    const text = normalize(
      [
        order.code,
        order.reference,
        line.productCode,
        line.productName,
        ...(line.serials?.map((s) => s.code) ?? []),
        ...(line.manufacturing?.orders.map((of) => of.code) ?? []),
      ].join(" "),
    );
    return terms.every(
      (t) =>
        text.includes(t) ||
        (/^[a-z]{4,}[aeiou]s$/.test(t) &&
          normalize(line.productName ?? "")
            .split(/[^a-z]+/)
            .includes(t.slice(0, -1))),
    );
  });
}

export function productionHeadline(line: TrackingLine) {
  if (!hasState(line, "IN_PRODUCTION")) return "";
  const routes = line.manufacturing?.orders.map(routeOf) ?? [];
  const labels = routes.flatMap((r) =>
    r.current.map((p) => {
      const status = p.state === "BLOCKED" ? "bloqueada" : p.state === "PAUSED" ? "en pausa" : "en curso";
      return p.operation + " (" + status + ")";
    }),
  );
  const unique = [...new Set(labels)];
  if (unique.length)
    return unique.slice(0, 2).join(" · ") + (unique.length > 2 ? " +" + (unique.length - 2) : "");
  const first = routes.find((r) => r.waiting.length)?.waiting[0];
  return first ? "Pendiente de " + first.operation : "";
}

const descriptions: Record<TrackingState, string> = {
  READY: "listas para expedir",
  IN_PRODUCTION: "en fabricación o por iniciar",
  PENDING_LAUNCH: "pendientes de lanzar a fabricación",
  PENDING_PURCHASE: "pendientes de compra",
  PENDING_RECEIPT: "pendientes de recepción",
  PENDING_RESERVE: "pendientes de reserva",
  SERVICE_PENDING: "servicios pendientes",
};

export function lineStatus(line: TrackingLine) {
  if (line.service) {
    const s = line.service;
    if (!s.registered) return "Sin prestación registrada";
    return [
      "Prestación registrada",
      s.performedQuantity > 0 ? qty(s.performedQuantity) : "",
      s.performedAt ? day(s.performedAt) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (!line.pending) return line.delivered > 0 ? "Entrega completa" : "Sin unidades pendientes";
  return line.states
    .map((s) => {
      const label =
        s.quantity === 1
          ? descriptions[s.state].replace(/^listas /, "lista ").replace(/^pendientes /, "pendiente ")
          : descriptions[s.state];
      return qty(s.quantity) + " " + label;
    })
    .join(" · ");
}

// La cantidad entregada no identifica la pieza. Solo la serie confirmada de esta línea lo hace.
export function deliveredSerials(line: TrackingLine) {
  if (line.service || !(line.delivered > 0)) return [];
  return (line.serials ?? []).filter((serial) => serial.state === "DELIVERED" && serial.code?.trim());
}

// Resumen para la llamada. Mantiene separadas la entrega, la fabricación y las previsiones.
// No incluye observaciones internas, máquinas, operarios ni motivos de bloqueo en texto libre.
export function customerSummary(order: TrackingOrder) {
  const rows = ["Pedido " + order.code];
  for (const line of order.lines) {
    const product = line.productName || line.productCode;
    rows.push("", product + " · Cantidad pedida " + qty(line.ordered));
    if (line.service) {
      rows.push(lineStatus(line));
      if (line.committedDate) rows.push("Fecha acordada para el " + day(line.committedDate) + ".");
      continue;
    }
    rows.push("Entregadas " + qty(line.delivered) + " de " + qty(line.ordered) + ".");
    const serials = deliveredSerials(line);
    if (serials.length) {
      const label = serials.length === 1 ? "Serie entregada" : "Series entregadas";
      rows.push(label + " · " + serials.map((s) => s.code).join(", "));
    }
    if (!line.pending) continue;
    rows.push("Por entregar " + qty(line.pending) + ". " + lineStatus(line) + ".");
    if (hasState(line, "IN_PRODUCTION")) {
      for (const of of line.manufacturing?.orders ?? []) {
        const { current, waiting, finished } = routeOf(of);
        if (finished) continue;
        const steps = current.map((p) => {
          const status = p.state === "PAUSED" ? "en pausa" : p.state === "BLOCKED" ? "bloqueada" : "en curso";
          const balance = phaseBalance(p);
          const remaining =
            !of.sharedWithLines && of.orderQuantity === of.assignedQuantity && balance != null && balance > 0
              ? balance === 1
                ? ", queda 1"
                : ", quedan " + qty(balance)
              : "";
          return p.operation + " (" + status + ")" + remaining;
        });
        if (waiting.length)
          steps.push(
            (waiting.length === 1 ? "Falta " : "Faltan ") + waiting.map((p) => p.operation).join(", "),
          );
        if (steps.length) {
          const batch = of.sharedWithLines
            ? "Lote compartido"
            : "Lote de " + qty(of.orderQuantity) + (of.orderQuantity === 1 ? " unidad" : " unidades");
          rows.push(batch + " · " + steps.join(". ") + ".");
        }
      }
      rows.push(
        line.plannedFinish
          ? "Fin previsto de fabricación el " + day(line.plannedFinish) + "."
          : "Sin fecha de fin de fabricación prevista.",
      );
    }
    if (line.committedDate) rows.push("Entrega comprometida para el " + day(line.committedDate) + ".");
    if (!line.dispatchScheduled) rows.push("La expedición aún no está programada.");
  }
  return rows.join("\n");
}
