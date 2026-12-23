// Presentación del diálogo «Liberar OF al taller»: solo muestra lo que decide el Back (reglas y cantidades son suyas).
import type { ReleaseComponent, ReleaseState } from "./releaseStage";

const num = (v: string | number | null | undefined) => Number(v) || 0;

/** Qué hay que hacer con lo que está en Almacén sin identificar. */
export const identificationLabel = (kind: string | null | undefined) => (kind === "LOT" ? "Pendiente de identificar lote" : "Pendiente de conciliar series");
const onlyIdentify = (c: ReleaseComponent) => num(c.missing) > 0 && num(c.unidentified) >= num(c.missing);

export interface ComponentRow extends ReleaseComponent { label: string; severity: "success" | "info" | "warn" | "danger"; icon: string }

/** Cada componente: falta (rojo), ya reservado (verde) o hay material libre que reservar (azul). Los que faltan salen primero. */
export function componentRows(components: ReleaseComponent[]): ComponentRow[] {
  const rows = (components ?? []).map((c): ComponentRow => {
    // Lo que cubre una OF hija se fabrica, no se compra: espera a que la hija termine.
    if (num(c.missing) > 0 && c.childOrderCode) return { ...c, label: `Se fabrica · ${c.childOrderCode}`, severity: "warn", icon: "pi pi-cog" };
    // Está en Almacén sin número de serie o lote: no hay que comprarlo.
    if (onlyIdentify(c)) return { ...c, label: identificationLabel(c.identification), severity: "warn", icon: "pi pi-barcode" };
    // Pedido a proveedor pero sin recibir: no es stock todavía, pero no hay nada más que pedir.
    if (num(c.missing) > 0 && num(c.onOrder) >= num(c.missing)) return { ...c, label: "Pedido · por recibir", severity: "info", icon: "pi pi-truck" };
    if (num(c.missing) > 0 && num(c.onOrder) > 0) return { ...c, label: "Pedido parcial", severity: "warn", icon: "pi pi-truck" };
    if (num(c.missing) > 0) return { ...c, label: "Falta", severity: "danger", icon: "pi pi-times-circle" };
    if (num(c.reserved) >= num(c.needed)) return { ...c, label: "Reservado", severity: "success", icon: "pi pi-check-circle" };
    return { ...c, label: "Hay material", severity: "info", icon: "pi pi-box" };
  });
  const rank = { danger: 0, warn: 1, info: 2, success: 3 } as const;
  return rows.sort((a, b) => rank[a.severity] - rank[b.severity] || a.code.localeCompare(b.code));
}

export interface Verdict { severity: "success" | "warn" | "info" | "error"; icon: string; title: string; text: string }

/** Veredicto en una frase para quien tiene que decidir: ¿se puede liberar ahora y qué pasará al pulsar? */
export function releaseVerdict(state: ReleaseState | null): Verdict {
  if (!state) return { severity: "info", icon: "pi pi-info-circle", title: "", text: "" };
  const comps = state.components ?? [];
  const missing = comps.filter((c) => num(c.missing) > 0);
  if (state.status !== "CONFIRMED") {
    return { severity: "info", icon: "pi pi-info-circle", title: "Esta OF no se puede liberar", text: "Solo se liberan las OF confirmadas." };
  }
  if (state.released && !state.startBlock) {
    return { severity: "success", icon: "pi pi-check-circle", title: "La OF ya está liberada", text: "Tiene todo su material reservado. No hay nada que hacer." };
  }
  if (state.released && state.startBlock) {
    return state.canRelease
      ? { severity: "warn", icon: "pi pi-exclamation-triangle", title: "Está liberada pero ha perdido reservas", text: "Hay material libre para volver a reservarlo. Al pulsar «Reponer reservas» se repone y la OT podrá empezar." }
      : { severity: "error", icon: "pi pi-times-circle", title: "Está liberada pero ha perdido reservas y falta material", text: `Faltan ${missing.length} ${missing.length === 1 ? "componente" : "componentes"} por cubrir.` };
  }
  if (state.canRelease) {
    const toReserve = comps.filter((c) => num(c.reserved) < num(c.needed)).length;
    return {
      severity: "success", icon: "pi pi-check-circle", title: "Hay material para liberar",
      text: toReserve ? `Al pulsar «Reservar y liberar» se reservan ${toReserve} ${toReserve === 1 ? "componente" : "componentes"} para esta OF y queda liberada. No se inicia nada.` : "Todo el material ya está reservado: solo falta liberarla.",
    };
  }
  const buy = missing.filter((c) => !c.childOrderCode && !onlyIdentify(c));
  const identify = missing.filter((c) => !c.childOrderCode && onlyIdentify(c));
  if (identify.length && !buy.length) {
    return {
      severity: "warn", icon: "pi pi-barcode", title: `No se puede liberar todavía: ${identify.length} ${identify.length === 1 ? "componente está" : "componentes están"} en Almacén sin identificar`,
      text: "No es una falta de compra. Identifica en Almacén las unidades que ya existen y vuelve aquí para reservar y liberar." + (identify.length < missing.length ? " El resto se fabrica en OF hijas." : ""),
    };
  }
  if (missing.length && !buy.length) {
    return {
      severity: "warn", icon: "pi pi-cog", title: `No se puede liberar todavía: ${missing.length} ${missing.length === 1 ? "componente se fabrica" : "componentes se fabrican"} en OF hijas`,
      text: "No hay nada que comprar. La OF se podrá liberar cuando terminen las OF hijas y su producto quede reservado.",
    };
  }
  if (buy.length && buy.every((c) => num(c.onOrder) >= num(c.missing))) {
    return {
      severity: "info", icon: "pi pi-truck", title: `No se puede liberar todavía: ${buy.length} ${buy.length === 1 ? "componente está pedido" : "componentes están pedidos"} y sin recibir`,
      text: "No hay nada más que pedir. Cuando recibas las compras, vuelve aquí y pulsa «Reservar y liberar»: recibir no reserva ni libera solo.",
    };
  }
  return {
    severity: "warn", icon: "pi pi-exclamation-triangle", title: `No se puede liberar: faltan ${missing.length} de ${comps.length} componentes`,
    text: state.canReserve ? "Puedes reservar lo que hay disponible, pero la OF no se libera hasta que esté todo cubierto." : "No hay material libre que reservar ahora mismo.",
  };
}
