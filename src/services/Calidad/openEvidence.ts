import { qualityApi } from "./qualityControlsApi";

/** Abre una evidencia en otra pestaña. La pestaña se abre antes de pedirla para que el navegador no la bloquee. */
export const openEvidence = (id: number) => open(() => qualityApi.file(id));
/** Una foto se enseña; de un PDF se dice el nombre. */
export const isPhoto = (contentType: string | undefined) => /^image\/(png|jpe?g)$/i.test(contentType ?? "");
/** Abre algo que registró la propia empresa y ya se ha descargado. Si el navegador bloquea la pestaña, lo guarda. */
export function openBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  if (!window.open(url, "_blank")) click(url, "acta");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/** Guarda como archivo algo que llegó de fuera: no se abre en el navegador. */
export function saveOriginal(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  click(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function click(url: string, name: string) { const a = document.createElement("a"); a.href = url; a.download = name; a.click(); }
async function open(load: () => Promise<Blob>) {
  const tab = window.open("", "_blank");
  try {
    const url = URL.createObjectURL(await load());
    if (tab) tab.location.href = url; else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { tab?.close(); throw e; }
}
