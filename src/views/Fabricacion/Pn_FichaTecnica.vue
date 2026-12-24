<template>
  <Message v-if="!productId" severity="info" :closable="false" icon="pi pi-info-circle">Guarda primero el producto para poder crear su ficha técnica.</Message>
  <Skeleton v-else-if="loading && !sheet" height="7rem" />
  <Message v-else-if="error" severity="error" :closable="false"><span class="pt-row">{{ error }}<Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="load" /></span></Message>
  <div v-else-if="sheet" class="pt">
    <Message v-if="sheet.changes.length" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">
      <b>La ficha vigente ya no coincide con el artículo</b>
      <ul class="pt-changes"><li v-for="c in sheet.changes" :key="c">{{ c }}</li></ul>
    </Message>
    <GenericDataTable v-if="sheet.revisions.length" :localRows="sheet.revisions" :showPaginator="false">
      <Column header="Revisión" style="width: 8rem"><template #body="{ data }"><b>{{ rev(data.number) }}</b></template></Column>
      <Column header="Estado" style="width: 8rem"><template #body="{ data }"><Tag :value="STATUS[data.status as SheetStatus].label" :severity="STATUS[data.status as SheetStatus].severity" /></template></Column>
      <Column field="reason" header="Motivo" style="min-width: 14rem" />
      <Column header="Publicada" style="min-width: 11rem"><template #body="{ data }">{{ data.publishedAt ? `${day(data.publishedAt)}, ${data.publishedBy}` : "Sin publicar" }}</template></Column>
      <Column field="templateName" header="Plantilla" style="min-width: 11rem" />
    </GenericDataTable>
    <div v-else class="pt-empty"><i class="pi pi-file-pdf" aria-hidden="true"></i><b>Sin ficha técnica</b><p>{{ canEdit ? "Se crea con la plantilla de su clase y las características ya guardadas del artículo." : "Este artículo todavía no tiene ficha técnica." }}</p></div>
    <div class="pt-row">
      <Button v-if="sheet.revisions.length || canEdit" :label="sheet.revisions.length ? 'Abrir la ficha técnica' : 'Crear la ficha técnica'" icon="pi pi-file-pdf" @click="visible = true" />
      <small>Usa los datos guardados del artículo. Si has cambiado algo, guárdalo antes.</small>
    </div>
    <FichaArticulo v-model:visible="visible" :productId="productId" @changed="load" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import { day, rev, sheetMessage, sheetsApi, STATUS, type ProductSheet, type SheetStatus } from "@/services/Fabricacion/technicalSheetsApi";
import FichaArticulo from "./Dlg_FichaArticulo.vue";

/** Sección «Ficha técnica» del formulario del artículo: resumen y acceso. La gestión está en el diálogo. */
const props = defineProps<{ productId: number | null }>();
/** Resumen para el menú de secciones. */
const emit = defineEmits<{ state: [value: { status: string; warn: boolean }] }>();
const canEdit = computed(() => useSecurityStore().hasPermission(PERM.TECHNICAL_SHEETS_EDIT));
const sheet = ref<ProductSheet | null>(null);
const loading = ref(false);
const error = ref("");
const visible = ref(false);

function summary(s: ProductSheet) {
  const draft = s.draft ? `${rev(s.draft.number)} en borrador` : "";
  if (s.changes.length) return { status: draft || "Desactualizada", warn: true };
  return { status: draft || (s.current ? `${rev(s.current.number)} vigente` : "Sin ficha"), warn: false };
}
async function load() {
  const id = props.productId;
  if (!id) return;
  loading.value = true;
  error.value = "";
  try {
    const data = await sheetsApi.product(id);
    if (id !== props.productId) return;
    sheet.value = data;
    emit("state", summary(data));
  } catch (e) {
    if (id === props.productId) { error.value = sheetMessage(e); emit("state", { status: "No disponible", warn: false }); }
  } finally {
    if (id === props.productId) loading.value = false;
  }
}
watch(() => props.productId, (id) => { sheet.value = null; error.value = ""; emit("state", { status: id ? "" : "Sin ficha", warn: false }); void load(); }, { immediate: true });
</script>

<style scoped>
.pt { display: flex; flex-direction: column; gap: 1rem; }
.pt :deep(.table-container) { height: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.pt-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; }
.pt-row small { color: var(--p-text-muted-color); }
.pt-changes { margin: 0.35rem 0 0; padding-left: 1.1rem; font-weight: 400; }
.pt-empty { display: grid; justify-items: center; gap: 0.4rem; padding: 2rem 1rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; text-align: center; }
.pt-empty i { color: var(--p-primary-color); font-size: 1.8rem; }
.pt-empty p { margin: 0; color: var(--p-text-muted-color); }
</style>
