import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { daySpans, type DayReport, type ReportJob, type ReportRow } from "@/services/Fabricacion/dayReport";
import { summarizeBlocks } from "@/services/Fabricacion/blockReasons";
import { collapseLabel, hours } from "@/services/Fabricacion/planTimeline";
import { formatQuantity } from "@/services/Fabricacion/ordersApi";
import { loadLogo, type ReportCompany } from "./reportEngine";

/**
 * Plan de taller de un día en A4 apaisado, para entregar en papel a los responsables: por máquina y por operario, con casillas para anotar lo real y
 * espacio para la firma. Solo dibuja lo que ya ha calculado el plan.
 */
export const DAY_PLAN_CODE = "RPT-FAB-004";

/** Datos del documento archivado; sin ellos el PDF sale marcado como vista previa. */
export type DayPlanDocument = { code: string; version: number; user: string; at: string; deliveredTo: string };

type Rgb = [number, number, number];
const BRAND: Rgb = [156, 193, 10];
const DARK: Rgb = [67, 90, 21];
const INK: Rgb = [31, 45, 41];
const MUTED: Rgb = [91, 107, 102];
const RED: Rgb = [178, 38, 38];
const SOFT: Rgb = [243, 247, 233];
const LEFT = 12;
const RIGHT = 285;
const BOTTOM = 189;
const PAGE_TOP = 22;

const minutesOf = (job: ReportJob, date: string) =>
  daySpans(job, date).reduce((sum, [a, b]) => sum + (new Date(b).getTime() - new Date(a).getTime()) / 60_000, 0);
/** Las fuentes estándar del PDF no tienen algunos símbolos. */
const clean = (text: unknown) => String(text ?? "").replace(/[→↓]/g, "->").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\u2212\u2011]/g, "-");
const status = (job: ReportJob) => (job.status === "IN_PROGRESS" ? "En curso" : job.status === "PAUSED" ? "Pausada" : "");

export function notices(row: Pick<ReportRow, "job" | "late">): string {
  const material = summarizeBlocks(row.job.materialBlock ? [row.job.materialBlock] : [])[0];
  return [
    status(row.job),
    material ? (material.parts?.length ? `Falta material (${material.parts.length})` : "Sin liberar al taller") : "",
    row.late ? `OF ${row.job.lateDays} ${row.job.lateDays === 1 ? "día" : "días"} tarde` : "",
  ].filter(Boolean).join("\n");
}

/** Lo que identifica al plan: si no cambia nada de esto, es el mismo plan y no se archiva otra vez. */
export function dayPlanContent(report: DayReport): string {
  return JSON.stringify({
    day: report.date,
    machines: report.machines.map((m) => [m.label, m.shifts, m.downtime, m.rows.map((r) => [r.job.code, r.span, r.job.operation, r.job.operators, notices(r)])]),
    unassigned: report.unassignedJobs.map((j) => [j.code, j.issue]),
    incidents: report.incidents.map((i) => [i.kind, i.resource, i.from, i.to, i.reason]),
  });
}

export const dayPlanOrders = (report: DayReport) => [...new Set(report.machines.flatMap((m) => m.rows.map((r) => r.job.orderCode)))].sort();

