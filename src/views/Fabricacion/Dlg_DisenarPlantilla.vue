<template>
  <Dialog :visible="visible" modal class="kiwik-dialog" :header="template ? `${template.name} (${template.code})` : 'Plantilla'" :style="{ width: '98vw', height: '96vh' }" :draggable="false" :closable="!busy" :closeOnEscape="false" @update:visible="close">
    <div class="tp">
      <div class="tp-bar">
        <Select v-model="revisionId" :options="revisionOptions" optionLabel="label" optionValue="value" size="small" aria-label="Revisión de la plantilla" :disabled="busy || dirty" />
        <span v-if="revision" class="tp-why">{{ revision.reason }}</span>
        <div class="tp-tabs">
          <SelectButton v-model="view" :options="VIEWS" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-label="Diseño o vista previa" />
        </div>
      </div>
      <Message v-if="revision && !editable" severity="info" :closable="false" icon="pi pi-lock">
        {{ revision.status === "DRAFT" ? "Puedes ver este borrador, pero no tienes permiso para modificarlo." : "Una revisión publicada no se modifica." + (canEdit ? " Para cambiar el diseño, crea una revisión nueva desde el menú de la plantilla." : "") }}
      </Message>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Skeleton v-if="loading" class="flex-1" height="100%" />
      <template v-else-if="design">
        <PlantillaWord v-if="isWord(design)" v-show="view === 'design'" v-model="design" :catalogue="catalogue" :readonly="!editable" :revisionId="revisionId!" :classId="template?.classId ?? null" :changed="dirty" />
        <DisenadorFicha v-else v-show="view === 'design'" ref="designer" :key="revisionId ?? 0" v-model="design" :catalogue="catalogue" :readonly="!editable" />
        <div v-if="view === 'preview'" class="tp-preview">
          <div class="tp-product">
            <label for="tp-article">Artículo de ejemplo</label>
            <ArticuloFicha v-model="article" inputId="tp-article" />
            <p>{{ sheetsApi.certificate ? "Sale con los datos de su último certificado. Sin ninguno, las tablas van vacías. No se guarda nada." : "La vista previa es el PDF real, con los datos actuales del artículo. No se guarda nada." }}</p>
            <Button v-if="article" label="Actualizar" icon="pi pi-refresh" size="small" severity="secondary" outlined :loading="previewing" @click="runPreview" />
          </div>
          <VistaPdf :blob="blob" :issues="issues" :loading="previewing" :linkable="!isWord(design)" :empty="sheetsApi.certificate ? 'Elige un artículo. Si ya tiene algún certificado, se enseña con sus datos.' : 'Elige un artículo para ver cómo queda la ficha con sus datos.'" @locate="locate" />
        </div>
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button :label="editable ? 'Cancelar' : 'Cerrar'" severity="secondary" text :disabled="busy" @click="close()" />
          <Button v-if="editable" label="Guardar borrador" icon="pi pi-save" severity="secondary" outlined :loading="busy" @click="save(false)" />
          <Button v-if="revision?.status === 'DRAFT' && canPublish" label="Publicar" icon="pi pi-check" :loading="busy" @click="askPublish" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { isWord, type SheetDefinition, type SheetFields } from "@/libs/sheets/sheetDesign";
import { pdfBlob, rev, sheetMessage, useSheetsApi, STATUS, type ProductOption, type SheetIssue, type SheetTemplate } from "@/services/Fabricacion/technicalSheetsApi";
import DisenadorFicha from "./Pn_DisenadorFicha.vue";
import PlantillaWord from "./Pn_PlantillaWord.vue";
import ArticuloFicha from "./Sel_ArticuloFicha.vue";
import VistaPdf from "./Pn_VistaPdf.vue";

const sheetsApi = useSheetsApi();
const props = defineProps<{ template: SheetTemplate | null; canEdit: boolean; canPublish: boolean }>();
const emit = defineEmits<{ saved: [] }>();
const visible = defineModel<boolean>("visible", { required: true });
const toast = useToast();
const confirm = useConfirm();
const VIEWS = computed(() => [{ label: isWord(design.value) ? "Word y campos" : "Diseño", value: "design" }, { label: "Vista previa", value: "preview" }]);

const view = ref<"design" | "preview">("design");
const revisionId = ref<number | null>(null);
const design = ref<SheetDefinition | null>(null);
const stored = ref("");
const catalogue = ref<SheetFields>({ fields: {}, attributes: [] });
const loading = ref(false);
const busy = ref(false);
const error = ref("");
const designer = ref<InstanceType<typeof DisenadorFicha>>();
const revision = computed(() => props.template?.revisions.find((r) => r.id === revisionId.value) ?? null);
const revisionOptions = computed(() => props.template?.revisions.map((r) => ({ value: r.id, label: `${rev(r.number)} · ${STATUS[r.status].label}` })) ?? []);
const editable = computed(() => props.canEdit && revision.value?.status === "DRAFT");
const dirty = computed(() => !!design.value && JSON.stringify(design.value) !== stored.value);

