// Tipos del «Seguimiento» de pedidos de cliente (solo lectura). Los calcula el Back; aquí solo se muestran.
export interface TrackingCustomer { entityId: number; name: string; orders: number; openOrders: number }

export type TrackingState = 'READY' | 'CURING' | 'IN_PRODUCTION' | 'PENDING_LAUNCH' | 'PENDING_PURCHASE' | 'PENDING_RECEIPT' | 'PENDING_RESERVE' | 'SERVICE_PENDING'
/** Espera (secado, curado…) de lo ya fabricado. Si no es obligatoria solo se avisa. */
export interface TrackingCuring { mandatory: boolean; availableAt: string | null; label: string }
export type TrackingRisk = 'PAST_DUE' | 'MFG_LATE' | 'NO_FORECAST' | 'BLOCKED'
export type PhaseState = 'DONE' | 'IN_PROGRESS' | 'PAUSED' | 'BLOCKED' | 'PENDING' | 'CANCELLED'

export interface TrackingPhase {
  pkid: number; code: string; sequence: number; operation: string; workCenter: string | null
  state: PhaseState; reasons: string[]; waitsForPreviousPhase: boolean
  plannedStart: string | null; plannedEnd: string | null; machine: string | null
  startedAt: string | null; finishedAt: string | null; deliversOutput: boolean
  reportedQuantity: number | null; plannedQuantity: number | null
}

export interface TrackingOf {
  orderId: number; code: string; status: string; assignedQuantity: number; orderQuantity: number
  sharedWithLines: number; producedForLine: number; finishedQuantity: number | null; scrappedQuantity?: number
  phases: TrackingPhase[]
  phaseSummary: { done: number; inProgress: number; paused: number; blocked: number; pending: number }
  plannedFinish: string | null; forecast: string; forecastNote?: string
  /** Cuándo se terminó de verdad; solo en una OF terminada. */
  finishedAt?: string | null
}

export interface TrackingSerial {
  code: string
  state: 'READY' | 'CURING' | 'DELIVERED'
  curing?: TrackingCuring | null
  orderId: number | null
  deliveryCode: string | null
  readyAt?: string | null
  origin?: { kind: 'MANUFACTURING' | 'PURCHASE' | 'STOCK' | 'UNKNOWN'; label: string }
  deliveredAt?: string | null
}

/** Cuentas de una línea con las existencias de ahora. available + retained + curing + inProduction + toLaunch = lo pendiente; el resto informa y no se suma. */
export interface TrackingBalance {
  /** Fabricado para la línea. Es historia: no baja al entregar ni al anular. */
  made: number
  available: number; retained: number; curing: number; inProduction: number; toLaunch: number
  reserved: number; reservedByOthers: number
  retainedReason: string | null; curingLabel: string | null
  /** Lo que el MRP propone fabricar para la línea; null si no entra en su cálculo. */
  mrpMissing: number | null
}

export interface TrackingDelivery { code: string; date: string | null; quantity: number }

export interface TrackingLine {
  serials?: TrackingSerial[]
  deliveries?: TrackingDelivery[]
  lineId: number; productCode: string; productName: string
  ordered: number; canceled: number; delivered: number; pending: number
  deliveredStoredInLine: number; deliveredMismatch: boolean
  committedDate: string | null; committedSource: 'LINE' | 'ORDER' | null
  states: { state: TrackingState; quantity: number }[]
  curing?: TrackingCuring
  balance?: TrackingBalance
  draftDeliveries: string[]
  draftDeliveryRows?: TrackingDelivery[]
  service?: { registered: boolean; performedQuantity: number; performedAt: string | null; note: string | null }
  purchase?: { linked: boolean; note: string }
  manufacturing: { orders: TrackingOf[]; requestedNotLaunched: number } | null
  forecast: string | null; plannedFinish: string | null
  dispatchScheduled: boolean; dispatchNote: string
  risks: TrackingRisk[]
}

export interface TrackingOrder {
  orderId: number; code: string; state: string; reference: string | null; committedDate: string | null; createdAt?: string | null
  lines: TrackingLine[]
  ordered: number; delivered: number; pending: number; ready: number
  risks: TrackingRisk[]; atRisk: boolean; hasReady: boolean; allDelivered: boolean
  forecastFinish: string | null; forecastMissing: boolean
}

export interface TrackingResult {
  entityId: number; today: string; truncated?: number
  planAvailable: boolean; planNote: string | null
  orders: TrackingOrder[]
}

export const stateMeta: Record<TrackingState, { label: string; icon: string; color: string }> = {
  READY: { label: 'Listo para entregar', icon: 'pi pi-box', color: '#16a34a' },
  CURING: { label: 'Fabricado, pendiente de curado', icon: 'pi pi-hourglass', color: '#b45309' },
  IN_PRODUCTION: { label: 'En fabricación', icon: 'pi pi-cog', color: '#2563eb' },
  PENDING_LAUNCH: { label: 'Pendiente de lanzar a fabricación', icon: 'pi pi-send', color: '#d97706' },
  PENDING_PURCHASE: { label: 'Pendiente de compra', icon: 'pi pi-shopping-bag', color: '#9333ea' },
  PENDING_RECEIPT: { label: 'Pendiente de recepción', icon: 'pi pi-download', color: '#7c3aed' },
  PENDING_RESERVE: { label: 'Pendiente de reserva', icon: 'pi pi-bookmark', color: '#64748b' },
  SERVICE_PENDING: { label: 'Servicio pendiente', icon: 'pi pi-wrench', color: '#0891b2' }
}

export const riskLabel: Record<TrackingRisk, string> = {
  PAST_DUE: 'Fecha comprometida vencida',
  MFG_LATE: 'Fabricación termina después de la fecha comprometida',
  NO_FORECAST: 'Sin previsión de fabricación',
  BLOCKED: 'Fase bloqueada'
}

export const phaseMeta: Record<PhaseState, { label: string; icon: string; color: string; severity: string }> = {
  DONE: { label: 'Terminada', icon: 'pi pi-check', color: '#16a34a', severity: 'success' },
  IN_PROGRESS: { label: 'En curso', icon: 'pi pi-play', color: '#2563eb', severity: 'info' },
  PAUSED: { label: 'Pausada', icon: 'pi pi-pause', color: '#d97706', severity: 'warn' },
  BLOCKED: { label: 'Bloqueada', icon: 'pi pi-lock', color: '#dc2626', severity: 'danger' },
  PENDING: { label: 'Pendiente', icon: 'pi pi-clock', color: '#94a3b8', severity: 'secondary' },
  CANCELLED: { label: 'Cancelada', icon: 'pi pi-times', color: '#94a3b8', severity: 'secondary' }
}
