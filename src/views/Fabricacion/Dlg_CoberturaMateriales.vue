<template>
  <Dialog v-model:visible="visible" modal :header="order ? `Cobertura de materiales · ${order.code}` : 'Cobertura de materiales'" :style="{ width: 'min(1180px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <div class="dlg-scroll">
      <div v-if="loading" class="cov-state"><i class="pi pi-spin pi-spinner"></i> Calculando cobertura…</div>
      <div v-else-if="error" class="cov-state cov-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
      <template v-else-if="coverage">
        <Message severity="info" :closable="false" icon="pi pi-eye">
          Consulta de solo lectura: no reserva material ni mueve stock. «Stock libre», «Pendiente de recibir» y «Pendiente de fabricar» son lo que el sistema
          asignaría a esta OF según el orden de fechas y prioridades; no están reservados. «Reservado» solo cuenta reservas reales de Almacén para esta OF.
          Que «Sin suministro» sea 0 no significa que el material esté listo: mira «Material físico».
        </Message>
        <div class="cov-head">
          <Tag :value="statusLabel(coverage.status)" :severity="statusSeverity(coverage.status)" />
          <span v-if="coverage.expectedDate">Material completo previsto el <b>{{ day(coverage.expectedDate) }}</b></span>
          <span v-if="coverage.targetDate">Fecha objetivo <b>{{ day(coverage.targetDate) }}</b></span>
        </div>
        <Message v-if="coverage.blockReason" severity="error" :closable="false">{{ coverage.blockReason }}<template v-if="coverage.bomIssues?.length">: {{ coverage.bomIssues.join(" · ") }}</template></Message>
        <DataTable :value="coverage.components || []" size="small" dataKey="productId" stripedRows>
          <template #empty><div class="cov-empty">Esta OF no tiene componentes que cubrir.</div></template>
          <Column header="Componente" style="min-width: 220px"><template #body="{ data }"><strong>{{ data.code }}</strong><small v-if="data.description" class="muted"> · {{ data.description }}</small><Tag v-if="data.child" class="cov-child" severity="secondary" value="OF hija" /></template></Column>
          <Column header="Necesaria" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }"><strong>{{ qty(data.needed) }}</strong></template></Column>
          <Column header="Stock libre asignable" style="width: 140px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ qty(data.free) }}</template></Column>
          <Column header="Pendiente de recibir" style="min-width: 210px"><template #body="{ data }">
            <span v-if="!supplyItems(data, 'PURCHASE').length" class="muted">—</span>
            <div v-for="(item, index) in supplyItems(data, 'PURCHASE')" :key="index" class="cov-incoming" v-tooltip.top="item.reason || undefined">
              <b>{{ qty(item.quantity) }}</b> · {{ item.label }}<span v-if="item.reason" class="muted cov-reason-badge"> · {{ reasonBadge(item) }}</span><span v-else-if="item.date"> · {{ day(item.date) }}</span>
            </div>
          </template></Column>
          <Column header="Pendiente de fabricar" style="min-width: 210px"><template #body="{ data }">
            <span v-if="!supplyItems(data, 'CHILD').length" class="muted">—</span>
            <div v-for="(item, index) in supplyItems(data, 'CHILD')" :key="index" class="cov-incoming" v-tooltip.top="item.reason || undefined">
              <b>{{ qty(item.quantity) }}</b> · {{ item.label }}<span v-if="item.reason" class="muted cov-reason-badge"> · {{ reasonBadge(item) }}</span><span v-else-if="item.date"> · {{ day(item.date) }}</span>
            </div>
          </template></Column>
          <Column header="Reservado para la OF" style="width: 140px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ qty(data.reserved) }}</template></Column>
          <Column header="Sin suministro" style="width: 120px" bodyClass="text-right" headerClass="text-right" headerStyle="text-align:right" v-tooltip.top="'Lo que ni el stock, ni las reservas, ni los suministros ya asignados cubren.'"><template #body="{ data }"><strong :class="{ 'cov-missing': Number(data.uncovered) > 0 }">{{ qty(data.uncovered) }}</strong></template></Column>
          <Column header="Material físico" style="min-width: 190px"><template #body="{ data }">
            <Tag v-if="data.physicalStatus === 'MISSING'" severity="danger" icon="pi pi-exclamation-circle" :value="`Falta material físico: ${qty(data.physicalShortfall)}`" />
            <Tag v-else-if="data.physicalStatus === 'AVAILABLE_UNRESERVED'" severity="info" value="Disponible, sin reservar" />
            <span v-else class="muted">—</span>
          </template></Column>
          <Column header="Estado" style="min-width: 230px"><template #body="{ data }"><Tag :value="statusLabel(data.status)" :severity="statusSeverity(data.status)" /><small v-if="data.reason" class="cov-reason"> {{ data.reason }}</small></template></Column>
        </DataTable>
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Actualizar" icon="pi pi-refresh" severity="secondary" outlined :loading="loading" @click="load" />
          <Button label="Cerrar" text severity="secondary" @click="visible = false" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";