watch(visible, (open) => {
  if (!open) return;
  view.value = "design";
  article.value = null;
  blob.value = null;
  issues.value = [];
  revisionId.value = null;
  revisionId.value = (props.template?.draft ?? props.template?.current ?? props.template?.revisions[0])?.id ?? null;
}, { immediate: true });
watch(revisionId, async (id) => {
  design.value = null;
  error.value = "";
  if (!id) return;
  loading.value = true;
  try {
    const [d, fields] = await Promise.all([sheetsApi.design(id), sheetsApi.fields(props.template?.classId ?? null)]);
    if (id !== revisionId.value) return;
    catalogue.value = fields;
    stored.value = JSON.stringify(d);
    design.value = d;
    if (view.value === "preview") void runPreview();
  } catch (e) {
    error.value = sheetMessage(e);
  } finally {
    if (id === revisionId.value) loading.value = false;
  }
}, { immediate: true });

const article = ref<ProductOption | null>(null);
const blob = ref<Blob | null>(null);
const issues = ref<SheetIssue[]>([]);
const previewing = ref(false);
let turn = 0;
async function runPreview() {
  const id = article.value && typeof article.value === "object" ? article.value.id : null;
  if (!id || !design.value) return;
  const mine = ++turn;
  previewing.value = true;
  error.value = "";
  try {
    const p = await sheetsApi.previewDesign(design.value, id);
    if (mine !== turn) return;
    blob.value = pdfBlob(p.pdf);
    issues.value = p.issues;
  } catch (e) {
    if (mine === turn) { error.value = sheetMessage(e); blob.value = null; issues.value = []; }
  } finally {
    if (mine === turn) previewing.value = false;
  }
}
watch([article, view], () => { if (view.value === "preview") void runPreview(); });
function locate(id: string) { view.value = "design"; designer.value?.locate(id); }

/** Guarda si hace falta y, si se pide, publica. En los dos casos cierra. */
async function save(publish: boolean) {
  const t = props.template;
  if (!t?.draft || !design.value) return;
  busy.value = true;
  error.value = "";
  try {
    let version = t.draft.version;
    if (editable.value && dirty.value) {
      const saved = await sheetsApi.saveDesign(t.id, version, design.value);
      version = saved.draft!.version;
      stored.value = JSON.stringify(design.value);
    }
    if (publish) await sheetsApi.publishTemplate(t.id, version);
    toast.add({ severity: "success", summary: publish ? "Plantilla publicada" : "Borrador guardado", detail: `${t.name}, ${rev(t.draft.number)}`, life: 4000 });
    visible.value = false;
  } catch (e) {
    error.value = sheetMessage(e);
  } finally {
    busy.value = false;
    emit("saved");
  }
}
function askPublish() {
  const t = props.template!;
  confirm.require({
    header: `Publicar ${rev(t.draft!.number)}`,
    message: `${t.current ? `La ${rev(t.current.number)} quedará obsoleta. ` : ""}${sheetsApi.certificate ? "Los certificados ya validados no cambian. Los borradores usarán esta." : "Las fichas ya publicadas no cambian: se avisará de que hay un diseño nuevo."}`,
    icon: "pi pi-check-circle", acceptLabel: "Publicar", rejectLabel: "Cancelar", rejectProps: { severity: "secondary", text: true },
    accept: () => void save(true),
  });
}
function close(open: boolean = false) {
  if (open || busy.value) return;
  if (!editable.value || !dirty.value) { visible.value = false; return; }
  confirm.require({
    header: "Cambios sin guardar", message: "Si cierras ahora se pierden los cambios del diseño.", icon: "pi pi-exclamation-triangle",
    acceptLabel: "Cerrar sin guardar", rejectLabel: "Seguir editando", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true },
    accept: () => { visible.value = false; },
  });
}
</script>

<style scoped>
.tp { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: 0.75rem; }
.tp-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; }
.tp-why { min-width: 0; color: var(--p-text-muted-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tp-tabs { margin-left: auto; }
.tp-tabs :deep(.p-togglebutton:not(.p-togglebutton-checked, .p-disabled)) { color: var(--p-text-color); }
.tp-preview { display: grid; grid-template-columns: 300px minmax(0, 1fr); flex: 1 1 auto; min-height: 0; gap: 1rem; }
.tp-product { display: flex; flex-direction: column; align-items: flex-start; gap: 0.6rem; }
.tp-product label { font-weight: 600; }
.tp-product p { margin: 0; color: var(--p-text-muted-color); font-size: 0.88rem; line-height: 1.5; }
@media (max-width: 960px) { .tp-preview { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(420px, 1fr); } }
</style>
