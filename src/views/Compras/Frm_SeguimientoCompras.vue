<template>
  <div class="trk-page">
    <header class="page-header">
      <div class="page-heading">
        <div class="page-icon"><i class="pi pi-truck"></i></div>
        <div>
          <span class="breadcrumb">Compras / Operaciones</span>
          <h1>Seguimiento de pedidos a proveedor</h1>
          <p>Lo que has pedido, lo que ya ha llegado y lo que falta por llegar, con sus albaranes. Solo consulta: no crea ni cambia nada.</p>
        </div>
      </div>
      <nav class="header-actions">
        <Button label="Pedidos" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'PedidosCompra' })" />
        <Button label="Compras" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Compras' })" />
      </nav>
    </header>

    <section class="kpi-row" aria-label="Situación de los pedidos">
      <button v-for="k in cards" :key="k.value" type="button" class="kpi" :class="[k.tone, { active: filter === k.value }]" :aria-pressed="filter === k.value" @click="filter = filter === k.value ? 'ALL' : k.value">
        <span class="kpi-icon"><i :class="k.icon" aria-hidden="true"></i></span>
        <span class="kpi-copy"><strong>{{ k.count }}</strong><span>{{ k.label }}</span></span>
      </button>
    </section>

    <section class="panel">
      <div class="tools">
        <Select v-model="supplierId" :options="suppliers" optionLabel="label" optionValue="value" filter showClear placeholder="Todos los proveedores" class="tool-supplier" />
        <IconField class="tool-search">
          <InputIcon class="pi pi-search" />
          <InputText v-model="query" type="search" placeholder="Pedido, referencia, artículo, albarán…" aria-label="Buscar en los pedidos" />
        </IconField>
        <label class="tool-switch"><ToggleSwitch v-model="includeReceived" @change="load" /> Incluir ya recibidos</label>
        <Button icon="pi pi-refresh" label="Actualizar" size="small" outlined severity="secondary" :loading="loading" @click="load" />
      </div>

      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-else-if="data?.truncated" severity="info" :closable="false">Se muestran los {{ data.orders.length }} pedidos más recientes. Filtra por proveedor para ver el resto.</Message>

      <div v-if="loading && !data" class="state"><i class="pi pi-spin pi-spinner"></i> Consultando pedidos y recepciones…</div>
      <div v-else-if="data && !shown.length" class="state"><i class="pi pi-check-circle"></i>
        <strong>{{ data.orders.length ? "No hay pedidos con estos filtros" : "No hay pedidos pendientes de recibir" }}</strong>
        <Button v-if="data.orders.length" label="Quitar filtros" text size="small" @click="clearFilters" />
      </div>

      <article v-for="o in shown" :key="o.pkid" class="order" :class="[o.situation.toLowerCase(), { open: isOpen(o) }]">
        <button type="button" class="order-head" :aria-expanded="isOpen(o)" @click="toggle(o)">
          <i :class="isOpen(o) ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" aria-hidden="true"></i>
          <span class="who"><strong>{{ o.code }}</strong><small>{{ o.supplierName }}</small></span>
          <span class="ref"><PurchaseReferenceCell :reference="o.reference" /></span>
          <span class="eta" :class="{ late: o.situation === 'LATE', soon: o.dueSoon }">
            <strong>{{ etaText(o) }}</strong>
            <small v-if="o.expectedDate">Entrega prevista {{ day(o.expectedDate) }}</small>
          </span>
          <span class="progress">
            <ProgressBar :value="o.percent" :showValue="false" class="bar" :class="o.situation.toLowerCase()" />
            <small>{{ qty(o.received) }} de {{ qty(o.ordered) }} recibido</small>
          </span>
          <span class="tags">
            <Tag :value="SITUATION_LABELS[o.situation]" :severity="situationSeverity(o.situation)" rounded />
            <Tag v-if="o.notSent" value="Sin enviar" severity="warn" icon="pi pi-send" rounded />
          </span>
          <span class="total">{{ money(o.total) }}</span>
        </button>

        <div v-if="o.deliveries.length" class="deliveries">
          <i class="pi pi-file" aria-hidden="true"></i>
          <span v-for="d in o.deliveries" :key="d.pkid" class="chip" :class="{ draft: d.draft }" :title="d.draft ? 'Albarán en borrador: todavía no cuenta como recibido' : 'Albarán confirmado'">
            {{ d.code }}<small v-if="d.date"> · {{ day(d.date) }}</small><small> · {{ qty(d.quantity) }} ud</small><em v-if="d.draft"> borrador</em>
          </span>
        </div>

        <div v-if="isOpen(o)" :id="'lines-' + o.pkid" class="lines">
          <DataTable :value="o.lines" size="small" stripedRows dataKey="lineId">
            <Column header="Artículo" style="min-width: 260px"><template #body="{ data: l }"><strong>{{ l.productCode }}</strong><small class="muted"> · {{ l.description }}</small></template></Column>
            <Column header="Pedido" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data: l }">{{ qty(l.ordered) }}</template></Column>
            <Column header="Recibido" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data: l }">{{ qty(l.received) }}</template></Column>
            <Column header="Pendiente" style="width: 110px" bodyClass="text-right" headerClass="text-right"><template #body="{ data: l }"><b :class="{ pend: l.pending > 0 }">{{ qty(l.pending) }}</b></template></Column>
            <Column header="En albarán borrador" style="width: 160px" bodyClass="text-right" headerClass="text-right"><template #body="{ data: l }">{{ l.inDraftReceipt > 0 ? qty(l.inDraftReceipt) : "—" }}</template></Column>
            <Column header="Avance" style="width: 150px"><template #body="{ data: l }"><ProgressBar :value="l.percent" :showValue="false" class="bar small" :class="l.percent >= 100 ? 'received' : 'waiting'" /></template></Column>
          </DataTable>
          <div class="line-actions">
            <small v-if="o.sentDate" class="muted">Enviado al proveedor el {{ day(o.sentDate) }}</small>
            <Button label="Ver pedido" icon="pi pi-external-link" size="small" text @click="router.push({ name: 'PedidosCompra' })" />
            <Button v-if="o.deliveries.length" label="Ver albaranes" icon="pi pi-truck" size="small" text @click="router.push({ name: 'AlbaranesCompra' })" />
          </div>
        </div>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressBar from "primevue/progressbar";
