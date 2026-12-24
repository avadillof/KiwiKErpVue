/**
 * Plantilla de Excel del importador de ingeniería: instrucciones, ejemplo, hojas para rellenar con desplegables y comprobaciones.
 * Las columnas salen de `engineeringSheets`, las mismas que lee el importador, así que las plantillas anteriores siguen valiendo.
 */
import type { Workbook, Worksheet } from "exceljs";
import { engineeringSheets } from "./engineeringImport.ts";

type Excel = { Workbook: new () => Workbook };
export type TemplateCatalogs = { units?: string[]; categories?: string[]; classes?: string[] };

const LAST_ROW = 20001;
const FONT = "Arial";
const GREEN = "FF4D6505", HEAD = "FFC9E265", SOFT = "FFF1F6DC", LINE = "FFD5DDBA", MUTED = "FF5F6B4A";
export const STRATEGIES = ["Producto estándar", "Compra directa", "Fabricación interna", "Fabricación externa", "Fabricación o compra"];
export const ZERO_TIMES = ["Operación de duración cero", "No se aplica"];
export const CENTER_TYPES = ["Máquina", "Puesto de trabajo", "Línea", "Área", "Externo"];

/** Columnas de números; el resto es texto para que Excel no cambie «007», «1-2» o «10;20». */
const isNumber = (sheet: string, key: string) => !!engineeringSheets.find((s) => s.name === sheet)?.columns.find((c) => c.key === key)?.number;

const unique = (values?: string[]) => [...new Set((values ?? []).map((v) => v.trim()).filter(Boolean))];
const pick = (values: string[], wanted: string) => values.find((v) => v.toLocaleLowerCase("es") === wanted.toLocaleLowerCase("es")) ?? values[0] ?? wanted;

