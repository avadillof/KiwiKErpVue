import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

/**
 * Motor genérico de reportes RPT.
 * Regla: PDF siempre en DIN-A4 apaisado, letra compacta, columnas al contenido,
 * primera página con cabecera completa y pie corporativo en todas.
 * Cada informe aporta un descriptor (columnas + filas); este motor pinta.
 */

export interface ReportColumn {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
}

export type ReportRow = Record<string, string | boolean | number>;

export interface ReportOrder {
  key: string;
  dir: 'asc' | 'desc';
}

export function sortReportRows(rows: ReportRow[], orders: ReportOrder[]): ReportRow[] {
  const list = orders.length ? orders : [{ key: 'name', dir: 'asc' as const }];
  return [...rows].sort((a, b) => {
    for (const o of list) {
      const mult = o.dir === 'desc' ? -1 : 1;
      const va = a[o.key];
      const vb = b[o.key];
      let cmp: number;
      if (typeof va === 'boolean' || typeof vb === 'boolean') cmp = Number(va) - Number(vb);
      else if (typeof va === 'number' || typeof vb === 'number') cmp = Number(va) - Number(vb);
      else cmp = String(va ?? '').localeCompare(String(vb ?? ''), 'es', { sensitivity: 'base' });
      if (cmp !== 0) return cmp * mult;
    }
    return 0;
  });
}

