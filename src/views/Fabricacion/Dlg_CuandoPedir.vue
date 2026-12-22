<template>
  <Dialog v-model:visible="visible" modal header="Cuándo pedir el material" :style="{ width: 'min(1100px, 97vw)' }" :draggable="false" class="kiwik-dialog cp-dialog">
    <div class="cp-scroll">
    <div v-if="loading" class="cp-state"><i class="pi pi-spin pi-spinner"></i> Calculando fechas de pedido…</div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else>
      <Message severity="info" :closable="false" icon="pi pi-info-circle" class="cp-note">
        Fecha límite de pedido = fecha en que se necesita − plazo de entrega del proveedor − {{ settings?.safetyDays ?? 0 }} días de margen. Cuenta lo que ya hay en stock y lo ya pedido.
        Solo crea borradores: nada se envía hasta que Compras los revise y los confirme.
      </Message>
      <Message v-if="settings && !settings.enabled" severity="warn" :closable="false" icon="pi pi-bell-slash" class="cp-note">
        Los avisos automáticos están desactivados: actívalos en Ajustes de Fabricación.
      </Message>
      <div class="cp-filters">
        <SelectButton v-model="filter" :options="filterOptions" optionLabel="label" optionValue="value" :allowEmpty="false" />
        <small class="muted">{{ filter === "WHY" ? `${diagnosis.length} líneas de pedido` : `${shown.length} materiales` }}</small>
      </div>
      <div v-if="filter === 'WHY'">
        <div v-if="diagLoading" class="cp-state"><i class="pi pi-spin pi-spinner"></i> Revisando los pedidos aceptados…</div>
        <Message v-else-if="diagError" severity="warn" :closable="false">{{ diagError }}</Message>
        <DataTable v-else :value="diagnosis" size="small" stripedRows class="cp-table">
          <template #empty><div class="cp-empty">No hay pedidos de venta aceptados con algo pendiente de entregar.</div></template>
          <Column header="Pedido" style="width: 140px"><template #body="{ data }"><strong>{{ data.orderCode }}</strong></template></Column>
          <Column header="Artículo" style="min-width: 150px"><template #body="{ data }">{{ data.productCode }}<small class="muted"> · {{ formatQuantity(data.quantity) }} uds.</small></template></Column>
          <Column header="Entrega" style="width: 110px"><template #body="{ data }">{{ formatDate(data.date) }}</template></Column>
          <Column header="Resultado" style="width: 170px"><template #body="{ data }"><Tag :value="diagLabel(data.status)" :severity="data.status === 'OK' ? 'success' : 'warn'" /></template></Column>
          <Column header="Motivo" style="min-width: 320px"><template #body="{ data }"><small>{{ data.detail }}</small></template></Column>
        </DataTable>
      </div>
      <template v-else>
      <div v-if="canCreate && shown.length" class="cp-bulk">
        <span class="cp-bulk-label"><i class="pi pi-building"></i> Pedir todo al mismo proveedor</span>
        <div class="cp-bulk-pick"><SupplierLookup :key="bulkKey" :modelValue="null" label="" @selected="applyToAll" /></div>
        <label class="cp-bulk-over"><Checkbox v-model="overrideHabitual" binary inputId="cp-over" /> Cambiar también los que ya tienen proveedor habitual</label>
        <small class="muted">Se aplica a los marcados; si no hay ninguno marcado, a todos los de la lista. Solo vale para estos borradores.</small>
      </div>
      <DataTable v-model:selection="picked" :value="shown" size="small" stripedRows dataKey="productId" class="cp-table" :rowClass="rowClass">
        <template #empty><div class="cp-empty">Nada que pedir con este filtro: lo necesario está cubierto por stock o por pedidos ya hechos. Mira «Por qué no sale» para ver qué pedidos se han dejado fuera y el motivo.</div></template>
        <Column v-if="canCreate" selectionMode="multiple" style="width: 3rem" :exportable="false" />
        <Column header="Estado" style="width: 150px">
          <template #body="{ data }"><Tag :value="statusLabel(data)" :severity="statusSeverity(data.status)" /></template>
        </Column>
        <Column header="Material" style="min-width: 160px"><template #body="{ data }"><strong>{{ data.code }}</strong></template></Column>
        <Column header="Cantidad" bodyClass="text-right" headerClass="text-right" style="width: 110px">
          <template #body="{ data }">{{ formatQuantity(data.quantity) }}<i v-if="data.minimumApplied" class="pi pi-info-circle cp-min" v-tooltip.top="'Se ha subido al pedido mínimo del proveedor'"></i></template>
        </Column>
        <Column header="Proveedor" style="min-width: 230px">
          <template #body="{ data }">
            <template v-if="data.supplierId && !chosen[data.productId]">{{ data.supplier }}</template>
            <div v-else-if="canCreate" class="cp-pick" @click.stop>
              <SupplierLookup :modelValue="chosen[data.productId]?.id ?? null" :label="chosen[data.productId]?.name ?? ''" @selected="(sp: any) => chooseSupplier(data, sp)" @cleared="delete chosen[data.productId]" />
              <small v-if="!chosen[data.productId]" class="cp-pick-hint"><i class="pi pi-exclamation-triangle"></i> Elige proveedor</small>
            </div>
            <span v-else class="muted">Sin proveedor habitual</span>
          </template>
        </Column>
        <Column header="Plazo" style="width: 90px" bodyClass="text-right" headerClass="text-right">
          <template #body="{ data }">{{ data.leadDays }} d<i v-if="data.leadDefaulted" class="pi pi-question-circle cp-min" v-tooltip.top="'El proveedor no indica plazo: se usa el plazo por defecto de los ajustes'"></i></template>
        </Column>
        <Column header="Necesario el" style="width: 120px"><template #body="{ data }">{{ formatDate(data.neededDate) }}</template></Column>
        <Column header="Pedir antes del" style="width: 130px"><template #body="{ data }"><strong>{{ formatDate(data.orderByDate) }}</strong></template></Column>
        <Column header="Para" style="min-width: 150px"><template #body="{ data }"><small class="muted">{{ data.sources }}</small></template></Column>
      </DataTable>
      </template>
    </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" @click="visible = false" />
          <Button label="Actualizar" icon="pi pi-refresh" severity="secondary" outlined :loading="loading || creating" @click="load" />
          <Button v-if="canCreate" :label="`Crear borrador de pedido${picked.length ? ` (${picked.length})` : ''}`" icon="pi pi-file-edit" :loading="creating" :disabled="!picked.length || loading" @click="createDrafts" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import SupplierLookup from "@/components/shared/SupplierLookup.vue";
