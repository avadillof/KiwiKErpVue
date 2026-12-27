import type { TrackingBalance, TrackingLine, TrackingOf, TrackingOrder, TrackingPhase, TrackingState } from "./trackingTypes";

/** Lo reservado que un certificado sin validar no deja entregar viaja como una espera sin fecha: se distingue por su texto. */
export const heldByCertificate = (c?: { label?: string | null } | null) => !!c?.label?.startsWith("Retenido");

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

export interface LineFigures { ordered: number; delivered: number; available: number; retained: number; curing: number; production: number; waiting: number; made: number; reserved: number; reservedByOthers: number }

/** Reparto de una línea: lo entregado y las cinco partes de lo pendiente suman lo pedido. Fabricadas y reservadas informan, no se suman. */
export function lineFigures(line: TrackingLine): LineFigures {
  const f: LineFigures = { ordered: 0, delivered: 0, available: 0, retained: 0, curing: 0, production: 0, waiting: 0, made: 0, reserved: 0, reservedByOthers: 0 };
  if (line.service) return f;
  f.ordered = Number(line.ordered || 0);
  f.delivered = Number(line.delivered || 0);
  const b = line.balance;
  if (b) return { ...f, available: b.available, retained: b.retained, curing: b.curing, production: b.inProduction, waiting: b.toLaunch, made: b.made, reserved: b.reserved, reservedByOthers: b.reservedByOthers };
  const state = (name: TrackingState) => line.states.filter((s) => s.state === name).reduce((n, s) => n + Number(s.quantity || 0), 0);
  const stopped = state("CURING"), held = heldByCertificate(line.curing);
  f.available = state("READY");
  f.retained = held ? stopped : 0;
  f.curing = held ? 0 : stopped;
  f.production = state("IN_PRODUCTION");
  f.waiting = Math.max(0, Number(line.pending || 0) - f.available - stopped - f.production);
  f.made = (line.manufacturing?.orders ?? []).reduce((n, of) => n + Number(of.producedForLine || 0), 0);
  f.reserved = f.available + stopped;
  return f;
}

export function addFigures(all: LineFigures[]): LineFigures {
  const total: LineFigures = { ordered: 0, delivered: 0, available: 0, retained: 0, curing: 0, production: 0, waiting: 0, made: 0, reserved: 0, reservedByOthers: 0 };
  for (const f of all) for (const key of Object.keys(total) as (keyof LineFigures)[]) total[key] += f[key];
  return total;
}

/** Trozos de la barra de reparto, solo los que tienen algo. */
export function orderSegments(f: LineFigures) {
  return [
    { key: "done", label: "Entregadas", value: f.delivered },
    { key: "ready", label: "Disponibles ahora", value: f.available },
    { key: "held", label: "Retenidas", value: f.retained },
    { key: "curing", label: "En espera tras fabricarse", value: f.curing },
    { key: "prod", label: "En fabricación", value: f.production },
    { key: "wait", label: "Pendientes de lanzar o material", value: f.waiting },
  ].filter((s) => s.value > 0).map((s) => ({ ...s, percent: (s.value / (f.ordered || 1)) * 100 }));
}

/** Por qué lo que propone el MRP puede no ser lo que falta por lanzar. Lo previsto cubre la necesidad, pero no se puede entregar. */
export function mrpText(b?: TrackingBalance): string {
  if (!b || b.mrpMissing == null || (!b.toLaunch && !b.mrpMissing)) return "";
  const missing = Number(b.mrpMissing), waiting = Number(b.toLaunch), rest = waiting - missing;
  const later = "con otras órdenes, solicitudes o material condicionado. Todavía no se pueden entregar.";
  if (!missing) return `El MRP no propone fabricar más: lo que falta está previsto ${later}`;
  if (rest > 0) return `El MRP propone fabricar ${qty(missing)}. ${rest === 1 ? "La otra está prevista" : `Las otras ${qty(rest)} están previstas`} ${later}`;
  if (rest < 0) return `El MRP propone fabricar ${qty(missing)}: reparte las existencias y órdenes de este artículo por fecha, y otros pedidos van antes.`;
  return `El MRP propone fabricar ${qty(missing)}.`;
}

