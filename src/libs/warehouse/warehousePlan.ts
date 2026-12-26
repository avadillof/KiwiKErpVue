/**
 * Plano del almacén a partir de sus ubicaciones. No hay medidas guardadas: el sitio de cada cosa sale de la jerarquía (zona, estantería, columna, nivel)
 * y de los códigos. Es un esquema ordenado, no un plano a escala. Unidades en metros; «z» crece hacia la puerta.
 */
export type MapLocation = { id: number; parentId: number | null; code: string; name: string; type: string; active?: boolean; /** Lo que tiene está en un laboratorio, no en el almacén: no se dibuja. */ laboratory?: boolean };
export type MapStock = { locationId: number; productId: number; code: string; description: string; physical: number; reserved: number; /** Lo que no se puede usar todavía por certificados: aquí, en total y por qué. */ retained?: number; retainedTotal?: number; retainedReason?: string; laboratoryName?: string | null };
export type Slot = { x: number; y: number; z: number; w: number; h: number; d: number };
/** Una ubicación con sitio propio. (x, z) es su centro; «y», su base. */
export type PlanCell = { id: number; code: string; zoneId: number; rack: number | null; column: number; level: number; x: number; y: number; z: number; w: number; h: number; d: number; slots: Slot[] };
export type PlanRack = { label: string; zoneId: number; x: number; z: number; w: number; d: number; levels: number; height: number; bays: number };
export type PlanZone = { id: number; code: string; name: string; type: string; x: number; z: number; w: number; d: number };
export type Point = { x: number; z: number };
export type WarehousePlan = { width: number; depth: number; door: Point; zones: PlanZone[]; racks: PlanRack[]; cells: PlanCell[] };

export const BAY = 1.6, RACK_DEPTH = 1.1, LEVEL = 1.15, AISLE = 2.8;
const MARGIN = 1.4, TITLE = 2, GAP = 2.6, SHELVES = 3, PER_SHELF = 6, MAX_BAYS = 14, PALLET = 1.3;

type Node = MapLocation & { children: Node[] };
type Placed = { node: Node; column: string; level: string };
type Group = { label: string; items: Placed[] };

const natural = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });
const byCode = (a: MapLocation, b: MapLocation) => natural(a.code, b.code);
const tokens = (code: string) => code.toUpperCase().match(/\p{L}+|\d+/gu) ?? [code];

function tree(locations: MapLocation[]): Node[] {
  const nodes = new Map(locations.map((l) => [l.id, { ...l, children: [] as Node[] }]));
  const roots: Node[] = [];
  for (const node of nodes.values()) {
    // Una cadena de superiores que vuelve sobre sí misma se corta: esa ubicación pasa a ser zona.
    let up = node.parentId == null ? undefined : nodes.get(node.parentId);
    const parent = up;
    for (let i = 0; up && i <= nodes.size; i++) { if (up === node) break; up = up.parentId == null ? undefined : nodes.get(up.parentId); }
    if (parent && up !== node) parent.children.push(node); else roots.push(node);
  }
  for (const node of nodes.values()) node.children.sort(byCode);
  return roots.sort(byCode);
}

/** Reparte ubicaciones hermanas en estanterías, columnas y niveles según lo que cambia en su código: «A-01-3» es estantería A, columna 01, nivel 3. */
export function groupByCode(leaves: Node[], fallback: string): Group[] {
  const parts = leaves.map((l) => tokens(l.code));
  const same = parts.every((p) => p.length === parts[0].length);
  const varying = same ? parts[0].map((_, i) => i).filter((i) => parts.some((p) => p[i] !== parts[0][i])) : [];
  if (varying.length < 2) return [{ label: fallback, items: leaves.map((node) => ({ node, column: node.code, level: "" })) }];
  const letterFirst = varying.length === 2 && parts.every((p) => !/^\d/.test(p[varying[0]]));
  const rackKeys = letterFirst ? varying.slice(0, 1) : varying.slice(0, -2);
  const [columnKey, levelKey] = letterFirst ? [varying[1], -1] : varying.slice(-2);
  const groups = new Map<string, Group>();
  leaves.forEach((node, i) => {
    const key = rackKeys.map((k) => parts[i][k]).join("-");
    if (!groups.has(key)) groups.set(key, { label: key ? `${fallback} ${key}` : fallback, items: [] });
    groups.get(key)!.items.push({ node, column: parts[i][columnKey], level: levelKey < 0 ? "" : parts[i][levelKey] });
  });
  return [...groups.values()];
}

