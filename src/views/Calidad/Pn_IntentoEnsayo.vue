<template>
  <article class="ie">
    <header v-if="!solo"><b>{{ result.test ?? "Sin número de ensayo" }}</b><Tag :value="RESULT[result.state].label" :severity="RESULT[result.state].severity" /><small>Intento {{ result.attempt }}, {{ stamp(result.madeAt) }}, {{ result.madeBy }}</small></header>
    <ul v-if="solo || steps.length > 1" class="ie-path" aria-label="Pasos"><li v-for="s in steps" :key="s.label" :class="s.tone"><i :class="s.icon" aria-hidden="true"></i><span><b>{{ s.label }}</b><span v-if="s.when">{{ s.when }}</span><small v-if="s.who">{{ s.who }}</small></span></li></ul>
    <div v-if="result.values.length" class="ie-scroll"><table>
      <thead><tr><th scope="col">Comprobación</th><th v-if="timed" scope="col">Cuándo</th><th scope="col">Se pide</th><th scope="col">Medido</th><th scope="col">Resultado</th></tr></thead>
      <tbody><tr v-for="v in result.values" :key="v.position" :class="{ bad: v.conforming === false }"><th scope="row">{{ point(v.position)?.name }}</th><td v-if="timed">{{ taken(v.momentId) }}</td><td>{{ point(v.position) ? limits(point(v.position)!) : "" }}</td><td>{{ amount(v, point(v.position)) }}</td><td>{{ v.conforming == null ? "Solo se anota" : v.conforming ? "Cumple" : "No cumple" }}</td></tr></tbody>
    </table></div>
    <p v-if="result.interruption" class="ie-stop"><i class="pi pi-pause-circle" aria-hidden="true"></i><span><b>Interrumpido {{ stamp(result.interruption.at) }}, {{ result.interruption.by }}.</b> {{ result.interruption.reason }}</span></p>
    <ul v-if="checks.length" class="ie-checks"><li v-for="k in checks" :key="k.position" :class="{ bad: !k.conforming }"><i :class="k.conforming ? 'pi pi-check' : 'pi pi-times'" aria-hidden="true"></i> {{ k.text }}. {{ k.conforming ? "Cumple" : "No cumple" }}, {{ k.measured }}</li></ul>
    <p v-for="m in noted" :key="m.id"><b>{{ momentLabel(m.moment) }}:</b> {{ m.notes }}</p>
    <p v-if="!result.values.length && result.report && result.state !== 'NOK'" class="ie-act"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ result.measuresMissing ? "Faltan por pasar las mediciones del acta." : "Conformidad declarada en el acta. Las mediciones están en el documento." }}</p>
    <dl v-if="facts.length"><div v-for="[name, value] in facts" :key="name"><dt>{{ name }}</dt><dd>{{ value }}</dd></div></dl>
    <p v-if="result.notes">{{ result.notes }}</p>
    <p v-if="result.reviewNote"><b>Motivo:</b> {{ result.reviewNote }}</p>
    <ul v-if="photos.length" class="ie-photos"><li v-for="f in photos" :key="f.id"><figure><ImgEvidencia :id="f.id" :alt="f.evidence ?? f.name" /><figcaption :title="f.name">{{ f.evidence ?? "Otra foto" }}</figcaption></figure></li></ul>
    <ul v-if="result.report || papers.length || result.missing.length" class="ie-files">
      <li v-if="result.report"><button type="button" @click="act"><i :class="result.report.contentType === 'application/pdf' ? 'pi pi-file-pdf' : 'pi pi-image'" aria-hidden="true"></i><span><b>Acta {{ result.report.reference }}</b><small>{{ result.report.code }}, recibida el {{ day(result.report.receivedOn) }}</small></span><em>Ver documento</em></button></li>
      <li v-for="f in papers" :key="f.id"><button type="button" @click="emit('see', f.id)"><i :class="f.contentType === 'application/pdf' ? 'pi pi-file-pdf' : 'pi pi-image'" aria-hidden="true"></i><span><b>{{ f.evidence ?? "Otro archivo" }}</b><small>{{ f.name }}</small></span></button></li>
      <li v-for="m in result.missing" :key="m" class="lack"><i class="pi pi-exclamation-circle" aria-hidden="true"></i><span><b>{{ m }}</b><small>Falta</small></span></li>
    </ul>
    <div v-if="together.length" class="ie-joint"><small>Ensayada a la vez que estas. Cada una tiene su resultado.</small><span><Chip v-for="u in together" :key="u.id" :label="unitName(u)" icon="pi pi-qrcode" /></span></div>
    <DlgPaginas v-if="result.report" ref="pages" />
  </article>
