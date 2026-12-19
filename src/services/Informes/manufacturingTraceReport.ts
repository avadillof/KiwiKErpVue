import { backendUrl } from "@/services/backendUrl";
import { formatQuantity, ordGet } from "@/services/Fabricacion/ordersApi";
import { buildReportPdf, type ReportColumn, type ReportCompany, type ReportRow } from "./reportEngine";

/** Carpeta documental donde se guardan los informes de trazabilidad (entityId = id de la OF). */
export const TRACE_REPORT_FOLDER = "ATTACHEMENTS_MANUFACTURING_TRACEABILITY";
export const TRACE_REPORT_CODE = "RPT-FAB-003";

export interface TraceReportComponent {
  code: string;
  description: string | null;
  planned: number | string;
  consumed: number | string;
  consumedAt: string | null;
  childOrder: string | null;
  serialCount: number;
  result: "IGUAL" | "DISTINTO" | "PENDIENTE";
}

export interface TraceReportUnit {
  serial: string;
  components: { componentCode: string; serial: string; originOrder: string | null; linkedAt: string | null }[];
}

export interface TraceReportData {
  orderId: number;
  orderCode: string;
  status: string;
  quantity: number | string;
  outputQuantity: number | string | null;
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

export function verdictText(data: Pick<TraceReportData, "verdict" | "differences">): string {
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
  { key: "serials", header: "Series", align: "right" },
  { key: "result", header: "Resultado" },
];
const UNIT_COLUMNS: ReportColumn[] = [
  { key: "unit", header: "Unidad (serie)" },
  { key: "component", header: "Pieza" },
  { key: "serial", header: "Serie consumida" },
  { key: "origin", header: "OF de origen de la serie" },
  { key: "linked", header: "Asignada a la unidad" },
];
const LOOSE_COLUMNS: ReportColumn[] = [
  { key: "component", header: "Pieza" },
  { key: "serial", header: "Serie consumida" },
];

/** Compone el PDF corporativo (mismo motor que RPT-FAB-001/002) y devuelve su URL de objeto. */
export async function buildTraceReportPdf(data: TraceReportData, company: ReportCompany): Promise<string> {
  const num = (v: number | string | null | undefined) => formatQuantity(v ?? 0);
  const summary: ReportRow[] = [
    { label: "Resultado", value: verdictText(data) },
    { label: "Orden de fabricación", value: `${data.orderCode} · ${data.status === "FINISHED" ? "Terminada" : "En curso"}` },
    { label: "Producto", value: `${data.productCode} · ${data.productDescription ?? ""}` },
    { label: "Unidades", value: `${num(data.quantity)} previstas / ${num(data.outputQuantity)} generadas` },
    { label: "Entrada de producto", value: stamp(data.outputAt) },
    { label: "Proceso y lista de materiales", value: `${data.processCode ?? "—"}${data.processRevision ? ` · Rev. ${data.processRevision}` : ""} · Lista ${data.bomRevision ? `Rev. ${data.bomRevision}` : "—"}` },
  ];
  const components: ReportRow[] = data.components.map((c) => ({
    code: c.code,
    description: c.description ?? "",
    child: c.childOrder ?? "",
    planned: num(c.planned),
    consumed: num(c.consumed),
    diff: num(Number(c.consumed) - Number(c.planned)),
    serials: c.serialCount ? String(c.serialCount) : "",
    result: RESULT_LABEL[c.result] ?? c.result,
  }));
  const unitRows: ReportRow[] = [];
  data.units.forEach((u) => {
    if (!u.components.length) {
      unitRows.push({ unit: u.serial, component: "Sin series de componentes", serial: "", origin: "", linked: "" });
      return;
    }
    u.components.forEach((c, i) => unitRows.push({
      unit: i === 0 ? u.serial : "", component: c.componentCode, serial: c.serial,
      origin: c.originOrder ?? "", linked: stamp(c.linkedAt),
    }));
  });
  const sections = [
    { title: "RESUMEN", rows: summary, columns: SUMMARY_COLUMNS, bodyFontSize: 8 },
    { title: "1. COMPONENTES: PREVISTO FRENTE A REAL", rows: components, columns: COMPONENT_COLUMNS, bodyFontSize: 7.5 },
    ...(unitRows.length ? [{ title: "2. SERIES POR UNIDAD FABRICADA", rows: unitRows, columns: UNIT_COLUMNS, bodyFontSize: 7.5, startOnNewPage: true }] : []),
    ...(data.unassignedSerials.length
      ? [{ title: "SERIES CONSUMIDAS AÚN SIN UNIDAD ASIGNADA", rows: data.unassignedSerials.map((s) => ({ component: s.componentCode, serial: s.serial })), columns: LOOSE_COLUMNS, bodyFontSize: 7.5 }]
      : []),
  ];
  return buildReportPdf({
    code: TRACE_REPORT_CODE,
    title: "Informe de trazabilidad de fabricación",
    subtitle: `${data.orderCode} — ${data.productCode} ${data.productDescription ?? ""}`.trim(),
    filtersText: `Previsto = lista de materiales congelada al confirmar · Real = consumos y series registrados · Generado ${stamp(new Date().toISOString())}`,
    columns: COMPONENT_COLUMNS,
    rows: components,
    sections,
    dottedRows: true,
    redWhen: (row) => row.result === RESULT_LABEL.DISTINTO,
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
export async function saveTraceReportAnnex(orderId: number, pdfUrl: string, fileName: string): Promise<void> {
  const blob = await (await fetch(pdfUrl)).blob();
  const form = new FormData();
  form.append("entity", TRACE_REPORT_FOLDER);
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
