<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="next ? `Registrar la firma de «${next.title}»` : 'Registrar una firma'" :style="{ width: 'min(600px, 96vw)' }" :draggable="false" :closable="!saving">
    <form v-if="next" id="fc-form" class="fc" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <ol class="fc-steps">
        <li><span>Descarga el documento {{ next.position > 1 ? "con las firmas anteriores" : "que se va a firmar" }}.</span><Button label="Descargar" icon="pi pi-download" size="small" outlined severity="secondary" type="button" :loading="getting" @click="download" /></li>
        <li><span>{{ next.party === "EXTERNAL" ? "Que lo firme la persona externa, en papel o con su certificado digital." : "Fírmalo en papel o con tu certificado digital." }}</span></li>
        <li><span>Sube aquí el PDF ya firmado.</span><Button :label="file ? file.name : 'Elegir el PDF'" :icon="file ? 'pi pi-file-pdf' : 'pi pi-upload'" size="small" :outlined="!!file" type="button" class="fc-file" :class="{ invalid: tried && !file }" @click="picker?.click()" /></li>
      </ol>
      <input ref="picker" type="file" accept="application/pdf,.pdf" hidden @change="attach" />
      <div class="fc-row">
        <FloatLabel variant="on"><InputText id="fc-name" v-model="signer" :maxlength="145" fluid :invalid="tried && !signer.trim()" /><label for="fc-name">Quién firma *</label></FloatLabel>
        <FloatLabel variant="on"><DatePicker v-model="signedOn" inputId="fc-date" dateFormat="dd/mm/yy" :maxDate="today" showIcon iconDisplay="input" fluid :invalid="tried && !signedOn" /><label for="fc-date">Fecha de la firma *</label></FloatLabel>
      </div>
      <label class="fc-same" for="fc-same"><Checkbox v-model="same" binary inputId="fc-same" :invalid="tried && !same" /><span>He comprobado que el PDF es {{ revision?.code }} {{ rev(revision!.number) }} y que está firmado.</span></label>
      <Message severity="secondary" :closable="false" icon="pi pi-info-circle">Se guarda el documento tal como lo subes, con tu usuario y la hora. KiwiKERP no comprueba si la firma digital es válida.</Message>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Registrar firma" icon="pi pi-check" type="submit" form="fc-form" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import { MAX_FILE } from "@/services/Calidad/certificateRecordsApi";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { ownApi, ownFile, type OwnDetail, type OwnRevision } from "@/services/Calidad/ownCertificatesApi";
import { isoDay } from "@/services/Calidad/qualityControlsApi";
import { rev, saveBlob } from "@/services/Fabricacion/technicalSheetsApi";

/** Registra la siguiente firma con el documento firmado. No firma nada: guarda lo que otra persona ha firmado fuera. */
const emit = defineEmits<{ saved: [detail: OwnDetail] }>();
const visible = ref(false);
const saving = ref(false);
const getting = ref(false);
const tried = ref(false);
const error = ref("");
const revision = ref<OwnRevision>();
const next = computed(() => revision.value?.signers.find((s) => !s.registeredAt));
const signer = ref("");
const signedOn = ref<Date | null>(null);
const same = ref(false);
const file = ref<File>();
const picker = ref<HTMLInputElement>();
const today = new Date();
function open(r: OwnRevision) {
  revision.value = r;
  signer.value = "";
  signedOn.value = new Date();
  same.value = false;
  file.value = undefined;
  tried.value = false;
  error.value = "";
  visible.value = true;
}
function attach(e: Event) {
  const input = e.target as HTMLInputElement, chosen = input.files?.[0];
  input.value = "";
  if (!chosen) return;
  error.value = chosen.size > MAX_FILE ? "El archivo supera los 15 MB." : "";
  if (!error.value) file.value = chosen;
}
async function download() {
  const r = revision.value!;
  getting.value = true;
  try { saveBlob(await ownApi.pdf(r.revisionId, r.signed || undefined), ownFile(r)); } catch (e) { error.value = certificateMessage(e); } finally { getting.value = false; }
}
async function save() {
  tried.value = true;
  if (!file.value || !signer.value.trim() || !signedOn.value) { error.value = "Completa los datos de la firma y elige el PDF firmado."; return; }
  if (!same.value) { error.value = "Confirma que el PDF es el de esta revisión."; return; }
  saving.value = true;
  error.value = "";
  try {
    const saved = await ownApi.sign(revision.value!, { position: next.value!.position, signer: signer.value.trim(), signedOn: isoDay(signedOn.value), sameContent: true }, file.value);
    visible.value = false;
    emit("saved", saved);
  } catch (e) { error.value = certificateMessage(e); } finally { saving.value = false; }
}
defineExpose({ open });
</script>

<style scoped>
.fc { display: grid; gap: 1.1rem; }
.fc-steps { display: grid; gap: 0.7rem; margin: 0; padding-left: 1.3rem; }
.fc-steps li::marker { font-weight: 700; }
.fc-steps li > span { display: inline-block; margin-right: 0.8rem; }
.fc-file { max-width: 100%; }
.fc-file.invalid { outline: 1px solid var(--p-red-400); }
.fc-row { display: grid; grid-template-columns: 1.5fr 1fr; gap: 1rem; }
.fc-same { display: flex; align-items: flex-start; gap: 0.6rem; cursor: pointer; }
@media (max-width: 560px) { .fc-row { grid-template-columns: minmax(0, 1fr); } }
</style>
