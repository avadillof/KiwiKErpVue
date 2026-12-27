<template>
  <Dialog v-model:visible="visible" modal header="¿Cuándo puedo entregar?" :style="{ width: 'min(1180px, 97vw)' }"
    :draggable="false" class="kiwik-dialog fr-dialog" @show="onShow">
    <div class="fr-lines">
      <div v-for="(line, i) in lines" :key="line.key" class="fr-line">
        <FloatLabel variant="on" class="fr-product">
          <Select :id="`frProduct${i}`" v-model="line.productId" :options="productOptions" optionLabel="label" optionValue="pkid" filter showClear :loading="loadingProducts" class="w-full" @filter="onProductFilter" />
          <label :for="`frProduct${i}`">Artículo *</label>
        </FloatLabel>
        <FloatLabel variant="on" class="fr-qty">
          <InputNumber :id="`frQty${i}`" v-model="line.quantity" :min="0" :minFractionDigits="0" :maxFractionDigits="6" locale="es-ES" class="w-full" />
          <label :for="`frQty${i}`">Cantidad *</label>
        </FloatLabel>
        <Button icon="pi pi-trash" text rounded severity="danger" title="Quitar el artículo" :disabled="lines.length === 1" @click="removeLine(i)" />
      </div>
      <div><Button label="Añadir artículo" icon="pi pi-plus" text size="small" :disabled="lines.length >= MAX_LINES" @click="addLine()" /></div>
    </div>
    <form class="fr-form" @submit.prevent="calculate()">
      <FloatLabel variant="on">
        <Select id="frPriority" v-model="priority" :options="PRIORITY_OPTIONS" optionLabel="label" optionValue="value" class="w-full" />
        <label for="frPriority">Prioridad</label>
      </FloatLabel>
      <FloatLabel variant="on">
        <DatePicker id="frTarget" v-model="targetDate" dateFormat="dd/mm/yy" showIcon :minDate="today" class="w-full" />
        <label for="frTarget">Fecha pedida por el cliente</label>
      </FloatLabel>
      <FloatLabel variant="on">
        <InputNumber id="frMargin" v-model="margin" :min="0" :max="200" suffix=" %" class="w-full" />
        <label for="frMargin">Margen de seguridad</label>
      </FloatLabel>
      <div class="fr-lots"><ToggleSwitch v-model="byLots" inputId="frLots" /><label for="frLots">Optimizar por lotes <small>Busca si repartir la cantidad en varias órdenes la acaba antes.</small></label></div>
      <div class="fr-go"><Button type="submit" label="Calcular" icon="pi pi-calculator" :loading="loading" :disabled="!canCalculate" /></div>
    </form>

    <div v-if="error" class="fr-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>
    <div v-else-if="loading" class="fr-state"><i class="pi pi-spin pi-spinner"></i> Calculando sobre el plan de taller…</div>
    <div v-else-if="!result" class="fr-state">Elige un artículo fabricable y la cantidad. Se simula la orden en el secuenciador, con la carga actual del taller, sin crear nada.</div>

    <template v-else>
      <section ref="resultStart" class="fr-result" tabindex="-1" aria-label="Resultado de la simulación">
        <div v-if="result.qualityHold" class="fr-kpis"><div class="fr-kpi is-conditional"><span>Entrega</span><b>Sin previsión de entrega</b><small>{{ result.problem }}</small></div></div>
        <div v-else-if="result.problem" class="fr-error"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i><span>{{ result.problem }}</span></div>
        <PnCompararLotes v-else-if="result.lots?.split" :lots="result.lots" :targetDate="result.targetDate" :materials="result.materials.status" :conditions="result.conditions" />
        <div v-else class="fr-kpis">
          <div class="fr-kpi">
            <span>Fecha teórica de taller</span><b>{{ promiseDate(result.earliestFinish, true) }}</b>
            <small>{{ result.materials.status === "READY" ? "Con los componentes disponibles" : "Como si no faltara ningún componente" }}</small>
          </div>
          <div class="fr-kpi is-main" :class="{ 'is-conditional': !result.viable || result.materials.status !== 'READY' || result.conditions?.length }">
            <span>Fecha de entrega viable</span>
            <template v-if="result.viable">
              <b>{{ promiseDate(result.viable.recommendedDate) }}</b>
              <small v-if="result.materials.arrival">Si el material llega el {{ promiseDate(result.materials.arrival) }}. {{ marginText(result.viable.marginDays) }}</small>
              <small v-else>{{ marginText(result.viable.marginDays) }}{{ result.conditions?.length ? ". Condicionada a Calidad" : "" }}</small>
            </template>
            <template v-else>
              <b>Sin fecha</b>
              <small>{{ result.materials.status === "UNKNOWN" ? "No se sabe cuándo llegan todos los componentes que faltan." : "El taller no puede colocarla después de que llegue el material." }}</small>
            </template>
          </div>
          <div v-if="result.targetDate" class="fr-kpi" :class="verdict.tone">
            <span>Fecha pedida {{ promiseDate(result.targetDate) }}</span>
            <b>{{ verdict.text }}</b>
            <small v-if="result.meetsTarget && !result.viable">El taller acabaría a tiempo, pero depende de los componentes.</small>
            <small v-else-if="result.viable?.meetsTarget && result.viable.meetsMargin === false">El taller acaba a tiempo, pero la fecha viable se pasa.</small>
          </div>
        </div>
        <Message v-if="result.lots && !result.lots.split" severity="info" :closable="false" icon="pi pi-clone" class="mb-3"><b>{{ result.lots.status === "NOT_POSSIBLE" ? "No se puede dividir en lotes." : "No conviene dividir en lotes." }}</b> {{ result.lots.reason }} {{ result.lots.skipped.join(" ") }}<template v-if="result.lots.status === 'NOT_POSSIBLE'"> Se configura en Procesos de fabricación, en el menú de cada proceso.</template></Message>
        <Message v-else-if="result.lots?.skipped.length" severity="secondary" :closable="false" class="mb-3">Va sin dividir: {{ result.lots.skipped.join(" ") }}</Message>
      </section>

      <PnEntregasParciales v-if="result.partial && result.targetDate" :partial="result.partial" :targetDate="result.targetDate" />

      <section v-if="inspections.length" class="fr-quality">
        <h3 class="fr-section"><i class="pi pi-verified" aria-hidden="true"></i> Inspecciones externas</h3>
        <p>La orden todavía no existe, así que no hay convocatoria. Pon cuándo esperas cada respuesta para calcular la entrega. Solo vale para esta consulta, no se guarda.</p>
        <div v-for="i in inspections" :key="i.controlId" class="fr-quality-row">
          <span><b>{{ i.name }}</b><small>{{ [i.body, i.productCode].filter(Boolean).join(" · ") }}</small><small>{{ MODE_TEXT[i.mode] }}</small></span>
          <FloatLabel variant="on"><DatePicker :id="`frAnswer${i.controlId}`" :modelValue="fromIsoDate(answers[i.controlId] ?? null)" dateFormat="dd/mm/yy" showIcon showButtonBar :minDate="today" fluid @update:modelValue="answer(i.controlId, $event as Date | null)" /><label :for="`frAnswer${i.controlId}`">Respuesta esperada</label></FloatLabel>
        </div>
        <ul v-if="result.conditions?.length"><li v-for="c in result.conditions" :key="c">{{ c }}</li></ul>
      </section>

      <section v-if="result.materials.lines.length" class="fr-materials">
        <h3 class="fr-section"><i class="pi pi-box" aria-hidden="true"></i> Componentes que faltan <Tag :value="String(result.materials.lines.length)" severity="warn" /></h3>
        <p>Van detrás de lo que ya necesitan las órdenes confirmadas. {{ result.materials.status === "UNKNOWN" ? "Mientras uno no tenga fecha, no hay fecha para la cantidad entera." : "La entrega viable cuenta desde el día siguiente a la última llegada." }}</p>
        <ul>
          <li v-for="m in result.materials.lines" :key="m.code">
            <span><b>{{ m.code }}</b><small>{{ m.description }}</small></span>
            <span>Faltan {{ formatQuantity(m.missing) }} de {{ formatQuantity(m.needed) }}</span>
            <span v-if="m.expectedDate"><b>Llega el {{ promiseDate(m.expectedDate) }}</b><small>{{ m.source }}</small></span>
            <span v-else><b class="fr-unknown">Sin fecha</b><small>{{ m.reason }}</small></span>
          </li>
        </ul>
      </section>

      <div v-if="routeProblemLines.length" class="fr-stale">
        <div class="fr-section"><i class="pi pi-sitemap"></i> Ruta con fases sin centro utilizable</div>
        <div v-for="l in routeProblemLines" :key="l.productId" class="fr-stale-row">
          <div><b>{{ l.productCode }}</b><br /><small class="fr-muted">{{ l.problem }}</small></div>
          <Button label="Corregir la ruta" icon="pi pi-wrench" size="small" severity="secondary" outlined @click="openFix(l.productId)" />
        </div>
      </div>

      <div v-if="staleOrders.length" class="fr-stale">
        <div class="fr-section"><i class="pi pi-wrench"></i> Órdenes con la ruta desactualizada</div>
        <p>Estas OF se congelaron con una ruta anterior o sin centro de trabajo, y no usan lo que tiene hoy el artículo.</p>
        <div v-for="o in staleOrders" :key="o.id" class="fr-stale-row">
          <div><b>{{ o.code }}</b> <small>{{ o.productCode }} × {{ formatQuantity(o.quantity) }}</small><br /><small class="fr-muted">{{ o.reason }}</small></div>
          <Button v-if="o.canRefresh" label="Actualizar a la revisión vigente" icon="pi pi-refresh" size="small" severity="secondary" outlined :loading="refreshingId === o.id" @click="askRefresh(o)" />
          <small v-else class="fr-muted fr-stale-why"><i class="pi pi-lock"></i> {{ o.refreshIssue }}</small>
        </div>
      </div>

      <div v-for="w in otherWarnings" :key="w" class="fr-warn"><i class="pi pi-info-circle" aria-hidden="true"></i><span>{{ w }}</span></div>

      <template v-if="result.lines.length > 1">
        <div class="fr-section">Fecha de cada artículo</div>
        <DataTable :value="result.lines" size="small" stripedRows>
          <Column header="Artículo"><template #body="{ data }"><b>{{ data.productCode }}</b> <span class="fr-sub">{{ data.productDescription }}</span></template></Column>
          <Column header="Cantidad"><template #body="{ data }">{{ data.quantity }}</template></Column>
          <Column header="Lo antes posible"><template #body="{ data }"><Tag v-if="data.problem" value="Sin fecha" severity="danger" /><span v-else>{{ promiseDate(data.earliestFinish, true) }}</span></template></Column>
        </DataTable>
      </template>

      <template v-if="phaseRows.length">
        <h3 class="fr-section">{{ result.materials.status !== "READY" ? "Fases según la fecha teórica" : result.lots?.split ? "Fases sin dividir" : "Fases previstas" }} <Tag :value="String(phaseRows.length)" severity="secondary" /></h3>
        <DataTable :value="phaseRows" size="small" stripedRows :paginator="phaseRows.length > 10" :rows="10" :rowsPerPageOptions="[10, 25, 50]">
          <Column v-if="result.lines.length > 1" field="productCode" header="Artículo" />
          <Column field="operation" header="Operación" />
          <Column header="Recurso"><template #body="{ data }">{{ data.resource }}<small v-if="data.operators?.length" class="fr-sub block">{{ data.operators.filter(Boolean).join(", ") }}</small></template></Column>
          <Column header="Inicio"><template #body="{ data }">{{ promiseDate(data.start, true) }}</template></Column>
          <Column header="Fin"><template #body="{ data }">{{ promiseDate(data.end, true) }}</template></Column>
          <Column header="Trabajo"><template #body="{ data }">{{ data.workMinutes ?? 0 }} min</template></Column>
          <Column header="Aviso"><template #body="{ data }"><Tag v-if="data.noTimes" value="Sin tiempos" severity="warn" /><span v-else-if="data.issue">{{ data.issue }}</span></template></Column>
        </DataTable>
      </template>

      <template v-if="affected.length">
        <div class="fr-section">{{ result.lots?.split ? "Órdenes que se retrasarían por meter estos lotes" : "Órdenes que se retrasarían por meter ésta" }}</div>
        <DataTable :value="affected" size="small" stripedRows>
          <Column field="orderCode" header="Orden" />
          <Column field="productCode" header="Artículo" />
          <Column header="Objetivo"><template #body="{ data }">{{ promiseDate(data.targetDate) }}</template></Column>
          <Column header="Antes"><template #body="{ data }">{{ promiseDate(data.baseFinish, true) }}</template></Column>
          <Column header="Después"><template #body="{ data }">{{ promiseDate(data.newFinish, true) }}</template></Column>
          <Column header="Retraso"><template #body="{ data }">{{ data.newLateDays ?? 0 }} d</template></Column>
        </DataTable>
      </template>
    </template>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div><Button label="Cerrar" text severity="secondary" @click="visible = false" /></div>
      </div>
    </template>
  </Dialog>
  <DlgCorregirRuta v-model:visible="fixVisible" :productId="fixProductId" @fixed="onRouteFixed" />
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import { PRIORITY_OPTIONS, formatQuantity, fromIsoDate, ordGet, ordMessage, ordPost, toIsoDate } from "@/services/Fabricacion/ordersApi";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { promiseDate, promiseInspections, promiseVerdict } from "@/services/Fabricacion/promiseApi";
import type { PromiseOrder, PromisePhase, PromiseResult } from "@/services/Fabricacion/promiseApi";
import type { RouteFixResult } from "@/services/Fabricacion/promiseApi";
import DlgCorregirRuta from "./Dlg_CorregirRuta.vue";
import PnCompararLotes from "./Pn_CompararLotes.vue";
import PnEntregasParciales from "./Pn_EntregasParciales.vue";

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const today = new Date();
const MAX_LINES = 20;
type FormLine = { key: number; productId: number | null; quantity: number | null };
let lineKey = 0;
const newLine = (): FormLine => ({ key: ++lineKey, productId: null, quantity: null });
const lines = ref<FormLine[]>([newLine()]);
const addLine = () => { if (lines.value.length < MAX_LINES) lines.value.push(newLine()); };
const removeLine = (index: number) => { if (lines.value.length > 1) lines.value.splice(index, 1); };
const priority = ref(3);
const margin = ref<number | null>(20);
const byLots = ref(false);
const targetIso = ref<string | null>(null);
const targetDate = computed<Date | null>({ get: () => fromIsoDate(targetIso.value), set: (v) => (targetIso.value = toIsoDate(v)) });

