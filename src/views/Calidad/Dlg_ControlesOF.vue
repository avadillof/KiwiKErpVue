<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="starting ? `Antes de iniciar ${shown[0]?.workOrder ?? 'la orden de trabajo'}` : data ? `Controles de ${data.order}` : 'Controles de calidad'" :style="{ width: 'min(1080px, 96vw)' }" :draggable="false" :closable="!busy">
    <Skeleton v-if="!data && !failed" height="20rem" />
    <Message v-else-if="failed" severity="error" :closable="false">{{ failed }}</Message>
    <Message v-else-if="!control" severity="info" :closable="false">Esta orden no tiene controles de calidad.</Message>
    <div v-else-if="data" class="qo">
      <p class="qo-product"><b>{{ data.productCode }}</b> {{ data.product }}</p>
      <Message v-if="starting" :severity="ready ? 'success' : 'info'" :closable="false" :icon="ready ? 'pi pi-check-circle' : 'pi pi-list-check'">{{ ready ? "Controles previos completos. Ya puedes iniciarla." : startText }}</Message>
      <Tabs v-if="shown.length > 1" :value="String(control.id)" @update:value="(v) => pick(Number(v))"><TabList><Tab v-for="c in shown" :key="c.id" :value="String(c.id)">{{ c.name }}<small class="tab-phase">{{ starting ? (c.startProblem ? "Falta completarlo" : "Completo") : (c.phase ?? c.workOrder) }}</small></Tab></TabList></Tabs>
      <header class="qo-head"><div><h3>{{ control.name }}</h3><small>{{ control.workOrder }}, {{ control.phase }}. {{ control.stage === "BEFORE" ? "Obligatorio antes de iniciar. " : control.stage === "END" ? "Al finalizar la fase. " : "" }}{{ control.byQuality ? "Lo valida Calidad." : control.external ? "Basta con el acta del organismo." : "Basta con que cumpla." }}{{ control.method ? ` Método: ${control.method}.` : "" }}</small></div><span v-if="control.perUnit && units.length" class="qo-count"><b>{{ good }}</b> de {{ units.length }} {{ control.external ? "resueltas" : "conformes" }}</span></header>
      <Message v-if="control.instructions" severity="secondary" :closable="false" icon="pi pi-info-circle">{{ control.instructions }}</Message>
      <Convocatorias v-if="control.external" :order="data" :control="control" :canManage="canManage" :canResolve="canResolve" :open="live" @step="(s, v) => step?.open(s, data!, control!, v, unitId)" @cancel="cancel" @store="store" @invite="invite" @report="(v) => reporting?.open({ orderId: data!.orderId, body: v.body, inspector: v.doneInspector, testedOn: v.doneOn })" />
      <Message v-if="notStarted" severity="warn" :closable="false" icon="pi pi-play">{{ control.external ? `El resultado se anota cuando se haya iniciado ${control.workOrder}.` : `Inicia ${control.workOrder} para anotar resultados.` }}{{ control.perUnit && !units.length ? " Al iniciarla se identifica cada unidad." : "" }}</Message>

      <Message v-else-if="control.notYet" severity="warn" :closable="false" icon="pi pi-clock">{{ control.notYet }}</Message>
      <div v-else-if="unnamed" class="qo-decide"><span><b>{{ canRecord ? "Asigna antes las series" : "Las unidades todavía no tienen serie" }}</b><br />Cada unidad se identifica ahora para poder controlarla. Son las series definitivas: las que llevará el producto.</span><Button v-if="canRecord" label="Asignar series y empezar" icon="pi pi-barcode" size="small" :loading="busy" @click="identify" /></div>

      <div v-if="!notStarted && !control.notYet && !unnamed" class="qo-body" :class="{ whole: !control.perUnit }">
        <nav v-if="control.perUnit" class="qo-units" aria-label="Unidades">
          <button v-for="u in units" :key="u.id" type="button" :aria-pressed="u.id === unitId" @click="choose(u.id)"><b>{{ unitName(u) }}</b><Tag :value="stateOf(u).label" :severity="stateOf(u).severity" /></button>
        </nav>
        <section class="qo-work">
          <h4 v-if="unit">{{ unit.serial ? `Serie ${unit.serial}` : `Unidad ${unit.number}` }}</h4>

          <Message v-if="unit?.scrapped" severity="secondary" :closable="false">Desechada: ya no cuenta en la orden.</Message>
          <Message v-else-if="unit && !control.arriving.includes(unit.id)" severity="warn" :closable="false">{{ control.stage === "END" ? "Todavía no ha superado los demás controles de esta fase." : control.stage === "BEFORE" ? "Todavía no ha superado los controles de las fases anteriores." : "Todavía no ha superado los controles anteriores a este." }}</Message>
          <EnsayoMomentos v-else-if="isPending && open && byMoments(control)" :key="`${control.id}-${unitId}`" :order="data" :control="control" :unitId="key" :canRecord="canRecord" @saved="stepped" @interrupt="interrupt" @fail="fail" />
          <Message v-else-if="canRecord && isPending && open && blocked" severity="secondary" :closable="false" icon="pi pi-info-circle">{{ blocked }}</Message>
          <Message v-else-if="isPending && control.recordMode" severity="secondary" :closable="false" icon="pi pi-file-check"><span class="qo-act"><span>El resultado lo da el acta del inspector.{{ control.recordMode === "RESULT" ? " No hace falta pasar sus mediciones." : " Habrá que pasar también sus mediciones." }}</span><Button v-if="canRecord && open" label="Registrar acta" icon="pi pi-plus" size="small" outlined @click="reporting?.open({ orderId: data!.orderId, body: control!.body })" /></span></Message>
          <form v-else-if="canRecord && isPending && open" class="qo-form" novalidate @submit.prevent="record">
            <Message v-if="last" severity="warn" :closable="false" icon="pi pi-refresh">Hay que repetirlo. Este será el intento {{ last.attempt + 1 }}.</Message>
            <FloatLabel v-if="others.length" variant="on"><MultiSelect v-model="joint" inputId="qv-joint" :options="others" :optionLabel="unitName" optionValue="id" filter display="chip" :maxSelectedLabels="6" selectedItemsLabel="{0} unidades más" fluid showClear /><label for="qv-joint">Unidades ensayadas a la vez que esta</label></FloatLabel>
            <div v-if="joint.length" class="qo-joint">
              <div class="qo-joint-head"><span><b>Ensayo conjunto de {{ joint.length + 1 }} unidades</b><small>Un solo número de ensayo. Cada unidad tiene su resultado; las que no estén aquí siguen pendientes.</small></span><Button type="button" label="Copiar la primera fila" icon="pi pi-copy" size="small" text @click="copyFirst" /></div>
              <div class="qo-scroll"><table><thead><tr><th scope="col">Unidad</th><th v-for="p in control.points" :key="p.position" scope="col">{{ p.name }}<small>{{ limits(p) }}</small></th></tr></thead>
                <tbody><tr v-for="u in tested" :key="u.id"><th scope="row">{{ unitName(u) }}</th><td v-for="p in control.points" :key="p.position"><MedidaEnsayo :id="`qv-${u.id}-${p.position}`" v-model="measuresOf(u.id)[p.position]" :point="p" :tried="tried" :verdict="control.external && p.kind === 'CHECK'" compact /></td></tr></tbody></table></div>
            </div>
            <div v-for="p in joint.length ? [] : control.points" :key="p.position" class="qo-point">
              <label :for="`qv-${p.position}`"><b>{{ p.name }}</b><small v-if="!control.external || p.kind !== 'CHECK'">{{ limits(p) }}{{ judged(p) ? ". Indica tú si cumple." : "" }}</small></label>
              <MedidaEnsayo :id="`qv-${p.position}`" v-model="values[p.position]" :point="p" :tried="tried" :verdict="control.external && p.kind === 'CHECK'" />
            </div>
            <FloatLabel v-if="control.scope === 'SOME' && control.place !== 'LAB'" variant="on"><MultiSelect v-model="sample" inputId="qv-sample" :options="alive" :optionLabel="unitName" optionValue="id" :selectionLimit="sampleSize" display="chip" :showToggleAll="false" fluid :invalid="tried && sample.length !== sampleSize" /><label for="qv-sample">Unidades inspeccionadas, {{ sampleSize }} *</label></FloatLabel>
            <div v-if="control.external" class="qo-extra three">
              <FloatLabel variant="on"><DatePicker v-model="act.on" inputId="qv-on" dateFormat="dd/mm/yy" :maxDate="new Date()" showIcon fluid :invalid="tried && !act.on" /><label for="qv-on">Fecha del acta *</label></FloatLabel>
              <FloatLabel variant="on"><InputText id="qv-ref" v-model="act.reference" maxlength="100" fluid /><label for="qv-ref">Número del acta</label></FloatLabel>
              <FloatLabel variant="on"><InputText id="qv-who" v-model="act.inspector" maxlength="145" fluid /><label for="qv-who">Inspector</label></FloatLabel>
              <FloatLabel variant="on" class="all"><InputText id="qv-notes" v-model="notes" maxlength="1000" fluid /><label for="qv-notes">Notas</label></FloatLabel>
            </div>
            <div v-else class="qo-extra">
              <FloatLabel v-if="!control.instruments.length" variant="on"><InputText id="qv-inst" v-model="instrument" maxlength="145" fluid :invalid="tried && control.needsInstrument && !instrument.trim()" /><label for="qv-inst">Instrumento de medida{{ control.needsInstrument ? " *" : "" }}</label></FloatLabel>
              <FloatLabel variant="on" :class="{ all: control.instruments.length }"><InputText id="qv-notes" v-model="notes" maxlength="1000" fluid /><label for="qv-notes">Notas</label></FloatLabel>
            </div>
            <div v-if="control.instruments.length" class="qo-extra">
              <FloatLabel v-for="(i, n) in control.instruments" :key="i.name" variant="on"><InputText :id="`qv-i${n}`" v-model="tools[i.name]" maxlength="145" fluid :invalid="tried && i.required && !tools[i.name]?.trim()" /><label :for="`qv-i${n}`">{{ i.name }}, identificación{{ i.required ? " *" : "" }}</label></FloatLabel>
            </div>
            <fieldset v-if="control.evidences.length" class="qo-evidences">
              <legend>Evidencias</legend>
              <div v-for="e in control.evidences" :key="e.name" :class="{ invalid: tried && e.required && !control.byQuality && !proofs[e.name] }">
                <ImgEvidencia v-if="isPhoto(proofs[e.name]?.type)" :file="proofs[e.name]" :alt="e.name" size="small" />
                <span><b>{{ e.name }}{{ e.required ? " *" : "" }}</b><small>{{ !proofs[e.name] ? (e.required ? "Falta" : "Opcional") : isPhoto(proofs[e.name].type) ? "Pulsa la foto para ampliarla" : proofs[e.name].name }}</small></span>
                <Button v-if="proofs[e.name]" type="button" icon="pi pi-times" text rounded size="small" severity="secondary" :aria-label="`Quitar ${e.name}`" @click="delete proofs[e.name]" />
                <Button type="button" :label="proofs[e.name] ? 'Cambiar' : 'Elegir archivo'" icon="pi pi-paperclip" size="small" outlined @click="chooseProof(e.name)" />
              </div>
              <small v-if="control.byQuality">Puedes guardar el resultado y añadir después lo que falte. Hasta entonces Calidad no podrá validarlo.</small>
            </fieldset>
            <div class="qo-files" :class="{ invalid: tried && control.needsFile && !files.length }">
              <span><b>{{ control.evidences.length ? "Otros archivos" : control.external ? "Acta o certificado" : "Evidencias" }}{{ control.needsFile ? " *" : "" }}</b><small v-if="!files.length">PDF, JPG o PNG, hasta {{ maxFiles }} archivos de 15 MB.</small><small v-for="(f, i) in files" :key="`${i}-${f.name}-${f.size}`" class="file"><ImgEvidencia v-if="isPhoto(f.type)" :file="f" :alt="f.name" size="small" /><template v-else>{{ f.name }}</template><button type="button" :aria-label="`Quitar ${f.name}`" @click="files.splice(i, 1)"><i class="pi pi-times" aria-hidden="true"></i></button></small></span>
              <Button type="button" label="Añadir" icon="pi pi-paperclip" size="small" outlined @click="picker?.click()" />
              <input ref="picker" type="file" multiple accept="application/pdf,image/png,image/jpeg" hidden @change="attach" />
            </div>
            <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
            <Button type="submit" label="Guardar resultado" icon="pi pi-check" :loading="busy" class="qo-save" />
          </form>
          <Message v-else-if="isPending" severity="info" :closable="false">Sin resultado todavía.</Message>

          <div v-if="last && last.missing.length && (last.state === 'WAITING' || (last.state === 'NOK' && !last.moments?.length)) && live" class="qo-decide lack"><span>{{ last.missing.length === 1 ? "Falta una evidencia obligatoria" : `Faltan ${last.missing.length} evidencias obligatorias` }}. Sin {{ last.missing.length === 1 ? "ella" : "ellas" }} no se puede validar.</span><template v-if="canRecord"><Button v-for="m in last.missing" :key="m" :label="`Añadir ${m}`" icon="pi pi-paperclip" size="small" outlined :disabled="busy" @click="complete(last, m)" /></template></div>
          <div v-if="last?.measuresMissing && live" class="qo-decide lack"><span>Faltan las mediciones del acta. Sin ellas no se puede validar.</span><Button v-if="canManage" label="Pasar las mediciones" icon="pi pi-pencil" size="small" outlined :disabled="busy" @click="measuring?.open({ orderId: data!.orderId, controlId: control!.id, testId: last!.testId!, test: last!.test ?? '' })" /></div>
          <div v-if="last?.state === 'WAITING' && canResolve && open" class="qo-decide"><span>{{ last.missing.length || last.measuresMissing ? "Podrás validarlo cuando esté todo." : last.report ? "El acta lo declara conforme. Falta que lo valides." : "Cumple. Falta que lo valides." }}</span><Button label="No validar" icon="pi pi-times" severity="danger" outlined size="small" :disabled="busy" @click="refuse(last)" /><Button label="Validar" icon="pi pi-check" size="small" :loading="busy" :disabled="!!last.missing.length || last.measuresMissing" @click="accept(last)" /></div>
          <div v-if="incident && last?.state === 'NOK'" class="qo-decide bad"><span>No conforme, incidencia {{ incident.code }}. {{ choices.length && open ? "Decide qué se hace." : "Calidad tiene que decidir qué se hace." }}</span><Button v-if="choices.length && open" label="Decidir" icon="pi pi-directions" size="small" :disabled="busy" @click="decide" /></div>

          <ol v-if="history.length" class="qo-history"><li v-for="x in history" :key="x.id"><IntentoEnsayo :result="x" :control="control" :units="units" @see="see" /></li></ol>
        </section>
      </div>
    </div>
    <input ref="proofPicker" type="file" accept="application/pdf,image/png,image/jpeg" hidden @change="pickedProof" />
    <DlgMotivo ref="ask" />
    <DlgActa ref="reporting" @saved="reported" />
    <DlgMediciones ref="measuring" @saved="(d) => put(d, 'Mediciones guardadas', false)" />
    <DlgAccion ref="step" @saved="(d, summary) => put(d, summary, true)" />
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text :disabled="busy" @click="visible = false" /><Button v-if="starting" label="Continuar e iniciar" icon="pi pi-play" :disabled="busy || !ready" @click="goOn" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Skeleton from "primevue/skeleton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { MAX_FILE } from "@/services/Calidad/certificateRecordsApi";
import { decisions, isoDay, judged, latest, limits, outside, passes, pending, qualityApi, qualityMessage, RESULT, unitName, type Decision, type Measure, type OrderControls, type Result, type Unit, type Visit } from "@/services/Calidad/qualityControlsApi";
import { byMoments } from "@/services/Calidad/testMoments";
import { isPhoto, openEvidence } from "@/services/Calidad/openEvidence";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgActa from "./Dlg_ActaInspeccion.vue";
import DlgMediciones from "./Dlg_MedicionesActa.vue";
import DlgAccion from "./Dlg_AccionInspeccion.vue";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";
import Convocatorias from "./Pn_Convocatorias.vue";
import ImgEvidencia from "./Img_Evidencia.vue";
import EnsayoMomentos from "./Pn_EnsayoMomentos.vue";
import IntentoEnsayo from "./Pn_IntentoEnsayo.vue";
import MedidaEnsayo from "./Pn_MedidaEnsayo.vue";

