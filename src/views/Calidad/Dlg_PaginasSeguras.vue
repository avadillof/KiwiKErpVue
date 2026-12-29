<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="name" :style="{ width: 'min(860px, 96vw)' }" :draggable="false">
    <Paginas v-if="analysis?.state === 'CLEAN'" kind="report" :id="id" :name="file" :analysis="analysis" :canDownload="canDownload" />
    <div v-else class="flex flex-column align-items-start gap-3">
      <Message severity="info" :closable="false" class="w-full">Esta acta llegó del Portal antes de que existiera el análisis de documentos. No hay páginas que ver aquí.</Message>
      <Button v-if="canDownload" label="Descargar el original" icon="pi pi-download" outlined :loading="saving" @click="download" />
      <Message v-if="error" severity="error" :closable="false" class="w-full">{{ error }}</Message>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text @click="visible = false" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import { openBlob, saveOriginal } from "@/services/Calidad/openEvidence";
import { qualityApi, qualityMessage, type FileAnalysis } from "@/services/Calidad/qualityControlsApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import Paginas from "./Pn_PaginasSeguras.vue";

/** El documento de un acta registrada. Si la registró la empresa, se abre; si llegó del Portal, se enseñan sus páginas. */
const security = useSecurityStore();
const canDownload = computed(() => security.hasPermission(PERM.QUALITY_RESOLVE) || security.hasPermission(PERM.CERTIFICATES_REGISTER));
const visible = ref(false);
const id = ref(0);
const name = ref("");
const file = ref("");
const analysis = ref<FileAnalysis | null>(null);
const saving = ref(false);
const error = ref("");
/** Los errores al abrirlo son de quien llama. */
async function show(report: number, title = "Acta") {
  const info = await qualityApi.reportPages(report);
  if (!info.external) { openBlob(await qualityApi.reportFile(report)); return; }
  id.value = report;
  name.value = title;
  file.value = info.fileName ?? title;
  analysis.value = info.analysis ?? null;
  error.value = "";
  visible.value = true;
}
async function download() {
  saving.value = true;
  error.value = "";
  try { saveOriginal(await qualityApi.reportFile(id.value), file.value); } catch (e) { error.value = qualityMessage(e); } finally { saving.value = false; }
}
defineExpose({ show });
</script>
