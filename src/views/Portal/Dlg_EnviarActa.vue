<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" header="Preparar acta" :style="{ width: 'min(980px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="ea-form" class="ea" novalidate @submit.prevent="save">
      <Fieldset legend="El acta">
        <div class="ea-grid">
          <div class="ea-file" :class="{ invalid: tried && !file }"><span><b>Documento *</b><small>{{ file ? file.name : "PDF, JPG o PNG de hasta 15 MB." }}</small></span><Button type="button" :label="file ? 'Cambiar' : 'Elegir archivo'" icon="pi pi-paperclip" size="small" outlined @click="picker?.click()" /><input ref="picker" type="file" accept="application/pdf,image/png,image/jpeg" hidden @change="attach" /></div>
          <FloatLabel variant="on"><InputText id="ea-ref" v-model="form.reference" maxlength="100" fluid :invalid="tried && !form.reference.trim()" /><label for="ea-ref">Número del acta *</label></FloatLabel>
          <FloatLabel variant="on"><DatePicker v-model="form.tested" inputId="ea-day" dateFormat="dd/mm/yy" :maxDate="now" showIcon fluid :invalid="tried && !form.tested" /><label for="ea-day">Día de los ensayos *</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="ea-who" v-model="form.inspector" maxlength="145" fluid /><label for="ea-who">Inspector</label></FloatLabel>
        </div>
      </Fieldset>
      <Fieldset legend="Resultado">
        <p class="ea-note">Marca lo que dice el acta en cada unidad. Lo que dejes sin marcar sigue pendiente.</p>
        <section v-for="g in groups" :key="g.order" class="ea-order">
          <header><span><b>{{ g.order }}</b><small>{{ g.productCode }} {{ g.product }}</small></span><Button type="button" label="Todo conforme" icon="pi pi-check" size="small" text @click="all(g.list)" /></header>
          <div class="ea-scroll"><table>
            <thead><tr><th scope="col">Unidad</th><th v-for="i in g.list" :key="i.id" scope="col">{{ i.name }}</th></tr></thead>
            <tbody><tr v-for="u in g.rows" :key="u.id"><th scope="row">{{ u.name }}</th>
              <td v-for="i in g.list" :key="i.id"><SelectButton v-if="cell(i, u.id) === 'PENDING'" v-model="verdicts[verdictKey(i.id, u.id)]" :options="VERDICTS" optionLabel="label" optionValue="value" dataKey="value" size="small" class="ea-verdict" :aria-label="`${i.name}, ${u.name}`" /><small v-else>{{ cell(i, u.id) === "SENT" ? "Ya enviada" : cell(i, u.id) === "DONE" ? "Resuelta" : "—" }}</small></td>
            </tr></tbody>
          </table></div>
          <FloatLabel v-for="i in g.list.filter(asksSample)" :key="i.id" variant="on"><MultiSelect v-model="samples[i.id]" :inputId="`ea-s-${i.id}`" :options="i.units" optionLabel="name" optionValue="id" :selectionLimit="i.sampleSize!" display="chip" :showToggleAll="false" fluid :invalid="tried && samples[i.id]?.length !== i.sampleSize" /><label :for="`ea-s-${i.id}`">Muestra de {{ i.name }}: elige {{ i.sampleSize }} *</label></FloatLabel>
        </section>
      </Fieldset>
      <FloatLabel variant="on"><Textarea id="ea-notes" v-model="form.notes" rows="5" autoResize maxlength="1000" fluid class="ea-notes" /><label for="ea-notes">Notas</label></FloatLabel>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Enviar acta" icon="pi pi-send" type="submit" form="ea-form" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import Fieldset from "primevue/fieldset";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import SelectButton from "primevue/selectbutton";
import Textarea from "primevue/textarea";
import { PortalError, portalInspectionsApi, toCovers, verdictKey, type PortalInspection, type PortalInspections } from "@/services/Portal/portalInspections";

/** Un acta para una o varias inspecciones: se adjunta una vez y se dice, unidad a unidad, qué resultado recoge. */
const props = defineProps<{ inspector: string }>();
const emit = defineEmits<{ sent: [state: PortalInspections]; expired: [] }>();
const MAX_FILE = 15 * 1024 * 1024;
const VERDICTS = [{ value: true, label: "Conforme" }, { value: false, label: "No conforme" }];
const visible = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const list = ref<PortalInspection[]>([]);
const file = ref<File>();
const picker = ref<HTMLInputElement>();
const now = new Date();
const form = ref({ reference: "", tested: null as Date | null, inspector: "", notes: "" });
const verdicts = ref<Record<string, boolean | null>>({});
const samples = ref<Record<number, number[]>>({});
const WHOLE = { id: 0, name: "Toda la orden" };
const groups = computed(() => [...new Set(list.value.map((i) => i.order))].map((order) => {
  const mine = list.value.filter((i) => i.order === order), units = new Map(mine.filter((i) => i.perUnit).flatMap((i) => i.units).map((u) => [u.id, { id: u.id, name: u.name }]));
  return { order, productCode: mine[0]!.productCode, product: mine[0]!.product, list: mine, rows: [...units.values(), ...(mine.some((i) => !i.perUnit) ? [WHOLE] : [])] };
}));
/** Situación de esa casilla; nula si el ensayo no es de esa fila. */
const cell = (i: PortalInspection, unit: number) => (unit ? (i.perUnit ? (i.units.find((u) => u.id === unit)?.state ?? null) : null) : i.perUnit ? null : i.state);
const asksSample = (i: PortalInspection) => !!i.sampleSize && !i.perUnit && typeof verdicts.value[verdictKey(i.id, 0)] === "boolean";
function all(mine: PortalInspection[]) { for (const i of mine) for (const id of i.perUnit ? i.units.map((u) => u.id) : [0]) if (cell(i, id) === "PENDING") verdicts.value[verdictKey(i.id, id)] ??= true; }
function open(chosen: PortalInspection[]) {
  list.value = chosen;
  const day = chosen.find((i) => i.doneOn)?.doneOn;
  form.value = { reference: "", tested: day ? new Date(`${day}T00:00:00`) : null, inspector: props.inspector, notes: "" };
  verdicts.value = {};
  samples.value = {};
  file.value = undefined;
  tried.value = false;
  error.value = "";
  visible.value = true;
}
function attach(e: Event) {
  const input = e.target as HTMLInputElement, next = input.files?.[0];
  input.value = "";
  if (!next) return;
  if (next.size > MAX_FILE) { error.value = "El acta supera los 15 MB."; return; }
  error.value = "";
  file.value = next;
}
async function save() {
  tried.value = true;
  const f = form.value, covers = toCovers(list.value, verdicts.value, samples.value);
  if (!file.value || !f.reference.trim() || !f.tested) { error.value = "Completa los campos marcados."; return; }
  if (!covers.length) { error.value = "Marca al menos un resultado de los que recoge el acta."; return; }
  if (list.value.some((i) => asksSample(i) && samples.value[i.id]?.length !== i.sampleSize)) { error.value = "Indica qué unidades formaban la muestra."; return; }
  const d = f.tested, testedOn = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  saving.value = true;
  error.value = "";
  try {
    const state = await portalInspectionsApi.submit({ reference: f.reference.trim(), testedOn, inspector: f.inspector.trim() || null, notes: f.notes.trim() || null, covers }, file.value);
    visible.value = false;
    emit("sent", state);
  } catch (e) {
    if (e instanceof PortalError && e.status === 401) emit("expired");
    error.value = e instanceof Error ? e.message : "No se ha podido enviar.";
  } finally { saving.value = false; }
}
defineExpose({ open });
</script>

<style scoped>
.ea { display: grid; gap: 1rem; padding-top: 0.3rem; }
.ea small { display: block; color: var(--p-text-muted-color); font-weight: 400; }
.ea-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }
.ea-file { display: flex; grid-column: 1 / -1; align-items: center; justify-content: space-between; gap: 0.9rem; padding: 0.7rem 0.9rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; }
.ea-file span { min-width: 0; overflow-wrap: anywhere; }
.ea-notes { min-height: 8.5rem; }
.invalid { border-color: var(--p-red-400); }
.ea-note { margin: 0 0 0.8rem; color: var(--p-text-muted-color); }
.ea-order { display: grid; gap: 0.7rem; }
.ea-order + .ea-order { margin-top: 1.2rem; }
.ea-order > header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.ea-scroll { max-height: 24rem; overflow: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.ea table { width: 100%; border-collapse: collapse; }
.ea th, .ea td { padding: 0.55rem 0.75rem; text-align: left; }
.ea thead th { position: sticky; top: 0; z-index: 1; min-width: 9rem; background: var(--p-surface-50); vertical-align: bottom; }
.ea tbody tr { border-top: 1px solid var(--p-content-border-color); }
.ea tbody th { white-space: nowrap; }
.ea-verdict { white-space: nowrap; }
/* Sin elegir también se ven como botones: en gris parecían desactivados. */
.ea-verdict :deep(.p-togglebutton:not(.p-togglebutton-checked)) { border-color: var(--p-surface-400); background: var(--p-surface-0); color: var(--p-text-color); }
.ea-verdict :deep(.p-togglebutton:not(.p-togglebutton-checked) .p-togglebutton-content) { background: transparent; }
.ea-verdict :deep(.p-togglebutton:not(.p-togglebutton-checked):hover) { background: var(--p-surface-100); }
.ea-verdict :deep(.p-togglebutton-checked:first-child .p-togglebutton-content) { background: var(--p-green-600); color: #fff; }
.ea-verdict :deep(.p-togglebutton-checked:last-child .p-togglebutton-content) { background: var(--p-red-600); color: #fff; }
@media (max-width: 700px) { .ea-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