/** Ejemplo completo: cada hoja con las mismas claves que lee el importador. */
export function engineeringExample(catalogs: TemplateCatalogs = {}): Record<string, Record<string, string | number>[]> {
  const units = unique(catalogs.units), categories = unique(catalogs.categories);
  const unit = pick(units, "Unidad"), metre = pick(units, "Metro");
  const technicalClass = unique(catalogs.classes)[0] ?? "Tu clase técnica";
  const make = "Fabricación interna";
  const op = (process: string, article: string, sequence: number, phase: string, setup: number, minutes: number, dependencies: string, extra = {}) =>
    ({ process, article, sequence, phase, setup, unit: minutes, ...extra, dependencies });
  /** Ruta migrada: sin secuencia ni dependencias, solo la prioridad del sistema de origen. */
  const migrated = (priority: number, phase: string, setup: number, minutes: number, extra = {}) => ({ process: "EJ-PROC-EJE", article: "EJ-EJE", phase, setup, unit: minutes, priority, ...extra });
  const line = (parent: string, component: string, quantity: number, u = unit) => ({ parent, component, quantity, unit: u, revision: "01" });
  return {
    Centros: [
      { code: "EJ-TORNO", description: "Torno CNC de ejemplo", type: "Máquina", capacity: 1 },
      { code: "EJ-BANCO", description: "Banco de montaje de ejemplo", type: "Puesto de trabajo", capacity: 2 },
    ],
    Fases: [
      { code: "EJ-TORNEAR", description: "Tornear", center: "EJ-TORNO", category: pick(categories, "Mecanizado") },
      { code: "EJ-TALADRAR", description: "Taladrar", center: "EJ-TORNO", category: pick(categories, "Mecanizado") },
      { code: "EJ-MONTAR", description: "Montar", center: "EJ-BANCO", category: pick(categories, "Montaje") },
      { code: "EJ-PINTAR", description: "Pintar", category: pick(categories, "Tratamiento") },
      { code: "EJ-PROBAR", description: "Probar", center: "EJ-BANCO", category: pick(categories, "Pruebas") },
    ],
    Procesos: [
      { code: "EJ-MECANIZADO", description: "Mecanizado de piezas", article: "EJ-CUERPO", revision: "01" },
      { code: "EJ-MECANIZADO", description: "Mecanizado de piezas", article: "EJ-TAPA", revision: "01" },
      { code: "EJ-PROC-EJE", description: "Eje con rodamientos", article: "EJ-EJE", revision: "01" },
      { code: "EJ-PROC-VALVULA", description: "Montaje de la válvula", article: "EJ-VALVULA", revision: "01" },
    ],
    Operaciones: [
      op("EJ-MECANIZADO", "EJ-CUERPO", 10, "EJ-TORNEAR", 30, 12.5, ""),
      op("EJ-MECANIZADO", "EJ-CUERPO", 20, "EJ-TALADRAR", 15, 6, "10"),
      op("EJ-MECANIZADO", "EJ-TAPA", 10, "EJ-TORNEAR", 20, 8, ""),
      migrated(7, "EJ-MONTAR", 5, 4),
      migrated(0, "EJ-TORNEAR", 20, 9.75),
      migrated(3, "EJ-TALADRAR", 10, 2),
      migrated(5, "EJ-PINTAR", 0, 0, { zeroTime: "No se aplica" }),
      op("EJ-PROC-VALVULA", "", 10, "EJ-PINTAR", 10, 5, "INICIO", { wait: 240, waitMandatory: "Sí" }),
      op("EJ-PROC-VALVULA", "", 20, "EJ-MONTAR", 10, 15, "INICIO"),
      op("EJ-PROC-VALVULA", "", 30, "EJ-MONTAR", 0, 20, "10;20"),
      op("EJ-PROC-VALVULA", "", 40, "EJ-PROBAR", 5, 10, "30"),
    ],
    Materiales: [
      line("EJ-VALVULA", "EJ-CUERPO", 1), line("EJ-VALVULA", "EJ-EJE", 1), line("EJ-VALVULA", "EJ-CIERRE", 1),
      line("EJ-CIERRE", "EJ-TAPA", 1), line("EJ-CIERRE", "EJ-TORNILLO", 8), line("EJ-CIERRE", "EJ-JUNTA", 1),
      line("EJ-EJE", "EJ-BARRA", 0.35, metre), line("EJ-EJE", "EJ-RODAMIENTO", 2),
      line("EJ-CUERPO", "EJ-FUNDICION", 1), line("EJ-TAPA", "EJ-BARRA", 0.125, metre),
    ],
    Vinculaciones: [
      { article: "EJ-VALVULA", process: "EJ-PROC-VALVULA", routeRevision: "01", bomRevision: "01", productClass: technicalClass, strategy: make },
      { article: "EJ-CUERPO", process: "EJ-MECANIZADO", routeRevision: "01", bomRevision: "01", productClass: technicalClass, strategy: make },
      { article: "EJ-TAPA", process: "EJ-MECANIZADO", routeRevision: "01", bomRevision: "01" },
      { article: "EJ-EJE", process: "EJ-PROC-EJE", routeRevision: "01", bomRevision: "01", productClass: technicalClass, strategy: make },
      { article: "EJ-CIERRE", bomRevision: "01" },
    ],
  };
}

const TREE: [string, string, string][] = [
  ["EJ-VALVULA", "Válvula terminada", "Se fabrica: tiene ruta, lista y su propia OF."],
  ["   ├ EJ-CUERPO", "Cuerpo mecanizado", "Se fabrica: OF hija. Comparte proceso con la tapa."],
  ["   │    └ EJ-FUNDICION", "Fundición en bruto", "Comprado. Solo aparece en Materiales."],
  ["   ├ EJ-EJE", "Eje con rodamientos (subconjunto)", "Se fabrica y se guarda: OF hija."],
  ["   │    ├ EJ-BARRA", "Barra calibrada", "Comprado, con cantidad decimal: 0,35 por eje."],
  ["   │    └ EJ-RODAMIENTO", "Rodamiento", "Comprado."],
  ["   └ EJ-CIERRE", "Bloque de cierre (fantasma)", "Solo agrupa: sin OF ni stock. Lleva lista, pero no ruta."],
  ["        ├ EJ-TAPA", "Tapa mecanizada", "Se fabrica: OF hija, aunque esté dentro del fantasma."],
  ["        │    └ EJ-BARRA", "Barra calibrada", "La misma barra en otra lista: las necesidades se suman."],
  ["        ├ EJ-TORNILLO", "Tornillo M8", "Comprado: 8 por bloque."],
  ["        └ EJ-JUNTA", "Junta", "Comprado."],
];

