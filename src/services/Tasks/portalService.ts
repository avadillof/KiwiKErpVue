import { backendUrl } from "@/services/backendUrl";
import { portalHttp } from "@/services/Portal/portalClient";
import type { PortalRole } from "@/services/Portal/portalName";
import type { TaskCommentDTO, TaskDTO, TaskType } from "./taskService";

/** Donde se guardaba el acceso antes de que la sesión pasara a una cookie. Solo se lee, para cambiarlo una vez por la sesión nueva. */
const OLD_KEYS = ["kiwik.portal.token", "kiwik.portal.adminToken"];

export function oldPortalAccess(): string[] {
  try {
    return [localStorage.getItem(OLD_KEYS[0]), sessionStorage.getItem(OLD_KEYS[1])].filter((t): t is string => !!t);
  } catch {
    return [];
  }
}

export function forgetOldPortalAccess() {
  try {
    localStorage.removeItem(OLD_KEYS[0]);
    sessionStorage.removeItem(OLD_KEYS[1]);
  } catch {
    /* sin almacenamiento */
  }
}

export interface PortalAccess {
  /** Ya hay una sesión abierta aquí para ese enlace. */
  open: boolean;
  /** Es de un administrador, para elegir cliente. */
  admin: boolean;
  /** Minutos que le quedan al enlace. Un Back anterior no lo envía. */
  linkMinutes?: number;
  /** Lo que dura la sesión al entrar: «24 horas». */
  sessionLife?: string;
  /** De quién es el enlace. Un Back anterior no lo envía. */
  person?: PortalPerson | null;
  /** Quién está dentro ahora en este navegador, si es otra persona. watching: un administrador que mira su Portal. */
  current?: (PortalPerson & { watching?: boolean }) | null;
}
export interface PortalPerson {
  name: string;
  company: string;
}

/** Mira si un enlace vale, sin gastarlo. */
export async function checkPortalLink(token: string): Promise<PortalAccess> {
  const { data } = await portalHttp.post(backendUrl("/WebPortalAccess"), { token, check: true });
  return data as PortalAccess;
}

/** Cambia el enlace por la sesión. Solo funciona una vez. */
export async function openPortalLink(token: string): Promise<PortalAccess> {
  const { data } = await portalHttp.post(backendUrl("/WebPortalAccess"), { token });
  return data as PortalAccess;
}

export interface PortalSession {
  contactPkid: number;
  contactName: string;
  entitiePkid: number;
  entitieName: string;
  /** Qué es para la empresa ahora mismo. */
  roles?: PortalRole[];
  /** Puede entrar en Tareas: es cliente. Un Back anterior no lo envía. */
  tasks?: boolean;
  /** Está autorizado como inspector. Un Back anterior no lo envía. */
  inspector?: boolean;
  /** Es cliente. Quien solo inspecciona no ve facturas, presupuestos ni tareas. */
  client?: boolean;
  /** La instalación solo tiene abierta la sección de Tareas. */
  onlyTasks?: boolean;
  /** Lo ha abierto un administrador de la empresa en lugar del contacto. */
  admin?: boolean;
}

export interface PortalProfile {
  name: string;
  email: string;
  phone: string;
  nif: string;
  born: string | null;
  photoAvailable: boolean;
}

export async function portalProfile(): Promise<PortalProfile> {
  const { data } = await portalHttp.get(backendUrl("/WebPortalProfile"));
  return data as PortalProfile;
}

export async function savePortalProfile(
  profile: Omit<PortalProfile, "photoAvailable">,
): Promise<PortalProfile> {
  const { data } = await portalHttp.post(backendUrl("/WebPortalProfile"), profile);
  return data as PortalProfile;
}

