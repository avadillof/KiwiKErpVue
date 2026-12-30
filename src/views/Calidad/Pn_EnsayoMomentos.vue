<template>
  <section class="em">
    <header class="em-head">
      <span><b>{{ running ? running.test : last ? "Hay que hacerlo de nuevo" : "Ensayo sin empezar" }}</b><small v-if="running">Intento {{ running.attempt }}, en curso{{ together.length > 1 ? `. Conjunto de ${together.length} unidades` : "" }}</small><small v-else>{{ last ? `Será el intento ${last.attempt + 1}. El anterior se conserva.` : "Se guarda por partes. Hasta completar la última no hay resultado." }}</small></span>
      <Button v-if="running && canRecord && !broken.length" label="Interrumpir" icon="pi pi-pause" size="small" text severity="secondary" :disabled="busy" @click="emit('interrupt', running)" />
    </header>
    <div v-if="broken.length" class="em-broken"><span><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ broken.join(", ") }}: fuera de lo exigido. El ensayo ya no puede salir conforme. Puedes terminarlo o cerrarlo ahora.</span><Button v-if="canRecord" label="Cerrar como no conforme" icon="pi pi-times" size="small" severity="danger" outlined :disabled="busy" @click="emit('fail', running!)" /></div>

    <Timeline :value="stages" class="em-line">
      <template #marker="{ item }"><span class="em-mark" :class="item.state"><i :class="item.state === 'done' ? 'pi pi-check' : item.state === 'now' ? 'pi pi-pencil' : 'pi pi-circle'" aria-hidden="true"></i></span></template>
      <template #content="{ item }">
        <article :class="['em-stage', item.state]" :aria-current="item.state === 'now' ? 'step' : undefined">
          <h5>{{ item.label }}<small v-if="item.state === 'later'">{{ item.asks }}</small></h5>

          <ul v-if="item.saved.length" class="em-saved">
            <li v-for="m in item.saved" :key="m.id">
              <small>{{ stamp(m.at) }}, {{ m.by }}{{ tools(m.id) }}</small>
              <span class="em-values"><span v-for="v in readings(m.id)" :key="`${v.unit}-${v.position}`" :class="{ bad: v.bad }"><b>{{ v.value }}</b> {{ v.name }}</span></span>
              <p v-if="m.notes">{{ m.notes }}</p>
              <div v-if="photos(m.id).length" class="em-photos"><ImgEvidencia v-for="f in photos(m.id)" :id="f.id" :key="f.id" :alt="f.evidence ?? f.name" size="small" /></div>
              <Button v-for="f in papers(m.id)" :key="f.id" type="button" :label="f.evidence ?? f.name" icon="pi pi-file-pdf" size="small" text @click="see(f.id)" />
            </li>
          </ul>

          <form v-if="item.state === 'now' && canRecord" class="em-form" novalidate @submit.prevent="check">
            <Message v-if="left > 0" severity="info" :closable="false" icon="pi pi-clock">Faltan {{ waitText(left) }} para el tiempo mínimo. Podrás guardar el final a las {{ readyAt }}.</Message>
            <FloatLabel v-if="!running && others.length" variant="on"><MultiSelect v-model="joint" inputId="em-joint" :options="others" :optionLabel="unitName" optionValue="id" filter display="chip" :maxSelectedLabels="6" selectedItemsLabel="{0} unidades más" fluid showClear /><label for="em-joint">Probar a la vez otras unidades</label></FloatLabel>
            <div v-if="tested.length > 1 && need.points.length" class="em-scroll"><table>
              <thead><tr><th scope="col">Unidad</th><th v-for="p in need.points" :key="p.position" scope="col">{{ p.name }}<small>{{ limits(p) }}</small></th></tr></thead>
              <tbody><tr v-for="u in tested" :key="u.id"><th scope="row">{{ unitName(u) }}</th><td v-for="p in need.points" :key="p.position"><MedidaEnsayo :id="`em-${u.id}-${p.position}`" v-model="valuesOf(u.id)[p.position]" :point="p" :tried="tried && !loose" compact /></td></tr></tbody>
            </table></div>
            <div v-for="p in tested.length > 1 ? [] : need.points" :key="p.position" class="em-point">
              <label :for="`em-${p.position}`"><b>{{ p.name }}</b><small>{{ limits(p) }}{{ judged(p) ? ". Indica tú si cumple." : "" }}</small></label>
              <MedidaEnsayo :id="`em-${p.position}`" v-model="valuesOf(unitId ?? 0)[p.position]" :point="p" :tried="tried && !loose" />
            </div>
            <div v-if="need.instruments.length" class="em-tools">
              <FloatLabel v-for="(t, n) in need.instruments" :key="t.name" variant="on"><InputText :id="`em-t${n}`" v-model="used[t.name]" maxlength="145" fluid :invalid="tried && t.required && !used[t.name]?.trim()" /><label :for="`em-t${n}`">{{ t.name }}, número{{ t.required ? " *" : "" }}</label></FloatLabel>
            </div>
            <div v-for="e in need.evidences" :key="e.name" class="em-proof" :class="{ invalid: tried && !loose && e.required && !proofs[e.name] }">
              <ImgEvidencia v-if="isPhoto(proofs[e.name]?.type)" :file="proofs[e.name]" :alt="e.name" size="small" />
              <span><b>{{ e.name }}{{ e.required ? " *" : "" }}</b><small>{{ proofs[e.name]?.name ?? (e.required ? "Falta" : "Opcional") }}</small></span>
              <Button v-if="proofs[e.name]" type="button" icon="pi pi-times" text rounded size="small" severity="secondary" :aria-label="`Quitar ${e.name}`" @click="delete proofs[e.name]" />
              <Button type="button" :label="proofs[e.name] ? 'Cambiar' : 'Elegir archivo'" icon="pi pi-camera" size="small" outlined @click="choose(e.name)" />
            </div>
            <FloatLabel variant="on"><InputText id="em-notes" v-model="notes" maxlength="1000" fluid /><label for="em-notes">Notas</label></FloatLabel>
            <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
            <div class="em-save"><small>{{ loose ? "Puedes guardar las lecturas según las tomas. " : "" }}Lo guardado no se puede cambiar.</small><Button type="submit" :label="action" icon="pi pi-check" :loading="busy" :disabled="left > 0" /></div>
          </form>
          <p v-else-if="item.state === 'now'" class="em-asks">{{ item.asks }}</p>
        </article>
      </template>
    </Timeline>
    <ul v-if="control.conditions?.length" class="em-conditions"><li v-for="k in control.conditions" :key="k.position"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ conditionText(k, control.points) }}</li></ul>
    <input ref="picker" type="file" accept="application/pdf,image/png,image/jpeg" hidden @change="picked" />
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import Button from "primevue/button";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Timeline from "primevue/timeline";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { plantShort as stamp } from "@/libs/plantTime";
import { MAX_FILE } from "@/services/Calidad/certificateRecordsApi";
import { isPhoto, openEvidence } from "@/services/Calidad/openEvidence";
import { amount, judged, latest, limits, pending, qualityApi, qualityMessage, unitName, type Measure, type OrderControl, type OrderControls, type Result } from "@/services/Calidad/qualityControlsApi";
import { asked, blankMeasure, conditionText, fails, lacks, momentsOf, touched, waitText, type Moment } from "@/services/Calidad/testMoments";
import { newRequestKey } from "@/services/Fabricacion/ordersApi";
import ImgEvidencia from "./Img_Evidencia.vue";
import MedidaEnsayo from "./Pn_MedidaEnsayo.vue";

