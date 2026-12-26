<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="line ? line.typeName : 'Nuevo requisito'" :style="{ width: 'min(640px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="rc-form" class="rc" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <p v-if="target.name" class="rc-for">{{ target.classId ? "Clase" : "Artículo" }} <b>{{ target.name }}</b></p>
      <template v-if="!line">
        <FloatLabel v-if="classes" variant="on"><Select v-model="classId" inputId="rc-class" :options="classes" optionLabel="name" optionValue="id" filter fluid :invalid="tried && !classId" /><label for="rc-class">Clase *</label></FloatLabel>
        <FloatLabel variant="on"><Select v-model="typeId" inputId="rc-type" :options="free" optionLabel="label" optionValue="id" filter fluid :invalid="tried && !typeId" emptyMessage="No quedan tipos activos por añadir" /><label for="rc-type">Tipo de certificado *</label></FloatLabel>
      </template>
      <SelectButton v-if="excludable" v-model="excluded" :options="MODES" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Se exige o no" />
      <Message v-if="excluded" severity="info" :closable="false" icon="pi pi-info-circle">{{ target.classId ? "Esta clase y las que cuelgan de ella no lo necesitarán" : "Este artículo no lo necesitará" }}, aunque lo pida una clase superior.</Message>
      <template v-else>
        <div class="rc-when" :class="{ invalid: tried && !onPurchase && !onManufacture }" role="group" aria-label="Cuándo hace falta">
          <label><Checkbox v-model="onPurchase" binary inputId="rc-buy" /><span><b>Al comprarlo</b><small>Se pedirá con cada pedido a proveedor.</small></span></label>
          <label><Checkbox v-model="onManufacture" binary inputId="rc-make" /><span><b>Al fabricarlo</b><small>Hará falta en cada orden de fabricación.</small></span></label>
        </div>
        <FloatLabel variant="on"><Select v-model="scope" inputId="rc-scope" :options="scopes" optionLabel="label" optionValue="value" fluid /><label for="rc-scope">Qué ampara cada certificado</label></FloatLabel>
        <FloatLabel variant="on"><Select v-model="due" inputId="rc-due" :options="steps" optionLabel="label" optionValue="value" fluid /><label for="rc-due">Mientras falta, impide</label></FloatLabel>
        <FloatLabel variant="on"><Select v-model="external" inputId="rc-ext" :options="externals" optionLabel="label" optionValue="value" fluid /><label for="rc-ext">Inspección o firma externa</label></FloatLabel>
        <FloatLabel v-if="onManufacture && type?.origin === 'INTERNAL' && templates.length" variant="on"><Select v-model="template" inputId="rc-tpl" :options="usable" optionLabel="label" optionValue="value" filter fluid /><label for="rc-tpl">Plantilla del certificado</label></FloatLabel>
      </template>
      <FloatLabel variant="on"><Textarea id="rc-notes" v-model="notes" :maxlength="500" rows="2" autoResize fluid /><label for="rc-notes">{{ excluded ? "Por qué no hace falta" : "Notas" }}</label></FloatLabel>
    </form>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Guardar" icon="pi pi-check" type="submit" form="rc-form" :loading="saving" /></div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Textarea from "primevue/textarea";
import { certificateMessage, certificatesApi, SCOPE, SCOPES, STEP, STEPS, type CertificateType, type ClassOption, type Requirement, type Scope, type Step } from "@/services/Calidad/certificatesApi";
import { certificateTemplatesApi, type SheetTemplate } from "@/services/Fabricacion/technicalSheetsApi";

