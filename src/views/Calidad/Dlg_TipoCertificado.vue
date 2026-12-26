<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="type ? `Tipo ${type.code}` : 'Nuevo tipo de certificado'" :style="{ width: 'min(820px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="tc-form" class="tc" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Fieldset legend="Qué es">
        <div class="tc-grid">
          <FloatLabel variant="on"><InputText id="tc-code" v-model="form.code" :maxlength="30" autofocus fluid :invalid="tried && !form.code.trim()" /><label for="tc-code">Código *</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="tc-name" v-model="form.name" :maxlength="120" fluid :invalid="tried && !form.name.trim()" /><label for="tc-name">Nombre *</label></FloatLabel>
          <FloatLabel variant="on" class="wide"><Textarea id="tc-text" v-model="form.description" :maxlength="500" rows="2" autoResize fluid /><label for="tc-text">Descripción</label></FloatLabel>
          <FloatLabel variant="on"><Select v-model="form.origin" inputId="tc-origin" :options="ORIGINS" optionLabel="label" optionValue="value" fluid :invalid="tried && !form.origin" /><label for="tc-origin">Quién lo emite *</label></FloatLabel>
          <FloatLabel variant="on"><Select v-model="form.scope" inputId="tc-scope" :options="SCOPES" optionLabel="label" optionValue="value" fluid :invalid="tried && !form.scope" /><label for="tc-scope">Qué ampara cada certificado *</label></FloatLabel>
        </div>
      </Fieldset>
      <Fieldset legend="Qué impide">
        <div class="tc-grid">
          <FloatLabel variant="on"><Select v-model="form.duePending" inputId="tc-pending" :options="STEPS" optionLabel="label" optionValue="value" fluid :invalid="tried && !form.duePending" /><label for="tc-pending">Mientras falta, impide *</label></FloatLabel>
          <FloatLabel variant="on"><Select v-model="form.dueRejected" inputId="tc-rejected" :options="rejectedSteps" optionLabel="label" optionValue="value" fluid :invalid="tried && !form.dueRejected" /><label for="tc-rejected">Si se rechaza, impide *</label></FloatLabel>
          <small class="wide">Los pasos van en este orden: reservar, liberar al taller, consumir y expedir. Impedir uno impide también los siguientes.</small>
        </div>
      </Fieldset>
      <Fieldset legend="Qué tiene que traer">
        <div class="tc-checks">
          <label><ToggleSwitch v-model="form.needsReference" inputId="tc-ref" /> Referencia o número del certificado</label>
          <label><ToggleSwitch v-model="form.needsDate" inputId="tc-date" /> Fecha del certificado</label>
        </div>
        <FloatLabel variant="on" class="mt-3"><Textarea id="tc-ins" v-model="form.instructions" :maxlength="1000" rows="2" autoResize fluid /><label for="tc-ins">Contenido exigido, para quien lo pide y quien lo valida</label></FloatLabel>
      </Fieldset>
      <Fieldset legend="Firmas">
        <p v-if="!form.signatures.length" class="tc-none">Sin firmas. Añade las que hagan falta, en el orden en que se firman.</p>
        <ol v-else class="tc-signs">
          <li v-for="(s, i) in form.signatures" :key="i">
            <b>{{ i + 1 }}</b>
            <Select v-model="s.party" :options="PARTIES" optionLabel="label" optionValue="value" :aria-label="`Quién firma en ${i + 1}.º lugar`" />
            <InputText v-model="s.title" :maxlength="100" placeholder="Cargo o función" :aria-label="`Cargo de la firma ${i + 1}`" fluid :invalid="tried && !s.title.trim()" />
            <Button icon="pi pi-arrow-up" text rounded severity="secondary" type="button" :disabled="!i" :aria-label="`Adelantar la firma ${i + 1}`" @click="form.signatures.splice(i - 1, 0, form.signatures.splice(i, 1)[0])" />
            <Button icon="pi pi-trash" text rounded severity="danger" type="button" :aria-label="`Quitar la firma ${i + 1}`" @click="form.signatures.splice(i, 1)" />
          </li>
        </ol>
        <Button v-if="form.signatures.length < 6" label="Añadir firma" icon="pi pi-plus" size="small" text type="button" @click="form.signatures.push({ party: 'COMPANY', title: '' })" />
      </Fieldset>
      <Fieldset v-if="form.origin === 'INTERNAL'" legend="Cuando lo emite tu empresa">
        <div class="tc-grid">
          <FloatLabel variant="on"><Select v-model="form.templateId" inputId="tc-tpl" :options="usable" optionLabel="label" optionValue="id" showClear filter fluid emptyMessage="No hay plantillas de certificado" /><label for="tc-tpl">Plantilla</label></FloatLabel>
          <FloatLabel variant="on"><Select v-model="form.grouping" inputId="tc-group" :options="GROUPINGS" optionLabel="label" optionValue="value" fluid /><label for="tc-group">Cómo se agrupa *</label></FloatLabel>
        </div>
        <div class="tc-own">
          <label><ToggleSwitch v-model="form.checkMaterials" inputId="tc-mat" /><span><b>Exigir los certificados de los materiales consumidos</b></span></label>
          <label><ToggleSwitch v-model="form.checkTests" inputId="tc-tests" /><span><b>Exigir los ensayos internos aprobados</b></span></label>
          <label><ToggleSwitch v-model="form.checkExternal" inputId="tc-tpi" /><span><b>Exigir las inspecciones externas aprobadas</b></span></label>
          <label><ToggleSwitch v-model="form.separatePeople" inputId="tc-people" /><span><b>Separar a las personas</b><small>Quien lo prepara no puede validarlo ni registrar la firma de la empresa.</small></span></label>
        </div>
      </Fieldset>
      <label class="tc-active"><ToggleSwitch v-model="form.active" inputId="tc-active" /><span><b>Activo</b><small>{{ type?.uses ? `Lo ${type.uses === 1 ? "pide 1 clase o artículo" : `piden ${type.uses} clases o artículos`}. Desactivado deja de exigirse.` : "Desactivado no se puede pedir." }}</small></span></label>
    </form>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Guardar" icon="pi pi-check" type="submit" form="tc-form" :loading="saving" /></div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Fieldset from "primevue/fieldset";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { certificateMessage, certificatesApi, GROUPINGS, ORIGINS, PARTIES, SCOPES, STEPS, type CertificateType, type Grouping, type Origin, type Scope, type Signature, type Step } from "@/services/Calidad/certificatesApi";
