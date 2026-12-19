<template>
  <Dialog v-model:visible="visible" modal header="Cuándo pedir el material" :style="{ width: 'min(1100px, 97vw)' }" :draggable="false" class="kiwik-dialog cp-dialog">
    <div v-if="loading" class="cp-state"><i class="pi pi-spin pi-spinner"></i> Calculando fechas de pedido…</div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else>
      <Message severity="info" :closable="false" icon="pi pi-info-circle" class="cp-note">
        Fecha límite de pedido = fecha en que se necesita − plazo de entrega del proveedor − {{ settings?.safetyDays ?? 0 }} días de margen. Cuenta lo que ya hay en stock y lo ya pedido.
        Solo informa: no crea pedidos.
      </Message>
      <Message v-if="settings && !settings.enabled" severity="warn" :closable="false" icon="pi pi-bell-slash" class="cp-note">
        Los avisos automáticos están desactivados: actívalos en Ajustes de Fabricación.
      </Message>
      <div class="cp-filters">
        <SelectButton v-model="filter" :options="filterOptions" optionLabel="label" optionValue="value" :allowEmpty="false" />
        <small class="muted">{{ shown.length }} materiales</small>
      </div>
      <DataTable :value="shown" size="small" stripedRows dataKey="productId" class="cp-table" :rowClass="rowClass">
        <template #empty><div class="cp-empty">Nada que pedir con este filtro: lo necesario está cubierto por stock o por pedidos ya hechos.</div></template>
        <Column header="Estado" style="width: 150px">
          <template #body="{ data }"><Tag :value="statusLabel(data)" :severity="statusSeverity(data.status)" /></template>
        </Column>
        <Column header="Material" style="min-width: 160px"><template #body="{ data }"><strong>{{ data.code }}</strong></template></Column>
        <Column header="Cantidad" bodyClass="text-right" headerClass="text-right" style="width: 110px">
          <template #body="{ data }">{{ formatQuantity(data.quantity) }}<i v-if="data.minimumApplied" class="pi pi-info-circle cp-min" v-tooltip.top="'Se ha subido al pedido mínimo del proveedor'"></i></template>
        </Column>
        <Column header="Proveedor" style="min-width: 160px"><template #body="{ data }">{{ data.supplier || "Sin proveedor habitual" }}</template></Column>
        <Column header="Plazo" style="width: 90px" bodyClass="text-right" headerClass="text-right">
          <template #body="{ data }">{{ data.leadDays }} d<i v-if="data.leadDefaulted" class="pi pi-question-circle cp-min" v-tooltip.top="'El proveedor no indica plazo: se usa el plazo por defecto de los ajustes'"></i></template>
        </Column>
        <Column header="Necesario el" style="width: 120px"><template #body="{ data }">{{ formatDate(data.neededDate) }}</template></Column>
        <Column header="Pedir antes del" style="width: 130px"><template #body="{ data }"><strong>{{ formatDate(data.orderByDate) }}</strong></template></Column>
        <Column header="Para" style="min-width: 150px"><template #body="{ data }"><small class="muted">{{ data.sources }}</small></template></Column>
      </DataTable>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" @click="visible = false" />
          <Button label="Actualizar" icon="pi pi-refresh" severity="secondary" outlined :loading="loading" @click="load" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import { formatQuantity, ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";

interface TimingItem {
  productId: number; code: string; quantity: number | string; supplier: string | null; leadDays: number; leadDefaulted: boolean;
  neededDate: string; orderByDate: string; daysToOrder: number; status: "OVERDUE" | "DUE" | "FUTURE"; minimumApplied: boolean; sources: string;
}
interface TimingSettings { enabled: boolean; safetyDays: number }

const visible = defineModel<boolean>("visible", { default: false });
const loading = ref(false);
const error = ref("");
const items = ref<TimingItem[]>([]);
const settings = ref<TimingSettings | null>(null);
const filter = ref<"ACTION" | "ALL">("ACTION");
const filterOptions = [{ label: "Pedir ya o pronto", value: "ACTION" }, { label: "Todos", value: "ALL" }];
const shown = computed(() => (filter.value === "ALL" ? items.value : items.value.filter((i) => i.status !== "FUTURE")));

const formatDate = (iso: string) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "—");
const statusLabel = (i: TimingItem) => (i.status === "OVERDUE" ? `Tarde (${Math.abs(i.daysToOrder)} d)` : i.status === "DUE" ? (i.daysToOrder === 0 ? "Pedir hoy" : `En ${i.daysToOrder} d`) : `En ${i.daysToOrder} d`);
const statusSeverity = (s: string) => (s === "OVERDUE" ? "danger" : s === "DUE" ? "warn" : "secondary");
const rowClass = (i: TimingItem) => (i.status === "OVERDUE" ? "cp-row-late" : "");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const data = await ordGet<{ settings: TimingSettings; items: TimingItem[] }>("/WebGetManufacturingPurchaseTiming");
    settings.value = data.settings;
    items.value = data.items ?? [];
  } catch (e) {
    error.value = ordMessage(e, "No se pudo calcular cuándo pedir el material.");
  } finally {
    loading.value = false;
  }
}

watch(visible, (open) => { if (open) void load(); });
</script>

<style scoped>
.cp-state { padding: 2rem; text-align: center; color: var(--p-text-muted-color); }
.cp-note { margin-bottom: 0.75rem; }
.cp-filters { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 0.6rem; }
.cp-empty { padding: 1.2rem; text-align: center; color: var(--p-text-muted-color); }
.cp-min { margin-left: 0.35rem; font-size: 0.75rem; color: var(--p-text-muted-color); }
.muted { color: var(--p-text-muted-color); }
.cp-table :deep(.cp-row-late > td) { background: color-mix(in srgb, #c62828 6%, transparent); }
</style>
