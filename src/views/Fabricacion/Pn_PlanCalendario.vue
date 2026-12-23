<template>
  <section class="cal" :aria-labelledby="calendarHeadingId">
    <header class="cal-head">
      <div class="cal-heading">
        <span class="cal-icon"><i class="pi pi-calendar" aria-hidden="true"></i></span>
        <div>
          <h2 :id="calendarHeadingId">Calendario del taller</h2>
          <div class="cal-day" aria-live="polite">
            <strong>{{ dayTitle }}</strong>
            <span v-if="chosen">{{ summary(chosen) }}</span>
            <span v-else>Fuera de los días que muestra la barra</span>
            <Tag v-if="chosen?.late.length" severity="danger" icon="pi pi-flag-fill" :value="`${chosen.late.length === 1 ? 'Acaba tarde' : 'Acaban tarde'}: ${chosen.late.slice(0, 3).join(', ')}${chosen.late.length > 3 ? ` y ${chosen.late.length - 3} más` : ''}`" />
            <Button v-if="chosen?.plans.length" :label="`Abrir plan entregado${chosen.plans.length > 1 ? ` (versión ${chosen.plans[0].version})` : ''}`" icon="pi pi-file-pdf" size="small" text :loading="opening" @click="openPlan(chosen.plans[0])" />
          </div>
        </div>
      </div>
      <div class="cal-tools">
        <Button label="Cambios del plan" icon="pi pi-history" text size="small" aria-haspopup="dialog" @click="changesVisible = true" />
        <Button v-tooltip.bottom="'Ver más días'" icon="pi pi-search-minus" text rounded size="small" aria-label="Ver más días en la barra" :disabled="zoom === 0" @click="setZoom(zoom - 1)" />
        <Button v-tooltip.bottom="'Ver los días más anchos'" icon="pi pi-search-plus" text rounded size="small" aria-label="Ver los días de la barra más anchos" :disabled="zoom === ZOOMS.length - 1" @click="setZoom(zoom + 1)" />
      </div>
    </header>
    <div ref="scroller" class="cal-scroll">
      <div class="cal-track" role="group" aria-label="Elige un día; con las flechas pasas de uno a otro" :style="{ width: dayW * days.length + 'px' }" @keydown="onKey">
        <button v-for="day in days" :key="day.date" type="button" class="d" :data-date="day.date" :tabindex="day.date === focusable ? 0 : -1"
          :class="{ weekend: weekendOf(day.date), today: day.date === today, picked: day.date === date, range: inRange(day.date), month: day.date.endsWith('-01') }" :style="{ width: dayW + 'px' }"
          v-tooltip.bottom="{ value: tooltip(day), showDelay: 200 }" :aria-label="tooltip(day)" :aria-pressed="day.date === date" :aria-current="day.date === today ? 'date' : undefined" @click="date = day.date">
          <span class="d-flag"><i v-if="day.late.length" class="pi pi-flag-fill" aria-hidden="true"></i></span>
          <span class="d-load" aria-hidden="true">
            <b v-if="count(day)" :class="{ long: count(day) > 99 && dayW < 30 }">{{ count(day) }}</b>
            <i v-if="day.finished" class="done" :style="{ height: barH(day.finishedMinutes) + 'px' }"></i>
            <i v-if="day.blocked" class="blocked" :style="{ height: barH(day.minutes * day.blocked / day.phases) + 'px' }"></i>
            <i v-if="day.phases > day.blocked" class="plan" :style="{ height: barH(day.minutes * (1 - day.blocked / day.phases)) + 'px' }"></i>
          </span>
          <span class="d-num" aria-hidden="true">{{ showNumber(day.date) ? Number(day.date.slice(8)) : "" }}</span>
          <span class="d-foot" aria-hidden="true"><i v-if="day.plans.length" class="pi pi-file-pdf"></i></span>
          <span v-if="day.date.endsWith('-01') || day === days[0]" class="d-month" aria-hidden="true">{{ monthOf(day.date) }}</span>
        </button>
      </div>
    </div>
    <footer class="cal-legend">
      <span><i class="k plan"></i>Previsto</span><span><i class="k blocked"></i>Con aviso o sin material</span><span><i class="k done"></i>Terminado</span>
      <span><i class="pi pi-flag-fill late"></i>Orden que acaba tarde</span><span><i class="pi pi-file-pdf"></i>Plan entregado a taller</span>
      <span v-if="partial" class="cal-warn"><i class="pi pi-info-circle"></i>{{ partial }}</span>
    </footer>
    <CambiosPlan v-model="changesVisible" :rows="rows" :initial-day="date" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { fetchArchivedPdf, listDayPlans, type ArchivedDayPlan } from "@/services/Fabricacion/dayPlanArchive";
import { phaseCount } from "@/services/Fabricacion/operatorAgenda";
import { ordGet, ordMessage, type PlanRow } from "@/services/Fabricacion/ordersApi";
import { addDays, calendarDays, DAYS_AHEAD, DAYS_BACK, type CalendarDay, type FinishedDay } from "@/services/Fabricacion/planCalendar";
import { hours } from "@/services/Fabricacion/planTimeline";
import CambiosPlan from "./Dlg_CambiosPlan.vue";

