/**
 * Importador de ingeniería: columnas, lectura del Excel e informe de incidencias. Solo lee y presenta; las reglas y el resultado de cada fila son del Back.
 */
import type { WorkBook, CellObject } from "xlsx";

type Xlsx = typeof import("xlsx");
type Column = { key: string; label: string; aliases?: string[]; required?: boolean; number?: boolean; help: string };
export type SheetDefinition = { name: string; columns: Column[] };
export type InputRow = { row: number; data: Record<string, string>; issues: string[] };
export type ReviewStatus = "CREATE" | "UPDATE" | "REUSE" | "CONFLICT" | "ERROR" | "SKIP";
/** Lo que hay en KiwiKERP u origen frente a lo que propone el archivo: clase, estrategia, orden de fases o secuencia. */
export type ArticleChange = { field: string; before: string; after: string; conflict?: boolean };
export type ReviewRow = { id: string; sheet: string; row: number; key: string; label: string; status: ReviewStatus; issues: string[]; notes: string[]; changes?: ArticleChange[]; canKeep: boolean; kept: boolean; canRevise?: boolean; revised?: boolean };
export type SheetSummary = { name: string; total: number; create: number; update: number; reuse: number; conflict: number; error: number; skip?: number; notes: number };
export type Created = { centers: number; phases: number; routes: number; operations: number; boms: number; lines: number; links: number; articles: number };
export type EngineeringReview = { rows: ReviewRow[]; sheets: SheetSummary[]; blocked: boolean; nothingToCreate: boolean; fingerprint: string; imported: boolean; created: Created };
export type ReadResult = { sheets: Record<string, InputRow[]>; found: { name: string; rows: number }[]; ignored: string[]; problems: string[] };

export const MAX_ROWS = 20000;
/** Hojas de ayuda de la plantilla: no se leen ni se avisan. */
const helpSheets = ["instrucciones", "ejemplo", "comprobaciones", "valores"];