import type { SheetTemplate } from "@/services/Fabricacion/technicalSheetsApi";

/** Alta y edición de un tipo de certificado. Lo define la empresa: aquí no hay ninguno predefinido. */
const props = defineProps<{ type: CertificateType | null; templates: SheetTemplate[] }>();
const emit = defineEmits<{ saved: [name: string] }>();
const visible = defineModel<boolean>("visible", { required: true });
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const form = reactive({ code: "", name: "", description: "", origin: null as Origin | null, scope: null as Scope | null, duePending: null as Step | null, dueRejected: null as Step | null, needsReference: true, needsDate: true, instructions: "", signatures: [] as Signature[], active: true, templateId: null as number | null, grouping: "GROUP" as Grouping, checkMaterials: true, checkTests: true, checkExternal: true, separatePeople: false });
const usable = computed(() => props.templates.filter((t) => t.current || t.draft || t.id === form.templateId).map((t) => ({ id: t.id, label: t.current ? t.name : `${t.name} (sin publicar)` })));
watch(form, () => { error.value = ""; });
/** Rechazado no puede permitir más que pendiente. */
const rejectedSteps = computed(() => (form.duePending ? STEPS.slice(0, STEPS.findIndex((s) => s.value === form.duePending) + 1) : STEPS));
watch(() => form.duePending, () => { if (form.dueRejected && !rejectedSteps.value.some((s) => s.value === form.dueRejected)) form.dueRejected = form.duePending; });
watch(visible, (open) => {
  if (!open) return;
  const t = props.type;
  Object.assign(form, { code: t?.code ?? "", name: t?.name ?? "", description: t?.description ?? "", origin: t?.origin ?? null, scope: t?.scope ?? null, duePending: t?.duePending ?? null, dueRejected: t?.dueRejected ?? null, needsReference: t?.needsReference ?? true, needsDate: t?.needsDate ?? true, instructions: t?.instructions ?? "", templateId: t?.templateId ?? null, grouping: t?.grouping ?? "GROUP", checkMaterials: t?.checkMaterials ?? true, checkTests: t?.checkTests ?? true, checkExternal: t?.checkExternal ?? true, separatePeople: t?.separatePeople ?? false, signatures: (t?.signatures ?? []).map((s) => ({ ...s })), active: t?.active ?? true });
  tried.value = false;
  error.value = "";
});
async function save() {
  tried.value = true;
  if (!form.code.trim() || !form.name.trim() || !form.origin || !form.scope || !form.duePending || !form.dueRejected || form.signatures.some((s) => !s.title.trim())) { error.value = "Completa los campos marcados."; return; }
  saving.value = true;
  error.value = "";
  try {
    await certificatesApi.saveType(props.type?.id ?? null, { ...form, origin: form.origin, scope: form.scope, duePending: form.duePending, dueRejected: form.dueRejected, version: props.type?.version });
    visible.value = false;
    emit("saved", form.name.trim());
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.tc { display: grid; gap: 0.9rem; }
.tc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.1rem 1rem; padding-top: 0.35rem; }
.tc-grid .wide { grid-column: 1 / -1; }
.tc small, .tc-none { color: var(--p-text-muted-color); }
.tc-checks { display: flex; flex-wrap: wrap; gap: 0.6rem 2rem; }
.tc-checks label { display: inline-flex; align-items: center; gap: 0.6rem; }
.tc-none { margin: 0 0 0.4rem; }
.tc-signs { display: grid; gap: 0.6rem; margin: 0 0 0.5rem; padding: 0; list-style: none; }
.tc-signs li { display: grid; grid-template-columns: 1.2rem 13rem minmax(0, 1fr) auto auto; align-items: center; gap: 0.5rem; }
.tc-own { display: grid; gap: 0.7rem; margin-top: 1rem; }
.tc-own label { display: flex; align-items: flex-start; gap: 0.75rem; }
.tc-own span { display: grid; }
.tc-active { display: flex; align-items: flex-start; gap: 0.75rem; }
.tc-active span { display: grid; gap: 0.15rem; }
@media (max-width: 640px) { .tc-grid { grid-template-columns: minmax(0, 1fr); } .tc-signs li { grid-template-columns: 1.2rem minmax(0, 1fr) auto auto; } .tc-signs li > .p-inputtext { grid-column: 2 / -1; grid-row: 2; } }
</style>
