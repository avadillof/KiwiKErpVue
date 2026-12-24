<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="header" :style="{ width: 'min(480px, 95vw)' }" :draggable="false" :closable="!busy">
    <form id="why-form" class="why" @submit.prevent="submit">
      <p>{{ text }}</p>
      <FloatLabel variant="on"><Textarea id="why-text" v-model="reason" :maxlength="500" rows="3" autoResize autofocus fluid /><label for="why-text">Motivo de la revisión</label></FloatLabel>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </form>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div><Button label="Cancelar" severity="secondary" text :disabled="busy" @click="visible = false" /><Button label="Crear revisión" icon="pi pi-plus" type="submit" form="why-form" :disabled="!reason.trim()" :loading="busy" /></div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import { sheetMessage } from "@/services/Fabricacion/technicalSheetsApi";

const props = defineProps<{ header: string; text: string; action: (reason: string) => Promise<unknown> }>();
const visible = defineModel<boolean>("visible", { required: true });
const reason = ref("");
const busy = ref(false);
const error = ref("");
watch(visible, (open) => { if (open) { reason.value = ""; error.value = ""; } });
async function submit() {
  if (!reason.value.trim()) return;
  busy.value = true;
  error.value = "";
  try {
    await props.action(reason.value.trim());
    visible.value = false;
  } catch (e) {
    error.value = sheetMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.why { display: flex; flex-direction: column; gap: 1.1rem; }
.why p { margin: 0; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
