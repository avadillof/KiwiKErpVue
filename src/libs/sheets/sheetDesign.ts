/** Diseño de una ficha técnica: páginas A4 en milímetros desde la esquina del papel. Lo valida y lo imprime el Back; no tiene relación con el generador ZPL. */
import { ATTRIBUTE_PREFIX } from "../labels/labelTemplate.ts";

export type SheetElementType = "texto" | "campo" | "imagen" | "linea" | "rect" | "tabla" | "datos";
export type SheetZone = "cabecera" | "pagina" | "pie";
export interface SheetElement {
  id: string; tipo: SheetElementType; xMm: number; yMm: number; wMm: number; hMm: number;
  locked?: boolean; texto?: string; campo?: string; fontPt?: number; bold?: boolean; italic?: boolean;
  color?: string; fondo?: string; borde?: string; grosorMm?: number; rellenoMm?: number;
  alinear?: "izquierda" | "centro" | "derecha"; vertical?: "arriba" | "medio" | "abajo";
  /** Reduce la letra hasta un 30 % antes de avisar de que no cabe. */
  ajustar?: boolean;
  /** Sin valor no se puede publicar. */
  obligatorio?: boolean;
  origen?: "producto" | "empresa" | "fija"; recurso?: string;
  /** Vacío: todas las características de la clase. */
  atributos?: string[]; mostrarUnidad?: boolean; mostrarCabecera?: boolean; ocultarVacias?: boolean; continuaDe?: string;
  colorCabecera?: string; colorTextoCabecera?: string;
  /** Tabla de un certificado: qué datos enseña y con qué columnas. Lo que no cabe sigue en páginas añadidas. */
  fuente?: string; columnas?: SheetColumn[];
}
export type SheetColumn = { campo: string; titulo: string; ancho: number };
export interface SheetDesign {
  formato: "A4"; orientacion: "vertical" | "horizontal"; margenMm: number; cabeceraMm: number; pieMm: number;
  cabecera: SheetElement[]; pie: SheetElement[]; paginas: { elementos: SheetElement[] }[];
}
/** Plantilla hecha con el Word del cliente: el archivo está en el Back y aquí solo se sabe qué usa. */
export interface SheetWord { formato: "word"; archivo: string; nombre: string; tabla: boolean; campos?: string[]; imagenes?: string[]; tipografias?: string[] }
export type SheetDefinition = SheetDesign | SheetWord;
export const isWord = (d: SheetDefinition | null | undefined): d is SheetWord => d?.formato === "word";
export type SheetAttribute = { code: string; name: string; type: string; unit: string; required: boolean };
export type SheetFields = { fields: Record<string, string>; attributes: SheetAttribute[]; images?: Record<string, string>;
  /** Solo en certificados: tablas de datos con sus columnas, y ensayos que pueden ser columna de la de unidades. */
  tables?: Record<string, { label: string; columns: Record<string, string> }>; tests?: Record<string, string> };
/** Columnas que se pueden poner en una tabla de datos. */
export const columnsOf = (source: string | undefined, catalogue: SheetFields): Record<string, string> => ({ ...(catalogue.tables?.[source ?? ""]?.columns ?? {}), ...(source === "unidad" ? catalogue.tests ?? {} : {}) });

