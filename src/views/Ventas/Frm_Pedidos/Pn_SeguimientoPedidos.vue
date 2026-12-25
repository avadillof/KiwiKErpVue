<template>
  <div class="tracking">
    <section class="search-panel" aria-label="Consulta de pedidos">
      <div class="search-fields">
        <label for="trk-customer"><i class="pi pi-building" aria-hidden="true"></i> Cliente</label>
        <Select
          inputId="trk-customer"
          v-model="entityId"
          :options="customers"
          optionLabel="label"
          optionValue="entityId"
          filter
          showClear
          placeholder="Selecciona un cliente"
          :loading="loadingCustomers"
          class="customer"
          @change="changeCustomer"
        />
        <IconField class="query">
          <InputIcon class="pi pi-search" />
          <InputText
            v-model="query"
            type="search"
            :disabled="!entityId"
            placeholder="Pedido, referencia, artículo, OF o serie"
            aria-label="Buscar por pedido, referencia, artículo, orden de fabricación o serie"
          />
        </IconField>
        <Button
          icon="pi pi-refresh"
          label="Actualizar"
          severity="secondary"
          outlined
          :loading="loading || loadingCustomers"
          @click="entityId ? load() : loadCustomers()"
        />
      </div>
      <div v-if="data" class="filters" role="group" aria-label="Filtrar pedidos">
        <button
          v-for="f in filters"
          :key="f.value"
          type="button"
          :aria-pressed="situation === f.value"
          :class="f.value"
          @click="situation = f.value"
        >
          <i :class="f.icon" aria-hidden="true"></i>{{ f.label }}
          <strong>{{ f.count }}</strong>
        </button>
      </div>
    </section>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <div v-else-if="loading || loadingCustomers" class="empty" role="status">
      <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
      {{ loading ? "Consultando los pedidos y el plan de fabricación…" : "Cargando clientes…" }}
    </div>
    <div v-else-if="!entityId" class="empty">
      <i class="pi pi-users" aria-hidden="true"></i>
      <strong>Selecciona un cliente para consultar sus pedidos</strong>
      <span
        >Podrás buscar un artículo y ver las entregas, las fases de fabricación y lo que queda por
        hacer.</span
      >
    </div>
    <template v-else-if="data">
      <Message v-if="!data.planAvailable && hasProduction" severity="warn" :closable="false">
        {{ data.planNote || "Sin previsión de fabricación disponible." }}
      </Message>
      <Message v-if="data.truncated" severity="info" :closable="false">
        La consulta incluye los {{ data.truncated }} pedidos más recientes de este cliente.
      </Message>
      <div v-if="!results.length" class="empty" role="status">
        <i class="pi pi-search" aria-hidden="true"></i>
        <strong>{{
          data.orders.length
            ? "No hay pedidos con estos filtros"
            : "Este cliente no tiene pedidos en seguimiento"
        }}</strong>
        <Button v-if="data.orders.length" label="Limpiar filtros" text @click="resetFilters" />
      </div>
      <template v-else>
        <div class="list-tools">
          <span aria-live="polite">{{
            data.orders.length === 1 ? "1 pedido" : results.length + " de " + data.orders.length + " pedidos"
          }}</span>
          <Button
            v-if="results.length > 1"
            size="small"
            text
            severity="secondary"
            :label="allOpen ? 'Contraer todos' : 'Desplegar todos'"
            @click="toggleAll"
          />
        </div>
        <article
          v-for="{ order, matches } in results"
          :key="order.orderId"
          class="order"
          :class="{ risk: order.atRisk, expanded: isOpen(order) }"
        >
          <header class="order-header">
            <button
              type="button"
              class="order-toggle"
              :aria-expanded="isOpen(order)"
              :aria-controls="isOpen(order) ? 'lines-' + order.orderId : undefined"
              @click="expanded[order.orderId] = !isOpen(order)"
            >
              <i :class="isOpen(order) ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" aria-hidden="true"></i>
              <span class="identity">
                <strong>{{ order.code }}</strong>
                <span v-if="order.reference">{{ order.reference }}</span>
              </span>
              <span class="overview">
                <strong>{{ matches[0]?.productName || matches[0]?.productCode || "Sin artículos" }}</strong>
                <span v-if="order.lines.length > 1">{{ order.lines.length }} líneas en el pedido</span>
                <span v-else-if="matches.length">{{
                  productionHeadline(matches[0]) || lineStatus(matches[0])
                }}</span>
              </span>
              <span class="tags">
                <Tag
                  v-if="order.atRisk"
                  severity="danger"
                  icon="pi pi-exclamation-triangle"
                  :value="order.risks.length === 1 ? riskLabel[order.risks[0]] : 'En riesgo'"
                />
                <Tag
                  v-if="order.hasReady"
                  severity="success"
                  icon="pi pi-box"
                  :value="qty(order.ready) + ' para expedir'"
                />
                <Tag v-if="order.allDelivered" severity="success" icon="pi pi-check" value="Entregado" />
                <Tag
                  v-else-if="!order.atRisk && !order.hasReady"
                  severity="secondary"
                  :value="order.pending > 0 ? 'Abierto' : 'Sin pendientes'"
                />
              </span>
              <span class="commitment">
                <small>Compromiso</small
                ><strong>{{
                  day(
                    order.lines.length === 1
                      ? (order.lines[0].committedDate ?? order.committedDate)
                      : order.committedDate,
                  )
                }}</strong>
                <span v-if="order.forecastMissing">Fin de fabricación sin confirmar</span>
                <span v-else-if="order.forecastFinish"
                  >Fin de fabricación previsto el {{ day(order.forecastFinish) }}</span
                >
              </span>
              <span v-if="order.lines.some((l) => l.service)" class="delivery">
                <small>{{ order.lines.every((l) => l.service) ? "Servicios" : "Pedido mixto" }}</small>
                <strong>{{ order.lines.length }} {{ order.lines.length === 1 ? "línea" : "líneas" }}</strong>
              </span>
              <span v-else class="delivery">
                <small>Entregadas</small>
                <strong>{{ qty(order.delivered) }} de {{ qty(order.ordered) }}</strong>
                <span class="rail" aria-hidden="true"
                  ><span :style="{ width: deliveryPercent(order) + '%' }"></span
                ></span>
              </span>
            </button>
            <Button
              icon="pi pi-comment"
              size="small"
              label="Resumen"
              severity="secondary"
              outlined
              :aria-label="'Resumen para el cliente del pedido ' + order.code"
              @click="showSummary(order)"
            />
          </header>
          <div v-if="isOpen(order)" :id="'lines-' + order.orderId" class="order-lines">
            <div v-if="order.lines.length > matches.length" class="match-note">
              {{ matches.length }} de {{ order.lines.length }} líneas coinciden con la búsqueda. Los totales
              son del pedido completo.
              <Button text size="small" label="Ver todas las líneas" @click="query = ''" />
            </div>
            <TrackingOrderLine
              v-for="line in matches"
              :key="line.lineId"
              :order="order"
              :line="line"
              :can-open="canOpenOrder"
              :search="query"
              :only-line="order.lines.length === 1"
              @open="openOf"
            />
          </div>
        </article>
      </template>
    </template>

    <Dialog
      v-model:visible="showReply"
      modal
      header="Resumen para el cliente"
      class="kiwik-dialog"
      :style="{ width: 'min(46rem, 95vw)' }"
      :draggable="false"
    >
      <p class="reply-note">Resumen del pedido completo. Revisa las previsiones antes de compartirlo.</p>
      <Textarea :modelValue="summary" readonly aria-label="Resumen del pedido" rows="12" class="reply" />
      <span v-if="copyStatus" role="status" class="reply-note">{{ copyStatus }}</span>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cerrar" severity="secondary" text @click="showReply = false" />
            <Button label="Copiar texto" icon="pi pi-copy" @click="copySummary" />
          </div>
        </div>
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import axios from "axios";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import { backendUrl } from "@/services/backendUrl";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { riskLabel } from "@/services/Ventas/trackingTypes";
import type { TrackingCustomer, TrackingOrder, TrackingResult } from "@/services/Ventas/trackingTypes";
import {
  customerSummary,
  day,
  deliveryPercent,
  inSituation,
  lineStatus,
  matchingLines,
  productionHeadline,
  qty,
  tracksProduction,
  type Situation,
} from "@/services/Ventas/trackingPresentation";
import TrackingOrderLine from "./TrackingOrderLine.vue";

