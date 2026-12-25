<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="`Actualizar planos de ${orderCode}`" :style="{ width: 'min(720px, 96vw)' }" :draggable="false" :closable="!saving">
    <div class="ap">
      <Message severity="warn" :closable="false" icon="pi pi-exclamation-triangle">El taller verá las revisiones nuevas desde este momento. Si ya se ha fabricado algo con las anteriores, revísalo antes de cambiarlas.</Message>
      <ul class="ap-list">
        <li v-for="c in changes" :key="c.newer.revisionId">
          <Checkbox v-model="chosen" :inputId="`ap-${c.newer.revisionId}`" :value="c.newer.revisionId" />
          <label :for="`ap-${c.newer.revisionId}`">
            <b>{{ c.code }}</b> {{ c.title }}
            <span class="ap-change"><template v-if="c.label">Rev. {{ c.label }} <i class="pi pi-arrow-right" aria-label="pasa a" /></template><template v-else>Se añade la</template> <b>Rev. {{ c.newer.label }}</b></span>
            <small>{{ c.newer.reason }}<template v-if="c.newer.publishedAt"> (publicada el {{ day(c.newer.publishedAt) }})</template></small>
          </label>
          <Button label="Ver" icon="pi pi-eye" size="small" text :aria-label="`Ver ${c.code} Rev. ${c.newer.label}`" @click="emit('view', c.newer.revisionId)" />
        </li>
      </ul>
      <div class="ap-field">
        <label for="apReason">Motivo del cambio *</label>
        <Textarea id="apReason" v-model="reason" rows="3" maxlength="500" autoResize fluid :invalid="touched && !reason.trim()" aria-describedby="apReasonHelp" />
        <small id="apReasonHelp">Queda guardado en la orden junto con tu usuario y la revisión anterior.</small>
      </div>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" />
        <Button :label="chosen.length === 1 ? 'Actualizar 1 plano' : `Actualizar ${chosen.length} planos`" icon="pi pi-check" :disabled="!chosen.length" :loading="saving" @click="save" />
      </div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import { orderDrawingsApi, orderDrawingsMessage, type OrderDrawings } from "@/services/Fabricacion/orderDrawingsApi";
import { day } from "@/services/Fabricacion/technicalSheetsApi";

/** Pasa la orden a las revisiones vigentes que se marcan, con su motivo. */
const props = defineProps<{ orderId: number; orderCode: string; data: OrderDrawings | null; /** Qué viene marcado: un plano, los que la orden no lleva o, sin nada, los que tienen revisión nueva. */ only: number | "missing" | null }>();
const emit = defineEmits<{ saved: [data: OrderDrawings, count: number]; view: [revisionId: number] }>();
const visible = defineModel<boolean>("visible", { required: true });
const changes = computed(() => [
  ...(props.data?.items ?? []).filter((d) => d.newer).map((d) => ({ drawingId: d.drawingId, code: d.code, title: d.title, label: d.label, newer: d.newer! })),
  ...(props.data?.missing ?? []).map((d) => ({ drawingId: d.drawingId, code: d.code, title: d.title, label: "", newer: d.newer })),
]);
const chosen = ref<number[]>([]);
const reason = ref("");
const touched = ref(false);
const saving = ref(false);
const error = ref("");
watch(visible, (open) => {
  if (!open) return;
  const withNew = changes.value.filter((c) => c.label);
  chosen.value = (props.only === "missing" ? changes.value.filter((c) => !c.label) : props.only ? changes.value.filter((c) => c.drawingId === props.only) : withNew.length ? withNew : changes.value).map((c) => c.newer.revisionId);
  reason.value = "";
  error.value = "";
  touched.value = false;
});
async function save() {
  touched.value = true;
  if (!reason.value.trim()) return;
  saving.value = true;
  error.value = "";
  try {
    const count = chosen.value.length;
    emit("saved", await orderDrawingsApi.apply(props.orderId, chosen.value, reason.value.trim()), count);
    visible.value = false;
  } catch (e) {
    error.value = orderDrawingsMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.ap { display: grid; gap: 1.1rem; }
.ap-list { display: grid; margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.ap-list li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; gap: 0.8rem; padding: 0.85rem 1rem; }
.ap-list li + li { border-top: 1px solid var(--p-content-border-color); }
.ap-list label { display: block; overflow-wrap: anywhere; cursor: pointer; }
.ap-change { display: block; margin: 0.25rem 0; }
.ap-change i { margin: 0 0.25rem; font-size: 0.75rem; }
.ap small { color: var(--p-text-muted-color); }
.ap-field { display: grid; gap: 0.35rem; }
.ap-field label { font-weight: 600; }
</style>