const productOptions = ref<{ pkid: number; label: string }[]>([]);
const loadingProducts = ref(false);
const loading = ref(false);
const error = ref("");
const result = ref<PromiseResult | null>(null);
const resultStart = ref<HTMLElement>();
const allWarnings = computed(() => [...new Set(result.value?.warnings ?? [])]);
const isMaterialWarning = (warning: string) => warning.startsWith("Faltan componentes:");
const otherWarnings = computed(() => allWarnings.value.filter((warning) => !isMaterialWarning(warning)));
const affected = computed(() => result.value?.lots?.split?.affected ?? result.value?.affected ?? []);
const verdict = computed(() => {
  const r = result.value!;
  // Con entrega viable se juzga esa. Sin ella, la teórica solo sirve para saber si ni siquiera el taller llega.
  if (!r.viable && r.materials.status !== "UNKNOWN") return { text: "No llegamos", tone: "is-bad" };
  return promiseVerdict({ meetsTarget: r.viable?.meetsTarget ?? r.meetsTarget, meetsMargin: r.viable?.meetsMargin, conditions: r.conditions }, r.materials.status);
});
const marginText = (days: number) => (!days ? "Sin margen" : days === 1 ? "Con 1 día de margen" : `Con ${days} días de margen`);
const inspections = computed(() => promiseInspections(result.value?.lines ?? []));
const MODE_TEXT = { HOLD: "La fabricación para hasta tener el resultado.", WITNESS: "El inspector tiene que estar presente.", DOCUMENT: "Se puede fabricar, pero no expedir sin el certificado." };
/** Respuestas supuestas, por control. */
const answers = ref<Record<number, string>>({});
function answer(id: number, value: Date | null) {
  const iso = toIsoDate(value);
  if ((answers.value[id] ?? null) === (iso || null)) return;
  if (iso) answers.value[id] = iso; else delete answers.value[id];
  void calculate();
}
let filterTimer: number | undefined;

