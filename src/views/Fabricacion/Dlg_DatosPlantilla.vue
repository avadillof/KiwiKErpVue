<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="title" :style="{ width: 'min(620px, 96vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving">
    <form id="tpl-form" class="td" @submit.prevent="save">
      <Message v-if="mode === 'copy'" severity="info" :closable="false">Se copia el diseño de {{ rev(copyOf!.number) }} en una plantilla nueva, en borrador.</Message>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <div v-if="mode === 'new'" class="td-kinds" role="radiogroup" aria-label="Cómo se hace la plantilla">
        <label v-for="k in KINDS" :key="k.value" :class="{ on: kind === k.value }"><RadioButton v-model="kind" name="td-kind" :value="k.value" /><span><b><i :class="k.icon" aria-hidden="true"></i> {{ k.label }}</b><small>{{ k.text }}</small></span></label>
      </div>
      <div v-if="mode === 'new' && kind === 'word'" class="td-word">
        <div class="td-inline">
          <FileUpload mode="basic" accept=".docx" customUpload auto :maxFileSize="10485760" :chooseLabel="word ? 'Cambiar el Word' : 'Elegir el Word'" chooseIcon="pi pi-upload" :chooseButtonProps="{ severity: 'secondary', outlined: true, size: 'small' }" invalidFileSizeMessage="El Word debe ocupar menos de 10 MB." invalidFileTypeMessage="Elige un archivo .docx." :disabled="reading" @uploader="read" />
          <Button label="Descargar un Word de ejemplo" icon="pi pi-download" size="small" text @click="example" />
        </div>
        <Message v-if="reading" severity="secondary" :closable="false" icon="pi pi-spin pi-spinner">Leyendo el Word…</Message>
        <Message v-else-if="word && !found" severity="info" :closable="false" icon="pi pi-file-word"><b>{{ word.nombre }}</b> todavía no lleva campos. Puedes crear la plantilla igualmente y ponerlos después.</Message>
        <Message v-else-if="word" severity="success" :closable="false" icon="pi pi-file-word"><b>{{ word.nombre }}</b>: {{ found === 1 ? "1 campo encontrado" : `${found} campos encontrados` }}. Al crearla podrás ver cuáles son y probarla con un artículo.</Message>
        <div v-if="word && !reading" class="td-fields">
          <Button label="Descargar mi Word con los campos" icon="pi pi-list" size="small" severity="secondary" outlined :loading="listing" @click="withFields" />
          <small>Es tu Word con una página más al final, que lista los campos. {{ form.classId ? "Incluye las características de la clase elegida." : "Elige antes la clase, abajo, para que salgan solo sus características." }}</small>
        </div>
        <small v-if="!word && !reading" class="td-hint">Súbelo tal como lo tienes: los campos se pueden poner después. Si no tienes ninguno, descarga el de ejemplo, que ya los trae.</small>
      </div>
      <div class="td-row">
        <FloatLabel variant="on"><InputText id="td-code" v-model="form.code" :maxlength="50" fluid :invalid="tried && !form.code.trim()" /><label for="td-code">Código</label></FloatLabel>
        <FloatLabel variant="on"><InputText id="td-name" v-model="form.name" :maxlength="145" fluid :invalid="tried && !form.name.trim()" /><label for="td-name">Nombre</label></FloatLabel>
      </div>
      <FloatLabel variant="on"><Textarea id="td-desc" v-model="description" :maxlength="500" rows="2" autoResize fluid /><label for="td-desc">Descripción (opcional)</label></FloatLabel>
      <FloatLabel variant="on"><Select v-model="form.classId" inputId="td-class" :options="classes" optionLabel="label" optionValue="pkid" filter showClear fluid /><label for="td-class">Clase de producto</label></FloatLabel>
      <small class="td-hint">{{ form.classId ? "La pueden usar los artículos de esta clase y de las que cuelgan de ella." : "Sin clase, la puede usar cualquier artículo." }}</small>
      <label v-if="!sheetsApi.certificate" class="td-check" :class="{ off: !form.classId }"><ToggleSwitch v-model="form.classDefault" :disabled="!form.classId" inputId="td-default" /><span><b>Usar por defecto en esta clase</b><small>Se propone al crear la ficha de un artículo que no tenga plantilla propia.</small></span></label>
    </form>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" />
          <Button :label="mode === 'edit' ? 'Guardar' : 'Crear plantilla'" icon="pi pi-check" type="submit" form="tpl-form" :loading="saving" :disabled="reading" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FileUpload from "primevue/fileupload";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import RadioButton from "primevue/radiobutton";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { useToast } from "primevue/usetoast";
import { starterCertificate, starterDesign, type SheetWord } from "@/libs/sheets/sheetDesign";
import { rev, saveBlob, sheetMessage, useSheetsApi, type SheetTemplate, type TemplateHeader } from "@/services/Fabricacion/technicalSheetsApi";