function groupsOf(zone: Node): Group[] {
  if (!zone.children.length) return [{ label: zone.name, items: [{ node: zone, column: "", level: "" }] }];
  const groups: Group[] = [];
  const loose = zone.children.filter((c) => !c.children.length);
  for (const rack of zone.children.filter((c) => c.children.length)) {
    const plain = rack.children.every((c) => !c.children.length);
    if (plain) {
      const found = groupByCode(rack.children, rack.name);
      // Debajo de una estantería ya identificada, lo que varía es su columna.
      groups.push(...found);
    } else {
      const items: Placed[] = [];
      for (const column of rack.children) {
        const leaves: Node[] = [];
        const walk = (n: Node) => (n.children.length ? n.children.forEach(walk) : leaves.push(n));
        walk(column);
        leaves.forEach((node, i) => items.push({ node, column: column.code, level: column.children.length ? String(i + 1) : "" }));
      }
      groups.push({ label: rack.name, items });
    }
  }
  if (loose.length) groups.push(...groupByCode(loose, zone.name));
  return groups;
}

type Block = { w: number; d: number; racks: PlanRack[]; cells: PlanCell[] };
const shift = (b: Block, x: number, z: number) => { for (const r of b.racks) { r.x += x; r.z += z; } for (const c of b.cells) { c.x += x; c.z += z; for (const s of c.slots) { s.x += x; s.z += z; } } };
const shelf = (x: number, y: number): Slot[] => Array.from({ length: PER_SHELF }, (_, i) => ({ x: x + ((i % 3) - 1) * 0.48, y: y + 0.08, z: i < 3 ? 0.26 : -0.26, w: 0.42, h: [0.55, 0.42, 0.62, 0.48, 0.66, 0.4][i], d: 0.44 }));

/** Una estantería, partida en tramos si es muy larga. Una ubicación sin niveles ocupa la columna entera, tan ancha como pida lo que guarda. */
function rackBlocks(group: Group, zoneId: number, load: (id: number) => number): Block[] {
  const columns = new Map<string, Placed[]>();
  for (const item of group.items) columns.set(item.column, [...(columns.get(item.column) ?? []), item]);
  const levels = [...new Set(group.items.map((i) => i.level).filter(Boolean))].sort(natural);
  const list = [...columns.entries()].sort((a, b) => natural(a[0], b[0])).map(([, items]) => {
    const whole = items.length === 1 && !items[0].level;
    return { items, whole, bays: whole ? Math.min(MAX_BAYS, Math.max(1, Math.ceil(load(items[0].node.id) / (SHELVES * PER_SHELF)))) : 1 };
  });
  const runs: (typeof list)[] = [[]];
  for (const column of list) {
    const run = runs[runs.length - 1];
    if (run.length && run.reduce((n, c) => n + c.bays, column.bays) > MAX_BAYS) runs.push([column]); else run.push(column);
  }
  return runs.map((run) => {
    const count = Math.max(levels.length, run.some((c) => c.whole) ? SHELVES : 1, ...run.map((c) => c.items.length));
    const bays = run.reduce((n, c) => n + c.bays, 0), w = bays * BAY;
    const rack: PlanRack = { label: group.label, zoneId, x: 0, z: 0, w, d: RACK_DEPTH, levels: count, height: count * LEVEL + 0.15, bays };
    const cells: PlanCell[] = [];
    let at = -w / 2;
    run.forEach((column, c) => {
      const cw = column.bays * BAY, x = at + cw / 2;
      column.items.forEach((item, i) => {
        const known = levels.indexOf(item.level), level = column.whole ? 0 : known >= 0 ? known : i;
        const slots: Slot[] = [];
        if (column.whole) for (let s = 0; s < SHELVES; s++) for (let b = 0; b < column.bays; b++) slots.push(...shelf(at + (b + 0.5) * BAY, s * LEVEL + 0.12));
        else slots.push(...shelf(x, level * LEVEL + 0.12));
        cells.push({ id: item.node.id, code: item.node.code, zoneId, rack: 0, column: c, level, x, y: column.whole ? 0 : level * LEVEL + 0.12, z: 0, w: cw, h: column.whole ? count * LEVEL : LEVEL, d: RACK_DEPTH, slots });
      });
      at += cw;
    });
    return { w, d: RACK_DEPTH, racks: [rack], cells };
  });
}

/** Sitio en el suelo, con un palé por artículo. */
function floorBlock(node: Node, zoneId: number, load: (id: number) => number): Block {
  const pallets = Math.min(24, Math.max(2, load(node.id))), cols = Math.ceil(Math.sqrt(pallets * 1.6)), rows = Math.ceil(pallets / cols);
  const w = cols * PALLET + 0.4, d = rows * PALLET + 0.4;
  const slots = Array.from({ length: pallets }, (_, i) => ({ x: ((i % cols) + 0.5) * PALLET - (cols * PALLET) / 2, y: 0.15, z: (rows * PALLET) / 2 - (Math.floor(i / cols) + 0.5) * PALLET, w: 0.86, h: 0.55 + ((i * 7) % 4) * 0.13, d: 0.8 }));
  return { w, d, racks: [], cells: [{ id: node.id, code: node.code, zoneId, rack: null, column: 0, level: 0, x: 0, y: 0, z: 0, w, h: 1.4, d, slots }] };
}

