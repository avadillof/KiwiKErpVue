import axios from "axios";
import { backendUrl } from "@/services/backendUrl";
import { buildManufacturingRoutePdf } from "./manufacturingRoutePdf";
import type { RoutePlan } from "./manufacturingRouteSheet";

/** Parámetros de la hoja de ruta. El mismo servicio sirve a todos los accesos (y, a futuro, al modo OF real). */
export interface RouteSheetRequest {
  productId: number;
  quantity: number;
  warehouseId?: number | null;
  warehouseName?: string;
  bomId?: number | null;
  processRevisionId?: number | null;
  /** true: aprovechar existencias; false: simular la fabricación completa. */
  useStock: boolean;
  /** false: sin permiso para consultar existencias; el Back calcula sin leerlas. */
  showStock: boolean;
  /** Una fila por fase, varias órdenes por página. */
  condensed?: boolean;
}

/** Pide el plan al Back (cálculo sólo de lectura) y lo dibuja; devuelve la URL del PDF. */
export async function generateManufacturingRouteSheet(request: RouteSheetRequest): Promise<{ url: string; plan: RoutePlan }> {
  const { data } = await axios.get<RoutePlan>(backendUrl("/WebGetManufacturingRoutePlan"), {
    params: {
      productId: request.productId,
      quantity: request.quantity,
      warehouseId: request.warehouseId ?? undefined,
      bomId: request.bomId ?? undefined,
      processRevisionId: request.processRevisionId ?? undefined,
      useStock: request.useStock,
      showStock: request.showStock,
    },
  });
  const url = buildManufacturingRoutePdf(data, { warehouseName: request.warehouseName, date: new Date(), condensed: request.condensed });
  return { url, plan: data };
}

/** Descarga el PDF con un nombre ordenado. */
export function downloadRouteSheet(url: string, productCode: string, condensed = false): void {
  const safe = (productCode || "producto").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const link = document.createElement("a");
  link.href = url;
  link.download = `Hoja_de_ruta_${condensed ? "condensada_" : ""}${safe}.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