/** Controles de una orden: anotar resultados por unidad, validarlos y decidir sobre lo no conforme. Lo usan el taller y Calidad. */
const emit = defineEmits<{ changed: []; /** Controles previos completos: se sigue con el inicio de la OT. */ start: [workOrderId: number] }>();
const toast = useToast();
const security = useSecurityStore();
const canResolve = computed(() => security.hasPermission(PERM.QUALITY_RESOLVE));
/** Lo de un organismo externo lo registra quien lleva los certificados, no el taller. */
const canManage = computed(() => canResolve.value || security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canRecord = computed(() => (control.value?.external ? canManage.value : canResolve.value || security.hasPermission(PERM.MANUFACTURING_EXECUTION)));
const choices = computed(() => decisions(canResolve.value, security.hasPermission(PERM.QUALITY_CONCESSION)));
const visible = ref(false);
const data = ref<OrderControls>();
const failed = ref("");
const busy = ref(false);
const controlId = ref<number>();
const unitId = ref<number | null>(null);
type Measures = Record<number, Measure>;
const values = ref<Measures>({});
/** Las demás unidades de un ensayo conjunto y lo medido en cada una. */
const joint = ref<number[]>([]);
const jointValues = ref<Record<number, Measures>>({});
/** Identificación de cada instrumento que pide el ensayo y archivo de cada evidencia. */
const tools = ref<Record<string, string>>({});
const proofs = ref<Record<string, File>>({});
const instrument = ref("");
const notes = ref("");
const files = ref<File[]>([]);
const picker = ref<HTMLInputElement>();
const tried = ref(false);
const error = ref("");
const control = computed(() => data.value?.controls.find((c) => c.id === controlId.value));
const units = computed(() => data.value?.units ?? []);
/** Al pulsar Iniciar: solo los controles previos de esa OT. */
const starting = ref<number>();
const shown = computed(() => data.value?.controls.filter((c) => !starting.value || (c.workOrderId === starting.value && c.stage === "BEFORE")) ?? []);
const startText = computed(() => shown.value.find((c) => c.startProblem)?.startProblem ?? "");
const ready = computed(() => !!shown.value.length && !startText.value);
const unnamed = computed(() => control.value?.stage === "BEFORE" && control.value.perUnit && !units.value.length);
function goOn() { const id = starting.value!; visible.value = false; emit("start", id); }
async function identify() {
  busy.value = true;
  try { put(await qualityApi.identify(control.value!.id), "Series asignadas", true); } catch (e) { toast.add({ severity: "error", summary: "No se han podido asignar", detail: qualityMessage(e), life: 7000 }); } finally { busy.value = false; }
}
const unit = computed(() => (control.value?.perUnit ? units.value.find((u) => u.id === unitId.value) : undefined));
const key = computed(() => (control.value?.perUnit ? unitId.value : null));
const last = computed(() => (control.value ? latest(control.value, key.value) : undefined));
const history = computed(() => control.value?.results.filter((r) => r.unitId === key.value && r.state !== "RUNNING") ?? []);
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
const notStarted = computed(() => !!control.value && control.value.stage !== "BEFORE" && (["PENDING", "READY"].includes(control.value.status) || (control.value.perUnit && !units.value.length)));
const good = computed(() => units.value.filter((u) => !u.scrapped && passes(latest(control.value!, u.id))).length);
/** Las que también se pueden ensayar ahora: han llegado a la fase y les falta este control. */
const others = computed(() => (control.value?.perUnit ? units.value.filter((u) => u.id !== unitId.value && !u.scrapped && (!u.delivered || control.value!.mode === "DOCUMENT") && control.value!.arriving.includes(u.id) && pending(control.value!, u.id) && (control.value!.place !== "LAB" || sent(u.id))) : []));
const tested = computed(() => (unit.value ? [unit.value, ...others.value.filter((u) => joint.value.includes(u.id))] : []));
const blank = (): Measures => Object.fromEntries((control.value?.points ?? []).map((p) => [p.position, { number: null, check: null, text: null }]));
watch(joint, (ids) => { for (const id of ids) jointValues.value[id] ??= blank(); }, { flush: "sync" });
const measuresOf = (id: number) => (id === unitId.value ? values.value : jointValues.value[id]);
function copyFirst() { for (const id of joint.value) jointValues.value[id] = Object.fromEntries(Object.entries(values.value).map(([k, v]) => [k, { ...v }])); }
const maxFiles = computed(() => (control.value?.evidences.length ? 10 : 5));
function stateOf(u: Unit) { if (u.scrapped) return { label: "Desechada", severity: "secondary" }; if (outside(control.value!).includes(u.id)) return { label: "Fuera", severity: "info" }; const r = latest(control.value!, u.id); return r ? RESULT[r.state] : { label: "Por hacer", severity: "secondary" }; }
function reset() {
  values.value = blank();
  joint.value = [];
  jointValues.value = {};
  proofs.value = {};
  notes.value = error.value = "";
  files.value = [];
  tried.value = false;
  sample.value = [];
  act.value = { on: new Date(), reference: act.value.reference, inspector: act.value.inspector };
}
function choose(id: number | null) { unitId.value = id; reset(); }
/** La siguiente que pide algo: con un ensayo a medias, por hacer, por validar o por decidir. */
function next() {
  const c = control.value;
  if (!c?.perUnit) return null;
  const alive = units.value.filter((u) => !u.scrapped);
  return (alive.find((u) => latest(c, u.id)?.state === "RUNNING") ?? alive.find((u) => c.arriving.includes(u.id) && pending(c, u.id)) ?? alive.find((u) => ["WAITING", "NOK"].includes(latest(c, u.id)?.state ?? "")) ?? units.value[0])?.id ?? null;
}
function pick(id: number) { controlId.value = id; instrument.value = ""; tools.value = {}; act.value.reference = act.value.inspector = ""; choose(next()); }
let turn = 0;
async function show(orderId: number, wanted?: { controlId?: number; workOrderId?: number; unitId?: number | null; /** Para iniciar esa OT. */ start?: boolean }) {
  const mine = ++turn;
  data.value = undefined;
  failed.value = "";
  starting.value = wanted?.start ? wanted.workOrderId : undefined;
  visible.value = true;
  try {
    const d = await qualityApi.order(orderId);
    if (mine !== turn) return;
    data.value = d;
    const c = starting.value ? (shown.value.find((x) => x.startProblem) ?? shown.value[0]) : d.controls.find((x) => x.id === wanted?.controlId || x.workOrderId === wanted?.workOrderId) ?? d.controls.find((x) => ["IN_PROGRESS", "PAUSED"].includes(x.status)) ?? d.controls[0];
    if (c) pick(c.id);
    if (c?.perUnit && d.units.some((u) => u.id === wanted?.unitId)) choose(wanted!.unitId!);
  } catch (e) { if (mine === turn) failed.value = qualityMessage(e); }
}
function put(d: OrderControls, summary: string, forward: boolean) {
  data.value = d;
  toast.add({ severity: "success", summary, life: 3000 });
  const following = forward && starting.value && !control.value?.startProblem ? shown.value.find((c) => c.startProblem) : undefined;
  if (following) pick(following.id); else choose(forward ? next() : unitId.value);
  emit("changed");
}
function attach(e: Event) {
  const input = e.target as HTMLInputElement, added = [...(input.files ?? [])];
  input.value = "";
  if (added.some((f) => f.size > MAX_FILE)) { error.value = "Cada archivo admite hasta 15 MB."; return; }
  if (files.value.length + Object.keys(proofs.value).length + added.length > maxFiles.value) { error.value = `Adjunta hasta ${maxFiles.value} archivos.`; return; }
  error.value = "";
  files.value.push(...added);
}
/** Archivo para una evidencia: de un resultado nuevo o, con target, de uno ya guardado. */
const proofPicker = ref<HTMLInputElement>();
let proofFor: { name: string; target?: Result } | undefined;
function chooseProof(name: string) { proofFor = { name }; proofPicker.value?.click(); }
function complete(target: Result, name: string) { proofFor = { name, target }; proofPicker.value?.click(); }
async function pickedProof(e: Event) {
  const input = e.target as HTMLInputElement, file = input.files?.[0], wanted = proofFor;
  input.value = "";
  if (!file || !wanted) return;
  if (file.size > MAX_FILE) { toast.add({ severity: "warn", summary: "Cada archivo admite hasta 15 MB", life: 5000 }); return; }
  if (!wanted.target) { proofs.value[wanted.name] = file; return; }
  busy.value = true;
  try { put(await qualityApi.attach(wanted.target.id, [file], [wanted.name]), `${wanted.name}: añadida`, false); } catch (x) { toast.add({ severity: "error", summary: "No se ha podido añadir", detail: qualityMessage(x), life: 6000 }); } finally { busy.value = false; }
}
/** Falta algún valor de una unidad. */
const incomplete = (m: Measures) => control.value!.points.some((p) => { const v = m[p.position]; return p.kind === "TEXT" ? !v.text?.trim() : (p.kind === "NUMBER" && v.number == null) || ((p.kind === "CHECK" || judged(p)) && v.check == null); });
async function record() {
  tried.value = true;
  const c = control.value!;
  const lack = c.evidences.some((e) => e.required && !proofs.value[e.name]);
  if (tested.value.some((u) => incomplete(measuresOf(u.id))) || (!c.perUnit && incomplete(values.value)) || (c.needsInstrument && !instrument.value.trim()) || c.instruments.some((i) => i.required && !tools.value[i.name]?.trim()) || (lack && !c.byQuality) || (c.needsFile && !files.value.length) || (c.external && !act.value.on) || (c.scope === "SOME" && c.place !== "LAB" && sample.value.length !== sampleSize.value)) { error.value = "Completa los campos marcados."; return; }
  if ([...Object.values(proofs.value), ...files.value].reduce((n, f) => n + f.size, 0) > 60 * 1024 * 1024) { error.value = "Entre todos, los archivos admiten hasta 60 MB."; return; }
  busy.value = true;
  error.value = "";
  try {
    const ids = c.perUnit ? tested.value.map((u) => u.id) : c.scope === "SOME" ? (c.place === "LAB" ? sentSample.value : sample.value) : [], before = key.value, listed = (m: Measures) => c.points.map((p) => ({ position: p.position, ...m[p.position] })), named = Object.entries(proofs.value);
    const d = await qualityApi.record({ controlId: c.id, unitIds: ids, values: listed(values.value), ...(joint.value.length ? { unitValues: tested.value.map((u) => ({ unitId: u.id, values: listed(measuresOf(u.id)) })) } : {}), instruments: c.instruments.map((i) => ({ name: i.name, reference: tools.value[i.name]?.trim() ?? "" })), evidences: [...named.map(([name]) => name), ...files.value.map(() => null)], instrument: instrument.value.trim() || null, notes: notes.value.trim() || null, ...(c.external ? { inspectedOn: isoDay(act.value.on!), reference: act.value.reference.trim() || null, inspector: act.value.inspector.trim() || null } : {}) }, [...named.map(([, file]) => file), ...files.value]);
    const saved = latest(d.controls.find((x) => x.id === c.id)!, before), state = saved?.state ?? "OK";
    // Si no cumple, se queda en ella para que se vea; si va bien, pasa a la siguiente.
    put(d, `${saved?.test ?? "Ensayo"}: ${state === "NOK" ? "no conforme, avisado a Calidad" : saved?.missing.length ? "guardado, faltan evidencias" : state === "WAITING" ? "guardado, por validar" : "conforme"}`, state !== "NOK" && !saved?.missing.length);
  } catch (e) { error.value = qualityMessage(e); } finally { busy.value = false; }
}
/** Un momento guardado. Solo al acabar conforme se pasa a la siguiente unidad. */
function stepped(d: OrderControls) {
  const r = latest(d.controls.find((c) => c.id === controlId.value)!, key.value)!;
  const done = r.state !== "RUNNING";
  put(d, !done ? `${r.test}: lecturas guardadas` : `${r.test}: ${r.state === "NOK" ? "no conforme, avisado a Calidad" : r.state === "WAITING" ? "terminado, por validar" : "conforme"}`, done && r.state !== "NOK");
}
const interrupt = (r: Result) => ask.value?.open({ title: `Interrumpir ${r.test}`, action: "Interrumpir", danger: true, warning: "No cuenta como no conforme ni como hecho. Lo anotado se conserva y habrá que empezar otro ensayo.", run: async ({ reason }) => put(await qualityApi.interrupt(r.testId!, reason), "Ensayo interrumpido", false) });
const fail = (r: Result) => ask.value?.open({ title: `Cerrar ${r.test} como no conforme`, action: "Cerrar", danger: true, optional: true, label: "Observaciones", warning: "Se cierra con lo anotado, sin hacer el resto, y se avisa a Calidad. Solo afecta a las unidades con una lectura fuera de lo exigido.", run: async ({ reason }) => put(await qualityApi.fail(r.testId!, reason || null), "Cerrado como no conforme", false) });
async function accept(r: Result) {
  busy.value = true;
  try { put(await qualityApi.review(r.id, true, null), "Validado", true); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: qualityMessage(e), life: 6000 }); } finally { busy.value = false; }
}
const ask = ref<InstanceType<typeof DlgMotivo>>();
const confirm = useConfirm();
const step = ref<InstanceType<typeof DlgAccion>>();
const cancel = (v: Visit) => ask.value?.open({ title: "Anular la convocatoria", action: "Anular", danger: true, warning: `Se anula la de ${v.body}. La inspección sigue pendiente.`, run: async ({ reason }) => put(await qualityApi.visit(v, "cancel", { reason }), "Convocatoria anulada", false) });
/** Salieron antes de que Almacén llevara la custodia: se trasladan ahora. */
/** El correo sale solo cuando alguien lo pide. */
function invite(v: Visit) {
  confirm.require({ header: "Enviar acceso al Portal", message: `${v.contactName} recibirá un correo con un enlace personal, válido 24 horas, para ver sus inspecciones y enviar el acta.`, icon: "pi pi-envelope", rejectProps: { label: "Cancelar", severity: "secondary", text: true }, acceptProps: { label: "Enviar" }, accept: async () => {
    try { const { email } = await qualityApi.invite(v.id); toast.add({ severity: "success", summary: "Acceso enviado", detail: email, life: 5000 }); } catch (e) { toast.add({ severity: "error", summary: "No se ha enviado", detail: qualityMessage(e), life: 7000 }); }
  } });
}
async function store(v: Visit) {
  try { put(await qualityApi.visit(v, "store", {}), "Almacén ya las sitúa en laboratorio", false); } catch (e) { toast.add({ severity: "error", summary: "No se han podido trasladar", detail: qualityMessage(e), life: 7000 }); }
}
const reporting = ref<InstanceType<typeof DlgActa>>();
const measuring = ref<InstanceType<typeof DlgMediciones>>();
async function reported(r: { reference: string; lines: unknown[] }) {
  const what = `Acta ${r.reference}: ${r.lines.length === 1 ? "1 resultado" : `${r.lines.length} resultados`}`;
  try { put(await qualityApi.order(data.value!.orderId), what, false); } catch (e) { failed.value = qualityMessage(e); }
}
const refuse = (r: Result) => ask.value?.open({ title: "No validar el resultado", action: "No validar", danger: true, warning: "Queda como no conforme y se abre una incidencia. Después decides qué se hace.", run: async ({ reason }) => put(await qualityApi.review(r.id, false, reason), "Marcado como no conforme", false) });
function decide() {
  const i = incident.value!;
  ask.value?.open({ title: `Decidir sobre ${unit.value ? unitName(unit.value) : "la orden de trabajo"}`, action: "Guardar decisión", choices: choices.value, choicesLabel: "Qué se hace", warning: unit.value ? "El resultado fallido se conserva. Las demás unidades siguen su curso." : "Afecta a toda la orden. El resultado fallido se conserva.", materials: () => qualityApi.scrapMaterials(i.id), run: async ({ reason, choice, used }) => put(await qualityApi.dispose(i.id, i.version, choice as Decision, reason, used), "Decisión guardada", false) });
}
async function see(id: number) { try { await openEvidence(id); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido abrir", detail: qualityMessage(e), life: 6000 }); } }
defineExpose({ show });
</script>

<style scoped>
.qo { display: grid; gap: 0.9rem; }
.qo-act { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; }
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
.qo-units :deep(.p-tag) { flex: none; }
.qo-units button + button { border-top: 1px solid var(--p-content-border-color); }
.qo-units button[aria-pressed="true"] { background: var(--p-primary-50); box-shadow: inset 3px 0 0 var(--p-primary-color); }
.qo-units button:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: -2px; }
.qo-work, .qo-form { display: grid; gap: 0.9rem; min-width: 0; }
.qo-point { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 15rem); align-items: center; gap: 0.75rem; }
.qo-point label { display: grid; }
.qo-extra { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.9rem; }
.qo-extra.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.qo-extra .all { grid-column: 1 / -1; }
.qo-files { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.7rem 0.9rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; }
.qo-files.invalid { border-color: var(--p-red-400); }
.qo-files span { display: grid; min-width: 0; overflow-wrap: anywhere; }
.qo-files .file { display: flex; align-items: center; gap: 0.3rem; }
.qo-files .file button { padding: 0.25rem; border: 0; background: none; color: inherit; cursor: pointer; }
.qo-joint { display: grid; gap: 0.6rem; }
.qo-joint-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; }
.qo-joint-head span { display: grid; flex: 1 1 18rem; }
.qo-scroll { max-height: 22rem; overflow: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.qo-scroll table { width: 100%; border-collapse: collapse; }
.qo-scroll th, .qo-scroll td { padding: 0.6rem 0.75rem; border-top: 1px solid var(--p-content-border-color); text-align: left; vertical-align: top; }
.qo-scroll thead th { position: sticky; top: 0; z-index: 2; border-top: 0; background: var(--p-content-background); }
.qo-scroll thead small { display: block; font-weight: 400; }
.qo-scroll tbody th { position: sticky; left: 0; z-index: 1; background: var(--p-content-background); white-space: nowrap; }
.qo-evidences { display: grid; gap: 0.6rem; margin: 0; padding: 0.4rem 0.9rem 0.9rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.qo-evidences legend { padding: 0 0.3rem; font-weight: 600; }
.qo-evidences > div { display: flex; align-items: center; gap: 0.6rem; }
.qo-evidences span { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.qo-evidences .invalid b { color: var(--p-red-700); }
.qo-save { justify-self: end; }
.qo-decide { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding: 0.75rem 0.9rem; border-radius: 10px; background: var(--p-blue-50); }
.qo-decide span { flex: 1 1 14rem; }
.qo-decide.lack { background: var(--p-orange-50); }
.qo-decide.bad { background: var(--p-red-50); }
.qo-history { display: grid; margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.qo-history li { padding: 0.8rem 1rem; }
.qo-history li + li { border-top: 1px solid var(--p-content-border-color); }
@media (max-width: 760px) { .qo-body, .qo-point, .qo-extra, .qo-extra.three { grid-template-columns: minmax(0, 1fr); } .qo-units { max-height: 12rem; } }
</style>
