<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="report ? `Añadir a ${report.code}` : 'Registrar acta'" :style="{ width: 'min(1080px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="ac-form" class="ac" novalidate @submit.prevent="save">
      <p v-if="report" class="ac-known"><i class="pi pi-file-check" aria-hidden="true"></i><span><b>{{ report.reference }}, {{ report.body }}</b><small>{{ report.fileName }}. No hace falta subirla otra vez.</small></span></p>
      <Fieldset v-else legend="El acta">
        <div class="ac-grid">
          <FloatLabel variant="on" class="half"><InputText id="ac-body" v-model="form.body" maxlength="160" fluid :invalid="tried && !form.body.trim()" /><label for="ac-body">Organismo o laboratorio *</label></FloatLabel>
          <FloatLabel variant="on" class="half"><InputText id="ac-who" v-model="form.inspector" maxlength="145" fluid /><label for="ac-who">Inspector</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="ac-ref" v-model="form.reference" maxlength="100" fluid :invalid="tried && !form.reference.trim()" /><label for="ac-ref">Número del acta *</label></FloatLabel>
          <FloatLabel variant="on"><DatePicker v-model="form.tested" inputId="ac-tested" dateFormat="dd/mm/yy" :maxDate="now" showIcon fluid :invalid="tried && !form.tested" /><label for="ac-tested">Día de los ensayos *</label></FloatLabel>
          <FloatLabel variant="on"><DatePicker v-model="form.received" inputId="ac-received" dateFormat="dd/mm/yy" :maxDate="now" showIcon fluid :invalid="tried && !form.received" /><label for="ac-received">Día en que se recibe *</label></FloatLabel>
          <div class="ac-file" :class="{ invalid: tried && !file }"><ImgEvidencia v-if="file && isPhoto(file.type)" :file="file" alt="Documento original" size="small" /><span><b>Documento original *</b><small>{{ file ? (isPhoto(file.type) ? "Pulsa la foto para ampliarla" : file.name) : "PDF, JPG o PNG de hasta 15 MB. Se guarda una sola vez." }}</small></span><Button type="button" :label="file ? 'Cambiar' : 'Elegir archivo'" icon="pi pi-paperclip" size="small" outlined @click="picker?.click()" /><input ref="picker" type="file" accept="application/pdf,image/png,image/jpeg" hidden @change="attach" /></div>
        </div>
      </Fieldset>

      <Fieldset legend="Qué ampara">
        <p class="ac-note">Marca solo lo que dice el acta. Lo que dejes sin marcar sigue pendiente.</p>
        <section v-for="o in orders" :key="o.orderId" class="ac-order">
          <header><span><b>{{ o.order }}</b><small>{{ o.productCode }} {{ o.product }}</small></span><span class="ac-quick"><Button v-if="cells(o).length" type="button" label="Todo conforme" icon="pi pi-check" size="small" text @click="mark(o)" /><Button type="button" icon="pi pi-times" text rounded size="small" severity="secondary" :aria-label="`Quitar ${o.order}`" @click="remove(o)" /></span></header>
          <p v-if="!externals(o).length" class="ac-note">Esta orden no tiene inspecciones externas.</p>
          <div v-else class="ac-scroll"><table>
            <thead><tr><th scope="col">Serie o unidad</th><th v-for="c in externals(o)" :key="c.id" scope="col">{{ c.name }}<small>{{ c.phase ?? c.workOrder }}</small></th></tr></thead>
            <tbody><tr v-for="u in rowsOf(o)" :key="u?.id ?? 0"><th scope="row">{{ u ? unitName(u) : "Toda la orden" }}</th>
              <td v-for="c in externals(o)" :key="c.id"><template v-if="c.perUnit === !!u"><small v-if="coverProblem(o, c, u)">{{ coverProblem(o, c, u) }}</small><SelectButton v-else v-model="verdicts[cellKey(c.id, u?.id ?? 0)]" :options="VERDICTS" optionValue="value" dataKey="value" :aria-label="`${c.name}, ${u ? unitName(u) : 'toda la orden'}`" class="ac-verdict"><template #option="{ option }"><i :class="option.icon" aria-hidden="true"></i><span class="sr">{{ option.label }}</span></template></SelectButton></template><span v-else class="ac-none">—</span></td>
            </tr></tbody>
          </table></div>
          <FloatLabel v-for="c in sampled(o)" :key="c.id" variant="on"><MultiSelect v-model="samples[c.id]" :inputId="`ac-s-${c.id}`" :options="alive(o)" :optionLabel="unitName" optionValue="id" :selectionLimit="sampleSize(o, c)" display="chip" :showToggleAll="false" fluid :invalid="tried && samples[c.id]?.length !== sampleSize(o, c)" /><label :for="`ac-s-${c.id}`">Muestra de {{ c.name }}: elige {{ sampleSize(o, c) }} *</label></FloatLabel>
        </section>
        <FloatLabel variant="on" class="ac-add"><AutoComplete v-model="wanted" inputId="ac-order" :suggestions="found" :optionLabel="(x) => (typeof x === 'string' ? x : x.order)" dropdown completeOnFocus fluid :delay="300" @complete="search($event.query)" @optionSelect="add($event.value.id)"><template #option="{ option }"><span class="ac-option"><b>{{ option.order }}</b><small>{{ option.productCode }} {{ option.product }}</small></span></template><template #empty>Ninguna orden coincide.</template></AutoComplete><label for="ac-order">{{ orders.length ? "Añadir otra orden" : "Orden, artículo o número de serie" }}</label></FloatLabel>
        <p class="ac-key"><span><i class="pi pi-check" aria-hidden="true"></i> Conforme</span><span><i class="pi pi-times" aria-hidden="true"></i> No conforme</span></p>
      </Fieldset>

      <Fieldset v-if="toMeasure.length" legend="Mediciones">
        <Message v-if="lacking" severity="info" :closable="false" class="ac-lack">Puedes registrar el acta ahora y pasar después las obligatorias. Hasta entonces no se podrá validar.</Message>
        <div class="ac-measures"><MedicionesActa v-for="m in toMeasure" :key="m.control.id" v-model:values="measures[m.control.id]" v-model:tools="tools[m.control.id]" :control="m.control" :units="m.units" :required="transcribes(m.control)" :tried="false" /></div>
      </Fieldset>
      <FloatLabel v-if="!report" variant="on"><Textarea id="ac-notes" v-model="form.notes" rows="2" autoResize maxlength="1000" fluid /><label for="ac-notes">Notas</label></FloatLabel>
      <Message v-if="refused" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">{{ refused === 1 ? "Un resultado no conforme abrirá su incidencia." : `${refused} resultados no conformes abrirán su incidencia.` }} Lo afectado queda detenido hasta decidir.</Message>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><span v-if="chosen" class="ac-count">{{ chosen === 1 ? "1 resultado" : `${chosen} resultados` }}</span><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button :label="report ? 'Añadir' : 'Registrar acta'" icon="pi pi-check" type="submit" form="ac-form" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AutoComplete from "primevue/autocomplete";