const EXAMPLE_NOTES: Record<string, string> = {
  Centros: "Solo los centros nuevos. Los que ya existen se citan en Fases por su código.",
  Fases: "EJ-PINTAR no tiene centro: es un aviso y se puede importar, pero hay que asignarlo antes de confirmar una OF.",
  Procesos: "EJ-MECANIZADO sirve para dos piezas: una fila por artículo. Cada una tendrá su ruta propia: EJ-MECANIZADO-EJ-CUERPO y EJ-MECANIZADO-EJ-TAPA.",
  Operaciones: "En el proceso compartido, cada operación dice de qué artículo es. En la válvula, 10 y 20 empiezan a la vez (INICIO) y la 30 espera a las dos (10;20). El eje viene de otro sistema: sin secuencia, sus filas desordenadas quedan 010 Tornear (prioridad 0), 020 Taladrar (3) y 030 Montar (7).",
  Materiales: "La cantidad es por cada unidad del artículo padre. EJ-CIERRE es el fantasma: aparece como componente de la válvula y como padre de sus piezas.",
  Vinculaciones: "EJ-TAPA deja vacías clase y estrategia: ya es de fabricación interna y no se toca. EJ-CIERRE solo lleva su lista. Los comprados no van aquí.",
};

type Block = { title: string; head?: string[]; rows: string[][] };
const GUIDE: Block[] = [
  { title: "Cómo se usa", rows: [
    ["1. Rellena", "Las seis hojas verdes, de Centros a Vinculaciones. Deja vacías las que no necesites y no cambies los encabezados de la primera fila."],
    ["2. Revisa", "Fabricación → Productos de fabricación → Importar ingeniería. La revisión no guarda nada."],
    ["3. Importa", "Se guarda todo o nada. Las rutas y las listas entran en borrador: revísalas y publícalas después."],
    ["Colores", "Encabezado verde con *: obligatorio. Encabezado claro: opcional. Pasa el ratón por el encabezado para ver qué escribir."],
    ["Dato por decidir", "Escribe ? en la celda. La revisión lo señala como pendiente y no deja importar hasta resolverlo."],
    ["Plantillas anteriores", "Siguen valiendo. Si les faltan columnas opcionales, equivale a dejarlas vacías."],
  ] },
  { title: "Orden de importación", head: ["Paso", "Dónde", "Qué hay que saber"], rows: [
    ["1. Artículos", "Antes, en KiwiKERP", "Todos deben existir: fabricados, comprados y fantasmas. Esta plantilla no crea artículos; usa el importador de artículos."],
    ["2. Clases", "Antes, en KiwiKERP", "La clase técnica y sus características se crean desde la ficha de un artículo. Los fantasmas se marcan también en su ficha."],
    ["3. Centros", "Hoja Centros", "Máquinas y puestos nuevos."],
    ["4. Fases", "Hoja Fases", "Qué se hace y en qué centro."],
    ["5. Procesos", "Hoja Procesos", "Una ruta por artículo fabricado."],
    ["6. Operaciones", "Hoja Operaciones", "Los pasos de cada proceso, con sus tiempos y dependencias."],
    ["7. Materiales", "Hoja Materiales", "La lista de cada artículo fabricado y de cada fantasma."],
    ["8. Vinculaciones", "Hoja Vinculaciones", "Qué ruta y qué lista usa cada artículo y, si hace falta, su clase y su estrategia."],
    ["En un solo archivo", "Pasos 3 a 8", "Puedes cargarlos juntos: KiwiKERP los guarda en el orden correcto."],
  ] },
  { title: "Qué es cada dato de una operación", head: ["Dato", "Qué significa", "Ejemplo"], rows: [
    ["Código de proceso", "Qué ruta es. Lo pueden compartir varios artículos.", "EJ-MECANIZADO"],
    ["Artículo", "De qué pieza es la operación.", "EJ-CUERPO"],
    ["Código fase", "Qué trabajo se hace. No dice en qué orden: la fase 33-1 puede ir antes que la 3.", "EJ-TORNEAR"],
    ["Prioridad de origen", "El orden que tenía en el sistema del que vienes. Solo ordena; no es la secuencia.", "0, 3, 7"],
    ["Secuencia", "La posición en KiwiKERP.", "10, 20, 30"],
    ["Dependencias", "A qué secuencias espera. Es lo que respeta el Secuenciador.", "10;20"],
  ] },
  { title: "Rutas que vienen de otro sistema", head: ["Caso", "Qué escribir", "Resultado"], rows: [
    ["Solo tienes la prioridad", "Prioridad de origen en todas las filas. Secuencia y Dependencias, vacías", "Se ordena de menor a mayor y se numera 10, 20, 30… Cada operación espera a la anterior. La posición de la fila da igual."],
    ["Prioridad 0", "Un 0, no una celda vacía", "Es la primera. Una celda vacía es un error."],
    ["Dos prioridades iguales", "Secuencia en todas las filas de esa ruta", "Hasta entonces es un conflicto. No se decide por ti cuál va antes ni si van a la vez."],
    ["Cambiar el orden de origen", "Prioridad y Secuencia en todas las filas", "Manda la secuencia. Si no sigue la prioridad, sale un aviso."],
    ["Fase sin minutos", "Fase sin tiempo: Operación de duración cero o No se aplica", "«No se aplica» no crea operación y queda anotada en la revisión."],
    ["Corregir una ruta importada", "La misma revisión, con el orden bueno", "La revisión muestra el orden actual y el nuevo. Desde el menú «...» del proceso creas la revisión siguiente en borrador."],
  ] },
  { title: "Dependencias entre operaciones", head: ["Caso", "Qué escribir", "Resultado"], rows: [
    ["Primera operación", "Vacío o INICIO", "Empieza sin esperar. Solo la primera de la ruta puede ir vacía."],
    ["Una detrás de otra", "En la 20: 10. En la 30: 20", "Cada una espera a la anterior."],
    ["En paralelo", "En la 10 y en la 20: INICIO", "Pueden hacerse a la vez. Usa siempre secuencias distintas."],
    ["Esperar a varias", "En la 30: 10;20", "Empieza cuando terminan las dos. Sepáralas con punto y coma."],
    ["Espera obligatoria", "Espera: 240. Espera obligatoria: Sí", "Lo siguiente no puede empezar hasta 240 minutos después de terminar, por ejemplo por un secado."],
  ] },
  { title: "Cantidades y tiempos", rows: [
    ["Cantidad", "Por cada unidad del artículo padre, hasta 6 decimales. Ejemplo: 0,35 metros de barra por eje."],
    ["Tiempos", "En minutos, hasta 4 decimales. La preparación se cuenta una vez y los minutos por unidad, por cada pieza."],
    ["Cómo escribirlos", "Como número de Excel. No se redondea: si sobran decimales, se avisa. Un texto como «1.234» se rechaza porque puede ser mil o uno con algo."],
    ["Unidad", "Elige la del desplegable: tiene que llamarse igual que en KiwiKERP. No se convierten unidades."],
  ] },
  { title: "Un proceso para varios artículos", rows: [
    ["Procesos", "Repite el código del proceso en una fila por artículo."],
    ["Operaciones", "Indica en cada fila de qué artículo es. No se aplican todas las fases a todas las piezas."],
    ["Resultado", "Cada artículo tiene su ruta propia, PROCESO-ARTÍCULO. Cambiar una no afecta a las demás."],
    ["Vinculaciones", "Escribe el código de origen del proceso. KiwiKERP encuentra la ruta del artículo."],
  ] },
  { title: "Artículos que ya existen", rows: [
    ["No se duplican", "Se buscan por su código. Para cambiar su clase o su estrategia, el código tiene que estar escrito exactamente igual que en KiwiKERP."],
    ["Qué se puede cambiar", "Solo la clase de producto y la estrategia de suministro. Nunca código, precios, stock, unidades ni datos comerciales."],
    ["Clase ya asignada", "Si tiene otra clase específica, es un conflicto y no se sustituye. Conserva la de KiwiKERP desde el menú «...» de la fila o corrige el archivo."],
    ["Fabricación interna", "Necesita una clase técnica distinta de Producto. Puedes indicar las dos en la misma fila."],
    ["Cambiar una ruta", "Usa otra revisión, por ejemplo 02, o crea la siguiente desde el menú «...» del proceso en la revisión. Las que ya existen no se modifican."],
    ["Cambiar una lista", "Usa otra revisión, por ejemplo 02."],
    ["Repetir el archivo", "Cargar otra vez el mismo archivo no duplica ni cambia nada."],
  ] },
  { title: "Columnas opcionales vacías", head: ["Hoja", "Columna", "Si la dejas vacía"], rows: [
    ["Todas", "Cualquiera", "Vaciar una celda no borra nada de KiwiKERP."],
    ["Centros", "Tipo y Capacidad", "Obligatorias si el centro es nuevo. Si ya existe, no se comparan."],
    ["Fases", "Centro de trabajo", "Aviso. Hay que asignarlo antes de confirmar una OF. Si la fase ya existe, no cambia."],
    ["Fases", "Categoría", "Se usa la que elijas en el primer paso del asistente. Si tampoco la eliges, es un error en las fases nuevas."],
    ["Procesos", "Artículo asociado", "La ruta es general y lleva solo el código del proceso."],
    ["Procesos", "Notas", "El proceso se crea sin notas propias."],
    ["Operaciones", "Artículo", "Se admite si el proceso es de un solo artículo. Si es compartido, es un error."],
    ["Operaciones", "Secuencia", "Se genera a partir de la Prioridad de origen. Tiene que ir vacía en toda la ruta."],
    ["Operaciones", "Prioridad de origen", "Hace falta la Secuencia. En una ruta con otras prioridades, es un error."],
    ["Operaciones", "Fase sin tiempo", "Si la fase tampoco tiene minutos: error al ordenar por prioridad, aviso si va con Secuencia."],
    ["Operaciones", "Preparación, minutos y espera", "Cuentan como 0."],
    ["Operaciones", "Espera obligatoria", "Equivale a No."],
    ["Operaciones", "Dependencias", "Se generan si la ruta se ordena por prioridad. Si no, se admite solo en la primera operación."],
    ["Vinculaciones", "Proceso y Revisión de ruta", "No se asigna ninguna ruta. Es lo correcto en un fantasma."],
    ["Vinculaciones", "Revisión de lista", "No se comprueba ninguna lista. Las de la hoja Materiales se crean igualmente."],
    ["Vinculaciones", "Clase y Estrategia", "El artículo conserva las que tiene."],
  ] },
  { title: "Errores que bloquean y avisos que no", head: ["Tipo", "Ejemplos", "Qué hacer"], rows: [
    ["Error: bloquea", "Artículo, clase, unidad o fase que no existe. Fase nueva sin categoría. Dato en ?. Secuencia repetida. Prioridad que falta. Dependencia que falta o en ciclo. Componente repetido en una lista. Fantasma con ruta.", "Corrige el Excel y vuelve a cargarlo. Con un solo error no se guarda nada."],
    ["Conflicto: bloquea", "Dos prioridades iguales. Una revisión que ya existe con otros datos. Un centro, una fase, un proceso o una clase distintos de los de KiwiKERP.", "Escribe la secuencia, o usa otra revisión. En centros, fases, procesos y clases también puedes elegir «Conservar lo de KiwiKERP»."],
    ["Aviso: no bloquea", "Fase sin centro de trabajo. Operación sin tiempos. Característica obligatoria de la clase sin valor. Componente en varias ramas, que se suma.", "Puedes importar. Complétalo después en KiwiKERP."],
    ["Pendiente para fabricar", "Fase sin centro o centro sin máquina. Ruta o lista en borrador.", "No impide importar, pero sí confirmar la OF o que se cree la OF hija."],
  ] },
];

