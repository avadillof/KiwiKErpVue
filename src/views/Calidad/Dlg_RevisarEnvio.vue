<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="s ? `Acta ${s.reference}` : ''" :style="{ width: safe ? 'min(1280px, 97vw)' : 'min(700px, 96vw)' }" :draggable="false" :closable="!busy">
    <div v-if="s" :class="{ 're-two': safe }">
    <Paginas v-if="safe" kind="submission" :id="s.id" :name="s.fileName" :analysis="s.analysis!" :canDownload="canManage" />
    <div class="re">
      <div class="re-top"><span><b>{{ s.body }}</b><small>La envió {{ s.contact ?? "el inspector" }} el {{ stamp(s.sentAt) }}</small></span><Tag :value="checking ? 'En cuarentena' : SUBMISSION[s.status].label" :severity="checking ? 'secondary' : SUBMISSION[s.status].severity" /></div>
      <div class="re-file"><i class="pi pi-file" aria-hidden="true"></i><span>{{ s.fileName }}<small v-if="s.analysis">{{ s.analysis.message }}</small><small v-else>Se revisó antes de que existiera el análisis de documentos.</small><small v-if="s.analysis?.state === 'FAILED'">Sigue en cuarentena. {{ s.analysis.nextAt ? "Se volverá a intentar solo." : "No se volverá a intentar solo." }}</small></span><Tag :value="ANALYSIS[s.analysis?.state ?? 'NONE'].label" :severity="ANALYSIS[s.analysis?.state ?? 'NONE'].severity" :icon="ANALYSIS[s.analysis?.state ?? 'NONE'].icon" /><Button v-if="canManage && s.analysis?.state === 'FAILED'" label="Volver a analizar" icon="pi pi-refresh" size="small" outlined :loading="busy === 'analyze'" @click="analyze" /><Button v-if="canManage && !s.analysis" label="Descargar el original" icon="pi pi-download" size="small" outlined @click="download" /></div>
      <dl class="re-data"><div><dt>Día de los ensayos</dt><dd>{{ day(s.testedOn) }}</dd></div><div><dt>Inspector</dt><dd>{{ s.inspector ?? "No lo indica" }}</dd></div><div v-if="s.report"><dt>Registrada como</dt><dd>{{ s.report }}</dd></div><div v-if="s.reviewedBy"><dt>Revisada por</dt><dd>{{ s.reviewedBy }}, {{ stamp(s.reviewedAt!) }}</dd></div></dl>
      <ul class="re-lines"><li v-for="(l, i) in s.lines" :key="i"><span><b>{{ l.name }}</b><small>{{ l.order }}, {{ l.productCode }}{{ l.units.length ? `. ${l.units.join(", ")}` : ". Toda la orden" }}</small></span><Tag :value="l.conforming ? 'Conforme' : 'No conforme'" :severity="l.conforming ? 'success' : 'danger'" /></li></ul>
      <p v-if="s.notes" class="re-notes"><b>Notas:</b> {{ s.notes }}</p>
      <Message v-if="s.status === 'RETURNED'" severity="warn" :closable="false"><b>Se devolvió:</b> {{ s.reason }}</Message>
      <Message v-if="s.status === 'REJECTED'" severity="error" :closable="false"><b>Se le ha dicho al inspector:</b> {{ s.reason }}</Message>
      <template v-if="open">
        <Message v-if="!returning && !checking && s.lines.some((l) => !l.conforming)" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">Al aceptarla, lo no conforme abrirá su incidencia y quedará detenido hasta decidir.</Message>
        <Message v-if="!returning && checking" severity="info" :closable="false" icon="pi pi-info-circle">Podrás verla y aceptarla cuando el archivo supere el análisis. Si no quieres esperar, devuélvela y pide otra copia.</Message>
        <Message v-else-if="!returning" severity="info" :closable="false" icon="pi pi-info-circle">Comprueba que el documento dice lo mismo: que el archivo sea seguro no significa que su contenido sea correcto. Aceptarla la registra como recibida. Los ensayos que valida Calidad quedarán por validar.</Message>
        <FloatLabel v-if="returning" variant="on"><Textarea id="re-why" v-model="reason" rows="3" autoResize maxlength="1000" fluid autofocus :invalid="tried && !reason.trim()" /><label for="re-why">Qué tiene que cambiar el inspector *</label></FloatLabel>
      </template>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button :label="returning ? 'Atrás' : open ? 'Cancelar' : 'Cerrar'" severity="secondary" text :disabled="!!busy" @click="returning ? (returning = false) : (visible = false)" />
      <Button v-if="open" label="Devolver" icon="pi pi-undo" severity="danger" :outlined="!returning" :loading="busy === 'return'" :disabled="busy === 'accept'" @click="giveBack" />
      <Button v-if="open && !returning && !checking" label="Aceptar y registrar" icon="pi pi-check" :loading="busy === 'accept'" :disabled="busy === 'return'" @click="accept" />
    </div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { plantShort as stamp } from "@/libs/plantTime";