/** Fecha dd/mm/aaaa para el informe (el back devuelve "2026-09-11"). */
export function formatDay(value: unknown): string {
  if (!value) return '';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export interface ReportCompany {
  name: string;
  slogan: string;
  logoUrl: string;
}

export interface ReportSection {
  title: string;
  rows: ReportRow[];
  columns?: ReportColumn[];
  /** Fuerza que el bloque comience en una página independiente. */
  startOnNewPage?: boolean;
  /** Filas de cierre, como los totales contables de una tabla. */
  footerRows?: ReportRow[];
  /** Tamaño de los valores del cuerpo; la cabecera conserva su jerarquía. */
  bodyFontSize?: number;
}

export interface ReportExcelInput {
  code: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  sections?: ReportSection[];
}

/** Exporta las columnas visibles del informe a Excel. Nombre: RPT-XXX-NNN_AAAAMMDD.xlsx */
export function exportReportExcel(input: ReportExcelInput): void {
  const cell = (v: unknown) =>
    typeof v === 'boolean' ? (v ? 'Sí' : 'No') : typeof v === 'number' ? v : String((v as string) ?? '');
  const book = XLSX.utils.book_new();
  const sections = input.sections?.length ? input.sections : [{ title: 'Informe', rows: input.rows }];
  for (const section of sections) {
    const columns = section.columns?.length ? section.columns : input.columns;
    const sheet = XLSX.utils.aoa_to_sheet([
      columns.map((c) => c.header),
      ...section.rows.map((r) => columns.map((c) => cell(r[c.key]))),
      ...(section.footerRows ?? []).map((r) => columns.map((c) => cell(r[c.key])))
    ]);
    sheet['!cols'] = columns.map(() => ({ wch: 22 }));
    XLSX.utils.book_append_sheet(book, sheet, section.title.slice(0, 31));
  }
  const now = new Date();
  const pad = (v: number) => String(v).padStart(2, '0');
  XLSX.writeFile(book, `${input.code}_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.xlsx`);
}

export interface ReportVisual {
  title: string;
  imageData: string;
  pixelWidth: number;
  pixelHeight: number;
  caption?: string;
}

export interface ReportPdfInput {
  code: string;
  title: string;
  /** Segunda línea bajo el título (p.ej. versión de la liquidación). */
  subtitle?: string;
  filtersText: string;
  /** Dato principal destacado bajo la cabecera de la primera página, con su estado a la derecha. */
  highlight?: { label: string; value: string; status?: string; tone?: 'ok' | 'warn' | 'muted' };
  columns: ReportColumn[];
  rows: ReportRow[];
  /** Bloques independientes que comparten columnas (p.ej. Ventas y Compras). */
  sections?: ReportSection[];
  /** Línea punteada suave bajo cada registro. */
  dottedRows?: boolean;
  /** Filas destacadas en rojo (p.ej. borrados). */
  redWhen?: (row: ReportRow) => boolean;
  /** Filas de detalle bajo un registro (p.ej. sus series): letra menor y fondo suave. */
  subRowWhen?: (row: ReportRow) => boolean;
  /** Representación visual de estructuras jerárquicas dentro de una columna. */
  hierarchy?: {
    levelKey: string;
    descriptionKey: string;
    hasChildrenKey?: string;
    continuationKey?: string;
    lastKey?: string;
  };
  /**
   * Páginas visuales previas a las tablas (diagramas y mapas de procesos).
   * Un array genera una página por elemento; el primero ocupa tras la cabecera.
   */
  visual?: ReportVisual | ReportVisual[];
  /** Páginas visuales añadidas como anexo después de las tablas. */
  appendixVisual?: ReportVisual | ReportVisual[];
  company: ReportCompany;
}

export async function loadLogo(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Genera el PDF y devuelve su URL de objeto para embeberlo. */
export async function buildReportPdf(input: ReportPdfInput): Promise<string> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const now = new Date();
  const pad = (v: number) => String(v).padStart(2, '0');
  const stamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const logo = await loadLogo(input.company.logoUrl);
  const title = `[${input.code}] ${input.title}`;
  const cell = (v: unknown) =>
    typeof v === 'boolean' ? (v ? 'Sí' : 'No') : typeof v === 'number' ? String(v) : String((v as string) ?? '');

  const drawFirstHeader = () => {
    if (logo) {
      try {
        doc.addImage(logo, 'PNG', 12, 8, 32, 24);
      } catch {
        /* logo en otro formato: se omite */
      }
    }
    const x = logo ? 50 : 12;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(30);
    doc.text(title, x, 17, { maxWidth: 230 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110);
    // Los filtros pueden ocupar varias líneas: el subtítulo baja tras ellos para no solaparse.
    const filterLines = doc.splitTextToSize(input.filtersText, 230) as string[];
    doc.text(filterLines, x, 23);
    let headerBottom = 23 + filterLines.length * 4 + 7;
    if (input.subtitle) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(73, 94, 16);
      const subtitleLines = doc.splitTextToSize(input.subtitle, 230) as string[];
      const subtitleY = 23 + filterLines.length * 4 + 1;
      doc.text(subtitleLines, x, subtitleY);
      headerBottom = subtitleY + subtitleLines.length * 4 + 7;
    }
    doc.text(stamp, 285, 14, { align: 'right' });
    doc.setDrawColor(156, 193, 10);
    doc.setLineWidth(1);
    doc.line(12, headerBottom, 285, headerBottom);
    if (input.highlight) {
      const { label, value, status, tone = 'muted' } = input.highlight;
      const top = headerBottom + 3;
      doc.setFillColor(240, 246, 222);
      doc.roundedRect(12, top, 273, 11, 1.5, 1.5, 'F');
      doc.setFillColor(156, 193, 10);
      doc.rect(12, top, 1.4, 11, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(95, 107, 74);
      doc.text(label, 17, top + 4);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(37, 48, 0);
      doc.text((doc.splitTextToSize(value, 225) as string[])[0] ?? '', 17, top + 8.6);
      if (status) {
        const [back, ink] = tone === 'ok' ? [[100, 133, 6], [255, 255, 255]] : tone === 'warn' ? [[255, 237, 213], [154, 52, 18]] : [[226, 229, 218], [70, 76, 60]];
        doc.setFontSize(8.5);
        const width = doc.getTextWidth(status) + 7;
        doc.setFillColor(back[0]!, back[1]!, back[2]!);
        doc.roundedRect(281 - width, top + 2.5, width, 6, 1.5, 1.5, 'F');
        doc.setTextColor(ink[0]!, ink[1]!, ink[2]!);
        doc.text(status, 281 - width / 2, top + 6.6, { align: 'center' });
      }
    }
  };
  const drawSmallHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(30);
    doc.text(title, 12, 12);
    doc.setDrawColor(156, 193, 10);
    doc.setLineWidth(0.6);
    doc.line(12, 15, 285, 15);
  };
  const drawFooter = (page: number, pages: number) => {
    doc.setDrawColor(156, 193, 10);
    doc.setLineWidth(0.8);
    doc.line(12, 191, 285, 191);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(40);
    doc.text(input.company.name || 'KiwiKERP', 12, 196);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(130);
    if (input.company.slogan) doc.text(input.company.slogan, 12, 200);
    doc.setFont('helvetica', 'normal');
    doc.text(`${input.rows.length} registros · Página ${page}/${pages}`, 285, 198, { align: 'right' });
  };

  const sections = input.sections?.length ? input.sections : [{ title: '', rows: input.rows }];
  // Misma aritmética que drawFirstHeader para empezar bajo la cabecera real.
  const filterCount = (doc.splitTextToSize(input.filtersText, 230) as string[]).length;
  const subtitleCount = input.subtitle
    ? (doc.splitTextToSize(input.subtitle, 230) as string[]).length
    : 0;
  let startY = 23 + filterCount * 4 + 7 + 4;
  if (input.subtitle) startY = 23 + filterCount * 4 + 1 + subtitleCount * 4 + 7 + 4;
  if (input.highlight) startY += 14;
  const visuals: ReportVisual[] = input.visual
    ? Array.isArray(input.visual)
      ? input.visual
      : [input.visual]
    : [];
  if (visuals.length) {
    visuals.forEach((visual, visualIndex) => {
      if (visualIndex === 0) {
        drawFirstHeader();
      } else {
        doc.addPage();
        drawSmallHeader();
      }
      let visualY = visualIndex === 0 ? startY : 21;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(73, 94, 16);
      doc.text(visual.title, 12, visualY);
      visualY += 4;
      if (visual.caption) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(105);
        const captionLines = doc.splitTextToSize(visual.caption, 273) as string[];
        doc.text(captionLines, 12, visualY);
        visualY += captionLines.length * 3.4 + 1.6;
      }
      const availableWidth = 273;
      const availableHeight = Math.max(30, 187 - visualY);
      const imageScale = Math.min(
        availableWidth / Math.max(visual.pixelWidth, 1),
        availableHeight / Math.max(visual.pixelHeight, 1)
      );
      const imageWidth = visual.pixelWidth * imageScale;
      const imageHeight = visual.pixelHeight * imageScale;
      const imageX = 12 + (availableWidth - imageWidth) / 2;
      doc.setFillColor(251, 252, 248);
      doc.setDrawColor(216, 226, 195);
      doc.roundedRect(imageX - 1.5, visualY - 1.5, imageWidth + 3, imageHeight + 3, 2, 2, 'FD');
      doc.addImage(visual.imageData, 'PNG', imageX, visualY, imageWidth, imageHeight, undefined, 'FAST');
    });
    doc.addPage();
    startY = 21;
  }
  for (const section of sections) {
    const columns = section.columns?.length ? section.columns : input.columns;
    if (section.startOnNewPage && startY > 21) { doc.addPage(); startY = 21; }
    if (startY > 174) { doc.addPage(); startY = 21; }
    if (section.title) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(73, 94, 16);
      doc.text(section.title, 12, startY); startY += 3;
    }
    const columnStyles = Object.fromEntries(columns.map((column, index) => [index, { halign: column.align ?? 'left' }]));
    autoTable(doc, {
      startY,
      head: [columns.map((c) => c.header)],
      body: section.rows.map((r) => columns.map((c) => cell(r[c.key]))),
      foot: (section.footerRows ?? []).map((r) => columns.map((c) => cell(r[c.key]))),
      showFoot: 'lastPage',
      styles: { fontSize: section.bodyFontSize ?? 7, cellPadding: 1.5, overflow: 'linebreak' },
      headStyles: { fillColor: [100, 133, 6], fontSize: 7 },
      footStyles: { fillColor: [255, 255, 255], textColor: [24, 24, 24], fontStyle: 'bold', fontSize: 7 },
      columnStyles,
      tableWidth: 'auto',
      // Con filas de detalle largas (series) o en árbol, una fila no se parte entre páginas.
      rowPageBreak: input.subRowWhen || input.hierarchy ? 'avoid' : 'auto',
      margin: { top: 20, bottom: 22 },
      didParseCell: (data: any) => {
        const columnIndex = Number(data.column?.index ?? data.column?.dataKey);
        const column = columns[columnIndex];
        // Se aplica directamente también a la cabecera: autoTable puede
        // sobrescribir la alineación heredada con sus headStyles.
        if (column?.align && (data.section === 'head' || data.section === 'body' || data.section === 'foot')) data.cell.styles.halign = column.align;
        if (data.section === 'body' && input.redWhen?.(section.rows[data.row.index])) data.cell.styles.fillColor = [253, 230, 230];
        if (data.section === 'body' && input.subRowWhen?.(section.rows[data.row.index])) {
          data.cell.styles.fillColor = [250, 252, 244];
          data.cell.styles.textColor = [85, 95, 70];
          data.cell.styles.fontSize = 6.6;
        }
        if (data.section === 'body' && input.hierarchy) {
          const row = section.rows[data.row.index];
          const level = Math.max(1, Number(row[input.hierarchy.levelKey]) || 1);
          const hasChildren = Boolean(input.hierarchy.hasChildrenKey && row[input.hierarchy.hasChildrenKey]);
          if (level === 1) data.cell.styles.fillColor = [240, 246, 222];
          else if (level === 2) data.cell.styles.fillColor = [248, 250, 242];
          if (hasChildren && (column?.key === input.hierarchy.descriptionKey || column?.key === 'code')) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [48, 61, 22];
          }
          if (column?.key === input.hierarchy.descriptionKey) {
            const padding = data.cell.styles.cellPadding;
            data.cell.styles.cellPadding = {
              ...(typeof padding === 'number' ? { top: padding, right: padding, bottom: padding } : padding),
              left: 6 + (level - 1) * 5,
            };
          }
        }
      },
      didDrawCell: (data: any) => {
        if (data.section === 'foot') {
          doc.setDrawColor(20, 20, 20); doc.setLineWidth(0.45); doc.setLineDashPattern([], 0);
          doc.line(data.cell.x, data.cell.y, data.cell.x + data.cell.width, data.cell.y);
          return;
        }
        if (!input.dottedRows || data.section !== 'body') return;
        const y = data.cell.y + data.cell.height;
        doc.setDrawColor(205, 210, 215); doc.setLineWidth(0.12); doc.setLineDashPattern([0.55, 0.65], 0);
        doc.line(data.cell.x, y, data.cell.x + data.cell.width, y);
        doc.setLineDashPattern([], 0);

        if (input.hierarchy) {
          const columnIndex = Number(data.column?.index ?? data.column?.dataKey);
          const column = columns[columnIndex];
          if (column?.key === input.hierarchy.descriptionKey) {
            // Una fila más alta que la página se parte igualmente y su resto llega con índice -1: no lleva guías.
            const row = section.rows[data.row.index];
            if (!row) return;
            const level = Math.max(1, Number(row[input.hierarchy.levelKey]) || 1);
            const continuation = input.hierarchy.continuationKey
              ? String(row[input.hierarchy.continuationKey] ?? '').split(',')
              : [];
            const isLast = input.hierarchy.lastKey ? Boolean(row[input.hierarchy.lastKey]) : false;
            const hasChildren = Boolean(input.hierarchy.hasChildrenKey && row[input.hierarchy.hasChildrenKey]);
            const baseX = data.cell.x + 2.7;
            const centerY = data.cell.y + data.cell.height / 2;
            doc.setDrawColor(145, 158, 116);
            doc.setLineWidth(0.28);
            doc.setLineDashPattern([], 0);
            for (let ancestor = 0; ancestor < level - 1; ancestor += 1) {
              if (continuation[ancestor] === '1') {
                const guideX = baseX + ancestor * 5;
                doc.line(guideX, data.cell.y, guideX, data.cell.y + data.cell.height);
              }
            }
            const nodeX = baseX + (level - 1) * 5;
            doc.line(nodeX, data.cell.y, nodeX, isLast ? centerY : data.cell.y + data.cell.height);
            doc.line(nodeX, centerY, nodeX + 3, centerY);
            doc.setFillColor(hasChildren ? 125 : 182, hasChildren ? 153 : 191, hasChildren ? 0 : 165);
            doc.circle(nodeX, centerY, hasChildren ? 0.9 : 0.65, 'F');
          }
        }
      },
      didDrawPage: () => {
        const page = (doc.internal as any).getCurrentPageInfo().pageNumber;
        if (page === 1) drawFirstHeader(); else drawSmallHeader();
      }
    });
    startY = ((doc as any).lastAutoTable?.finalY ?? startY) + 9;
  }
  const appendixVisuals: ReportVisual[] = input.appendixVisual
    ? Array.isArray(input.appendixVisual)
      ? input.appendixVisual
      : [input.appendixVisual]
    : [];
  for (const visual of appendixVisuals) {
    doc.addPage();
    drawSmallHeader();
    let visualY = 21;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(73, 94, 16);
    doc.text(visual.title, 12, visualY);
    visualY += 4;
    if (visual.caption) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(105);
      const captionLines = doc.splitTextToSize(visual.caption, 273) as string[];
      doc.text(captionLines, 12, visualY);
      visualY += captionLines.length * 3.4 + 1.6;
    }
    const availableWidth = 273;
    const availableHeight = Math.max(30, 187 - visualY);
    const imageScale = Math.min(
      availableWidth / Math.max(visual.pixelWidth, 1),
      availableHeight / Math.max(visual.pixelHeight, 1)
    );
    const imageWidth = visual.pixelWidth * imageScale;
    const imageHeight = visual.pixelHeight * imageScale;
    const imageX = 12 + (availableWidth - imageWidth) / 2;
    doc.setFillColor(251, 252, 248);
    doc.setDrawColor(216, 226, 195);
    doc.roundedRect(imageX - 1.5, visualY - 1.5, imageWidth + 3, imageHeight + 3, 2, 2, 'FD');
    doc.addImage(visual.imageData, 'PNG', imageX, visualY, imageWidth, imageHeight, undefined, 'FAST');
  }
  // Pie en segunda pasada: aquí sí se conoce el total de páginas.
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    drawFooter(i, totalPages);
  }
  return URL.createObjectURL(doc.output('blob'));
}