/** Un ensayo que se anota por momentos: lo ya guardado, lo que toca ahora y lo que vendrá. */
const props = defineProps<{ order: OrderControls; control: OrderControl; /** Vacío: de toda la OT. */ unitId: number | null; canRecord: boolean }>();
const emit = defineEmits<{ saved: [order: OrderControls]; interrupt: [result: Result]; fail: [result: Result] }>();
const confirm = useConfirm();
const toast = useToast();
type Values = Record<number, Measure>;

const last = computed(() => latest(props.control, props.unitId));
const running = computed(() => (last.value?.state === "RUNNING" ? last.value : undefined));
/** Los resultados en curso del mismo ensayo: uno por unidad si es conjunto. */
const together = computed(() => (running.value ? props.control.results.filter((r) => r.testId === running.value!.testId && r.state === "RUNNING") : []));
const others = computed(() => (props.control.perUnit ? props.order.units.filter((u) => u.id !== props.unitId && !u.scrapped && !u.delivered && props.control.arriving.includes(u.id) && pending(props.control, u.id) && latest(props.control, u.id)?.state !== "RUNNING") : []));
const joint = ref<number[]>([]);
const tested = computed(() => (props.unitId == null ? [] : props.order.units.filter((u) => (running.value ? together.value.some((r) => r.unitId === u.id) : u.id === props.unitId || joint.value.includes(u.id)))));
const steps = computed(() => momentsOf(props.control));
const now = computed<Moment>(() => running.value?.next ?? steps.value[0].value);
const need = computed(() => asked(props.control, now.value, running.value));
/** «Durante» se puede guardar en varias veces. */
const loose = computed(() => now.value === "DURING");
const final = computed(() => now.value === steps.value[steps.value.length - 1].value);
const action = computed(() => (!running.value ? "Empezar el ensayo" : final.value && !loose.value ? "Terminar el ensayo" : "Guardar lecturas"));
const stages = computed(() => steps.value.map((m, i) => {
  const at = steps.value.findIndex((x) => x.value === now.value), all = asked(props.control, m.value);
  return { ...m, state: i < at ? "done" : i === at ? "now" : "later", saved: running.value?.moments.filter((x) => x.moment === m.value) ?? [], asks: [...all.points, ...all.evidences].map((x) => x.name).join(", ") };
}));
const point = (position: number) => props.control.points.find((p) => p.position === position);
const readings = (momentId: number) => together.value.flatMap((r) => r.values.filter((v) => v.momentId === momentId).map((v) => {
  const p = point(v.position), unit = together.value.length > 1 ? props.order.units.find((u) => u.id === r.unitId) : undefined;
  return { unit: r.unitId, position: v.position, name: `${p?.name ?? ""}${unit ? `, ${unitName(unit)}` : ""}`, value: v.number == null && v.text == null ? (v.conforming ? "Cumple" : "No cumple") : amount(v, p), bad: v.conforming === false };
}));
const broken = computed(() => together.value.flatMap((r) => r.values.filter((v) => v.conforming === false).map((v) => { const u = together.value.length > 1 ? props.order.units.find((x) => x.id === r.unitId) : undefined; return `«${point(v.position)?.name}»${u ? ` en ${unitName(u)}` : ""}`; })));
const tools = (id: number) => { const list = running.value?.instruments.filter((i) => i.momentId === id) ?? []; return list.length ? `. ${list.map((i) => `${i.name} ${i.reference}`).join(", ")}` : ""; };
const photos = (id: number) => running.value?.files.filter((f) => f.momentId === id && isPhoto(f.contentType)) ?? [];
const papers = (id: number) => running.value?.files.filter((f) => f.momentId === id && !isPhoto(f.contentType)) ?? [];
async function see(id: number) { try { await openEvidence(id); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido abrir", detail: qualityMessage(e), life: 6000 }); } }

// ---- lo que se está escribiendo
const written = ref<Record<number, Values>>({});
const rows = () => (props.unitId == null ? [{ id: 0, name: "" }] : tested.value.map((u) => ({ id: u.id, name: unitName(u) })));
const valuesOf = (id: number) => written.value[id];
/** Un hueco por cada lectura que se pide ahora, en cada unidad que se prueba. */
function prepare() { for (const u of rows()) for (const p of need.value.points) (written.value[u.id] ??= {})[p.position] ??= blankMeasure(); }
const used = ref<Record<string, string>>({});
const proofs = ref<Record<string, File>>({});
const notes = ref("");
const tried = ref(false);
const busy = ref(false);
const error = ref("");
// Una clave por lectura: si la respuesta se pierde y se vuelve a pulsar, el Back no la repite.
let requestKey = newRequestKey();
watch(() => `${running.value?.testId}-${running.value?.moments.length ?? 0}`, () => {
  written.value = {};
  proofs.value = {};
  notes.value = error.value = "";
  tried.value = false;
  joint.value = [];
  requestKey = newRequestKey();
  // El mismo aparato suele servir para todo el ensayo: se propone, y se puede cambiar.
  for (const i of running.value?.instruments ?? []) used.value[i.name] ||= i.reference;
  prepare();
}, { immediate: true, flush: "sync" });
watch([need, tested], prepare, { flush: "sync" });

// ---- tiempo mínimo
const left = ref(0);
const readyAt = ref("");
let ticking: number | undefined;
watch([running, final], () => {
  window.clearInterval(ticking);
  const until = Date.now() + (final.value ? (running.value?.waitSeconds ?? 0) : 0) * 1000;
  readyAt.value = new Date(until).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  const tick = () => { left.value = Math.max(0, (until - Date.now()) / 1000); if (!left.value) window.clearInterval(ticking); };
  tick();
  if (left.value) ticking = window.setInterval(tick, 1000);
}, { immediate: true });
onBeforeUnmount(() => window.clearInterval(ticking));

const picker = ref<HTMLInputElement>();
let wanted = "";
function choose(name: string) { wanted = name; picker.value?.click(); }
function picked(e: Event) {
  const input = e.target as HTMLInputElement, file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (file.size > MAX_FILE) { error.value = "Cada archivo admite hasta 15 MB."; return; }
  error.value = "";
  proofs.value[wanted] = file;
}

function check() {
  tried.value = true;
  error.value = "";
  const list = rows();
  // En «Durante» se envía lo que se haya escrito, pero entero y de todas las unidades.
  const sending = need.value.points.filter((p) => !loose.value || list.some((u) => touched(valuesOf(u.id)[p.position])));
  if (loose.value && !sending.length && !Object.keys(proofs.value).length) { error.value = "Anota al menos una lectura o adjunta una evidencia."; return; }
  const half = sending.filter((p) => list.some((u) => lacks(p, valuesOf(u.id)[p.position])));
  if (half.length || need.value.instruments.some((i) => i.required && !used.value[i.name]?.trim()) || (!loose.value && need.value.evidences.some((e) => e.required && !proofs.value[e.name]))) {
    error.value = loose.value && half.length ? `Completa ${half.map((p) => `«${p.name}»`).join(", ")}${list.length > 1 ? " en todas las unidades" : ""}.` : "Completa los campos marcados.";
    return;
  }
  const bad = sending.flatMap((p) => list.filter((u) => fails(p, valuesOf(u.id)[p.position])).map((u) => `${p.name}${list.length > 1 ? ` de ${u.name}` : ""}${valuesOf(u.id)[p.position].number != null ? `, ${valuesOf(u.id)[p.position].number!.toLocaleString("es-ES", { maximumFractionDigits: 6 })}${p.unit ? ` ${p.unit}` : ""}` : ", no cumple"}${p.kind === "NUMBER" && !judged(p) ? `. Se pide: ${limits(p)}` : ""}`));
  if (!bad.length) { void save(sending); return; }
  confirm.require({
    header: "Lectura fuera de lo exigido", icon: "pi pi-exclamation-triangle",
    message: `${bad.join("; ")}. Si es un error al escribirla, corrígela ahora. Una vez guardada no se cambia y el ensayo no podrá salir conforme.`,
    rejectProps: { label: "Corregirla", severity: "secondary", text: true }, acceptProps: { label: "Es la lectura real", severity: "danger" }, accept: () => void save(sending),
  });
}
async function save(sending: OrderControl["points"]) {
  if (busy.value) return;
  busy.value = true;
  try {
    const listed = (id: number) => sending.map((p) => ({ position: p.position, ...valuesOf(id)[p.position] })), list = rows(), named = Object.entries(proofs.value);
    emit("saved", await qualityApi.moment({
      controlId: props.control.id, testId: running.value?.testId ?? null, moment: now.value, requestKey, unitIds: running.value || props.unitId == null ? [] : list.map((u) => u.id),
      values: list.length > 1 ? [] : listed(list[0].id), ...(list.length > 1 ? { unitValues: list.map((u) => ({ unitId: u.id, values: listed(u.id) })) } : {}),
      instruments: need.value.instruments.map((i) => ({ name: i.name, reference: used.value[i.name]?.trim() ?? "" })), evidences: named.map(([name]) => name), notes: notes.value.trim() || null,
    }, named.map(([, file]) => file)));
  } catch (e) {
    error.value = qualityMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.em { display: grid; gap: 0.9rem; min-width: 0; }
.em small { color: var(--p-text-muted-color); }
.em p, .em h5 { margin: 0; }
.em-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.em-head span { display: grid; }
.em-broken { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; padding: 0.75rem 0.9rem; border-radius: 10px; background: var(--p-red-50); }
.em-broken span { flex: 1 1 16rem; }
.em-broken i { color: var(--p-red-700); }
.em-line :deep(.p-timeline-event-opposite) { display: none; }
.em-line :deep(.p-timeline-event-content) { min-width: 0; padding: 0 0 1.25rem 0.9rem; }
.em-line :deep(.p-timeline-event) { min-height: 0; }
.em-mark { display: grid; place-items: center; width: 30px; height: 30px; border: 2px solid var(--p-content-border-color); border-radius: 50%; background: var(--p-content-background); color: var(--p-text-muted-color); font-size: 0.85rem; }
.em-mark.done { border-color: var(--p-green-600); background: var(--p-green-600); color: #fff; }
.em-mark.now { border-color: var(--p-primary-color); background: var(--p-primary-50); color: var(--p-primary-800); }
.em-mark.later i { font-size: 0.5rem; }
.em-stage { display: grid; gap: 0.75rem; }
.em-stage h5 { display: grid; min-height: 30px; align-content: center; font-size: 1rem; }
.em-stage h5 small { font-weight: 400; }
.em-stage.later h5 { color: var(--p-text-muted-color); }
.em-saved { display: grid; gap: 0.75rem; margin: 0; padding: 0; list-style: none; }
.em-saved li { display: grid; gap: 0.35rem; justify-items: start; }
.em-values { display: flex; flex-wrap: wrap; gap: 0.35rem 1.4rem; }
.em-values b { font-size: 1.1rem; font-variant-numeric: tabular-nums; }
.em-values .bad { color: var(--p-red-700); }
.em-photos { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.em-form { display: grid; gap: 0.9rem; padding: 1rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.em-point { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 15rem); align-items: center; gap: 0.75rem; }
.em-point label { display: grid; }
.em-tools { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.9rem; }
.em-proof { display: flex; align-items: center; gap: 0.6rem; padding: 0.6rem 0.8rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; }
.em-proof.invalid { border-color: var(--p-red-400); }
.em-proof span { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.em-save { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem 1rem; }
.em-scroll { overflow: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.em-scroll table { width: 100%; border-collapse: collapse; }
.em-scroll th, .em-scroll td { padding: 0.6rem 0.75rem; border-top: 1px solid var(--p-content-border-color); text-align: left; vertical-align: top; }
.em-scroll thead th { border-top: 0; }
.em-scroll thead small { display: block; font-weight: 400; }
.em-scroll tbody th { white-space: nowrap; }
.em-conditions { display: grid; gap: 0.3rem; margin: 0; padding: 0; list-style: none; color: var(--p-text-muted-color); }
@media (max-width: 640px) { .em-point, .em-tools { grid-template-columns: minmax(0, 1fr); } .em-line :deep(.p-timeline-event-content) { padding-left: 0.6rem; } }
</style>
