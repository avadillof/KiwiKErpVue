import axios from "axios";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";

/**
 * Preferencias de pantalla de Fabricación (vista, filtros, escala del monitor…): lo que el usuario deja a su gusto se
 * recuerda por usuario. Back primero y localStorage como respaldo, igual que las preferencias de Tareas e Informes.
 */
const SCOPE = "FABRICACION";

export interface MonitorPrefs {
  days?: number;
  /** Píxeles por hora de la escala del tiempo. */
  zoom?: number;
  auto?: boolean;
  /** Filas del monitor: por máquina, operario u orden de fabricación. */
  mode?: "machines" | "operators" | "orders";
}

export interface BoardPrefs {
  view?: "queue" | "planning" | "monitor";
  centerId?: number | "";
  status?: string;
}

function authConfig(): any {
  try {
    return useAuthStore().portalRequestConfig();
  } catch {
    return {};
  }
}

function createPrefs<T extends object>(key: string, sanitize: (raw: any) => T) {
  const localKey = `kiwik.fabricacion.${key}.v1`;
  const localGet = (): T | null => {
    try {
      const raw = localStorage.getItem(localKey);
      return raw ? sanitize(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  };
  return {
    /** Carga la preferencia del back; si falla, la del navegador; si no hay ninguna, {@code null}. */
    async load(): Promise<T | null> {
      try {
        const { data } = await axios.get(backendUrl("/WebGetUserPreferences"), { params: { scope: SCOPE }, ...authConfig(), timeout: 15000 });
        const raw = data?.[key];
        if (raw != null) {
          const parsed = sanitize(JSON.parse(raw));
          try { localStorage.setItem(localKey, JSON.stringify(parsed)); } catch { /* sólo back */ }
          return parsed;
        }
      } catch {
        /* respaldo local */
      }
      return localGet();
    },
    /** Guarda siempre en local y, si hay red y sesión, en el back. */
    async save(value: T): Promise<void> {
      try { localStorage.setItem(localKey, JSON.stringify(value)); } catch { /* sin almacenamiento local */ }
      try {
        await axios.post(backendUrl("/WebSaveUserPreference"), { scope: SCOPE, key, value: JSON.stringify(value) }, { ...authConfig(), timeout: 15000 });
      } catch {
        /* queda en local hasta tener red o sesión */
      }
    },
  };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export const monitorPrefs = createPrefs<MonitorPrefs>("monitor", (raw) => ({
  days: [1, 3, 7].includes(raw?.days) ? raw.days : undefined,
  zoom: num(raw?.zoom),
  auto: typeof raw?.auto === "boolean" ? raw.auto : undefined,
  mode: ["machines", "operators", "orders"].includes(raw?.mode) ? raw.mode : undefined,
}));

export const boardPrefs = createPrefs<BoardPrefs>("board", (raw) => ({
  view: ["queue", "planning", "monitor"].includes(raw?.view) ? raw.view : undefined,
  centerId: raw?.centerId === "" ? "" : num(raw?.centerId),
  status: typeof raw?.status === "string" ? raw.status : undefined,
}));
