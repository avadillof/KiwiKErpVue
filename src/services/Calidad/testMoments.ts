import type { Measure, OrderControl, Point, Requirement, Result, TestConfig } from "./qualityControlsApi";

/** Ensayos que se anotan por momentos. En qué orden van y si el resultado vale lo decide el Back; aquí se ayuda a configurarlos y a anotarlos. */
export type Moment = "START" | "DURING" | "END";
export type Condition = { position?: number; kind: "DROP" | "WAIT"; /** Medidas entre las que se calcula la caída, por su posición desde 1. */ from: number | null; to: number | null; limit: number | null };
export const MOMENT: { value: Moment; label: string }[] = [{ value: "START", label: "Al empezar" }, { value: "DURING", label: "Durante" }, { value: "END", label: "Al terminar" }];
export const momentLabel = (m: string | null | undefined) => MOMENT.find((x) => x.value === m)?.label ?? "";
const rank = (m: Moment | null | undefined) => MOMENT.findIndex((x) => x.value === m);

type Timed = { points: Pick<Point, "moment">[]; instruments: Pick<Requirement, "moment">[]; evidences: Pick<Requirement, "moment">[] };
export const byMoments = (c: Timed) => [...c.points, ...c.instruments, ...c.evidences].some((x) => x.moment);
/** Los momentos que tiene, en orden. */
export const momentsOf = (c: Timed) => MOMENT.filter((m) => [...c.points, ...c.evidences].some((x) => x.moment === m.value));

/** Pasa un ensayo a hacerse por momentos, o de una vez. Al repartirlo propone la primera medida al empezar y la última al terminar. */
export function setMoments(c: TestConfig, on: boolean) {
  c.points.forEach((p, i) => (p.moment = !on ? null : i === 0 ? "START" : i === c.points.length - 1 ? "END" : "DURING"));
  [...c.instruments, ...c.evidences].forEach((r) => (r.moment = on ? "START" : null));
  c.conditions = [];
  if (on) c.needsFile = c.needsInstrument = false;
}
/** Quita una medida y deja las condiciones apuntando a las mismas de antes. La que dependía de ella desaparece. */
export function removePoint(c: TestConfig, index: number) {
  const gone = index + 1, moved = (n: number | null) => (n != null && n > gone ? n - 1 : n);
  c.points.splice(index, 1);
  c.conditions = c.conditions.filter((k) => k.kind === "WAIT" || (k.from !== gone && k.to !== gone)).map((k) => ({ ...k, from: moved(k.from), to: moved(k.to) }));
}
/** Lo que falta para que un ensayo por momentos se pueda guardar, o vacío. */
export function momentsProblem(c: TestConfig) {
  if (!byMoments(c)) return "";
  const all = [...c.points, ...c.instruments, ...c.evidences];
  if (all.some((x) => !x.moment)) return "Indica en qué momento va cada cosa.";
  if (new Set(all.map((x) => x.moment)).size < 2) return "Reparte el ensayo en al menos dos momentos.";
  const empty = MOMENT.find((m) => all.some((x) => x.moment === m.value) && !c.points.some((p) => p.moment === m.value) && !c.evidences.some((e) => e.moment === m.value && e.required));
  if (empty) return `En «${empty.label}» no hay ninguna medida ni evidencia obligatoria.`;
  for (const k of c.conditions) {
    if (k.limit == null || (k.kind === "DROP" && (!k.from || !k.to))) return "Completa las condiciones entre lecturas.";
    if (k.kind === "WAIT" && !(c.points.some((p) => p.moment === "START") && c.points.some((p) => p.moment === "END"))) return "El tiempo mínimo se cuenta entre una medida al empezar y otra al terminar.";
    if (k.kind === "DROP") {
      const a = c.points[k.from! - 1], b = c.points[k.to! - 1];
      if (a === b || rank(a.moment) > rank(b.moment)) return `La caída va de una lectura a otra posterior: revisa «${a.name}» y «${b.name}».`;
      if ((a.unit ?? "").trim() !== (b.unit ?? "").trim()) return `«${a.name}» y «${b.name}» tienen que usar la misma unidad.`;
    }
  }
  return "";
}

/** Lo que se pide ahora: las medidas sin anotar del momento, sus instrumentos y sus evidencias. */
export function asked(c: OrderControl, moment: Moment, running?: Result) {
  const done = new Set(running?.values.map((v) => v.position)), ids = new Set(running?.moments.filter((m) => m.moment === moment).map((m) => m.id));
  const given = new Set(running?.files.filter((f) => f.momentId != null && ids.has(f.momentId)).map((f) => f.evidence));
  return { points: c.points.filter((p) => p.moment === moment && !done.has(p.position)), instruments: c.instruments.filter((i) => i.moment === moment), evidences: c.evidences.filter((e) => e.moment === moment && !given.has(e.name)) };
}
export const blankMeasure = (): Measure => ({ number: null, check: null, text: null });
/** Si se ha escrito algo, aunque esté a medias. */
export const touched = (v: Measure) => v.number != null || v.check != null || !!v.text?.trim();
const free = (p: Pick<Point, "kind" | "min" | "max">) => p.kind === "NUMBER" && p.min == null && p.max == null;
export const lacks = (p: Pick<Point, "kind" | "min" | "max">, v: Measure) => (p.kind === "TEXT" ? !v.text?.trim() : (p.kind === "NUMBER" && v.number == null) || ((p.kind === "CHECK" || free(p)) && v.check == null));
/** Fuera de lo exigido. Solo sirve para avisar antes de guardar: quien decide es el Back. */
export const fails = (p: Pick<Point, "kind" | "min" | "max">, v: Measure) =>
  p.kind === "CHECK" || free(p) ? v.check === false : p.kind === "NUMBER" && v.number != null && ((p.min != null && v.number < Number(p.min)) || (p.max != null && v.number > Number(p.max)));
/** «Quedan 12 min», «Quedan 40 s». */
export const waitText = (seconds: number) => (seconds >= 60 ? `${Math.ceil(seconds / 60)} min` : `${Math.max(0, Math.ceil(seconds))} s`);
const plain = (v: number | string) => Number(v).toLocaleString("es-ES", { maximumFractionDigits: 6 });
/** «Caída máxima de Presión inicial a Presión final: 0,5 bar». */
export function conditionText(k: Condition, points: Pick<Point, "name" | "unit" | "position">[]) {
  if (k.kind === "WAIT") return `Tiempo mínimo entre el inicio y el final: ${plain(k.limit ?? 0)} min`;
  const at = (n: number | null) => points.find((p, i) => (p.position ?? i + 1) === n);
  return `Caída máxima de «${at(k.from)?.name}» a «${at(k.to)?.name}»: ${plain(k.limit ?? 0)}${at(k.from)?.unit ? ` ${at(k.from)!.unit}` : ""}`;
}