const router = useRouter();
const securityStore = useSecurityStore();
const canOpenOrder = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));
function openOf(id: number) {
  if (canOpenOrder.value) void router.push({ name: "FabricacionOrdenes", query: { abrir: String(id) } });
}

const customersRaw = ref<TrackingCustomer[]>([]);
const customers = computed(() =>
  customersRaw.value.map((c) => ({
    ...c,
    label: c.name + " (" + c.openOrders + " abiertos de " + c.orders + ")",
  })),
);
const entityId = ref<number | null>(null);
const data = ref<TrackingResult | null>(null);
const loading = ref(false);
const loadingCustomers = ref(false);
const error = ref("");
const query = ref("");
const situation = ref<Situation>("ALL");
const expanded = ref<Record<number, boolean>>({});
const hasProduction = computed(() => data.value?.orders.some((o) => o.lines.some(tracksProduction)));
const options: { value: Situation; label: string; icon: string }[] = [
  { value: "ALL", label: "Todos", icon: "pi pi-list" },
  { value: "OPEN", label: "Pendientes", icon: "pi pi-clock" },
  { value: "RISK", label: "En riesgo", icon: "pi pi-exclamation-triangle" },
  { value: "PRODUCTION", label: "Fabricación", icon: "pi pi-cog" },
  { value: "READY", label: "Con unidades listas", icon: "pi pi-box" },
  { value: "DELIVERED", label: "Entregados", icon: "pi pi-check-circle" },
];