const canCalculate = computed(() => lines.value.every((l) => !!l.productId && !!l.quantity && l.quantity > 0) && !loading.value);
const phaseRows = computed<(PromisePhase & { productCode: string })[]>(() => (result.value?.lines ?? []).flatMap((l) => l.phases.map((p) => ({ ...p, productCode: l.productCode }))));

async function loadProducts(query: string) {
  loadingProducts.value = true;
  try {
    const found = await ordGet<{ pkid: number; label: string }[]>("/WebGetManufacturingOrderProducts", { query: encodeURIComponent(query.trim()) });
    const current = productOptions.value.filter((o) => lines.value.some((l) => l.productId === o.pkid) && !found.some((f) => f.pkid === o.pkid));
    productOptions.value = [...found, ...current];
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loadingProducts.value = false;
  }
}
const onProductFilter = (event: { value: string }) => {
  window.clearTimeout(filterTimer);
  filterTimer = window.setTimeout(() => void loadProducts(event.value ?? ""), 300);
};
const onShow = () => {
  result.value = null;
  answers.value = {};
  error.value = "";
  if (!productOptions.value.length) void loadProducts("");
};

// Líneas cuyo problema viene de la ruta (fase sin centro o sin máquinas): se puede corregir la ruta desde aquí.
const routeProblemLines = computed(() =>
  (result.value?.lines ?? []).filter((l) => l.problem && l.phases.some((p) => /centro|máquina/i.test(p.issue ?? "") || /máquina/i.test(l.problem ?? ""))),
);
const fixVisible = ref(false);
const fixProductId = ref<number | null>(null);
function openFix(productId: number) {
  fixProductId.value = productId;
  fixVisible.value = true;
}
async function onRouteFixed(r: RouteFixResult) {
  toast.add({ severity: "success", summary: `Ruta ${r.processCode} corregida`, detail: `Revisión ${r.revision} vigente (${r.products} artículo(s)). Se recalcula el plazo.`, life: 5000 });
  await calculate();
}

