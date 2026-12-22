<template>
  <Dialog v-model:visible="visible" modal header="Plan de taller del día" :style="{ width: 'min(1120px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <div class="rep-bar">
      <FloatLabel variant="on">
        <DatePicker id="repDate" v-model="day" dateFormat="dd/mm/yy" :minDate="today" :maxDate="maxDay" showIcon :disabled="loading" @update:modelValue="rebuild" />
        <label for="repDate">Día</label>
      </FloatLabel>
      <Button label="Hoy" size="small" text :disabled="loading" @click="setOffset(0)" />
      <Button label="Mañana" size="small" text :disabled="loading" @click="setOffset(1)" />
      <small class="muted">Se puede consultar desde hoy hasta {{ maxLabel }}. Para entregarlo en papel o en PDF, usa «Imprimir / guardar PDF».</small>
    </div>
    <div v-if="error" class="rep-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>
    <div v-else-if="loading" class="rep-state"><i class="pi pi-spin pi-spinner"></i> Calculando el plan del día…</div>
    <div v-else-if="report" class="rep-preview" v-html="`<style>${REPORT_CSS}</style>${reportHtml(report)}`"></div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" @click="visible = false" />
          <Button label="Imprimir / guardar PDF" icon="pi pi-print" :disabled="!report || loading" @click="print" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import { useToast } from "primevue/usetoast";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { listIncidents, toIsoDate } from "@/services/Fabricacion/simulatorApi";
import { REPORT_CSS, buildDayReport, reportDocument, reportHtml, type DayReport, type ReportSource } from "@/services/Fabricacion/dayReport";

const props = defineProps<{ modelValue: boolean; initialDay?: string }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();

const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const today = ref(startOfToday());
const maxDay = computed(() => new Date(today.value.getTime() + 13 * 86_400_000));
const maxLabel = computed(() => maxDay.value.toLocaleDateString("es-ES", { day: "numeric", month: "long" }));
const day = ref<Date>(startOfToday());
const loading = ref(false);
const error = ref("");
const report = ref<DayReport | null>(null);
let source: ReportSource | null = null;
let incidents: Awaited<ReturnType<typeof listIncidents>> = [];

const longDate = (d: Date) => d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Se abre con el día que se está mirando; si queda fuera de lo consultable, con el más cercano. */
function openingDay() {
  const asked = props.initialDay ? new Date(`${props.initialDay}T00:00:00`) : today.value;
  return new Date(Math.min(maxDay.value.getTime(), Math.max(today.value.getTime(), asked.getTime())));
}

function rebuild() {
  if (!source || !day.value) return;
  report.value = buildDayReport(source, incidents, toIsoDate(day.value), longDate(day.value));
}

const setOffset = (days: number) => { const d = startOfToday(); d.setDate(d.getDate() + days); day.value = d; rebuild(); };

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [monitor, open] = await Promise.all([ordGet<ReportSource>("/WebGetManufacturingMonitor", { days: 30 }), listIncidents().catch(() => [])]);
    source = monitor;
    incidents = open;
    rebuild();
  } catch (e) {
    report.value = null;
    error.value = `No se pudo calcular el plan del día. ${ordMessage(e)}`;
  } finally {
    loading.value = false;
  }
}

function print() {
  if (!report.value) return;
  const win = window.open("", "_blank");
  if (!win) {
    toast.add({ severity: "warn", summary: "El navegador ha bloqueado la ventana de impresión", detail: "Permite las ventanas emergentes para este sitio e inténtalo de nuevo.", life: 6000 });
    return;
  }
  win.document.open();
  win.document.write(reportDocument(report.value));
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 300);
}

watch(() => props.modelValue, (open) => {
  if (!open) return;
  today.value = startOfToday();
  day.value = openingDay();
  void load();
}, { immediate: true });
</script>

<style scoped>
.rep-bar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 12px; }
.muted { color: var(--p-text-muted-color); }
.rep-error { display: flex; gap: 8px; align-items: center; color: #c0392b; }
.rep-state { padding: 2rem; text-align: center; color: var(--p-text-muted-color); }
.rep-preview { max-height: min(62vh, 640px); overflow: auto; border: 1px solid #dfe5cf; border-radius: 12px; background: #fff; padding: 16px 18px; }
</style>