import Select from "primevue/select";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import PurchaseReferenceCell from "./PurchaseReferenceCell.vue";
import { formatQuantity, ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { etaText, filterOrders, SITUATION_LABELS, situationSeverity, supplierOptions, type TrackFilter, type TrackOrder, type TrackResult } from "@/services/Compras/purchaseTracking";

const router = useRouter();
const data = ref<TrackResult | null>(null);
const loading = ref(false);
const error = ref("");
const filter = ref<TrackFilter>("ALL");
const supplierId = ref<number | null>(null);
const query = ref("");
const includeReceived = ref(false);
const expanded = reactive<Record<number, boolean>>({});

const qty = (v: number) => formatQuantity(v);
const money = (v: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(Number(v) || 0);
const day = (v?: string | null) => (v ? v.substring(0, 10).split("-").reverse().join("/") : "");

const shown = computed(() => filterOrders(data.value?.orders ?? [], filter.value, supplierId.value, query.value));
const suppliers = computed(() => supplierOptions(data.value?.orders ?? []));
const cards = computed(() => {
  const s = data.value?.summary;
  return [
    { value: "LATE" as TrackFilter, label: "Atrasados", icon: "pi pi-exclamation-triangle", tone: "late", count: s?.late ?? 0 },
    { value: "SOON" as TrackFilter, label: "Llegan pronto", icon: "pi pi-clock", tone: "soon", count: s?.dueSoon ?? 0 },
    { value: "WAITING" as TrackFilter, label: "Esperando", icon: "pi pi-hourglass", tone: "waiting", count: s?.waiting ?? 0 },
    { value: "PARTIAL" as TrackFilter, label: "Llegada parcial", icon: "pi pi-box", tone: "partial", count: s?.partial ?? 0 },
    { value: "NOTSENT" as TrackFilter, label: "Sin enviar", icon: "pi pi-send", tone: "partial", count: s?.notSent ?? 0 },
    { value: "DRAFT" as TrackFilter, label: "Borradores", icon: "pi pi-pencil", tone: "draft", count: s?.draft ?? 0 },
    { value: "RECEIVED" as TrackFilter, label: "Recibidos", icon: "pi pi-check-circle", tone: "received", count: s?.received ?? 0 },
  ];
});

const isOpen = (o: TrackOrder) => !!expanded[o.pkid];
const toggle = (o: TrackOrder) => { expanded[o.pkid] = !expanded[o.pkid]; };
function clearFilters() { filter.value = "ALL"; supplierId.value = null; query.value = ""; }

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = await ordGet<TrackResult>("/WebGetPurchasesOrderTracking", { onlyOpen: !includeReceived.value });
  } catch (e) {
    data.value = null;
    error.value = `No se pudo consultar el seguimiento. ${ordMessage(e)}`;
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>

<style scoped>
.trk-page { padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg, #f7faf1 0%, #fff 30%); min-height: 100%; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; }
.page-heading { display: flex; align-items: center; gap: 15px; }
.page-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; font-size: 1.3rem; background: linear-gradient(135deg, #e8a25c, #c96a1e); }
.breadcrumb { color: #b4631b; font-size: 0.76rem; font-weight: 750; }
.page-heading h1 { margin: 2px 0 0; font-size: 1.45rem; }
.page-heading p { margin: 3px 0 0; color: #778192; font-size: 0.84rem; }
.header-actions { display: flex; gap: 6px; }
.kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 14px; }
.kpi { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid #e3e8ee; border-radius: 12px; background: #fff; cursor: pointer; text-align: left; transition: border-color .15s, box-shadow .15s; }
.kpi:hover { box-shadow: 0 4px 14px rgba(31, 41, 55, .08); }
.kpi:focus-visible { outline: 2px solid #9cc10a; outline-offset: 2px; }
.kpi.active { border-color: #9cc10a; box-shadow: 0 0 0 2px rgba(156, 193, 10, .35); }
.kpi-icon { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 10px; color: #fff; background: #8a93a2; }
.kpi.late .kpi-icon { background: #d9534f; } .kpi.soon .kpi-icon { background: #e8a25c; } .kpi.waiting .kpi-icon { background: #3b82c4; }
.kpi.partial .kpi-icon { background: #d98e04; } .kpi.draft .kpi-icon { background: #8a93a2; } .kpi.received .kpi-icon { background: #5f9e1f; }
.kpi-copy { display: grid; line-height: 1.15; }
.kpi-copy strong { font-size: 1.35rem; }
.kpi-copy span { color: #66717f; font-size: 0.8rem; }
.panel { margin-top: 14px; padding: 14px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, .06); }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; }
.tool-supplier { width: 260px; }
.tool-search { flex: 1 1 280px; }
.tool-search :deep(input) { width: 100%; }
.tool-switch { display: flex; align-items: center; gap: 8px; font-size: 0.85rem; color: #4a5565; }
.state { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 2rem; color: #8a93a2; flex-wrap: wrap; }
.order { margin-top: 8px; border: 1px solid #e3e8ee; border-left: 5px solid #cbd3dc; border-radius: 12px; background: #fff; overflow: hidden; }
.order.late { border-left-color: #d9534f; } .order.waiting { border-left-color: #3b82c4; } .order.partial { border-left-color: #d98e04; }
.order.received { border-left-color: #5f9e1f; } .order.draft { border-left-color: #b8c0cb; border-left-style: dashed; }
.order-head { display: grid; grid-template-columns: 18px minmax(170px, 1.1fr) minmax(120px, 1fr) minmax(140px, 1fr) minmax(170px, 1.2fr) auto 92px; align-items: center; gap: 14px; width: 100%; padding: 11px 14px; border: 0; background: transparent; cursor: pointer; text-align: left; font: inherit; color: inherit; }
.order-head:hover { background: #fafcf6; }
.order-head:focus-visible { outline: 2px solid #9cc10a; outline-offset: -2px; }
.who, .eta, .progress { display: grid; line-height: 1.25; }
.who small, .eta small, .progress small { color: #778192; font-size: 0.76rem; }
.eta.late strong { color: #c0392b; } .eta.soon strong { color: #b4631b; }
.tags { display: flex; gap: 5px; flex-wrap: wrap; }
.total { text-align: right; font-weight: 650; }
.bar { height: 8px; margin-bottom: 3px; } .bar.small { height: 6px; }
.bar :deep(.p-progressbar-value) { background: #3b82c4; }
.bar.late :deep(.p-progressbar-value) { background: #d9534f; } .bar.partial :deep(.p-progressbar-value) { background: #d98e04; } .bar.received :deep(.p-progressbar-value) { background: #5f9e1f; }
.deliveries { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 0 14px 10px 46px; color: #778192; }
.chip { padding: 2px 9px; border: 1px solid #cfe0a0; border-radius: 999px; background: #f4f9e4; font-size: 0.78rem; color: #3f5a0a; }
.chip.draft { border-style: dashed; border-color: #e3c78a; background: #fff8e8; color: #8a5a07; }
.chip small, .chip em { color: inherit; opacity: .8; font-style: normal; }
.lines { padding: 4px 14px 12px; border-top: 1px solid #eef1f5; }
.line-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; margin-top: 8px; }
.line-actions small { margin-right: auto; }
.muted { color: #8a93a2; }
.pend { color: #b4631b; }
@media (max-width: 1100px) { .order-head { grid-template-columns: 18px 1fr auto; } .ref, .progress { display: none; } }
</style>
