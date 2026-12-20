<template>
  <main class="req-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-box"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación</span>
          <h1>Necesidades de material</h1>
          <p>Qué hay que fabricar, qué material hace falta, qué hay en stock o reservado y qué falta pedir. Solo informa: no crea solicitudes, órdenes ni pedidos, y no reserva nada.</p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button label="MRP" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'FabricacionMrp' })" />
      </div>
    </header>

    <section class="data-panel">
      <Toolbar class="maintenance-toolbar">
        <template #start>
          <div class="req-controls">
            <FloatLabel variant="on"><Select id="reqDays" v-model="days" :options="REQ_HORIZONS" optionLabel="label" optionValue="value" class="req-days" :disabled="loading" @change="load" /><label for="reqDays">Horizonte</label></FloatLabel>
            <Button icon="pi pi-refresh" label="Recalcular" size="small" outlined :loading="loading" @click="load" />
            <small v-if="result" class="muted">Hoy {{ formatDate(result.today) }}</small>
          </div>
        </template>
        <template #end>
          <Button label="Cuándo pedir" icon="pi pi-shopping-cart" size="small" outlined severity="secondary" @click="timingVisible = true" />
        </template>
      </Toolbar>

      <div v-if="loading && !result" class="req-state"><i class="pi pi-spin pi-spinner"></i> Calculando necesidades…</div>
      <div v-else-if="error" class="req-state req-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>
      <template v-else-if="result">
        <div class="req-summary">
          <Tag :value="`${result.summary.makes} por fabricar`" severity="secondary" icon="pi pi-cog" />
          <Tag :value="`${result.summary.phantoms} fantasma(s) desplegados`" severity="secondary" icon="pi pi-sitemap" />
          <Tag :value="`${result.summary.components} materiales`" severity="secondary" icon="pi pi-box" />
          <Tag :value="`${result.summary.missing} con falta`" :severity="result.summary.missing ? 'danger' : 'success'" icon="pi pi-exclamation-circle" />
          <Tag :value="`${result.summary.alerts} alerta(s)`" :severity="result.summary.alerts ? 'warn' : 'success'" icon="pi pi-bell" />
        </div>

        <div v-if="result.alerts.length" class="req-alerts">
          <Message v-for="(a, i) in result.alerts" :key="i" :severity="reqAlertSeverity(a.severity)" :closable="false" size="small">{{ a.text }}</Message>
        </div>

        <h2 class="req-title">Qué hay que fabricar</h2>
        <DataTable :value="result.makes" size="small" stripedRows class="req-table">
          <template #empty><div class="req-state"><i class="pi pi-check-circle"></i> No hay nada pendiente de fabricar en este horizonte.</div></template>
          <Column header="Artículo" style="min-width: 240px"><template #body="{ data }"><strong>{{ data.code }}</strong><small v-if="data.description" class="muted"> · {{ data.description }}</small></template></Column>
          <Column header="Tipo" style="width: 150px"><template #body="{ data }"><Tag :value="data.kind === 'MAIN' ? 'Principal' : 'Subconjunto'" :severity="data.kind === 'MAIN' ? 'success' : 'info'" /></template></Column>
          <Column header="Cantidad" style="width: 110px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.quantity) }}</template></Column>
          <Column header="Se necesita" style="width: 125px"><template #body="{ data }">{{ data.neededDate ? formatDate(data.neededDate) : "—" }}</template></Column>
          <Column header="Lanzar antes de" style="width: 150px">
            <template #body="{ data }">
              <span v-if="data.releaseDate" :class="{ 'req-late': data.late }">{{ formatDate(data.releaseDate) }}</span><span v-else>—</span>
              <Tag v-if="data.late" value="Tarde" severity="danger" class="ml-2" />
            </template>
          </Column>
          <Column header="Motivo" style="min-width: 220px"><template #body="{ data }"><small>{{ data.sources.join(", ") }}</small></template></Column>
        </DataTable>

        <template v-if="result.phantoms.length">
          <h2 class="req-title">Fantasmas desplegados</h2>
          <DataTable :value="result.phantoms" size="small" stripedRows class="req-table">
            <Column header="Fantasma" style="min-width: 200px"><template #body="{ data }"><strong>{{ data.code }}</strong></template></Column>
            <Column header="Dentro de" style="min-width: 200px"><template #body="{ data }">{{ data.parentCode }}</template></Column>
            <Column header="Cantidad" style="width: 120px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.quantity) }}</template></Column>
          </DataTable>
        </template>

        <h2 class="req-title">Material</h2>
        <div class="req-filter"><SelectButton v-model="filter" :options="FILTERS" optionLabel="label" optionValue="value" :allowEmpty="false" /><small class="muted">{{ shown.length }} material(es)</small></div>
        <DataTable :value="shown" size="small" stripedRows dataKey="productId" class="req-table">
          <template #empty><div class="req-state"><i class="pi pi-check-circle"></i> No hay material con este filtro.</div></template>
          <Column header="Material" style="min-width: 240px"><template #body="{ data }"><strong>{{ data.code }}</strong><small v-if="data.description" class="muted"> · {{ data.description }}</small></template></Column>
          <Column header="Necesario" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.needed) }}</template></Column>
          <Column header="Stock" style="width: 90px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.physical) }}</template></Column>
          <Column header="Reservado" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.reserved) }}</template></Column>
          <Column header="Reservable" style="width: 105px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.reservable) }}</template></Column>
          <Column header="Ya pedido" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.fromOrders) }}</template></Column>
          <Column header="Falta" style="width: 90px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }"><b :class="{ 'req-late': data.missing > 0 }">{{ formatQuantity(data.missing) }}</b></template></Column>
          <Column header="Estado" style="width: 150px"><template #body="{ data }"><Tag :value="REQ_STATUS_LABELS[data.status as ReqComponent['status']]" :severity="reqStatusSeverity(data.status)" /></template></Column>
          <Column header="Se necesita" style="width: 115px"><template #body="{ data }">{{ data.firstDate ? formatDate(data.firstDate) : "—" }}</template></Column>
          <Column header="Pedir antes de" style="width: 170px">
            <template #body="{ data }">
              <template v-if="data.missing > 0 && data.purchasable">
                <span :class="{ 'req-late': data.impossible }">{{ data.orderBy ? formatDate(data.orderBy) : "—" }}</span>
                <small class="muted"> · {{ data.supplier || "sin proveedor" }}<template v-if="data.leadDays != null">, {{ data.leadDays }} d</template></small>
              </template>
              <small v-else-if="data.missing > 0" class="muted">No se compra</small>
              <span v-else>—</span>
            </template>
          </Column>
        </DataTable>
      </template>
    </section>

    <DlgCuandoPedir v-model:visible="timingVisible" />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import Toolbar from "primevue/toolbar";
