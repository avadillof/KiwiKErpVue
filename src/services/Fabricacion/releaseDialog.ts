// Presentación del diálogo «Liberar OF al taller»: solo muestra lo que decide el Back (reglas y cantidades son suyas).
import type { ReleaseComponent, ReleaseState } from "./releaseStage";

const num = (v: string | number | null | undefined) => Number(v) || 0;

export interface ComponentRow extends ReleaseComponent { label: string; severity: "success" | "info" | "danger"; icon: string }

/** Cada componente: falta (rojo), ya reservado (verde) o hay material libre que reservar (azul). Los que faltan salen primero. */
export function componentRows(components: ReleaseComponent[]): ComponentRow[] {
  const rows = (components ?? []).map((c): ComponentRow => {
    if (num(c.missing) > 0) return { ...c, label: "Falta", severity: "danger", icon: "pi pi-times-circle" };
    if (num(c.reserved) >= num(c.needed)) return { ...c, label: "Reservado", severity: "success", icon: "pi pi-check-circle" };
    return { ...c, label: "Hay material", severity: "info", icon: "pi pi-box" };
  });
  const rank = { danger: 0, info: 1, success: 2 } as const;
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
  return {
    severity: "warn", icon: "pi pi-exclamation-triangle", title: `No se puede liberar: faltan ${missing.length} de ${comps.length} componentes`,
    text: state.canReserve ? "Puedes reservar lo que hay disponible, pero la OF no se libera hasta que esté todo cubierto." : "No hay material libre que reservar ahora mismo.",
  };
}
