<template>
  <Dialog v-model:visible="visible" modal header="¿Cuándo puedo entregar?" :style="{ width: 'min(1180px, 97vw)' }" :draggable="false" class="kiwik-dialog" @show="onShow">
    <form class="fr-form" @submit.prevent="calculate()">
      <div class="fr-product">
        <FloatLabel variant="on">
          <Select id="frProduct" v-model="productId" :options="productOptions" optionLabel="label" optionValue="pkid" filter showClear :loading="loadingProducts" class="w-full" @filter="onProductFilter" />
          <label for="frProduct">Artículo *</label>
        </FloatLabel>
      </div>
      <FloatLabel variant="on">
        <InputNumber id="frQty" v-model="quantity" :min="0" :minFractionDigits="0" :maxFractionDigits="6" locale="es-ES" class="w-full" />
        <label for="frQty">Cantidad *</label>
      </FloatLabel>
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
      <div class="fr-go"><Button type="submit" label="Calcular" icon="pi pi-calculator" :loading="loading" :disabled="!canCalculate" /></div>
    </form>

    <div v-if="error" class="fr-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>
    <div v-else-if="loading" class="fr-state"><i class="pi pi-spin pi-spinner"></i> Calculando sobre el plan de taller…</div>
    <div v-else-if="!result" class="fr-state">Elige un artículo fabricable y la cantidad. Se simula la orden en el secuenciador, con la carga actual del taller, sin crear nada.</div>

    <template v-else>
      <div v-if="result.problem" class="fr-error"><i class="pi pi-exclamation-triangle"></i><span>{{ result.problem }}</span></div>
      <div v-else class="fr-kpis">
        <div class="fr-kpi"><span>Lo antes posible</span><b>{{ promiseDate(result.earliestFinish, true) }}</b></div>
        <div class="fr-kpi is-main"><span>Fecha que puedes prometer</span><b>{{ promiseDate(result.recommendedDate) }}</b><small>+{{ result.marginDays }} día(s) de margen ({{ result.marginPercent }} %)</small></div>
        <div v-if="result.targetDate" class="fr-kpi" :class="result.meetsTarget ? 'is-ok' : 'is-bad'">
          <span>Fecha pedida {{ promiseDate(result.targetDate) }}</span>
          <b>{{ result.meetsTarget ? "Llegamos" : "No llegamos" }}</b>
        </div>
      </div>

      <div v-for="w in result.warnings" :key="w" class="fr-warn"><i class="pi pi-info-circle"></i><span>{{ w }}</span></div>

      <template v-if="result.phases.length">
        <div class="fr-section">Fases previstas</div>
        <DataTable :value="result.phases" size="small" stripedRows>
          <Column field="operation" header="Operación" />
          <Column field="resource" header="Recurso" />
          <Column header="Inicio"><template #body="{ data }">{{ promiseDate(data.start, true) }}</template></Column>
          <Column header="Fin"><template #body="{ data }">{{ promiseDate(data.end, true) }}</template></Column>
          <Column header="Trabajo"><template #body="{ data }">{{ data.workMinutes ?? 0 }} min</template></Column>
          <Column header="Aviso"><template #body="{ data }"><Tag v-if="data.noTimes" value="Sin tiempos" severity="warn" /><span v-else-if="data.issue">{{ data.issue }}</span></template></Column>
        </DataTable>
      </template>

      <template v-if="result.affected.length">
        <div class="fr-section">Órdenes que se retrasarían por meter ésta</div>
        <DataTable :value="result.affected" size="small" stripedRows>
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
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import Select from "primevue/select";
import Tag from "primevue/tag";
import { PRIORITY_OPTIONS, fromIsoDate, ordGet, ordMessage, toIsoDate } from "@/services/Fabricacion/ordersApi";
import { promiseDate } from "@/services/Fabricacion/promiseApi";
import type { PromiseResult } from "@/services/Fabricacion/promiseApi";

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const today = new Date();
const productId = ref<number | null>(null);
const quantity = ref<number | null>(null);
const priority = ref(3);
const margin = ref<number | null>(20);
const targetIso = ref<string | null>(null);
const targetDate = computed<Date | null>({ get: () => fromIsoDate(targetIso.value), set: (v) => (targetIso.value = toIsoDate(v)) });

const productOptions = ref<{ pkid: number; label: string }[]>([]);
const loadingProducts = ref(false);
const loading = ref(false);
const error = ref("");
const result = ref<PromiseResult | null>(null);
let filterTimer: number | undefined;

const canCalculate = computed(() => !!productId.value && !!quantity.value && quantity.value > 0 && !loading.value);

async function loadProducts(query: string) {
  loadingProducts.value = true;
  try {
    const found = await ordGet<{ pkid: number; label: string }[]>("/WebGetManufacturingOrderProducts", { query: encodeURIComponent(query.trim()) });
    const current = productOptions.value.filter((o) => o.pkid === productId.value && !found.some((f) => f.pkid === o.pkid));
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
  error.value = "";
  if (!productOptions.value.length) void loadProducts("");
};

async function calculate() {
  if (!canCalculate.value) return;
  loading.value = true;
  error.value = "";
  result.value = null;
  try {
    const params: Record<string, string | number> = {
      productId: productId.value as number,
      quantity: String(quantity.value),
      priority: priority.value,
      margin: margin.value ?? 0,
    };
    if (targetIso.value) params.targetDate = targetIso.value;
    result.value = await ordGet<PromiseResult>("/WebGetManufacturingPromise", params);
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.fr-form { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) auto; gap: 1.1rem 0.75rem; align-items: start; margin: 0.5rem 0 1rem; }
.fr-product { grid-column: 1 / -1; }
.fr-go { align-self: start; }
.fr-form :deep(.p-inputnumber), .fr-form :deep(.p-datepicker), .fr-form :deep(.p-select) { width: 100%; }
.fr-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color); }
.fr-error, .fr-warn { display: flex; gap: 0.5rem; align-items: flex-start; padding: 0.6rem 0.8rem; border-radius: 6px; margin: 0.5rem 0; }
.fr-error { background: var(--p-red-50, #fef2f2); color: var(--p-red-700, #b91c1c); }
.fr-warn { background: var(--p-orange-50, #fff7ed); color: var(--p-orange-700, #c2410c); }
.fr-kpis { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 0.5rem 0 1rem; }
.fr-kpi { flex: 1 1 200px; border: 1px solid var(--p-content-border-color); border-radius: 8px; padding: 0.7rem 0.9rem; display: flex; flex-direction: column; gap: 0.15rem; }
.fr-kpi span, .fr-kpi small { color: var(--p-text-muted-color); font-size: 0.8rem; }
.fr-kpi b { font-size: 1.25rem; }
.fr-kpi.is-main { border-color: var(--p-primary-color); }
.fr-kpi.is-ok b { color: var(--p-green-600, #16a34a); }
.fr-kpi.is-bad b { color: var(--p-red-600, #dc2626); }
.fr-section { font-weight: 600; margin: 1rem 0 0.4rem; }
@media (max-width: 760px) { .fr-form { grid-template-columns: repeat(2, minmax(0, 1fr)); } .fr-go { grid-column: 1 / -1; } }
</style>
