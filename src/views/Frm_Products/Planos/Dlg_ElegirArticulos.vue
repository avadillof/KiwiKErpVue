<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" header="Elegir artículos" :style="{ width: 'min(1240px, 97vw)', height: '90vh' }" :draggable="false">
    <div class="ea">
      <section class="ea-find" aria-label="Buscar artículos">
        <div class="ea-filters">
          <IconField class="ea-search"><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Código o palabras de la descripción" aria-label="Buscar por código o descripción" autofocus fluid /></IconField>
          <Select v-model="classId" :options="filters.classes" optionLabel="name" optionValue="id" filter showClear placeholder="Todas las clases" aria-label="Clase de producto" />
          <Select v-if="filters.families.length" v-model="familyId" :options="filters.families" optionLabel="name" optionValue="id" filter showClear placeholder="Todas las familias" aria-label="Familia" />
          <Button label="Pegar códigos" icon="pi pi-clipboard" severity="secondary" outlined :aria-expanded="pasting" @click="pasting = !pasting" />
        </div>
        <form v-if="pasting" class="ea-paste" @submit.prevent="addPasted">
          <label for="ea-codes">Pega los códigos desde Excel, separados por comas o en líneas distintas</label>
          <Textarea id="ea-codes" v-model="pasted" rows="4" fluid />
          <Message v-if="missing.length" severity="warn" :closable="false">No existen: {{ missing.slice(0, 15).join(", ") }}{{ missing.length > 15 ? ` y ${missing.length - 15} más` : "" }}</Message>
          <div><Button label="Añadir a los elegidos" icon="pi pi-plus" size="small" type="submit" :disabled="!codes.length" :loading="adding" /><Button label="Cerrar" size="small" severity="secondary" text type="button" @click="pasting = false" /></div>
        </form>
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
        <div class="ea-bar">
          <span aria-live="polite">{{ note }}</span>
          <Button v-if="total && total <= MAX && !allHere" :label="total === 1 ? 'Marcar este' : filtered ? `Marcar los ${num(total)} resultados` : `Marcar los ${num(total)} artículos`" icon="pi pi-check-square" size="small" text :loading="marking" @click="markAll" />
          <small v-else-if="total > MAX">Acota la búsqueda para marcarlos todos de una vez</small>
        </div>
        <div class="ea-table">
          <GenericDataTable ref="table" endpoint="WebProductDrawings/products" :params="params" :requestConfig="requestConfig" showPaginator :pageSize="50" @data-loaded="onLoaded" @load-error="error = 'No se han podido cargar los artículos. Vuelve a intentarlo.'">
            <Column header="" style="width: 3.5rem"><template #body="{ data }"><Checkbox binary :modelValue="chosen.has(data.id)" :inputId="`ea-${data.id}`" :aria-label="`Elegir ${data.code}`" @update:modelValue="toggle(data as DrawingProduct)" /></template></Column>
            <Column field="code" header="Artículo" sortable style="min-width: 11rem"><template #body="{ data }"><label class="ea-cell" :for="`ea-${data.id}`"><b>{{ data.code }}</b></label></template></Column>
            <Column field="description" header="Descripción" sortable style="min-width: 16rem"><template #body="{ data }"><label class="ea-cell" :for="`ea-${data.id}`">{{ data.description }}</label></template></Column>
          </GenericDataTable>
        </div>
      </section>

      <aside class="ea-chosen" aria-label="Artículos elegidos">
        <header><h3>Elegidos</h3><Tag :value="num(chosen.size)" :severity="chosen.size ? 'success' : 'secondary'" /><Button v-if="chosen.size" label="Quitar todos" size="small" severity="secondary" text @click="chosen = new Map()" /></header>
        <IconField v-if="chosen.size > 8"><InputIcon class="pi pi-filter" /><InputText v-model="within" placeholder="Buscar entre los elegidos" aria-label="Buscar entre los elegidos" fluid size="small" /></IconField>
        <div v-if="!chosen.size" class="ea-empty"><i class="pi pi-list-check" aria-hidden="true"></i><p>Marca artículos en la lista y aparecerán aquí.</p></div>
        <p v-else-if="!listed.length" class="ea-muted">Ninguno de los elegidos coincide.</p>
        <VirtualScroller v-else :items="listed" :itemSize="52" class="ea-list">
          <template #item="{ item }"><div class="ea-item"><span><b>{{ item.code }}</b><small>{{ item.description }}</small></span><Button icon="pi pi-times" text rounded size="small" severity="secondary" :aria-label="`Quitar ${item.code}`" @click="toggle(item)" /></div></template>
        </VirtualScroller>
      </aside>
    </div>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cancelar" severity="secondary" text @click="visible = false" />
        <Button :label="chosen.size === 1 ? 'Usar 1 artículo' : `Usar ${num(chosen.size)} artículos`" icon="pi pi-check" :disabled="!chosen.size || chosen.size > MAX" @click="accept" />
      </div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import VirtualScroller from "primevue/virtualscroller";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { pastedCodes } from "@/services/Productos/drawingRules";
import { drawingMessage, drawingsApi, MAX_PRODUCTS as MAX, type DrawingProduct, type ProductFilters } from "@/services/Productos/drawingsApi";
import { useAuthStore } from "@/stores/authStore";

/** Elegir muchos artículos: buscar y acotar, marcar en bloque o pegar códigos. Nada cambia fuera hasta aceptar. */
const visible = defineModel<boolean>("visible", { required: true });
const products = defineModel<DrawingProduct[]>({ required: true });
const auth = useAuthStore();
const requestConfig = () => auth.portalRequestConfig();

