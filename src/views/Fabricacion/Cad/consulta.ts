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

/** Una petición del asistente: con la sesión con la que empezó y solo mientras siga teniendo acceso. */
async function call<T>(method: 'get' | 'post' | 'put' | 'delete', path: string, body?: unknown, signal?: AbortSignal, extra: object = {}): Promise<T> {
  const auth = useAuthStore()
  const session = auth.portalSession
  if (!canReadCad() || signal?.aborted) throw Error('Acceso interrumpido')
  const base = auth.portalRequestConfig(), more = extra as { headers?: object }
  const config = { ...base, signal, timeout: 120000, ...extra, headers: { ...base.headers, ...more.headers } }
  const url = backendUrl('/WebManufacturingCad' + path)
  const { data } = method === 'get' || method === 'delete' ? await axios[method](url, config) : await axios[method](url, body, config)
  if (session !== auth.portalSession || auth.sessionExpired || !canReadCad() || signal?.aborted) throw Error('Acceso interrumpido')
  return data
}

export const cadOptions = (signal?: AbortSignal) => call<Record<string, any[]>>('get', '/options', undefined, signal)
export const cadHistory = (reference: string, signal?: AbortSignal) => call<any[]>('get', '/proposals?reference=' + encodeURIComponent(reference), undefined, signal)
/** Solo lee: qué se reutilizaría, qué se crearía y qué falta. */
export const previewCad = (proposal: object, signal?: AbortSignal) => call<Record<string, any>>('post', '/proposals/preview', proposal, signal)
/** ¿Valdría esta ficha como materia prima nueva? No crea nada. */
export const checkProduct = (sheet: object) => call<{ issues: string[]; candidates: { id: number; code: string; name: string; deleted: boolean }[] }>('post', '/proposals/product', sheet)
/** Todo o nada, en borrador. Con la misma clave no se repite. */
export const applyCad = (proposal: object, fingerprint: string, requestKey: string, dossier?: number) => call<Record<string, any>>('post', '/proposals/apply' + (dossier ? '?dossier=' + dossier : ''), { ...proposal, fingerprint, requestKey })
// ---- Expedientes a medias. Guardar no crea nada en KiwiKERP.
export const listDossiers = (archived: boolean, signal?: AbortSignal) => call<any[]>('get', '/dossiers?archived=' + archived, undefined, signal)
/** Expedientes que comparten archivos con un diseño. No cambia nada. */
export const relatedDossiers = (search: object, signal?: AbortSignal) => call<any[]>('post', '/dossiers/related', search, signal)
/** Listas, ruta, controles y usos de artículos que ya existen. */
export const articleSituation = (ids: number[], signal?: AbortSignal) => call<any[]>('post', '/articles/situation', ids, signal)
export const openDossier = (id: number, signal?: AbortSignal) => call<Record<string, any>>('get', '/dossiers/' + id, undefined, signal)
export const saveDossier = (id: number | undefined, body: object) => id ? call<Record<string, any>>('put', '/dossiers/' + id, body) : call<Record<string, any>>('post', '/dossiers', body)
export const archiveDossier = (id: number, archived: boolean) => call<Record<string, any>>('post', `/dossiers/${id}/archive?archived=${archived}`)
/** Sin vuelta atrás. Solo los desechados con los que nunca se creó nada. */
export const deleteDossier = (id: number) => call<object>('delete', '/dossiers/' + id)
/** El original, ya comprimido. Puede tardar: son archivos de decenas de MB. */
export const storeFile = (id: number, hash: string, name: string, packed: Blob, signal?: AbortSignal) =>
  call<object>('put', `/dossiers/${id}/files/${hash}?name=${encodeURIComponent(name)}`, packed, signal, { timeout: 900000, headers: { 'Content-Type': 'application/octet-stream' } })
