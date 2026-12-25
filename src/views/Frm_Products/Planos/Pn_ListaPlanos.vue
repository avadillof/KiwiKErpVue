<template>
  <div class="lp">
    <div v-if="full || categoriesHere.length > 1" class="lp-filters">
      <IconField v-if="full" class="lp-search"><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por código, título o artículo" aria-label="Buscar planos" fluid /></IconField>
      <Select v-model="category" :options="categoriesHere" optionLabel="name" optionValue="id" showClear placeholder="Todas las categorías" aria-label="Categoría" class="lp-category" />
      <slot name="filters" />
    </div>
    <div :class="{ 'lp-shell': full }">
      <GenericDataTable class="lp-table" :localRows="rows" :showPaginator="full" :pageSize="25">
        <Column field="code" header="Plano" sortable style="min-width: 10rem"><template #body="{ data }"><button type="button" class="lp-link" @click="open(data as unknown as Drawing)">{{ data.code }}</button></template></Column>
        <Column field="title" header="Título" sortable style="min-width: 14rem" />
        <Column field="categoryName" header="Categoría" sortable style="min-width: 11rem" />
        <Column v-if="full" field="productText" header="Artículos" sortable style="min-width: 11rem"><template #body="{ data }"><span v-tooltip.top="data.products.length > 1 ? data.products.slice(0, 12).map((p: DrawingProduct) => p.code).join('\n') : undefined">{{ data.productText }}</span></template></Column>
        <Column field="currentLabel" header="Vigente" sortable style="min-width: 10rem"><template #body="{ data }"><template v-if="data.current"><b>Rev. {{ data.current.label }}</b> <small class="muted">{{ day(data.current.publishedAt) }}</small></template><span v-else class="muted">Ninguna</span></template></Column>
        <Column field="stateOrder" header="Situación" sortable style="min-width: 13rem"><template #body="{ data }"><span class="lp-tags"><Tag v-if="data.current" value="Vigente" severity="success" /><Tag v-else-if="!data.draft || data.revisions.length > 1" value="Sin vigente" severity="secondary" /><Tag v-if="data.draft" :value="`Rev. ${data.draft.label} en borrador`" severity="warn" /></span></template></Column>
        <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="openMenu($event, data as unknown as Drawing)" /></template></Column>
      </GenericDataTable>
    </div>

    <Menu ref="menu" :model="items" popup />
    <Plano v-model:visible="viewing" :drawing="chosen" :canEdit="canEdit" :canPublish="canPublish" @revise="revising = true" @publish="publish(chosen!)" />
    <DatosPlano v-model:visible="editing" :drawing="editingNew ? null : chosen" :categories="categories" :canPublish="canPublish" :product="product" :initialFile="initialFile" @saved="done" />
    <RevisionPlano v-model:visible="revising" :drawing="chosen" :canPublish="canPublish" @saved="done" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Select from "primevue/select";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { day, saveBlob } from "@/services/Fabricacion/technicalSheetsApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { drawingMessage, drawingsApi, type Drawing, type DrawingCategory, type DrawingProduct } from "@/services/Productos/drawingsApi";
import { useSecurityStore } from "@/stores/securityStore";
import DatosPlano from "./Dlg_DatosPlano.vue";
import Plano from "./Dlg_Plano.vue";
import RevisionPlano from "./Dlg_RevisionPlano.vue";

/** Tabla de planos con todas sus acciones. La usan la pantalla general (`full`) y el apartado del artículo. */
const props = defineProps<{ drawings: Drawing[]; categories: DrawingCategory[]; full?: boolean; state?: string; product?: DrawingProduct | null }>();
const emit = defineEmits<{ changed: [] }>();
const security = useSecurityStore();
const toast = useToast();
const confirm = useConfirm();
const canEdit = computed(() => security.hasPermission(PERM.DRAWINGS_EDIT));
const canPublish = computed(() => security.hasPermission(PERM.DRAWINGS_PUBLISH));

const search = ref("");
const category = ref<number | null>(null);
const categoriesHere = computed(() => props.categories.filter((c) => props.drawings.some((d) => d.categoryId === c.id)));
watch(categoriesHere, (list) => { if (category.value && !list.some((c) => c.id === category.value)) category.value = null; });
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const inState = (d: Drawing) => !props.state || props.state === "all" || (props.state === "current" ? !!d.current : props.state === "draft" ? !!d.draft : !d.current && !d.draft);
const rows = computed(() => props.drawings
  .filter((d) => inState(d) && (!category.value || d.categoryId === category.value) && plain(`${d.code} ${d.title} ${d.products.map((p) => `${p.code} ${p.description}`).join(" ")}`).includes(plain(search.value.trim())))
  .map((d) => ({ ...d, productText: d.products.length === 1 ? d.products[0].code : `${d.products.length} artículos`, currentLabel: d.current?.publishedAt ?? "", stateOrder: d.draft ? 0 : d.current ? 1 : 2 })));

const chosen = ref<Drawing | null>(null);
// Tras un cambio llega la lista nueva: lo que está abierto se refresca con ella.
watch(() => props.drawings, (list) => { if (chosen.value) chosen.value = list.find((d) => d.id === chosen.value!.id) ?? null; if (!chosen.value) viewing.value = false; });
const viewing = ref(false);
const editing = ref(false);
const editingNew = ref(false);
const revising = ref(false);
const initialFile = ref<File | null>(null);
const byId = (d: Drawing) => props.drawings.find((x) => x.id === d.id) ?? d;
function open(d: Drawing) { chosen.value = byId(d); viewing.value = true; }
function create(file: File | null = null) { chosen.value = null; editingNew.value = true; initialFile.value = file; editing.value = true; }
defineExpose({ create });