import ImgEvidencia from "./Img_Evidencia.vue";
import { isPhoto } from "@/services/Calidad/openEvidence";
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
import { MAX_FILE } from "@/services/Calidad/certificateRecordsApi";
import { anyMeasure, blankMeasures, cellKey, coverProblem, externals, listMeasures, measurable, transcribes, type Cover, type Measures, type ReportDetail } from "@/services/Calidad/inspectionReports";
import { isoDay, outside, qualityApi, qualityMessage, unitName, type OrderControl, type OrderControls, type TestOrder, type Unit } from "@/services/Calidad/qualityControlsApi";
import MedicionesActa from "./Pn_MedicionesActa.vue";

/** Un acta y todo lo que ampara: se sube una vez y se marca, ensayo a ensayo y serie a serie, qué declara. */
export type ReportStart = { orderId?: number; body?: string | null; inspector?: string | null; testedOn?: string | null; report?: ReportDetail };
const emit = defineEmits<{ saved: [report: ReportDetail] }>();
const VERDICTS = [{ value: true, label: "Conforme", icon: "pi pi-check" }, { value: false, label: "No conforme", icon: "pi pi-times" }];
const visible = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const report = ref<ReportDetail>();
const orders = ref<OrderControls[]>([]);
const file = ref<File>();
const picker = ref<HTMLInputElement>();
const now = new Date();
const blank = () => ({ body: "", inspector: "", reference: "", tested: null as Date | null, received: new Date() as Date | null, notes: "" });
const form = ref(blank());
/** Veredicto de cada celda; sin valor, el acta no la ampara. */
const verdicts = ref<Record<string, boolean | null>>({});
const samples = ref<Record<number, number[]>>({});
const measures = ref<Record<number, Record<number, Measures>>>({});
const tools = ref<Record<number, Record<string, string>>>({});
const wanted = ref<TestOrder | string | null>(null);
const found = ref<TestOrder[]>([]);
const alive = (o: OrderControls) => o.units.filter((u) => !u.scrapped);
/** Una fila por unidad y, si algún ensayo es de toda la orden, otra para ella. */
const rowsOf = (o: OrderControls): (Unit | null)[] => [...(externals(o).some((c) => c.perUnit) ? alive(o) : []), ...(externals(o).some((c) => !c.perUnit) ? [null] : [])];
const cells = (o: OrderControls) => externals(o).flatMap((c) => rowsOf(o).filter((u) => c.perUnit === !!u && !coverProblem(o, c, u)).map((u) => ({ control: c, unit: u, key: cellKey(c.id, u?.id ?? 0) })));
const marked = computed(() => orders.value.flatMap((o) => cells(o).filter((x) => typeof verdicts.value[x.key] === "boolean").map((x) => ({ ...x, order: o, ok: verdicts.value[x.key]! }))));
const chosen = computed(() => marked.value.length);
const refused = computed(() => marked.value.filter((m) => !m.ok).length);
const sampleSize = (o: OrderControls, c: OrderControl) => Math.min(c.sampleSize ?? 1, alive(o).length);
const sampled = (o: OrderControls) => externals(o).filter((c) => c.scope === "SOME" && c.place !== "LAB" && typeof verdicts.value[cellKey(c.id, 0)] === "boolean");
/** Ensayos conformes que tienen mediciones configuradas. */
const toMeasure = computed(() => [...new Set(marked.value.filter((m) => m.ok && measurable(m.control).length).map((m) => m.control))].map((control) => {
  return { control, units: marked.value.filter((m) => m.ok && m.control === control).map((m) => m.unit) };
}));
// Cada unidad conforme tiene dónde anotar sus mediciones antes de que se pinte.
watch(toMeasure, (list) => { for (const { control, units } of list) { const own = (measures.value[control.id] ??= {}); for (const u of units) own[u?.id ?? 0] ??= blankMeasures(control); tools.value[control.id] ??= {}; } }, { flush: "sync" });
const lacking = computed(() => toMeasure.value.some((m) => transcribes(m.control)));
function mark(o: OrderControls) { for (const x of cells(o)) verdicts.value[x.key] ??= true; }
function remove(o: OrderControls) { for (const c of externals(o)) for (const u of rowsOf(o)) delete verdicts.value[cellKey(c.id, u?.id ?? 0)]; orders.value = orders.value.filter((x) => x !== o); }
async function search(query: string) { try { found.value = (await qualityApi.orders(query)).filter((x) => !orders.value.some((o) => o.orderId === x.id)); } catch (e) { found.value = []; error.value = qualityMessage(e); } }
async function add(id: number) {
  wanted.value = null;
  if (orders.value.some((o) => o.orderId === id)) return;
  try { const o = await qualityApi.order(id); if (!orders.value.some((x) => x.orderId === id)) orders.value.push(o); } catch (e) { error.value = qualityMessage(e); }
}
function open(start: ReportStart = {}) {
  report.value = start.report;
  form.value = { ...blank(), body: start.body ?? "", inspector: start.inspector ?? "", tested: start.testedOn ? new Date(`${start.testedOn}T00:00:00`) : null };
  orders.value = [];
  verdicts.value = {};
  samples.value = {};
  measures.value = {};
  tools.value = {};
  file.value = undefined;
  tried.value = false;
  error.value = "";
  visible.value = true;
  if (start.orderId) void add(start.orderId);
}
function attach(e: Event) {
  const input = e.target as HTMLInputElement, next = input.files?.[0];
  input.value = "";
  if (!next) return;
  if (next.size > MAX_FILE) { error.value = "El acta supera los 15 MB."; return; }
  error.value = "";
  file.value = next;
}
/** Una entrada por ensayo y veredicto. */
function covers(): Cover[] {
  const out: Cover[] = [];
  for (const o of orders.value) for (const c of externals(o)) for (const ok of [true, false]) {
    const mine = marked.value.filter((m) => m.control === c && m.ok === ok);
    if (!mine.length) continue;
    const cover: Cover = { controlId: c.id, conforming: ok, unitIds: c.perUnit ? mine.map((m) => m.unit!.id) : c.scope === "SOME" ? (c.place === "LAB" ? alive(o).filter((u) => outside(c).includes(u.id) || c.inspections.some((v) => v.status === "OPEN" && v.units.some((x) => x.unitId === u.id && x.outAt))).map((u) => u.id) : (samples.value[c.id] ?? [])) : [] };
    const own = measures.value[c.id];
    if (ok && own) {
      if (c.perUnit) cover.unitValues = mine.filter((m) => anyMeasure(own[m.unit!.id])).map((m) => ({ unitId: m.unit!.id, values: listMeasures(own[m.unit!.id]) }));
      else if (own[0] && anyMeasure(own[0])) cover.values = listMeasures(own[0]);
      cover.instruments = Object.entries(tools.value[c.id] ?? {}).filter(([, v]) => v?.trim()).map(([name, reference]) => ({ name, reference: reference.trim() }));
    }
    out.push(cover);
  }
  return out;
}
async function save() {
  tried.value = true;
  const f = form.value;
  if (!report.value && (!f.body.trim() || !f.reference.trim() || !f.tested || !f.received || !file.value)) { error.value = "Completa los campos marcados."; return; }
  if (!report.value && f.tested! > f.received!) { error.value = "El acta no puede recibirse antes de hacer los ensayos."; return; }
  if (!chosen.value) { error.value = "Marca al menos un ensayo de los que ampara el acta."; return; }
  if (orders.value.some((o) => sampled(o).some((c) => samples.value[c.id]?.length !== sampleSize(o, c)))) { error.value = "Indica qué unidades formaban la muestra."; return; }
  saving.value = true;
  error.value = "";
  try {
    const saved = report.value ? await qualityApi.extendReport(report.value.id, covers()) : await qualityApi.registerReport({ body: f.body.trim(), inspector: f.inspector.trim() || null, reference: f.reference.trim(), testedOn: isoDay(f.tested!), receivedOn: isoDay(f.received!), notes: f.notes.trim() || null, covers: covers() }, file.value!);
    visible.value = false;
    emit("saved", saved);
  } catch (e) { error.value = qualityMessage(e); } finally { saving.value = false; }
}
defineExpose({ open });
</script>