export const readFile = (id: number, hash: string, signal?: AbortSignal) => call<Blob>('get', `/dossiers/${id}/files/${hash}`, undefined, signal, { timeout: 900000, responseType: 'blob' })
/** El motivo que da el Back, o la revisión nueva si los datos han cambiado. */
export function cadProblem(e: any): { message: string; review?: any } {
  const data = e?.response?.data
  if (data?.review) return { message: data.message, review: data.review }
  if (typeof data === 'string' && data && data.length < 600 && !data.startsWith('<')) return { message: data }
  return { message: e?.response?.status === 403 ? 'No tienes permiso para hacerlo.' : e?.response ? 'KiwiKERP no ha podido hacerlo. No se ha guardado nada.' : 'No hay respuesta de KiwiKERP. Comprueba la conexión y vuelve a intentarlo.' }
}

// Solo lectura. El expediente no se transmite hasta que Ingeniería comprueba su propuesta.
/** `undefined` si no se ha podido preguntar: un corte de red no es una retirada de permisos. */
export async function cadAccess(signal?: AbortSignal): Promise<boolean | undefined> {
  try {
    const auth = useAuthStore()
    if (!canReadCad() || auth.loginAccess !== 'erp') return false
    const session = auth.portalSession
    const { data } = await axios.get(backendUrl('/WebManufacturingCad/access'), {
      ...auth.portalRequestConfig(), signal, timeout: 8000, validateStatus: status => [200, 403, 404].includes(status)
    })
    return data === true && session === auth.portalSession && !auth.sessionExpired && canReadCad()
  } catch (e: any) {
    return e?.response || signal?.aborted ? false : undefined
  }
}

export async function readCadProducts(signal: AbortSignal) {
  const auth = useAuthStore()
  const session = auth.portalSession
  const products = []
  // Cuántos hay de verdad: si al acabar no cuadra, el catálogo está incompleto y no se da nada por inexistente.
  const coverage = await call<{ total: number; active: number; deleted: { code: string; description: string }[] }>('get', '/coverage', undefined, signal)
  let total: number | undefined
  for (let page = 0; page < 500; page++) {
    if (!canReadCad() || session !== auth.portalSession || signal.aborted) throw Error('Acceso interrumpido')
    const {data} = await axios.get(backendUrl('/WebManufacturingCad/catalog'), {
      ...auth.portalRequestConfig(), params: {page}, signal, timeout: 30000
    })
    if (session !== auth.portalSession || auth.sessionExpired || !canReadCad() || signal.aborted ||
        data?.page !== page || !Array.isArray(data.products) || !Number.isSafeInteger(data.totalElements) ||
        data.totalElements < 0 || data.totalElements > 50000 || (total !== undefined && total !== data.totalElements))
      throw Error('Acceso o paginación del catálogo inválidos')
    total = data.totalElements
    products.push(...data.products)
    if (products.length === total) {
      if (coverage.total !== total) throw Error('El catálogo ha cambiado durante la lectura')
      return { products, totalElements: total, complete: true, active: coverage.active, deleted: coverage.deleted }
    }
    if (!data.products.length || products.length > data.totalElements) break
  }
  throw Error('Catálogo incompleto')
}

// ---- Proceso y calidad: los recursos del taller y las propuestas de la IA. Nada de esto escribe en Fabricación.
export const cadResources = (signal?: AbortSignal) => call<Record<string, any>>('get', '/process/resources', undefined, signal)
export const cadSimilar = (classId: number | null, words: string) => call<any[]>('get', `/process/similar?words=${encodeURIComponent(words)}${classId ? '&classId=' + classId : ''}`)
export const cadMaterials = (words: string) => call<any[]>('get', '/process/materials?words=' + encodeURIComponent(words))
/** Se encarga y se pregunta después: puede tardar minutos. */
export const suggestRoute = (dossier: number, body: object) => call<Record<string, any>>('post', `/dossiers/${dossier}/suggestions`, body)
export const suggestMachinery = (dossier: number, body: object) => call<Record<string, any>>('post', `/dossiers/${dossier}/machinery`, body)
export const readSuggestion = (dossier: number, id: number, signal?: AbortSignal) => call<Record<string, any>>('get', `/dossiers/${dossier}/suggestions/${id}`, undefined, signal)
/** Los controles aprobados con esas rutas. Calidad solo los admite con la ruta ya publicada. */
export const applyControls = (proposal: number) => call<Record<string, any>>('post', `/proposals/${proposal}/controls`, {})
