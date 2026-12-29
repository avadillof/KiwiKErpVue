import type { FichaSection } from "@/services/Productos/fichaSections";
import { ORIGIN } from "./origins";

export type TrackingKey = "needs" | "records" | "held" | "inspections" | "reports" | "controls" | "own" | "incidents" | "tests" | "products";
/** Algo por atender en un apartado. show: deja su lista filtrada por eso. */
export type Pending = { value: number; one: string; many: string; show: () => void };
type Item = Omit<FichaSection, "status" | "warn"> & { key: TrackingKey; /** Sin nada pendiente. */ calm: string };

const general = "Todo junto";
const ITEMS: Item[] = [
  { key: "needs", group: ORIGIN.supplier.label, label: "Lo que falta", icon: "pi pi-send", description: "Certificados del material que compras y que todavía no han llegado.", calm: "Nada por pedir" },
  { key: "records", group: ORIGIN.supplier.label, label: "Certificados recibidos", icon: ORIGIN.supplier.icon, description: "Los que han mandado los proveedores, y si valen.", calm: "Todos revisados" },
  { key: "held", group: ORIGIN.supplier.label, label: "Material retenido", icon: "pi pi-lock", description: "Lo que ha entrado sin su certificado y qué no se puede hacer mientras tanto.", calm: "Nada retenido" },
  { key: "inspections", group: ORIGIN.inspector.label, label: "Inspecciones", icon: ORIGIN.inspector.icon, description: "Lo que comprueba un inspector, un cliente o un laboratorio, y para cuándo.", calm: "Al día" },
  { key: "reports", group: ORIGIN.inspector.label, label: "Actas", icon: "pi pi-file-check", description: "Los documentos que mandan los inspectores y los laboratorios, con los ensayos y las series que amparan.", calm: "Todas revisadas" },
  { key: "controls", group: ORIGIN.internal.label, label: "Controles en fábrica", icon: ORIGIN.internal.icon, description: "Controles y ensayos que hace tu gente dentro de una fase.", calm: "Al día" },
  { key: "own", group: ORIGIN.own.label, label: "Certificados emitidos", icon: ORIGIN.own.icon, description: "Los que prepara, firma y entrega tu empresa.", calm: "Al día" },
  { key: "incidents", group: general, label: "Incidencias", icon: "pi pi-exclamation-triangle", description: "Lo que no ha salido conforme y lo que se ha decidido, venga de donde venga.", calm: "Ninguna abierta" },
  { key: "tests", group: general, label: "Ensayos por serie", icon: "pi pi-table", description: "Todos los ensayos de una orden, internos y externos, serie a serie.", calm: "Internos y externos" },
  { key: "products", group: general, label: "Artículos", icon: "pi pi-box", description: "Los artículos marcados «Con certificado» y qué se le pide a cada uno.", calm: "Todos configurados" },
];
export const isTracking = (key: unknown): key is TrackingKey => ITEMS.some((i) => i.key === key);
export const pendingText = (p: Pending) => `${p.value} ${p.value === 1 ? p.one : p.many}`;

/** Apartados de Calidad y certificados, agrupados por quién hace cada cosa y con lo que hay por atender en cada uno. */
export const trackingSections = (pending: Partial<Record<TrackingKey, Pending[]>>): FichaSection[] => ITEMS.map(({ calm, ...item }) => {
  const open = (pending[item.key] ?? []).filter((p) => p.value > 0);
  return { ...item, status: open.length ? open.slice(0, 2).map(pendingText).join(", ") : calm, warn: open.length > 0 };
});