export const pageSize = (d: Pick<SheetDesign, "orientacion">) => (d.orientacion === "horizontal" ? { w: 297, h: 210 } : { w: 210, h: 297 });
export const newId = () => `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const round = (n: number) => Math.round(n * 100) / 100;
export const snap = (n: number, step: number) => round(step ? Math.round(n / step) * step : n);

const GREEN = "#9CC10A", INK = "#1F2937", GREY = "#667085";

/** Punto de partida: se puede publicar tal cual o cambiar entero. */
export function starterDesign(): SheetDesign {
  const el = (tipo: SheetElementType, xMm: number, yMm: number, wMm: number, hMm: number, rest: Partial<SheetElement>): SheetElement => ({ id: newId(), tipo, xMm, yMm, wMm, hMm, ...rest });
  return {
    formato: "A4", orientacion: "vertical", margenMm: 15, cabeceraMm: 32, pieMm: 20,
    cabecera: [
      el("imagen", 15, 10, 45, 16, { origen: "empresa", alinear: "izquierda" }),
      el("texto", 65, 10, 80, 16, { texto: "Ficha técnica", fontPt: 18, bold: true, color: INK, alinear: "centro", vertical: "medio" }),
      el("texto", 145, 10, 50, 16, { texto: "{{ficha.codigo}}\nRevisión {{ficha.revision}}\n{{ficha.fecha}}", fontPt: 8.5, color: GREY, alinear: "derecha", vertical: "medio", ajustar: true }),
      el("linea", 15, 28.5, 180, 1, { color: GREEN, grosorMm: 0.6 }),
    ],
    pie: [
      el("linea", 15, 279, 180, 1, { color: GREEN, grosorMm: 0.3 }),
      el("texto", 15, 281, 130, 6, { texto: "{{empresa.nombre}}", fontPt: 8, color: GREY, vertical: "medio" }),
      el("texto", 145, 281, 50, 6, { texto: "Página {{ficha.pagina}} de {{ficha.paginas}}", fontPt: 8, color: GREY, alinear: "derecha", vertical: "medio" }),
    ],
    paginas: [{ elementos: [
      el("campo", 15, 40, 115, 16, { campo: "{{producto.descripcion}}", fontPt: 16, bold: true, color: INK, ajustar: true }),
      el("texto", 15, 58, 115, 14, { texto: "Referencia: {{producto.codigo}}\nClase: {{producto.clase}}", fontPt: 10, color: GREY }),
      el("imagen", 135, 40, 60, 50, { origen: "producto" }),
      el("texto", 15, 98, 180, 8, { texto: "Características técnicas", fontPt: 12, bold: true, color: INK }),
      el("tabla", 15, 107, 180, 160, { fontPt: 10, mostrarUnidad: true, mostrarCabecera: true }),
    ] }],
  };
}

/** Punto de partida de un certificado propio. El texto es de la empresa: aquí no se afirma nada que no salga de los datos. */
export function starterCertificate(): SheetDesign {
  const el = (tipo: SheetElementType, xMm: number, yMm: number, wMm: number, hMm: number, rest: Partial<SheetElement>): SheetElement => ({ id: newId(), tipo, xMm, yMm, wMm, hMm, ...rest });
  const title = (yMm: number, texto: string) => el("texto", 15, yMm, 180, 7, { texto, fontPt: 11, bold: true, color: INK, vertical: "medio" });
  const cols = (...list: [string, string, number][]): SheetColumn[] => list.map(([campo, titulo, ancho]) => ({ campo, titulo, ancho }));
  return {
    formato: "A4", orientacion: "vertical", margenMm: 15, cabeceraMm: 32, pieMm: 20,
    cabecera: [
      el("imagen", 15, 10, 45, 16, { origen: "empresa", alinear: "izquierda" }),
      el("texto", 62, 10, 86, 16, { texto: "{{certificado.tipo}}", fontPt: 15, bold: true, color: INK, alinear: "centro", vertical: "medio", ajustar: true }),
      el("texto", 148, 10, 47, 16, { texto: "{{certificado.codigo}}\nRevisión {{certificado.revision}}\n{{certificado.fecha}}", fontPt: 8.5, color: GREY, alinear: "derecha", vertical: "medio", ajustar: true }),
      el("linea", 15, 28.5, 180, 1, { color: GREEN, grosorMm: 0.6 }),
    ],
    pie: [
      el("linea", 15, 279, 180, 1, { color: GREEN, grosorMm: 0.3 }),
      el("texto", 15, 281, 130, 6, { texto: "{{empresa.nombre}}", fontPt: 8, color: GREY, vertical: "medio" }),
      el("texto", 145, 281, 50, 6, { texto: "Página {{ficha.pagina}} de {{ficha.paginas}}", fontPt: 8, color: GREY, alinear: "derecha", vertical: "medio" }),
    ],
    paginas: [
      { elementos: [
        el("texto", 15, 36, 88, 26, { texto: "Cliente: {{cliente.nombre}}\n{{cliente.direccion}}\nPedido: {{pedido.codigo}}\nSu referencia: {{pedido.referencia}}", fontPt: 9, color: INK, ajustar: true }),
        el("texto", 107, 36, 88, 26, { texto: "Artículo: {{producto.codigo}}\n{{producto.descripcion}}\nÓrdenes: {{orden.codigos}}\nPlanos: {{orden.planos}}", fontPt: 9, color: INK, ajustar: true }),
        title(66, "Unidades amparadas: {{unidades.cantidad}}"),
        el("datos", 15, 74, 180, 200, { fuente: "unidad", fontPt: 8.5, mostrarCabecera: true, columnas: cols(["numero", "N.º", 8], ["serie", "Serie", 26], ["lote", "Lote", 16], ["orden", "Orden", 20], ["resultado", "Resultado", 30]) }),
      ] },
      { elementos: [
        title(36, "Ensayos e inspecciones"),
        el("datos", 15, 44, 180, 230, { fuente: "ensayo", fontPt: 8, mostrarCabecera: true, columnas: cols(["numero", "N.º", 16], ["nombre", "Ensayo", 24], ["origen", "Origen", 12], ["fecha", "Fecha", 13], ["resultado", "Resultado", 24], ["organismo", "Organismo", 16], ["acta", "Acta", 14]) }),
      ] },
      { elementos: [
        title(36, "Mediciones"),
        el("datos", 15, 44, 180, 230, { fuente: "medida", fontPt: 8, mostrarCabecera: true, columnas: cols(["unidad", "Serie o unidad", 24], ["ensayo", "Ensayo", 24], ["nombre", "Medida", 18], ["valor", "Valor", 12], ["magnitud", "Ud.", 9], ["minimo", "Mín.", 10], ["maximo", "Máx.", 10], ["resultado", "Resultado", 13]) }),
      ] },
      { elementos: [
        title(36, "Materiales consumidos y sus certificados"),
        el("datos", 15, 44, 180, 230, { fuente: "material", fontPt: 8, mostrarCabecera: true, columnas: cols(["codigo", "Artículo", 24], ["cantidad", "Cantidad", 11], ["lote", "Lote", 16], ["serie", "Serie", 20], ["certificados", "Certificados", 28], ["unidades", "Unidades", 24]) }),
      ] },
      { elementos: [
        el("texto", 15, 36, 180, 20, { texto: "Resultado de calidad: {{calidad.resultado}}\nConcesiones: {{calidad.concesiones}}\n{{certificado.notas}}", fontPt: 10, color: INK, ajustar: true }),
        title(62, "Firmas"),
        el("datos", 15, 70, 180, 120, { fuente: "firma", fontPt: 9, mostrarCabecera: true, columnas: cols(["cargo", "Cargo o función", 30], ["parte", "Por", 26], ["nombre", "Nombre", 28], ["fecha", "Fecha", 18], ["firma", "Firma", 38]) }),
      ] },
    ],
  };
}

export function newElement(tipo: SheetElementType, design: SheetDesign, zone: SheetZone): SheetElement {
  const { h } = pageSize(design);
  const size: Record<SheetElementType, [number, number]> = { texto: [70, 8], campo: [70, 8], imagen: [40, 30], linea: [100, 1], rect: [60, 30], tabla: [Math.min(180, pageSize(design).w - 2 * design.margenMm), 80], datos: [Math.min(180, pageSize(design).w - 2 * design.margenMm), 80] };
  const [wMm, hMm] = size[tipo];
  const top = zone === "cabecera" ? 5 : zone === "pie" ? h - design.pieMm + 2 : design.cabeceraMm + 5;
  const base: SheetElement = { id: newId(), tipo, xMm: design.margenMm, yMm: top, wMm, hMm };
  if (tipo === "texto") Object.assign(base, { texto: "Texto", fontPt: 10 });
  if (tipo === "campo") Object.assign(base, { campo: "{{producto.descripcion}}", fontPt: 10 });
  if (tipo === "imagen") base.origen = "producto";
  if (tipo === "linea") Object.assign(base, { color: INK, grosorMm: 0.3 });
  if (tipo === "rect") Object.assign(base, { borde: INK, grosorMm: 0.3 });
  if (tipo === "tabla") Object.assign(base, { fontPt: 10, mostrarUnidad: true, mostrarCabecera: true });
  if (tipo === "datos") Object.assign(base, { fuente: "unidad", fontPt: 8.5, mostrarCabecera: true, columnas: [{ campo: "numero", titulo: "N.º", ancho: 10 }, { campo: "serie", titulo: "Serie", ancho: 40 }, { campo: "resultado", titulo: "Resultado", ancho: 30 }] });
  return fit(base, design);
}

/** Mete el elemento dentro del papel sin cambiar su tamaño salvo que sea mayor. */
export function fit(el: SheetElement, design: Pick<SheetDesign, "orientacion">): SheetElement {
  const { w, h } = pageSize(design), min = el.tipo === "linea" ? 0 : 2;
  el.wMm = round(Math.min(w, Math.max(min, el.wMm)));
  el.hMm = round(Math.min(h, Math.max(min, el.hMm)));
  el.xMm = round(Math.min(w - el.wMm, Math.max(0, el.xMm)));
  el.yMm = round(Math.min(h - el.hMm, Math.max(0, el.yMm)));
  return el;
}

/** Cambia la orientación: el pie sigue abajo y nada queda fuera del papel. */
export function setOrientation(design: SheetDesign, orientacion: SheetDesign["orientacion"]) {
  if (design.orientacion === orientacion) return;
  const before = pageSize(design).h;
  design.orientacion = orientacion;
  const shift = pageSize(design).h - before;
  design.pie.forEach((e) => { e.yMm += shift; });
  allElements(design).forEach((e) => fit(e, design));
}

export const allElements = (d: SheetDesign) => [...d.cabecera, ...d.pie, ...d.paginas.flatMap((p) => p.elementos)];
export function listOf(design: SheetDesign, id: string): { zone: SheetZone; list: SheetElement[] } | null {
  if (design.cabecera.some((e) => e.id === id)) return { zone: "cabecera", list: design.cabecera };
  if (design.pie.some((e) => e.id === id)) return { zone: "pie", list: design.pie };
  const page = design.paginas.find((p) => p.elementos.some((e) => e.id === id));
  return page ? { zone: "pagina", list: page.elementos } : null;
}

export type AlignAction = "left" | "center" | "right" | "top" | "middle" | "bottom" | "distributeX" | "distributeY";
/** Con uno solo, alinea con los márgenes; con varios, entre ellos. Si hay alguno bloqueado no hace nada. */
export function align(elements: SheetElement[], action: AlignAction, design: SheetDesign) {
  if (!elements.length || elements.some((e) => e.locked)) return;
  const { w, h } = pageSize(design), m = design.margenMm, one = elements.length === 1;
  const left = one ? m : Math.min(...elements.map((e) => e.xMm)), right = one ? w - m : Math.max(...elements.map((e) => e.xMm + e.wMm));
  const top = one ? m : Math.min(...elements.map((e) => e.yMm)), bottom = one ? h - m : Math.max(...elements.map((e) => e.yMm + e.hMm));
  if (action === "distributeX" || action === "distributeY") {
    if (elements.length < 3) return;
    const [pos, size, from, to] = action === "distributeX" ? (["xMm", "wMm", left, right] as const) : (["yMm", "hMm", top, bottom] as const);
    const gap = (to - from - elements.reduce((s, e) => s + e[size], 0)) / (elements.length - 1);
    let cursor = from;
    for (const e of [...elements].sort((a, b) => a[pos] - b[pos])) { e[pos] = round(cursor); cursor += e[size] + gap; }
  } else for (const e of elements) {
    if (action === "left") e.xMm = left;
    if (action === "center") e.xMm = (left + right - e.wMm) / 2;
    if (action === "right") e.xMm = right - e.wMm;
    if (action === "top") e.yMm = top;
    if (action === "middle") e.yMm = (top + bottom - e.hMm) / 2;
    if (action === "bottom") e.yMm = bottom - e.hMm;
  }
  elements.forEach((e) => fit(e, design));
}

/** Al quitar tablas, las que las continuaban dejan de hacerlo: el Back no admite una continuación de nada. */
export function removeElements(design: SheetDesign, ids: string[]) {
  const keep = (list: SheetElement[]) => list.filter((e) => !ids.includes(e.id) || e.locked);
  design.cabecera = keep(design.cabecera);
  design.pie = keep(design.pie);
  design.paginas.forEach((p) => { p.elementos = keep(p.elementos); });
  dropBrokenLinks(design);
}
export function removePage(design: SheetDesign, index: number) {
  if (design.paginas.length < 2) return;
  design.paginas.splice(index, 1);
  dropBrokenLinks(design);
}
function dropBrokenLinks(design: SheetDesign) {
  const seen = new Set<string>();
  for (const e of design.paginas.flatMap((p) => p.elementos).filter((x) => x.tipo === "tabla")) {
    if (e.continuaDe && !seen.has(e.continuaDe)) delete e.continuaDe;
    seen.add(e.id);
  }
}
/** Tablas anteriores que ninguna otra continúa. */
export function continuable(design: SheetDesign, id: string): SheetElement[] {
  const tables = design.paginas.flatMap((p) => p.elementos).filter((e) => e.tipo === "tabla");
  const at = tables.findIndex((e) => e.id === id);
  return tables.filter((t, i) => i < at && !tables.some((o) => o.id !== id && o.continuaDe === t.id));
}
/** Copias con identificador nuevo, un poco desplazadas. */
export function duplicate(elements: SheetElement[], design: SheetDesign): SheetElement[] {
  return elements.map((e) => { const copy = { ...JSON.parse(JSON.stringify(e)), id: newId(), xMm: e.xMm + 3, yMm: e.yMm + 3, locked: false } as SheetElement; delete copy.continuaDe; return fit(copy, design); });
}

export const TOKEN = /\{\{\s*([^{}]*?)\s*\}\}/g;
/** Nombre de un campo para enseñarlo en el lienzo; null si no existe en el catálogo. */
export function fieldName(token: string, catalogue: SheetFields): string | null {
  const wrapped = `{{${token}}}`;
  if (wrapped.startsWith(ATTRIBUTE_PREFIX)) {
    const code = token.slice(ATTRIBUTE_PREFIX.length - 2);
    return catalogue.attributes.find((a) => a.code.toUpperCase() === code.toUpperCase())?.name ?? null;
  }
  if (catalogue.fields[token]) return catalogue.fields[token];
  // «unidad.serie»: columna de una tabla, dentro de una fila de un Word.
  const dot = token.indexOf("."), column = dot > 0 ? columnsOf(token.slice(0, dot), catalogue)[token.slice(dot + 1)] : undefined;
  return column ? `${catalogue.tables![token.slice(0, dot)].label}: ${column.toLowerCase()}` : null;
}
/** Trozos del texto para el lienzo: el fijo tal cual y los campos con su nombre. */
export function canvasText(text: string, catalogue: SheetFields): { text: string; field: boolean; unknown: boolean }[] {
  const out: { text: string; field: boolean; unknown: boolean }[] = [];
  let at = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > at) out.push({ text: text.slice(at, m.index), field: false, unknown: false });
    const name = fieldName(m[1], catalogue);
    out.push({ text: name ?? m[0], field: true, unknown: name === null });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), field: false, unknown: false });
  return out;
}
/** Desplegable de campos agrupado como los datos de la ficha. */
export function fieldGroups(catalogue: SheetFields) {
  const group = (label: string, prefix: string) => ({ label, items: Object.entries(catalogue.fields).filter(([k]) => k.startsWith(prefix)).map(([k, name]) => ({ label: name, value: `{{${k}}}` })) });
  return [
    group("Certificado", "certificado."), group("Cliente", "cliente."), group("Pedido de cliente", "pedido."), group("Fabricación", "orden."), group("Unidades", "unidades."), group("Calidad", "calidad."),
    group("Producto", "producto."),
    { label: "Características técnicas", items: catalogue.attributes.map((a) => ({ label: a.unit ? `${a.name} (${a.unit})` : a.name, value: `${ATTRIBUTE_PREFIX}${a.code}}}` })) },
    group("Empresa", "empresa."),
    group("Documento", "ficha."),
  ].filter((g) => g.items.length);
}
/** Campos que se pueden escribir en un Word, agrupados. El número de página no está: se usa el de Word. */
export function wordGroups(catalogue: SheetFields) {
  const groups = fieldGroups({ ...catalogue, fields: Object.fromEntries(Object.entries(catalogue.fields).filter(([k]) => !k.startsWith("ficha.pagina"))) });
  return [
    ...Object.entries(catalogue.tables ?? {}).map(([source, t]) => ({ label: `Tabla: ${t.label.toLowerCase()}`, items: Object.entries(columnsOf(source, catalogue)).map(([k, label]) => ({ label, value: `{{${source}.${k}}}` })) })),
    { label: "Tabla de características", items: [{ label: "Nombre de la característica", value: "{{caracteristica.nombre}}" }, { label: "Valor", value: "{{caracteristica.valor}}" }, { label: "Unidad", value: "{{caracteristica.unidad}}" }] },
    { label: "Imágenes", items: Object.entries(catalogue.images ?? {}).map(([k, label]) => ({ label, value: `{{${k}}}` })) },
    ...groups,
  ].filter((g) => g.items.length);
}
/** Un campo de imagen puede llevar su tamaño máximo en milímetros: {{producto.imagen 60x40 mm}}. Sin alto, el que toque. */
export function sizedImage(token: string, width: number | null, height: number | null): string {
  return width ? token.replace("}}", ` ${width}${height ? `x${height}` : ""} mm}}`) : token;
}
/** Lo que se ha encontrado en el Word, con su nombre; y lo que no existe en el catálogo de la clase. */
export function wordFields(word: SheetWord, catalogue: SheetFields) {
  const known: string[] = [], unknown: string[] = [];
  for (const token of word.campos ?? []) {
    const name = fieldName(token, catalogue);
    if (name) known.push(token.startsWith("empresa.") ? `Empresa: ${name.toLowerCase()}` : name); else unknown.push(`{{${token}}}`);
  }
  if (word.tabla) known.push("Tabla de características");
  for (const image of word.imagenes ?? []) known.push(image === "producto" ? "Imagen del producto" : "Logotipo de la empresa");
  return { known, unknown };
}
const NAMES: Record<SheetElementType, string> = { texto: "Texto", campo: "Campo", imagen: "Imagen", linea: "Línea", rect: "Rectángulo", tabla: "Tabla de características", datos: "Tabla" };
export function elementName(e: SheetElement, catalogue: SheetFields): string {
  if (e.tipo === "imagen") return { producto: "Imagen del producto", empresa: "Logotipo", fija: "Imagen fija" }[e.origen ?? "producto"];
  if (e.tipo === "datos") return `Tabla: ${(catalogue.tables?.[e.fuente ?? ""]?.label ?? "datos").toLowerCase()}`;
  const text = canvasText((e.tipo === "campo" ? e.campo : e.tipo === "texto" ? e.texto : "") ?? "", catalogue).map((p) => p.text).join("").replace(/\s+/g, " ").trim();
  return text ? `${NAMES[e.tipo]}: ${text}` : NAMES[e.tipo];
}