export const engineeringSheets: SheetDefinition[] = [
  { name: "Centros", columns: [
    { key: "code", label: "Código", required: true, help: "Se guarda tal cual, hasta 50 caracteres." },
    { key: "description", label: "Descripción", required: true, aliases: ["nombre"], help: "Nombre del centro, hasta 145 caracteres." },
    { key: "type", label: "Tipo", help: "Máquina, Puesto de trabajo, Línea, Área o Externo. Obligatorio si el centro es nuevo." },
    { key: "capacity", label: "Capacidad", number: true, help: "Trabajos a la vez: entero de 1 en adelante. Obligatoria si el centro es nuevo." },
  ] },
  { name: "Fases", columns: [
    { key: "code", label: "Código", required: true, help: "Se guarda tal cual, hasta 50 caracteres." },
    { key: "description", label: "Descripción", required: true, aliases: ["nombre"], help: "Hasta 145 caracteres." },
    { key: "center", label: "Centro de trabajo", aliases: ["centro", "codigo centro"], help: "Código del centro: de la hoja Centros o ya existente." },
    { key: "category", label: "Categoría", help: "Opcional. Si la dejas vacía se usa la que elijas en el asistente para las fases nuevas." },
  ] },
  { name: "Procesos", columns: [
    { key: "code", label: "Código", required: true, aliases: ["codigo proceso", "proceso"], help: "Código de origen. Si lo comparten varios artículos, repítelo en una fila por artículo." },
    { key: "description", label: "Descripción", required: true, aliases: ["nombre"], help: "Hasta 145 caracteres." },
    { key: "article", label: "Artículo asociado", aliases: ["articulo"], help: "Código del artículo que se fabrica con esta ruta." },
    { key: "revision", label: "Revisión", required: true, help: "Hasta 20 caracteres. Se crea en borrador." },
    { key: "notes", label: "Notas", aliases: ["observaciones"], help: "Opcional. Se guardan con el proceso nuevo, por ejemplo qué fases no se importan y por qué. En uno que ya existe no se cambian." },
  ] },
  { name: "Operaciones", columns: [
    { key: "process", label: "Código proceso", required: true, aliases: ["proceso"], help: "El de la hoja Procesos." },
    { key: "article", label: "Artículo", aliases: ["articulo asociado"], help: "Obligatorio si varios artículos comparten el proceso: dice de cuál es la operación." },
    { key: "sequence", label: "Secuencia", number: true, help: "Posición de la operación en KiwiKERP: 10, 20, 30… sin repetir en la ruta. Déjala vacía en toda la ruta para que salga de la Prioridad de origen." },
    { key: "phase", label: "Código fase", required: true, aliases: ["fase"], help: "De la hoja Fases o ya existente." },
    { key: "setup", label: "Preparación", number: true, aliases: ["preparacion min", "minutos preparacion"], help: "Minutos de preparar la máquina: una vez por orden, no por pieza. Hasta 4 decimales." },
    { key: "unit", label: "Minutos por unidad", number: true, aliases: ["minutos unidad"], help: "Minutos de ejecución de cada pieza, sin la preparación. Hasta 4 decimales." },
    { key: "wait", label: "Espera", number: true, aliases: ["espera min"], help: "Minutos de espera al terminar la operación." },
    { key: "waitMandatory", label: "Espera obligatoria", help: "Sí o No. Vacío equivale a No." },
    { key: "dependencies", label: "Dependencias", aliases: ["depende de", "dependencias explicitas"], help: "Secuencias a las que espera, separadas por punto y coma (10;20). Escribe INICIO si no espera a ninguna. Solo la primera puede ir vacía. Con Prioridad de origen y sin Secuencia, déjala vacía: se generan." },
    { key: "priority", label: "Prioridad de origen", number: true, aliases: ["prioridad", "prioridad cyca"], help: "Orden en el sistema de origen: de menor a mayor. El 0 vale y va primero; vacío no es 0. Se guarda como referencia en la revisión." },
    { key: "zeroTime", label: "Fase sin tiempo", aliases: ["sin tiempo"], help: "Solo si no hay minutos: «Operación de duración cero» si se hace de verdad, o «No se aplica» para no crearla." },
  ] },
  { name: "Materiales", columns: [
    { key: "parent", label: "Artículo padre", required: true, aliases: ["padre"], help: "Código del artículo que se fabrica." },
    { key: "component", label: "Componente", required: true, help: "Código del artículo. Una sola fila por componente en cada lista." },
    { key: "quantity", label: "Cantidad", required: true, number: true, help: "Por unidad del padre, hasta 6 decimales." },
    { key: "unit", label: "Unidad", required: true, aliases: ["unidad de medida"], help: "Nombre exacto de la unidad en KiwiKERP." },
    { key: "revision", label: "Revisión de lista", required: true, aliases: ["revision"], help: "Hasta 30 caracteres. Se crea en borrador." },
  ] },
  { name: "Vinculaciones", columns: [
    { key: "article", label: "Artículo", required: true, help: "Una fila por artículo." },
    { key: "process", label: "Proceso", aliases: ["codigo proceso"], help: "Código de origen o ya existente. Vacío si todavía no tiene ruta." },
    { key: "routeRevision", label: "Revisión de ruta", aliases: ["revision ruta"], help: "Obligatoria si indicas el proceso." },
    { key: "bomRevision", label: "Revisión de lista", aliases: ["revision lista"], help: "Vacía si el artículo no lleva lista de materiales." },
    { key: "productClass", label: "Clase de producto", aliases: ["clase producto", "clase tecnica", "clase"], help: "Opcional. Clase técnica ya existente: su nombre o la ruta completa. Vacía: no se cambia. Si el artículo ya tiene otra clase específica, se avisa y no se sustituye." },
    { key: "strategy", label: "Estrategia de suministro", aliases: ["estrategia suministro", "estrategia", "suministro"], help: "Opcional. Producto estándar, Compra directa, Fabricación interna, Fabricación externa o Fabricación o compra. Vacía: no se cambia. Las que fabrican necesitan una clase técnica específica." },
  ] },
];

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Número escrito como texto, con coma o punto decimal. «1.234» puede ser mil o uno con algo: se pregunta. */
export function parseTextNumber(raw: string): string {
  if (/^-?\d+$/.test(raw)) return raw;
  if (/^-?(\d+|\d{1,3}(\.\d{3})+),\d+$/.test(raw)) return raw.replaceAll(".", "").replace(",", ".");
  if (/^-?\d+\.\d+$/.test(raw) && !/^-?[1-9]\d{0,2}\.\d{3}$/.test(raw)) return raw;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) throw new Error(`«${raw}» no se sabe si lleva miles o decimales. Escríbelo como número en Excel.`);
  throw new Error(`«${raw}» no es un número válido.`);
}