/** Coloca bloques en filas de un ancho dado. Devuelve el conjunto centrado en el origen. */
function flow(blocks: Block[], width: number, gapX: number, gapZ: number): Block {
  const rows: Block[][] = [];
  let used = 0;
  for (const b of blocks) {
    if (!rows.length || used + gapX + b.w > width + 0.01) { rows.push([b]); used = b.w; } else { rows[rows.length - 1].push(b); used += gapX + b.w; }
  }
  const w = Math.max(...rows.map((r) => r.reduce((n, b) => n + b.w, 0) + gapX * (r.length - 1)));
  const d = rows.reduce((n, r) => n + Math.max(...r.map((b) => b.d)), 0) + gapZ * (rows.length - 1);
  let z = -d / 2;
  for (const row of rows) {
    const depth = Math.max(...row.map((b) => b.d));
    let x = -w / 2;
    for (const b of row) { shift(b, x + b.w / 2, z + depth / 2); x += b.w + gapX; }
    z += depth + gapZ;
  }
  return { w, d, racks: blocks.flatMap((b) => b.racks), cells: blocks.flatMap((b) => b.cells) };
}
/** El ancho que deja el conjunto más cuadrado. */
function pack(blocks: Block[], gapX: number, gapZ: number): Block {
  const widest = Math.max(...blocks.map((b) => b.w));
  let best = widest, score = Infinity;
  for (let n = 1; n <= Math.min(6, blocks.length); n++) {
    const width = n * widest + (n - 1) * gapX;
    const size = flow(structuredClone(blocks), width, gapX, gapZ), s = Math.max(size.w, size.d * 1.3);
    if (s < score - 0.01) { score = s; best = width; }
  }
  return flow(blocks, best, gapX, gapZ);
}

const FRONT = ["RECEIVING", "QUALITY", "QUARANTINE", "PRODUCTION", "SHIPPING", "EXTERNAL"];

export function buildPlan(locations: MapLocation[], stock: MapStock[]): WarehousePlan {
  const loads = new Map<number, number>();
  for (const s of stock) loads.set(s.locationId, (loads.get(s.locationId) ?? 0) + 1);
  const load = (id: number) => loads.get(id) ?? 0;

  const made = tree(locations).map((zone) => {
    const racks: Block[] = [], floor: Block[] = [];
    for (const group of groupsOf(zone)) {
      const stored = group.items.filter((i) => i.node.type === "STORAGE");
      if (stored.length) racks.push(...rackBlocks({ ...group, items: stored }, zone.id, load));
      for (const item of group.items) if (item.node.type !== "STORAGE") floor.push(floorBlock(item.node, zone.id, load));
    }
    // Lo que se guardó en una zona o estantería sin decir la posición también tiene que verse.
    const inner = (n: Node) => { if (n.children.length && load(n.id)) floor.push(floorBlock(n, zone.id, load)); n.children.forEach(inner); };
    inner(zone);
    const parts = [racks.length ? pack(racks, 3, AISLE) : null, floor.length ? pack(floor, 1.4, 1.8) : null].filter((b): b is Block => !!b);
    const w = Math.max(6, ...parts.map((p) => p.w)) + 2 * MARGIN, d = parts.reduce((n, p) => n + p.d, 0) + AISLE * (parts.length - 1) + MARGIN + TITLE + 0.8;
    let z = -d / 2 + MARGIN;
    for (const p of parts) { shift(p, 0, z + p.d / 2); z += p.d + AISLE; }
    return { zone, block: { w, d, racks: parts.flatMap((p) => p.racks), cells: parts.flatMap((p) => p.cells) } };
  });
  if (!made.length) return { width: 12, depth: 10, door: { x: 0, z: 4 }, zones: [], racks: [], cells: [] };

  const area = made.reduce((n, m) => n + (m.block.w + GAP) * (m.block.d + GAP), 0);
  const target = Math.max(Math.sqrt(area) * 1.75, ...made.map((m) => m.block.w));
  const back = made.filter((m) => !FRONT.includes(m.zone.type)), front = made.filter((m) => FRONT.includes(m.zone.type)).sort((a, b) => FRONT.indexOf(a.zone.type) - FRONT.indexOf(b.zone.type));
  // Cada zona viaja como una celda más del bloque para saber dónde acaba.
  const mark = (m: (typeof made)[number]): Block => ({ ...m.block, cells: [...m.block.cells, { id: m.zone.id, code: "", zoneId: m.zone.id, rack: null, column: -1, level: 0, x: 0, y: 0, z: 0, w: m.block.w, h: 0, d: m.block.d, slots: [] }] });
  const halves = [back, front].filter((h) => h.length).map((h) => flow(h.map(mark), target, GAP, GAP));
  const all = flow(halves, 0, GAP, GAP);
  const racks = all.racks;
  const zones = all.cells.filter((c) => c.column < 0).map((c) => { const zone = made.find((m) => m.zone.id === c.id)!.zone; return { id: c.id, code: zone.code, name: zone.name, type: zone.type, x: c.x, z: c.z, w: c.w, d: c.d }; });
  const cells = all.cells.filter((c) => c.column >= 0);
  for (const cell of cells) if (cell.rack !== null) cell.rack = racks.findIndex((r) => Math.abs(r.z - cell.z) < 0.01 && Math.abs(r.x - cell.x) <= r.w / 2);
  const width = all.w + 5, depth = all.d + 6;
  return { width, depth, door: { x: 0, z: depth / 2 - 1.3 }, zones, racks, cells };
}

