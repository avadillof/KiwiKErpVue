<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="TITLE[kind]" :style="{ width: 'min(620px, 96vw)' }" :draggable="false" :closable="!saving">
    <form v-if="control" id="ia-form" class="ia" novalidate @submit.prevent="save">
      <template v-if="kind === 'plan' || kind === 'change'">
        <div class="ia-row">
          <div class="wide"><FloatLabel variant="on"><AutoComplete v-model="guest" inputId="ia-guest" :suggestions="guests" :optionLabel="(x) => (typeof x === 'string' ? x : x.name)" forceSelection completeOnFocus fluid :delay="300" :invalid="tried && typeof guest === 'string' && !!guest.trim()" @complete="search($event.query)" @optionSelect="pick($event.value)"><template #option="{ option }"><span class="ia-guest"><b>{{ option.name }}</b><small>{{ option.company }}, {{ option.email }}</small></span></template><template #empty>Ningún contacto con correo coincide.</template></AutoComplete><label for="ia-guest">Contacto del inspector</label></FloatLabel><small class="ia-hint">Si lo eliges, verá esta inspección en el Portal y podrá enviar su acta. No se le avisa hasta que le envíes el acceso.</small></div>
          <FloatLabel variant="on" class="wide"><InputText id="ia-body" v-model="form.body" maxlength="160" fluid autofocus :invalid="tried && !form.body.trim()" /><label for="ia-body">Organismo o laboratorio *</label></FloatLabel>
          <FloatLabel variant="on"><DatePicker v-model="form.expected" inputId="ia-date" dateFormat="dd/mm/yy" :minDate="today" showIcon showButtonBar fluid /><label for="ia-date">Respuesta prevista</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="ia-ref" v-model="form.reference" maxlength="100" fluid /><label for="ia-ref">Pedido o referencia</label></FloatLabel>
        </div>
        <Message v-if="!form.expected" severity="warn" :closable="false" icon="pi pi-calendar-times">{{ control.mode === "DOCUMENT" ? "Sin fecha no se sabe cuándo se podrá expedir." : "Sin fecha, el plan mostrará «Sin previsión» en lo que espera esta inspección." }}</Message>
      </template>
      <Message v-if="kind === 'out'" severity="info" :closable="false" icon="pi pi-truck">Mientras estén fuera no se podrán reservar, consumir ni entregar. Las que ya estaban en Almacén pasan a la ubicación de laboratorio.</Message>
      <Message v-if="kind === 'back'" severity="info" :closable="false" icon="pi pi-home">Vuelven a la ubicación de la que salieron. Solo quedarán disponibles si cumplen los demás controles.</Message>
      <Message v-if="kind === 'waive'" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">Se sigue sin la inspección. No dice que la unidad cumpla: queda como renuncia, con su documento.</Message>
      <template v-if="kind === 'done'">
        <Message severity="info" :closable="false" icon="pi pi-info-circle">La fase ya puede terminar y dejar libres la máquina y el operario. No aprueba nada: lo que retiene la inspección sigue retenido hasta tener el acta.</Message>
        <div class="ia-row">
          <FloatLabel variant="on"><DatePicker v-model="form.day" inputId="ia-day" dateFormat="dd/mm/yy" :maxDate="new Date()" showIcon fluid :invalid="tried && !form.day" /><label for="ia-day">Día de la inspección *</label></FloatLabel>
          <FloatLabel variant="on"><DatePicker v-model="form.expected" inputId="ia-date2" dateFormat="dd/mm/yy" :minDate="today" showIcon showButtonBar fluid /><label for="ia-date2">Acta prevista para</label></FloatLabel>
          <FloatLabel variant="on" class="wide"><InputText id="ia-insp" v-model="form.who" maxlength="145" fluid /><label for="ia-insp">Inspector</label></FloatLabel>
        </div>
        <Message v-if="!form.expected" severity="warn" :closable="false" icon="pi pi-calendar-times">Sin fecha para el acta, el plan y la entrega mostrarán «Sin previsión».</Message>
        <fieldset v-if="siblings.length" class="ia-units"><legend>También ha hecho</legend><label v-for="x in siblings" :key="x.visit.id" :for="`ia-v${x.visit.id}`"><Checkbox v-model="together" :inputId="`ia-v${x.visit.id}`" :value="x.visit.id" /><span>{{ x.control.name }}<small>{{ x.control.phase }}, {{ x.visit.body }}</small></span></label></fieldset>
      </template>
      <template v-if="kind === 'specimen'">
        <FloatLabel variant="on"><InputText id="ia-what" v-model="form.what" maxlength="500" fluid autofocus :invalid="tried && !form.what.trim()" /><label for="ia-what">Qué se extrae: medida, colada, marca… *</label></FloatLabel>
        <FloatLabel variant="on"><InputText id="ia-where" v-model="form.where" maxlength="255" fluid :invalid="tried && !form.where.trim()" /><label for="ia-where">A dónde va *</label></FloatLabel>
      </template>
      <label v-if="kind === 'plan' && control.perUnit && options.length > 1" class="ia-all"><ToggleSwitch v-model="everything" /> Para todas las unidades que faltan</label>
      <fieldset v-if="asksUnits" class="ia-units" :class="{ invalid: tried && !unitsOk }"><legend>{{ UNITS[kind] }}{{ needed ? `, elige ${needed}` : "" }} *</legend>
        <label v-for="u in options" :key="u.id" :for="`ia-u${u.id}`"><Checkbox v-model="chosen" :inputId="`ia-u${u.id}`" :value="u.id" :disabled="fixed" /><span>{{ unitName(u) }}</span></label>
      </fieldset>
      <FloatLabel v-if="kind === 'waive'" variant="on"><InputText id="ia-who" v-model="form.who" maxlength="145" fluid :invalid="tried && !form.who.trim()" /><label for="ia-who">Quién renuncia o autoriza *</label></FloatLabel>
      <FloatLabel v-if="kind !== 'specimen' && kind !== 'out' && kind !== 'done'" variant="on"><Textarea id="ia-notes" v-model="form.notes" rows="2" autoResize :maxlength="kind === 'back' ? 500 : 1000" fluid :invalid="tried && kind === 'waive' && !form.notes.trim()" /><label for="ia-notes">{{ kind === "waive" ? "Motivo *" : kind === "back" ? "Cómo vuelve" : "Notas" }}</label></FloatLabel>
      <div v-if="kind === 'waive'" class="ia-file" :class="{ invalid: tried && !files.length }"><span><b>Renuncia o autorización *</b><small v-if="!files.length">PDF, JPG o PNG de hasta 15 MB.</small><template v-for="(f, i) in files" :key="`${i}-${f.name}-${f.size}`"><ImgEvidencia v-if="isPhoto(f.type)" :file="f" :alt="f.name" size="small" /><small v-else>{{ f.name }}</small></template></span><Button type="button" :label="files.length ? 'Cambiar' : 'Adjuntar'" icon="pi pi-paperclip" size="small" outlined @click="picker?.click()" /><input ref="picker" type="file" multiple accept="application/pdf,image/png,image/jpeg" hidden @change="attach" /></div>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button :label="ACTION[kind]" icon="pi pi-check" type="submit" form="ia-form" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import AutoComplete from "primevue/autocomplete";