const confirmService = useConfirm();
const toast = useToast();
const refreshingId = ref<number | null>(null);
/** OF afectadas de todas las líneas, con el artículo al que pertenecen. */
const staleOrders = computed(() =>
  (result.value?.lines ?? []).flatMap((line) => (line.orders ?? []).map((o: PromiseOrder) => ({ ...o, productCode: line.productCode }))),
);
function askRefresh(order: PromiseOrder) {
  confirmService.require({
    header: "Actualizar a la revisión vigente",
    message: `Se volverán a copiar a ${order.code} la ruta y la lista de materiales vigentes ahora (con sus tiempos). Solo es posible si ninguna fase ha empezado y no hay OF hijas. ¿Continuar?`,
    icon: "pi pi-refresh",
    acceptLabel: "Actualizar",
    rejectLabel: "Cancelar",
    accept: async () => {
      refreshingId.value = order.id;
      try {
        await ordPost(`/WebRefreshManufacturingOrder/${order.id}`);
        toast.add({ severity: "success", summary: `Orden ${order.code} actualizada`, detail: "Se recalcula el plazo.", life: 3000 });
        await calculate();
      } catch (e) {
        toast.add({ severity: "error", summary: "No se pudo actualizar la orden", detail: ordMessage(e), life: 6000 });
      } finally {
        refreshingId.value = null;
      }
    },
  });
}