type SupplyItem = { kind: "PURCHASE" | "CHILD"; label: string; quantity: string; date: string | null; reason?: string | null };
type CoverageLine = {
  productId: number; code: string; description?: string | null; needed: string; reserved: string; free: string; uncovered: string;
  incoming: SupplyItem[];
  physicalShortfall: string; physicalStatus: "MISSING" | "AVAILABLE_UNRESERVED" | "COVERED";
  status: string; expectedDate?: string | null; reason?: string | null; child?: boolean;
};
type OrderCoverage = {
  orderId: number; orderCode: string; status: string; targetDate?: string | null; expectedDate?: string | null;
  blockReason?: string | null; bomIssues?: string[]; components?: CoverageLine[];
};

const visible = defineModel<boolean>("visible", { default: false });
const props = defineProps<{ order: { pkid: number; code: string } | null }>();

const loading = ref(false);
const error = ref("");
const coverage = ref<OrderCoverage | null>(null);

const STATUS_LABELS: Record<string, string> = {
  RESERVED: "Reservado", AVAILABLE: "Disponible, sin reservar", PROVISIONAL: "Provisional · pendiente de material",
  NO_FORECAST: "Sin previsión", INVALID_BOM: "Lista de materiales no válida",
};
const statusLabel = (status: string) => STATUS_LABELS[status] ?? status;
const statusSeverity = (status: string) => (status === "RESERVED" ? "success" : status === "AVAILABLE" ? "info" : status === "PROVISIONAL" ? "warn" : "danger");
const qty = (value: string | number | null | undefined) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 6 }).format(Number(value) || 0);
// Cada suministro (compra u OF hija) se usa una sola vez; aquí solo se separa por tipo para no mezclar "a recibir" con "a fabricar".
const supplyItems = (line: CoverageLine, kind: "PURCHASE" | "CHILD") => (line.incoming || []).filter(item => item.kind === kind);
// Motivo corto junto a la cantidad; el texto completo (con la fecha o el nombre de la referencia) va en el tooltip.
const reasonBadge = (item: SupplyItem) => (item.kind === "CHILD" ? "Sin plan" : item.date === null ? "Sin fecha" : "Vencido");
const day = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

async function load() {
  if (!props.order) return;
  loading.value = true;
  error.value = "";
  try {
    const data = await ordGet<{ orders: OrderCoverage[] }>("WebGetManufacturingMaterialCoverage", { orderId: props.order.pkid });
    coverage.value = data.orders?.[0] ?? null;
    if (!coverage.value) error.value = "Esta orden no está confirmada o ya no tiene cobertura que calcular.";
  } catch (e) {
    coverage.value = null;
    error.value = ordMessage(e, "No se pudo consultar la cobertura de materiales.");
  } finally {
    loading.value = false;
  }
}

watch(visible, (open) => { if (open) void load(); });
</script>

<style scoped>
.cov-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color, #64748b); }
.cov-error { color: var(--p-red-600, #dc2626); }
.cov-head { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; margin: .75rem 0; }
.cov-incoming { white-space: nowrap; }
.cov-incoming + .cov-incoming { margin-top: .2rem; }
.cov-reason-badge { font-weight: 600; color: var(--p-orange-600, #d97706); }
.cov-child { margin-left: .4rem; }
.cov-missing { color: var(--p-red-600, #dc2626); }
.cov-reason { color: var(--p-text-muted-color, #64748b); margin-left: .35rem; }
.cov-empty { padding: 1rem; text-align: center; color: var(--p-text-muted-color, #64748b); }
.muted { color: var(--p-text-muted-color, #64748b); }
:deep(.text-right) { text-align: right; justify-content: flex-end; }
</style>
