/**
 * Reparto de las barras del Secuenciador en filas dentro de una misma línea (máquina u operario).
 * - Las que coinciden en el tiempo no se tapan: van en filas distintas.
 * - Dos fases de la MISMA OF que son ramas paralelas (ninguna depende, directa o indirectamente, de la otra) tampoco comparten fila
 *   aunque una vaya después de la otra: si compartieran fila parecería que una espera a la otra, y no es así.
 * Sólo cambia cómo se dibuja; el plan no se toca.
 */
export interface LaneItem {
  id: number;
  orderId: number;
  /** Posición izquierda y derecha de la barra, en píxeles (lo que se ve). */
  a: number;
  b: number;
  /** Fases de las que depende directamente (identificadores de OT). */
  predecessors?: number[];
}

export function packRows(items: LaneItem[], ancestors: (id: number) => Set<number>): { rows: Map<number, number>; count: number } {
  const rows = new Map<number, number>();
  const ends: number[] = [];
  const members: LaneItem[][] = [];
  const parallel = (x: LaneItem, y: LaneItem) =>
    x.orderId === y.orderId && !ancestors(x.id).has(y.id) && !ancestors(y.id).has(x.id);
  const sorted = [...items].sort((x, y) => x.a - y.a || x.b - y.b);
  for (const x of sorted) {
    let row = -1;
    for (let r = 0; r < ends.length; r++) {
      if (ends[r] <= x.a + 0.5 && !members[r].some((y) => parallel(x, y))) {
        row = r;
        break;
      }
    }
    if (row < 0) {
      row = ends.length;
      ends.push(x.b);
      members.push([x]);
    } else {
      ends[row] = x.b;
      members[row].push(x);
    }
    rows.set(x.id, row);
  }
  return { rows, count: Math.max(1, ends.length) };
}

/** Todas las fases anteriores (directas e indirectas) de cada OT, a partir de sus predecesoras directas. */
export function ancestorsOf(direct: Map<number, number[]>): (id: number) => Set<number> {
  const cache = new Map<number, Set<number>>();
  const walk = (id: number, seen: Set<number>): Set<number> => {
    const hit = cache.get(id);
    if (hit) return hit;
    const out = new Set<number>();
    if (seen.has(id)) return out; // protección ante ciclos
    seen.add(id);
    for (const p of direct.get(id) ?? []) {
      out.add(p);
      walk(p, seen).forEach((q) => out.add(q));
    }
    seen.delete(id);
    cache.set(id, out);
    return out;
  };
  return (id) => walk(id, new Set());
}
