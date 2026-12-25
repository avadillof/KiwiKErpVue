<template>
  <div class="pof">
    <Skeleton v-if="loading && !data" height="8rem" />
    <Message v-else-if="error" severity="error" :closable="false"><span class="pof-line">{{ error }}<Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="load" /></span></Message>
    <template v-else-if="data">
      <Message v-if="outdated.length" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">
        <span class="pof-line"><span>{{ outdated.length === 1 ? `Se ha publicado la Rev. ${outdated[0].newer!.label} de ${outdated[0].code} después de fijar los planos de esta orden.` : `${outdated.length} planos tienen una revisión publicada después de fijar los de esta orden.` }} La orden no cambia sola.</span>
          <Button v-if="editable" label="Revisar y actualizar" icon="pi pi-sync" size="small" severity="warn" outlined @click="openUpdate(null)" /></span>
      </Message>
      <Message v-if="data.items.length && data.missing.length && editable" severity="info" :closable="false" icon="pi pi-info-circle">
        <span class="pof-line"><span>{{ data.missing.length === 1 ? `El artículo tiene además el plano ${data.missing[0].code}, que esta orden no lleva.` : `El artículo tiene además ${data.missing.length} planos vigentes que esta orden no lleva.` }}</span>
          <Button label="Añadir" icon="pi pi-plus" size="small" text @click="openUpdate('missing')" /></span>
      </Message>
      <GenericDataTable v-if="data.items.length" class="pof-table" :localRows="data.items" :showPaginator="false">
        <Column field="code" header="Plano" sortable style="min-width: 9rem"><template #body="{ data: d }"><button type="button" class="pof-link" @click="view(d.revisionId)">{{ d.code }}</button></template></Column>
        <Column field="title" header="Título" sortable style="min-width: 13rem" />
        <Column field="categoryName" header="Categoría" sortable style="min-width: 11rem" />
        <Column field="label" header="Revisión de la orden" sortable style="min-width: 14rem"><template #body="{ data: d }"><b>Rev. {{ d.label }}</b><small class="pof-muted">{{ d.reason ? `Cambiada el ${day(d.addedAt)} por ${d.addedBy}: ${d.reason}` : `Fijada al confirmar, ${day(d.addedAt)}` }}</small></template></Column>
        <Column field="state" header="Situación" sortable style="min-width: 11rem"><template #body="{ data: d }"><Tag v-if="d.state === 'NEWER'" severity="warn" :value="`Hay una Rev. ${d.newer.label}`" /><Tag v-else-if="d.state === 'RETIRED'" severity="danger" value="Ya no se usa" /><Tag v-else severity="success" value="Al día" /></template></Column>
        <Column field="workshop" header="Taller" sortable style="min-width: 6rem"><template #body="{ data: d }"><i v-if="d.workshop" v-tooltip.top="'El operario lo ve en su orden de trabajo'" class="pi pi-eye" aria-label="Se ve en el taller"></i><span v-else class="pof-muted">No</span></template></Column>
        <Column header="" style="width: 4rem"><template #body="{ data: d }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${d.code}`" @click="openMenu($event, d as unknown as OrderDrawing)" /></template></Column>
      </GenericDataTable>
      <div v-else class="pof-empty"><i class="pi pi-compass" aria-hidden="true"></i><b>Esta orden no lleva planos</b>
        <p v-if="data.missing.length">El artículo tiene ahora {{ data.missing.length === 1 ? "1 plano vigente" : `${data.missing.length} planos vigentes` }}, pero no se fijaron al confirmar.</p>
        <p v-else>Al confirmar una orden se fijan los planos vigentes de su artículo.</p>
        <Button v-if="editable && data.missing.length" label="Añadir los planos vigentes" icon="pi pi-plus" outlined @click="openUpdate(null)" />
      </div>
      <Menu ref="menu" :model="items" popup />
      <DlgActualizar v-if="editable" v-model:visible="updating" :orderId="orderId" :orderCode="data.orderCode" :data="data" :only="only" @saved="saved" @view="view" />
      <DlgPlano v-model:visible="viewing" :orderId="orderId" :orderCode="data.orderCode" :views="views" :first="first" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { orderDrawingsApi, orderDrawingsMessage, viewOf, type DrawingView, type OrderDrawing, type OrderDrawings } from "@/services/Fabricacion/orderDrawingsApi";
import { day, saveBlob } from "@/services/Fabricacion/technicalSheetsApi";
import DlgActualizar from "./Dlg_ActualizarPlanosOF.vue";
import DlgPlano from "./Dlg_PlanoOF.vue";

