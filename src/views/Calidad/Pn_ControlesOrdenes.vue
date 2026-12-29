<template>
  <div>
    <div v-if="!rows.length" class="tt-empty"><i class="pi pi-list-check" aria-hidden="true"></i><b>Ninguna orden abierta tiene controles</b><p>Se añaden solos al confirmar una orden de un artículo con controles. Los defines en la configuración de calidad.</p></div>
    <template v-else>
      <div class="co-filters"><IconField><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por orden, artículo o control" aria-label="Buscar" fluid /></IconField><Select v-model="show" :options="SHOW" optionLabel="label" optionValue="value" aria-label="Situación" /></div>
      <div class="tt-shell">
        <GenericDataTable :localRows="filtered" :showPaginator="true" :pageSize="25">
          <Column field="order" header="Orden" sortable style="min-width: 11rem"><template #body="{ data }"><button type="button" class="pa-link" @click="emit('open', data.orderId as number, data.id as number)">{{ data.order }}</button><small class="muted">{{ data.workOrder }}</small></template></Column>
          <Column field="productCode" header="Artículo" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.productCode }}<small class="muted">{{ data.product }}</small></template></Column>
          <Column field="name" header="Control" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.name }}<small class="muted">{{ data.perUnit ? "Por unidad" : "Toda la OT" }}</small></template></Column>
          <Column field="urgency" header="Situación" sortable style="min-width: 17rem"><template #body="{ data }"><span class="co-tags"><Tag v-if="data.failed" :value="`${data.failed} no conforme${Number(data.failed) === 1 ? '' : 's'}`" severity="danger" /><Tag v-if="data.waiting" :value="`${data.waiting} por validar`" severity="info" /><Tag v-if="data.todo" :value="`${data.todo} por hacer`" severity="secondary" /><Tag v-if="data.passed" :value="`${data.passed} conforme${Number(data.passed) === 1 ? '' : 's'}`" severity="success" /></span></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.name} en ${data.order}`" @click="openMenu($event, data as unknown as BoardRow)" /></template></Column>
        </GenericDataTable>
      </div>
    </template>
    <Menu ref="menu" :model="items" popup />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Select from "primevue/select";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import type { BoardRow, TestOrder } from "@/services/Calidad/qualityControlsApi";

/** Controles de las órdenes abiertas: qué falta por hacer, por validar o por resolver. */
const props = defineProps<{ rows: BoardRow[] }>();
const emit = defineEmits<{ open: [orderId: number, controlId: number]; tests: [order: TestOrder] }>();
const SHOW = [{ value: "OPEN", label: "Sin terminar" }, { value: "waiting", label: "Por validar" }, { value: "failed", label: "No conformes" }, { value: "ALL", label: "Todos" }];
const show = defineModel<string>("show", { default: "OPEN" });
const search = ref("");
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const filtered = computed(() => props.rows
  .filter((r) => (show.value === "ALL" || (show.value === "OPEN" ? r.todo + r.waiting + r.failed > 0 : Number(r[show.value as "waiting" | "failed"]) > 0)) && plain(`${r.order} ${r.workOrder} ${r.productCode} ${r.product} ${r.code} ${r.name}`).includes(plain(search.value.trim())))
  .map((r) => ({ ...r, urgency: r.failed * 1e6 + r.waiting * 1e3 + r.todo })));
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, r: BoardRow) { items.value = [{ label: "Ver los controles", icon: "pi pi-list-check", command: () => emit("open", r.orderId, r.id) }, { label: "Ensayos por serie de la orden", icon: "pi pi-table", command: () => emit("tests", { id: r.orderId, order: r.order, productCode: r.productCode, product: r.product, status: "CONFIRMED" }) }]; menu.value?.toggle(event); }
</script>

<style scoped>
.co-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; padding-bottom: 0.85rem; }
.co-filters > :first-child { flex: 0 1 26rem; }
.co-tags { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.tt-shell { height: var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px)); }
.muted { color: var(--p-text-muted-color); }
small.muted { display: block; }
.pa-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; cursor: pointer; }
.pa-link:hover { text-decoration: underline; }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
