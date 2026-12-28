import axios from "axios";
import { backendUrl } from "@/services/backendUrl";
import { portalHttp } from "@/services/Portal/portalClient";
import { useAuthStore } from "@/stores/authStore";

export interface PushDevice {
  id: number;
  name: string;
  enabled: boolean;
  lastSeen: string;
}
export interface PushSettings {
  available: boolean;
  doNotDisturb: boolean;
  dndFrom: string;
  dndTo: string;
  devices: PushDevice[];
}
export interface PushPairing {
  code: string;
  expiresAt: string;
  pairingUrl: string;
  qrDataUrl: string;
}

const internalConfig = () => useAuthStore().portalRequestConfig();
const paths = (portal = false) =>
  portal
    ? {
        settings: "/WebPortalPushSettings",
        subscription: "/WebPortalPushSubscription",
        test: "/WebPortalPushTest",
      }
    : {
        settings: "/WebPushSettings",
        subscription: "/WebPushSubscription",
        test: "/WebPushTest",
      };
/** El Portal va con su propia sesión; el ERP, con la suya. */
const http = (portal: boolean) => (portal ? portalHttp : axios);
const config = (portal: boolean) => (portal ? undefined : internalConfig());

export async function loadPushSettings(portal = false): Promise<PushSettings> {
  const { data } = await http(portal).get(
    backendUrl(paths(portal).settings),
    config(portal),
  );
  return data;
}
export async function savePushSettings(
  value: Pick<PushSettings, "doNotDisturb" | "dndFrom" | "dndTo">,
  portal = false,
): Promise<PushSettings> {
  const url = backendUrl(paths(portal).settings);
  const { data } = await http(portal).put(url, value, config(portal));
  return data;
}
export async function testPush(portal = false) {
  const url = backendUrl(paths(portal).test);
  return http(portal).post(url, {}, config(portal));
}
export async function removePushDevice(id: number, portal = false) {
  const url = backendUrl(`${paths(portal).subscription}/${id}`);
  return http(portal).delete(url, config(portal));
}
export async function createPushPairing(
  origin: string,
  portal = false,
): Promise<PushPairing> {
  const url = backendUrl(portal ? "/WebPortalPushPairing" : "/WebPushPairing");
  const body = { origin };
  const { data } = await http(portal).post(url, body, config(portal));
  return data;
}
export async function loadPushPairing(code: string) {
  const { data } = await axios.get(
    backendUrl(`/WebPushPairing/${encodeURIComponent(code)}`),
  );
  return data;
}

function applicationKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
function deviceName() {
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  const browser = /Edg/i.test(navigator.userAgent)
    ? "Edge"
    : /Firefox/i.test(navigator.userAgent)
      ? "Firefox"
      : /Chrome/i.test(navigator.userAgent)
        ? "Chrome"
        : /Safari/i.test(navigator.userAgent)
          ? "Safari"
          : "Navegador";
  return `${mobile ? "Móvil" : "Ordenador"} · ${browser}`;
}
export async function activatePush(portal = false) {
  return subscribePush((body) => {
    const url = backendUrl(paths(portal).subscription);
    return http(portal).post(url, body, config(portal));
  });
}
export async function activatePairedPush(code: string) {
  return subscribePush((body) =>
    axios.post(
      backendUrl(
        `/WebPushPairing/${encodeURIComponent(code)}/subscription`,
      ),
      body,
    ),
  );
}
async function subscribePush(
  persist: (body: Record<string, unknown>) => Promise<unknown>,
) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window))
    throw new Error("Este navegador no admite notificaciones push.");
  const { data: cfg } = await axios.get(backendUrl("/WebPushConfig"));
  if (!cfg.available || !cfg.publicKey)
    throw new Error(
      "Las claves Web Push todavía no están configuradas en el servidor.",
    );
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error("No se ha concedido permiso para mostrar notificaciones.");
  const registration = await navigator.serviceWorker.register(
    "/push-service-worker.js",
  );
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription)
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationKey(cfg.publicKey),
    });
  const json = subscription.toJSON();
  const body = {
    endpoint: json.endpoint,
    keys: json.keys,
    name: deviceName(),
    userAgent: navigator.userAgent,
  };
  await persist(body);
}