export async function buildDayPlanPdf(report: DayReport, company: ReportCompany, document: DayPlanDocument | null): Promise<Blob> {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  const logo = await loadLogo(company.logoUrl);
  const font = (size: number, bold = false, color: Rgb = INK) => { doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(...color); };
  const rule = (y: number, width = 0.8) => { doc.setDrawColor(...BRAND); doc.setLineWidth(width); doc.line(LEFT, y, RIGHT, y); };
  const busy = report.machines.filter((m) => m.rows.length);
  const idle = report.machines.filter((m) => !m.rows.length);
  const generated = document ? `${document.at.slice(8, 10)}/${document.at.slice(5, 7)}/${document.at.slice(0, 4)} ${document.at.slice(11, 16)}` : report.generatedAt;

  // ------------------------------------------------------------- cabecera de la primera página
  let x = LEFT;
  if (logo) {
    try {
      const size = doc.getImageProperties(logo);
      const scale = Math.min(34 / size.width, 20 / size.height);
      doc.addImage(logo, "PNG", LEFT, 9, size.width * scale, size.height * scale, undefined, "FAST");
      x = LEFT + size.width * scale + 6;
    } catch { /* logo en otro formato: se omite */ }
  }
  font(19, true); doc.text("Plan de taller", x, 17);
  font(13, true, DARK); doc.text(clean(report.title), x, 24.5);
  font(8, false, MUTED); doc.text(clean(`Generado el ${generated}${document ? ` por ${document.user}` : ""}`), x, 29.5);
  if (document) {
    font(12, true); doc.text(document.code, RIGHT, 16, { align: "right" });
    font(8.5, false, MUTED); doc.text(`Versión ${document.version} · ${DAY_PLAN_CODE}`, RIGHT, 21.5, { align: "right" });
    if (document.deliveredTo) doc.text(clean(`Entregado a: ${document.deliveredTo}`), RIGHT, 26, { align: "right" });
  } else {
    font(11, true, RED); doc.text("VISTA PREVIA", RIGHT, 16, { align: "right" });
    font(8.5, false, MUTED); doc.text("Sin archivar: no válido para taller", RIGHT, 21.5, { align: "right" });
  }
  rule(33, 1);

  // ------------------------------------------------------------- cifras del día
  const rows = busy.flatMap((m) => m.rows);
  const total = rows.reduce((sum, r) => sum + minutesOf(r.job, report.date), 0);
  const short = new Set(rows.filter((r) => r.job.materialBlock).map((r) => r.job.orderCode)).size;
  const facts: { value: string; label: string; bad?: boolean }[] = [
    { value: String(report.phases), label: report.phases === 1 ? "fase" : "fases" },
    { value: hours(Math.round(total)), label: "trabajo previsto" },
    { value: `${report.machinesWithWork} de ${report.machinesTotal}`, label: "máquinas con trabajo" },
    { value: String(report.operators.length), label: report.operators.length === 1 ? "operario" : "operarios" },
    { value: String(short), label: "OF pendientes de material", bad: short > 0 },
    { value: String(report.lateOrders), label: "OF con retraso", bad: report.lateOrders > 0 },
  ];
  const gap = 4;
  const w = (RIGHT - LEFT - gap * (facts.length - 1)) / facts.length;
  facts.forEach((fact, i) => {
    const left = LEFT + i * (w + gap);
    doc.setFillColor(...(fact.bad ? ([253, 238, 236] as Rgb) : SOFT)); doc.setDrawColor(...(fact.bad ? ([236, 178, 172] as Rgb) : ([209, 223, 174] as Rgb))); doc.setLineWidth(0.3);
    doc.roundedRect(left, 37, w, 14, 1.5, 1.5, "FD");
    font(12.5, true, fact.bad ? RED : INK); doc.text(fact.value, left + 3.5, 43.5);
    font(8, false, MUTED); doc.text(fact.label, left + 3.5, 48.3);
  });
  let y = 56;

  if (report.incidents.length) {
    const lines = report.incidents.flatMap((i) => doc.splitTextToSize(clean(`${i.resource ?? (i.kind === "MACHINE" ? "Máquina" : "Operario")}: ${i.kind === "MACHINE" ? "parada" : "ausente"} desde ${i.from.slice(8, 10)}/${i.from.slice(5, 7)} ${i.from.slice(11, 16)}${i.to ? ` hasta ${i.to.slice(8, 10)}/${i.to.slice(5, 7)} ${i.to.slice(11, 16)}` : ", sin fecha de fin"}. ${i.reason}`), RIGHT - LEFT - 8) as string[]);
    const height = 8 + lines.length * 4.2;
    doc.setFillColor(253, 238, 236); doc.setDrawColor(236, 178, 172); doc.setLineWidth(0.3); doc.roundedRect(LEFT, y - 1, RIGHT - LEFT, height, 1.5, 1.5, "FD");
    font(9.5, true, RED); doc.text("Incidencias abiertas: el plan no cuenta con estos recursos", LEFT + 4, y + 4);
    font(9); lines.forEach((line, i) => doc.text(line, LEFT + 4, y + 8.6 + i * 4.2));
    y += height + 4;
  }

  const room = (needed: number) => { if (y + needed > BOTTOM) { doc.addPage(); y = PAGE_TOP; } };
  const heading = (text: string, hint: string) => {
    room(34);
    font(12, true, DARK); doc.text(text, LEFT, y + 3);
    const at = LEFT + doc.getTextWidth(text) + 3;
    font(8.5, false, MUTED); doc.text(hint, at, y + 3);
    y += 6;
  };
  const table = (title: string, detail: string, head: string[], body: string[][], widths: Record<number, number>, options: { check?: number; blank?: number[]; bold?: number[]; warn?: number; minHeight?: number }) => {
    autoTable(doc, {
      startY: y,
      margin: { left: LEFT, right: 297 - RIGHT, top: PAGE_TOP, bottom: 210 - BOTTOM },
      head: [[{ content: clean(title), colSpan: Math.ceil(head.length / 2), styles: { fillColor: DARK, lineColor: DARK, textColor: 255, fontSize: 10.5, halign: "left" } }, { content: clean(detail), colSpan: head.length - Math.ceil(head.length / 2), styles: { fillColor: DARK, lineColor: DARK, textColor: 255, fontSize: 8.5, fontStyle: "normal", halign: "right" } }], head],
      body: body.map((line) => line.map(clean)),
      theme: "grid",
      rowPageBreak: "avoid",
      styles: { fontSize: 9, cellPadding: { top: 1.6, bottom: 1.6, left: 1.8, right: 1.8 }, valign: "middle", textColor: INK, lineColor: [205, 214, 196], lineWidth: 0.2, overflow: "linebreak", minCellHeight: options.minHeight ?? 9 },
      headStyles: { fillColor: [232, 240, 209], textColor: DARK, fontSize: 8, fontStyle: "bold", minCellHeight: 6, lineColor: [205, 214, 196], lineWidth: 0.2 },
      alternateRowStyles: { fillColor: [250, 252, 246] },
      columnStyles: Object.fromEntries(Object.entries(widths).map(([index, cellWidth]) => [index, { cellWidth }])),
      didParseCell: (data) => {
        if (data.section !== "body") return;
        if (options.bold?.includes(data.column.index)) data.cell.styles.fontStyle = "bold";
        if (options.blank?.includes(data.column.index)) data.cell.styles.fillColor = [255, 255, 255];
        if (data.column.index === options.warn && data.cell.raw) { data.cell.styles.textColor = RED; data.cell.styles.fontSize = 8; data.cell.styles.fontStyle = "bold"; }
      },
      didDrawCell: (data) => {
        if (data.section !== "body" || data.column.index !== options.check) return;
        doc.setDrawColor(...MUTED); doc.setLineWidth(0.35); doc.setFillColor(255, 255, 255);
        doc.rect(data.cell.x + data.cell.width / 2 - 2.2, data.cell.y + data.cell.height / 2 - 2.2, 4.4, 4.4, "FD");
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  };

  // ------------------------------------------------------------- por máquina
  if (!busy.length) { font(11, false, MUTED); doc.text("No hay trabajo previsto para este día.", LEFT, y + 6); y += 14; }
  else heading("Trabajo por máquina", "Marca lo terminado y anota la hora real y cualquier incidencia.");
  for (const machine of busy) {
    room(38);
    const minutes = machine.rows.reduce((sum, r) => sum + minutesOf(r.job, report.date), 0);
    table(collapseLabel(machine.label), `Turno ${machine.shifts}${machine.downtime ? ` · PARADA ${machine.downtime}` : ""} · ${machine.rows.length} ${machine.rows.length === 1 ? "fase" : "fases"} · ${hours(Math.round(minutes))}`,
      ["Hora prevista", "OT", "Fase", "Pieza", "Cant.", "Operarios", "Avisos", "Hecho", "Inicio real", "Fin real", "Observaciones"],
      machine.rows.map((r) => [r.span, r.job.code, r.job.operation ?? "", `${r.job.productCode}${r.job.customer ? `\n${r.job.customer}` : ""}`, r.job.quantity == null ? "" : formatQuantity(r.job.quantity), r.job.operators.join(", ") || "Sin operario", notices(r), "", "", "", ""]),
      { 0: 24, 1: 27, 2: 42, 3: 34, 4: 11, 5: 32, 6: 27, 7: 13, 8: 16, 9: 16 }, { check: 7, blank: [7, 8, 9, 10], bold: [0, 1], warn: 6 });
  }
  if (idle.length) {
    const lines = doc.splitTextToSize(clean(`Sin trabajo previsto: ${idle.map((m) => `${collapseLabel(m.label)}${m.downtime ? " (parada)" : ""}`).join(" · ")}`), RIGHT - LEFT) as string[];
    room(lines.length * 4.2 + 4);
    font(8.5, false, MUTED); doc.text(lines, LEFT, y); y += lines.length * 4.2 + 4;
  }

  // ------------------------------------------------------------- qué material falta en cada orden
  const pending = new Map<string, { product: string; missing: string }>();
  for (const { job } of rows) {
    if (!job.materialBlock || pending.has(job.orderCode)) continue;
    const parts = summarizeBlocks([job.materialBlock])[0]?.parts ?? [];
    pending.set(job.orderCode, { product: job.productCode, missing: parts.length ? parts.map((part) => `${part.code} (${part.missing})`).join(", ") : "Material completo; falta liberar la orden al taller" });
  }
  if (pending.size) {
    room(30);
    table("Material pendiente", "Estas órdenes no pueden empezar hasta reservarlo y liberarlas", ["OF", "Pieza", "Componentes que faltan (cantidad)"],
      [...pending].sort((a, b) => a[0].localeCompare(b[0])).map(([code, item]) => [code, item.product, item.missing]), { 0: 28, 1: 45 }, { bold: [0], minHeight: 7 });
  }

  // ------------------------------------------------------------- por operario: hoja aparte, para repartir
  if (report.operators.length) {
    doc.addPage(); y = PAGE_TOP;
    heading("Trabajo por operario", "El mismo plan, ordenado por persona para repartirlo.");
    for (const person of report.operators) {
      room(34);
      const minutes = person.rows.reduce((sum, r) => sum + minutesOf(r.job, report.date), 0);
      table(person.name, `${person.rows.length} ${person.rows.length === 1 ? "fase" : "fases"} · ${hours(Math.round(minutes))}`,
        ["Hora prevista", "OT", "OF", "Fase", "Pieza", "Cant.", "Máquina", "Avisos"],
        person.rows.map((r) => [r.span, r.job.code, r.job.orderCode, r.job.operation ?? "", r.job.productCode, r.job.quantity == null ? "" : formatQuantity(r.job.quantity), collapseLabel(r.machine), notices(r)]),
        { 0: 26, 1: 29, 2: 25, 3: 66, 4: 40, 5: 13, 6: 42 }, { bold: [0, 1], warn: 7, minHeight: 7 });
    }
  }
  if (report.unassignedJobs.length) {
    room(30);
    table("Fases sin hueco en el plan", "No tienen hora asignada; no son solo de este día", ["OT", "OF", "Fase", "Motivo"],
      report.unassignedJobs.map((j) => [j.code, j.orderCode, j.operation ?? "", j.issue ?? "Sin motivo indicado"]), { 0: 32, 1: 28, 2: 80 }, { bold: [0], minHeight: 7 });
  }

  // ------------------------------------------------------------- firmas
  room(40);
  font(10.5, true, DARK); doc.text("Entrega y conformidad", LEFT, y + 3); y += 6;
  const boxes = [["Entregado por", document?.user ?? ""], ["Recibido por (responsable de taller)", document?.deliveredTo ?? ""], ["Cierre de la jornada (revisado por)", ""]];
  const bw = (RIGHT - LEFT - 8) / 3;
  boxes.forEach(([label, name], i) => {
    const left = LEFT + i * (bw + 4);
    doc.setDrawColor(190, 200, 178); doc.setLineWidth(0.3); doc.setFillColor(255, 255, 255); doc.roundedRect(left, y, bw, 28, 1.5, 1.5, "FD");
    font(8.5, true, DARK); doc.text(label, left + 3, y + 5);
    font(8, false, MUTED); doc.text(clean(`Nombre: ${name}`), left + 3, y + 11); doc.text("Fecha y hora:", left + 3, y + 17); doc.text("Firma:", left + 3, y + 23);
  });

  // ------------------------------------------------------------- cabecera corta y pie en todas
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    if (page > 1) {
      font(10, true); doc.text(clean(`Plan de taller · ${report.title}`), LEFT, 12);
      font(9, true, document ? INK : RED); doc.text(document ? document.code : "VISTA PREVIA", RIGHT, 12, { align: "right" });
      rule(15, 0.6);
    }
    rule(193);
    font(8.5, true); doc.text(clean(company.name || "KiwiKERP"), LEFT, 197.5);
    font(7.5, false, MUTED);
    doc.text(document ? "Documento archivado en KiwiKERP. Recoge el plan previsto en el momento de generarlo." : "Vista previa: el plan puede cambiar hasta que se archive.", LEFT, 201.5);
    doc.text(`${document ? `${document.code} · ` : ""}Página ${page}/${pages}`, RIGHT, 197.5, { align: "right" });
  }
  doc.setProperties({ title: document ? `Plan de taller ${document.code}` : "Plan de taller (vista previa)", subject: report.title, author: company.name || "KiwiKERP", creator: "KiwiKERP" });
  return doc.output("blob");
}