import { computed, ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import type { ReportDetail } from "@/services/Calidad/inspectionReports";
import { saveOriginal } from "@/services/Calidad/openEvidence";
import { ANALYSIS, qualityApi, qualityMessage, type PortalSubmission } from "@/services/Calidad/qualityControlsApi";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { isChecking, SUBMISSION } from "@/services/Portal/portalInspections";
import Paginas from "./Pn_PaginasSeguras.vue";

/** Un acta que llega del Portal: se compara con el documento y se registra, o se devuelve con el motivo. */
const props = defineProps<{ canManage: boolean }>();
const emit = defineEmits<{ accepted: [report: ReportDetail]; returned: [list: PortalSubmission[]]; analyzing: [list: PortalSubmission[]] }>();
const visible = ref(false);
const s = ref<PortalSubmission>();
const returning = ref(false);
const reason = ref("");
const tried = ref(false);
const error = ref("");
const busy = ref<"" | "accept" | "return" | "analyze">("");
const open = computed(() => props.canManage && s.value?.status === "SENT");
/** Sin haber superado el análisis no hay nada que ver ni que aceptar. */
const checking = computed(() => !!s.value && isChecking(s.value));
const safe = computed(() => s.value?.analysis?.state === "CLEAN");
function show(x: PortalSubmission) { s.value = x; returning.value = false; reason.value = ""; tried.value = false; error.value = ""; visible.value = true; }
async function download() { error.value = ""; try { saveOriginal(await qualityApi.submissionFile(s.value!.id), s.value!.fileName); } catch (e) { error.value = qualityMessage(e); } }
async function analyze() {
  busy.value = "analyze";
  error.value = "";
  try { const list = await qualityApi.analyzeSubmission(s.value!.id); visible.value = false; emit("analyzing", list); } catch (e) { error.value = qualityMessage(e); } finally { busy.value = ""; }
}
async function accept() {
  busy.value = "accept";
  error.value = "";
  try { const report = await qualityApi.acceptSubmission(s.value!); visible.value = false; emit("accepted", report); } catch (e) { error.value = qualityMessage(e); } finally { busy.value = ""; }
}
async function giveBack() {
  if (!returning.value) { returning.value = true; error.value = ""; return; }
  tried.value = true;
  if (!reason.value.trim()) { error.value = "Escribe qué tiene que cambiar."; return; }
  busy.value = "return";
  error.value = "";
  try { const list = await qualityApi.returnSubmission(s.value!, reason.value.trim()); visible.value = false; emit("returned", list); } catch (e) { error.value = qualityMessage(e); } finally { busy.value = ""; }
}
/** Si su análisis acaba con el diálogo abierto, se ve al momento. */
function refresh(list: PortalSubmission[]) { const next = visible.value && !busy.value && checking.value && list.find((x) => x.id === s.value!.id); if (next) s.value = next; }
defineExpose({ show, refresh });
</script>

<style scoped>
.re { display: grid; gap: 1rem; }
.re small { display: block; color: var(--p-text-muted-color); line-height: 1.45; }
.re-top, .re-lines li { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; }
.re-file { display: flex; flex-wrap: wrap; align-items: center; gap: 0.8rem; padding: 0.7rem 0.9rem; border-radius: 10px; background: var(--p-primary-50); }
.re-file > i { color: var(--p-primary-700); font-size: 1.3rem; }
.re-file > span:first-of-type { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.re-data { display: flex; flex-wrap: wrap; gap: 0.8rem 2.5rem; margin: 0; }
.re-data dt { color: var(--p-text-muted-color); font-size: 0.86rem; }
.re-data dd { margin: 0; font-weight: 600; }
.re-lines { margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.re-lines li { padding: 0.65rem 0.9rem; overflow-wrap: anywhere; }
.re-lines li + li { border-top: 1px solid var(--p-content-border-color); }
.re-notes { margin: 0; }
.re-two { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 1.4rem; }
@media (max-width: 900px) { .re-two { grid-template-columns: minmax(0, 1fr); } }
</style>