function cellText(XLSX: Xlsx, cell: CellObject | undefined, column: Column): { value: string; issue?: string } {
  if (!cell) return { value: "" };
  if (cell.f && cell.v == null) return { value: "", issue: "La fórmula no tiene resultado guardado. Pega su valor en Excel." };
  if (cell.t === "e") return { value: "", issue: "La celda contiene un error de Excel." };
  if (cell.t === "n") {
    const n = Number(cell.v);
    // Excel guarda 15 cifras: así 0,3 no llega como 0,30000000000000004.
    if (column.number || column.key === "dependencies") return { value: String(Number(n.toPrecision(15))) };
    if (Number.isInteger(n) && Math.abs(n) >= 1e15) return { value: String(n), issue: "Número con posible pérdida de cifras. Guárdalo como texto en Excel." };
  }
  if (cell.t === "b") return { value: cell.v ? "Sí" : "No" };
  const value = String(cell.t === "n" ? XLSX.utils.format_cell(cell) : cell.v ?? "").trim();
  // «?» = dato por decidir: llega tal cual y el Back lo señala como pendiente.
  if (!column.number || !value || value === "?") return { value };
  try { return { value: parseTextNumber(value) }; } catch (e) { return { value: "", issue: (e as Error).message }; }
}

export function readEngineeringWorkbook(XLSX: Xlsx, book: WorkBook): ReadResult {
  const result: ReadResult = { sheets: {}, found: [], ignored: [], problems: [] };
  for (const name of book.SheetNames) {
    const definition = engineeringSheets.find((s) => normalize(s.name) === normalize(name));
    if (!definition) { if (!helpSheets.includes(normalize(name))) result.ignored.push(name); continue; }
    if (result.sheets[definition.name]) { result.problems.push(`La hoja ${definition.name} está repetida.`); continue; }
    result.sheets[definition.name] = [];
    const sheet = book.Sheets[name];
    if (!sheet?.["!ref"]) { result.found.push({ name: definition.name, rows: 0 }); continue; }
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    const at = (r: number, c: number) => sheet[XLSX.utils.encode_cell({ r, c })] as CellObject | undefined;
    const index: Record<string, number> = {};
    for (let c = range.s.c; c <= Math.min(range.e.c, range.s.c + 199); c++) {
      const header = normalize(String(at(0, c)?.v ?? ""));
      const column = header ? definition.columns.find((x) => normalize(x.label) === header || x.aliases?.includes(header)) : undefined;
      if (!column) continue;
      if (index[column.key] !== undefined) result.problems.push(`Hoja ${definition.name}: la columna ${column.label} está repetida.`);
      else index[column.key] = c;
    }
    // Las filas con datos, sin recorrer las que Excel da por usadas solo por tener formato.
    const used = [...new Set(Object.keys(sheet).filter((k) => /^[A-Z]+[1-9]\d*$/.test(k)).map((k) => XLSX.utils.decode_cell(k).r).filter((r) => r > 0))].sort((a, b) => a - b);
    const rows: InputRow[] = [];
    for (const r of used) {
      const data: Record<string, string> = {}; const issues: string[] = [];
      for (const column of definition.columns) {
        const c = index[column.key];
        if (c === undefined) continue;
        const { value, issue } = cellText(XLSX, at(r, c), column);
        if (value) data[column.key] = value;
        if (issue) issues.push(`${column.label}: ${issue}`);
      }
      if (Object.keys(data).length || issues.length) rows.push({ row: r + 1, data, issues });
    }
    const missing = definition.columns.filter((x) => x.required && index[x.key] === undefined).map((x) => x.label);
    if (definition.name === "Operaciones" && used.length && index.sequence === undefined && index.priority === undefined) result.problems.push("Hoja Operaciones: falta la columna Secuencia o la columna Prioridad de origen.");
    if (missing.length && used.length) result.problems.push(`Hoja ${definition.name}: falta ${missing.length === 1 ? "la columna" : "las columnas"} ${missing.join(", ")}. Los encabezados van en la primera fila.`);
    result.sheets[definition.name] = rows;
    result.found.push({ name: definition.name, rows: rows.length });
  }
  const total = result.found.reduce((sum, s) => sum + s.rows, 0);
  if (!result.found.length) result.problems.push("El archivo no tiene ninguna hoja de la plantilla: " + engineeringSheets.map((s) => s.name).join(", ") + ".");
  else if (!total && !result.problems.length) result.problems.push("El archivo no tiene filas de datos.");
  if (total > MAX_ROWS) result.problems.push("El archivo tiene más de 20.000 filas. Divídelo.");
  return result;
}

