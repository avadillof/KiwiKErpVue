/**
 * Horas de Fabricación, Almacén y Calidad. El Back las manda ya en hora de la instalación y sin zona («2026-12-26T12:39:05»), y se enseñan tal cual:
 * la hora no depende de la zona del ordenador que la mira. Si un texto trae zona («…Z», «…+01:00») es un instante y se pasa a la hora de la instalación.
 */
const PLANT = "Europe/Madrid";
const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

function format(value: string | number | null | undefined, options: Intl.DateTimeFormatOptions, empty: string): string {
  if (value === null || value === undefined || value === "" || value === "null") return empty;
  const local = LOCAL.exec(String(value));
  const moment = local
    ? new Date(Date.UTC(+local[1], +local[2] - 1, +local[3], +(local[4] ?? 0), +(local[5] ?? 0), +(local[6] ?? 0)))
    : new Date(typeof value === "string" ? value.replace(" ", "T") : value);
  if (Number.isNaN(moment.getTime())) return String(value);
  return new Intl.DateTimeFormat("es-ES", { ...options, timeZone: local ? "UTC" : PLANT }).format(moment);
}

const DAY: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" };
const HOUR: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };

/** «26/12/26, 12:39» */
export const plantShort = (value: string | number | null | undefined, empty = "—") => format(value, { dateStyle: "short", timeStyle: "short" }, empty);
/** «26/12/2026, 12:39» */
export const plantDateTime = (value: string | number | null | undefined, empty = "—") => format(value, { ...DAY, ...HOUR }, empty);
/** «26/12/2026» */
export const plantDate = (value: string | number | null | undefined, empty = "—") => format(value, DAY, empty);
/** «12:39» */
export const plantHour = (value: string | number | null | undefined, empty = "—") => format(value, HOUR, empty);
