import { qualityApi } from "./qualityControlsApi";

/** Abre una evidencia en otra pestaña. La pestaña se abre antes de pedirla para que el navegador no la bloquee. */
export const openEvidence = (id: number) => open(() => qualityApi.file(id));
/** Abre el documento de un acta. */
export const openReport = (id: number) => open(() => qualityApi.reportFile(id));
/** Abre un acta enviada desde el Portal, antes de aceptarla. */
export const openSubmission = (id: number) => open(() => qualityApi.submissionFile(id));
async function open(load: () => Promise<Blob>) {
  const tab = window.open("", "_blank");
  try {
    const url = URL.createObjectURL(await load());
    if (tab) tab.location.href = url; else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { tab?.close(); throw e; }
}