// ---------------------------------------------------------------------------------------------- moverse por el plano

export type Obstacle = { x1: number; x2: number; z1: number; z2: number };
export function obstacles(plan: WarehousePlan, filled: (id: number) => number): Obstacle[] {
  const box = (x: number, z: number, w: number, d: number) => ({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 });
  return [...plan.racks.map((r) => box(r.x, r.z, r.w, r.d)), ...plan.cells.filter((c) => c.rack === null).flatMap((c) => c.slots.slice(0, filled(c.id)).map((s) => box(s.x, s.z, 1.05, 1)))];
}
export const RADIUS = 0.35;
export function free(plan: WarehousePlan, blocked: Obstacle[], x: number, z: number, r = RADIUS): boolean {
  return Math.abs(x) < plan.width / 2 - r && Math.abs(z) < plan.depth / 2 - r && !blocked.some((o) => x > o.x1 - r && x < o.x2 + r && z > o.z1 - r && z < o.z2 + r);
}
/** Dónde se pone una persona para mirar una ubicación: delante de ella. */
export const standingPoint = (cell: PlanCell): Point => ({ x: cell.x, z: cell.z + cell.d / 2 + 1.35 });

/** Camino más corto andando, sin atravesar estanterías. Vacío si no se puede llegar. Se aparta de las esquinas siempre que haya sitio. */
export function route(plan: WarehousePlan, blocked: Obstacle[], from: Point, to: Point): Point[] {
  const wide = search(plan, blocked, from, to, 0.75);
  return wide.length ? wide : search(plan, blocked, from, to, RADIUS);
}
function search(plan: WarehousePlan, blocked: Obstacle[], from: Point, to: Point, radius: number): Point[] {
  const step = 0.45, cols = Math.floor(plan.width / step), rows = Math.floor(plan.depth / step);
  const px = (c: number) => (c + 0.5) * step - plan.width / 2, pz = (r: number) => (r + 0.5) * step - plan.depth / 2;
  const open = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) open[r * cols + c] = free(plan, blocked, px(c), pz(r), radius) ? 1 : 0;
  const near = (p: Point) => {
    let best = -1, d = Infinity;
    for (let i = 0; i < open.length; i++) if (open[i]) { const e = (px(i % cols) - p.x) ** 2 + (pz(Math.floor(i / cols)) - p.z) ** 2; if (e < d) { d = e; best = i; } }
    return best;
  };
  const start = near(from), goal = near(to);
  if (start < 0 || goal < 0) return [];
  const previous = new Int32Array(open.length).fill(-1), queue = [goal];
  previous[goal] = goal;
  for (let q = 0; q < queue.length && previous[start] < 0; q++) {
    const i = queue[q], c = i % cols, r = Math.floor(i / cols);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nc = c + dc, nr = r + dr, n = nr * cols + nc;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || !open[n] || previous[n] >= 0) continue;
      if (dc && dr && !(open[r * cols + nc] && open[nr * cols + c])) continue;
      previous[n] = i;
      queue.push(n);
    }
  }
  if (previous[start] < 0) return [];
  const path: Point[] = [from];
  for (let i = start; i !== goal; i = previous[i]) path.push({ x: px(i % cols), z: pz(Math.floor(i / cols)) });
  path.push(to);
  // Se quitan los puntos intermedios cuando se puede ir en línea recta.
  const clear = (a: Point, b: Point) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.15); for (let i = 1; i < n; i++) if (!free(plan, blocked, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, radius)) return false; return true; };
  const out = [path[0]];
  for (let i = 0; i < path.length - 1;) { let j = path.length - 1; while (j > i + 1 && !clear(path[i], path[j])) j--; out.push(path[j]); i = j; }
  return out;
}
