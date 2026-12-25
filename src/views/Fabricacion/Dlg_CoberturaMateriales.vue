<template>
  <Dialog v-model:visible="visible" modal :header="order ? `Cobertura de materiales · ${order.code}` : 'Cobertura de materiales'" :style="{ width: 'min(1180px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <div class="dlg-scroll">
      <div v-if="loading" class="cov-state"><i class="pi pi-spin pi-spinner"></i> Calculando cobertura…</div>
      <div v-else-if="error" class="cov-state cov-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
      <template v-else-if="coverage">
        <div class="cov-summary">
          <div class="cov-summary-main">
            <Tag :value="statusLabel(coverage.status)" :severity="statusSeverity(coverage.status)" />
            <span v-if="coverage.targetDate">Fecha objetivo <b>{{ day(coverage.targetDate) }}</b></span>
            <span v-if="coverage.expectedDate">Material completo previsto <b>{{ day(coverage.expectedDate) }}</b></span>
          </div>
          <dl class="cov-facts">
            <div><dt>Componentes</dt><dd>{{ (coverage.components || []).length }}</dd></div>
            <div :class="{ 'is-bad': missingPhysical > 0 }"><dt>Sin material físico</dt><dd>{{ missingPhysical }}</dd></div>
            <div :class="{ 'is-bad': withoutSupply > 0 }"><dt>Sin suministro</dt><dd>{{ withoutSupply }}</dd></div>
          </dl>
        </div>
        <Message v-if="coverage.blockReason" severity="error" :closable="false" icon="pi pi-ban" class="cov-note">
          <div>{{ coverage.blockReason }}</div>
          <ul v-if="coverage.bomIssues?.length" class="cov-issues"><li v-for="(issue, index) in coverage.bomIssues" :key="index">{{ issue }}</li></ul>
        </Message>
        <details class="cov-help">
          <summary><i class="pi pi-eye"></i> Consulta de solo lectura: cómo leer esta tabla</summary>
          <p>No reserva material ni mueve stock. «Stock libre», «Pendiente de recibir» y «Pendiente de fabricar» son lo que el sistema asignaría a esta OF según el orden de fechas y prioridades; no están reservados. «Reservado» solo cuenta reservas reales de Almacén para esta OF. Que «Sin suministro» sea 0 no significa que el material esté listo: mira «Material físico».</p>
        </details>
        <DataTable :value="coverage.components || []" size="small" dataKey="productId" :rowClass="rowClass">
          <template #empty><div class="cov-empty">Esta OF no tiene componentes que cubrir.</div></template>
          <Column header="Componente" style="min-width: 220px"><template #body="{ data }"><strong>{{ data.code }}</strong><small v-if="data.description" class="muted"> · {{ data.description }}</small><Tag v-if="data.child" class="cov-child" severity="secondary" value="OF hija" />
            <small v-if="branchText(data.branches)" class="cov-branches">{{ branchText(data.branches) }}</small>
            <small v-if="Number(data.unidentified) > 0" class="cov-identify"><i class="pi pi-barcode" aria-hidden="true"></i> {{ identificationLabel(data.identification) }}: {{ qty(data.unidentified) }}</small>
            <small v-if="Number(data.retained) > 0" class="cov-identify"><i class="pi pi-verified" aria-hidden="true"></i> Pendiente de validar su certificado: {{ qty(data.retained) }}</small>
            <small v-if="Number(data.refused) > 0" class="cov-identify"><i class="pi pi-times-circle" aria-hidden="true"></i> Reservado con el certificado rechazado: {{ qty(data.refused) }}</small></template></Column>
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
            <Tag v-if="data.physicalStatus === 'MISSING' && Number(data.unidentified) > 0" severity="warn" icon="pi pi-barcode" :value="`Falta física utilizable: ${qty(data.physicalShortfall)}`" />
            <Tag v-else-if="data.physicalStatus === 'MISSING' && Number(data.retained) >= Number(data.physicalShortfall)" severity="warn" icon="pi pi-lock" :value="`Retenido por certificados: ${qty(data.retained)}`" />
            <Tag v-else-if="data.physicalStatus === 'MISSING'" severity="danger" icon="pi pi-exclamation-circle" :value="`Falta material físico: ${qty(data.physicalShortfall)}`" />
            <Tag v-else-if="data.physicalStatus === 'AVAILABLE_UNRESERVED'" severity="info" value="Disponible, sin reservar" />
            <span v-else class="muted">—</span>
          </template></Column>
          <Column header="Estado" style="min-width: 230px"><template #body="{ data }"><Tag :value="data.status === 'PENDING_IDENTIFICATION' ? identificationLabel(data.identification) : statusLabel(data.status)" :severity="statusSeverity(data.status)" /><small v-if="data.reason" class="cov-reason"> {{ data.reason }}</small>
            <small v-if="Number(data.unidentified) > 0" class="cov-identify">{{ qty(data.unidentified) }} en Almacén sin {{ data.identification === "LOT" ? "lote" : "número de serie" }}. {{ data.identification === "LOT" ? "Identifícalo" : "Concílialo" }} en Almacén; no hace falta comprarlo.</small></template></Column>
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
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { branchText, type NeedBranch } from "@/services/Fabricacion/bomBranches";
import { identificationLabel } from "@/services/Fabricacion/releaseDialog";