const found = computed(() =>
  (data.value?.orders ?? [])
    .map((order) => ({
      order,
      matches: matchingLines(order, query.value),
    }))
    .filter(({ matches }) => !query.value.trim() || matches.length),
);
const filters = computed(() =>
  options.map((f) => ({
    ...f,
    count: found.value.filter(({ order }) => inSituation(order, f.value)).length,
  })),
);
const results = computed(() => found.value.filter(({ order }) => inSituation(order, situation.value)));
const isOpen = (order: TrackingOrder) =>
  expanded.value[order.orderId] ?? results.value[0]?.order.orderId === order.orderId;
const allOpen = computed(() => results.value.every(({ order }) => isOpen(order)));
function toggleAll() {
  const next = !allOpen.value;
  for (const { order } of results.value) expanded.value[order.orderId] = next;
}
watch([query, situation], () => {
  expanded.value = {};
});
function resetFilters() {
  situation.value = "ALL";
  query.value = "";
}

const showReply = ref(false);
const summary = ref("");
const copyStatus = ref("");
function showSummary(order: TrackingOrder) {
  summary.value = customerSummary(order);
  copyStatus.value = "";
  showReply.value = true;
}
async function copySummary() {
  try {
    await navigator.clipboard.writeText(summary.value);
    copyStatus.value = "Texto copiado.";
  } catch {
    copyStatus.value = "Selecciona el texto del resumen para copiarlo manualmente.";
  }
}

async function loadCustomers() {
  loadingCustomers.value = true;
  error.value = "";
  try {
    customersRaw.value = (
      await axios.get<TrackingCustomer[]>(backendUrl("/WebGetSalesTrackingCustomers"))
    ).data;
  } catch {
    error.value = "No se pudo cargar la lista de clientes. Pulsa Actualizar para reintentar.";
  } finally {
    loadingCustomers.value = false;
  }
}

let request: AbortController | undefined;
async function load(quiet = false) {
  request?.abort();
  if (!quiet) data.value = null;
  error.value = "";
  loading.value = false;
  const id = entityId.value;
  if (!id) return;
  const current = new AbortController();
  request = current;
  loading.value = !quiet;
  try {
    const response = await axios.get<TrackingResult>(backendUrl("/WebGetSalesOrderTracking"), {
      params: { entityId: id },
      signal: current.signal,
    });
    if (current.signal.aborted) return;
    if (Number(response.data.entityId) !== Number(id)) throw new Error("Cliente distinto al seleccionado");
    data.value = response.data;
  } catch {
    if (!current.signal.aborted)
      error.value = "No se pudo cargar el seguimiento del cliente. Pulsa Actualizar para reintentar.";
  } finally {
    if (!current.signal.aborted) loading.value = false;
  }
}
function changeCustomer() {
  resetFilters();
  expanded.value = {};
  void load();
}
onMounted(loadCustomers);
useQualityLive(() => { if (data.value) void load(true); });
onUnmounted(() => request?.abort());
</script>