const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, row: Drawing) {
  const d = byId(row), main: MenuItem[] = [{ label: "Abrir el plano", icon: "pi pi-eye", command: () => open(d) }], danger: MenuItem[] = [];
  if (d.current) main.push({ label: `Descargar Rev. ${d.current.label}`, icon: "pi pi-download", command: () => void download(d) });
  if (canEdit.value) main.push(
    { label: d.draft ? "Corregir el borrador" : "Nueva revisión", icon: d.draft ? "pi pi-pencil" : "pi pi-plus", command: () => { chosen.value = d; revising.value = true; } },
    { label: "Datos, categoría y artículos", icon: "pi pi-sliders-h", command: () => { chosen.value = d; editingNew.value = false; editing.value = true; } });
  if (canPublish.value && d.draft) main.push({ label: `Publicar Rev. ${d.draft.label}`, icon: "pi pi-check", command: () => publish(d) });
  if (canEdit.value && d.draft) danger.push({ label: d.revisions.length > 1 ? "Descartar el borrador" : "Borrar el plano", icon: "pi pi-trash", command: () => discard(d) });
  if (canPublish.value && d.current) danger.push({ label: "Dejar de usar", icon: "pi pi-ban", command: () => retire(d) });
  items.value = danger.length ? [...main, { separator: true }, ...danger] : main;
  menu.value?.toggle(event);
}

function done(d: Drawing, published: boolean, warning: string) {
  toast.add({ severity: "success", summary: published ? "Plano publicado" : "Plano guardado", detail: d.code, life: 3500 });
  if (warning) toast.add({ severity: "warn", summary: d.code, detail: warning, life: 9000 });
  emit("changed");
}
async function act(action: () => Promise<unknown>, summary: string, detail: string) {
  try {
    await action();
    toast.add({ severity: "success", summary, detail, life: 3500 });
    viewing.value = false;
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha podido", detail: drawingMessage(e), life: 7000 });
  }
  emit("changed");
}
const uses = (d: Drawing) => (d.products.length === 1 ? `el artículo ${d.products[0].code}` : `sus ${d.products.length} artículos`);
const ask = (header: string, message: string, acceptLabel: string, danger: boolean, accept: () => void) => confirm.require({ header, message, icon: danger ? "pi pi-exclamation-triangle" : "pi pi-check-circle", acceptLabel, rejectLabel: "Cancelar", acceptProps: danger ? { severity: "danger" } : {}, rejectProps: { severity: "secondary", text: true }, accept });
async function publish(d: Drawing) {
  const orders = await affected(d);
  ask(`Publicar Rev. ${d.draft!.label}`, `El plano ${d.code} quedará vigente en ${uses(d)} y esta revisión ya no se podrá modificar.${d.current ? ` La Rev. ${d.current.label} pasará a obsoleta, pero podrás consultarla.` : ""}${orders}`, "Publicar", false, () => void act(() => drawingsApi.publish(d.id, d.draft!.version), "Plano publicado", `${d.code} Rev. ${d.draft!.label}`));
}
function discard(d: Drawing) {
  const only = d.revisions.length === 1;
  ask(only ? "Borrar el plano" : "Descartar el borrador", only ? `${d.code} no se ha publicado nunca. Se borra entero, con su PDF.` : `Se elimina el borrador Rev. ${d.draft!.label} de ${d.code}. Lo publicado sigue igual.`, only ? "Borrar" : "Descartar", true, () => void act(() => drawingsApi.discardDraft(d.id, d.draft!.version), only ? "Plano borrado" : "Borrador descartado", d.code));
}
async function retire(d: Drawing) {
  const orders = await affected(d);
  ask("Dejar de usar el plano", `${d.code} se queda sin revisión vigente en ${uses(d)}. No se borra nada: puedes recuperarlo publicando una revisión nueva.${orders}`, "Dejar de usar", true, () => void act(() => drawingsApi.retire(d.id), "Plano sin vigente", d.code));
}
/** Las órdenes abiertas no cambian solas: conviene saberlo antes de publicar. Si no se puede consultar, se publica igual. */
async function affected(d: Drawing) {
  const n = d.current ? (await drawingsApi.orders(d.id).catch(() => [])).length : 0;
  return n ? ` ${n === 1 ? "Hay 1 orden de fabricación abierta" : `Hay ${n} órdenes de fabricación abiertas`} con este plano: ${n === 1 ? "seguirá" : "seguirán"} con su revisión hasta que alguien la cambie desde la orden.` : "";
}
async function download(d: Drawing) {
  try { saveBlob(await drawingsApi.pdf(d.current!.id), `${d.code} Rev ${d.current!.label}`.replace(/[^\w. -]+/g, "_") + ".pdf"); }
  catch (e) { toast.add({ severity: "error", summary: "No se ha podido descargar", detail: drawingMessage(e), life: 6000 }); }
}
</script>

<style scoped>
.lp-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; padding-bottom: 0.85rem; }
.lp-search { flex: 1 1 260px; }
.lp-category { min-width: 14rem; }
.lp-shell { height: clamp(380px, calc(100dvh - 435px), 760px); }
.lp > div:not(.lp-shell) > .lp-table { height: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.lp-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.lp-link:hover { text-decoration: underline; }
.lp-tags { display: inline-flex; flex-wrap: wrap; gap: 0.4rem; }
.muted { color: var(--p-text-muted-color); }
</style>