import ImgEvidencia from "./Img_Evidencia.vue";
import { isPhoto } from "@/services/Calidad/openEvidence";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { MAX_FILE } from "@/services/Calidad/certificateRecordsApi";
import { type Inspector, isoDay, outside, pending, qualityApi, qualityMessage, unitName, type OrderControl, type OrderControls, type Unit, type Visit } from "@/services/Calidad/qualityControlsApi";

/** Los pasos de una inspección externa: convocarla, sacar y recibir unidades, extraer la probeta o registrar una renuncia. */
export type Step = "plan" | "change" | "out" | "back" | "specimen" | "waive" | "done";
const emit = defineEmits<{ saved: [order: OrderControls, summary: string] }>();
const TITLE: Record<Step, string> = { plan: "Convocar la inspección", change: "Cambiar la convocatoria", out: "Salida al laboratorio", back: "Vuelta del laboratorio", specimen: "Extraer probeta o muestra", waive: "Seguir con una renuncia", done: "Inspección realizada" };
const ACTION: Record<Step, string> = { plan: "Convocar", change: "Guardar", out: "Registrar salida", back: "Registrar vuelta", specimen: "Registrar", waive: "Registrar renuncia", done: "Marcar realizada" };
const DONE: Record<Step, string> = { plan: "Inspección convocada", change: "Convocatoria cambiada", out: "Salida registrada", back: "Vuelta registrada", specimen: "Probeta registrada", waive: "Renuncia registrada", done: "Realizada, pendiente del acta" };
const UNITS: Record<Step, string> = { plan: "Unidades", change: "", out: "Unidades que salen", back: "Unidades que vuelven", specimen: "", waive: "Unidades", done: "" };
const visible = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const kind = ref<Step>("plan");
const control = ref<OrderControl>();
const visit = ref<Visit>();
const options = ref<Unit[]>([]);
const chosen = ref<number[]>([]);
const everything = ref(true);
/** A quién se da acceso en el Portal; opcional. */
const guest = ref<Inspector | string | null>(null);
const guests = ref<Inspector[]>([]);
async function search(query: string) { try { guests.value = await qualityApi.inspectors(query); } catch (e) { guests.value = []; error.value = qualityMessage(e); } }
function pick(g: Inspector) { if (!form.value.body.trim()) form.value.body = g.company; }
const files = ref<File[]>([]);
const picker = ref<HTMLInputElement>();
const today = new Date(new Date().setHours(0, 0, 0, 0));
const form = ref({ body: "", reference: "", expected: null as Date | null, notes: "", what: "", where: "", who: "", day: null as Date | null });
/** Las demás convocatorias de la orden que el inspector pudo hacer en la misma visita. */
const siblings = ref<{ control: OrderControl; visit: Visit }[]>([]);
const together = ref<number[]>([]);
/** Tamaño de la muestra; si no hay muestra, cualquiera. */
const needed = computed(() => (kind.value === "out" && control.value?.scope === "SOME" ? Math.min(control.value.sampleSize ?? 1, options.value.length) : 0));
/** Toda la orden junta: no se elige. */
const fixed = computed(() => kind.value === "out" && control.value?.scope === "ORDER");
const asksUnits = computed(() => options.value.length > 0 && (kind.value === "out" || kind.value === "back" || (control.value?.perUnit && (kind.value === "waive" || (kind.value === "plan" && !everything.value)))));
const unitsOk = computed(() => !asksUnits.value || (needed.value ? chosen.value.length === needed.value : chosen.value.length > 0));
function open(step: Step, order: OrderControls, c: OrderControl, v?: Visit, unitId?: number | null) {
  kind.value = step;
  control.value = c;
  visit.value = v;
  const away = outside(c), alive = order.units.filter((u) => !u.scrapped), waiting = alive.filter((u) => pending(c, c.perUnit ? u.id : null) && !away.includes(u.id));
  const listed = v?.units.map((u) => u.unitId) ?? [];
  options.value = step === "back" ? alive.filter((u) => v?.units.some((x) => x.unitId === u.id && x.outAt && !x.backAt))
    : step === "out" ? waiting.filter((u) => c.arriving.includes(u.id) && (v!.whole || listed.includes(u.id)) && !v!.units.some((x) => x.unitId === u.id && x.outAt)) : step === "waive" ? waiting.filter((u) => c.arriving.includes(u.id)) : waiting;
  chosen.value = step === "waive" && unitId ? [unitId] : c.scope === "SOME" && step === "out" ? options.value.filter((u) => listed.includes(u.id)).map((u) => u.id) : options.value.map((u) => u.id);
  everything.value = true;
  form.value = { body: v?.body ?? c.body ?? "", reference: v?.reference ?? "", expected: v?.expected ? new Date(`${v.expected}T00:00:00`) : null, notes: step === "change" ? (v?.notes ?? "") : "", what: v?.specimen ?? "", where: v?.destination ?? v?.body ?? "", who: step === "done" ? (v?.doneInspector ?? "") : "", day: step === "done" ? new Date(v?.doneOn ? `${v.doneOn}T00:00:00` : Date.now()) : null };
  guest.value = v?.contactId ? { id: v.contactId, name: v.contactName ?? "Contacto", email: "", company: "" } : null;
  siblings.value = step !== "done" ? [] : order.controls.filter((x) => x.external && ["FACTORY", "PAPER"].includes(x.place ?? "") && !["PENDING", "READY"].includes(x.status)).flatMap((x) => x.inspections.filter((y) => y.status === "OPEN" && !y.doneOn && y.id !== v?.id).map((y) => ({ control: x, visit: y })));
  together.value = siblings.value.filter((x) => x.visit.body === v?.body).map((x) => x.visit.id);
  files.value = [];
  tried.value = false;
  error.value = "";
  visible.value = true;
}
function attach(e: Event) {
  const input = e.target as HTMLInputElement, added = [...(input.files ?? [])];
  input.value = "";
  if (added.some((f) => f.size > MAX_FILE) || added.length > 5) { error.value = "Hasta 5 archivos, de 15 MB cada uno como mucho."; return; }
  error.value = "";
  files.value = added;
}
async function save() {
  tried.value = true;
  const c = control.value!, f = form.value, s = kind.value;
  if (!unitsOk.value || ((s === "plan" || s === "change") && !f.body.trim()) || (s === "done" && !f.day) || (s === "specimen" && (!f.what.trim() || !f.where.trim())) || (s === "waive" && (!f.who.trim() || !f.notes.trim() || !files.value.length))) {
    error.value = needed.value && chosen.value.length !== needed.value ? `La muestra es de ${needed.value}: elige esas unidades.` : "Completa los campos marcados.";
    return;
  }
  const input = { contactId: guest.value && typeof guest.value !== "string" ? guest.value.id : null, body: f.body.trim(), reference: f.reference.trim() || null, expected: f.expected ? isoDay(f.expected) : null, notes: f.notes.trim() || null };
  saving.value = true;
  error.value = "";
  try {
    const order = s === "plan" ? await qualityApi.plan({ controlId: c.id, unitIds: asksUnits.value ? chosen.value : [], ...input })
      : s === "change" ? await qualityApi.changeVisit(visit.value!, input)
      : s === "waive" ? await qualityApi.waive({ controlId: c.id, unitIds: c.perUnit ? chosen.value : [], reason: f.notes.trim(), authorizedBy: f.who.trim() }, files.value)
      : s === "done" ? await qualityApi.done(visit.value!, { doneOn: isoDay(f.day!), inspector: f.who.trim() || null, expected: input.expected, others: siblings.value.filter((x) => together.value.includes(x.visit.id)).map((x) => ({ id: x.visit.id, version: x.visit.version })) })
      : await qualityApi.visit(visit.value!, s as "out" | "back" | "specimen", s === "specimen" ? { specimen: f.what.trim(), destination: f.where.trim() } : { unitIds: chosen.value, notes: input.notes });
    visible.value = false;
    emit("saved", order, DONE[s]);
  } catch (e) { error.value = qualityMessage(e); } finally { saving.value = false; }
}
defineExpose({ open });
</script>

<style scoped>
.ia { display: grid; gap: 1rem; padding-top: 0.4rem; }
.ia-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.wide { grid-column: 1 / -1; }
.ia-hint { display: block; margin-top: 0.35rem; color: var(--p-text-muted-color); }
.ia-guest { display: grid; }
.ia-guest small { color: var(--p-text-muted-color); }
.ia-all { display: flex; align-items: center; gap: 0.6rem; }
.ia-units { display: flex; flex-wrap: wrap; gap: 0.6rem 1.4rem; max-height: 14rem; margin: 0; padding: 0.8rem 1rem; overflow-y: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.ia-units legend { padding: 0 0.4rem; font-weight: 600; }
.ia-units small { display: block; color: var(--p-text-muted-color); }
.ia-units label { display: flex; align-items: center; gap: 0.5rem; }
.ia-file { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.7rem 0.9rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; }
.ia-file span { display: grid; min-width: 0; overflow-wrap: anywhere; }
.ia-file small { color: var(--p-text-muted-color); }
.invalid { border-color: var(--p-red-400); }
@media (max-width: 560px) { .ia-row { grid-template-columns: minmax(0, 1fr); } }
</style>