type SupplyItem = { kind: "PURCHASE" | "CHILD" | "CERTIFICATE"; label: string; quantity: string; date: string | null; reason?: string | null };
type CoverageLine = {
  productId: number; code: string; description?: string | null; needed: string; reserved: string; free: string; uncovered: string;
  /** Está en Almacén esperando que se valide su certificado; o reservado con el certificado rechazado. */
  retained?: string; refused?: string;
  unidentified?: string; identification?: "SERIAL" | "LOT" | null;
  incoming: SupplyItem[];
  branches?: NeedBranch[];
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
  PENDING_IDENTIFICATION: "Stock pendiente de identificar", NO_FORECAST: "Sin previsión", INVALID_BOM: "Lista de materiales no válida",
};
const missingPhysical = computed(() => (coverage.value?.components || []).filter((c) => c.physicalStatus === "MISSING").length);
const withoutSupply = computed(() => (coverage.value?.components || []).filter((c) => Number(c.uncovered) > 0).length);
const rowClass = (line: CoverageLine) => (line.physicalStatus === "MISSING" ? "cov-row-missing" : "");
const statusLabel = (status: string) => STATUS_LABELS[status] ?? status;
const statusSeverity = (status: string) => (status === "RESERVED" ? "success" : status === "AVAILABLE" ? "info" : status === "PROVISIONAL" || status === "PENDING_IDENTIFICATION" ? "warn" : "danger");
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
.dlg-scroll { height: min(540px, 62vh); overflow: auto; padding-right: 0.25rem; }
.cov-summary { display: flex; align-items: center; justify-content: space-between; gap: 1.5rem; flex-wrap: wrap; margin-bottom: 0.8rem; padding: 0.75rem 1rem; border: 1px solid #e3e8d3; border-left: 4px solid #9cc10a; border-radius: 10px; background: #f8fbee; }
.cov-summary-main { display: flex; align-items: center; gap: 1.1rem; flex-wrap: wrap; }
.cov-facts { display: flex; gap: 2rem; margin: 0; }
.cov-facts dt { font-size: 0.72rem; color: var(--p-text-muted-color, #64748b); }
.cov-facts dd { margin: 0; font-weight: 700; font-size: 1.1rem; }
.cov-facts .is-bad dd { color: var(--p-red-600, #dc2626); }
.cov-note { margin-bottom: 0.8rem; }
.cov-issues { margin: 0.4rem 0 0; padding-left: 1.1rem; font-size: 0.85rem; }
.cov-help { margin-bottom: 0.8rem; font-size: 0.82rem; color: var(--p-text-muted-color, #64748b); }
.cov-help summary { cursor: pointer; display: inline-flex; align-items: center; gap: 0.4rem; font-weight: 600; }
.cov-help p { margin: 0.5rem 0 0; line-height: 1.5; }
:deep(.cov-row-missing > td:first-child) { box-shadow: inset 3px 0 0 var(--p-red-500, #ef4444); }
:deep(th.text-right .p-datatable-column-header-content) { justify-content: flex-end; text-align: right; }
.cov-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color, #64748b); }
.cov-error { color: var(--p-red-600, #dc2626); }
.cov-incoming { white-space: nowrap; }
.cov-incoming + .cov-incoming { margin-top: .2rem; }
.cov-reason-badge { font-weight: 600; color: var(--p-orange-600, #d97706); }
.cov-child { margin-left: .4rem; }
.cov-missing { color: var(--p-red-600, #dc2626); }
.cov-reason { color: var(--p-text-muted-color, #64748b); margin-left: .35rem; }
.cov-branches { display: block; white-space: pre-line; margin-top: 0.2rem; color: var(--p-text-muted-color, #64748b); }
.cov-identify { display: block; margin-top: 0.2rem; color: #764300; }
.cov-empty { padding: 1rem; text-align: center; color: var(--p-text-muted-color, #64748b); }
.muted { color: var(--p-text-muted-color, #64748b); }
:deep(.text-right) { text-align: right; justify-content: flex-end; }
</style>
