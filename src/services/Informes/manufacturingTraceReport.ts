import { backendUrl } from "@/services/backendUrl";
import { formatQuantity, ordGet } from "@/services/Fabricacion/ordersApi";
import { buildReportPdf, type ReportColumn, type ReportCompany, type ReportRow } from "./reportEngine";

/** Carpeta documental donde se guardan los informes de trazabilidad (entityId = id de la OF). */
export const TRACE_REPORT_FOLDER = "ATTACHEMENTS_MANUFACTURING_TRACEABILITY";
export const TRACE_REPORT_CODE = "RPT-FAB-003";
/** Carpetas del albarán de venta y de los documentos del pedido, donde también se guarda el informe de la OF cuyas series se entregan. */
export const DELIVERY_TRACE_FOLDER = "ATTACHEMENTS_SALESALBARANES_TRAZABILIDAD";
export const SALES_ORDER_DOCS_FOLDER = "ATTACHEMENTS_SALESPEDIDOS_DOCUMENTS";

export interface TraceReportComponent {
  /** Conjunto fantasma del que cuelga; null si es línea directa. */
  via?: string | null;
  code: string;
  description: string | null;
  planned: number | string;
  consumed: number | string;
  /** De lo consumido, lo que se fue con unidades desechadas; y lo previsto que no se usó. */
  waste?: number | string;
  leftover?: number | string;
  consumedAt: string | null;
  childOrder: string | null;
  serialCount: number;
  serialCodes: string[];
  lots?: { lot: string; quantity: number | string }[];
  result: "IGUAL" | "DISTINTO" | "PENDIENTE";
}

export interface TraceReportNode {
  componentCode: string;
  serial: string;
  originOrder: string | null;
  linkedAt: string | null;
  level: number;
  children: TraceReportNode[];
}

export interface TraceReportUnit {
  serial: string;
  components: TraceReportNode[];
}

export interface TraceReportData {
  orderId: number;
  orderCode: string;
  status: string;
  quantity: number | string;
  outputQuantity: number | string | null;
  concededQuantity?: number | string;
  scrappedQuantity?: number | string;
  unmadeQuantity?: number | string;
  concededSerials?: string[];
  scrappedSerials?: string[];
  outputAt: string | null;
  finishedAt: string | null;
  productCode: string;
  productDescription: string | null;
  processCode: string | null;
  processRevision: string | null;
  bomRevision: string | null;
  verdict: "CUADRA" | "REVISAR" | "EN_CURSO";
  differences: number;
  components: TraceReportComponent[];
  units: TraceReportUnit[];
  unassignedSerials: { componentCode: string; serial: string }[];
}

const RESULT_LABEL: Record<string, string> = { IGUAL: "Igual", DISTINTO: "Distinto", PENDIENTE: "Pendiente" };

export function verdictText(data: Pick<TraceReportData, "verdict" | "differences" | "scrappedQuantity">): string {
  if (data.verdict === "CUADRA" && Number(data.scrappedQuantity)) return "Todo cuadra: lo consumido corresponde a lo fabricado y a lo desechado.";
  if (data.verdict === "CUADRA") return "Todo cuadra: lo consumido es lo previsto.";
  if (data.verdict === "EN_CURSO") return "La orden sigue en curso: hay componentes pendientes de consumir.";
  return `Revisar: ${data.differences} ${data.differences === 1 ? "componente difiere" : "componentes difieren"} de lo previsto.`;
}