const sheetsApi = useSheetsApi();
const props = defineProps<{ mode: "new" | "edit" | "copy"; template: SheetTemplate | null; classes: { pkid: number; label: string }[] }>();
const emit = defineEmits<{ saved: [template: SheetTemplate, created: boolean] }>();
const visible = defineModel<boolean>("visible", { required: true });
const toast = useToast();
const form = reactive<TemplateHeader>({ code: "", name: "", description: null, classId: null, classDefault: false });
const description = computed({ get: () => form.description ?? "", set: (v) => { form.description = v; } });
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const title = computed(() => ({ new: sheetsApi.certificate ? "Nueva plantilla de certificado" : "Nueva plantilla de ficha técnica", edit: "Datos de la plantilla", copy: "Duplicar plantilla" })[props.mode]);
const KINDS = [
  { value: "word", label: "Subir un Word", icon: "pi pi-file-word", text: "El tuyo, con tu diseño. Se rellena con los datos del artículo." },
  { value: "design", label: "Diseñar aquí", icon: "pi pi-objects-column", text: "Si no tienes Word: partes de un diseño ya hecho y lo cambias." },
];
const kind = ref<"word" | "design">("word");
const word = ref<SheetWord | null>(null);
const reading = ref(false);
const found = computed(() => (word.value?.campos?.length ?? 0) + (word.value?.imagenes?.length ?? 0) + (word.value?.tabla ? 1 : 0));
async function read(event: { files: File | File[] }) {
  const file = Array.isArray(event.files) ? event.files[0] : event.files;
  if (!file) return;
  reading.value = true;
  error.value = "";
  try {
    word.value = await sheetsApi.uploadWord(file);
    if (!form.name.trim()) form.name = word.value.nombre.replace(/\.docx$/i, "").slice(0, 145);
  } catch (e) {
    word.value = null;
    error.value = sheetMessage(e);
  } finally {
    reading.value = false;
  }
}
const listing = ref(false);
async function withFields() {
  listing.value = true;
  error.value = "";
  try { await sheetsApi.saveWordWithFields(word.value!, form.classId); } catch (e) { error.value = sheetMessage(e); } finally { listing.value = false; }
}
async function example() {
  try { saveBlob(await sheetsApi.wordExample(), sheetsApi.certificate ? "Certificado de ejemplo.docx" : "Ficha tecnica de ejemplo.docx"); } catch (e) { error.value = sheetMessage(e); }
}
const copyOf = computed(() => props.template?.current ?? props.template?.draft ?? props.template?.revisions[0]);

watch(visible, (open) => {
  if (!open) return;
  const t = props.mode === "new" ? null : props.template;
  Object.assign(form, { code: props.mode === "copy" ? "" : t?.code ?? "", name: props.mode === "copy" ? `${t?.name} (copia)` : t?.name ?? "", description: t?.description ?? null, classId: t?.classId ?? null, classDefault: props.mode === "edit" && !!t?.classDefault });
  kind.value = "word";
  word.value = null;
  tried.value = false;
  error.value = "";
}, { immediate: true });
watch(() => form.classId, (id) => { if (!id) form.classDefault = false; });

async function save() {
  tried.value = true;
  if (!form.code.trim() || !form.name.trim()) { error.value = "Escribe el código y el nombre."; return; }
  if (props.mode === "new" && kind.value === "word" && !word.value) { error.value = "Elige el Word de la plantilla."; return; }
  saving.value = true;
  error.value = "";
  try {
    const header = { ...form };
    const saved = props.mode === "edit" ? await sheetsApi.updateTemplate(props.template!.id, header) : props.mode === "copy" ? await sheetsApi.copyTemplate(header, copyOf.value!.id) : await sheetsApi.createTemplate(header, kind.value === "word" ? word.value! : (sheetsApi.certificate ? starterCertificate() : starterDesign()));
    toast.add({ severity: "success", summary: props.mode === "edit" ? "Datos guardados" : "Plantilla creada", detail: saved.name, life: 3500 });
    visible.value = false;
    emit("saved", saved, props.mode !== "edit");
  } catch (e) {
    error.value = sheetMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.td { display: flex; flex-direction: column; gap: 1rem; padding-top: 0.4rem; }
.td-row { display: grid; grid-template-columns: 1fr 2fr; gap: 1rem; }
.td-kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
.td-kinds label { display: flex; align-items: flex-start; gap: 0.6rem; padding: 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; cursor: pointer; }
.td-kinds label.on { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.td-kinds span { display: grid; gap: 0.25rem; }
.td-kinds small { color: var(--p-text-muted-color); line-height: 1.4; }
.td-word { display: flex; flex-direction: column; gap: 0.6rem; }
.td-word .td-hint { margin: 0; line-height: 1.5; }
.td-fields { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0.3rem 0.8rem; }
.td-fields small { color: var(--p-text-muted-color); line-height: 1.4; }
.td-inline { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.td-hint { margin-top: -0.6rem; color: var(--p-text-muted-color); }
.td-check { display: flex; align-items: flex-start; gap: 0.75rem; }
.td-check.off { opacity: 0.6; }
.td-check span { display: grid; gap: 0.15rem; }
.td-check small { color: var(--p-text-muted-color); }
@media (max-width: 560px) { .td-row, .td-kinds, .td-fields { grid-template-columns: minmax(0, 1fr); } }
</style>