import axios from "axios";
import { useToast } from "primevue/usetoast";
import { backendUrl } from "@/services/backendUrl";
import { manufacturingReference } from "@/services/Compras/purchaseReference";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { formatQuantity, ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";

interface TimingItem {
  productId: number; code: string; quantity: number | string; supplier: string | null; leadDays: number; leadDefaulted: boolean;
  neededDate: string; orderByDate: string; daysToOrder: number; status: "OVERDUE" | "DUE" | "FUTURE"; minimumApplied: boolean; sources: string;
  supplierId: number | null; price: number; tax: number; uomId: number | null; description: string;
}
interface TimingSettings { enabled: boolean; safetyDays: number }

const visible = defineModel<boolean>("visible", { default: false });
const emit = defineEmits<{ (e: "created", codes: string[]): void }>();
const toast = useToast();
const auth = useAuthStore();
const securityStore = useSecurityStore();
// Crear el borrador exige poder editar pedidos a proveedor. Nunca se confirma ni se envía: queda para que Compras lo revise.
const canCreate = computed(() => securityStore.hasPermission(PERM.PURCHASE_ORDER_EDIT));
const picked = ref<TimingItem[]>([]);
// Proveedor elegido aquí para los materiales que no tienen proveedor habitual. Solo vale para estos borradores: no se guarda en la ficha.
const chosen = reactive<Record<number, { id: number; name: string }>>({});
// El proveedor elegido aquí manda sobre el habitual (solo se elige uno distinto si se pide expresamente).
const supplierOf = (i: TimingItem) => chosen[i.productId]?.id ?? i.supplierId ?? null;
const supplierName = (i: TimingItem) => chosen[i.productId]?.name ?? i.supplier ?? "";
function chooseSupplier(item: TimingItem, supplier: any) {
  chosen[item.productId] = { id: supplier.pkid, name: supplier.name ?? supplier.code };
  if (!picked.value.some((p) => p.productId === item.productId)) picked.value = [...picked.value, item];
}
const overrideHabitual = ref(false);
const bulkKey = ref(0);
/** Un mismo proveedor para todo: a los marcados (o, si no hay ninguno, a los de la lista). Por defecto respeta al proveedor habitual de cada material. */
function applyToAll(supplier: any) {
  const target = picked.value.length ? picked.value : shown.value;
  const choice = { id: supplier.pkid, name: supplier.name ?? supplier.code };
  let applied = 0;
  for (const item of target) {
    if (item.supplierId && !overrideHabitual.value) continue;
    chosen[item.productId] = choice;
    applied++;
  }
  if (!picked.value.length) picked.value = shown.value.filter((i) => !!supplierOf(i));
  bulkKey.value++; // vacía el selector para poder elegir otro después
  toast.add({ severity: "info", summary: `${choice.name}: ${applied} ${applied === 1 ? "material" : "materiales"}`, detail: applied < target.length ? "Los que ya tienen proveedor habitual no se han cambiado." : undefined, life: 4000 });
}
const creating = ref(false);
const loading = ref(false);
const error = ref("");
const items = ref<TimingItem[]>([]);
const settings = ref<TimingSettings | null>(null);
interface DiagLine { orderCode: string; productCode: string; quantity: number | string; date: string | null; status: string; detail: string }
const filter = ref<"ACTION" | "ALL" | "WHY">("ACTION");
const filterOptions = [{ label: "Pedir ya o pronto", value: "ACTION" }, { label: "Todos", value: "ALL" }, { label: "Por qué no sale", value: "WHY" }];
const diagnosis = ref<DiagLine[]>([]);
const diagLoading = ref(false);
const diagError = ref("");
const diagLoaded = ref(false);
const DIAG_LABELS: Record<string, string> = {
  OK: "Genera avisos", NO_STRATEGY: "Sin estrategia de fabricación", NOT_STORABLE: "No se fabrica para almacén", OTHER_UNIT: "Unidad distinta",
  COVERED: "Cubierto o fuera de plazo", NO_BOM: "Sin lista de materiales", COMPONENTS_COVERED: "Componentes cubiertos",
};
const diagLabel = (s: string) => DIAG_LABELS[s] ?? s;
async function loadDiagnosis() {
  diagLoading.value = true;
  diagError.value = "";
  try {
    const data = await ordGet<{ lines: DiagLine[] }>("/WebGetManufacturingPurchaseTimingDiagnosis");
    diagnosis.value = data.lines ?? [];
    diagLoaded.value = true;
  } catch (e) {
    diagError.value = ordMessage(e, "No se pudo revisar los pedidos aceptados. Este apartado exige permiso sobre el tablero de Fabricación.");
  } finally {
    diagLoading.value = false;
  }
}
watch(filter, (v) => { if (v === "WHY" && !diagLoaded.value) void loadDiagnosis(); });
const shown = computed(() => (filter.value === "ALL" ? items.value : items.value.filter((i) => i.status !== "FUTURE")));

const formatDate = (iso: string) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "—");
const statusLabel = (i: TimingItem) => (i.status === "OVERDUE" ? `Tarde (${Math.abs(i.daysToOrder)} d)` : i.status === "DUE" ? (i.daysToOrder === 0 ? "Pedir hoy" : `En ${i.daysToOrder} d`) : `En ${i.daysToOrder} d`);
const statusSeverity = (s: string) => (s === "OVERDUE" ? "danger" : s === "DUE" ? "warn" : "secondary");
const rowClass = (i: TimingItem) => (i.status === "OVERDUE" ? "cp-row-late" : "");

