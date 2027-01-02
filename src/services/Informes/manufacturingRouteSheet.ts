/**
 * Hoja de ruta de fabricación: diseño y dibujo del PDF A4 apaisado.
 *
 * Es una simulación informativa. El plan (órdenes previstas, reservas, consumos, existencias y trazabilidad) lo calcula
 * el Back y llega ya resuelto; este módulo sólo lo dibuja y no conoce ningún artículo concreto. Dibuja contra la
 * interfaz `SheetCanvas`, de modo que el mismo código sirve para jsPDF y para vistas previas de prueba.
 *
 * La ruta de cada orden se lee por etapas. El abastecimiento, los movimientos y la trazabilidad se consultan aparte.
 */

// ------------------------------------------------------------------------------------------------ datos del plan

export interface PlanStep {
  id: string;
  kind: string;
  title: string;
  lines: string[];
  after: string[];
}

export interface PlanOrder {
  role: "MAIN" | "CHILD";
  productCode: string;
  productDescription?: string;
  quantity: number;
  forProductCode?: string | null;
}

export interface PlanCell {
  physical: number;
  reserved: number;
  available: number;
  entry?: number;
  exit?: number;
}

export interface PlanRow {
  label: string;
  bold: boolean;
  tone: string;
  cells: PlanCell[];
}

export interface TraceCard {
  tone: string;
  title: string;
  lines: string[];
}

interface RouteOperation {
  sequence: number;
  phaseCode: string | null;
  description: string;
  minutes: number;
  predecessors: number[];
  requiredMaterials?: string[];
  /** Lo que hay que tener preparado al empezar y lo que se gasta. Un Back anterior no los separa. */
  deliveredMaterials?: string[];
  consumedMaterials?: string[];
  /** Pruebas que se hacen en esta fase. Un Back anterior no las envía. */
  tests?: SheetTest[];
}

interface SheetTest {
  name: string;
  external: boolean;
  mode?: string | null;
  body?: string | null;
}

interface RouteOrder extends PlanOrder {
  stepId: string;
  productDescription: string;
  processCode: string;
  processRevision: string;
  materialPolicy: "COMPLETE" | "BY_OPERATION";
  notes: string[];
  operations: RouteOperation[];
}

export interface MaterialState { code: string; forProductCode: string | null; required: number; available: number; missing: number; action: "RESERVE" | "MAKE" | "PURCHASE"; tracking?: "SERIAL" | "LOT" | "NONE" }
export interface MaterialAvailability { complete: boolean; missing: number; total: number; materials: MaterialState[] }
/** «Hoy falta material: 0,1 DEMO-TUBO-001 por comprar». Nulo si no se puede decir. */
export function availabilityToday(availability: MaterialAvailability | null | undefined, productCode?: string): { text: string; complete: boolean } | null {
  const own = (availability?.materials ?? []).filter((m) => !productCode || m.forProductCode === productCode);
  if (!own.length) return null;
  const missing = own.filter((m) => m.missing > 0);
  if (!missing.length) return { complete: true, text: "Situación hoy: hay existencias libres de todo su material." };
  const list = (action: string, verb: string) => {
    const items = missing.filter((m) => (action === "MAKE") === (m.action === "MAKE")).map((m) => `${fmtNumber(m.missing)} ${m.code}`);
    return items.length ? `${verb} ${items.join(", ")}` : "";
  };
  return { complete: false, text: `Situación hoy: falta ${missing.length === 1 ? "1 material" : `${missing.length} materiales`} de ${own.length}. ${[list("PURCHASE", "Comprar"), list("MAKE", "Fabricar")].filter(Boolean).join(". ")}.` };
}

export interface RoutePlan {
  header: {
    productCode: string;
    productDescription: string;
    quantity: number;
    bomRevision: string | null;
    bomStatus: string | null;
    processCode: string;
    processDescription: string;
    processRevision: string;
    processStatus: string;
    materialPolicy: string;
    useStock: boolean | null;
    /** Sin permiso para consultar existencias: el motivo. Entonces solo hay rutas, tiempos y necesidades brutas. */
    netNeed?: string | null;
  };
  scenario: string[];
  /** Órdenes que se crearían: la principal y cada hija, con su cantidad y a quién sirven. */
  orders?: PlanOrder[];
  steps: PlanStep[];
  stockColumns: { code: string; description: string }[];
  stockRows: PlanRow[];
  traceability: TraceCard[];
  /** Lo que hay hoy de cada material, que no es lo mismo que la norma de cuándo se exige. Nulo sin permiso de existencias. */
  materialAvailability?: MaterialAvailability | null;
  checks: string[];
  warnings: string[];
  blockedByPurchase: boolean | null;
}

export interface SheetOptions {
  /** Una fila por fase y varias órdenes por página. Sin cuadre de almacén ni trazabilidad. */
  condensed?: boolean;
  warehouseName?: string;
  date?: Date;
}

// ------------------------------------------------------------------------------------------------ lienzo

export interface RectStyle {
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  radius?: number;
}

export interface TextStyle {
  size: number;
  bold?: boolean;
  color: string;
  align?: "left" | "center" | "right";
}

/** Superficie de dibujo en puntos (1 pt = 1/72 in). El origen está arriba a la izquierda. */
export interface SheetCanvas {
  readonly width: number;
  readonly height: number;
  pageCount(): number;
  newPage(): void;
  goToPage(index: number): void;
  rect(x: number, y: number, w: number, h: number, style: RectStyle): void;
  /** `y` es la línea base del texto. */
  text(text: string, x: number, y: number, style: TextStyle): void;
  line(x1: number, y1: number, x2: number, y2: number, color: string, width: number, dashed?: boolean): void;
  polygon(points: [number, number][], fill: string): void;
  textWidth(text: string, size: number, bold: boolean): number;
}

// ------------------------------------------------------------------------------------------------ estilo

export const COLORS = {
  brand: "#9cc10a",
  brandDark: "#4f6b0a",
  tableHead: "#435a15",
  ink: "#1f2d29",
  body: "#26332f",
  muted: "#5b6b66",
  connector: "#4a5c58",
  rowA: "#eef3df",
  rowB: "#f6f8f2",
  warn: "#a8540c",
};

interface KindStyle {
  fill: string;
  stroke: string;
  title: string;
}

const KIND_STYLES: Record<string, KindStyle> = {
  OF_MAIN: { fill: "#f3f7e9", stroke: "#a9c554", title: "#1f2d29" },
  OF_CHILD: { fill: "#f3f7e9", stroke: "#a9c554", title: "#1f2d29" },
  OPERATION: { fill: "#f3f7e9", stroke: "#a9c554", title: "#1f2d29" },
  RESERVE: { fill: "#ebf4fb", stroke: "#9bb9d0", title: "#25607f" },
  FINISH: { fill: "#e6f4e9", stroke: "#7db587", title: "#1d5f36" },
  FINISH_MAIN: { fill: "#e6f4e9", stroke: "#7db587", title: "#1d5f36" },
  GATE: { fill: "#fff3e0", stroke: "#e1b26c", title: "#a8540c" },
  PURCHASE: { fill: "#fff3e0", stroke: "#e1b26c", title: "#a8540c" },
  CONSUME: { fill: "#fbeae8", stroke: "#dc9d97", title: "#b3342f" },
  INFO: { fill: "#f1f3f2", stroke: "#b8c2be", title: "#4a5753" },
  NEED: { fill: "#f1f3f2", stroke: "#b8c2be", title: "#4a5753" },
};

const kindStyle = (kind: string): KindStyle => KIND_STYLES[kind] ?? KIND_STYLES.INFO;

const LEGEND: { label: string; style: string }[] = [
  { label: "Procesos y operaciones", style: "OF_MAIN" },
  { label: "Entradas de fabricación", style: "FINISH" },
  { label: "Reservas y suministro", style: "RESERVE" },
  { label: "Esperas, bloqueos y compras", style: "GATE" },
  { label: "Consumos y salidas", style: "CONSUME" },
  { label: "Información auxiliar", style: "INFO" },
];

// ------------------------------------------------------------------------------------------------ medidas

const M = 36; // margen lateral
const HEADER_RULE_Y = 117;
const CONTENT_TOP = 130;
const FOOTER_Y_OFFSET = 22;
const LEGEND_BAND = 20;

const fmtNumber = (value: number | undefined): string => {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 100) / 100;
  return String(r).replace(".", ",");
};

