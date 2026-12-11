import axios from 'axios';
import { backendUrl } from '../backendUrl';
import { useAuthStore } from '../../stores/authStore';

export interface SerialLabelData {
  code: string;
  productId: number;
  productCode: string;
  productName: string;
  lotCode: string | null;
  location: string | null;
  order: string | null;
  createdAt: string | null;
}

/** Datos reales de las series para rellenar la etiqueta (producto, ubicación actual, OF de origen, fecha de alta). */
export async function loadSerialLabelData(codes: string[]): Promise<SerialLabelData[]> {
  const out: SerialLabelData[] = [];
  const unique = [...new Set(codes.map((c) => c.trim()).filter(Boolean))];
  for (let i = 0; i < unique.length; i += 100) {
    const { data } = await axios.get<SerialLabelData[]>(backendUrl('/WebGetSerialLabelData'), {
      ...useAuthStore().portalRequestConfig(),
      timeout: 20000,
      params: { codes: unique.slice(i, i + 100).join(',') },
    });
    if (Array.isArray(data)) out.push(...data);
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** dd/MM/yyyy a partir de la fecha ISO del servidor; vacío si no es válida. */
export function labelDate(value: string | null | undefined): string {
  const d = value ? new Date(value.replace(' ', 'T')) : null;
  return d && !Number.isNaN(d.getTime()) ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '';
}

/** Valores de un número de serie para la plantilla; lo que no se conoce sale vacío, nunca el texto de muestra. */
export function serialSample(data: SerialLabelData): Record<string, string> {
  return {
    '{{producto.codigo}}': data.productCode ?? '',
    '{{producto.descripcion}}': data.productName ?? '',
    '{{producto.codigoBarras}}': data.productCode ?? '',
    '{{producto.precio}}': '',
    '{{serie.numero}}': data.code,
    '{{lote.numero}}': data.lotCode || data.code,
    '{{ubicacion.codigo}}': data.location ?? '',
    '{{orden.codigo}}': data.order ?? '',
    '{{cliente.nombre}}': '',
    '{{empresa.nombre}}': '',
    '{{fecha}}': labelDate(data.createdAt),
    '{{cantidad}}': '1',
  };
}
