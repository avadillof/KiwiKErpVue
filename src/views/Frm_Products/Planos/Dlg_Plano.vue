<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="drawing ? `Plano ${drawing.code}` : 'Plano'" :style="{ width: 'min(1500px, 97vw)', height: '94vh' }" :draggable="false">
    <div v-if="drawing" class="pv">
      <aside class="pv-side">
        <div class="pv-id"><b>{{ drawing.title }}</b><small>{{ drawing.categoryName }}</small></div>
        <Message v-if="shown && shown.status !== 'CURRENT'" :severity="shown.status === 'DRAFT' ? 'warn' : 'error'" :closable="false" :icon="shown.status === 'DRAFT' ? 'pi pi-pencil' : 'pi pi-ban'">
          {{ shown.status === "DRAFT" ? "Estás viendo un borrador sin publicar." : drawing.current ? `Esta revisión está obsoleta. La vigente es la Rev. ${drawing.current.label}.` : "Esta revisión está obsoleta y el plano no tiene ninguna vigente." }}
        </Message>
        <section>
          <h3>Revisiones</h3>
          <ol class="pv-revs">
            <li v-for="r in drawing.revisions" :key="r.id">
              <button type="button" :class="{ on: shownId === r.id }" :aria-pressed="shownId === r.id" @click="show(r)">
                <span class="pv-rev"><b>Rev. {{ r.label }}</b><Tag :value="STATUS[r.status].label" :severity="STATUS[r.status].severity" /></span>
                <span>{{ r.reason }}</span>
                <small>{{ r.publishedAt ? `Publicada el ${day(r.publishedAt)} por ${r.publishedBy}` : `Subida el ${day(r.createdAt)} por ${r.createdBy}` }}<br />{{ r.pages === 1 ? "1 página" : `${r.pages} páginas` }}, {{ fileSize(r.size) }}</small>
              </button>
            </li>
          </ol>
        </section>
        <section v-if="orders.length">
          <h3>{{ orders.length === 1 ? "1 orden de fabricación abierta" : `${orders.length} órdenes de fabricación abiertas` }}</h3>
          <ul v-if="orders.some((o) => o.code)" class="pv-orders"><li v-for="(o, i) in orders" :key="i"><b>{{ o.code }}</b><Tag :value="`Rev. ${o.label}`" :severity="o.current ? 'success' : 'warn'" /></li></ul>
          <small v-if="orders.some((o) => !o.current)">En ámbar, las que siguen con una revisión anterior. Se cambian desde la propia orden.</small>
        </section>
        <section>
          <h3>{{ drawing.products.length === 1 ? "Artículo" : `${drawing.products.length} artículos` }}</h3>
          <ul class="pv-products"><li v-for="p in drawing.products" :key="p.id"><b>{{ p.code }}</b><span>{{ p.description }}</span></li></ul>
        </section>
      </aside>
      <div class="pv-pdf">
        <Message v-if="error" severity="error" :closable="false"><span class="pv-error">{{ error }}<Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="shown && show(shown)" /></span></Message>
        <VistaPdf whole :blob="blob" :loading="loading" empty="No se ha podido mostrar el plano." :title="`Plano ${drawing.code} Rev. ${shown?.label ?? ''}`" />
      </div>
    </div>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cerrar" severity="secondary" text @click="visible = false" />
        <Button label="Descargar PDF" icon="pi pi-download" severity="secondary" outlined :disabled="!blob || loading" @click="download" />
        <Button v-if="canEdit" :label="drawing?.draft ? 'Corregir borrador' : 'Nueva revisión'" :icon="drawing?.draft ? 'pi pi-pencil' : 'pi pi-plus'" outlined @click="emit('revise')" />
        <Button v-if="canPublish && drawing?.draft" :label="`${shown?.status === 'DRAFT' ? 'Publicar' : 'Revisar y publicar'} Rev. ${drawing.draft.label}`" icon="pi pi-check" :disabled="loading" @click="publish" />
      </div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { day, saveBlob, STATUS } from "@/services/Fabricacion/technicalSheetsApi";
