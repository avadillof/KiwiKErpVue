/**
 * Todas las llamadas del Portal salen por aquí. La sesión viaja en una cookie que esta página no puede leer; la cabecera dice que la llamada sale de aquí y no de otra web.
 * No usa la sesión del ERP.
 */
import axios from "axios";
import { ref } from "vue";

export const portalHeaders = () => ({ "X-Portal-Client": window.location.protocol === "http:" ? "http" : "https" });

/** Sube cada vez que el servidor dice que ya no hay sesión: ha caducado o la empresa ha retirado el acceso. */
export const portalExpired = ref(0);

/** Sube cuando el servidor niega un apartado: puede que se haya retirado con la página abierta, y hay que volver a preguntar qué se puede ver. */
export const portalDenied = ref(0);

/** Lo mira un administrador de la empresa: se esconde lo que cambia algo. Quien de verdad lo impide es el servidor. */
export const portalReadOnly = ref(false);

export const portalHttp = axios.create();
portalHttp.interceptors.request.use((config) => {
  Object.entries(portalHeaders()).forEach(([name, value]) => config.headers.set(name, value));
  return config;
});
portalHttp.interceptors.response.use(undefined, (error) => {
  if (error?.response?.status === 401) portalExpired.value++;
  // La propia pregunta no cuenta: si no, se repetiría sin fin.
  if (error?.response?.status === 403 && !String(error.config?.url ?? "").includes("/WebPortalSession")) portalDenied.value++;
  return Promise.reject(error);
});

/** El mensaje que da el servidor, venga como texto o como objeto. */
export function portalMessage(error: any, fallback: string): string {
  const data = error?.response?.data;
  const text = typeof data === "string" ? data : data?.message;
  return typeof text === "string" && text && text.length < 300 && !/^\s*[<{]/.test(text) ? text : fallback;
}