const CHECKS: [string, string][] = [
  ["Todos los artículos existen en KiwiKERP, también los comprados y los fantasmas.", "Productos"],
  ["Los fantasmas están marcados como «Conjunto lógico (fantasma)» en su ficha.", "Ficha del artículo"],
  ["Las clases técnicas existen y están activas.", "Hoja Valores"],
  ["Los códigos con ceros o guiones se ven como los escribiste: 007 o 1-2, no 7 ni una fecha.", "Todas las hojas"],
  ["Cada fase nueva tiene categoría, o la elegirás en el asistente.", "Fases"],
  ["Cada artículo que se fabrica tiene su fila en Procesos y sus operaciones.", "Procesos y Operaciones"],
  ["En los procesos compartidos, cada operación indica su artículo.", "Operaciones"],
  ["Cada ruta lleva la Secuencia en todas sus operaciones, o en ninguna y entonces la Prioridad de origen en todas.", "Operaciones"],
  ["Con Secuencia, todas las operaciones salvo la primera dicen a cuál esperan o llevan INICIO.", "Operaciones"],
  ["El orden de fases de cada ruta es el real: míralo en la revisión antes de importar.", "Asistente, paso Revisión"],
  ["Las cantidades son por unidad del padre y la unidad es la correcta.", "Materiales"],
  ["Cada fantasma tiene su lista y no tiene ruta.", "Materiales y Vinculaciones"],
  ["Hay una sola fila por artículo en Vinculaciones.", "Vinculaciones"],
  ["Los artículos que pasan a fabricarse llevan clase y estrategia.", "Vinculaciones"],
  ["No queda ningún ? sin decidir.", "Todas las hojas"],
  ["Lo que cambia sobre algo ya importado lleva otra revisión.", "Procesos y Materiales"],
  ["En la revisión no quedan errores ni conflictos, y has leído los avisos.", "Asistente, paso Revisión"],
];

