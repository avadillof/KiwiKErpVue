<template>
  <section class="cv" aria-label="Convocatorias">
    <div class="cv-mode"><i :class="ICON[control.mode!]" aria-hidden="true"></i><span><b>{{ named(MODE, control.mode) }}</b> {{ MODE.find((m) => m.value === control.mode)?.help }}<small>{{ named(PLACE, control.place) }}. Se inspecciona {{ scopeText(control).toLowerCase() }}.</small></span></div>
    <ul v-if="shown.length" class="cv-list">
      <li v-for="v in shown" :key="v.id" :class="{ past: v.status !== 'OPEN' && !away(v).length }">
        <span class="cv-who"><b>{{ v.body }}</b><small>{{ about(v) }}</small><small v-if="v.contactName">En el Portal: {{ v.contactName }}.</small><small v-if="v.specimenAt">Probeta: {{ v.specimen }}. Va a {{ v.destination }}, {{ stamp(v.specimenAt) }}.</small><small v-if="v.doneOn">Realizada el {{ day(v.doneOn) }}{{ v.doneInspector ? ` por ${v.doneInspector}` : "" }}.</small><small v-if="moved(v)">{{ moved(v) }}</small><small v-if="v.notes">{{ v.notes }}</small></span>
        <Message v-if="canManage && away(v).some((u) => u.unmoved)" severity="warn" :closable="false" class="cv-loose"><span>Almacén todavía sitúa {{ who(away(v).filter((u) => u.unmoved).map((u) => u.unitId)) }} en su ubicación. Ya no se puede usar, pero sigue contando allí.</span><Button label="Pasar a laboratorio" size="small" severity="warn" outlined @click="emit('store', v)" /></Message>
        <Tag :value="look(v).label" :severity="look(v).severity" />
        <span v-if="canManage && open" class="cv-do">
          <Button v-if="next(v)" :label="next(v)!.label" size="small" outlined @click="go(next(v)!.step, v)" />
          <Button v-if="v.status === 'OPEN'" icon="pi pi-ellipsis-v" text rounded size="small" :aria-label="`Opciones de la convocatoria con ${v.body}`" @click="toggle($event, v)" />
        </span>
      </li>
    </ul>
    <Message v-else-if="missing" severity="warn" :closable="false" icon="pi pi-calendar-plus">Todavía no se ha convocado a nadie.</Message>
    <div v-if="open && (canPlan || canWaive)" class="cv-actions"><Button v-if="canPlan" label="Convocar" icon="pi pi-calendar-plus" size="small" :outlined="shown.length > 0" @click="emit('step', 'plan')" /><Button v-if="canWaive" label="Seguir con una renuncia" icon="pi pi-file-edit" size="small" severity="secondary" outlined @click="emit('step', 'waive')" /></div>
    <Menu ref="menu" :model="items" popup />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { isoDay, MODE, named, pending, PLACE, scopeText, unitName, type InspectionMode, type OrderControl, type OrderControls, type Visit } from "@/services/Calidad/qualityControlsApi";
import type { Step } from "./Dlg_AccionInspeccion.vue";

