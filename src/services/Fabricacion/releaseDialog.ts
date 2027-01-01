// Presentación del diálogo «Liberar OF al taller»: solo muestra lo que decide el Back (reglas y cantidades son suyas).
import type { CertificateHold, ReleaseComponent, ReleaseState } from "./releaseStage";

const num = (v: string | number | null | undefined) => Number(v) || 0;

/** Qué hay que hacer con lo que está en Almacén sin identificar. */
export const identificationLabel = (kind: string | null | undefined) => (kind === "LOT" ? "Pendiente de identificar lote" : "Pendiente de conciliar series");
const onlyIdentify = (c: ReleaseComponent) => num(c.missing) > 0 && num(c.unidentified) >= num(c.missing);

/** Está en Almacén y lo único que lo impide es Calidad: no hay que comprarlo. */
const retained = (c: ReleaseComponent) => !!c.certificate && !c.childOrderCode;
/** Lo que más urge resolver, primero. */
const ORDER: CertificateHold["reason"][] = ["MISSING", "TO_VALIDATE", "REVOKED", "REJECTED", "NONCONFORMING", "INCIDENT", "QUALITY"];
export const HOLD_LABEL: Record<CertificateHold["reason"], string> = {
  MISSING: "Falta el certificado", TO_VALIDATE: "Certificado sin validar", REVOKED: "Certificado revocado", REJECTED: "Certificado rechazado", NONCONFORMING: "Material no conforme", INCIDENT: "Retenido por una incidencia", QUALITY: "Retenido por Calidad",
};
const mainReason = (list: ReleaseComponent[]) => ORDER.find((r) => list.some((c) => c.certificateHolds?.some((h) => h.reason === r)));
export type HoldRow = CertificateHold & { key: string; code: string };
/** Cada retención de los materiales de la OF, con el componente al que afecta. */
export const holdRows = (components: ReleaseComponent[]): HoldRow[] =>
  (components ?? []).filter(retained).flatMap((c) => (c.certificateHolds ?? []).map((h, i) => ({ ...h, code: c.code, key: `${c.productId}-${i}` }))).sort((a, b) => ORDER.indexOf(a.reason) - ORDER.indexOf(b.reason));

export interface ComponentRow extends ReleaseComponent { label: string; severity: "success" | "info" | "warn" | "danger"; icon: string }

/** Cada componente: falta (rojo), ya reservado (verde) o hay material libre que reservar (azul). Los que faltan salen primero. */
export function componentRows(components: ReleaseComponent[]): ComponentRow[] {
  const rows = (components ?? []).map((c): ComponentRow => {
    // Lo que cubre una OF hija se fabrica, no se compra: espera a que la hija termine.
    if (num(c.missing) > 0 && c.childOrderCode) return { ...c, label: `Se fabrica · ${c.childOrderCode}`, severity: "warn", icon: "pi pi-cog" };
    // Está en Almacén, pero Calidad no deja usarlo todavía.
    if (retained(c)) { const why = mainReason([c]); return { ...c, label: why ? HOLD_LABEL[why] : "Retenido por certificados", severity: "warn", icon: "pi pi-lock" }; }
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

/** No queda nada que reservar: lo que falta es liberarla, o que Calidad suelte algo de lo ya reservado. */
export const allReserved = (state: ReleaseState) => !!state.components?.length && state.components.every((c) => num(c.reserved) >= num(c.needed));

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
      severity: "success", icon: "pi pi-check-circle", title: toReserve ? "Hay material para liberar" : "Todo el material está reservado",
      text: toReserve ? `Al pulsar «Reservar y liberar» se reservan ${toReserve} ${toReserve === 1 ? "componente" : "componentes"} para esta OF y queda liberada. No se inicia nada.` : "Solo falta liberar la OF. No se inicia nada.",
    };
  }
  const held = comps.filter(retained);
  const buy = missing.filter((c) => !c.childOrderCode && !onlyIdentify(c) && !retained(c));
  if (held.length && !buy.length) {
    const why = mainReason(held), many = held.length > 1, which = many ? `${held.length} componentes` : held[0]!.code;
    const [title, next] = why === "MISSING" ? [`falta el certificado de ${which}`, "Registra su certificado y, cuando Calidad lo valide, vuelve aquí para reservar y liberar."]
      : why === "TO_VALIDATE" ? [`el certificado de ${which} está sin validar`, "Cuando Calidad lo valide, vuelve aquí para reservar y liberar."]
      : why === "REVOKED" || why === "REJECTED" ? [`el certificado de ${which} no vale`, "Hace falta otro certificado que lo sustituya, o que Calidad decida qué se hace con el material."]
      : [`Calidad retiene ${which}`, "Cuando Calidad lo resuelva, vuelve aquí para reservar y liberar."];
    const rest = missing.some((c) => !retained(c)) ? " Quedan otros componentes por cubrir: míralos en la tabla." : "";
    // Ya reservado: se dice, para que nadie vuelva a intentar reservarlo.
    return allReserved(state)
      ? { severity: "warn", icon: "pi pi-lock", title: `Todo está reservado, pero ${title}`, text: next.replace("para reservar y liberar", "para liberar la OF") }
      : { severity: "warn", icon: "pi pi-lock", title: `No se puede liberar todavía: ${title}`, text: `El material ya está en Almacén: no hay que comprarlo. ${next}${rest}` };
  }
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
    text: (held.length ? "Lo retenido ya está en Almacén: no hay que comprarlo. " : "") + (state.canReserve ? "Puedes reservar lo que hay disponible, pero la OF no se libera hasta que esté todo cubierto." : "No hay material libre que reservar ahora mismo."),
  };
}
