/** Encuadre del Secuenciador. Todo en horas desde las 00:00 del primer día que se ve. */
export type HourRange = { from: number; to: number };

/** Añade un pequeño margen y no baja de una hora, para que una fase suelta no ocupe toda la pantalla. */
function frame(spans: HourRange[], limit: HourRange): HourRange {
  const from = Math.max(limit.from, Math.min(...spans.map((s) => s.from)));
  const to = Math.min(limit.to, Math.max(...spans.map((s) => s.to)));
  const margin = Math.max((to - from) * 0.02, (1 - (to - from)) / 2);
  return { from: Math.max(0, from - margin), to: to + margin };
}

/**
 * `day`: horas con trabajo del primer día con fases entre los que se están viendo (si no hay ninguno a la vista, del primero con fases).
 * `all`: de la primera a la última fase del periodo. `null` si en el periodo no hay ninguna.
 */
export function workFrames(spans: HourRange[], view: HourRange, hours: number): { day: HourRange; all: HourRange } | null {
  const inside = spans.filter((s) => s.from < hours && s.to > 0 && s.to > s.from);
  if (!inside.length) return null;
  const seen = inside.filter((s) => s.from < view.to && s.to > view.from);
  const first = Math.max(view.from, 0, Math.min(...(seen.length ? seen : inside).map((s) => s.from)));
  const start = Math.floor((seen.length ? first : Math.max(0, Math.min(...inside.map((s) => s.from)))) / 24) * 24;
  const day = { from: start, to: start + 24 };
  return { day: frame(inside.filter((s) => s.from < day.to && s.to > day.from), day), all: frame(inside, { from: 0, to: hours }) };
}
