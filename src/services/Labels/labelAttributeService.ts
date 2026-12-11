import axios from 'axios';
import { backendUrl } from '../backendUrl';
import { useAuthStore } from '../../stores/authStore';

export interface LabelAttribute { code: string; name: string; unit: string | null }

const config = () => ({ ...useAuthStore().portalRequestConfig(), timeout: 20000 });

/** Atributos técnicos disponibles como campos de etiqueta. Si falla, el diseñador sigue con los campos fijos. */
export async function loadLabelAttributes(): Promise<LabelAttribute[]> {
  try {
    const { data } = await axios.get<LabelAttribute[]>(backendUrl('/WebGetLabelAttributeCatalog'), config());
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** Valores de atributos por producto (clave = id de producto como texto, luego código de atributo). */
export async function loadProductLabelAttributes(productIds: number[]): Promise<Record<string, Record<string, string>>> {
  const ids = [...new Set(productIds.filter((id) => Number.isFinite(id)))];
  const out: Record<string, Record<string, string>> = {};
  for (let i = 0; i < ids.length; i += 200) {
    try {
      const { data } = await axios.get<Record<string, Record<string, string>>>(backendUrl('/WebGetProductLabelAttributes'), {
        ...config(),
        params: { ids: ids.slice(i, i + 200).join(',') },
      });
      Object.assign(out, data ?? {});
    } catch {
      /* sin atributos: esos campos salen vacíos, el resto de la etiqueta se imprime igual */
    }
  }
  return out;
}
