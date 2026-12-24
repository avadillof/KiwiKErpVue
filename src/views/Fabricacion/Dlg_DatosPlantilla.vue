<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="title" :style="{ width: 'min(560px, 96vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving">
    <form id="tpl-form" class="td" @submit.prevent="save">
      <Message v-if="mode === 'copy'" severity="info" :closable="false">Se copia el diseño de {{ rev(copyOf!.number) }} en una plantilla nueva, en borrador.</Message>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <div class="td-row">
        <FloatLabel variant="on"><InputText id="td-code" v-model="form.code" :maxlength="50" fluid :invalid="tried && !form.code.trim()" /><label for="td-code">Código</label></FloatLabel>
        <FloatLabel variant="on"><InputText id="td-name" v-model="form.name" :maxlength="145" fluid :invalid="tried && !form.name.trim()" /><label for="td-name">Nombre</label></FloatLabel>
      </div>
      <FloatLabel variant="on"><Textarea id="td-desc" v-model="description" :maxlength="500" rows="2" autoResize fluid /><label for="td-desc">Descripción (opcional)</label></FloatLabel>
      <FloatLabel variant="on"><Select v-model="form.classId" inputId="td-class" :options="classes" optionLabel="label" optionValue="pkid" filter showClear fluid /><label for="td-class">Clase de producto</label></FloatLabel>
      <small class="td-hint">{{ form.classId ? "La pueden usar los artículos de esta clase y de las que cuelgan de ella." : "Sin clase, la puede usar cualquier artículo." }}</small>
      <label class="td-check" :class="{ off: !form.classId }"><ToggleSwitch v-model="form.classDefault" :disabled="!form.classId" inputId="td-default" /><span><b>Usar por defecto en esta clase</b><small>Se propone al crear la ficha de un artículo que no tenga plantilla propia.</small></span></label>
    </form>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" />
          <Button :label="mode === 'edit' ? 'Guardar' : 'Crear plantilla'" icon="pi pi-check" type="submit" form="tpl-form" :loading="saving" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { useToast } from "primevue/usetoast";
import { starterDesign } from "@/libs/sheets/sheetDesign";
import { rev, sheetMessage, sheetsApi, type SheetTemplate, type TemplateHeader } from "@/services/Fabricacion/technicalSheetsApi";

const props = defineProps<{ mode: "new" | "edit" | "copy"; template: SheetTemplate | null; classes: { pkid: number; label: string }[] }>();
const emit = defineEmits<{ saved: [template: SheetTemplate, created: boolean] }>();
const visible = defineModel<boolean>("visible", { required: true });
const toast = useToast();
const form = reactive<TemplateHeader>({ code: "", name: "", description: null, classId: null, classDefault: false });
const description = computed({ get: () => form.description ?? "", set: (v) => { form.description = v; } });
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const title = computed(() => ({ new: "Nueva plantilla de ficha técnica", edit: "Datos de la plantilla", copy: "Duplicar plantilla" })[props.mode]);
const copyOf = computed(() => props.template?.current ?? props.template?.draft ?? props.template?.revisions[0]);

watch(visible, (open) => {
  if (!open) return;
  const t = props.mode === "new" ? null : props.template;
  Object.assign(form, { code: props.mode === "copy" ? "" : t?.code ?? "", name: props.mode === "copy" ? `${t?.name} (copia)` : t?.name ?? "", description: t?.description ?? null, classId: t?.classId ?? null, classDefault: props.mode === "edit" && !!t?.classDefault });
  tried.value = false;
  error.value = "";
}, { immediate: true });
watch(() => form.classId, (id) => { if (!id) form.classDefault = false; });

async function save() {
  tried.value = true;
  if (!form.code.trim() || !form.name.trim()) { error.value = "Escribe el código y el nombre."; return; }
  saving.value = true;
  error.value = "";
  try {
    const header = { ...form };
    const saved = props.mode === "edit" ? await sheetsApi.updateTemplate(props.template!.id, header) : props.mode === "copy" ? await sheetsApi.copyTemplate(header, copyOf.value!.id) : await sheetsApi.createTemplate(header, starterDesign());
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
.td-hint { margin-top: -0.6rem; color: var(--p-text-muted-color); }
.td-check { display: flex; align-items: flex-start; gap: 0.75rem; }
.td-check.off { opacity: 0.6; }
.td-check span { display: grid; gap: 0.15rem; }
.td-check small { color: var(--p-text-muted-color); }
@media (max-width: 560px) { .td-row { grid-template-columns: minmax(0, 1fr); } }
</style>
