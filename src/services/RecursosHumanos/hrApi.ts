import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";

/**
 * Cliente de Recursos Humanos con Fetch API. Añade la sesión del portal y devuelve el mensaje de error del servidor
 * tal cual, para mostrarlo en un toast. No contiene reglas de negocio: todo el cálculo es del Back.
 */
export class HrApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function headers(json: boolean): Record<string, string> {
  const config = useAuthStore().portalRequestConfig();
  return { ...(config.headers as Record<string, string>), ...(json ? { "Content-Type": "application/json" } : {}) };
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(backendUrl(path), init);
  if (!response.ok) {
    let message = "";
    try {
      message = (await response.text()).trim();
    } catch {
      /* sin cuerpo */
    }
    // Un 500 sin controlar llega como JSON de Spring: no se muestra en bruto al usuario.
    if (response.status >= 500 && message.trim().startsWith("{")) {
      console.error("Error del servidor", message);
      message = "Error interno del servidor. Avisa a soporte indicando la operación que intentabas.";
    }
    if (response.status === 401) message = message || "Vuelve a iniciar sesión.";
    throw new HrApiError(message || `Error ${response.status}`, response.status);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

function query(params?: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const hrGet = <T = any>(path: string, params?: Record<string, unknown>) =>
  request<T>(`${path}${query(params)}`, { method: "GET", headers: headers(false) });

export const hrPost = <T = any>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", headers: headers(true), body: JSON.stringify(body ?? {}) });

/** Mensaje legible de cualquier error para el toast. */
export const hrMessage = (error: unknown, fallback = "No se pudo completar la operación.") =>
  error instanceof Error && error.message ? error.message : fallback;

export const EMPLOYMENT_STATUS: Record<string, { label: string; severity: string }> = {
  PENDING: { label: "Pendiente de alta", severity: "warn" },
  ACTIVE: { label: "En alta", severity: "success" },
  TERMINATED: { label: "Baja", severity: "danger" },
};

export const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export const DAY_REASONS: Record<string, string> = {
  WORKING: "Laborable",
  HOLIDAY: "Festivo",
  OFF_SHIFT: "Día libre del turno",
  UNAVAILABLE: "Indisponibilidad",
  OUTSIDE_EMPLOYMENT: "Fuera del período de alta",
  NO_SHIFT: "Sin turno asignado",
  CALENDAR_MISSING: "Calendario no configurado",
};

export const HOLIDAY_TYPES = [
  { value: "GENERAL", label: "General" },
  { value: "LOCAL", label: "Local" },
  { value: "COMPANY", label: "De empresa" },
];

export const formatHours = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : `${Number(value).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} h`;

export const formatDate = (iso: string | null | undefined) => {
  if (!iso) return "";
  const [y, m, d] = iso.substring(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

/** Fecha local (sin zona) a ISO yyyy-mm-dd: evita el desfase de toISOString en husos UTC+1. */
export const toIso = (date: Date | null | undefined) => {
  if (!date) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const fromIso = (iso: string | null | undefined) => {
  if (!iso) return null;
  const [y, m, d] = iso.substring(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