/** Lo que una clase o un artículo pide de un tipo de certificado. Lo que se deja «Según el tipo» cambia con él. */
const props = defineProps<{
  target: { classId?: number; productId?: number; name: string };
  types: CertificateType[];
  /** Plantillas de certificado, para usar otra que la del tipo. */
  templates?: SheetTemplate[];
  /** Para elegir la clase en un requisito nuevo. */
  classes?: ClassOption[];
  /** Tipos que ya tiene el artículo o cada clase. */
  taken: (classId: number | null) => number[];
  line: Requirement | null;
  /** El requisito que se abre es heredado: guardar crea uno propio que manda sobre él. */
  override?: boolean;
  excludable?: boolean;
}>();
const emit = defineEmits<{ saved: [name: string] }>();
const visible = defineModel<boolean>("visible", { required: true });
const MODES = [{ label: "Se exige", value: false }, { label: "No se exige", value: true }];
const classId = ref<number | null>(null);
const typeId = ref<number | null>(null);
const excluded = ref(false);
const onPurchase = ref(false);
const onManufacture = ref(false);
// PrimeVue no distingue «sin elegir» de un valor nulo: «Según el tipo» viaja con su propio valor.
const AS_TYPE = "TYPE";
const scope = ref<Scope | typeof AS_TYPE>(AS_TYPE);
const due = ref<Step | typeof AS_TYPE>(AS_TYPE);
const external = ref<"YES" | "NO" | typeof AS_TYPE>(AS_TYPE);
const template = ref<number | typeof AS_TYPE>(AS_TYPE);
const templates = computed(() => (props.templates ?? own.value).filter((t) => t.current || t.id === template.value));
const usable = computed(() => [asType(templates.value.find((t) => t.id === type.value?.templateId)?.name), ...templates.value.map((t) => ({ value: t.id, label: t.name }))]);
/** Desde la ficha del artículo no vienen: se piden al abrir. */
const own = ref<SheetTemplate[]>([]);
const notes = ref("");
const saving = ref(false);
const tried = ref(false);
const error = ref("");
watch([classId, typeId, excluded, onPurchase, onManufacture], () => { error.value = ""; });
const type = computed(() => props.types.find((t) => t.id === typeId.value));
const free = computed(() => { const taken = props.taken(classId.value); return props.types.filter((t) => t.active && !taken.includes(t.id)).map((t) => ({ id: t.id, label: `${t.code}, ${t.name}` })); });
watch(free, (list) => { if (!props.line && typeId.value && !list.some((t) => t.id === typeId.value)) typeId.value = null; });
const asType = (value?: string) => ({ value: AS_TYPE, label: value ? `Según el tipo: ${value.toLowerCase()}` : "Según el tipo" });
const scopes = computed(() => [asType(type.value && SCOPE[type.value.scope]), ...SCOPES]);
const steps = computed(() => [asType(type.value && STEP[type.value.duePending]), ...STEPS]);
const externals = computed(() => [asType(type.value && (type.value.origin === "EXTERNAL_INSPECTION" || type.value.signatures.some((s) => s.party === "EXTERNAL") ? "sí" : "no")), { value: "YES", label: "Sí, siempre" }, { value: "NO", label: "No" }]);
watch(visible, (open) => {
  if (!open) return;
  const l = props.line;
  classId.value = props.target.classId ?? null;
  typeId.value = l?.typeId ?? null;
  excluded.value = l?.excluded ?? false;
  onPurchase.value = l?.onPurchase ?? false;
  onManufacture.value = l?.onManufacture ?? false;
  scope.value = l?.own.scope ?? AS_TYPE;
  due.value = l?.own.duePending ?? AS_TYPE;
  template.value = l?.own.templateId ?? AS_TYPE;
  if (!props.templates && !own.value.length) void certificateTemplatesApi.templates().then((t) => { own.value = t; }).catch(() => { /* sin ellas se queda la del tipo */ });
  external.value = l?.own.external == null ? AS_TYPE : l.own.external ? "YES" : "NO";
  notes.value = l && !props.override ? (l.notes ?? "") : "";
  tried.value = false;
  error.value = "";
});
async function save() {
  tried.value = true;
  if (!typeId.value || (props.classes && !classId.value) || (!excluded.value && !onPurchase.value && !onManufacture.value)) { error.value = !typeId.value || (props.classes && !classId.value) ? "Completa los campos marcados." : "Indica si hace falta al comprarlo, al fabricarlo o en los dos casos."; return; }
  saving.value = true;
  error.value = "";
  const update = props.line && !props.override;
  try {
    await certificatesApi.saveRequirement(update ? props.line!.id : null, {
      ...(update ? { version: props.line!.version } : { typeId: typeId.value, ...(props.target.productId ? { productId: props.target.productId } : { classId: classId.value! }) }),
      excluded: excluded.value, onPurchase: onPurchase.value, onManufacture: onManufacture.value,
      scope: scope.value === AS_TYPE ? null : scope.value, duePending: due.value === AS_TYPE ? null : due.value, external: external.value === AS_TYPE ? null : external.value === "YES", templateId: template.value === AS_TYPE ? null : template.value, notes: notes.value.trim() || null,
    });
    visible.value = false;
    emit("saved", type.value?.name ?? "");
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.rc { display: grid; gap: 1.1rem; }
.rc-for { margin: 0; }
.rc-when { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 0.75rem; }
.rc-when label { display: flex; align-items: flex-start; gap: 0.65rem; padding: 0.75rem 0.85rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; cursor: pointer; }
.rc-when.invalid label { border-color: var(--p-red-400); }
.rc-when span { display: grid; gap: 0.1rem; }
.rc-when small { color: var(--p-text-muted-color); }
</style>
