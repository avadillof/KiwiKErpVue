<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="draft ? `Corregir el borrador de ${drawing?.code}` : `Nueva revisión de ${drawing?.code}`" :style="{ width: 'min(620px, 96vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving">
    <form id="pr-form" class="pr" @submit.prevent="save">
      <p v-if="!draft && drawing?.current">La Rev. {{ drawing.current.label }} sigue vigente hasta que publiques la nueva.</p>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <ArchivoPlano v-model="file" :hint="draft?.fileName" @chosen="suggest" />
      <Message v-if="tried && !draft && !file" severity="error" size="small" variant="simple">Elige el PDF del plano.</Message>
      <div>
        <FloatLabel variant="on"><InputText id="pr-label" v-model="label" :maxlength="20" fluid :invalid="tried && !label.trim()" /><label for="pr-label">Revisión que lleva el plano</label></FloatLabel>
        <small class="pr-hint">Escribe la misma que pone en el cajetín.</small>
      </div>
      <FloatLabel variant="on"><Textarea id="pr-reason" v-model="reason" :maxlength="500" rows="2" autoResize fluid :invalid="tried && !reason.trim()" /><label for="pr-reason">Qué cambia</label></FloatLabel>
      <label v-if="canPublish" class="pr-check"><ToggleSwitch v-model="publishNow" inputId="pr-now" /><span><b>Publicar al guardar</b><small>{{ effect }}</small></span></label>
    </form>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" />
        <Button :label="publishNow && canPublish ? 'Guardar y publicar' : 'Guardar borrador'" icon="pi pi-check" type="submit" form="pr-form" :loading="saving" />
      </div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { fromFileName, nextLabel } from "@/services/Productos/drawingRules";
import { drawingMessage, drawingsApi, type Drawing } from "@/services/Productos/drawingsApi";
import ArchivoPlano from "./Sel_ArchivoPlano.vue";

/** Revisión nueva de un plano o, si ya hay un borrador abierto, corregirlo. */
const props = defineProps<{ drawing: Drawing | null; canPublish: boolean }>();
const emit = defineEmits<{ saved: [drawing: Drawing, published: boolean, warning: string] }>();
const visible = defineModel<boolean>("visible", { required: true });
const draft = computed(() => props.drawing?.draft ?? null);
const file = ref<File | null>(null);
const label = ref("");
const reason = ref("");
const publishNow = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const effect = computed(() => {
  const n = props.drawing?.products.length ?? 0, current = props.drawing?.current;
  return `Queda vigente en ${n === 1 ? "su artículo" : `sus ${n} artículos`}${current ? ` y la Rev. ${current.label} pasa a obsoleta` : ""}.`;
});
watch(visible, (open) => {
  if (!open) return;
  file.value = null;
  label.value = draft.value?.label ?? nextLabel(props.drawing?.revisions[0]?.label ?? "");
  reason.value = draft.value?.reason ?? "";
  publishNow.value = false;
  tried.value = false;
  error.value = "";
});
function suggest(chosen: File) { const found = fromFileName(chosen.name).label; if (found) label.value = found; }
async function save() {
  tried.value = true;
  const d = props.drawing!;
  if (!label.value.trim() || !reason.value.trim() || (!draft.value && !file.value)) return;
  saving.value = true;
  error.value = "";
  try {
    let saved = draft.value ? await drawingsApi.saveDraft(d.id, draft.value.version, label.value.trim(), reason.value.trim(), file.value) : await drawingsApi.newRevision(d.id, label.value.trim(), reason.value.trim(), file.value!);
    let published = false, warning = saved.sameFile?.length ? `Ese mismo PDF ya está en ${saved.sameFile.join(", ")}.` : "";
    if (publishNow.value && props.canPublish) {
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
.pr { display: flex; flex-direction: column; gap: 1.15rem; padding-top: 0.35rem; }
.pr p { margin: 0; color: var(--p-text-muted-color); }
.pr-hint { display: block; margin-top: 0.4rem; color: var(--p-text-muted-color); }
.pr-check { display: flex; align-items: flex-start; gap: 0.75rem; }
.pr-check span { display: grid; gap: 0.15rem; }
.pr-check small { color: var(--p-text-muted-color); }
</style>
