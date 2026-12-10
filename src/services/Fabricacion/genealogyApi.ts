/** Una serie en la genealogía: lo que se consumió para fabricarla (components) y la OF que la fabricó. */
export interface SerialNode {
  id: number;
  code: string;
  status: string;
  externalCode: string | null;
  productCode: string;
  productName: string;
  order: string;
  components: SerialNode[];
}

export interface SerialMatch {
  id: number;
  code: string;
  status: string;
  externalCode: string | null;
  productCode: string;
  productName: string;
  /** De qué series de componentes está hecha. */
  components: SerialNode[];
  /** En qué unidades fabricadas se usó (de la más cercana a la más lejana). */
  usedIn: Omit<SerialNode, "components">[];
  /** Consumida por una OF pero aún sin unidad concreta. */
  unassigned: { order: string } | null;
}