<style scoped>
.tracking {
  --trk-line: #dce3da;
  --trk-muted: #526175;
  --trk-ink: #1b2b36;
  --trk-green: #486307;
  color: var(--trk-ink);
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.search-panel,
.order,
.empty {
  border: 1px solid var(--trk-line);
  border-radius: 12px;
  background: #fff;
}
.search-panel {
  padding: 1rem;
}
.search-fields,
.filters,
.filters button,
.list-tools,
.order-header,
.match-note {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
}
.search-fields label {
  font-weight: 650;
}
.customer {
  flex: 1.3 1 24rem;
  min-width: 0;
}
.query {
  flex: 1 1 22rem;
  min-width: 0;
}
.query input {
  width: 100%;
}
.filters {
  margin-top: 0.9rem;
  gap: 0.5rem;
}
.filters button,
.order-toggle {
  border: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: transparent;
  text-align: left;
}
.filters button {
  color: #435266;
  font-weight: 550;
  padding: 0.5rem 0.75rem;
  border-radius: 0.65rem;
  border: 1px solid var(--trk-line);
}
.filters .RISK i {
  color: #b42318;
}
.filters .PRODUCTION i {
  color: #245caa;
}
.filters .READY i {
  color: #16704c;
}
.filters strong {
  font-size: 1.06rem;
  color: var(--trk-ink);
}
.filters button:hover,
.order-toggle:hover {
  background: #f7f9f4;
}
.filters button[aria-pressed="true"] {
  color: #253000;
  border-color: #9cc10a;
  background: #f3f9df;
  box-shadow: inset 0 -2px #9cc10a;
}
.tracking button:focus-visible {
  outline: 2px solid var(--trk-green);
  outline-offset: 2px;
}
.list-tools,
.match-note {
  color: var(--trk-muted);
  font-weight: 500;
  justify-content: space-between;
}
.list-tools {
  padding-inline: 0.5rem;
}
.empty {
  display: grid;
  justify-items: center;
  gap: 0.65rem;
  padding: 3rem 1rem;
  text-align: center;
  color: var(--trk-muted);
}
.empty i {
  font-size: 1.7rem;
  color: var(--trk-green);
}
.order {
  border-inline-start: 4px solid var(--trk-line);
  min-width: 0;
}
.order.expanded {
  border-inline-start-color: #9cc10a;
}
.order.risk {
  border-inline-start-color: #d94238;
}
.order-header {
  padding: 0.45rem 0.9rem 0.45rem 0.5rem;
}
.order-toggle {
  flex: 1 1 0;
  min-width: 0;
  border-radius: 0.5rem;
  padding: 0.55rem;
  display: grid;
  align-items: center;
  gap: 0.9rem;
  overflow-wrap: anywhere;
  grid-template-columns: auto minmax(9rem, 1.1fr) minmax(11rem, 1.55fr) minmax(9rem, 1fr) minmax(
      8rem,
      0.9fr
    ) minmax(8rem, 0.8fr);
}
.order-toggle > span {
  display: grid;
  gap: 0.28rem;
  min-width: 0;
}
.order-toggle .tags {
  justify-items: start;
}
.tags :deep(.p-tag) {
  font-size: 0.88rem;
  line-height: 1.35;
}
.identity strong {
  font-size: 1.1rem;
}
.order-toggle small,
.identity span,
.overview span,
.commitment span {
  color: var(--trk-muted);
  font-size: 0.93rem;
}
.rail {
  width: 100%;
  height: 0.45rem;
  border-radius: 0.5rem;
  background: #e6ebe2;
  overflow: hidden;
}
.rail span {
  display: block;
  height: 100%;
  background: #679100;
}
.order-lines {
  border-top: 1px solid var(--trk-line);
}
.match-note {
  padding: 0.5rem 1.2rem;
  background: #f6f9ee;
}
.reply {
  width: 100%;
  min-height: 6rem;
  resize: vertical;
}
.reply-note {
  color: #465466;
  line-height: 1.45;
}
@media (max-width: 1100px) {
  .order-toggle {
    grid-template-columns: auto 1fr 1.45fr 1fr;
  }
  .order-toggle > .pi {
    grid-row: span 2;
  }
  .delivery {
    grid-column: span 2;
    max-width: 18rem;
  }
}
@media (max-width: 740px) {
  .order-header {
    align-items: stretch;
  }
  .order-toggle {
    flex-basis: 100%;
    grid-template-columns: 1fr 1fr;
    gap: 0.7rem;
  }
  .order-toggle > .pi {
    display: none;
  }
  .order-toggle .overview {
    grid-row: 2;
    grid-column: 1/-1;
  }
  .delivery {
    grid-column: auto;
  }
  .order-header > .p-button {
    margin-left: auto;
  }
  .search-fields label {
    width: 100%;
  }
  .search-fields .query,
  .customer {
    flex-basis: 100%;
  }
  .filters button {
    flex: 1 0 42%;
    justify-content: space-between;
    font-size: 0.95rem;
  }
}
</style>
