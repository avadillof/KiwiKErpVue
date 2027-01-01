import axios from 'axios'
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";

export function canReadCad() {
  const security = useSecurityStore()
  return security.isApplicationModuleEnabled('MANUFACTURING') &&
    [PERM.MANUFACTURING_ACCESS, PERM.MANUFACTURING_PRODUCTS, PERM.MANUFACTURING_BOM]
      .every(code => security.hasPermission(code))
}

// Solo GET al destino ERP configurado. No se transmite el expediente, sus nombres ni sus huellas.
export async function cadAccess(signal?: AbortSignal) {
  try {
    const auth = useAuthStore()
    if (!canReadCad() || auth.loginAccess !== 'erp') return false
    const session = auth.portalSession
    const { data } = await axios.get(backendUrl('/WebManufacturingCad/access'), {
      ...auth.portalRequestConfig(), signal, timeout: 8000, validateStatus: status => [200, 403, 404].includes(status)
    })
    return data === true && session === auth.portalSession && !auth.sessionExpired && canReadCad()
  } catch {
    return false
  }
}

export async function readCadProducts(signal: AbortSignal) {
  const auth = useAuthStore()
  const session = auth.portalSession
  const products = []
  let total: number | undefined
  for (let page = 0; page < 100; page++) {
    if (!canReadCad() || session !== auth.portalSession || signal.aborted) throw Error('Acceso interrumpido')
    const {data} = await axios.get(backendUrl('/WebManufacturingCad/catalog'), {
      ...auth.portalRequestConfig(), params: {page}, signal, timeout: 30000
    })
    if (session !== auth.portalSession || auth.sessionExpired || !canReadCad() || signal.aborted ||
        data?.page !== page || !Array.isArray(data.products) || !Number.isSafeInteger(data.totalElements) ||
        data.totalElements < 0 || data.totalElements > 10000 || (total !== undefined && total !== data.totalElements))
      throw Error('Acceso o paginación del catálogo inválidos')
    total = data.totalElements
    products.push(...data.products)
    if (products.length === total) return products
    if (!data.products.length || products.length > data.totalElements) break
  }
  throw Error('Catálogo incompleto')
}
