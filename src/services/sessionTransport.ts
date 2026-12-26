/**
 * Un solo sitio que añade la sesión a las llamadas al Back, con fetch y con axios. Se carga lo primero en main.ts, antes de que nadie cree su propio axios.
 * La sesión solo viaja en su cabecera y solo al Back de esta instalación: nunca en una dirección ni a otra web.
 */
import axios, { type AxiosInstance } from 'axios';
import { backendUrl } from './backendUrl';
import { needsSession } from './sessionRules';
import { useAuthStore } from '@/stores/authStore';

export const SESSION_HEADER = 'X-Portal-Session';

export function sessionToken(url: string): string {
  if (!needsSession(url, backendUrl('/'), window.location.href)) return '';
  try {
    const auth = useAuthStore();
    return auth.isAuthenticated && !auth.sessionExpired ? auth.portalSession : '';
  } catch {
    return ''; // todavía no hay almacén: tampoco hay sesión
  }
}

/** Para XMLHttpRequest, que se usa cuando hay que enseñar el progreso de una subida. */
export function addSession(request: XMLHttpRequest, url: string): void {
  const token = sessionToken(url);
  if (token) request.setRequestHeader(SESSION_HEADER, token);
}

function attach(instance: AxiosInstance): AxiosInstance {
  instance.interceptors.request.use((config) => {
    const token = sessionToken(instance.getUri({ url: config.url, baseURL: config.baseURL }));
    if (token && !config.headers.has(SESSION_HEADER)) config.headers.set(SESSION_HEADER, token);
    return config;
  });
  return instance;
}

attach(axios);
const create = axios.create.bind(axios);
axios.create = ((...options: Parameters<typeof create>) => attach(create(...options))) as typeof axios.create;

const browserFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const token = sessionToken(input instanceof Request ? input.url : String(input));
  if (!token) return browserFetch(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  if (!headers.has(SESSION_HEADER)) headers.set(SESSION_HEADER, token);
  return browserFetch(input, { ...init, headers });
};