import { drawingMessage, drawingsApi, type Drawing, type DrawingOrder, type DrawingRevision } from "@/services/Productos/drawingsApi";
import { fileSize } from "@/services/Productos/fichaSections";
import VistaPdf from "@/views/Fabricacion/Pn_VistaPdf.vue";

/** Un plano con todas sus revisiones y su PDF. Abre la vigente; si no hay, la última. */
const props = defineProps<{ drawing: Drawing | null; canEdit: boolean; canPublish: boolean }>();
const emit = defineEmits<{ revise: []; publish: [] }>();
const visible = defineModel<boolean>("visible", { required: true });
const shownId = ref<number | null>(null);
const shown = computed(() => props.drawing?.revisions.find((r) => r.id === shownId.value) ?? null);
const blob = ref<Blob | null>(null);
const loading = ref(false);
const error = ref("");
let turn = 0;
async function show(r: DrawingRevision) {
  const mine = ++turn;
  shownId.value = r.id;
  blob.value = null;
  error.value = "";
  loading.value = true;
  try {
    const pdf = await drawingsApi.pdf(r.id);
    if (mine === turn) blob.value = new Blob([pdf], { type: "application/pdf" });
  } catch (e) {
    if (mine === turn) error.value = drawingMessage(e);
  } finally {
    if (mine === turn) loading.value = false;
  }
}
watch([visible, () => props.drawing], ([open]) => {
  const d = props.drawing, first = d?.current ?? d?.revisions[0];
  if (open && first) void show(first); else { turn++; blob.value = null; }
}, { immediate: true });
const orders = ref<DrawingOrder[]>([]);
watch([visible, () => props.drawing], async ([open, d]) => {
  orders.value = [];
  if (!open || !d) return;
  // Es un dato de apoyo: si falla, el plano se consulta igual.
  const found = await drawingsApi.orders(d.id).catch(() => []);
  if (props.drawing?.id === d.id) orders.value = found;
}, { immediate: true });
/** Primero se mira y luego se publica: si está abierta otra revisión, enseña el borrador. */
function publish() { if (shown.value?.status === "DRAFT") emit("publish"); else void show(props.drawing!.draft!); }
function download() {
  const s = shown.value!, mark = s.status === "CURRENT" ? "" : s.status === "DRAFT" ? " BORRADOR" : " OBSOLETO";
  saveBlob(blob.value!, `${props.drawing!.code} Rev ${s.label}${mark}`.replace(/[^\w. -]+/g, "_") + ".pdf");
}
</script>

<style scoped>
.pv { display: grid; grid-template-columns: 340px minmax(0, 1fr); flex: 1 1 auto; min-height: 0; gap: 1.25rem; }
.pv-side { display: flex; flex-direction: column; gap: 1.1rem; min-height: 0; overflow-y: auto; padding-right: 0.25rem; }
.pv-side h3 { margin: 0 0 0.6rem; font-size: 0.95rem; }
.pv-id { display: grid; gap: 0.2rem; }
.pv-id b { font-size: 1.05rem; overflow-wrap: anywhere; }
.pv-side small, .pv-products span { color: var(--p-text-muted-color); line-height: 1.45; }
.pv-revs { display: grid; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
.pv-revs button { display: grid; gap: 0.25rem; width: 100%; padding: 0.7rem 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.pv-revs button:hover { background: var(--p-surface-50); }
.pv-revs button.on { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.pv-rev { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.pv-products { display: grid; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
.pv-products li { display: grid; gap: 0.1rem; }
.pv-orders { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; max-height: 9rem; margin: 0 0 0.4rem; padding: 0; overflow-y: auto; list-style: none; }
.pv-orders li { display: inline-flex; align-items: center; gap: 0.4rem; }
.pv-pdf { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; min-height: 0; }
.pv-pdf > .pdf { flex: 1 1 auto; height: auto; }
.pv-error { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
@media (max-width: 960px) { .pv { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(460px, 1fr); } .pv-side { overflow: visible; } }
</style>
