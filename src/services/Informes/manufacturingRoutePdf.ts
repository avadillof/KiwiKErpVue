import { jsPDF } from "jspdf";
import {
  drawRouteSheet,
  sanitize,
  type RectStyle,
  type RoutePlan,
  type SheetCanvas,
  type SheetOptions,
  type TextStyle,
} from "./manufacturingRouteSheet";

/** Implementación del lienzo sobre jsPDF (A4 apaisado, puntos). Todo el texto pasa por `sanitize`. */
class JsPdfCanvas implements SheetCanvas {
  readonly width: number;
  readonly height: number;
  private readonly doc: jsPDF;

  constructor(doc: jsPDF) {
    this.doc = doc;
    this.width = doc.internal.pageSize.getWidth();
    this.height = doc.internal.pageSize.getHeight();
  }

  pageCount(): number {
    return this.doc.getNumberOfPages();
  }

  newPage(): void {
    this.doc.addPage("a4", "landscape");
  }

  goToPage(index: number): void {
    this.doc.setPage(index + 1);
  }

  rect(x: number, y: number, w: number, h: number, style: RectStyle): void {
    const d = this.doc;
    const mode = style.fill && style.stroke ? "FD" : style.fill ? "F" : "S";
    if (style.fill) d.setFillColor(style.fill);
    if (style.stroke) {
      d.setDrawColor(style.stroke);
      d.setLineWidth(style.lineWidth ?? 1);
    }
    if (style.radius) d.roundedRect(x, y, w, h, style.radius, style.radius, mode);
    else d.rect(x, y, w, h, mode);
  }

  text(text: string, x: number, y: number, style: TextStyle): void {
    const d = this.doc;
    d.setFont("helvetica", style.bold ? "bold" : "normal");
    d.setFontSize(style.size);
    d.setTextColor(style.color);
    d.text(sanitize(text), x, y, { align: style.align ?? "left", baseline: "alphabetic" });
  }

  line(x1: number, y1: number, x2: number, y2: number, color: string, width: number, dashed?: boolean): void {
    const d = this.doc;
    d.setDrawColor(color);
    d.setLineWidth(width);
    d.setLineDashPattern(dashed ? [3, 2] : [], 0);
    d.line(x1, y1, x2, y2);
    d.setLineDashPattern([], 0);
  }

  polygon(points: [number, number][], fill: string): void {
    if (points.length < 3) return;
    const d = this.doc;
    d.setFillColor(fill);
    const [x0, y0] = points[0];
    const deltas = points.slice(1).map(([x, y], i) => [x - points[i][0], y - points[i][1]]);
    d.lines(deltas, x0, y0, [1, 1], "F", true);
  }

  textWidth(text: string, size: number, bold: boolean): number {
    this.doc.setFont("helvetica", bold ? "bold" : "normal");
    this.doc.setFontSize(size);
    return this.doc.getTextWidth(sanitize(text));
  }
}

/** Genera el PDF de la hoja de ruta a partir del plan calculado por el Back y devuelve su URL de objeto. */
export function buildManufacturingRoutePdf(plan: RoutePlan, options: SheetOptions = {}): string {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  drawRouteSheet(new JsPdfCanvas(doc), plan, options);
  const code = plan.header.productCode;
  doc.setProperties({ title: `Hoja de ruta de fabricación - ${code}`, creator: "KiwiKERP" });
  return URL.createObjectURL(doc.output("blob"));
}