/** `shown`: días que se ven debajo (uno, o los de la semana). */
const props = defineProps<{ rows: PlanRow[]; today: string; shown: string[] }>();
const date = defineModel<string>("date", { required: true });
const calendarHeadingId = useId();
const toast = useToast();
const changesVisible = ref(false);

const finished = ref<FinishedDay[]>([]);
const plans = ref<ArchivedDayPlan[]>([]);
const partial = ref("");
const pastFailed = ref(false);
const days = computed(() => calendarDays(props.today, props.rows, finished.value, plans.value));
const chosen = computed(() => days.value.find((day) => day.date === date.value));

/** Lo ya pasado es un complemento: si falla, la barra sigue sirviendo para moverse por el plan. */
let turn = 0;
async function loadPast() {
  const mine = ++turn;
  const [done, archived] = await Promise.allSettled([
    ordGet<FinishedDay[]>("/WebGetManufacturingFinishedDays"),
    listDayPlans(addDays(props.today, -DAYS_BACK), addDays(props.today, DAYS_AHEAD)),
  ]);
  if (mine !== turn) return;
  pastFailed.value = done.status === "rejected";
  finished.value = done.status === "fulfilled" ? done.value : [];
  plans.value = archived.status === "fulfilled" ? archived.value : [];
  const missing = [done.status === "rejected" && "las fases terminadas", archived.status === "rejected" && "los planes entregados"].filter(Boolean);
  partial.value = missing.length ? `No se han podido cargar ${missing.join(" ni ")}.` : "";
}
watch(() => props.rows, () => void loadPast(), { immediate: true });

const local = (iso: string) => new Date(`${iso}T12:00:00`);
const dayTitle = computed(() => local(date.value).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }));
const monthOf = (iso: string) => local(iso).toLocaleDateString("es-ES", { month: "short", year: "numeric" });
const weekendOf = (iso: string) => local(iso).getDay() % 6 === 0;
const inRange = (iso: string) => props.shown.length > 1 && iso >= props.shown[0] && iso <= props.shown[props.shown.length - 1];
const count = (day: CalendarDay) => day.phases + day.finished;
function summary(day: CalendarDay) {
  const parts = [];
  if (day.phases) parts.push(`${phaseCount(day.phases)} de ${day.orders === 1 ? "1 orden" : `${day.orders} órdenes`}, ${hours(day.minutes)}`);
  if (day.blocked) parts.push(`${day.blocked} con aviso o sin material`);
  if (day.finished) parts.push(`${day.finished === 1 ? "1 terminada" : `${day.finished} terminadas`}`);
  return parts.join(" · ") || (day.date < props.today ? (pastFailed.value ? "Sin datos de ese día" : "Sin fases terminadas") : "Sin trabajo previsto");
}
const tooltip = (day: CalendarDay) => [
  local(day.date).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }) + (day.date === props.today ? " (hoy)" : ""), summary(day),
  day.late.length && `${day.late.length === 1 ? "1 orden acaba" : `${day.late.length} órdenes acaban`} tarde`, day.plans.length && "Plan entregado a taller",
].filter(Boolean).join(". ");

const ZOOMS = [1, 1.25, 1.75, 2.5];
const MIN_W = 26;
const BAR_MAX = 46;
const zoom = ref(1);
const scroller = ref<HTMLElement>();
const available = ref(0);
const dayW = computed(() => Math.max(MIN_W, available.value / days.value.length) * ZOOMS[zoom.value]);
/** La barra más alta es el día con más trabajo, con un mínimo de 4 h para que un día casi vacío no parezca lleno. */
const top = computed(() => Math.max(240, ...days.value.map((day) => day.minutes + day.finishedMinutes)));
const barH = (minutes: number) => Math.max(3, Math.round((minutes / top.value) * BAR_MAX));
const showNumber = (iso: string) => dayW.value >= 30 || local(iso).getDay() === 1 || iso === props.today || iso === date.value;
function center(smooth = false) {
  const el = scroller.value;
  const index = days.value.findIndex((day) => day.date === date.value);
  if (!el || index < 0) return;
  const x = index * dayW.value;
  // Si el día ya se ve, no se mueve nada bajo el ratón.
  if (smooth && x >= el.scrollLeft && x + dayW.value <= el.scrollLeft + el.clientWidth) return;
  el.scrollTo({ left: x + dayW.value / 2 - el.clientWidth / 2, behavior: smooth && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
}
function setZoom(next: number) {
  zoom.value = Math.min(ZOOMS.length - 1, Math.max(0, next));
  void nextTick(() => center());
}
watch(date, () => void nextTick(() => center(true)));
let observer: ResizeObserver | undefined;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (Math.abs(available.value - entry.contentRect.width) < 1) return;
    available.value = entry.contentRect.width;
    void nextTick(() => center());
  });
  if (scroller.value) observer.observe(scroller.value);
});
onBeforeUnmount(() => { turn++; observer?.disconnect(); });

