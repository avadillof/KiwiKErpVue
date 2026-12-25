<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="data ? `Controles de ${data.order}` : 'Controles de calidad'" :style="{ width: 'min(1080px, 96vw)' }" :draggable="false" :closable="!busy">
    <Skeleton v-if="!data && !failed" height="20rem" />
    <Message v-else-if="failed" severity="error" :closable="false">{{ failed }}</Message>
    <Message v-else-if="!control" severity="info" :closable="false">Esta orden no tiene controles de calidad.</Message>
    <div v-else-if="data" class="qo">
      <p class="qo-product"><b>{{ data.productCode }}</b> {{ data.product }}</p>
      <Tabs v-if="data.controls.length > 1" :value="String(control.id)" @update:value="(v) => pick(Number(v))"><TabList><Tab v-for="c in data.controls" :key="c.id" :value="String(c.id)">{{ c.name }}<small class="tab-phase">{{ c.phase ?? c.workOrder }}</small></Tab></TabList></Tabs>
      <header class="qo-head"><div><h3>{{ control.name }}</h3><small>{{ control.workOrder }}, {{ control.phase }}. {{ control.byQuality ? "Lo valida Calidad." : control.external ? "Basta con el acta del organismo." : "Basta con que esté dentro de los límites." }}</small></div><span v-if="control.perUnit && units.length" class="qo-count"><b>{{ good }}</b> de {{ units.length }} {{ control.external ? "resueltas" : "conformes" }}</span></header>
      <Message v-if="control.instructions" severity="secondary" :closable="false" icon="pi pi-info-circle">{{ control.instructions }}</Message>
      <Convocatorias v-if="control.external" :order="data" :control="control" :canManage="canManage" :canResolve="canResolve" :open="live" @step="(s, v) => step?.open(s, data!, control!, v, unitId)" @cancel="cancel" />
      <Message v-if="notStarted" severity="warn" :closable="false" icon="pi pi-play">{{ control.external ? `El resultado se anota cuando se haya iniciado ${control.workOrder}.` : `Inicia ${control.workOrder} para anotar resultados.` }}{{ control.perUnit && !units.length ? " Al iniciarla se identifica cada unidad." : "" }}</Message>

      <div v-else class="qo-body" :class="{ whole: !control.perUnit }">
        <nav v-if="control.perUnit" class="qo-units" aria-label="Unidades">
          <button v-for="u in units" :key="u.id" type="button" :aria-pressed="u.id === unitId" @click="choose(u.id)"><b>{{ unitName(u) }}</b><Tag :value="stateOf(u).label" :severity="stateOf(u).severity" /></button>
        </nav>
        <section class="qo-work">
          <h4 v-if="unit">{{ unit.serial ? `Serie ${unit.serial}` : `Unidad ${unit.number}` }}</h4>

          <Message v-if="unit?.scrapped" severity="secondary" :closable="false">Desechada: ya no cuenta en la orden.</Message>
          <Message v-else-if="unit && !control.arriving.includes(unit.id)" severity="warn" :closable="false">Todavía no ha superado los controles de las fases anteriores.</Message>
          <Message v-else-if="canRecord && isPending && open && blocked" severity="secondary" :closable="false" icon="pi pi-info-circle">{{ blocked }}</Message>
          <form v-else-if="canRecord && isPending && open" class="qo-form" novalidate @submit.prevent="record">
            <Message v-if="last" severity="warn" :closable="false" icon="pi pi-refresh">Hay que repetirlo. Este será el intento {{ last.attempt + 1 }}.</Message>
            <div v-for="p in control.points" :key="p.position" class="qo-point">
              <label :id="`qv-l${p.position}`" :for="`qv-${p.position}`"><b>{{ p.name }}</b><small v-if="!control.external || p.kind !== 'CHECK'">{{ limits(p) }}</small></label>
              <InputGroup v-if="p.kind === 'NUMBER'"><InputNumber v-model="values[p.position].number" :inputId="`qv-${p.position}`" :maxFractionDigits="6" locale="es-ES" :invalid="tried && values[p.position].number == null" /><InputGroupAddon v-if="p.unit">{{ p.unit }}</InputGroupAddon></InputGroup>
              <SelectButton v-else-if="p.kind === 'CHECK'" v-model="values[p.position].check" :options="control.external ? VERDICT : YESNO" optionLabel="label" optionValue="value" :aria-labelledby="`qv-l${p.position}`" :invalid="tried && values[p.position].check == null" />
              <InputText v-else :id="`qv-${p.position}`" v-model="values[p.position].text" maxlength="500" :invalid="tried && !values[p.position].text?.trim()" />
            </div>
            <FloatLabel v-if="control.scope === 'SOME' && control.place !== 'LAB'" variant="on"><MultiSelect v-model="sample" inputId="qv-sample" :options="alive" :optionLabel="unitName" optionValue="id" :selectionLimit="sampleSize" display="chip" :showToggleAll="false" fluid :invalid="tried && sample.length !== sampleSize" /><label for="qv-sample">Unidades inspeccionadas, {{ sampleSize }} *</label></FloatLabel>
            <div v-if="control.external" class="qo-extra three">
              <FloatLabel variant="on"><DatePicker v-model="act.on" inputId="qv-on" dateFormat="dd/mm/yy" :maxDate="new Date()" showIcon fluid :invalid="tried && !act.on" /><label for="qv-on">Fecha del acta *</label></FloatLabel>
              <FloatLabel variant="on"><InputText id="qv-ref" v-model="act.reference" maxlength="100" fluid /><label for="qv-ref">Número del acta</label></FloatLabel>
              <FloatLabel variant="on"><InputText id="qv-who" v-model="act.inspector" maxlength="145" fluid /><label for="qv-who">Inspector</label></FloatLabel>
              <FloatLabel variant="on" class="all"><InputText id="qv-notes" v-model="notes" maxlength="1000" fluid /><label for="qv-notes">Notas</label></FloatLabel>
            </div>
            <div v-else class="qo-extra">
              <FloatLabel variant="on"><InputText id="qv-inst" v-model="instrument" maxlength="145" fluid :invalid="tried && control.needsInstrument && !instrument.trim()" /><label for="qv-inst">Instrumento de medida{{ control.needsInstrument ? " *" : "" }}</label></FloatLabel>
              <FloatLabel variant="on"><InputText id="qv-notes" v-model="notes" maxlength="1000" fluid /><label for="qv-notes">Notas</label></FloatLabel>
            </div>
            <div class="qo-files" :class="{ invalid: tried && control.needsFile && !files.length }">
              <span><b>{{ control.external ? "Acta o certificado" : "Evidencias" }}{{ control.needsFile ? " *" : "" }}</b><small v-if="!files.length">PDF, JPG o PNG, hasta 5 archivos de 15 MB.</small><small v-for="(f, i) in files" :key="i" class="file">{{ f.name }}<button type="button" :aria-label="`Quitar ${f.name}`" @click="files.splice(i, 1)"><i class="pi pi-times" aria-hidden="true"></i></button></small></span>
              <Button type="button" label="Añadir" icon="pi pi-paperclip" size="small" outlined @click="picker?.click()" />
              <input ref="picker" type="file" multiple accept="application/pdf,image/png,image/jpeg" hidden @change="attach" />
            </div>
            <label v-if="others.length" class="qo-all"><Checkbox v-model="all" binary /><span>{{ others.length === 1 ? "Anotar lo mismo en la otra que falta" : `Anotar lo mismo en las otras ${others.length} que faltan` }}</span></label>
            <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
            <Button type="submit" label="Guardar resultado" icon="pi pi-check" :loading="busy" class="qo-save" />
          </form>
          <Message v-else-if="isPending" severity="info" :closable="false">Sin resultado todavía.</Message>

          <div v-if="last?.state === 'WAITING' && canResolve && open" class="qo-decide"><span>Cumple los límites. Falta que lo valides.</span><Button label="No validar" icon="pi pi-times" severity="danger" outlined size="small" :disabled="busy" @click="refuse(last)" /><Button label="Validar" icon="pi pi-check" size="small" :loading="busy" @click="accept(last)" /></div>
          <div v-if="incident && last?.state === 'NOK'" class="qo-decide bad"><span>No conforme, incidencia {{ incident.code }}. {{ choices.length && open ? "Decide qué se hace." : "Calidad tiene que decidir qué se hace." }}</span><Button v-if="choices.length && open" label="Decidir" icon="pi pi-directions" size="small" :disabled="busy" @click="decide" /></div>

          <ol v-if="history.length" class="qo-history">
            <li v-for="r in history" :key="r.id">
              <header><b>Intento {{ r.attempt }}</b><Tag :value="RESULT[r.state].label" :severity="RESULT[r.state].severity" /><small>{{ stamp(r.madeAt) }}, {{ r.madeBy }}</small></header>
              <dl><div v-for="v in r.values" :key="v.position" :class="{ bad: v.conforming === false }"><dt>{{ point(v.position)?.name }}</dt><dd>{{ v.number != null ? `${plain(v.number)}${point(v.position)?.unit ? ` ${point(v.position)!.unit}` : ""}` : (v.text ?? (v.conforming ? "Cumple" : "No cumple")) }}</dd></div><div v-if="r.instrument"><dt>Instrumento</dt><dd>{{ r.instrument }}</dd></div><div v-if="r.inspectedOn"><dt>Fecha del acta</dt><dd>{{ day(r.inspectedOn) }}</dd></div><div v-if="r.reference"><dt>Acta</dt><dd>{{ r.reference }}</dd></div><div v-if="r.inspector"><dt>{{ r.state === "WAIVED" ? "Renuncia de" : "Inspector" }}</dt><dd>{{ r.inspector }}</dd></div><div v-if="r.sample.length"><dt>Muestra</dt><dd>{{ units.filter((u) => r.sample.includes(u.id)).map(unitName).join(", ") }}</dd></div></dl>
              <p v-if="r.notes">{{ r.notes }}</p>
              <p v-if="r.reviewedBy"><b>{{ r.state === "NOK" || r.reviewNote ? "No validado" : "Validado" }} por {{ r.reviewedBy }}</b>, {{ stamp(r.reviewedAt!) }}{{ r.reviewNote ? `: ${r.reviewNote}` : "" }}</p>
              <Button v-for="f in r.files" :key="f.id" :label="f.name" icon="pi pi-paperclip" text size="small" @click="see(f.id)" />
            </li>
          </ol>
        </section>
      </div>
    </div>
    <DlgMotivo ref="ask" />
    <DlgAccion ref="step" @saved="(d, summary) => put(d, summary, true)" />
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text :disabled="busy" @click="visible = false" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputGroup from "primevue/inputgroup";
import InputGroupAddon from "primevue/inputgroupaddon";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { MAX_FILE } from "@/services/Calidad/certificateRecordsApi";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { decisions, isoDay, latest, limits, outside, passes, pending, qualityApi, qualityMessage, RESULT, unitName, type Decision, type OrderControls, type Result, type Unit, type Visit } from "@/services/Calidad/qualityControlsApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgAccion from "./Dlg_AccionInspeccion.vue";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";
import Convocatorias from "./Pn_Convocatorias.vue";