</template>

<script setup lang="ts">
import { plantShort as stamp } from "@/libs/plantTime";
import { computed, ref } from "vue";
import Chip from "primevue/chip";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { amount, limits, qualityMessage, RESULT, unitName, type OrderControl, type Result, type Unit } from "@/services/Calidad/qualityControlsApi";

import { conditionText, momentLabel } from "@/services/Calidad/testMoments";
import { isPhoto } from "@/services/Calidad/openEvidence";
import DlgPaginas from "./Dlg_PaginasSeguras.vue";
import ImgEvidencia from "./Img_Evidencia.vue";

/** Un intento de un ensayo: lo pedido, lo medido, con qué, sus evidencias y quién lo dio por bueno. */
const props = defineProps<{ result: Result; control: OrderControl; units: Unit[]; /** Es el único intento y su situación ya se ve arriba. */ solo?: boolean }>();
const emit = defineEmits<{ see: [fileId: number] }>();
const toast = useToast();
const pages = ref<InstanceType<typeof DlgPaginas>>();
async function act() { try { await pages.value?.show(props.result.report!.id, `Acta ${props.result.report!.reference}`); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido abrir", detail: qualityMessage(e), life: 6000 }); } }
/** Las fotos se ven; lo demás se abre. */
const photos = computed(() => props.result.files.filter((f) => isPhoto(f.contentType)));
const papers = computed(() => props.result.files.filter((f) => !isPhoto(f.contentType)));
const point = (position: number) => props.control.points.find((p) => p.position === position);
/** Un ensayo por momentos dice cuándo se tomó cada lectura. */
const timed = computed(() => !!props.result.moments?.length);
const taken = (id?: number | null) => { const m = props.result.moments.find((x) => x.id === id); return m ? `${momentLabel(m.moment)}, ${stamp(m.at)}, ${m.by}` : ""; };
const noted = computed(() => (props.result.moments ?? []).filter((m) => m.notes));
const checks = computed(() => (props.result.conditions ?? []).map((x) => { const k = props.control.conditions?.find((c) => c.position === x.position); return { ...x, text: k ? conditionText(k, props.control.points) : "", measured: k?.kind === "WAIT" ? `han pasado ${Math.floor(Number(x.measured))} min` : `ha caído ${Number(x.measured).toLocaleString("es-ES", { maximumFractionDigits: 6 })}` }; }).filter((x) => x.text));
/** Las demás unidades del mismo ensayo. */
const together = computed(() => (props.result.testId == null ? [] : props.units.filter((u) => u.id !== props.result.unitId && props.control.results.some((r) => r.testId === props.result.testId && r.unitId === u.id))));
/** Por dónde ha pasado: ensayado, registrado y dado por bueno. */
type Step = { label: string; when: string | null; who: string | null; icon: string; tone: "done" | "bad" | "wait" };
const steps = computed(() => {
  const r = props.result, out: Step[] = [];
  if (timed.value && r.state !== "INTERRUPTED") out.push({ label: "Empezado", when: stamp(r.moments[0].at), who: r.moments[0].by, icon: "pi pi-play", tone: "done" });
  if (r.report) out.push({ label: "Ensayado", when: r.inspectedOn ? day(r.inspectedOn) : null, who: r.report.body, icon: "pi pi-check", tone: "done" });
  out.push({ label: r.report ? "Acta registrada" : r.state === "WAIVED" ? "Renuncia registrada" : r.state === "INTERRUPTED" ? "Empezado" : timed.value ? "Terminado" : "Resultado anotado", when: stamp(r.madeAt), who: r.madeBy, icon: "pi pi-check", tone: "done" });
  const refused = r.state === "NOK" || !!r.reviewNote;
  if (r.reviewedBy) out.push({ label: refused ? "No validado" : "Validado", when: stamp(r.reviewedAt!), who: r.reviewedBy, icon: refused ? "pi pi-times" : "pi pi-check", tone: refused ? "bad" : "done" });
  else if (r.state === "WAITING") out.push({ label: "Por validar", when: null, who: "Falta que lo revise Calidad", icon: "pi pi-hourglass", tone: "wait" });
  return out;
});
const facts = computed(() => {
  const r = props.result;
  return ([...r.instruments.map((i) => [i.momentId ? `${i.name}, ${momentLabel(r.moments.find((m) => m.id === i.momentId)?.moment).toLowerCase()}` : i.name, i.reference]), ["Instrumento", r.instrument], ["Fecha del acta", r.report ? null : r.inspectedOn && day(r.inspectedOn)], ["Acta", r.report ? null : r.reference], [r.state === "WAIVED" ? "Renuncia de" : "Inspector", r.inspector],
    ["Muestra", props.units.filter((u) => r.sample.includes(u.id)).map(unitName).join(", ")]] as [string, string | null][]).filter(([, value]) => value);
});
</script>

<style scoped>
.ie { display: grid; gap: 0.9rem; min-width: 0; }
.ie p { margin: 0; }
.ie small { color: var(--p-text-muted-color); }
.ie header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
.ie-stop { display: flex; gap: 0.6rem; padding: 0.6rem 0.8rem; border-radius: 8px; background: var(--p-surface-100); }
.ie-checks { display: grid; gap: 0.3rem; margin: 0; padding: 0; list-style: none; }
.ie-checks i { margin-right: 0.3rem; color: var(--p-green-700); }
.ie-checks .bad, .ie-checks .bad i { color: var(--p-red-700); }
.ie-act { color: var(--p-text-muted-color); }
.ie-joint { display: grid; gap: 0.4rem; }
.ie-joint > span { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.ie-path { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.75rem 0; margin: 0; padding: 0; list-style: none; }
.ie-path li { position: relative; display: grid; align-content: start; gap: 0.5rem; padding-right: 1rem; }
.ie-path li:not(:last-child)::before { content: ""; position: absolute; top: 14px; right: 0; left: 30px; height: 2px; background: var(--p-green-300); }
.ie-path i { position: relative; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--p-green-600); color: #fff; font-size: 0.85rem; }
.ie-path .bad i { background: var(--p-red-600); }
.ie-path .wait i { border: 2px dashed var(--p-blue-400); background: var(--p-content-background); color: var(--p-blue-600); }
.ie-path li > span { display: grid; overflow-wrap: anywhere; }
.ie-scroll { overflow-x: auto; }
.ie table { width: 100%; border-collapse: collapse; }
.ie th, .ie td { padding: 0.35rem 0.75rem 0.35rem 0; border-bottom: 1px solid var(--p-content-border-color); text-align: left; }
.ie thead th { color: var(--p-text-muted-color); font-size: 0.85rem; font-weight: 400; }
.ie tbody th { font-weight: 600; }
.ie .bad td:nth-child(n + 3) { color: var(--p-red-700); font-weight: 600; }
.ie dl { display: flex; flex-wrap: wrap; gap: 0.4rem 1.6rem; margin: 0; }
.ie dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
.ie dd { margin: 0; font-weight: 600; }
.ie-photos { display: flex; flex-wrap: wrap; gap: 0.9rem; margin: 0; padding: 0; list-style: none; }
.ie-photos figure { width: 200px; margin: 0; }
.ie-photos figcaption { margin-top: 0.35rem; font-weight: 600; overflow-wrap: anywhere; }
.ie-files { display: flex; flex-wrap: wrap; gap: 0.6rem; margin: 0; padding: 0; list-style: none; }
.ie-files button, .ie-files .lack { display: flex; align-items: center; gap: 0.6rem; min-height: 2.9rem; padding: 0.4rem 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; }
.ie-files button { cursor: pointer; }
.ie-files button > i { color: var(--p-red-600); font-size: 1.35rem; }
.ie-files button > i.pi-image { color: var(--p-blue-600); }
.ie-files em { margin-left: 0.8rem; color: var(--p-primary-800); font-style: normal; font-weight: 600; }
.ie-files button:hover { border-color: var(--p-primary-color); }
.ie-files button:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 2px; }
.ie-files .lack { border-style: dashed; border-color: var(--p-orange-400); color: var(--p-orange-700); }
.ie-files span { display: grid; overflow-wrap: anywhere; }
</style>
