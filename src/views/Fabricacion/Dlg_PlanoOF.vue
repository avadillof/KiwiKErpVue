<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="`Planos de ${orderCode}`" :style="{ width: 'min(1500px, 97vw)', height: '94vh' }" :draggable="false">
    <div class="po" :class="{ single: views.length < 2 }">
      <nav v-if="views.length > 1" class="po-list" aria-label="Planos de la orden">
        <button v-for="v in views" :key="v.revisionId" type="button" :class="{ on: v.revisionId === shown?.revisionId }" :aria-pressed="v.revisionId === shown?.revisionId" @click="show(v)">
          <b>{{ v.code }} <i v-if="v.warn" class="pi pi-exclamation-triangle" aria-label="Con aviso"></i></b><span>{{ v.title }}</span><small>Rev. {{ v.label }}<template v-if="v.note">, {{ v.note }}</template></small>
        </button>
      </nav>
      <div class="po-pdf">
        <div v-if="shown && views.length < 2" class="po-one"><b>{{ shown.code }} Rev. {{ shown.label }}</b><span>{{ shown.title }}<template v-if="shown.note">, {{ shown.note }}</template></span></div>
        <Message v-if="shown?.warn" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">{{ shown.warn }}</Message>
        <Message v-if="error" severity="error" :closable="false"><span class="po-error">{{ error }}<Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="shown && show(shown)" /></span></Message>
        <VistaPdf whole :blob="blob" :loading="loading" empty="No se ha podido mostrar el plano." :title="shown ? `Plano ${shown.code} Rev. ${shown.label}` : 'Plano'" />
      </div>
    </div>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cerrar" severity="secondary" text @click="visible = false" />
        <Button label="Descargar PDF" icon="pi pi-download" severity="secondary" outlined :disabled="!blob || loading" @click="download" />
      </div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import { orderDrawingsApi, orderDrawingsMessage, type DrawingView } from "@/services/Fabricacion/orderDrawingsApi";
import { saveBlob } from "@/services/Fabricacion/technicalSheetsApi";
import VistaPdf from "./Pn_VistaPdf.vue";

/** Planos de una orden a pantalla casi completa. El PDF llega ya con la orden y la revisión impresas. */
const props = defineProps<{ orderId: number; orderCode: string; views: DrawingView[]; first: number | null }>();
const visible = defineModel<boolean>("visible", { required: true });
const shown = ref<DrawingView | null>(null);
const blob = ref<Blob | null>(null);
const loading = ref(false);
const error = ref("");
let turn = 0;
async function show(v: DrawingView) {
  const mine = ++turn;
  shown.value = v;
  blob.value = null;
  error.value = "";
  loading.value = true;
  try {
    const pdf = await orderDrawingsApi.pdf(props.orderId, v.revisionId);
    if (mine === turn) blob.value = pdf;
  } catch (e) {
    if (mine === turn) error.value = orderDrawingsMessage(e);
  } finally {
    if (mine === turn) loading.value = false;
  }
}
watch(visible, (open) => {
  const v = props.views.find((x) => x.revisionId === props.first) ?? props.views[0];
  if (open && v) void show(v); else { turn++; blob.value = null; }
});
function download() { saveBlob(blob.value!, `${props.orderCode} ${shown.value!.code} Rev ${shown.value!.label}`.replace(/[^\w. -]+/g, "_") + ".pdf"); }
</script>

<style scoped>
.po { display: grid; grid-template-columns: 260px minmax(0, 1fr); flex: 1 1 auto; min-height: 0; gap: 1.25rem; }
.po.single { grid-template-columns: minmax(0, 1fr); }
.po-list { display: flex; flex-direction: column; gap: 0.5rem; min-height: 0; overflow-y: auto; }
.po-list button { display: grid; flex: none; gap: 0.15rem; padding: 0.7rem 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.po-list button:hover { background: var(--p-surface-50); }
.po-list button.on { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.po-list b i { color: var(--p-orange-500); font-size: 0.85rem; }
.po-list small, .po-one span { color: var(--p-text-muted-color); }
.po-one { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 0.75rem; }
.po-pdf { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; min-height: 0; }
.po-pdf > .pdf { flex: 1 1 auto; height: auto; }
.po-error { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
@media (max-width: 960px) {
  .po { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(420px, 1fr); }
  .po.single { grid-template-rows: minmax(420px, 1fr); }
  .po-list { flex-direction: row; overflow: auto hidden; padding-bottom: 0.25rem; }
  .po-list button { width: 13rem; }
}
</style>