const stamp = (value: string | null | undefined): string => {
  if (!value || value === "null") return "—";
  const d = new Date(value.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return value;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export async function fetchTraceReport(orderId: number): Promise<TraceReportData> {
  return ordGet<TraceReportData>(`/WebGetManufacturingTraceReport/${orderId}`);
}

const SUMMARY_COLUMNS: ReportColumn[] = [
  { key: "label", header: "Dato" },
  { key: "value", header: "Valor" },
];
const COMPONENT_COLUMNS: ReportColumn[] = [
  { key: "code", header: "Pieza" },
  { key: "description", header: "Descripción" },
  { key: "child", header: "OF que la fabrica" },
  { key: "planned", header: "Previsto", align: "right" },
  { key: "consumed", header: "Real", align: "right" },
  { key: "diff", header: "Diferencia", align: "right" },
  { key: "result", header: "Resultado" },
];
const UNIT_COLUMNS: ReportColumn[] = [
  { key: "component", header: "Pieza" },
  { key: "type", header: "Tipo" },
  { key: "serial", header: "Serie" },
  { key: "origin", header: "OF de origen de la serie" },
  { key: "linked", header: "Asignada" },
];


/** Madre = serie hecha con otras series; hija = serie que forma parte de otra; el resto, componente directo. */
const nodeType = (node: TraceReportNode): string => {
  const mother = node.children.length > 0;
  if (node.level > 1) return mother ? "Hija y madre" : "Hija";
  return mother ? "Madre" : "Componente";
};
const LOOSE_COLUMNS: ReportColumn[] = [
  { key: "component", header: "Pieza" },
  { key: "serial", header: "Serie consumida" },
];

/** «3 previstas / 2 en almacén (1 por concesión) / 1 desechada». */
export function unitsText(data: Pick<TraceReportData, "quantity" | "outputQuantity" | "concededQuantity" | "scrappedQuantity" | "unmadeQuantity">): string {
  const part = (v: number | string | undefined, one: string, many: string) => (Number(v) ? [`${formatQuantity(v!)} ${Number(v) === 1 ? one : many}`] : []);
  return [`${formatQuantity(data.quantity)} previstas`, `${formatQuantity(data.outputQuantity ?? 0)} en almacén${Number(data.concededQuantity) ? ` (${formatQuantity(data.concededQuantity!)} por concesión)` : ""}`,
    ...part(data.scrappedQuantity, "desechada", "desechadas"), ...part(data.unmadeQuantity, "sin fabricar", "sin fabricar")].join(" / ");
}

/** Compone el PDF corporativo (mismo motor que RPT-FAB-001/002) y devuelve su URL de objeto. */
export async function buildTraceReportPdf(data: TraceReportData, company: ReportCompany, context?: string): Promise<string> {
  const num = (v: number | string | null | undefined) => formatQuantity(v ?? 0);
  const summary: ReportRow[] = [
    { label: "Resultado", value: verdictText(data) },
    { label: "Orden de fabricación", value: `${data.orderCode} · ${data.status === "FINISHED" ? "Terminada" : "En curso"}` },
    { label: "Producto", value: `${data.productCode} · ${data.productDescription ?? ""}` },
    { label: "Unidades", value: unitsText(data) },
    ...(data.concededSerials?.length ? [{ label: "Series por concesión", value: data.concededSerials.join(", ") }] : []),
    ...(data.scrappedSerials?.length ? [{ label: "Series desechadas", value: data.scrappedSerials.join(", ") }] : []),
    { label: "Entrada de producto", value: stamp(data.outputAt) },
    { label: "Proceso y lista de materiales", value: `${data.processCode ?? "—"}${data.processRevision ? ` · Rev. ${data.processRevision}` : ""} · Lista ${data.bomRevision ? `Rev. ${data.bomRevision}` : "—"}` },
  ];
  // Cada componente con series lleva debajo una fila con todas sus series (se ajustan en varias líneas; ninguna se recorta ni se sale de la página).
  const components: ReportRow[] = data.components.flatMap((c): ReportRow[] => {
    const main: ReportRow = {
      code: c.code,
      description: `${c.description ?? ""}${c.via ? ` (en ${c.via})` : ""}`,
      child: c.childOrder ?? "",
      planned: num(c.planned),
      consumed: num(c.consumed),
      diff: num(Number(c.consumed) - Number(c.planned)),
      result: RESULT_LABEL[c.result] ?? c.result,
    };
    const serials = c.serialCodes ?? [];
    const lots = c.lots ?? [];
    const sub = (text: string) => ({ code: "", description: text, child: "", planned: "", consumed: "", diff: "", result: "", sub: true });
    const extra = [];
    if (Number(c.waste)) extra.push(sub(`Merma: ${num(c.waste)}, en unidades desechadas`));
    if (Number(c.leftover)) extra.push(sub(`Sin usar: ${num(c.leftover)}, sigue en almacén`));
    if (lots.length) extra.push(sub(`Lotes (${lots.length}): ${lots.map((l) => `${l.lot} (${num(l.quantity)})`).join(", ")}`));
    if (serials.length) extra.push(sub(`Series (${serials.length}): ${serials.join(", ")}`));
    return [main, ...extra];
  });
  const unitRows: ReportRow[] = [];
  const addNode = (node: TraceReportNode) => {
    unitRows.push({
      component: `${"      ".repeat(Math.max(0, node.level - 1))}» ${node.componentCode}`,
      type: nodeType(node), serial: node.serial, origin: node.originOrder ?? "", linked: stamp(node.linkedAt),
    });
    node.children.forEach(addNode);
  };
  data.units.forEach((u) => {
    unitRows.push({ component: data.productCode, type: "Unidad fabricada", serial: u.serial, origin: data.orderCode, linked: "" });
    if (!u.components.length) unitRows.push({ component: "      » Sin series de componentes", type: "", serial: "", origin: "", linked: "" });
    u.components.forEach(addNode);
  });
  const sections = [
    { title: "RESUMEN", rows: summary, columns: SUMMARY_COLUMNS, bodyFontSize: 8 },
    { title: "1. COMPONENTES: PREVISTO FRENTE A REAL", rows: components, columns: COMPONENT_COLUMNS, bodyFontSize: 7.5 },
    ...(unitRows.length ? [{ title: "2. ÁRBOL DE SERIES POR UNIDAD FABRICADA (de madres a hijas)", rows: unitRows, columns: UNIT_COLUMNS, bodyFontSize: 7.5, startOnNewPage: true }] : []),
    ...(data.unassignedSerials.length
      ? [{ title: "SERIES CONSUMIDAS AÚN SIN UNIDAD ASIGNADA", rows: data.unassignedSerials.map((s) => ({ component: s.componentCode, serial: s.serial })), columns: LOOSE_COLUMNS, bodyFontSize: 7.5 }]
      : []),
  ];
  return buildReportPdf({
    code: TRACE_REPORT_CODE,
    title: "Informe de trazabilidad de fabricación",
    subtitle: `${data.orderCode} — ${data.productCode} ${data.productDescription ?? ""}`.trim(),
    filtersText: `${context ? `${context} · ` : ""}Previsto = lista de materiales congelada al confirmar · Real = consumos y series registrados · Generado ${stamp(new Date().toISOString())}`,
    columns: COMPONENT_COLUMNS,
    rows: components,
    sections,
    dottedRows: true,
    redWhen: (row) => row.result === RESULT_LABEL.DISTINTO,
    subRowWhen: (row) => row.sub === true,
    company,
  });
}

export function traceReportFileName(orderCode: string): string {
  const safe = orderCode.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${TRACE_REPORT_CODE}_${safe}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.pdf`;
}

/** Guarda el PDF como anexo de la OF. Cada informe es un archivo nuevo: el anterior no se sobrescribe. */
export async function saveTraceReportAnnex(orderId: number, pdfUrl: string, fileName: string, folder: string = TRACE_REPORT_FOLDER): Promise<void> {
  const blob = await (await fetch(pdfUrl)).blob();
  const form = new FormData();
  form.append("entity", folder);
  form.append("entityId", String(orderId));
  form.append("files", new File([blob], fileName, { type: "application/pdf" }));
  const response = await fetch(backendUrl("/api/gestdoc/upload"), { method: "POST", body: form });
  if (!response.ok) throw new Error((await response.text()) || "No se pudo guardar el informe como anexo.");
}

/** Genera el informe de una OF y lo guarda como anexo; devuelve la URL del PDF para abrirlo o descargarlo. */
export async function generateAndStoreTraceReport(orderId: number, company: ReportCompany): Promise<{ url: string; fileName: string; data: TraceReportData }> {
  const data = await fetchTraceReport(orderId);
  const url = await buildTraceReportPdf(data, company);
  const fileName = traceReportFileName(data.orderCode);
  await saveTraceReportAnnex(orderId, url, fileName);
  return { url, fileName, data };
}

export interface DeliveryTraceOrders {
  deliveryId: number;
  deliveryCode: string;
  salesOrderIds: number[];
  orders: { orderId: number; orderCode: string; productCode: string; serials: string[] }[];
}

/**
 * Genera el informe de cada OF cuyas series se entregan en el albarán y lo guarda como anexo del albarán, del pedido y de la propia OF.
 * Devuelve los PDF para abrirlos; si el albarán no lleva series fabricadas, la lista sale vacía.
 */
export async function generateDeliveryTraceReports(deliveryId: number, company: ReportCompany): Promise<{ url: string; fileName: string; orderCode: string }[]> {
  const found = await ordGet<DeliveryTraceOrders>(`/WebGetManufacturingTraceReportsOfDelivery/${deliveryId}`);
  const out: { url: string; fileName: string; orderCode: string }[] = [];
  for (const of of found.orders) {
    const data = await fetchTraceReport(of.orderId);
    const url = await buildTraceReportPdf(data, company, `Albarán ${found.deliveryCode} · series entregadas: ${of.serials.length}`);
    const fileName = traceReportFileName(data.orderCode);
    await saveTraceReportAnnex(deliveryId, url, fileName, DELIVERY_TRACE_FOLDER);
    for (const salesOrderId of found.salesOrderIds) await saveTraceReportAnnex(salesOrderId, url, fileName, SALES_ORDER_DOCS_FOLDER);
    await saveTraceReportAnnex(of.orderId, url, fileName);
    out.push({ url, fileName, orderCode: data.orderCode });
  }
  return out;
}