import DlgCuandoPedir from "./Dlg_CuandoPedir.vue";
import { formatQuantity, ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { filterComponents, REQ_HORIZONS, REQ_STATUS_LABELS, reqAlertSeverity, reqStatusSeverity, type ReqComponent, type ReqResult } from "@/services/Fabricacion/requirementsApi";

const router = useRouter();
const days = ref(30);
const loading = ref(false);
const error = ref("");
const result = ref<ReqResult | null>(null);
const timingVisible = ref(false);
const filter = ref<"ALL" | ReqComponent["status"]>("ALL");
const FILTERS = [
  { value: "ALL", label: "Todo" },
  { value: "MISSING", label: "Falta" },
  { value: "ORDERED", label: "Pedido en camino" },
  { value: "STOCK", label: "Cubierto" },
];

const shown = computed(() => filterComponents(result.value?.components ?? [], filter.value));
const formatDate = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    result.value = await ordGet<ReqResult>("/WebGetManufacturingRequirements", { days: days.value });
  } catch (e) {
    result.value = null;
    error.value = `No se pudieron calcular las necesidades. ${ordMessage(e)}`;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.req-page { width: 100%; padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg, #f7faf1 0%, #fff 32%); }
.page-toolbar { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; }
.toolbar-title { display: flex; align-items: center; gap: 15px; }
.toolbar-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #9cc10a, #6f8f05); }
.breadcrumb { color: #7d9e0b; font-size: 0.76rem; font-weight: 750; }
.toolbar-title h1 { margin: 2px 0 0; font-size: 1.45rem; }
.toolbar-title p { margin: 3px 0 0; color: #778192; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 7px; }
.data-panel { overflow: hidden; margin-top: 16px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.06); }
.maintenance-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; background: #fff; }
.req-controls { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.req-days { width: 170px; }
.req-summary { display: flex; gap: .5rem; flex-wrap: wrap; padding: 1rem 1.1rem .25rem; }
.req-alerts { display: grid; gap: .4rem; padding: .75rem 1.1rem 0; }
.req-title { margin: 1.1rem 1.1rem .5rem; font-size: 1.05rem; border-left: 4px solid #9cc10a; padding-left: .6rem; }
.req-filter { display: flex; align-items: center; gap: .75rem; padding: 0 1.1rem .6rem; flex-wrap: wrap; }
.req-table { margin: 0 0 .5rem; }
.req-state { display: flex; align-items: center; gap: 8px; padding: 1.4rem; color: #8a93a2; }
.req-error { color: #c0392b; }
.req-late { color: #c0392b; font-weight: 700; }
.muted { color: #8a93a2; }
</style>
