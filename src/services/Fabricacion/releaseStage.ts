/**
 * Fase de reserva y liberación de una OF confirmada, a partir de lo que devuelve el Back (`/WebGetManufacturingOrderRelease/{id}`).
 * Solo presenta: las reglas y las cantidades son del Back. Cantidades en unidad de reserva (piezas en los artículos con serie).
 */
/** Qué retiene unas existencias que ya están en Almacén. MISSING: no ha llegado su certificado. TO_VALIDATE: ha llegado y falta validarlo. */
export type CertificateHold = {
  reason: "MISSING" | "TO_VALIDATE" | "REJECTED" | "REVOKED" | "NONCONFORMING" | "INCIDENT" | "QUALITY"; quantity: string | number;
  type?: string; document?: string; lot?: string | null; supplier?: string | null; needId?: number; certificateId?: number; text?: string;
};
export type ReleaseComponent = {
  /** OF hija que fabrica este componente (null si es material de stock o de compra). */
  childOrderCode?: string | null;
  childOrderStatus?: string | null;
  /** Parte de las existencias es producto recién fabricado en espera obligatoria: desde cuándo se podrá usar. */
  curing?: string | null;
  /** Hay existencias, pero parte está retenida por certificados: cuánto y por qué. */
  certificate?: string | null;
  /** Lo mismo, dato a dato. Un Back anterior no lo envía. */
  certificateHolds?: CertificateHold[];
  productId: number;
  code: string;
  needed: string | number;
  reserved: string | number;
  free: string | number;
  canReserveNow: string | number;
  missing: string | number;
  /** Parte de lo que falta que ya está en Almacén, pero sin número de serie o lote: se concilia, no se compra. */
  unidentified?: string | number;
  identification?: "SERIAL" | "LOT" | null;
  /** Ramas de la OF de las que sale lo pendiente; vacío si es una sola. */
  branches?: { via: string | null; quantity: string | number; sequence: number | null }[];
  /** Pedido a proveedores y pendiente de recibir. Solo informa: no cuenta como material para reservar ni liberar. */
  onOrder?: string | number;
};

export type ReleaseState = {
  orderId: number;
  orderCode: string;
  status: string;
  releaseRequired: boolean;
  released: boolean;
  releasedAt: string | null;
  releasedBy: string | null;
  canReserve: boolean;
  canRelease: boolean;
  startable: boolean;
  startBlock: string | null;
  components: ReleaseComponent[];
};

export type ReleaseStage = "PENDING_MATERIAL" | "AVAILABLE" | "RESERVED" | "RELEASED";

export const RELEASE_STAGE_META: Record<ReleaseStage, { label: string; severity: "danger" | "warn" | "info" | "success"; hint: string }> = {
  PENDING_MATERIAL: { label: "Pendiente de material", severity: "danger", hint: "Falta material físico que reservar. Una compra prevista o una OF hija sin terminar no cuentan." },
  AVAILABLE: { label: "Disponible, sin reservar", severity: "warn", hint: "Hay material libre para todo lo que falta, pero aún no está reservado para esta OF." },
  RESERVED: { label: "Reservada, sin liberar", severity: "info", hint: "Todo el material está reservado para esta OF. Falta liberarla al taller." },
  RELEASED: { label: "Liberada al taller", severity: "success", hint: "La OF está liberada y con su material reservado." },
};

const num = (value: string | number | null | undefined) => Number(value) || 0;

/** Fase de la OF: liberada; reservada sin liberar; disponible sin reservar; o pendiente de material (falta algo físico). */
export function releaseStage(state: Pick<ReleaseState, "released" | "components">): ReleaseStage {
  if (state.released) return "RELEASED";
  const components = state.components ?? [];
  if (components.every((c) => num(c.reserved) >= num(c.needed))) return "RESERVED";
  if (components.some((c) => num(c.missing) > 0)) return "PENDING_MATERIAL";
  return "AVAILABLE";
}

/** Aviso cuando una OF liberada ya no se puede iniciar (por ejemplo, perdió una reserva); nulo si no hay nada que avisar. */
export function lostReservation(state: Pick<ReleaseState, "released" | "releaseRequired" | "startBlock">): string | null {
  return state.released && state.releaseRequired && state.startBlock ? state.startBlock : null;
}

/** Una OT bloqueada solo por la liberación: el motivo va destacado y no se repite en la lista de bloqueos. */
export function otherBlockReasons(reasons: string[] | undefined, releaseReason: string | null | undefined): string[] {
  return (reasons ?? []).filter((r) => !releaseReason || r !== releaseReason);
}