/** jsPDF usa fuentes estándar sin algunos símbolos: se sustituyen por equivalentes seguros. */
export const sanitize = (text: string): string =>
  text
    .replace(/−/g, "-")
    .replace(/[→↓]/g, "->")
    .replace(/—|–/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"');

export function wrapText(
  canvas: SheetCanvas,
  text: string,
  maxWidth: number,
  size: number,
  bold: boolean,
): string[] {
  const out: string[] = [];
  for (const paragraph of sanitize(text).split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      let piece = word;
      // Una palabra más larga que la línea se parte para que nunca se corte el texto.
      while (canvas.textWidth(piece, size, bold) > maxWidth && piece.length > 1) {
        let cut = piece.length - 1;
        while (cut > 1 && canvas.textWidth(piece.slice(0, cut), size, bold) > maxWidth) cut--;
        if (line) {
          out.push(line);
          line = "";
        }
        out.push(piece.slice(0, cut));
        piece = piece.slice(cut);
      }
      const candidate = line ? `${line} ${piece}` : piece;
      if (canvas.textWidth(candidate, size, bold) <= maxWidth) line = candidate;
      else {
        if (line) out.push(line);
        line = piece;
      }
    }
    out.push(line);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ diagrama

interface Box {
  step: PlanStep;
  /** Capa lógica (longitud del camino más largo hasta la raíz). */
  layer: number;
  /** Capa visual: una capa lógica con muchos bloques se reparte en varias filas. */
  vl: number;
  col: number;
  span: number;
  solo: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  page: number;
  title: string[];
  body: BodyLine[];
}

/** Línea del cuerpo de un bloque: las fases de un proceso y sus tiempos se pintan distinto para poder leerlas de un vistazo. */
interface BodyLine {
  text: string;
  kind: "text" | "phase" | "desc" | "time";
}

const PHASE_LINE = /^\d+\s+[A-Z0-9][A-Z0-9-]*\s/;
const TIME_LINE = /^\d+\s*\+\s*\d+\s*\+\s*\d+\s*=\s*\d+\s*min/;
const PHASE_GAP = 3;

const TITLE_SIZE = 10;
const BODY_SIZE = 8;
const BODY_LEADING = 10.8;
const PAD = 11;
const MIN_COLUMN_WIDTH = 170;
const GUTTER = 14;

function boxHeight(box: Box): number {
  return 8 + box.title.length * 13 + 3 + box.body.length * BODY_LEADING + box.body.filter((l) => l.kind === "phase").length * PHASE_GAP + 9;
}

/** Capa de cada bloque: la más larga de sus precedentes más uno. */
function computeLayers(steps: Pick<PlanStep, "id" | "after">[]): Map<string, number> {
  const layer = new Map<string, number>();
  const known = new Set(steps.map((s) => s.id));
  steps.forEach((s) => layer.set(s.id, 0));
  for (let pass = 0; pass <= steps.length; pass++) {
    let changed = false;
    for (const s of steps) {
      for (const p of s.after) {
        if (!known.has(p)) continue;
        const wanted = (layer.get(p) ?? 0) + 1;
        if (wanted > (layer.get(s.id) ?? 0)) {
          layer.set(s.id, wanted);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  return layer;
}

interface DiagramLayout {
  boxes: Box[];
  pages: number;
}

/**
 * Reparte columnas y capas, calcula alturas dinámicas y pagina por filas. Una capa con más bloques que columnas
 * caben a un ancho legible se reparte en varias filas; un bloque hereda la columna de su precedente.
 */
function layoutDiagram(canvas: SheetCanvas, steps: PlanStep[], top: number, bottom: number): DiagramLayout {
  const width = canvas.width - 2 * M;
  const maxCols = Math.max(1, Math.min(5, Math.floor((width + GUTTER) / (MIN_COLUMN_WIDTH + GUTTER))));
  const layers = computeLayers(steps);
  const byId = new Map<string, Box>();
  const order = [...steps].sort((a, b) => (layers.get(a.id)! - layers.get(b.id)!) || steps.indexOf(a) - steps.indexOf(b));
  const layerCount = Math.max(0, ...Array.from(layers.values())) + 1;
  const members: Box[][] = Array.from({ length: layerCount }, () => []);
  for (const step of order) {
    const box: Box = { step, layer: layers.get(step.id)!, vl: 0, col: 0, span: 1, solo: false, x: 0, y: 0, w: 0, h: 0, page: 0, title: [], body: [] };
    byId.set(step.id, box);
    members[box.layer].push(box);
  }

  // Columnas y filas dentro de cada capa lógica.
  const rowsOf: number[] = [];
  let columns = 1;
  members.forEach((layer, index) => {
    rowsOf[index] = 1;
    if (layer.length === 1) {
      layer[0].solo = true;
      return;
    }
    const used = new Set<number>();
    for (const box of layer) {
      const parents = box.step.after.map((id) => byId.get(id)).filter((b): b is Box => !!b && !b.solo);
      const parentCols = parents.map((p) => p.col);
      let raw = parentCols.length ? Math.min(...parentCols) : 0;
      if (parentCols.length > 1 && new Set(parentCols).size > 1) {
        box.span = Math.min(maxCols, Math.max(...parentCols) - Math.min(...parentCols) + 1);
      }
      for (;;) {
        const cells = Array.from({ length: box.span }, (_, i) => raw + i);
        const crossesRow = Math.floor(raw / maxCols) !== Math.floor((raw + box.span - 1) / maxCols);
        if (!crossesRow && !cells.some((c) => used.has(c))) break;
        raw++;
      }
      for (let i = 0; i < box.span; i++) used.add(raw + i);
      box.col = raw % maxCols;
      box.vl = Math.floor(raw / maxCols); // fila dentro de la capa; se convierte en capa visual abajo
      rowsOf[index] = Math.max(rowsOf[index], box.vl + 1);
      columns = Math.max(columns, box.col + box.span);
    }
  });
  let base = 0;
  const visual: Box[][] = [];
  members.forEach((layer, index) => {
    for (const box of layer) box.vl = base + (box.solo ? 0 : box.vl);
    base += rowsOf[index];
  });
  for (let i = 0; i < base; i++) visual.push([]);
  for (const box of order.map((s) => byId.get(s.id)!)) visual[box.vl].push(box);

  const colWidth = (width - (columns - 1) * GUTTER) / columns;
  for (const box of byId.values()) {
    if (box.solo) {
      const lines = [`${box.step.id}  ·  ${box.step.title}`, ...box.step.lines];
      const needed = Math.max(...lines.map((l, i) => canvas.textWidth(sanitize(l), i === 0 ? TITLE_SIZE : BODY_SIZE, i === 0)));
      box.w = Math.min(width, Math.max(width * 0.42, needed + 2 * PAD + 70));
      box.x = M + (width - box.w) / 2;
    } else {
      box.w = colWidth * box.span + GUTTER * (box.span - 1);
      box.x = M + box.col * (colWidth + GUTTER);
    }
    const inner = box.w - 2 * PAD;
    box.title = wrapText(canvas, `${box.step.id}  ·  ${box.step.title}`, inner, TITLE_SIZE, true);
    box.body = box.step.lines.flatMap((l, index, all): BodyLine[] => {
      // Una fase es la línea «10 CODIGO descripción» seguida de su línea de tiempos («8 + 3 + 0 = 11 min»); así no se confunde con «1 ART desde almacén».
      const phase = PHASE_LINE.test(l) && TIME_LINE.test(all[index + 1] ?? "") ? l.match(/^(\d+\s+[A-Z0-9][A-Z0-9-]*)\s+(.*)$/) : null;
      if (phase) {
        // Fase: su número y código en negrita, y debajo su descripción (con «tras N») y sus tiempos.
        return [
          { text: phase[1], kind: "phase" },
          ...wrapText(canvas, phase[2], inner - 10, BODY_SIZE, false).map((text): BodyLine => ({ text, kind: "desc" })),
        ];
      }
      const kind = TIME_LINE.test(l) ? "time" : "text";
      return wrapText(canvas, l, inner - (kind === "time" ? 10 : 0), BODY_SIZE, false).map((text): BodyLine => ({ text, kind }));
    });
    box.h = boxHeight(box);
  }

  // Alturas por fila y huecos: se comprime el hueco antes de paginar.
  const heights = visual.map((row) => Math.max(0, ...row.map((b) => b.h)));
  const total = (gap: number) => heights.reduce((a, b) => a + b, 0) + gap * Math.max(0, visual.length - 1);
  let gap = 30;
  const available = bottom - top;
  while (gap > 18 && total(gap) > available) gap -= 2;
  const paginate = total(gap) > available;
  if (paginate) gap = 40; // sitio para «sigue en» (debajo del bloque) y «viene de» (encima del siguiente) sin pisarse
  let page = 0;
  let y = top;
  visual.forEach((row, index) => {
    if (paginate && index > 0 && y + heights[index] > bottom) {
      page++;
      y = top + 16; // reserva para la etiqueta «viene de»
    }
    for (const box of row) {
      box.page = page;
      box.y = y;
    }
    y += heights[index] + gap;
  });
  return { boxes: order.map((s) => byId.get(s.id)!), pages: page + 1 };
}

function drawBox(canvas: SheetCanvas, box: Box): void {
  const style = kindStyle(box.step.kind);
  canvas.rect(box.x, box.y, box.w, box.h, { fill: style.fill, stroke: style.stroke, lineWidth: 1.3, radius: 7 });
  let y = box.y + 8 + 9;
  for (const line of box.title) {
    canvas.text(line, box.x + PAD, y, { size: TITLE_SIZE, bold: true, color: style.title });
    y += 13;
  }
  y += 1;
  for (const line of box.body) {
    if (line.kind === "phase") {
      y += PHASE_GAP;
      canvas.text(line.text, box.x + PAD, y, { size: BODY_SIZE, bold: true, color: style.title });
    } else if (line.kind === "desc") {
      canvas.text(line.text, box.x + PAD + 10, y, { size: BODY_SIZE, color: COLORS.body });
    } else if (line.kind === "time") {
      canvas.text(line.text, box.x + PAD + 10, y, { size: BODY_SIZE - 0.4, color: COLORS.muted });
    } else {
      canvas.text(line.text, box.x + PAD, y, { size: BODY_SIZE, color: COLORS.body });
    }
    y += BODY_LEADING;
  }
}

function arrowHead(canvas: SheetCanvas, x: number, y: number): void {
  canvas.polygon(
    [
      [x, y],
      [x - 3.6, y - 6.5],
      [x + 3.6, y - 6.5],
    ],
    COLORS.connector,
  );
}

/** Recorta un texto con puntos suspensivos para que nunca se salga del ancho dado. */
function fit(canvas: SheetCanvas, text: string, maxWidth: number, size: number, bold = false): string {
  const clean = sanitize(text);
  if (canvas.textWidth(clean, size, bold) <= maxWidth) return clean;
  let cut = clean.length;
  while (cut > 1 && canvas.textWidth(`${clean.slice(0, cut)}...`, size, bold) > maxWidth) cut--;
  return `${clean.slice(0, cut).trimEnd()}...`;
}

/**
 * Conectores ortogonales en bus. Un tramo largo se desplaza a la calle entre columnas para no atravesar bloques de
 * las filas intermedias; los que cruzan de página se señalan con etiquetas «sigue en» y «viene de».
 */
function drawConnectors(canvas: SheetCanvas, layout: DiagramLayout): void {
  const byId = new Map(layout.boxes.map((b) => [b.step.id, b]));
  const incoming = new Map<string, Box[]>();
  const outgoing = new Map<string, Box[]>();
  for (const t of layout.boxes) {
    for (const id of t.step.after) {
      const s = byId.get(id);
      if (!s) continue;
      incoming.set(t.step.id, [...(incoming.get(t.step.id) ?? []), s]);
      outgoing.set(s.step.id, [...(outgoing.get(s.step.id) ?? []), t]);
    }
  }
  const draw = (points: [number, number][]) => {
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i - 1];
      const [x2, y2] = points[i];
      if (Math.abs(x1 - x2) > 0.01 || Math.abs(y1 - y2) > 0.01) canvas.line(x1, y1, x2, y2, COLORS.connector, 1.5);
    }
  };
  const crossPage: { s: Box; t: Box }[] = [];

  for (const t of layout.boxes) {
    for (const s of incoming.get(t.step.id) ?? []) {
      if (s.page !== t.page) {
        crossPage.push({ s, t });
        continue;
      }
      canvas.goToPage(t.page);
      const sx = s.x + s.w / 2;
      const sy = s.y + s.h;
      const adjacent = t.vl === s.vl + 1;
      const sourceFan = (outgoing.get(s.step.id) ?? []).length > 1;
      let tx = t.x + t.w / 2;
      if (adjacent && sx > t.x + 12 && sx < t.x + t.w - 12) tx = sx;
      let busX = sx;
      for (const b of layout.boxes) {
        if (b.page === t.page && b.vl > s.vl && b.vl < t.vl && busX > b.x - 6 && busX < b.x + b.w + 6) busX = b.x + b.w + GUTTER / 2 + 2;
      }
      const yB = t.y - 14;
      const lateral = Math.abs(busX - sx) > 0.5;
      const yA = sourceFan && (lateral || Math.abs(sx - tx) > 0.5) ? sy + 13 : sy;
      const points: [number, number][] = [[sx, sy]];
      if (yA !== sy) points.push([sx, yA], [busX, yA]);
      else if (lateral) points.push([busX, sy]);
      if (Math.abs(busX - tx) > 0.5 || yB !== t.y - 14) points.push([busX, yB], [tx, yB]);
      points.push([tx, t.y - 6.5]);
      draw(points);
      arrowHead(canvas, tx, t.y);
    }
  }

  const leaving = new Map<string, Box[]>();
  const arriving = new Map<string, Box[]>();
  for (const { s, t } of crossPage) {
    leaving.set(s.step.id, [...(leaving.get(s.step.id) ?? []), t]);
    arriving.set(t.step.id, [...(arriving.get(t.step.id) ?? []), s]);
  }
  const summarize = (list: Box[]): string => {
    const pages = Array.from(new Set(list.map((b) => b.page + 1))).sort((a, b) => a - b);
    const ids = list.map((b) => b.step.id);
    return ids.length <= 3 ? `${ids.join(", ")} (pág. ${pages.join(", ")})` : `${ids.length} bloques (pág. ${pages.join(", ")})`;
  };
  for (const box of layout.boxes) {
    const out = leaving.get(box.step.id);
    if (out) {
      canvas.goToPage(box.page);
      const x = box.x + box.w / 2;
      canvas.line(x, box.y + box.h, x, box.y + box.h + 9, COLORS.connector, 1.5);
      canvas.text(fit(canvas, `sigue en ${summarize(out)}`, box.w - 6, 7), x, box.y + box.h + 18, { size: 7, color: COLORS.warn, align: "center" });
    }
    const inn = arriving.get(box.step.id);
    if (inn) {
      canvas.goToPage(box.page);
      const x = box.x + box.w / 2;
      canvas.text(fit(canvas, `viene de ${summarize(inn)}`, box.w, 7), x, box.y - 13, { size: 7, color: COLORS.warn, align: "center" });
      canvas.line(x, box.y - 9, x, box.y - 6.5, COLORS.connector, 1.5);
      arrowHead(canvas, x, box.y);
    }
  }
}

function drawLegend(canvas: SheetCanvas, y: number): void {
  let x = M;
  for (const item of LEGEND) {
    const style = kindStyle(item.style);
    canvas.rect(x, y - 7, 11, 8, { fill: style.fill, stroke: style.stroke, lineWidth: 1, radius: 2 });
    canvas.text(item.label, x + 15, y, { size: 6.8, color: COLORS.muted });
    x += 15 + canvas.textWidth(item.label, 6.8, false) + 14;
  }
}

// ------------------------------------------------------------------------------------------------ cabecera y pie

function drawHeader(canvas: SheetCanvas, plan: RoutePlan, options: SheetOptions, title: string, subtitle: string[]): void {
  const h = plan.header;
  canvas.text("KiwiKERP  /  FABRICACIÓN", M, 36, { size: 9, bold: true, color: COLORS.brandDark });
  const draft = h.bomStatus === "DRAFT" || h.processStatus === "DRAFT";
  const revision = h.bomRevision ? `BOM REV. ${h.bomRevision}` : `PROCESO REV. ${h.processRevision}`;
  const status = draft ? "BORRADOR" : "VIGENTE";
  canvas.text(sanitize(`SIMULACIÓN  •  ${revision}  •  ${status}`), canvas.width - M, 36, {
    size: 8,
    bold: true,
    color: draft ? COLORS.warn : COLORS.muted,
    align: "right",
  });
  canvas.text(sanitize(title), M, 68, { size: 24, bold: true, color: COLORS.ink });
  subtitle.forEach((line, i) =>
    canvas.text(fit(canvas, line, canvas.width - 2 * M, 8.6, i === 2), M, 84 + i * 12, {
      size: 8.6,
      // La línea de las órdenes que se crean va en negrita y en el color de la marca: es lo primero que se quiere saber.
      bold: i === 2,
      color: i === 2 ? COLORS.brandDark : COLORS.muted,
    }),
  );
  canvas.line(M, HEADER_RULE_Y, canvas.width - M, HEADER_RULE_Y, COLORS.brand, 2);
  void options;
}

function drawFooters(canvas: SheetCanvas, plan: RoutePlan): void {
  const total = canvas.pageCount();
  for (let i = 0; i < total; i++) {
    canvas.goToPage(i);
    const y = canvas.height - FOOTER_Y_OFFSET;
    canvas.text(sanitize(`${plan.header.productCode}  •  Simulación informativa, no ejecución real`), M, y, { size: 7.5, color: COLORS.muted });
    canvas.text(`Página ${i + 1}/${total}`, canvas.width - M, y, { size: 7.5, color: COLORS.muted, align: "right" });
  }
}

const formatDate = (date: Date): string =>
  `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;

function statusLabel(status: string | null): string {
  if (status === "DRAFT") return "borrador";
  if (status === "ACTIVE") return "vigente";
  if (status === "OBSOLETE") return "obsoleta";
  return status ? status.toLowerCase() : "";
}

function headerLines(plan: RoutePlan, options: SheetOptions): string[] {
  const h = plan.header;
  const bom = h.bomRevision ? `Lista de materiales rev. ${h.bomRevision} (${statusLabel(h.bomStatus)})` : "Sin lista de materiales";
  const first = `${h.productCode} — ${h.productDescription} · ${fmtNumber(h.quantity)} ud · ${bom} · Proceso ${h.processCode} rev. ${h.processRevision} (${statusLabel(h.processStatus)}) · ${formatDate(options.date ?? new Date())}`;
  const scenario = plan.scenario.length ? ` · ${plan.scenario.join(" · ")}` : "";
  const second = `Escenario: fabricación para almacén${options.warehouseName ? ` (${options.warehouseName})` : ""} · ${
    h.useStock ? "aprovechando existencias disponibles" : "simulación de fabricación completa"
  }${scenario}`;
  return [first, second];
}

/** «Se crearían 3 órdenes: …»: cuántas OF salen y para quién es cada una. Solo en la primera página. */
function ordersLine(plan: RoutePlan, options: SheetOptions): string | null {
  if (plan.header.netNeed) return plan.header.netNeed;
  const orders = plan.orders ?? [];
  if (!orders.length) return null;
  // De «ALM-PRIN - Almacen Principal» basta el código para que la línea quepa.
  const warehouse = options.warehouseName ? options.warehouseName.split(/\s+[-–—]\s+/)[0] : "";
  const destination = warehouse ? `almacén ${warehouse}` : "almacén";
  const lead = `Se crearían ${orders.length} ${orders.length === 1 ? "orden" : "órdenes"}:`;
  const parts = orders.map((o) =>
    o.role === "MAIN"
      ? `${o.productCode} ×${fmtNumber(o.quantity)} para ${destination}`
      : `${o.productCode} ×${fmtNumber(o.quantity)} para ${o.forProductCode && o.forProductCode !== plan.header.productCode ? `la OF de ${o.forProductCode}` : "la principal"}`,
  );
  return `${lead} ${parts.join("  ·  ")}`;
}

// ------------------------------------------------------------------------------------------------ ruta por etapas

function operationStages(operations: RouteOperation[]): RouteOperation[][] {
  const stages = new Map<number, RouteOperation[]>();
  const levels = computeLayers(operations.map((operation) => ({
    id: String(operation.sequence),
    after: operation.predecessors.map(String),
  })));
  for (const operation of [...operations].sort((a, b) => a.sequence - b.sequence)) {
    const level = levels.get(String(operation.sequence)) ?? 0;
    const stage = stages.get(level) ?? [];
    stage.push(operation);
    stages.set(level, stage);
  }
  return [...stages.entries()].sort(([a], [b]) => a - b).map(([, stage]) => stage);
}

/** «Orden de fabricación 1 de 3 · Principal · PC-PRO-I5-001 ×1» y con qué otras órdenes se relaciona. */
function orderIdentity(orders: RouteOrder[], order: RouteOrder, gross: boolean): { title: string; relation: string } {
  const main = order.role === "MAIN";
  if (gross) {
    const own = orders.filter((other) => other !== order && other.forProductCode === order.productCode).map((other) => other.productCode);
    return {
      title: `Ruta ${orders.indexOf(order) + 1} de ${orders.length} · ${main ? "Principal" : "Componente"} · ${order.productCode} ×${fmtNumber(order.quantity)}${main ? "" : " (necesidad bruta)"}`,
      relation: [main ? "" : `Componente de ${order.forProductCode ?? "la principal"}.`, own.length ? `Componentes con ruta propia: ${own.join(", ")}.` : ""].filter(Boolean).join(" "),
    };
  }
  const children = orders.filter((other) => other !== order && other.forProductCode === order.productCode).map((other) => `${other.productCode} ×${fmtNumber(other.quantity)}`);
  const relation = [
    main ? "" : `Fabrica un componente para la OF de ${order.forProductCode ?? "la principal"}.`,
    children.length ? `Necesita lo que fabrican sus OF hijas: ${children.join(", ")}.` : main ? "No necesita órdenes hijas." : "",
  ].filter(Boolean).join(" ");
  return { title: `Orden de fabricación ${orders.indexOf(order) + 1} de ${orders.length} · ${main ? "Principal" : "Hija"} · ${order.productCode} ×${fmtNumber(order.quantity)}`, relation };
}

const WAITS: Record<string, string> = { HOLD: "punto de parada", WITNESS: "punto de presencia", DOCUMENT: "control documental" };
/**
 * Pruebas de una fase, agrupadas: «6 inspecciones externas, punto de parada» y debajo sus nombres. Lo que es igual en todas va en el título; si no, con cada una.
 */
export function testGroups(tests: SheetTest[]): { title: string; items: string[]; external: boolean }[] {
  return [false, true].flatMap((external) => {
    const group = tests.filter((test) => test.external === external);
    if (!group.length) return [];
    const details = group.map((test) => (external ? [WAITS[test.mode ?? ""], test.body].filter(Boolean).join(", ") : ""));
    const same = details.every((detail) => detail === details[0]);
    const count = external ? (group.length === 1 ? "Inspección externa" : `${group.length} inspecciones externas`) : group.length === 1 ? "Prueba en fábrica" : `${group.length} pruebas en fábrica`;
    return [{ external, title: same && details[0] ? `${count}, ${details[0]}` : count, items: group.map((test, i) => (same || !details[i] ? test.name : `${test.name} (${details[i]})`)) }];
  });
}
const TEST_COLOR = "#25607f";
/** «Prueba interna · 17,6 bar»: el valor, si el nombre acaba en uno, se lee aparte. Mismo criterio que Pn_PruebasFase.vue. */
export function splitValue(name: string): { title: string; value: string } {
  const match = /^(.+?) · (\d\S*(?: \S+){0,2})$/.exec(name);
  return match ? { title: match[1], value: match[2] } : { title: name, value: "" };
}

/** «Preparar: A, B» y «Gasta: C». Lo que se prepara y se gasta en la misma fase se dice una vez. */
export function materialLines(operation: Pick<RouteOperation, "requiredMaterials" | "deliveredMaterials" | "consumedMaterials">): string[] {
  const delivered = operation.deliveredMaterials ?? [], consumed = operation.consumedMaterials ?? [];
  if (!delivered.length && !consumed.length) return operation.requiredMaterials?.length ? [`Material: ${operation.requiredMaterials.join(", ")}`] : [];
  const early = delivered.filter((code) => !consumed.includes(code));
  return [early.length ? `Preparar: ${early.join(", ")}` : "", consumed.length ? `Gasta: ${consumed.join(", ")}` : ""].filter(Boolean);
}

function drawOrderRoutes(canvas: SheetCanvas, plan: RoutePlan, orders: RouteOrder[], options: SheetOptions): void {
  const width = canvas.width - 2 * M;
  const gap = 9;
  const columnWidth = (width - 3 * gap) / 4;
  const bottom = canvas.height - 44;
  const date = formatDate(options.date ?? new Date());

  const netNeed = plan.header.netNeed;

  for (const order of orders) {
    const main = order.role === "MAIN";
    let firstPage = true;
    function startPage() {
      if (!main || !firstPage) canvas.newPage();
      const title = main && firstPage ? "Hoja de ruta de fabricación" : main ? "Ruta de la OF principal" : netNeed ? "Ruta del componente" : "Ruta de la OF hija";
      const process = `Proceso ${order.processCode} · Rev. ${order.processRevision} · ${fmtNumber(order.quantity)} ud · ${date}`;
      const parent = order.forProductCode ? ` · Para ${order.forProductCode}` : " · OF principal";
      const overview = main && firstPage ? ordersLine(plan, options) : null;
      drawHeader(canvas, plan, options, title, [
        `${order.productCode} - ${order.productDescription}${parent}`,
        process,
        ...(overview ? [overview] : []),
      ]);
      let y = CONTENT_TOP;
      if (firstPage) {
        const note = netNeed ? `${netNeed}.` : order.materialPolicy === "BY_OPERATION"
          ? "Norma: disponibilidad por operación. Cada fase exige su material al empezar."
          : "Norma: disponibilidad completa. La orden no empieza hasta tener reservado todo su material.";
        const reading = "Las fases de una misma etapa pueden ir en paralelo. «Tras 20 + 30» exige terminar ambas.";
        const identity = orderIdentity(orders, order, !!netNeed);
        const today = netNeed ? null : availabilityToday(plan.materialAvailability, order.productCode);
        canvas.rect(M, y, width, today ? 82 : 68, { fill: COLORS.rowA, radius: 5 });
        // El número no existe hasta crear las órdenes: se deja sitio para anotarlo a mano.
        const slot = 190;
        if (main || !netNeed) {
          canvas.text("N.º de OF:", canvas.width - M - slot, y + 18, { size: 10, bold: true, color: COLORS.brandDark });
          canvas.line(canvas.width - M - slot + 56, y + 20, canvas.width - M - 11, y + 20, COLORS.muted, 0.8);
          canvas.text("Se asigna al crear la orden", canvas.width - M - slot + 56, y + 31, { size: 7.5, color: COLORS.muted });
        }
        canvas.text(fit(canvas, identity.title, width - slot - 24, 11.5, true), M + 11, y + 17, { size: 11.5, bold: true, color: COLORS.ink });
        canvas.text(fit(canvas, identity.relation, width - slot - 24, 9.5), M + 11, y + 31, { size: 9.5, color: COLORS.body });
        canvas.text(note, M + 11, y + 46, { size: 9.5, bold: true, color: COLORS.brandDark });
        if (today) canvas.text(fit(canvas, today.text, width - 22, 9.5, true), M + 11, y + 60, { size: 9.5, bold: true, color: today.complete ? COLORS.brandDark : COLORS.warn });
        canvas.text(reading, M + 11, y + (today ? 74 : 60), { size: 9.5, color: COLORS.body });
        y += today ? 95 : 81;
      }
      firstPage = false;
      return y;
    }

    let y = startPage();
    const stages = operationStages(order.operations);
    if (!stages.length) canvas.text("Esta orden no tiene fases definidas en su proceso de fabricación.", M, y + 12, { size: 10.5, bold: true, color: COLORS.warn });
    for (let first = 0; first < stages.length; first += 4) {
      const columns = stages.slice(first, first + 4).map((stage, offset) => ({
        index: first + offset,
        next: 0,
        cards: stage.map((operation) => {
          const label = `${operation.sequence}${operation.phaseCode ? ` · ${operation.phaseCode}` : ""}`;
          const title = wrapText(canvas, label, columnWidth - 20, 10.8, true);
          const body = wrapText(canvas, operation.description, columnWidth - 20, 10, false);
          const depends = operation.predecessors.length
            ? `Tras ${operation.predecessors.join(" + ")}`
            : "Sin fases previas";
          const conditions = wrapText(canvas, depends, columnWidth - 20, 9.3, true);
          const materials = materialLines(operation).flatMap((text) => wrapText(canvas, text, columnWidth - 20, 9.3, true));
          const tests = testGroups(operation.tests ?? []).flatMap((group) => [
            ...wrapText(canvas, group.title, columnWidth - 20, 9.3, true).map((text) => ({ text, bold: true })),
            ...group.items.flatMap((item) => wrapText(canvas, item, columnWidth - 28, 9.3, false).map((text) => ({ text, bold: false }))),
          ]);
          return {
            title,
            body,
            conditions,
            materials,
            tests,
            timing: operation.minutes > 0 ? `${fmtNumber(operation.minutes)} min previstos` : "Tiempo sin definir",
            height: 27 + title.length * 13 + body.length * 12 + (conditions.length + materials.length + tests.length) * 11,
          };
        }),
      }));

      while (columns.some((column) => column.next < column.cards.length)) {
        const active = columns.filter((column) => column.next < column.cards.length);
        const tallestFirst = Math.max(...active.map((column) => column.cards[column.next].height));
        if (y + 17 + tallestFirst > bottom) y = startPage();
        let nextRow = y;
        for (const column of active) {
          const x = M + (column.index - first) * (columnWidth + gap);
          const label = column.index === 0 ? "INICIO" : `ETAPA ${column.index + 1}`;
          const qualifier = column.next > 0 ? " · CONT." : column.cards.length > 1 ? " · PARALELO" : "";
          canvas.text(label + qualifier, x, y + 9, { size: 9.2, bold: true, color: COLORS.brandDark });
          let cardTop = y + 17;
          do {
            const card = column.cards[column.next];
            canvas.rect(x, cardTop, columnWidth, card.height, { fill: "#f9fbf4", stroke: "#d1dfae", radius: 5 });
            canvas.line(x + 2, cardTop + 6, x + 2, cardTop + card.height - 6, COLORS.brand, 2.4);
            let baseline = cardTop + 15;
            function lines(values: string[], size: number, bold: boolean, color: string, leading: number) {
              for (const line of values) {
                canvas.text(line, x + 10, baseline, { size, bold, color });
                baseline += leading;
              }
            }
            lines(card.title, 10.8, true, COLORS.ink, 13);
            lines(card.body, 10, false, COLORS.body, 12);
            lines(card.conditions, 9.3, true, COLORS.brandDark, 11);
            lines(card.materials, 9.3, true, COLORS.warn, 11);
            for (const test of card.tests) {
              canvas.text(test.text, x + (test.bold ? 10 : 18), baseline, { size: 9.3, bold: test.bold, color: test.bold ? TEST_COLOR : COLORS.body });
              baseline += 11;
            }
            lines([card.timing], 8.6, false, COLORS.muted, 10);
            cardTop += card.height + 6;
            column.next++;
          } while (column.next < column.cards.length && cardTop + column.cards[column.next].height <= bottom);
          nextRow = Math.max(nextRow, cardTop);
        }
        y = nextRow + 9;
      }
    }
  }
}

const LABEL_WIDTH = 122;
const PHANTOM = /^Conjunto fantasma (.+) desplegado: sin stock ni orden propia\.$/;
/** Los avisos de conjuntos fantasma dicen todos lo mismo: basta la lista de códigos, sin repetir los que salen en varias ramas. */
export function splitPhantoms(notes: string[]): { phantoms: string[]; rest: string[] } {
  const phantoms = new Set<string>(), rest: string[] = [];
  for (const note of notes) {
    const code = note.trim().match(PHANTOM)?.[1];
    if (code) phantoms.add(code);
    else rest.push(note);
  }
  return { phantoms: [...phantoms], rest };
}
/** Cuántas columnas iguales caben para que ningún elemento se parta. */
function fitColumns(needed: number, width: number, max: number): number {
  return Math.max(1, Math.min(max, Math.floor(width / needed)));
}

interface TestTable { title: string; external: boolean; rows: { lines: string[]; value: string }[][]; heights: number[]; columns: number; width: number; height: number }
const TEST_SIZE = 8.4, TEST_LEADING = 10, TEST_HEAD = 14;
/** Pruebas de una fase como tablas pequeñas: las que caben una al lado de otra, para no alargar la hoja. */
function testTables(canvas: SheetCanvas, tests: SheetTest[], width: number): TestTable[] {
  return testGroups(tests).map((group) => {
    const items = group.items.map(splitValue);
    const needed = Math.max(...items.map((item) => canvas.textWidth(sanitize(item.title), TEST_SIZE, false) + (item.value ? canvas.textWidth(sanitize(item.value), TEST_SIZE, true) + 12 : 0))) + 16;
    const columns = Math.min(items.length, fitColumns(needed, width, 3));
    const cell = width / columns;
    const cells = items.map((item) => ({ value: item.value, lines: wrapText(canvas, item.title, cell - 16 - (item.value ? canvas.textWidth(sanitize(item.value), TEST_SIZE, true) + 12 : 0), TEST_SIZE, false) }));
    // Se lee de arriba abajo, columna a columna.
    const count = Math.ceil(cells.length / columns);
    const rows = Array.from({ length: count }, (_, r) => Array.from({ length: columns }, (_, c) => cells[c * count + r]).filter(Boolean));
    const heights = rows.map((row) => Math.max(...row.map((item) => item.lines.length)) * TEST_LEADING + 4);
    return { title: group.title, external: group.external, rows, heights, columns, width, height: TEST_HEAD + heights.reduce((a, b) => a + b, 0) };
  });
}
function drawTestTable(canvas: SheetCanvas, table: TestTable, x: number, y: number): void {
  const tone = table.external ? { head: "#fbe3c4", stripe: "#fdf5ea", line: "#e1b26c", text: COLORS.warn } : { head: "#d5e8f4", stripe: "#f0f7fb", line: "#9bb9d0", text: TEST_COLOR };
  canvas.rect(x, y, table.width, table.height, { fill: "#ffffff" });
  canvas.rect(x, y, table.width, TEST_HEAD, { fill: tone.head });
  canvas.text(fit(canvas, table.title, table.width - 16, TEST_SIZE, true), x + 8, y + 10, { size: TEST_SIZE, bold: true, color: tone.text });
  const cell = table.width / table.columns;
  let top = y + TEST_HEAD;
  table.rows.forEach((row, r) => {
    if (r % 2) canvas.rect(x, top, table.width, table.heights[r], { fill: tone.stripe });
    row.forEach((item, c) => {
      item.lines.forEach((text, i) => canvas.text(text, x + c * cell + 8, top + 9.6 + i * TEST_LEADING, { size: TEST_SIZE, color: COLORS.body }));
      if (item.value) canvas.text(sanitize(item.value), x + (c + 1) * cell - 8, top + 9.6, { size: TEST_SIZE, bold: true, color: COLORS.ink, align: "right" });
    });
    top += table.heights[r];
  });
  for (let c = 1; c < table.columns; c++) canvas.line(x + c * cell, y + TEST_HEAD, x + c * cell, y + table.height, tone.line, 0.4);
  canvas.rect(x, y, table.width, table.height, { stroke: tone.line, lineWidth: 0.7 });
}

/** Artículos en rejilla: cada código en su columna, con la cantidad pegada para que no se confunda con el siguiente. */
interface ItemGrid { cells: { code: string; quantity: string }[]; columns: number }
function itemGrid(canvas: SheetCanvas, items: { code: string; quantity: string }[], width: number, size: number): ItemGrid | null {
  const needed = Math.max(...items.map((item) => canvas.textWidth(sanitize(item.code), size, false) + (item.quantity ? canvas.textWidth(`×${item.quantity}`, size, true) + 7 : 0))) + 14;
  // Un código larguísimo no cabe en una columna: mejor el texto corrido, que lo parte.
  return needed > width / 2 ? null : { cells: items, columns: fitColumns(needed, width, 8) };
}
/** Reparte artículos en líneas sin separar un código de su cantidad. */
function wrapItems(canvas: SheetCanvas, items: string[], maxWidth: number, size: number): string[] {
  const out: string[] = [];
  let line = "";
  items.forEach((item, i) => {
    const text = sanitize(item) + (i < items.length - 1 ? "," : "");
    const next = line ? `${line}  ${text}` : text;
    if (canvas.textWidth(next, size, false) <= maxWidth) { line = next; return; }
    if (line) out.push(line);
    const pieces = wrapText(canvas, text, maxWidth, size, false);
    line = pieces.pop() ?? "";
    out.push(...pieces);
  });
  if (line) out.push(line);
  return out;
}

/**
 * Versión condensada: cada orden es una banda con una fila por fase y sus materiales en unas líneas. Las órdenes van seguidas, sin empezar página, que es lo que
 * alarga la hoja en artículos con muchas órdenes hijas.
 */
function drawCondensed(canvas: SheetCanvas, plan: RoutePlan, orders: RouteOrder[], options: SheetOptions): void {
  const width = canvas.width - 2 * M;
  const bottom = canvas.height - 40;
  const size = 8.6;
  const leading = 10.4;
  // La columna de material solo ocupa sitio si alguna fase lo pide.
  const withMaterial = orders.some((order) => order.operations.some((operation) => materialLines(operation).length));
  const columns = [
    { label: "N.º", share: 5 }, { label: "Fase", share: 11 }, { label: "Descripción", share: withMaterial ? 36 : 62 },
    { label: "Tras", share: 11 }, { label: "Tiempo", share: 11 }, ...(withMaterial ? [{ label: "Material de la fase", share: 26 }] : []),
  ];
  const total = columns.reduce((sum, column) => sum + column.share, 0);
  const widths = columns.map((column) => (width * column.share) / total);
  const x = (index: number) => M + widths.slice(0, index).reduce((a, b) => a + b, 0);
  const orderByStep = new Map(orders.map((order) => [order.stepId, order]));
  const netNeed = plan.header.netNeed;
  const overview = netNeed
    ? orders.length === 1 ? "1 ruta" : `${orders.length} rutas, con las de sus componentes`
    : `${orders.length === 1 ? "1 orden" : `${orders.length} órdenes`} de fabricación`;

  drawHeader(canvas, plan, options, "Hoja de ruta condensada", [
    `${plan.header.productCode} - ${plan.header.productDescription}`,
    `${fmtNumber(plan.header.quantity)} ud · ${overview} · ${formatDate(options.date ?? new Date())}${options.warehouseName ? ` · Almacén ${options.warehouseName}` : ""}`,
    netNeed ?? availabilityToday(plan.materialAvailability)?.text ?? "Las fases con el mismo «Tras» pueden ir en paralelo. «20 + 30» exige terminar ambas.",
  ]);
  let y = CONTENT_TOP;
  // Desde la segunda página basta una línea de cabecera: el sitio es para las fases.
  function startPage() {
    canvas.newPage();
    canvas.text(fit(canvas, `Hoja de ruta condensada · ${plan.header.productCode} ×${fmtNumber(plan.header.quantity)}`, width, 9.5, true), M, 32, { size: 9.5, bold: true, color: COLORS.ink });
    canvas.line(M, 39, canvas.width - M, 39, COLORS.brand, 1.5);
    y = 48;
  }
  /** Banda de la orden y títulos de las columnas. */
  function head(order: RouteOrder, again: boolean) {
    canvas.rect(M, y, width, 19, { fill: COLORS.tableHead, radius: 3 });
    const role = order.role === "MAIN" ? "Principal" : `Para ${order.forProductCode ?? "la principal"}`;
    const title = `${netNeed ? "Ruta" : "OF"} ${orders.indexOf(order) + 1} de ${orders.length} · ${order.productCode} ×${fmtNumber(order.quantity)}${netNeed && order.role !== "MAIN" ? " (necesidad bruta)" : ""} · ${role} · Proceso ${order.processCode} rev. ${order.processRevision}${again ? " (continuación)" : ""}`;
    canvas.text(fit(canvas, title, width - 170, 9.2, true), M + 8, y + 13, { size: 9.2, bold: true, color: "#ffffff" });
    if (!again && (!netNeed || order.role === "MAIN")) {
      // Hueco en blanco para anotar a mano el número, que no existe hasta crear la orden.
      canvas.text("N.º de OF:", canvas.width - M - 104, y + 13, { size: 8.6, color: "#ffffff", align: "right" });
      canvas.rect(canvas.width - M - 99, y + 2.5, 95, 14, { fill: "#ffffff", radius: 2 });
    }
    y += 21;
    columns.forEach((column, i) => canvas.text(column.label, x(i) + 6, y + 8, { size: 7.6, bold: true, color: COLORS.muted }));
    y += 12;
  }

  for (const order of orders) {
    const operations = [...order.operations].sort((a, b) => a.sequence - b.sequence);
    const rows = operations.map((operation) => {
      const wrap = (text: string, column: number, bold = false) => wrapText(canvas, text, widths[column] - 10, size, bold);
      const cells: { lines: string[]; bold?: boolean; color?: string }[][] = [
        [{ lines: [String(operation.sequence)], bold: true }],
        [{ lines: wrap(operation.phaseCode ?? "", 1, true), bold: true }],
        [{ lines: wrap(operation.description, 2) }],
        [{ lines: wrap(operation.predecessors.join(" + ") || "Inicio", 3) }],
        [{ lines: [operation.minutes > 0 ? `${fmtNumber(operation.minutes)} min` : "Sin definir"], color: operation.minutes > 0 ? undefined : COLORS.muted }],
        ...(withMaterial ? [materialLines(operation).map((text) => ({ lines: wrap(text, 5), color: COLORS.warn }))] : []),
      ];
      const textHeight = Math.max(...cells.map((cell) => cell.reduce((sum, part) => sum + part.lines.length, 0))) * leading + 5;
      // Las pruebas van debajo de la fase, a lo ancho.
      const tests = testTables(canvas, operation.tests ?? [], width - (x(2) - M) - 6 - 8);
      return { cells, tests, textHeight, height: textHeight + tests.reduce((sum, table) => sum + table.height + 5, 0) };
    });
    if (y + 33 + (rows[0]?.height ?? 16) > bottom) startPage();
    head(order, false);
    if (!rows.length) {
      canvas.text("Esta orden no tiene fases definidas en su proceso de fabricación.", M + 6, y + 10, { size, bold: true, color: COLORS.warn });
      y += 16;
    }
    rows.forEach((row, r) => {
      if (y + row.height > bottom) { startPage(); head(order, true); }
      canvas.rect(M, y, width, row.height - 1, { fill: r % 2 ? COLORS.rowB : COLORS.rowA });
      row.cells.forEach((cell, i) => {
        let line = 0;
        for (const part of cell) for (const text of part.lines) canvas.text(text, x(i) + 6, y + 10 + line++ * leading, { size, bold: part.bold, color: part.color ?? COLORS.body });
      });
      let top = y + row.textHeight - 1;
      for (const table of row.tests) {
        drawTestTable(canvas, table, x(2) + 6, top);
        top += table.height + 5;
      }
      y += row.height;
    });
    // Los materiales, agrupados por lo que hay que hacer con ellos.
    const groups = new Map<string, { kind: string; order: number; items: { code: string; quantity: string }[] }>();
    for (const step of plan.steps.filter((s) => s.after[0] === order.stepId && ["RESERVE", "PURCHASE", "OF_CHILD", "NEED"].includes(s.kind))) {
      const item = supplyRow(step, orderByStep.get(step.id));
      const group = groups.get(item.action) ?? { kind: step.kind, order: item.order, items: [] };
      group.items.push({ code: item.code, quantity: item.quantity });
      groups.set(item.action, group);
    }
    const { phantoms, rest } = splitPhantoms([...plan.steps.filter((s) => s.after[0] === order.stepId && s.kind === "INFO").map((s) => `${s.title}. ${s.lines.join(" ")}`), ...order.notes]);
    // El rótulo, en su columna; lo demás se lee en vertical y no se mezcla.
    const room = width - LABEL_WIDTH - 12;
    const listed = (items: { code: string; quantity: string }[]) => {
      const grid = itemGrid(canvas, items, room, 8.4);
      return grid ? { grid, lines: Array.from({ length: Math.ceil(items.length / grid.columns) }, () => "") } : { lines: wrapItems(canvas, items.map((item) => `${item.code}${item.quantity ? ` ×${item.quantity}` : ""}`), room, 8.4) };
    };
    const blocks: { label: string; lines: string[]; color: string; grid?: ItemGrid }[] = [
      ...[...groups.entries()].sort(([, a], [, b]) => a.order - b.order).map(([action, group]) => ({ label: `${action} (${group.items.length})`, ...listed(group.items), color: kindStyle(group.kind).title })),
      ...(phantoms.length ? [phantoms.map((code) => ({ code, quantity: "" }))].map(listed).map((list) => ({ ...list, label: `Conjuntos fantasma (${phantoms.length})`, lines: [...list.lines, "Van desplegados: no tienen stock ni orden propia."], color: COLORS.muted })) : []),
      ...rest.map((text) => ({ label: "Aviso", lines: wrapText(canvas, text, width - LABEL_WIDTH - 12, 8.4, false), color: text.includes("no se podrá confirmar") ? COLORS.warn : COLORS.body })),
    ];
    y += blocks.length ? 4 : 0;
    for (const [index, block] of blocks.entries()) {
      // Un grupo que cabe entero en una página no se parte.
      if (y + Math.min(block.lines.length * 10.4, bottom - 48) + 1 > bottom) startPage();
      else if (index) canvas.line(M, y - 1.5, M + width, y - 1.5, "#d5dccb", 0.5);
      block.lines.forEach((text, i) => {
        if (y + 11 > bottom) startPage();
        if (!i) canvas.text(fit(canvas, block.label, LABEL_WIDTH - 6, 8.4, true), M + 6, y + 9, { size: 8.4, bold: true, color: block.color });
        const grid = block.grid;
        if (grid && i * grid.columns < grid.cells.length) {
          const cell = room / grid.columns;
          grid.cells.slice(i * grid.columns, (i + 1) * grid.columns).forEach((item, c) => {
            const left = M + 6 + LABEL_WIDTH + c * cell;
            canvas.text(sanitize(item.code), left, y + 9, { size: 8.4, color: COLORS.body });
            if (item.quantity) canvas.text(`×${item.quantity}`, left + canvas.textWidth(sanitize(item.code), 8.4, false) + 4, y + 9, { size: 8.4, bold: true, color: COLORS.ink });
          });
        } else canvas.text(text, M + 6 + LABEL_WIDTH, y + 9, { size: 8.4, color: block.color === COLORS.warn && block.label === "Aviso" ? COLORS.warn : block.grid ? COLORS.muted : COLORS.body });
        y += 10.4;
      });
      y += 4;
    }
    y += 11;
  }

  const closing = [
    ...(plan.blockedByPurchase ? ["Hay componentes que comprar: esas órdenes no pueden empezar hasta recibirlos y reservarlos."] : []),
    ...plan.warnings,
    netNeed
      ? "Versión condensada: las comprobaciones están en la hoja completa. Simulación informativa: no crea órdenes, reservas ni movimientos."
      : "Versión condensada: el cuadre de almacén, la trazabilidad y las comprobaciones están en la hoja completa. Simulación informativa: no crea órdenes, reservas ni movimientos.",
  ];
  closing.forEach((note, i) => {
    for (const text of wrapText(canvas, note, width, 8.4, false)) {
      if (y + 11 > bottom) startPage();
      canvas.text(text, M, y + 9, { size: 8.4, color: i === closing.length - 1 ? COLORS.muted : COLORS.warn });
      y += 10.4;
    }
  });
}

interface SheetCell { text: string; bold?: boolean; color?: string }

const SUPPLY_ACTIONS: Record<string, { label: string; order: number }> = {
  PURCHASE: { label: "Comprar", order: 0 },
  OF_CHILD: { label: "Fabricar en OF hija", order: 1 },
  RESERVE: { label: "Reservar de almacén", order: 2 },
  NEED: { label: "Necesidad bruta", order: 0 },
};
/** Frases que se repiten en todos los componentes: en la tabla ya las dice la columna «Qué hacer». */
const ROUTINE_LINE = /^(Stock físico: sin cambio|Disponible\s|La fabricación sigue bloqueada)/;

/** Fila de material a partir del paso del plan: código, cantidad, qué hacer y solo lo que se sale de lo normal. */
export function supplyRow(step: PlanStep, child?: Pick<PlanOrder, "productCode" | "quantity">): { code: string; quantity: string; action: string; note: string; order: number } {
  const action = SUPPLY_ACTIONS[step.kind] ?? { label: step.title, order: 3 };
  if (child) return { code: child.productCode, quantity: fmtNumber(child.quantity), action: action.label, note: "Ver su ruta en esta misma hoja", order: action.order };
  const code = step.title.replace(/^(Reservar|Comprar|Necesidad de)\s+/, "");
  const [first = "", ...rest] = step.lines;
  const amount = first.match(/^(?:Faltan\s+)?(\d+(?:[.,]\d+)?)\s/);
  const known = ["RESERVE", "PURCHASE", "NEED"].includes(step.kind);
  const note = [...(amount && known ? [] : [first]), ...rest].filter((line) => line && !ROUTINE_LINE.test(line)).join(" ");
  return { code: known ? code : step.title, quantity: amount && known ? amount[1].replace(".", ",") : "", action: known ? action.label : "Información", note, order: action.order };
}

function drawSupplyDetails(canvas: SheetCanvas, plan: RoutePlan, orders: RouteOrder[], options: SheetOptions): void {
  const width = canvas.width - 2 * M;
  const bottom = canvas.height - 43;
  const orderByStep = new Map(orders.map((order) => [order.stepId, order]));
  const netNeed = plan.header.netNeed;
  let page = 0;
  function startPage() {
    canvas.newPage();
    drawHeader(canvas, plan, options, page++ ? "Materiales y cierre (continuación)" : "Materiales y cierre", [
      `${plan.header.productCode}${options.warehouseName ? ` · Almacén ${options.warehouseName}` : ""}`,
      plan.blockedByPurchase
        ? "Hay componentes que comprar: esas órdenes no pueden empezar hasta recibirlos y reservarlos."
        : netNeed ? `${netNeed}.` : "Qué necesita cada orden y de dónde sale.",
    ]);
    return CONTENT_TOP;
  }
  let y = startPage();
  /** Tabla con cabecera que se repite al cambiar de página. Una fila nunca se parte. */
  function table(title: string, columns: { label: string; share: number }[], rows: SheetCell[][]) {
    const total = columns.reduce((sum, column) => sum + column.share, 0);
    const widths = columns.map((column) => (width * column.share) / total);
    const x = (index: number) => M + widths.slice(0, index).reduce((a, b) => a + b, 0);
    const head = (label: string) => {
      canvas.text(fit(canvas, label, width, 12.5, true), M, y + 12, { size: 12.5, bold: true, color: COLORS.ink });
      y += 19;
      canvas.rect(M, y, width, 20, { fill: COLORS.tableHead, radius: 4 });
      columns.forEach((column, i) => canvas.text(column.label, x(i) + 10, y + 13.5, { size: 8.8, bold: true, color: "#ffffff" }));
      y += 22;
    };
    const drawn = rows.map((row) => row.map((cell, i) => wrapText(canvas, cell.text, widths[i] - 18, 9.6, !!cell.bold)));
    const heights = drawn.map((cells) => 9 + Math.max(...cells.map((lines) => lines.length)) * 12);
    if (y + 41 + (heights[0] ?? 0) > bottom) y = startPage();
    head(title);
    rows.forEach((row, r) => {
      if (y + heights[r] > bottom) {
        y = startPage();
        head(`${title} (continuación)`);
      }
      canvas.rect(M, y, width, heights[r] - 1.5, { fill: r % 2 ? COLORS.rowB : COLORS.rowA, radius: 2 });
      row.forEach((cell, i) => drawn[r][i].forEach((line, n) => canvas.text(line, x(i) + 10, y + 13 + n * 12, { size: 9.6, bold: cell.bold, color: cell.color ?? COLORS.body })));
      y += heights[r];
    });
    y += 14;
  }

  for (const order of orders) {
    const supplies = plan.steps
      .filter((step) => step.after[0] === order.stepId && ["RESERVE", "PURCHASE", "OF_CHILD", "NEED", "INFO"].includes(step.kind))
      .map((step) => ({ kind: step.kind, ...supplyRow(step, orderByStep.get(step.id)) }))
      .sort((a, b) => a.order - b.order);
    const rows: SheetCell[][] = supplies.map((item) => [
      { text: item.code, bold: true }, { text: item.quantity },
      { text: item.action, bold: true, color: kindStyle(item.kind).title }, { text: item.note },
    ]);
    for (const note of order.notes) rows.push([{ text: "Nota", bold: true, color: COLORS.muted }, { text: "" }, { text: "" }, { text: note }]);
    if (!rows.length) continue;
    const buy = supplies.filter((item) => item.kind === "PURCHASE").length;
    table(`${netNeed ? "Ruta" : "Orden"} ${orders.indexOf(order) + 1} de ${orders.length} · ${order.productCode} ×${fmtNumber(order.quantity)}${buy ? ` · ${buy} por comprar` : ""}`,
      [{ label: "Componente", share: 25 }, { label: "Cantidad", share: 10 }, { label: netNeed ? "Tipo" : "Qué hacer", share: 20 }, { label: "Observaciones", share: 45 }], rows);
  }

  const closing = plan.steps.filter((step) => ["GATE", "CONSUME", "FINISH", "FINISH_MAIN"].includes(step.kind));
  if (closing.length) {
    table("Cuándo se desbloquea, se consume y entra en almacén", [{ label: "Momento", share: 34 }, { label: "Qué pasa", share: 66 }], closing.map((step) => {
      const child = step.kind === "FINISH" ? orderByStep.get(step.after[0]) : undefined;
      return [{ text: child ? `${child.productCode} · ${step.title}` : step.title, bold: true, color: kindStyle(step.kind).title }, { text: step.lines.join(" ") }];
    }));
  }
}

// ------------------------------------------------------------------------------------------------ cuadre y trazabilidad

/**
 * Cuadre de almacén por artículo: una fila por artículo con el stock al inicio, lo máximo reservado, lo que entra, lo que sale y el
 * stock final (físico / reservado / disponible). Sustituye a la tabla de una columna por artículo cuando hay muchos.
 */
function drawStockByItem(canvas: SheetCanvas, plan: RoutePlan, startY: number, bottom: number, newPage: () => number): number {
  const width = canvas.width - 2 * M;
  const first = plan.stockRows[0];
  const last = plan.stockRows[plan.stockRows.length - 1];
  const labelWidth = width * 0.34;
  const fields = ["Stock inicial", "Reservado máx.", "Entra", "Sale", "Stock final"];
  const widths = [0.2, 0.12, 0.1, 0.1, 0.2].map((f) => width * f * (0.66 / 0.72));
  const xs: number[] = [];
  let acc = M + labelWidth;
  widths.forEach((w) => {
    xs.push(acc);
    acc += w;
  });
  const triple = (c: PlanCell | undefined) => (c ? `${fmtNumber(c.physical)} / ${fmtNumber(c.reserved)} / ${fmtNumber(c.available)}` : "—");
  const head = (y: number) => {
    canvas.rect(M, y, width, 30, { fill: COLORS.tableHead, radius: 5 });
    canvas.text("Artículo", M + 12, y + 14, { size: 8.4, bold: true, color: "#ffffff" });
    canvas.text("Existencias en físico / reservado / disponible", M + 12, y + 24, { size: 6.6, color: "#dfe8c8" });
    fields.forEach((f, i) => canvas.text(f, xs[i] + widths[i] / 2, y + 19, { size: 8, bold: true, color: "#ffffff", align: "center" }));
  };
  let y = startY;
  head(y);
  y += 32;
  plan.stockColumns.forEach((column, i) => {
    if (y + 28 > bottom - 40) {
      y = newPage();
      head(y);
      y += 32;
    }
    const cells = plan.stockRows.map((r) => r.cells[i]);
    const reservedMax = Math.max(0, ...cells.map((c) => c?.reserved ?? 0));
    const entry = cells.reduce((sum, c) => sum + (c?.entry ?? 0), 0);
    const exit = cells.reduce((sum, c) => sum + (c?.exit ?? 0), 0);
    const untouched = reservedMax === 0 && entry === 0 && exit === 0;
    canvas.rect(M, y, width, 26, { fill: i % 2 === 0 ? COLORS.rowA : COLORS.rowB, radius: 3 });
    canvas.text(fit(canvas, column.code, labelWidth - 16, 8.4, true), M + 12, y + 11, { size: 8.4, bold: true, color: untouched ? COLORS.muted : COLORS.ink });
    if (column.description) canvas.text(fit(canvas, column.description, labelWidth - 16, 6.8), M + 12, y + 20.5, { size: 6.8, color: COLORS.muted });
    const mid = (n: number) => xs[n] + widths[n] / 2;
    canvas.text(triple(first?.cells[i]), mid(0), y + 15, { size: 8, color: COLORS.body, align: "center" });
    canvas.text(reservedMax ? fmtNumber(reservedMax) : "—", mid(1), y + 15, { size: 8, color: reservedMax ? COLORS.body : COLORS.muted, align: "center" });
    canvas.text(entry ? `+${fmtNumber(entry)}` : "—", mid(2), y + 15, { size: 8, bold: !!entry, color: entry ? "#1d5f36" : COLORS.muted, align: "center" });
    canvas.text(exit ? `-${fmtNumber(exit)}` : "—", mid(3), y + 15, { size: 8, bold: !!exit, color: exit ? "#b3342f" : COLORS.muted, align: "center" });
    canvas.text(triple(last?.cells[i]), mid(4), y + 15, { size: 8, bold: true, color: COLORS.body, align: "center" });
    y += 28;
  });
  canvas.text("Reservado máx.: lo máximo que se aparta del almacén durante el proceso. Entra / Sale: compras recibidas, producción y consumos.", M, y + 8, { size: 6.8, color: COLORS.muted });
  return y + 14;
}

function drawStockSection(canvas: SheetCanvas, plan: RoutePlan, options: SheetOptions): void {
  const width = canvas.width - 2 * M;
  const bottom = canvas.height - 46;
  const columns = plan.stockColumns;
  const netNeed = plan.header.netNeed;
  const labelWidth = Math.min(width * 0.36, 230);
  const cellWidth = (width - labelWidth) / Math.max(1, columns.length);
  const cellSize = columns.length > 8 ? 6.6 : 8;
  const startPage = () => {
    canvas.newPage();
    drawHeader(canvas, plan, options, netNeed ? "Comprobaciones" : "Cuadre de almacén y números de serie", [
      netNeed ? `${netNeed}.` : "Simulación · Existencias expresadas como físico / reservado / disponible",
    ]);
    return CONTENT_TOP;
  };
  const head = (y: number) => {
    canvas.rect(M, y, width, 26, { fill: COLORS.tableHead, radius: 5 });
    canvas.text("Evento", M + 12, y + 16.5, { size: 8, bold: true, color: "#ffffff" });
    columns.forEach((c, i) => {
      canvas.text(sanitize(c.code), M + labelWidth + cellWidth * i + cellWidth / 2, y + 16.5, {
        size: columns.length > 8 ? 6.6 : 8,
        bold: true,
        color: "#ffffff",
        align: "center",
      });
    });
  };
  let y = startPage();
  // Con muchos artículos, una columna por artículo no cabe ni se lee: se transpone (una fila por artículo).
  const byItem = columns.length > 6;
  if (netNeed) {
    // Sin permiso para ver existencias no hay cuadre ni trazabilidad que enseñar: nunca una tabla a cero.
  } else if (byItem) {
    y = drawStockByItem(canvas, plan, y, bottom, startPage);
  } else {
    head(y);
    y += 28;
  }
  (byItem ? [] : plan.stockRows).forEach((row, index) => {
    const hasMove = row.cells.some((c) => (c.entry ?? 0) > 0 || (c.exit ?? 0) > 0);
    const rowHeight = hasMove ? 29 : 23;
    if (y + rowHeight > bottom - 40) {
      y = startPage();
      head(y);
      y += 28;
    }
    canvas.rect(M, y, width, rowHeight - 2, { fill: index % 2 === 0 ? COLORS.rowA : COLORS.rowB, radius: 3 });
    const labels = wrapText(canvas, row.label, labelWidth - 18, 8, row.bold);
    canvas.text(labels[0] ?? "", M + 12, y + (hasMove ? 14 : 14.5), { size: 8, bold: row.bold, color: row.tone === "WARN" ? COLORS.warn : COLORS.body });
    row.cells.forEach((cell, i) => {
      const cx = M + labelWidth + cellWidth * i + cellWidth / 2;
      canvas.text(`${fmtNumber(cell.physical)} / ${fmtNumber(cell.reserved)} / ${fmtNumber(cell.available)}`, cx, y + 14.5, {
        size: cellSize,
        bold: row.bold,
        color: COLORS.body,
        align: "center",
      });
      if ((cell.entry ?? 0) > 0) canvas.text(`entra +${fmtNumber(cell.entry)}`, cx, y + 24, { size: 6.4, color: "#1d5f36", align: "center" });
      else if ((cell.exit ?? 0) > 0) canvas.text(`sale -${fmtNumber(cell.exit)}`, cx, y + 24, { size: 6.4, color: "#b3342f", align: "center" });
    });
    y += rowHeight;
  });

  // Trazabilidad.
  y += 10;
  const cardHeight = (card: TraceCard, w: number) => 12 + 14 + card.lines.flatMap((l) => wrapText(canvas, l, w - 2 * PAD, 8.4, false)).length * 11 + 8;
  const ensure = (needed: number) => {
    if (y + needed > bottom) y = startPage();
  };
  if (!netNeed) {
    ensure(60);
    canvas.text("Trazabilidad: la serie de un componente no se elimina al consumirlo", M, y + 12, { size: 12, bold: true, color: COLORS.ink });
    y += 26;
    if (!plan.traceability.length) {
      canvas.text("Ningún artículo de esta ruta tiene control por número de serie o lote.", M, y + 8, { size: 8.6, color: COLORS.muted });
      y += 20;
    } else {
      const per = 3;
      const gutter = 14;
      const w = (width - gutter * (per - 1)) / per;
      for (let i = 0; i < plan.traceability.length; i += per) {
        const row = plan.traceability.slice(i, i + per);
        const h = Math.max(...row.map((c) => cardHeight(c, w)));
        ensure(h + 8);
        row.forEach((card, j) => {
          const style = kindStyle(card.tone === "FINAL" ? "FINISH" : "RESERVE");
          const x = M + j * (w + gutter);
          canvas.rect(x, y, w, h, { fill: style.fill, stroke: style.stroke, lineWidth: 1.3, radius: 7 });
          canvas.text(sanitize(card.title), x + PAD, y + 17, { size: 10, bold: true, color: style.title });
          let ly = y + 32;
          card.lines.flatMap((l) => wrapText(canvas, l, w - 2 * PAD, 8.4, false)).forEach((line) => {
            canvas.text(line, x + PAD, ly, { size: 8.4, color: COLORS.body });
            ly += 11;
          });
        });
        y += h + 10;
      }
    }
  }

  // Comprobaciones.
  y += 6;
  ensure(40);
  canvas.text("Comprobaciones adicionales", M, y + 12, { size: 12, bold: true, color: COLORS.ink });
  y += 24;
  const bullets = [...plan.warnings.map((w) => ({ text: w, warn: true })), ...plan.checks.map((c) => ({ text: c, warn: false }))];
  for (const b of bullets) {
    const lines = wrapText(canvas, b.text, width - 28, 8.4, false);
    ensure(lines.length * 11 + 6);
    canvas.text("•", M + 6, y + 8, { size: 8.4, color: b.warn ? COLORS.warn : COLORS.body });
    lines.forEach((l, i) => canvas.text(l, M + 18, y + 8 + i * 11, { size: 8.4, color: b.warn ? COLORS.warn : COLORS.body }));
    y += lines.length * 11 + 5;
  }
  y += 6;
  const notes = [
    plan.traceability.length
      ? "Nota: las series mostradas (S-001, S-002...) son referencias ilustrativas, no números de serie reales ni el orden obligatorio de asignación. Este informe no crea series."
      : "",
    "Simulación informativa: no crea órdenes de fabricación, reservas ni movimientos de almacén y no modifica existencias.",
  ].filter(Boolean);
  const noteLines = notes.flatMap((note) => wrapText(canvas, note, width, 7.6, false));
  // Las notas caben justo encima del pie; si no, pasan a una página nueva.
  if (y + noteLines.length * 10 > canvas.height - 34) y = startPage();
  for (const line of noteLines) {
    canvas.text(line, M, y + 7, { size: 7.6, color: COLORS.muted });
    y += 10;
  }
}

// ------------------------------------------------------------------------------------------------ entrada principal

/** Dibuja la hoja de ruta completa en el lienzo (diagrama paginado, cuadre de almacén y trazabilidad). */
export function drawRouteSheet(canvas: SheetCanvas, plan: RoutePlan, options: SheetOptions = {}): void {
  // El diagrama de bloques queda solo para un Back antiguo que no envía las fases. Una orden sin fases definidas no obliga a volver a él.
  const hasRoute = (order: PlanOrder): order is RouteOrder => "operations" in order && Array.isArray(order.operations);
  if (plan.orders?.length && plan.orders.every(hasRoute)) {
    if (options.condensed) {
      drawCondensed(canvas, plan, plan.orders, options);
      drawFooters(canvas, plan);
      return;
    }
    drawOrderRoutes(canvas, plan, plan.orders, options);
    drawSupplyDetails(canvas, plan, plan.orders, options);
    drawStockSection(canvas, plan, options);
    drawFooters(canvas, plan);
    return;
  }

  const diagramBottom = canvas.height - 46 - LEGEND_BAND;
  const layout = layoutDiagram(canvas, plan.steps, CONTENT_TOP, diagramBottom + LEGEND_BAND - 4);
  for (let page = 0; page < layout.pages; page++) {
    if (page > 0) canvas.newPage();
    drawHeader(
      canvas,
      plan,
      options,
      page === 0 ? "Hoja de ruta de fabricación" : "Hoja de ruta de fabricación (continuación)",
      page === 0 ? [...headerLines(plan, options), ...(ordersLine(plan, options) ? [ordersLine(plan, options) as string] : [])] : headerLines(plan, options),
    );
  }
  for (const box of layout.boxes) {
    canvas.goToPage(box.page);
    drawBox(canvas, box);
  }
  drawConnectors(canvas, layout);
  canvas.goToPage(layout.pages - 1);
  drawLegend(canvas, canvas.height - 46 + 6);
  drawStockSection(canvas, plan, options);
  drawFooters(canvas, plan);
}
