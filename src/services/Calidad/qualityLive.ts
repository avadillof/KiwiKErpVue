import { onBeforeUnmount, onMounted } from "vue";

/** Avisa a las pantallas abiertas de que Calidad ha cambiado algo: en esta pestaña, en otras del mismo navegador y, con {@link useQualityLive}, también desde otro puesto. */
const listeners = new Set<() => void>();
const tell = () => { for (const listener of [...listeners]) listener(); };
let channel: BroadcastChannel | undefined;
function open() {
  if (channel || typeof BroadcastChannel === "undefined") return;
  channel = new BroadcastChannel("kiwik-quality");
  channel.onmessage = tell;
}
/** Lo llama el cliente de Calidad después de guardar. */
export function qualityChanged() {
  open();
  channel?.postMessage("changed");
  tell();
}
/** Cada cuánto se pregunta si otro puesto ha registrado algo. Solo con la pantalla a la vista. */
export const POLL_MS = 20_000;

/**
 * Vuelve a cargar la pantalla cuando cambia algo en Calidad.
 * @param stamp marca que cambia con cada registro; sin ella solo se entera de lo que pasa en este navegador
 * @param busy si la pantalla ya estaba cargando, se espera: esa carga pudo empezar antes del cambio
 */
export function useQualityLive(reload: () => void, { stamp, busy }: { stamp?: () => Promise<string>; busy?: () => boolean } = {}) {
  let timer: ReturnType<typeof setInterval> | undefined, known: string | undefined, asking = false;
  let later: ReturnType<typeof setTimeout> | undefined;
  const heard = () => {
    clearTimeout(later);
    if (busy?.()) { later = setTimeout(heard, 300); return; }
    reload();
    void read();
  };
  async function read() {
    if (!stamp) return false;
    try { const now = await stamp(), changed = known !== undefined && now !== known; known = now; return changed; } catch { return false; }
  }
  async function ask() {
    if (asking || document.hidden) return;
    asking = true;
    try { if (await read()) tell(); } finally { asking = false; }
  }
  onMounted(() => {
    open();
    listeners.add(heard);
    if (!stamp) return;
    void read();
    timer = setInterval(() => void ask(), POLL_MS);
    document.addEventListener("visibilitychange", ask);
  });
  onBeforeUnmount(() => { listeners.delete(heard); clearInterval(timer); clearTimeout(later); document.removeEventListener("visibilitychange", ask); });
}
