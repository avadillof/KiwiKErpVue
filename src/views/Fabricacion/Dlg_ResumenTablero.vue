<template>
  <Dialog v-model:visible="visible" modal :style="{ width: 'min(1180px, 97vw)', height: 'min(760px, 92vh)' }" :draggable="false" class="kiwik-dialog summary-dialog">
    <template #header>
      <div class="sum-head">
        <span class="sum-icon" :class="`is-${meta.tone}`"><i :class="meta.icon"></i></span>
        <div>
          <strong>{{ meta.title }}</strong>
          <small>{{ meta.intro }}</small>
        </div>
      </div>
    </template>

    <div class="sum-body">
      <GenericDataTable :key="kpi ?? 'none'" endpoint="WebGetManufacturingWorkOrders" :requestConfig="auth.portalRequestConfig" :params="params"
        :showPaginator="true" :filterable="true" :showActions="true" :pageSize="10" :pageSizeOptions="[10, 25, 50]">
        <Column field="code" header="OT / OF" sortable style="min-width: 170px">
          <template #body="{ data }"><strong>{{ data.code }}</strong><br /><small class="muted">{{ data.orderCode }} · {{ data.originLabel }}</small></template>
        </Column>
        <Column field="productCode" header="Pieza" sortable style="min-width: 210px">
          <template #body="{ data }"><strong>{{ data.productCode }}</strong> <small class="muted">× {{ formatQuantity(data.quantity) }}</small><br /><small class="muted">{{ data.productDescription }}</small></template>
        </Column>
        <Column field="workCenter" header="Operación" sortable style="min-width: 170px">
          <template #body="{ data }"><strong>{{ data.operation }}</strong><br /><small class="muted">{{ data.workCenter ?? "Sin centro" }}</small></template>
        </Column>
        <Column field="status" :header="kpi === 'BLOCKED' ? 'Por qué está bloqueada' : 'Estado'" sortable style="min-width: 260px">
          <template #body="{ data }">
            <Tag :value="WORK_ORDER_STATUS_LABELS[data.status] ?? data.status" :severity="workOrderSeverity(data.status)" />
            <Tag v-if="data.atRisk" value="En riesgo" severity="danger" class="sum-risk" />
            <ul v-if="data.blockReasons?.length && (kpi === 'BLOCKED' || data.blocked)" class="sum-reasons">
              <li v-for="reason in data.blockReasons" :key="reason"><i class="pi pi-lock"></i>{{ reason }}</li>
            </ul>
            <small v-else-if="data.alert" class="muted sum-alert">{{ data.alert }}</small>
          </template>
        </Column>
        <Column field="targetDate" header="Fecha objetivo" sortable style="width: 140px"><template #body="{ data }">{{ formatDate(data.targetDate) }}</template></Column>
        <Column header="Acciones" style="width: 85px">
          <template #body="{ data }"><div class="row-actions"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones de la OT" @click.stop="openMenu($event, data)" /></div></template>
        </Column>
      </GenericDataTable>
      <Menu ref="menu" :model="menuItems" popup />
      <PedirMaterial v-model="orderVisible" />
    </div>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button v-if="kpi === 'BLOCKED'" label="Pedir lo que falta" icon="pi pi-shopping-cart" severity="secondary" outlined title="Calcula el material que falta y crea pedidos a proveedor en borrador" @click="orderVisible = true" />
          <Button label="Cerrar" icon="pi pi-times" @click="visible = false" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Menu from "primevue/menu";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import PedirMaterial from "./Dlg_PedirMaterial.vue";
import { useAuthStore } from "@/stores/authStore";
import { WORK_ORDER_STATUS_LABELS, formatQuantity, workOrderSeverity, type WorkOrderRow } from "@/services/Fabricacion/ordersApi";

export type SummaryKpi = "READY" | "IN_PROGRESS" | "BLOCKED" | "AT_RISK";

const props = defineProps<{ modelValue: boolean; kpi: SummaryKpi | null; filters: { centerId?: number | string; status?: string; blocker?: string } }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void; (e: "trace", orderId: number): void; (e: "assign", workOrderId: number): void }>();

const auth = useAuthStore();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const META: Record<SummaryKpi, { title: string; intro: string; icon: string; tone: string }> = {
  READY: { title: "Listas para empezar", intro: "Ya no esperan nada: sus fases anteriores están terminadas y tienen el material que necesitan.", icon: "pi pi-play-circle", tone: "ready" },
  IN_PROGRESS: { title: "En curso", intro: "Fases que alguien está fabricando ahora mismo (o que están pausadas a mitad).", icon: "pi pi-spinner", tone: "running" },
  BLOCKED: { title: "Bloqueadas", intro: "No pueden empezar todavía. Aquí ves qué espera cada una: una fase anterior, material o un centro.", icon: "pi pi-lock", tone: "blocked" },
  AT_RISK: { title: "En riesgo", intro: "La fecha objetivo de su OF está cerca o pasada y todavía queda trabajo por hacer.", icon: "pi pi-exclamation-triangle", tone: "risk" },
};
const meta = computed(() => (props.kpi ? META[props.kpi] : { title: "Resumen", intro: "", icon: "pi pi-list", tone: "ready" }));
const params = computed(() => ({ ...props.filters, kpi: props.kpi ?? undefined }));

const formatDate = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "");

const orderVisible = ref(false);
const menu = ref();
const menuRow = ref<WorkOrderRow | null>(null);
const openMenu = (event: Event, row: WorkOrderRow) => { menuRow.value = row; menu.value?.toggle(event); };
const menuItems = computed(() => {
  const row = menuRow.value;
  if (!row) return [];
  const canAssign = row.status === "PENDING" || row.status === "READY";
  return [
    { label: "Ver OF y trazabilidad", icon: "pi pi-sitemap", command: () => emit("trace", row.orderId) },
    ...(canAssign ? [{ label: row.workCenter ? "Cambiar centro de trabajo" : "Asignar centro de trabajo", icon: "pi pi-cog", command: () => emit("assign", row.pkid) }] : []),
  ];
});
</script>

<style scoped>
.sum-head { display: flex; align-items: center; gap: 14px; }
.sum-head strong { display: block; font-size: 1.1rem; }
.sum-head small { color: var(--p-text-muted-color); }
.sum-icon { display: grid; width: 42px; height: 42px; flex: none; place-items: center; border-radius: 12px; font-size: 1.15rem; }
.sum-icon.is-ready { color: #2f5a1c; background: #eaf4df; }
.sum-icon.is-running { color: #234e8a; background: #e5eefb; }
.sum-icon.is-blocked { color: #8a5a14; background: #fdf0d9; }
.sum-icon.is-risk { color: #8a2f2a; background: #fbe6e4; }
.summary-dialog :deep(.p-dialog-content) { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: hidden; }
/* La tabla ocupa toda la altura que deja el diálogo; si hay más filas, desplaza dentro. */
.sum-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.sum-body > :deep(.table-container) { flex: 1 1 auto; min-height: 0; height: auto; }
.muted { color: var(--p-text-muted-color); }
.sum-risk { margin-left: 6px; }
.sum-reasons { display: grid; gap: 4px; margin: 8px 0 0; padding: 0; list-style: none; }
.sum-reasons li { display: flex; align-items: flex-start; gap: 7px; color: #8a5a14; font-size: 0.82rem; }
.sum-reasons i { margin-top: 3px; font-size: 0.72rem; }
.sum-alert { display: block; margin-top: 6px; }
</style>