export const statusLabels: Record<ReviewStatus, string> = { CREATE: "Se creará", UPDATE: "Se actualiza", REUSE: "Ya existe, se reutiliza", CONFLICT: "Conflicto", ERROR: "Error", SKIP: "No se aplica" };
export const statusLabel = (row: Pick<ReviewRow, "status" | "kept">, imported = false) =>
  row.kept && row.status !== "UPDATE" ? "Se conserva lo de KiwiKERP" : imported && row.status === "CREATE" ? "Creado" : imported && row.status === "UPDATE" ? "Actualizado" : imported && row.status === "REUSE" ? "Reutilizado" : statusLabels[row.status];

export const isPhaseOrder = (c: ArticleChange) => c.field === "Orden de fases";
/** Las dos rutas paso a paso; `changed` marca los pasos que no están igual en la otra. */
export function phaseOrders(c: ArticleChange): { label: string; steps: { sequence: string; phase: string; changed: boolean }[] }[] {
  const split = (s: string) => s.split(" → ").filter(Boolean), before = split(c.before), after = split(c.after);
  const steps = (own: string[], other: string[]) => own.map((x) => ({ sequence: x.slice(0, x.indexOf(" ")), phase: x.slice(x.indexOf(" ") + 1), changed: !other.includes(x) }));
  return [{ label: "Ahora", steps: steps(before, after) }, { label: "Archivo", steps: steps(after, before) }];
}

/** «Producto → Válvulas», o el valor con «sin cambios» si ya es el mismo. */
export const changeText = (c: ArticleChange, kept = false) => isPhaseOrder(c) ? `${c.field}: ahora ${c.before}; archivo ${c.after}` : `${c.field}: ${kept && c.conflict ? `${c.before} (se conserva)` : c.before === c.after ? `${c.before} (sin cambios)` : `${c.before} → ${c.after}`}`;

/** Filas del informe: hoja y fila para localizarlas en el Excel de origen. */
export function reportRows(review: EngineeringReview, onlyIssues: boolean): string[][] {
  return review.rows.filter((r) => !onlyIssues || r.issues.length || r.notes.length || r.changes?.length)
    .map((r) => [r.sheet, String(r.row), r.key, r.label, statusLabel(r, review.imported), r.kept ? "" : r.issues.join(" | "), [...(r.changes ?? []).map((c) => changeText(c, r.kept)), ...r.notes].join(" | ")]);
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es-ES")} ${n === 1 ? one : many}`;
export function createdSummary(c: Created): string {
  const parts = [
    c.centers && plural(c.centers, "centro", "centros"), c.phases && plural(c.phases, "fase", "fases"),
    c.routes && `${plural(c.routes, "ruta", "rutas")} con ${plural(c.operations, "operación", "operaciones")}`,
    c.boms && `${plural(c.boms, "lista", "listas")} con ${plural(c.lines, "línea", "líneas")}`, c.links && plural(c.links, "vinculación", "vinculaciones"),
    c.articles && plural(c.articles, "artículo actualizado", "artículos actualizados"),
  ].filter(Boolean) as string[];
  return parts.length > 1 ? parts.slice(0, -1).join(", ") + " y " + parts[parts.length - 1] : parts[0] ?? "nada nuevo";
}