async function calculate() {
  if (!canCalculate.value) return;
  loading.value = true;
  error.value = "";
  result.value = null;
  try {
    const params: Record<string, string | number> = {
      lines: lines.value.map((l) => `${l.productId}:${l.quantity}`).join(";"),
      priority: priority.value,
      margin: margin.value ?? 0,
    };
    if (targetIso.value) params.targetDate = targetIso.value;
    const expected = Object.entries(answers.value).map(([id, day]) => `${id}:${day}`).join(";");
    if (expected) params.inspections = expected;
    if (byLots.value) params.lots = 1;
    result.value = await ordGet<PromiseResult>("/WebGetManufacturingPromise", params);
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
  if (result.value) {
    await nextTick();
    resultStart.value?.focus({ preventScroll: true });
    resultStart.value?.scrollIntoView({ block: "nearest" });
  }
}
</script>

<style scoped>
:global(.kiwik-dialog.fr-dialog.p-dialog) { max-height: min(94vh, 94dvh); }
:global(.kiwik-dialog.fr-dialog > .p-dialog-content) {
  display: block !important;
  min-height: 0;
  height: auto !important;
  overflow: auto !important;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}
:global(.kiwik-dialog.fr-dialog > .p-dialog-header),
:global(.kiwik-dialog.fr-dialog > .p-dialog-footer) { flex-shrink: 0; }
.fr-result { scroll-margin-block: 12px; }
.fr-result:focus { outline: none; }
.fr-materials { margin: .55rem 0 1rem; padding: .1rem .9rem .5rem; border: 1px solid #efcc89; border-radius: 10px; background: #fffaf0; }
.fr-materials h3 i { color: #825308; }
.fr-materials p { margin: 0 0 .3rem; font-size: .85rem; line-height: 1.45; color: var(--p-text-muted-color); }
.fr-materials ul { list-style: none; margin: 0; padding: 0; }
.fr-materials li { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, .7fr) minmax(0, 1.5fr); gap: .9rem; padding: .5rem 0; border-top: 1px solid #f0dcb4; font-size: .9rem; }
.fr-materials small { display: block; color: var(--p-text-muted-color); line-height: 1.4; }
.fr-unknown { color: #825308; }
.fr-quality { margin: .6rem 0 1rem; padding: .1rem .9rem .7rem; border: 1px solid #ddd3f5; border-radius: 10px; background: #faf8ff; }
.fr-quality h3 i { color: #6941b8; }
.fr-quality p { margin: 0 0 .3rem; color: var(--p-text-muted-color); font-size: .85rem; line-height: 1.45; }
.fr-quality-row { display: grid; grid-template-columns: minmax(0, 1fr) 14rem; align-items: center; gap: 1rem; padding: .6rem 0; }
.fr-quality-row + .fr-quality-row { border-top: 1px solid #ddd3f5; }
.fr-quality small { display: block; color: var(--p-text-muted-color); line-height: 1.45; }
.fr-quality ul { margin: .2rem 0 0; padding-left: 1.1rem; font-size: .86rem; line-height: 1.5; }
.fr-stale { border: 1px solid #f2d9a6; background: #fff9ec; border-radius: 10px; padding: 0.6rem 0.9rem; margin: 0.6rem 0; }
.fr-stale p { margin: 0.2rem 0 0.5rem; color: #6b5a2a; font-size: 0.82rem; }
.fr-stale-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px dotted #ecd9ae; }
.fr-stale-why { max-width: 420px; text-align: right; }
.fr-muted { color: #6b7280; }
.fr-lines { display: flex; flex-direction: column; gap: 0.9rem; margin: 0.5rem 0 1rem; }
.fr-line { display: grid; grid-template-columns: minmax(0, 1fr) 170px auto; gap: 0.75rem; align-items: center; }
.fr-form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: 1.1rem 0.75rem; align-items: start; margin: 0 0 1rem; }
.fr-go { align-self: start; grid-column: 4; grid-row: 1; }
.fr-lots { grid-column: 1 / -1; display: flex; align-items: center; gap: .7rem; }
.fr-lots > :first-child { flex-shrink: 0; }
.fr-lots label { font-weight: 550; }
.fr-lots small { margin-left: .4rem; font-weight: 400; color: var(--p-text-muted-color); }
.fr-sub { color: var(--p-text-muted-color); }
.fr-form :deep(.p-inputnumber), .fr-form :deep(.p-datepicker), .fr-form :deep(.p-select), .fr-line :deep(.p-inputnumber), .fr-line :deep(.p-select) { width: 100%; }
.fr-line :deep(.p-inputnumber-input) { width: 100%; min-width: 0; }
.fr-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color); }
.fr-error, .fr-warn { display: flex; gap: 0.5rem; align-items: flex-start; padding: 0.6rem 0.8rem; border-radius: 6px; margin: 0.5rem 0; }
.fr-error { background: var(--p-red-50, #fef2f2); color: var(--p-red-700, #b91c1c); }
.fr-warn { background: var(--p-orange-50, #fff7ed); color: var(--p-orange-700, #c2410c); }
.fr-kpis { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 0.5rem 0 1rem; }
.fr-kpi { flex: 1 1 200px; border: 1px solid var(--p-content-border-color); border-radius: 8px; padding: 0.7rem 0.9rem; display: flex; flex-direction: column; gap: 0.15rem; }
.fr-kpi span, .fr-kpi small { color: var(--p-text-muted-color); font-size: 0.8rem; }
.fr-kpi b { font-size: 1.25rem; }
.fr-kpi.is-main { border-color: var(--p-primary-color); }
.fr-kpi.is-conditional { border-color: #efcc89; background: #fffaf0; }
.fr-kpi.is-conditional b { color: #825308; }
.fr-kpi.is-ok b { color: var(--p-green-600, #16a34a); }
.fr-kpi.is-bad b { color: var(--p-red-600, #dc2626); }
.fr-section { font-size: .93rem; font-weight: 600; margin: 1rem 0 0.4rem; }
@media (max-width: 760px) { .fr-materials li { grid-template-columns: 1fr; gap: .15rem; } .fr-form { grid-template-columns: repeat(2, minmax(0, 1fr)); } .fr-go { grid-column: 1 / -1; grid-row: auto; } .fr-line { grid-template-columns: minmax(0, 1fr) 120px auto; } }
</style>
