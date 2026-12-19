// Cuántos días después de su día reservado está colocada una OT en el Secuenciador (0 si cae ese día, antes o no hay dato).
const dayOf = (value: string) => value.substring(0, 10)

export function reservationDelayDays(reservedDay: string | null | undefined, start: string | null | undefined): number {
  if (!reservedDay || !start) return 0
  const reserved = dayOf(reservedDay)
  const placed = dayOf(start)
  if (placed <= reserved) return 0
  return Math.round((Date.UTC(+placed.slice(0, 4), +placed.slice(5, 7) - 1, +placed.slice(8, 10)) - Date.UTC(+reserved.slice(0, 4), +reserved.slice(5, 7) - 1, +reserved.slice(8, 10))) / 86400000)
}