/** Controles de una orden: anotar resultados por unidad, validarlos y decidir sobre lo no conforme. Lo usan el taller y Calidad. */
const emit = defineEmits<{ changed: [] }>();
const toast = useToast();
const security = useSecurityStore();
const canResolve = computed(() => security.hasPermission(PERM.QUALITY_RESOLVE));
/** Lo de un organismo externo lo registra quien lleva los certificados, no el taller. */
const canManage = computed(() => canResolve.value || security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canRecord = computed(() => (control.value?.external ? canManage.value : canResolve.value || security.hasPermission(PERM.MANUFACTURING_EXECUTION)));
const choices = computed(() => decisions(canResolve.value, security.hasPermission(PERM.QUALITY_CONCESSION)));
const VERDICT = [{ value: true, label: "Conforme" }, { value: false, label: "No conforme" }];
const YESNO = [{ value: true, label: "Cumple" }, { value: false, label: "No cumple" }];
const visible = ref(false);
const data = ref<OrderControls>();
const failed = ref("");
const busy = ref(false);
const controlId = ref<number>();
const unitId = ref<number | null>(null);
const values = ref<Record<number, { number: number | null; check: boolean | null; text: string | null }>>({});
const instrument = ref("");
const notes = ref("");
const files = ref<File[]>([]);
const picker = ref<HTMLInputElement>();
const all = ref(false);
const tried = ref(false);
const error = ref("");
const control = computed(() => data.value?.controls.find((c) => c.id === controlId.value));
const units = computed(() => data.value?.units ?? []);
const unit = computed(() => (control.value?.perUnit ? units.value.find((u) => u.id === unitId.value) : undefined));
const key = computed(() => (control.value?.perUnit ? unitId.value : null));
const last = computed(() => (control.value ? latest(control.value, key.value) : undefined));
const history = computed(() => control.value?.results.filter((r) => r.unitId === key.value) ?? []);
const incident = computed(() => control.value?.incidents.find((i) => i.unitId === key.value && i.status === "OPEN"));
/** El certificado de un control documental puede llegar con la orden terminada y la unidad ya en Almacén. */
const live = computed(() => data.value?.status === "CONFIRMED" || (data.value?.status === "FINISHED" && control.value?.mode === "DOCUMENT"));
const open = computed(() => live.value && !unit.value?.scrapped && (!unit.value?.delivered || control.value?.mode === "DOCUMENT"));
const alive = computed(() => units.value.filter((u) => !u.scrapped));
const sampleSize = computed(() => Math.min(control.value?.sampleSize ?? 1, alive.value.length));
const act = ref({ on: new Date() as Date | null, reference: "", inspector: "" });
const sample = ref<number[]>([]);
/** Unidades que ya han salido al laboratorio con una convocatoria sin cerrar, o que siguen allí. */
const sent = (id: number) => !!control.value?.inspections.some((v) => v.units.some((u) => u.unitId === id && u.outAt && (v.status === "OPEN" || !u.backAt)));
const sentSample = computed(() => alive.value.filter((u) => sent(u.id)).map((u) => u.id));
const blocked = computed(() => {
  const c = control.value;
  if (c?.place === "LAB") return (c.perUnit ? sent(unitId.value!) : sentSample.value.length) ? "" : "El resultado se anota después de registrar la salida al laboratorio.";
  return c?.place === "SPECIMEN" && !c.inspections.some((v) => v.status === "OPEN" && v.specimenAt && (v.whole || v.units.some((u) => u.unitId === unitId.value))) ? "El resultado se anota después de registrar qué probeta se ha extraído y a dónde va." : "";
});
const isPending = computed(() => !!control.value && pending(control.value, key.value) && !unit.value?.scrapped);
const notStarted = computed(() => !!control.value && (["PENDING", "READY"].includes(control.value.status) || (control.value.perUnit && !units.value.length)));
const good = computed(() => units.value.filter((u) => !u.scrapped && passes(latest(control.value!, u.id))).length);
/** Las que faltan y pueden llevar el mismo resultado: solo si no hay medidas, que son de cada unidad. */
const others = computed(() => (control.value?.perUnit && !control.value.points.some((p) => p.kind === "NUMBER") ? units.value.filter((u) => u.id !== unitId.value && !u.scrapped && (!u.delivered || control.value!.mode === "DOCUMENT") && control.value!.arriving.includes(u.id) && pending(control.value!, u.id) && (control.value!.place !== "LAB" || sent(u.id))) : []));
const point = (position: number) => control.value?.points.find((p) => p.position === position);
const plain = (v: number) => Number(v).toLocaleString("es-ES", { maximumFractionDigits: 6 });
const stamp = (iso: string) => new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
function stateOf(u: Unit) { if (u.scrapped) return { label: "Desechada", severity: "secondary" }; if (outside(control.value!).includes(u.id)) return { label: "Fuera", severity: "info" }; const r = latest(control.value!, u.id); return r ? RESULT[r.state] : { label: "Por hacer", severity: "secondary" }; }
function reset() {
  values.value = Object.fromEntries((control.value?.points ?? []).map((p) => [p.position, { number: null, check: null, text: null }]));
  notes.value = error.value = "";
  files.value = [];
  all.value = tried.value = false;
  sample.value = [];
  act.value = { on: new Date(), reference: act.value.reference, inspector: act.value.inspector };
}
function choose(id: number | null) { unitId.value = id; reset(); }
/** La siguiente que pide algo: por hacer, por validar o por decidir. */
function next() {
  const c = control.value;
  if (!c?.perUnit) return null;
  const alive = units.value.filter((u) => !u.scrapped);
  return (alive.find((u) => c.arriving.includes(u.id) && pending(c, u.id)) ?? alive.find((u) => ["WAITING", "NOK"].includes(latest(c, u.id)?.state ?? "")) ?? units.value[0])?.id ?? null;
}
function pick(id: number) { controlId.value = id; instrument.value = ""; act.value.reference = act.value.inspector = ""; choose(next()); }
let turn = 0;
async function show(orderId: number, wanted?: { controlId?: number; workOrderId?: number }) {
  const mine = ++turn;
  data.value = undefined;
  failed.value = "";
  visible.value = true;
  try {
    const d = await qualityApi.order(orderId);
    if (mine !== turn) return;
    data.value = d;
    const c = d.controls.find((x) => x.id === wanted?.controlId || x.workOrderId === wanted?.workOrderId) ?? d.controls.find((x) => ["IN_PROGRESS", "PAUSED"].includes(x.status)) ?? d.controls[0];
    if (c) pick(c.id);
  } catch (e) { if (mine === turn) failed.value = qualityMessage(e); }
}
function put(d: OrderControls, summary: string, forward: boolean) {
  data.value = d;
  toast.add({ severity: "success", summary, life: 3000 });
  choose(forward ? next() : unitId.value);
  emit("changed");
}
function attach(e: Event) {
  const input = e.target as HTMLInputElement, added = [...(input.files ?? [])];
  input.value = "";
  if (added.some((f) => f.size > MAX_FILE)) { error.value = "Cada archivo admite hasta 15 MB."; return; }
  if (files.value.length + added.length > 5) { error.value = "Adjunta hasta 5 archivos."; return; }
  error.value = "";
  files.value.push(...added);
}
async function record() {
  tried.value = true;
  const c = control.value!;
  if (c.points.some((p) => { const v = values.value[p.position]; return p.kind === "NUMBER" ? v.number == null : p.kind === "CHECK" ? v.check == null : !v.text?.trim(); }) || (c.needsInstrument && !instrument.value.trim()) || (c.needsFile && !files.value.length) || (c.external && !act.value.on) || (c.scope === "SOME" && c.place !== "LAB" && sample.value.length !== sampleSize.value)) { error.value = "Completa los campos marcados."; return; }
  busy.value = true;
  error.value = "";
  try {
    const ids = c.perUnit ? [unitId.value!, ...(all.value ? others.value.map((u) => u.id) : [])] : c.scope === "SOME" ? (c.place === "LAB" ? sentSample.value : sample.value) : [], before = key.value;
    const d = await qualityApi.record({ controlId: c.id, unitIds: ids, values: c.points.map((p) => ({ position: p.position, ...values.value[p.position] })), instrument: instrument.value.trim() || null, notes: notes.value.trim() || null, ...(c.external ? { inspectedOn: isoDay(act.value.on!), reference: act.value.reference.trim() || null, inspector: act.value.inspector.trim() || null } : {}) }, files.value);
    const state = latest(d.controls.find((x) => x.id === c.id)!, before)?.state ?? "OK";
    // Si no cumple, se queda en ella para que se vea; si va bien, pasa a la siguiente.
    put(d, state === "NOK" ? "No conforme: guardado y avisado a Calidad" : state === "WAITING" ? "Guardado, por validar" : "Conforme", state !== "NOK");
  } catch (e) { error.value = qualityMessage(e); } finally { busy.value = false; }
}
async function accept(r: Result) {
  busy.value = true;
  try { put(await qualityApi.review(r.id, true, null), "Validado", true); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: qualityMessage(e), life: 6000 }); } finally { busy.value = false; }
}
const ask = ref<InstanceType<typeof DlgMotivo>>();
const step = ref<InstanceType<typeof DlgAccion>>();
const cancel = (v: Visit) => ask.value?.open({ title: "Anular la convocatoria", action: "Anular", danger: true, warning: `Se anula la de ${v.body}. La inspección sigue pendiente.`, run: async ({ reason }) => put(await qualityApi.visit(v, "cancel", { reason }), "Convocatoria anulada", false) });
const refuse = (r: Result) => ask.value?.open({ title: "No validar el resultado", action: "No validar", danger: true, warning: "Queda como no conforme y se abre una incidencia. Después decides qué se hace.", run: async ({ reason }) => put(await qualityApi.review(r.id, false, reason), "Marcado como no conforme", false) });
function decide() {
  const i = incident.value!;
  ask.value?.open({ title: `Decidir sobre ${unit.value ? unitName(unit.value) : "la orden de trabajo"}`, action: "Guardar decisión", choices: choices.value, choicesLabel: "Qué se hace", warning: unit.value ? "El resultado fallido se conserva. Las demás unidades siguen su curso." : "Afecta a toda la orden. El resultado fallido se conserva.", materials: () => qualityApi.scrapMaterials(i.id), run: async ({ reason, choice, used }) => put(await qualityApi.dispose(i.id, i.version, choice as Decision, reason, used), "Decisión guardada", false) });
}
async function see(id: number) {
  const tab = window.open("", "_blank");
  try { const url = URL.createObjectURL(await qualityApi.file(id)); if (tab) tab.location.href = url; else window.open(url, "_blank"); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  catch (e) { tab?.close(); toast.add({ severity: "error", summary: "No se ha podido abrir", detail: qualityMessage(e), life: 6000 }); }
}
defineExpose({ show });
</script>

<style scoped>
.qo { display: grid; gap: 0.9rem; }
.qo p, .qo h3, .qo h4 { margin: 0; }
.qo small { color: var(--p-text-muted-color); }
.tab-phase { display: block; font-weight: 400; }
.qo-head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 0.5rem 1rem; }
.qo-head h3 { font-size: 1.1rem; }
.qo-count b { font-size: 1.25rem; }
.qo-body { display: grid; grid-template-columns: 17rem minmax(0, 1fr); gap: 1.25rem; align-items: start; }
.qo-body.whole { grid-template-columns: minmax(0, 1fr); }
.qo-units { display: grid; align-content: start; max-height: 30rem; overflow-y: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.qo-units button { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; min-height: 2.9rem; padding: 0.4rem 0.75rem; border: 0; background: none; color: inherit; font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.qo-units button + button { border-top: 1px solid var(--p-content-border-color); }
.qo-units button[aria-pressed="true"] { background: var(--p-primary-50); box-shadow: inset 3px 0 0 var(--p-primary-color); }
.qo-units button:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: -2px; }
.qo-work, .qo-form { display: grid; gap: 0.9rem; min-width: 0; }
.qo-point { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 15rem); align-items: center; gap: 0.75rem; }
.qo-point label { display: grid; }
.qo-point :deep(.p-selectbutton) { justify-self: start; }
.qo-point :deep(.p-inputnumber), .qo-point :deep(.p-inputnumber-input), .qo-point > .p-inputtext { width: 100%; min-width: 0; }
.qo-point :deep(.p-inputgroupaddon) { white-space: nowrap; }
.qo-extra { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.9rem; }
.qo-extra.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.qo-extra .all { grid-column: 1 / -1; }
.qo-files { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.7rem 0.9rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; }
.qo-files.invalid { border-color: var(--p-red-400); }
.qo-files span { display: grid; min-width: 0; overflow-wrap: anywhere; }
.qo-files .file { display: flex; align-items: center; gap: 0.3rem; }
.qo-files .file button { padding: 0.25rem; border: 0; background: none; color: inherit; cursor: pointer; }
.qo-all { display: flex; align-items: center; gap: 0.6rem; }
.qo-save { justify-self: end; }
.qo-decide { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding: 0.75rem 0.9rem; border-radius: 10px; background: var(--p-blue-50); }
.qo-decide span { flex: 1 1 14rem; }
.qo-decide.bad { background: var(--p-red-50); }
.qo-history { display: grid; margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.qo-history li { display: grid; justify-items: start; gap: 0.45rem; padding: 0.8rem 1rem; }
.qo-history li + li { border-top: 1px solid var(--p-content-border-color); }
.qo-history header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
.qo-history dl { display: flex; flex-wrap: wrap; gap: 0.4rem 1.6rem; margin: 0; }
.qo-history dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
.qo-history dd { margin: 0; font-weight: 600; }
.qo-history .bad dd { color: var(--p-red-700); }
@media (max-width: 760px) { .qo-body, .qo-point, .qo-extra, .qo-extra.three { grid-template-columns: minmax(0, 1fr); } .qo-units { max-height: 12rem; } }
</style>