export async function savePortalProfilePhoto(
  file: File,
): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  await portalHttp.post(backendUrl("/WebPortalProfilePhoto"), form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

export async function portalProfilePhoto(): Promise<string | null> {
  try {
    const { data } = await portalHttp.get(backendUrl("/WebPortalProfilePhoto"), {
      params: { t: Date.now() },
      responseType: "blob",
    });
    return window.URL.createObjectURL(data);
  } catch (error: any) {
    if (error?.response?.status === 404) return null;
    throw error;
  }
}

/** @returns lo que dura el enlace que se envía: «30 minutos». Vacío si el Back no lo dice. */
export async function requestPortalLink(email: string): Promise<string> {
  const portalBase = window.location.origin;
  const { data } = await portalHttp.post(backendUrl("/WebRequestPortalLink"), { email, portalBase });
  return typeof data?.linkLife === "string" ? data.linkLife : "";
}

export async function portalSession(): Promise<PortalSession> {
  const { data } = await portalHttp.get(backendUrl("/WebPortalSession"));
  return data as PortalSession;
}

export interface PortalAdminContact {
  id: number;
  name: string;
  email: string;
}

export interface PortalAdminClient {
  entitieId: number;
  entitieName: string;
  contacts: PortalAdminContact[];
}

export interface PortalAdminSession {
  adminName: string;
  userPkid: number;
  clients: PortalAdminClient[];
}

export async function portalAdminSession(
  query = "",
): Promise<PortalAdminSession> {
  const { data } = await portalHttp.get(backendUrl("/WebPortalAdminSession"), {
    params: { query },
  });
  return data as PortalAdminSession;
}

/** Abre el portal del contacto elegido. */
export async function portalImpersonate(contactPkid: number): Promise<void> {
  await portalHttp.post(backendUrl("/WebPortalImpersonate"), { contactPkid });
}

/** Cierra la sesión en el servidor: deja de valer también si alguien la hubiera copiado. */
export async function portalLogout(admin = false): Promise<void> {
  await portalHttp.post(backendUrl("/WebPortalLogout"), { admin });
}

async function portalTasks(): Promise<TaskDTO[]> {
  try {
    const { data } = await portalHttp.get(backendUrl("/WebPortalTasks"));
    return (Array.isArray(data) ? data : []) as TaskDTO[];
  } catch (e: any) {
    if (e?.response?.status === 404 || e?.response?.status === 204) return [];
    throw e;
  }
}

export { portalTasks };

export async function portalTask(
  pkid: number,
): Promise<TaskDTO> {
  const { data } = await portalHttp.get(backendUrl("/WebPortalTask"), {
    params: { pkid },
  });
  return data as TaskDTO;
}

export async function portalComments(
  taskPkid: number,
): Promise<TaskCommentDTO[]> {
  try {
    const { data } = await portalHttp.get(backendUrl("/WebPortalTaskComments"), {
      params: { taskPkid },
    });
    return (Array.isArray(data) ? data : []) as TaskCommentDTO[];
  } catch (e: any) {
    if (e?.response?.status === 404 || e?.response?.status === 204) return [];
    throw e;
  }
}

export async function portalSendComment(
  taskPkid: number,
  text: string,
): Promise<TaskCommentDTO> {
  const { data } = await portalHttp.post(backendUrl("/WebPortalTaskComment"), {
    taskPkid,
    text,
  });
  return data as TaskCommentDTO;
}

export async function portalCreateTask(input: {
  name: string;
  type: TaskType;
  description?: string;
  userPkid?: number | null;
  contactPkid?: number | null;
}): Promise<TaskDTO> {
  const { data } = await portalHttp.post(backendUrl("/WebPortalCreateTask"), input);
  return data as TaskDTO;
}

export interface PortalContact {
  pkid: number;
  name: string;
}

/** A quién de la empresa se puede asignar una tarea. */
export async function portalUsers(): Promise<PortalContact[]> {
  const { data } = await portalHttp.get(backendUrl("/WebPortalUsers"));
  return (Array.isArray(data) ? data : []) as PortalContact[];
}

export async function portalEntitieContacts(): Promise<PortalContact[]> {
  try {
    const { data } = await portalHttp.get(backendUrl("/WebPortalEntitieContacts"));
    return (Array.isArray(data) ? data : []) as PortalContact[];
  } catch (e: any) {
    if (e?.response?.status === 404 || e?.response?.status === 204) return [];
    throw e;
  }
}

export interface PortalDoc {
  name: string;
  extension: string;
  size: number;
  /** Quién lo subió y cuándo. Vacío en los anteriores a este registro. */
  author?: string;
  uploadedAt?: string;
  /** Lo subió este contacto: puede eliminarlo o sustituirlo. */
  mine?: boolean;
}

export async function portalTaskDocuments(
  taskPkid: number,
): Promise<PortalDoc[]> {
  try {
    const { data } = await portalHttp.get(backendUrl("/WebPortalTaskDocuments"), {
      params: { taskPkid },
    });
    return (Array.isArray(data) ? data : []) as PortalDoc[];
  } catch (e: any) {
    if (e?.response?.status === 404 || e?.response?.status === 204) return [];
    throw e;
  }
}

export async function portalUploadTaskDocuments(
  taskPkid: number,
  files: File[],
): Promise<PortalDoc[]> {
  const form = new FormData();
  form.append("taskPkid", String(taskPkid));
  files.forEach((f) => form.append("files", f));
  const { data } = await portalHttp.post(
    backendUrl("/WebPortalTaskDocument"),
    form,
    {
      headers: { "Content-Type": "multipart/form-data" },
    },
  );
  return (Array.isArray(data) ? data : []) as PortalDoc[];
}

export async function portalDownloadTaskDocument(
  taskPkid: number,
  fileName: string,
): Promise<void> {
  const { data } = await portalHttp.get(
    backendUrl("/WebPortalTaskDocumentDownload"),
    {
      params: { taskPkid, fileName },
      responseType: "blob",
    },
  );
  const url = window.URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export async function portalDeleteTaskDocument(
  taskPkid: number,
  fileName: string,
): Promise<void> {
  await portalHttp.delete(backendUrl("/WebPortalTaskDocument"), {
    params: { taskPkid, fileName },
  });
}

export interface PortalNotification {
  notificationKyId: number;
  contactPkid: number;
  taskPkid: number | null;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string | null;
  link: string;
  key: string;
}

export async function portalNotifications(): Promise<PortalNotification[]> {
  try {
    const { data } = await portalHttp.get(backendUrl("/WebPortalNotifications"));
    return (Array.isArray(data) ? data : []) as PortalNotification[];
  } catch (e: any) {
    if (e?.response?.status === 404 || e?.response?.status === 204) return [];
    throw e;
  }
}

export async function portalNotificationsUnread(): Promise<number> {
  try {
    const { data } = await portalHttp.get(
      backendUrl("/WebPortalNotificationsUnread"));
    return Number(data?.unread ?? 0);
  } catch {
    return 0;
  }
}

export async function portalNotificationsRead(
  ids?: number[],
): Promise<void> {
  await portalHttp.post(backendUrl("/WebPortalNotificationsRead"), {
    ids: ids ?? null,
  });
}

export async function portalChangeTaskState(
  taskPkid: number,
  state: string,
): Promise<TaskDTO> {
  const { data } = await portalHttp.post(backendUrl("/WebPortalTaskState"), {
    taskPkid,
    state,
  });
  return data as TaskDTO;
}
