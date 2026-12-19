// Qué implica para el resto de fases lo que se reserva en una fase. Solo informa a partir del fin estimado que calcula el Back.

export interface PhaseDay {
  sequence: number
  phaseCode: string
  day: string | null // yyyy-mm-dd reservado
  estimatedEnd: string | null // yyyy-mm-dd
  predecessors: number[]
}

const show = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4)

/** Avisos entre fases: una fase que empieza antes de que acabe su previa, y fases finales que acabarían después del objetivo de la OF. */
export function impacts(phases: PhaseDay[], target: string | null): string[] {
  const bySequence = new Map(phases.map((p) => [p.sequence, p]))
  const isPredecessor = new Set<number>()
  for (const p of phases) for (const q of p.predecessors) isPredecessor.add(q)
  const out: string[] = []
  for (const p of phases) {
    if (!p.day) continue
    for (const q of p.predecessors) {
      const before = bySequence.get(q)
      if (before?.estimatedEnd && p.day < before.estimatedEnd) {
        out.push(`La fase ${p.sequence} · ${p.phaseCode} empieza el ${show(p.day)}, pero la fase ${before.sequence} · ${before.phaseCode} no acabaría hasta el ${show(before.estimatedEnd)}.`)
      }
    }
  }
  if (target) {
    for (const p of phases) {
      if (!isPredecessor.has(p.sequence) && p.estimatedEnd && p.estimatedEnd > target) {
        out.push(`La fase ${p.sequence} · ${p.phaseCode} acabaría hacia el ${show(p.estimatedEnd)}, después de la fecha objetivo de la OF (${show(target)}).`)
      }
    }
  }
  return out
}