const PRINT = { paperSize: 9, orientation: "landscape" as const, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
const thin = { style: "thin" as const, color: { argb: LINE } };

function put(sheet: Worksheet, row: number, values: (string | number)[], style: "title" | "section" | "head" | "body" | "note") {
  values.forEach((value, i) => {
    const cell = sheet.getCell(row, i + 1);
    cell.value = value === "" ? null : value;
    cell.font = { name: FONT, size: style === "title" ? 16 : style === "section" ? 12 : 10, bold: style !== "body" && style !== "note", italic: style === "note", color: { argb: style === "body" ? "FF222222" : style === "note" ? MUTED : GREEN } };
    if (style !== "title" && style !== "section" && style !== "note") {
      cell.alignment = { vertical: "top", horizontal: "left", wrapText: true };
      cell.border = { bottom: thin };
    }
    if (style === "head") cell.fill = fill(SOFT);
  });
}

function guide(sheet: Worksheet) {
  sheet.columns = [{ width: 27 }, { width: 62 }, { width: 66 }];
  put(sheet, 1, ["Importar ingeniería de fabricación"], "title");
  let row = 3;
  for (const block of GUIDE) {
    put(sheet, row++, [block.title], "section");
    if (block.head) put(sheet, row++, block.head, "head");
    for (const values of block.rows) {
      put(sheet, row, values, "body");
      const tone = values[0]!.startsWith("Error") ? "FFB42318" : values[0]!.startsWith("Conflicto") ? "FFB54708" : values[0]!.startsWith("Aviso") ? GREEN : "FF222222";
      sheet.getCell(row, 1).font = { name: FONT, size: 10, bold: true, color: { argb: tone } };
      // Con dos columnas, la explicación ocupa el ancho de las dos últimas.
      if (values.length === 2) { sheet.mergeCells(row, 2, row, 3); sheet.getRow(row).height = 14 * Math.max(1, Math.ceil(values[1]!.length / 145)) + 3; }
      else sheet.getRow(row).height = 14 * Math.max(Math.ceil(values[1]!.length / 66), Math.ceil(values[2]!.length / 70)) + 3;
      row++;
    }
    row++;
  }
  put(sheet, row++, ["Qué escribir en cada columna"], "section");
  put(sheet, row++, ["Hoja", "Columna", "Qué escribir"], "head");
  for (const s of engineeringSheets) for (const c of s.columns) {
    put(sheet, row, [s.name, c.label + (c.required ? " *" : ""), c.help], "body");
    sheet.getRow(row++).height = 14 * Math.max(1, Math.ceil(c.help.length / 70)) + 3;
  }
}

function example(sheet: Worksheet, catalogs: TemplateCatalogs) {
  sheet.columns = [26, 36, 24, 20, 20, 24, 20, 20, 16].map((width) => ({ width }));
  put(sheet, 1, ["Ejemplo: una válvula con subconjuntos, piezas compradas y un fantasma"], "title");
  put(sheet, 2, ["Esta hoja no se importa. Los códigos son inventados: sustitúyelos por los tuyos en las hojas verdes."], "note");
  put(sheet, 4, ["Estructura del producto"], "section");
  put(sheet, 5, ["Artículo", "Descripción", "Cómo se comporta"], "head");
  let row = 6;
  for (const line of TREE) {
    put(sheet, row, [...line], "body");
    sheet.getCell(row, 3).alignment = { vertical: "top", wrapText: false };
    sheet.getCell(row, 1).font = { name: FONT, size: 10, bold: true };
    row++;
  }
  const data = engineeringExample(catalogs);
  for (const s of engineeringSheets) {
    row++;
    put(sheet, row++, [`Hoja ${s.name}`], "section");
    put(sheet, row++, [EXAMPLE_NOTES[s.name] ?? ""], "note");
    put(sheet, row++, s.columns.map((c) => c.label + (c.required ? " *" : "")), "head");
    for (const values of data[s.name] ?? []) put(sheet, row++, s.columns.map((c) => values[c.key] ?? ""), "body");
  }
}

function checks(sheet: Worksheet) {
  sheet.columns = [{ width: 10 }, { width: 88 }, { width: 30 }];
  put(sheet, 1, ["Antes de importar"], "title");
  put(sheet, 2, ["Lista para ti: esta hoja no se importa."], "note");
  put(sheet, 4, ["Hecho", "Comprobación", "Dónde"], "head");
  CHECKS.forEach((check, i) => { put(sheet, i + 5, ["", ...check], "body"); sheet.getCell(i + 5, 1).border = { top: thin, bottom: thin, left: thin, right: thin }; });
  validate(sheet, `A5:A${CHECKS.length + 4}`, '"Sí"');
}

/** ExcelJS admite validar un rango entero, aunque sus tipos solo describen la celda. */
function validate(sheet: Worksheet, range: string, formula: string, message?: string) {
  (sheet as unknown as { dataValidations: { add(range: string, rule: object): void } }).dataValidations.add(range, {
    type: "list", allowBlank: true, formulae: [formula], showErrorMessage: !!message, errorStyle: "warning", errorTitle: "No está en la lista", error: message,
  });
}

const letter = (index: number) => String.fromCharCode(65 + index);

export function buildEngineeringTemplate(ExcelJS: Excel, catalogs: TemplateCatalogs = {}): Workbook {
  const book = new ExcelJS.Workbook();
  book.creator = "KiwiKERP";
  guide(book.addWorksheet("Instrucciones", { properties: { tabColor: { argb: "FF8A8F80" } }, views: [{ showGridLines: false }], pageSetup: PRINT }));
  example(book.addWorksheet("Ejemplo", { properties: { tabColor: { argb: "FF8A8F80" } }, views: [{ showGridLines: false }], pageSetup: PRINT }), catalogs);

  const lists: { title: string; values: string[]; target?: [string, string] }[] = [
    { title: "Clases de producto", values: unique(catalogs.classes), target: ["Vinculaciones", "productClass"] },
    { title: "Unidades", values: unique(catalogs.units), target: ["Materiales", "unit"] },
    { title: "Categorías de fase", values: unique(catalogs.categories), target: ["Fases", "category"] },
    { title: "Estrategias de suministro", values: STRATEGIES, target: ["Vinculaciones", "strategy"] },
    { title: "Tipos de centro", values: CENTER_TYPES, target: ["Centros", "type"] },
    { title: "Espera obligatoria", values: ["Sí", "No"], target: ["Operaciones", "waitMandatory"] },
    { title: "Fase sin tiempo", values: ZERO_TIMES, target: ["Operaciones", "zeroTime"] },
  ];

  for (const s of engineeringSheets) {
    const sheet = book.addWorksheet(s.name, { properties: { tabColor: { argb: "FF9BBF1E" } }, views: [{ state: "frozen", ySplit: 1 }] });
    s.columns.forEach((c, i) => {
      const column = sheet.getColumn(i + 1);
      column.width = Math.max(18, c.label.length + 6, c.key === "description" || c.key === "productClass" || c.key === "notes" ? 40 : 0);
      if (!isNumber(s.name, c.key)) column.numFmt = "@";
      const cell = sheet.getCell(1, i + 1);
      cell.value = c.label + (c.required ? " *" : "");
      cell.font = { name: FONT, size: 10, bold: true, color: { argb: GREEN } };
      cell.fill = fill(c.required ? HEAD : SOFT);
      cell.border = { bottom: { style: "medium", color: { argb: "FF9BBF1E" } } };
      cell.alignment = { vertical: "middle" };
      cell.note = c.help;
      const index = lists.findIndex((l) => l.target?.[0] === s.name && l.target[1] === c.key);
      const list = lists[index];
      if (list?.values.length)
        validate(sheet, `${letter(i)}2:${letter(i)}${LAST_ROW}`, `Valores!$${letter(index)}$4:$${letter(index)}$${list.values.length + 3}`, "Ese valor no está en KiwiKERP. Elige uno de la lista o escribe ? si está por decidir. ¿Lo dejas así?");
    });
    sheet.getRow(1).height = 22;
  }

  checks(book.addWorksheet("Comprobaciones", { properties: { tabColor: { argb: "FF8A8F80" } }, views: [{ showGridLines: false }], pageSetup: PRINT }));
  const values = book.addWorksheet("Valores", { properties: { tabColor: { argb: "FF8A8F80" } }, views: [{ state: "frozen", ySplit: 3 }] });
  values.columns = [{ width: 52 }, { width: 24 }, { width: 24 }, { width: 28 }, { width: 22 }, { width: 20 }, { width: 30 }];
  put(values, 1, [`Valores de KiwiKERP el ${new Date().toLocaleDateString("es-ES")}. Alimentan los desplegables: no los cambies. Si creas alguno nuevo, descarga otra vez la plantilla.`], "note");
  put(values, 3, lists.map((l) => l.title), "head");
  lists.forEach((l, c) => l.values.forEach((v, r) => { const cell = values.getCell(r + 4, c + 1); cell.value = v; cell.font = { name: FONT, size: 10 }; }));
  return book;
}
