import { qualityApi } from "./qualityControlsApi";

/** Abre una evidencia en otra pestaña. La pestaña se abre antes de pedirla para que el navegador no la bloquee. */
export async function openEvidence(id: number) {
  const tab = window.open("", "_blank");
  try {
    const url = URL.createObjectURL(await qualityApi.file(id));
    if (tab) tab.location.href = url; else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { tab?.close(); throw e; }
}