async function load() {
  picked.value = [];
  for (const k of Object.keys(chosen)) delete chosen[Number(k)];
  diagLoaded.value = false;
  if (filter.value === "WHY") void loadDiagnosis();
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

async function createDrafts() {
  if (!picked.value.length || creating.value) return;
  const withoutSupplier = picked.value.filter((i) => !supplierOf(i));
  const bySupplier = new Map<number, TimingItem[]>();
  for (const i of picked.value) {
    const sid = supplierOf(i);
    if (!sid) continue;
    bySupplier.set(sid, [...(bySupplier.get(sid) ?? []), i]);
  }
  if (withoutSupplier.length) {
    toast.add({ severity: "warn", summary: "Falta elegir proveedor", detail: `${withoutSupplier.map((i) => i.code).join(", ")}: elige proveedor en la columna «Proveedor». No se incluyen.`, life: 8000 });
  }
  if (!bySupplier.size) return;
  creating.value = true;
  try {
    let tarifa: number | null = null;
    try { tarifa = (await axios.get(backendUrl("/WebLoadSalesQuoteCatalog"))).data?.defaultTarifaId ?? null; } catch { tarifa = null; }
    if (!tarifa) {
      toast.add({ severity: "warn", summary: "Falta la tarifa", detail: "Configura una tarifa por defecto en Ventas → Lista de precios.", life: 5000 });
      return;
    }
    const created: string[] = [];
    const failed: string[] = [];
    for (const [supplierId, lines] of bySupplier) {
      const deliveryDate = lines.map((l) => l.neededDate).sort()[0];
      const payload = {
        userId: auth.user?.pkid ?? null, entityId: supplierId, salesTarifaId: tarifa, dateCreate: new Date().toISOString(), deliveryDate,
        reference: manufacturingReference(lines.flatMap((l) => l.sources.split(", "))),
        lines: lines.map((l) => ({ productId: l.productId, uomId: l.uomId, description: l.description ?? l.code, quantity: Number(l.quantity), priceUnit: l.price, discount: 0, tax: l.tax })),
      };
      try {
        const res = await axios.post(backendUrl("/WebCreatePurchasesOrder"), payload, auth.portalRequestConfig());
        created.push(String(res.data?.code ?? supplierName(lines[0])));
      } catch (e: any) {
        failed.push(`${supplierName(lines[0])}: ${typeof e?.response?.data === "string" ? e.response.data : "no se pudo crear"}`);
      }
    }
    if (failed.length) toast.add({ severity: "warn", summary: created.length ? "Algunos borradores no se crearon" : "No se creó ningún borrador", detail: failed.join(" · "), life: 9000 });
    if (created.length) {
      toast.add({ severity: "success", summary: "Borradores de pedido creados", detail: `${created.join(", ")}. Revísalos y confírmalos en Pedidos a proveedor.`, life: 7000 });
      emit("created", created);
      await load();
    }
  } finally {
    creating.value = false;
  }
}

watch(visible, (open) => { if (open) void load(); });
</script>

<style scoped>
.cp-scroll { max-height: calc(100vh - 17rem); overflow-y: auto; padding-right: 0.4rem; }
.cp-bulk { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; margin-bottom: 0.6rem; padding: 0.6rem 0.8rem; border-left: 4px solid #9cc10a; border-radius: 8px; background: var(--p-surface-50, #f8fafc); }
.cp-bulk-label { font-weight: 650; display: flex; align-items: center; gap: 0.4rem; }
.cp-bulk-pick { min-width: 260px; }
.cp-bulk-over { display: flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; }
.cp-state { padding: 2rem; text-align: center; color: var(--p-text-muted-color); }
.cp-note { margin-bottom: 0.75rem; }
.cp-filters { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 0.6rem; }
.cp-empty { padding: 1.2rem; text-align: center; color: var(--p-text-muted-color); }
.cp-min { margin-left: 0.35rem; font-size: 0.75rem; color: var(--p-text-muted-color); }
.muted { color: var(--p-text-muted-color); }
.cp-pick { display: flex; flex-direction: column; gap: 0.2rem; min-width: 200px; }
.cp-pick-hint { color: #b86a14; display: flex; align-items: center; gap: 0.3rem; }
.cp-table :deep(.cp-row-late > td) { background: color-mix(in srgb, #c62828 6%, transparent); }
</style>