const descriptions: Record<TrackingState, string> = {
  READY: "listas para entregar",
  CURING: "fabricadas, pendientes de curado",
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
  if (line.balance) {
    const b = line.balance;
    const parts: [number, string, string][] = [
      [b.available, "disponible ahora", "disponibles ahora"],
      [b.retained, "fabricada, retenida", "fabricadas, retenidas"],
      [b.curing, "fabricada, en espera", "fabricadas, en espera"],
      [b.inProduction, "en fabricación", "en fabricación"],
      [b.toLaunch, "pendiente de lanzar o de material", "pendientes de lanzar o de material"],
    ];
    return parts.filter(([n]) => n > 0).map(([n, one, many]) => qty(n) + " " + (n === 1 ? one : many)).join(" · ");
  }
  return line.states
    .map((s) => {
      const label =
        s.quantity === 1
          ? descriptions[s.state].replace(/^listas /, "lista ").replace(/^fabricadas, pendientes /, "fabricada, pendiente ").replace(/^pendientes /, "pendiente ")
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


// Línea de tiempo de una línea de pedido: del pedido a la entrega, pasando por fabricación. Solo presenta lo que el Back ya calcula;
// nunca inventa fechas: lo previsto se marca como «previsto» y solo lo ocurrido como «real».
export type StepState = "done" | "current" | "todo" | "alert";
export interface TimelineSerial { code: string; note: string }
export interface TimelineStep {
  key: string
  state: StepState
  icon: string
  title: string
  details: string[]
  warnings: string[]
  date: string | null
  dateKind: "real" | "planned" | null
  tag?: string
  serials: TimelineSerial[]
  group?: string
}

const step = (partial: Partial<TimelineStep> & Pick<TimelineStep, "key" | "state" | "icon" | "title">): TimelineStep => ({
  details: [],
  warnings: [],
  date: null,
  dateKind: null,
  serials: [],
  ...partial,
});

export function dateLabel(s: TimelineStep) {
  if (!s.date) return s.dateKind === "planned" ? "Sin fecha prevista" : "Sin fecha registrada";
  return (s.dateKind === "planned" ? "Previsto " : "") + stamp(s.date);
}

function phaseStep(of: TrackingOf, p: TrackingPhase): TimelineStep {
  const base = { key: "ph" + p.pkid, title: p.sequence + " · " + p.operation, group: of.code, details: [] as string[] };
  if (p.workCenter || p.machine) base.details.push([p.workCenter, p.machine && "Máquina " + p.machine].filter(Boolean).join(" · "));
  const done = p.state === "DONE";
  if (p.reportedQuantity != null && !done)
    base.details.push(qty(p.reportedQuantity) + (p.plannedQuantity == null ? "" : " de " + qty(p.plannedQuantity)) + " registradas");
  const warnings = p.state === "BLOCKED" || p.state === "PAUSED" ? p.reasons : [];
  if (p.state === "PENDING" && p.waitsForPreviousPhase) base.details.push("Empieza cuando termine la fase anterior");
  if (done) return step({ ...base, state: "done", icon: "pi pi-check", date: p.finishedAt, dateKind: p.finishedAt ? "real" : null, tag: "Terminada" });
  if (p.state === "IN_PROGRESS")
    return step({ ...base, state: "current", icon: "pi pi-play", date: p.startedAt, dateKind: "real", tag: "En curso", warnings });
  if (p.state === "PAUSED")
    return step({ ...base, state: "current", icon: "pi pi-pause", date: p.startedAt, dateKind: p.startedAt ? "real" : null, tag: "Pausada", warnings });
  if (p.state === "BLOCKED")
    return step({ ...base, state: "alert", icon: "pi pi-lock", date: p.plannedStart, dateKind: "planned", tag: "Bloqueada", warnings });
  return step({ ...base, state: "todo", icon: "pi pi-clock", date: p.plannedStart, dateKind: "planned" });
}

export function buildTimeline(order: TrackingOrder, line: TrackingLine): TimelineStep[] {
  const steps: TimelineStep[] = [];
  const ofCodes = new Map((line.manufacturing?.orders ?? []).map((of) => [of.orderId, of.code]));
  // El origen sale del primer movimiento de la serie en Almacén; sin él, solo se conoce la OF si la reserva la nombra.
  const serialNote = (s: { orderId: number | null; origin?: { label: string } }) =>
    s.origin?.label ?? (s.orderId && ofCodes.has(s.orderId) ? "Fabricada en " + ofCodes.get(s.orderId) : "");
  steps.push(
    step({
      key: "order",
      state: "done",
      icon: "pi pi-shopping-cart",
      title: "Pedido " + order.code,
      details: [qty(line.ordered) + (line.ordered === 1 ? " unidad pedida" : " unidades pedidas")].concat(order.reference ? ["Ref. " + order.reference] : []),
      date: order.createdAt ?? null,
      dateKind: order.createdAt ? "real" : null,
    }),
  );

  if (line.service) {
    const s = line.service;
    steps.push(
      step({
        key: "service",
        state: s.registered ? "done" : "todo",
        icon: "pi pi-wrench",
        title: s.registered ? "Servicio realizado" : "Servicio pendiente",
        details: s.note ? [s.note] : [],
        date: s.performedAt,
        dateKind: s.performedAt ? "real" : null,
      }),
    );
  } else {
    const mfg = line.manufacturing;
    const toLaunch = line.states.find((x) => x.state === "PENDING_LAUNCH");
    if (toLaunch && toLaunch.quantity > 0)
      steps.push(
        step({
          key: "launch",
          state: "todo",
          icon: "pi pi-send",
          title: "Pendiente de lanzar a fabricación",
          details: [qty(toLaunch.quantity) + (toLaunch.quantity === 1 ? " unidad" : " unidades")].concat(
            mfg && mfg.requestedNotLaunched > 0 ? ["Hay solicitudes por " + qty(mfg.requestedNotLaunched) + " sin convertir en orden"] : [],
          ),
        }),
      );
    for (const of of mfg?.orders ?? []) {
      const cancelled = ["CANCELLED", "CANCELED"].includes(of.status);
      const route = routeOf(of);
      const details = ["Asignadas a esta línea: " + qty(of.assignedQuantity) + " de " + qty(of.orderQuantity)];
      if (of.sharedWithLines > 0) details.push("OF compartida con " + (of.sharedWithLines === 1 ? "otra línea" : of.sharedWithLines + " líneas más"));
      steps.push(
        step({
          key: "of" + of.orderId,
          state: cancelled ? "alert" : "done",
          icon: "pi pi-cog",
          title: "Lanzada a fabricación · " + of.code,
          details,
          tag: cancelled ? "Cancelada" : undefined,
          group: of.code,
        }),
      );
      if (cancelled) continue;
      for (const p of [...of.phases].filter((x) => x.state !== "CANCELLED").sort((a, b) => a.sequence - b.sequence)) steps.push(phaseStep(of, p));
      if (route.finished)
        steps.push(
          step({
            key: "offin" + of.orderId,
            state: "done",
            icon: "pi pi-flag",
            title: "Fabricación terminada · " + of.code,
            details: of.finishedQuantity != null ? [qty(of.finishedQuantity) + (of.finishedQuantity === 1 ? " fabricada" : " fabricadas")] : [],
            date: of.finishedAt ?? null,
            dateKind: of.finishedAt ? "real" : null,
            group: of.code,
          }),
        );
      else if (of.plannedFinish)
        steps.push(
          step({
            key: "offc" + of.orderId,
            state: of.forecast === "LATE" ? "alert" : "todo",
            icon: "pi pi-flag",
            title: "Fin de fabricación · " + of.code,
            details: of.forecast === "LATE" ? ["Termina después de la fecha comprometida"] : [],
            date: of.plannedFinish,
            dateKind: "planned",
            group: of.code,
          }),
        );
    }

    // Hecho y reservado, pero su espera obligatoria no ha acabado: no se confunde con lo que ya se puede entregar.
    const curingQty = line.states.find((x) => x.state === "CURING")?.quantity ?? 0;
    if (curingQty > 0)
      steps.push(
        step({
          key: "curing",
          state: "current",
          icon: "pi pi-hourglass",
          title: heldByCertificate(line.curing) ? "Retenido por certificados" : "Fabricado, pendiente de curado",
          details: [qty(curingQty) + (curingQty === 1 ? " unidad" : " unidades")].concat(line.curing?.availableAt ? [] : heldByCertificate(line.curing) ? [line.curing!.label] : ["La espera empieza al terminar la última fase"]),
          date: line.curing?.availableAt ?? null,
          dateKind: line.curing?.availableAt ? "planned" : null,
          tag: heldByCertificate(line.curing) ? "Falta certificado" : "Espera obligatoria",
          serials: (line.serials ?? []).filter((x) => x.state === "CURING" && x.code?.trim()).map((x) => ({ code: x.code, note: serialNote(x) })),
        }),
      );
    const ready = (line.serials ?? []).filter((x) => x.state === "READY" && x.code?.trim());
    const readyQty = line.states.find((x) => x.state === "READY")?.quantity ?? 0;
    if (ready.length || readyQty > 0) {
      const dates = ready.map((x) => x.readyAt).filter((x): x is string => !!x).sort();
      steps.push(
        step({
          key: "ready",
          state: "current",
          icon: "pi pi-box",
          title: "Listo para entregar",
          warnings: line.curing && !line.curing.mandatory ? [line.curing.label] : [],
          details: [qty(Math.max(readyQty, ready.length)) + (Math.max(readyQty, ready.length) === 1 ? " unidad" : " unidades")],
          date: dates[0] ?? null,
          dateKind: dates[0] ? "real" : null,
          serials: ready.map((x) => ({ code: x.code, note: serialNote(x) })),
        }),
      );
    }
  }

  const deliveries = line.deliveries ?? [];
  const delivered = (line.serials ?? []).filter((x) => x.state === "DELIVERED" && x.code?.trim());
  for (const d of deliveries) {
    const mine = delivered.filter((x) => x.deliveryCode === d.code);
    steps.push(
      step({
        key: "dl" + d.code,
        state: "done",
        icon: "pi pi-truck",
        title: "Entregado · Albarán " + d.code,
        details: [qty(d.quantity) + (d.quantity === 1 ? " unidad" : " unidades")],
        date: d.date,
        dateKind: d.date ? "real" : null,
        serials: mine.map((x) => ({ code: x.code, note: serialNote(x) })),
      }),
    );
  }
  if (!deliveries.length && line.delivered > 0)
    steps.push(
      step({
        key: "dl",
        state: "done",
        icon: "pi pi-truck",
        title: "Entregado",
        details: [qty(line.delivered) + " en albaranes confirmados"],
        serials: delivered.map((x) => ({ code: x.code, note: x.deliveryCode ? "Albarán " + x.deliveryCode : "" })),
      }),
    );

  if (line.pending > 0 && !line.service) {
    const warnings = line.risks.includes("PAST_DUE") ? ["Fecha comprometida vencida"] : [];
    steps.push(
      step({
        key: "pending",
        state: warnings.length ? "alert" : "todo",
        icon: "pi pi-calendar",
        title: "Pendiente de entrega",
        details: [qty(line.pending) + " por entregar"].concat(line.dispatchScheduled ? [] : ["Sin expedición programada"]),
        warnings,
        date: line.committedDate,
        dateKind: line.committedDate ? "planned" : null,
        tag: line.committedDate ? "Compromiso " + day(line.committedDate) : undefined,
      }),
    );
  } else if (line.pending > 0 && line.service && !line.service.registered)
    steps[steps.length - 1].warnings.push("Falta confirmar si se ha realizado el servicio.");
  return steps;
}
