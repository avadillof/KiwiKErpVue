<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" header="Registrar la entrega" :style="{ width: 'min(520px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="ec-form" class="ec" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <p>Apunta a quién se ha dado {{ revision?.code }}. KiwiKERP no envía nada.</p>
      <FloatLabel variant="on"><InputText id="ec-who" v-model="recipient" :maxlength="145" autofocus fluid :invalid="tried && !recipient.trim()" /><label for="ec-who">Quién lo recibe *</label></FloatLabel>
      <div class="ec-row">
        <FloatLabel variant="on"><DatePicker v-model="when" inputId="ec-date" dateFormat="dd/mm/yy" :maxDate="today" showIcon iconDisplay="input" fluid :invalid="tried && !when" /><label for="ec-date">Fecha *</label></FloatLabel>
        <FloatLabel variant="on"><InputText id="ec-how" v-model="means" :maxlength="100" fluid /><label for="ec-how">Medio (correo, en mano…)</label></FloatLabel>
      </div>
      <FloatLabel variant="on"><Textarea id="ec-notes" v-model="notes" rows="2" autoResize :maxlength="500" fluid /><label for="ec-notes">Notas</label></FloatLabel>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Registrar entrega" icon="pi pi-check" type="submit" form="ec-form" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { ownApi, type OwnDetail, type OwnRevision } from "@/services/Calidad/ownCertificatesApi";
import { isoDay } from "@/services/Calidad/qualityControlsApi";

/** Entrega manual al cliente: solo deja constancia. */
const emit = defineEmits<{ saved: [detail: OwnDetail] }>();
const visible = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const revision = ref<OwnRevision>();
const recipient = ref("");
const when = ref<Date | null>(null);
const means = ref("");
const notes = ref("");
const today = new Date();
function open(r: OwnRevision) {
  revision.value = r;
  recipient.value = r.customer ?? "";
  when.value = new Date();
  means.value = "";
  notes.value = "";
  tried.value = false;
  error.value = "";
  visible.value = true;
}
async function save() {
  tried.value = true;
  if (!recipient.value.trim() || !when.value) { error.value = "Indica quién lo recibe y cuándo."; return; }
  saving.value = true;
  error.value = "";
  try {
    const saved = await ownApi.deliver(revision.value!, { recipient: recipient.value.trim(), deliveredOn: isoDay(when.value), means: means.value.trim() || null, notes: notes.value.trim() || null });
    visible.value = false;
    emit("saved", saved);
  } catch (e) { error.value = certificateMessage(e); } finally { saving.value = false; }
}
defineExpose({ open });
</script>

<style scoped>
.ec { display: grid; gap: 1.1rem; }
.ec p { margin: 0; color: var(--p-text-muted-color); }
.ec-row { display: grid; grid-template-columns: 1fr 1.4fr; gap: 1rem; }
@media (max-width: 560px) { .ec-row { grid-template-columns: minmax(0, 1fr); } }
</style>