/** A quién se ha convocado para una inspección externa, para cuándo y qué toca hacer ahora. */
const props = defineProps<{ order: OrderControls; control: OrderControl; canManage: boolean; canResolve: boolean; open: boolean }>();
const emit = defineEmits<{ step: [step: Step, visit?: Visit]; cancel: [visit: Visit]; store: [visit: Visit]; report: [visit: Visit]; invite: [visit: Visit] }>();
const go = (step: Step | "report", v: Visit) => (step === "report" ? emit("report", v) : emit("step", step, v));
const ICON: Record<InspectionMode, string> = { HOLD: "pi pi-stop-circle", WITNESS: "pi pi-eye", DOCUMENT: "pi pi-file-check" };
const started = computed(() => !["PENDING", "READY"].includes(props.control.status));
const shown = computed(() => props.control.inspections.filter((v) => v.status !== "CANCELLED"));
/** Unidades que siguen sin resultado; sin identificar, una que vale por la orden. */
const left = computed(() => (props.control.perUnit && props.order.units.length ? props.order.units.filter((u) => !u.scrapped && pending(props.control, u.id)).map((u) => u.id) : pending(props.control, props.control.perUnit ? -1 : null) ? [0] : []));
const missing = computed(() => left.value.length > 0);
const covered = (id: number) => props.control.inspections.some((v) => v.status === "OPEN" && (v.whole || v.units.some((u) => u.unitId === id)));
const canPlan = computed(() => props.canManage && left.value.some((id) => !covered(id)));
const canWaive = computed(() => props.canResolve && props.control.mode === "WITNESS" && started.value && missing.value);
const away = (v: Visit) => v.units.filter((u) => u.outAt && !u.backAt);
const stamp = (iso: string) => new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
const who = (ids: number[]) => ids.map((id) => { const u = props.order.units.find((x) => x.id === id); return u ? unitName(u) : ""; }).filter(Boolean).join(", ");
const about = (v: Visit) => [v.expected ? `${v.doneOn ? "Acta" : "Respuesta"} para el ${day(v.expected)}` : v.status === "OPEN" ? (v.doneOn ? "Acta sin fecha prevista" : "Sin fecha prevista") : "", v.whole ? "" : who(v.units.map((u) => u.unitId)), v.reference ?? ""].filter(Boolean).join(". ");
function moved(v: Visit) {
  const out = away(v), back = v.units.filter((u) => u.backAt);
  const from = [...new Set(out.map((u) => u.origin).filter(Boolean))].join(", ");
  return [out.length ? `Fuera desde el ${stamp(out[0].outAt!)}: ${who(out.map((u) => u.unitId))}.${from ? ` ${out.length === 1 ? "Volverá" : "Volverán"} a ${from}.` : ""}` : "", back.length ? `Han vuelto: ${back.map((u) => `${who([u.unitId])} (${stamp(u.backAt!)}${u.backNote ? `, ${u.backNote}` : ""})`).join("; ")}.` : ""].filter(Boolean).join(" ");
}
function look(v: Visit) {
  if (away(v).length) return { label: "En el laboratorio", severity: "info" };
  if (v.status === "DONE") return { label: "Con resultado", severity: "success" };
  if (v.doneOn) return { label: "Realizada, falta el acta", severity: "warn" };
  if (!v.expected) return { label: "Sin fecha", severity: "warn" };
  return v.expected < isoDay(new Date()) ? { label: "Fecha pasada", severity: "danger" } : { label: "Convocada", severity: "secondary" };
}
/** Quedan unidades de esa convocatoria por enviar. */
const unsent = (v: Visit) => !v.units.some((u) => u.outAt) || (props.control.perUnit && left.value.some((id) => (v.whole || v.units.some((u) => u.unitId === id)) && !v.units.some((u) => u.unitId === id && u.outAt)));
/** Lo siguiente que hay que registrar en esa convocatoria. */
function next(v: Visit): { step: Step | "report"; label: string } | null {
  if (away(v).length) return { step: "back", label: "Registrar vuelta" };
  if (v.status !== "OPEN" || !started.value) return null;
  if (props.control.place === "LAB" && unsent(v)) return { step: "out", label: "Registrar salida" };
  if (props.control.place === "SPECIMEN" && !v.specimenAt) return { step: "specimen", label: "Extraer probeta" };
  return v.doneOn ? { step: "report", label: "Registrar acta" } : { step: "done", label: "Marcar realizada" };
}
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function toggle(event: Event, v: Visit) {
  const begun = v.status === "OPEN" && started.value && (props.control.place !== "SPECIMEN" || !!v.specimenAt) && (props.control.place !== "LAB" || v.units.some((u) => u.outAt)), now = next(v)?.step;
  const more = props.control.place === "LAB" && started.value && away(v).length > 0 && unsent(v);
  items.value = [
    { label: "Cambiar la fecha o los datos", icon: "pi pi-calendar", command: () => emit("step", "change", v) },
    ...(v.status === "OPEN" && v.contactId ? [{ label: "Enviar acceso al Portal", icon: "pi pi-envelope", command: () => emit("invite", v) }] : []),
    ...(more ? [{ label: "Registrar otra salida", icon: "pi pi-truck", command: () => emit("step", "out", v) }] : []),
    ...(begun && now !== "done" ? [{ label: v.doneOn ? "Corregir cuándo se hizo" : "Marcar realizada", icon: "pi pi-flag", command: () => emit("step", "done", v) }] : []),
    ...(begun && now !== "report" ? [{ label: "Registrar acta", icon: "pi pi-file-check", command: () => emit("report", v) }] : []),
    ...(v.specimenAt ? [{ label: "Corregir la probeta", icon: "pi pi-pencil", command: () => emit("step", "specimen", v) }] : []),
    ...(away(v).length ? [] : [{ separator: true }, { label: "Anular la convocatoria", icon: "pi pi-times", command: () => emit("cancel", v) }]),
  ];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.cv { display: grid; gap: 0.75rem; }
.cv small { display: block; color: var(--p-text-muted-color); line-height: 1.45; }
.cv-mode { display: flex; align-items: flex-start; gap: 0.7rem; }
.cv-mode i { margin-top: 0.15rem; color: var(--p-primary-color); font-size: 1.15rem; }
.cv-list { display: grid; margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.cv-list li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; padding: 0.7rem 0.9rem; }
.cv-list li + li { border-top: 1px solid var(--p-content-border-color); }
.cv-list li.past .cv-who b { font-weight: 500; }
.cv-who { flex: 1 1 16rem; min-width: 0; overflow-wrap: anywhere; }
.cv-loose { order: 3; flex: 1 1 100%; }
.cv-loose :deep(.p-message-text) { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; width: 100%; }
.cv-loose :deep(.p-message-text) > span { flex: 1 1 18rem; }
.cv-do { display: flex; align-items: center; gap: 0.3rem; }
.cv-actions { display: flex; flex-wrap: wrap; gap: 0.6rem; }
</style>
