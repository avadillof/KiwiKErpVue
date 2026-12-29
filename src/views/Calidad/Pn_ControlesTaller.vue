<template>
  <section v-if="data?.controls.length" class="ct">
    <header><strong><i class="pi pi-list-check" aria-hidden="true"></i> Controles de calidad</strong><Button :label="mine.length && canRecord ? 'Anotar' : 'Ver'" size="small" outlined @click="dialog?.show(orderId, { workOrderId })" /></header>
    <ul><li v-for="c in data.controls" :key="c.id" :class="{ now: c.workOrderId === workOrderId }"><span>{{ c.name }}<small>{{ c.external ? `${c.phase}, inspección externa` : c.phase }}</small></span><Tag :value="say(c).label" :severity="say(c).severity" /></li></ul>
    <DlgControles ref="dialog" @changed="changed" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { latest, outside, passes, pending, qualityApi, type OrderControl, type OrderControls } from "@/services/Calidad/qualityControlsApi";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgControles from "./Dlg_ControlesOF.vue";

/** Los controles de la orden en la ficha de una OT. Si no tiene, no se ve nada. */
const props = defineProps<{ orderId: number; workOrderId?: number }>();
const emit = defineEmits<{ changed: []; /** Cuántos controles tiene la orden. */ loaded: [count: number] }>();
const security = useSecurityStore();
const canRecord = computed(() => security.hasPermission(PERM.MANUFACTURING_EXECUTION) || security.hasPermission(PERM.QUALITY_RESOLVE));
const data = ref<OrderControls>();
const dialog = ref<InstanceType<typeof DlgControles>>();
const mine = computed(() => data.value?.controls.filter((c) => c.workOrderId === props.workOrderId && !c.external) ?? []);
let turn = 0;
async function load() {
  const now = ++turn;
  try { const d = await qualityApi.order(props.orderId); if (now === turn) data.value = d; } catch { if (now === turn) data.value = undefined; /* la ficha sigue sirviendo sin este apartado */ }
  if (now === turn) emit("loaded", data.value?.controls.length ?? 0);
}
const changed = () => emit("changed");
useQualityLive(() => void load());
function say(c: OrderControl) {
  const all = c.perUnit ? data.value!.units.filter((u) => !u.scrapped).map((u) => u.id) : [null];
  const count = (test: (id: number | null) => boolean) => all.filter(test).length;
  const failed = count((id) => latest(c, id)?.state === "NOK"), waiting = count((id) => latest(c, id)?.state === "WAITING"), todo = count((id) => pending(c, id)), good = count((id) => passes(latest(c, id)));
  if (failed) return { label: c.perUnit ? `${failed} no conforme${failed === 1 ? "" : "s"}` : "No conforme", severity: "danger" };
  if (waiting) return { label: c.perUnit ? `${waiting} por validar` : "Por validar", severity: "info" };
  const away = outside(c).length;
  if (away) return { label: c.perUnit ? `${away} en el laboratorio` : "En el laboratorio", severity: "info" };
  if (c.external) return todo || !all.length ? { label: c.perUnit && all.length ? `${good} de ${all.length} resueltas` : "Se espera", severity: "warn" } : { label: "Resuelta", severity: "success" };
  return todo || !all.length ? { label: c.perUnit && all.length ? `${good} de ${all.length}` : "Por hacer", severity: "secondary" } : { label: "Conforme", severity: "success" };
}
watch(() => [props.orderId, props.workOrderId], () => { data.value = undefined; void load(); }, { immediate: true });
</script>

<style scoped>
.ct { display: grid; gap: 0.5rem; padding: 0.8rem 0.9rem; border: 1px solid var(--p-content-border-color); border-radius: 0.75rem; }
.ct header, .ct li { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
.ct i { margin-right: 0.35rem; color: var(--p-primary-700); }
.ct ul { display: grid; gap: 0.45rem; margin: 0; padding: 0; list-style: none; }
.ct li span { min-width: 0; overflow-wrap: anywhere; }
.ct li.now > span:first-child { font-weight: 600; }
.ct small { display: block; color: var(--p-text-muted-color); font-weight: 400; }
</style>