const chosen = shallowRef(new Map<number, DrawingProduct>());
const search = ref("");
const applied = ref("");
const classId = ref<number | null>(null);
const familyId = ref<number | null>(null);
const filters = ref<ProductFilters>({ classes: [], families: [] });
const total = ref(0);
const error = ref("");
const table = ref<InstanceType<typeof GenericDataTable>>();
const num = (n: number) => n.toLocaleString("es-ES");
const params = computed(() => ({ ...(applied.value ? { search: applied.value } : {}), ...(classId.value ? { classId: classId.value } : {}), ...(familyId.value ? { familyId: familyId.value } : {}) }));
const filtered = computed(() => Object.keys(params.value).length > 0);
/** Lo último que ha llegado, para no ofrecer marcar lo que ya está marcado. */
const page = shallowRef<DrawingProduct[]>([]);
const allHere = computed(() => page.value.length === total.value && page.value.every((p) => chosen.value.has(p.id)));
const note = computed(() => (total.value ? `${num(total.value)} ${total.value === 1 ? "artículo" : "artículos"}` : ""));
function onLoaded(rows: DrawingProduct[], count: number) { page.value = rows; total.value = count; error.value = ""; }

let timer: ReturnType<typeof setTimeout> | undefined;
watch(search, () => { clearTimeout(timer); timer = setTimeout(() => { applied.value = search.value.trim(); }, 300); });
onBeforeUnmount(() => clearTimeout(timer));
watch(params, async () => { await nextTick(); void table.value?.refreshFromStart(); });

watch(visible, async (open) => {
  if (!open) return;
  chosen.value = new Map(products.value.map((p) => [p.id, p]));
  search.value = applied.value = within.value = pasted.value = error.value = "";
  classId.value = familyId.value = null;
  missing.value = [];
  pasting.value = false;
  try { filters.value = await drawingsApi.productFilters(); } catch (e) { error.value = drawingMessage(e); }
});

function add(list: DrawingProduct[]) { const next = new Map(chosen.value); for (const p of list) next.set(p.id, p); chosen.value = next; }
function toggle(p: DrawingProduct) { const next = new Map(chosen.value); if (!next.delete(p.id)) next.set(p.id, { id: p.id, code: p.code, description: p.description }); chosen.value = next; }
const marking = ref(false);
async function markAll() {
  marking.value = true;
  error.value = "";
  try { add((await drawingsApi.products({ ...params.value, size: MAX })).content); } catch (e) { error.value = drawingMessage(e); } finally { marking.value = false; }
}

const pasting = ref(false);
const pasted = ref("");
const adding = ref(false);
const missing = ref<string[]>([]);
const codes = computed(() => pastedCodes(pasted.value));
async function addPasted() {
  adding.value = true;
  error.value = "";
  try {
    const found = await drawingsApi.productsByCode(codes.value);
    add(found.found);
    missing.value = found.missing;
    // Quedan solo los que no existen, para corregirlos.
    pasted.value = found.missing.join("\n");
    if (!found.missing.length) pasting.value = false;
  } catch (e) {
    error.value = drawingMessage(e);
  } finally {
    adding.value = false;
  }
}

const within = ref("");
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const listed = computed(() => {
  const text = chosen.value.size > 8 ? plain(within.value.trim()) : "";
  return [...chosen.value.values()].filter((p) => plain(`${p.code} ${p.description}`).includes(text)).sort((a, b) => a.code.localeCompare(b.code, "es", { numeric: true }));
});
function accept() { products.value = [...chosen.value.values()].sort((a, b) => a.code.localeCompare(b.code, "es", { numeric: true })); visible.value = false; }
</script>

<style scoped>
.ea { display: grid; grid-template-columns: minmax(0, 1fr) 330px; flex: 1 1 auto; gap: 1.25rem; min-height: 0; }
.ea-find { display: flex; flex-direction: column; gap: 0.8rem; min-width: 0; min-height: 0; }
.ea-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.ea-search { flex: 2 1 260px; }
.ea-filters > .p-select { flex: 1 1 170px; min-width: 0; }
.ea-paste { display: grid; gap: 0.6rem; padding: 0.85rem 1rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-surface-50); }
.ea-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; min-height: 2.1rem; color: var(--p-text-muted-color); }
.ea-table { flex: 1 1 0; min-height: 260px; }
.ea-cell { display: block; cursor: pointer; }
.ea-chosen { display: flex; flex-direction: column; gap: 0.75rem; min-height: 0; padding: 0.9rem 1rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.ea-chosen header { display: flex; align-items: center; gap: 0.6rem; min-height: 2.1rem; }
.ea-chosen header > button { margin-left: auto; }
.ea-chosen h3 { margin: 0; font-size: 1rem; }
.ea-list { flex: 1 1 0; min-height: 0; height: auto; }
.ea-item { display: flex; align-items: center; gap: 0.5rem; height: 52px; border-bottom: 1px solid var(--p-content-border-color); }
.ea-item span { display: grid; flex: 1; min-width: 0; }
.ea-item b, .ea-item small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ea-item small, .ea-muted { color: var(--p-text-muted-color); }
.ea-muted { margin: 0; }
.ea-empty { display: grid; flex: 1; place-content: center; justify-items: center; gap: 0.5rem; color: var(--p-text-muted-color); text-align: center; }
.ea-empty i { color: var(--p-primary-color); font-size: 1.8rem; }
.ea-empty p { max-width: 24ch; margin: 0; }
@media (max-width: 900px) { .ea { grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; flex: none; } .ea-table { flex: none; height: 26rem; } .ea-list { flex: none; height: 16rem; } }
</style>
