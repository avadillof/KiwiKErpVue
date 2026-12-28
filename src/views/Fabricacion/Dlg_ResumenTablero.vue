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
        <Column field="status" :header="kpi === 'BLOCKED' ? 'Por qué está bloqueada' : 'Estado'" sortable :style="{ minWidth: kpi === 'BLOCKED' ? '340px' : '260px' }">
          <template #body="{ data }">
            <Tag v-if="kpi !== 'BLOCKED' || data.status !== 'PENDING'" :value="WORK_ORDER_STATUS_LABELS[data.status] ?? data.status" :severity="workOrderSeverity(data.status)" />
            <Tag v-if="data.atRisk" value="En riesgo" severity="danger" :class="{ 'sum-risk': kpi !== 'BLOCKED' }" />
            <div v-if="data.blockReasons?.length && (kpi === 'BLOCKED' || data.blocked)" class="blk">
              <div v-for="(item, i) in blocksOf(data).slice(0, SHOWN)" :key="i" class="blk-item">
                <Tag v-if="item.kind !== 'other'" :value="item.label" :icon="BLOCK_ICON[item.kind]" :severity="item.kind === 'material' ? 'warn' : 'info'" />
                <span v-else class="blk-other" :title="item.text"><i class="pi pi-lock"></i><span>{{ item.label }}</span></span>
                <small v-if="item.parts?.length" class="muted blk-codes">{{ item.parts.slice(0, 2).map((p) => p.code).join(", ") }}{{ item.parts.length > 2 ? "…" : "" }}</small>
                <small v-else-if="item.ref" class="muted">{{ item.ref }}</small>
              </div>
              <Button v-if="hasMore(blocksOf(data))" :label="moreLabel(blocksOf(data))" link size="small" class="blk-more" @click.stop="showReasons($event, data.blockReasons)" />
            </div>
            <small v-else-if="data.alert" class="muted sum-alert">{{ data.alert }}</small>
          </template>
        </Column>
        <Column field="targetDate" header="Fecha objetivo" sortable style="width: 140px"><template #body="{ data }">{{ formatDate(data.targetDate) }}</template></Column>
        <Column header="Acciones" style="width: 85px">
          <template #body="{ data }"><div class="row-actions"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones de la OT" @click.stop="openMenu($event, data)" /></div></template>
        </Column>
      </GenericDataTable>
      <Menu ref="menu" :model="menuItems" popup />
      <Popover ref="partsPop">
        <div class="parts-pop">
          <strong>Qué espera esta fase</strong>
          <MotivosBloqueo :reasons="reasonsShown" />
        </div>
      </Popover>
      <PedirMaterial v-model="orderVisible" />
    </div>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button v-if="canManage && kpi === 'BLOCKED'" label="Pedir lo que falta" icon="pi pi-shopping-cart" severity="secondary" outlined title="Calcula el material que falta y crea pedidos a proveedor en borrador" @click="orderVisible = true" />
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
import Popover from "primevue/popover";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import PedirMaterial from "./Dlg_PedirMaterial.vue";
import MotivosBloqueo from "./Pn_MotivosBloqueo.vue";
import { summarizeBlocks, type BlockItem, type BlockKind } from "@/services/Fabricacion/blockReasons";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { WORK_ORDER_STATUS_LABELS, formatQuantity, workOrderSeverity, type WorkOrderRow } from "@/services/Fabricacion/ordersApi";

export type SummaryKpi = "READY" | "IN_PROGRESS" | "BLOCKED" | "AT_RISK";

const props = defineProps<{ modelValue: boolean; kpi: SummaryKpi | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void; (e: "trace", orderId: number): void; (e: "assign", workOrderId: number): void }>();

const auth = useAuthStore();
const canManage = computed(() => useSecurityStore().hasPermission(PERM.MANUFACTURING_ORDERS));
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const META: Record<SummaryKpi, { title: string; intro: string; icon: string; tone: string }> = {
  READY: { title: "Listas para empezar", intro: "Ya no esperan nada: sus fases anteriores están terminadas y tienen el material que necesitan.", icon: "pi pi-play-circle", tone: "ready" },
  IN_PROGRESS: { title: "En curso", intro: "Fases que alguien está fabricando ahora mismo (o que están pausadas a mitad).", icon: "pi pi-spinner", tone: "running" },
  BLOCKED: { title: "Bloqueadas", intro: "No pueden empezar todavía. Aquí ves qué espera cada una: una fase anterior, material o un centro.", icon: "pi pi-lock", tone: "blocked" },
  AT_RISK: { title: "En riesgo", intro: "La fecha objetivo de su OF está cerca o pasada y todavía queda trabajo por hacer.", icon: "pi pi-exclamation-triangle", tone: "risk" },
};
const meta = computed(() => (props.kpi ? META[props.kpi] : { title: "Resumen", intro: "", icon: "pi pi-list", tone: "ready" }));
const params = computed(() => ({ kpi: props.kpi ?? undefined }));

const formatDate = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "");

const BLOCK_ICON: Record<BlockKind, string> = { material: "pi pi-box", phase: "pi pi-link", child: "pi pi-sitemap", other: "pi pi-lock" };
const partsPop = ref();
const reasonsShown = ref<string[]>([]);
const showReasons = (event: Event, reasons: string[]) => { reasonsShown.value = reasons; partsPop.value?.toggle(event); };
/** En la fila solo caben las primeras causas; el resto, y la lista completa de material, se abre aparte. */
const SHOWN = 2;
const blocksOf = (row: WorkOrderRow) => summarizeBlocks(row.blockReasons);
const hasMore = (items: BlockItem[]) => items.length > SHOWN || items.some((i) => (i.parts?.length ?? 0) > 2);
const moreLabel = (items: BlockItem[]) => (items.length > SHOWN ? `Ver los ${items.length} motivos` : "Ver todo el material");

const orderVisible = ref(false);
const menu = ref();
const menuRow = ref<WorkOrderRow | null>(null);
const openMenu = (event: Event, row: WorkOrderRow) => { menuRow.value = row; menu.value?.toggle(event); };
const menuItems = computed(() => {
  const row = menuRow.value;
  if (!row) return [];
  const canAssign = canManage.value && (row.status === "PENDING" || row.status === "READY");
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
.blk { display: grid; gap: 6px; justify-items: start; }
.p-tag + .blk { margin-top: 8px; }
.blk-item { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.blk-codes { overflow-wrap: anywhere; }
.blk-more { padding: 0; color: var(--p-primary-700); }
.blk-other { display: flex; align-items: flex-start; gap: 6px; font-size: 0.85rem; color: #8a5a14; }
.blk-other i { margin-top: 4px; font-size: 0.75rem; }
.blk-other span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.parts-pop { display: grid; gap: 0.6rem; width: min(26rem, 84vw); max-height: 22rem; overflow: auto; }
.sum-alert { display: block; margin-top: 6px; }
</style>
