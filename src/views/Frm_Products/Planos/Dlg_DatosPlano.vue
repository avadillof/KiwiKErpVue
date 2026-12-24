<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="drawing ? `Datos de ${drawing.code}` : 'Nuevo plano'" :style="{ width: 'min(680px, 96vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving">
    <form id="pl-form" class="pl" @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <ArchivoPlano v-if="!drawing" v-model="file" @chosen="suggest" />
      <Message v-if="tried && !drawing && !file" severity="error" size="small" variant="simple">Elige el PDF del plano.</Message>
      <div class="pl-row">
        <FloatLabel variant="on"><InputText id="pl-code" v-model="code" :maxlength="60" fluid :invalid="tried && !code.trim()" /><label for="pl-code">Código del plano</label></FloatLabel>
        <FloatLabel v-if="!drawing" variant="on"><InputText id="pl-label" v-model="label" :maxlength="20" fluid :invalid="tried && !label.trim()" /><label for="pl-label">Revisión que lleva el plano</label></FloatLabel>
      </div>
      <FloatLabel variant="on"><InputText id="pl-title" v-model="title" :maxlength="200" fluid :invalid="tried && !title.trim()" /><label for="pl-title">Título</label></FloatLabel>
      <div>
        <FloatLabel variant="on"><Select v-model="categoryId" inputId="pl-category" :options="usable" optionLabel="name" optionValue="id" fluid :invalid="tried && !categoryId" /><label for="pl-category">Categoría</label></FloatLabel>
        <small v-if="!usable.length" class="pl-hint">No hay categorías activas. Créalas en Artículos y servicios, Planos, pestaña «Categorías».</small>
      </div>
      <div>
        <FloatLabel variant="on">
          <AutoComplete v-model="products" inputId="pl-products" multiple :suggestions="options" :optionLabel="productLabel" dataKey="id" forceSelection completeOnFocus :delay="250" fluid :invalid="tried && !products.length" @complete="search">
            <template #chip="{ value }">{{ value.code }}</template>
            <template #option="{ option }"><div class="pl-opt"><b>{{ option.code }}</b><span>{{ option.description }}</span></div></template>
            <template #empty>No hay artículos con ese texto.</template>
          </AutoComplete>
          <label for="pl-products">Artículos que usan este plano</label>
        </FloatLabel>
        <small class="pl-hint">Un plano puede servir para varios artículos. Al publicar otra revisión cambia en todos.</small>
      </div>
      <label v-if="!drawing && canPublish" class="pl-check"><ToggleSwitch v-model="publishNow" inputId="pl-now" /><span><b>Publicar al guardar</b><small>Queda vigente desde ahora. Si no, se guarda como borrador.</small></span></label>
    </form>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" />
        <Button :label="drawing ? 'Guardar' : publishNow && canPublish ? 'Guardar y publicar' : 'Guardar borrador'" icon="pi pi-check" type="submit" form="pl-form" :loading="saving" />
      </div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AutoComplete from "primevue/autocomplete";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import ToggleSwitch from "primevue/toggleswitch";
import { fromFileName } from "@/services/Productos/drawingRules";
import { drawingMessage, drawingsApi, type Drawing, type DrawingCategory, type DrawingProduct } from "@/services/Productos/drawingsApi";
import ArchivoPlano from "./Sel_ArchivoPlano.vue";

/** Alta de un plano con su primera revisión, o sus datos generales (que no necesitan revisión nueva). */
const props = defineProps<{ drawing: Drawing | null; categories: DrawingCategory[]; canPublish: boolean; product?: DrawingProduct | null; initialFile?: File | null }>();
const emit = defineEmits<{ saved: [drawing: Drawing, published: boolean, warning: string] }>();
const visible = defineModel<boolean>("visible", { required: true });

const file = ref<File | null>(null);
const code = ref("");
const label = ref("");
const title = ref("");
const categoryId = ref<number | null>(null);
const products = ref<DrawingProduct[]>([]);
const publishNow = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const usable = computed(() => props.categories.filter((c) => c.active || c.id === props.drawing?.categoryId));
watch(visible, (open) => {
  if (!open) return;
  const d = props.drawing;
  file.value = null;
  code.value = d?.code ?? "";
  label.value = "";
  title.value = d?.title ?? "";
  categoryId.value = d?.categoryId ?? (usable.value.length === 1 ? usable.value[0].id : null);
  products.value = d ? [...d.products] : props.product ? [props.product] : [];
  publishNow.value = false;
  tried.value = false;
  error.value = "";
  if (!d && props.initialFile) { file.value = props.initialFile; suggest(props.initialFile); }
});
function suggest(chosen: File) {
  const found = fromFileName(chosen.name);
  if (!code.value.trim()) code.value = found.code;
  if (!label.value.trim()) label.value = found.label;
}

const productLabel = (p: DrawingProduct) => `${p.code} — ${p.description}`;
const options = ref<DrawingProduct[]>([]);
let last = 0;
async function search(event: { query: string }) {
  const mine = ++last;
  try {
    const found = await drawingsApi.products(event.query ?? "");
    if (mine === last) options.value = found.filter((p) => !products.value.some((x) => x.id === p.id));
  } catch (e) {
    if (mine === last) { options.value = []; error.value = drawingMessage(e); }
  }
}

async function save() {
  tried.value = true;
  if (!code.value.trim() || !title.value.trim() || !categoryId.value || !products.value.length || (!props.drawing && (!file.value || !label.value.trim()))) return;
  saving.value = true;
  error.value = "";
  const header = { code: code.value.trim(), title: title.value.trim(), categoryId: categoryId.value, productIds: products.value.map((p) => p.id) };
  try {
    let saved = props.drawing ? await drawingsApi.update(props.drawing.id, header) : await drawingsApi.create(header, label.value.trim(), file.value!);
    const same = saved.sameFile?.length ? `Ese mismo PDF ya está en ${saved.sameFile.join(", ")}.` : "";
    let published = false, warning = same;
    if (!props.drawing && publishNow.value && props.canPublish) {
      // El plano ya está guardado: si no se puede publicar, se dice y queda en borrador.
      try { saved = await drawingsApi.publish(saved.id, saved.draft!.version); published = true; } catch (e) { warning = `Ha quedado en borrador: ${drawingMessage(e)}`; }
    }
    visible.value = false;
    emit("saved", saved, published, warning);
  } catch (e) {
    error.value = drawingMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.pl { display: flex; flex-direction: column; gap: 1.15rem; padding-top: 0.35rem; }
.pl-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; }
.pl-hint { display: block; margin-top: 0.4rem; color: var(--p-text-muted-color); }
.pl-opt { display: grid; grid-template-columns: auto 1fr; gap: 0.6rem; }
.pl-opt span { color: var(--p-text-muted-color); }
.pl-check { display: flex; align-items: flex-start; gap: 0.75rem; }
.pl-check span { display: grid; gap: 0.15rem; }
.pl-check small { color: var(--p-text-muted-color); }
</style>