// Un solo punto de tabulación para los 90 días; dentro se mueve con las flechas.
const focusable = computed(() => (chosen.value ? date.value : props.today));
function onKey(event: KeyboardEvent) {
  const step = ({ ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7 } as Record<string, number>)[event.key];
  const from = (event.target as HTMLElement).dataset.date;
  if (!step || !from) return;
  event.preventDefault();
  const next = addDays(from, step);
  if (!days.value.some((day) => day.date === next)) return;
  date.value = next;
  void nextTick(() => scroller.value?.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus({ preventScroll: true }));
}

const opening = ref(false);
/** La pestaña se abre en el propio clic: si se abriera al llegar el PDF, el navegador la bloquearía. */
async function openPlan(plan: ArchivedDayPlan) {
  const tab = window.open("", "_blank");
  opening.value = true;
  try {
    const url = URL.createObjectURL(await fetchArchivedPdf(plan.id));
    if (tab) tab.location.href = url;
    else Object.assign(document.createElement("a"), { href: url, download: `${plan.code}.pdf` }).click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    tab?.close();
    toast.add({ severity: "error", summary: "No se pudo abrir el plan entregado", detail: ordMessage(e), life: 6000 });
  } finally {
    opening.value = false;
  }
}
</script>

<style scoped>
.cal { min-width: 0; padding: .7rem .95rem .8rem; border: 1px solid #dfe7d7; border-radius: 12px; background: #fff; }
.cal-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: .35rem .75rem; min-height: 2.6rem; padding-bottom: .65rem; }
.cal-heading { display: flex; align-items: flex-start; gap: .65rem; min-width: 0; }
.cal-heading h2 { margin: 0 0 .2rem; color: #1c3041; font-size: 1.05rem; line-height: 1.35; }
.cal-icon { display: grid; flex: 0 0 2.25rem; height: 2.25rem; place-items: center; border-radius: .65rem; background: #eaf3d9; color: #4c660d; }
.cal-day { display: flex; align-items: center; flex-wrap: wrap; gap: .2rem .65rem; min-width: 0; color: #445369; font-size: .95rem; }
.cal-day strong { color: #253549; font-size: .95rem; }
.cal-day strong::first-letter { text-transform: uppercase; }
.cal-tools { display: flex; align-items: center; flex-wrap: wrap; }
.cal-tools :deep(.p-button-icon-only) { width: 2.5rem; height: 2.5rem; }
.cal-scroll { overflow-x: auto; overflow-y: hidden; padding-bottom: 2px; }
.cal-track { display: flex; }
.d { position: relative; display: grid; grid-template-rows: 1.15rem minmax(4.5rem, auto) 1.65rem 1.3rem 1.2rem; flex: none; justify-items: center; box-sizing: border-box; padding: 0; border: 0; background: none; color: #34445a; font: inherit; cursor: pointer; }
.d.weekend { background: #f4f6f3; }
.d.range { background: #edf4da; }
.d.month { box-shadow: inset 1px 0 0 #b9c7a5; }
.d:hover { background: #e8f1d4; }
.d.picked { background: #e2eec4; box-shadow: inset 0 0 0 2px #5e7c00; border-radius: 5px; }
.d:focus-visible { outline: 2px solid #253549; outline-offset: -2px; border-radius: 5px; }
.d-flag { align-self: end; color: #bc2638; line-height: 1; }
.d-flag i { font-size: .85rem; }
.d-load { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; width: 100%; border-bottom: 1px solid #b9c7a5; }
.d-load b { color: #253549; font-size: .9rem; font-variant-numeric: tabular-nums; line-height: 1.2; }
.d-load b.long { font-size: .76rem; }
.d-load i { width: min(70%, 26px); }
.plan { background: #7c9c12; }
.blocked { background: #c77700; }
.done { background: #7f8b99; }
.d-num { font-size: .9rem; font-variant-numeric: tabular-nums; line-height: 1.6rem; }
.d.today .d-num { padding: 0 3px; border-radius: 4px; background: #bf2638; color: #fff; font-weight: 700; }
.d-foot i { color: #3f6bb0; font-size: .9rem; }
.d-month { position: absolute; z-index: 1; bottom: 0; left: 4px; color: #35502a; font-size: .86rem; font-weight: 700; white-space: nowrap; pointer-events: none; }
.cal-legend { display: flex; flex-wrap: wrap; gap: .3rem 1rem; margin-top: .55rem; color: #445369; font-size: .9rem; }
.cal-legend span { display: inline-flex; align-items: center; gap: 5px; }
.cal-legend .pi { font-size: .88rem; color: #3f6bb0; }
.cal-legend .late { color: #bc2638; }
.cal-legend .cal-warn, .cal-legend .cal-warn .pi { color: #8a5200; }
.k { width: 10px; height: 10px; border-radius: 2px; }
</style>
