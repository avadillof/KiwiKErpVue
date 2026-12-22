<template>
  <!-- Es un span y no un botón porque en «Seguimiento» va dentro de la cabecera de la tarjeta, que ya es un botón. -->
  <span v-if="parsed" class="pr-chip" role="button" tabindex="0" aria-haspopup="dialog" :title="`Ver ${parsed.orders.length === 1 ? 'la orden' : 'las órdenes'} de fabricación`"
    @click.stop="toggle" @keydown.enter.stop.prevent="toggle" @keydown.space.stop.prevent="toggle">
    <i class="pi pi-cog" aria-hidden="true"></i>{{ label }}<i class="pi pi-chevron-down pr-arrow" aria-hidden="true"></i>
  </span>
  <span v-else class="pr-plain">{{ reference || "-" }}</span>
  <Popover v-if="parsed" ref="pop" class="pr-pop" @click.stop>
    <section class="pr-panel" aria-label="Órdenes de fabricación de este pedido">
      <header><strong>Órdenes de fabricación</strong><small>Material pedido para {{ total === 1 ? "esta orden" : `estas ${total} órdenes` }}</small></header>
      <div v-if="loading" class="pr-list"><Skeleton v-for="code in parsed.orders.slice(0, 4)" :key="code" height="3.4rem" /></div>
      <template v-else>
        <Message v-if="failed" severity="warn" :closable="false">No se han podido cargar los datos de las órdenes.</Message>
        <ul class="pr-list">
          <li v-for="row in rows" :key="row.code">
            <div class="pr-line">
              <Button v-if="canOpen && row.brief?.pkid" v-tooltip.top="'Abrir la ficha de la orden'" :label="row.code" icon="pi pi-external-link" iconPos="right" link size="small" class="pr-open" :aria-label="`Abrir la ficha de ${row.code}`" @click="open(row.brief.pkid)" />
              <strong v-else>{{ row.code }}</strong>
              <Tag v-if="row.brief" :value="ORDER_STATUS_LABELS[row.brief.status] ?? row.brief.status" :severity="row.brief.status === 'CONFIRMED' ? 'info' : 'secondary'" />
              <small v-else-if="!failed">Sin más datos</small>
            </div>
            <template v-if="row.brief">
              <span class="pr-product"><b>{{ row.brief.productCode }}</b> {{ row.brief.productDescription }}</span>
              <small>{{ formatQuantity(row.brief.quantity) }} {{ Number(row.brief.quantity) === 1 ? "ud" : "uds" }} · {{ row.brief.targetDate ? `objetivo ${day(row.brief.targetDate)}` : "sin fecha objetivo" }}</small>
              <small v-for="sale in row.brief.sales" :key="sale.orderCode" class="pr-sale"><i class="pi pi-shopping-cart" aria-hidden="true"></i>{{ sale.orderCode }}{{ sale.customer ? ` · ${sale.customer}` : "" }}</small>
            </template>
          </li>
        </ul>
        <small v-if="parsed.others.length" class="pr-note">También para: {{ parsed.others.join(", ") }}</small>
        <small v-if="parsed.more" class="pr-note">Y {{ parsed.more }} más que no caben en la referencia del pedido.</small>
      </template>
    </section>
  </Popover>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Message from "primevue/message";
import Popover from "primevue/popover";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { parseManufacturingReference } from "@/services/Compras/purchaseReference";
import { formatQuantity, ordGet, ORDER_STATUS_LABELS } from "@/services/Fabricacion/ordersApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { day } from "@/services/Ventas/trackingPresentation";
import { useSecurityStore } from "@/stores/securityStore";

interface Brief { pkid?: number; code: string; status: string; productCode: string; productDescription: string | null; quantity: number | string; targetDate: string | null; sales: { orderCode: string; customer: string | null }[] }

const props = defineProps<{ reference: string | null | undefined }>();

const parsed = computed(() => parseManufacturingReference(props.reference));
const total = computed(() => (parsed.value ? parsed.value.orders.length + parsed.value.more : 0));
const label = computed(() => (total.value === 1 ? parsed.value!.orders[0] : `${total.value} órdenes`));

const router = useRouter();
const security = useSecurityStore();
/** Mismas condiciones que la pantalla de órdenes: sin permiso, la lista solo informa. */
const canOpen = computed(() => security.isApplicationModuleEnabled("MANUFACTURING") && security.hasPermission(PERM.MANUFACTURING_ORDERS));
function open(id: number) {
  pop.value?.hide();
  void router.push({ name: "FabricacionOrdenes", query: { abrir: String(id) } });
}

const pop = ref<InstanceType<typeof Popover> | null>(null);
const briefs = ref<Map<string, Brief> | null>(null);
const loading = ref(false);
const failed = ref(false);
const rows = computed(() => (parsed.value?.orders ?? []).map((code) => ({ code, brief: briefs.value?.get(code) ?? null })));
watch(() => props.reference, () => { briefs.value = null; failed.value = false; });

function toggle(event: Event) {
  pop.value?.toggle(event);
  if (!briefs.value && !loading.value) void load();
}
/** Una sola petición trae todas las órdenes, y solo al abrir. Si falla, se vuelve a intentar la próxima vez. */
async function load() {
  const asked = props.reference;
  loading.value = true;
  failed.value = false;
  try {
    const data = await ordGet<{ orders: Brief[] }>("/WebGetManufacturingOrderBriefs?codes=" + encodeURIComponent((parsed.value?.orders ?? []).join(",")));
    if (asked === props.reference) briefs.value = new Map((data.orders ?? []).map((order) => [order.code, order]));
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.pr-chip { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.2rem 0.65rem; border: 1px solid #dbe6b8; border-radius: 999px; background: #f1f5e4; color: #3f5208; font-size: 0.8rem; font-weight: 700; white-space: nowrap; cursor: pointer; }
.pr-chip:hover { background: #e6efc9; border-color: #9cc10a; }
.pr-chip:focus-visible { outline: 2px solid #9cc10a; outline-offset: 1px; }
.pr-arrow { font-size: 0.62rem; opacity: 0.75; }
.pr-plain { color: inherit; }
.pr-panel { display: flex; flex-direction: column; gap: 0.6rem; width: min(350px, 82vw); }
.pr-panel header { display: flex; flex-direction: column; padding-bottom: 0.5rem; border-bottom: 2px solid #9cc10a; }
.pr-panel small { color: var(--p-text-muted-color); font-size: 0.78rem; }
.pr-list { display: flex; flex-direction: column; gap: 0.45rem; max-height: 320px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.pr-list li { display: flex; flex-direction: column; gap: 0.1rem; padding: 0.5rem 0.65rem; border: 1px solid #e5e9dd; border-radius: 8px; }
.pr-line { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; }
.pr-open { padding: 0; }
.pr-open :deep(.p-button-label) { font-weight: 700; }
.pr-product { font-size: 0.84rem; }
.pr-sale { display: flex; align-items: center; gap: 0.35rem; }
.pr-sale i { color: #5a8a2c; font-size: 0.75rem; }
</style>
