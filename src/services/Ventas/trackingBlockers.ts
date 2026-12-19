// Resume los motivos de bloqueo de las fases de una OF para mostrarlos una sola vez (el Back repite el mismo texto largo en cada fase).
// Solo agrupa y reformula lo que el Back ya dice; no decide nada.

export interface MissingComponent { code: string; missing: number; of: number | null }

export interface BlockerSummary {
  /** La OF aún no está liberada al taller (falta material reservado). */
  notReleased: boolean
  /** Componentes que faltan, sin repetir. */
  missing: MissingComponent[]
  /** Fases u OF hijas que hay que terminar antes. */
  waitsFor: string[]
  /** Otros motivos tal como los da el Back, sin repetir. */
  other: string[]
}

const num = (value: string) => Number(value.replace(",", "."))
const PAIR = /([A-Z0-9][A-Z0-9._-]*[A-Z0-9]):\s*faltan?\s+([\d.,]+)\s+de\s+([\d.,]+)/g
const AVAILABILITY = /^Disponibilidad completa:\s*falta\s+(\S+)\s*\(faltan?\s+([\d.,]+)\s+de\s+([\d.,]+)\)/i
const PHASE_WAIT = /\((\d+)\)\s+sigue pendiente de finalizar/i
const CHILD_WAIT = /OF hija\s+(\S+)(?:\s+\(([^)]*)\))?\s+sigue pendiente de terminar/i

export function summarizeBlockers(reasonsByPhase: string[][]): BlockerSummary {
  const out: BlockerSummary = { notReleased: false, missing: [], waitsFor: [], other: [] }
  const missing = new Map<string, MissingComponent>()
  const add = (code: string, miss: string, total: string) => {
    if (!missing.has(code)) missing.set(code, { code, missing: num(miss), of: num(total) })
  }
  const waits = new Set<string>()
  const other = new Set<string>()
  for (const reasons of reasonsByPhase) {
    for (const reason of reasons) {
      const text = reason.trim()
      if (!text) continue
      if (/no está liberada al taller/i.test(text)) {
        out.notReleased = true
        for (const m of text.matchAll(PAIR)) add(m[1], m[2], m[3])
        continue
      }
      const a = text.match(AVAILABILITY)
      if (a) {
        add(a[1], a[2], a[3])
        continue
      }
      const p = text.match(PHASE_WAIT)
      if (p) {
        waits.add("la fase " + p[1])
        continue
      }
      const c = text.match(CHILD_WAIT)
      if (c) {
        waits.add("la OF hija " + c[1] + (c[2] ? " (" + c[2] + ")" : ""))
        continue
      }
      other.add(text)
    }
  }
  out.missing = [...missing.values()]
  out.waitsFor = [...waits]
  out.other = [...other]
  return out
}