/** Planos fijados en una orden: con qué revisión se fabrica cada uno y qué ha cambiado desde entonces. */
const props = defineProps<{ orderId: number; readOnly?: boolean }>();
const emit = defineEmits<{ count: [value: number] }>();
const toast = useToast();
const data = ref<OrderDrawings | null>(null);
const loading = ref(false);
const error = ref("");
const editable = computed(() => !props.readOnly && !!data.value?.canUpdate);
const outdated = computed(() => (data.value?.items ?? []).filter((d) => d.newer));
let turn = 0;
async function load() {
  const mine = ++turn;
  loading.value = true;
  error.value = "";
  try {
    const found = await orderDrawingsApi.list(props.orderId);
    if (mine === turn) data.value = found;
  } catch (e) {
    if (mine === turn) error.value = orderDrawingsMessage(e);
  } finally {
    if (mine === turn) loading.value = false;
  }
}
watch(() => props.orderId, () => { data.value = null; void load(); }, { immediate: true });
watch(data, (d) => emit("count", d?.items.length ?? 0));

const viewing = ref(false);
const views = ref<DrawingView[]>([]);
const first = ref<number | null>(null);
/** Abre los de la orden. Una revisión nueva o sustituida se abre sola, para no confundirla con las que se usan. */
function view(revisionId: number) {
  const all = data.value!.items, used = all.find((d) => d.revisionId === revisionId);
  if (used) views.value = all.map(viewOf);
  else {
    const old = all.find((d) => d.previous.some((p) => p.revisionId === revisionId)), next = [...all, ...data.value!.missing].find((d) => d.newer?.revisionId === revisionId);
    if (old) views.value = [{ revisionId, code: old.code, title: old.title, label: old.previous.find((p) => p.revisionId === revisionId)!.label, warn: `Esta revisión se sustituyó. La orden usa la Rev. ${old.label}.` }];
    else if (next) views.value = [{ revisionId, code: next.code, title: next.title, label: next.newer!.label, warn: "Es la revisión vigente, pero todavía no se ha aplicado a esta orden." }];
    else return;
  }
  first.value = revisionId;
  viewing.value = true;
}

const updating = ref(false);
const only = ref<number | "missing" | null>(null);
function openUpdate(what: number | "missing" | null) { only.value = what; updating.value = true; }
function saved(next: OrderDrawings, count: number) {
  data.value = next;
  toast.add({ severity: "success", summary: count === 1 ? "Plano actualizado" : `${count} planos actualizados`, detail: next.orderCode, life: 3500 });
}

const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, d: OrderDrawing) {
  items.value = [
    { label: "Abrir el plano", icon: "pi pi-eye", command: () => view(d.revisionId) },
    { label: "Descargar", icon: "pi pi-download", command: () => void download(d) },
    ...(d.newer ? [{ label: `Ver la Rev. ${d.newer.label}`, icon: "pi pi-search", command: () => view(d.newer!.revisionId) }] : []),
    ...(d.newer && editable.value ? [{ label: `Pasar a la Rev. ${d.newer.label}`, icon: "pi pi-sync", command: () => openUpdate(d.drawingId) }] : []),
    ...(d.previous.length ? [{ separator: true }, ...d.previous.map((p) => ({ label: `Rev. ${p.label}, usada hasta el ${day(p.replacedAt)}`, icon: "pi pi-history", command: () => view(p.revisionId) }))] : []),
  ];
  menu.value?.toggle(event);
}
async function download(d: OrderDrawing) {
  try { saveBlob(await orderDrawingsApi.pdf(props.orderId, d.revisionId), `${data.value!.orderCode} ${d.code} Rev ${d.label}`.replace(/[^\w. -]+/g, "_") + ".pdf"); }
  catch (e) { toast.add({ severity: "error", summary: "No se ha podido descargar", detail: orderDrawingsMessage(e), life: 6000 }); }
}
</script>

<style scoped>
.pof { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.85rem; }
.pof-line { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; }
.pof :deep(.p-message-text) { flex: 1 1 auto; }
.pof-table { height: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.pof-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.pof-link:hover { text-decoration: underline; }
.pof-muted { color: var(--p-text-muted-color); }
small.pof-muted { display: block; }
.pof-empty { display: grid; justify-items: center; gap: 0.4rem; padding: 2rem 1rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; text-align: center; }
.pof-empty > i { color: var(--p-primary-color); font-size: 1.8rem; }
.pof-empty p { max-width: 52ch; margin: 0 0 0.4rem; color: var(--p-text-muted-color); }
</style>