<style scoped>
.ac { display: grid; gap: 1rem; padding-top: 0.3rem; }
.ac small { display: block; color: var(--p-text-muted-color); font-weight: 400; }
.ac-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 1rem; }
.ac-grid > * { grid-column: span 2; }
.ac-grid > .half { grid-column: span 3; }
.ac-grid > .ac-file { grid-column: 1 / -1; }
.ac-file, .ac-known { display: flex; align-items: center; gap: 0.9rem; margin: 0; padding: 0.7rem 0.9rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; }
.ac-file { justify-content: space-between; }
.ac-file span { min-width: 0; overflow-wrap: anywhere; }
.ac-known { border-style: solid; background: var(--p-primary-50); }
.ac-known i { color: var(--p-primary-700); font-size: 1.3rem; }
.invalid { border-color: var(--p-red-400); }
.ac-note { margin: 0 0 0.8rem; color: var(--p-text-muted-color); }
.ac-order { display: grid; gap: 0.7rem; margin-bottom: 1.2rem; }
.ac-order > header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.ac-quick { display: inline-flex; align-items: center; white-space: nowrap; }
.ac-scroll { max-height: 24rem; overflow: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.ac table { width: 100%; border-collapse: collapse; }
.ac th, .ac td { padding: 0.5rem 0.75rem; text-align: left; }
.ac thead th { position: sticky; top: 0; z-index: 1; min-width: 8rem; background: var(--p-surface-50); vertical-align: bottom; }
.ac tbody tr { border-top: 1px solid var(--p-content-border-color); }
.ac tbody th { white-space: nowrap; }
.ac-none { color: var(--p-text-muted-color); }
.ac-verdict :deep(.p-togglebutton-content) { padding: 0.25rem 0.7rem; }
.ac-verdict :deep(.p-togglebutton-checked:first-child .p-togglebutton-content) { background: var(--p-green-600); color: #fff; }
.ac-verdict :deep(.p-togglebutton-checked:last-child .p-togglebutton-content) { background: var(--p-red-600); color: #fff; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.ac-add { max-width: 30rem; }
.ac-option { display: grid; }
.ac-key { display: flex; gap: 1.2rem; margin: 0.8rem 0 0; color: var(--p-text-muted-color); font-size: 0.88rem; }
.ac-measures { display: grid; gap: 1.4rem; }
.ac-lack { margin-bottom: 1rem; }
.ac-count { align-self: center; margin-right: 0.6rem; color: var(--p-text-muted-color); }
@media (max-width: 700px) { .ac-grid > *, .ac-grid > .half { grid-column: 1 / -1; } }
</style>
