<template>
  <div>
    <div v-if="!rows.length" class="tt-empty"><i class="pi pi-id-card" aria-hidden="true"></i><b>Ninguna orden espera a un organismo externo</b><p>Se añaden solas al confirmar una orden de un artículo que las tenga. Las defines en la configuración de calidad, Inspecciones externas.</p></div>
    <template v-else>
      <div class="co-filters"><IconField><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por orden, artículo, inspección u organismo" aria-label="Buscar" fluid /></IconField><Select v-model="show" :options="SHOW" optionLabel="label" optionValue="value" aria-label="Situación" /></div>
      <div class="tt-shell">
        <GenericDataTable :localRows="filtered" :showPaginator="true" :pageSize="25">
          <Column field="order" header="Orden" sortable style="min-width: 11rem"><template #body="{ data }"><button type="button" class="pa-link" @click="emit('open', data.orderId as number, data.id as number)">{{ data.order }}</button><small class="muted">{{ data.orderStatus === "FINISHED" ? "Terminada" : `${data.workOrder}, ${data.phase}` }}</small></template></Column>
          <Column field="productCode" header="Artículo" sortable style="min-width: 12rem"><template #body="{ data }">{{ data.productCode }}<small class="muted">{{ data.product }}</small></template></Column>
          <Column field="name" header="Inspección" sortable style="min-width: 14rem"><template #body="{ data }">{{ data.name }}<small class="muted">{{ named(MODE, data.mode as InspectionMode) }}</small></template></Column>
          <Column field="body" header="Organismo" sortable style="min-width: 11rem"><template #body="{ data }">{{ data.body || "Sin elegir" }}<small class="muted">{{ named(PLACE, data.place as InspectionPlace) }}</small></template></Column>
          <Column field="expected" header="Respuesta prevista" sortable style="min-width: 10rem"><template #body="{ data }"><template v-if="data.expected">{{ day(data.expected as string) }}</template><span v-else-if="data.situation === 'DONE'" class="muted">—</span><span v-else class="none">Sin previsión</span></template></Column>
          <Column field="urgency" header="Situación" sortable style="min-width: 13rem"><template #body="{ data }"><Tag :value="SITUATION[data.situation as Situation].label" :severity="SITUATION[data.situation as Situation].severity" /><small class="muted">{{ count(data as unknown as InspectionRow) }}</small></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.name} en ${data.order}`" @click="openMenu($event, data as unknown as InspectionRow)" /></template></Column>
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
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { MODE, named, PLACE, SITUATION, type InspectionMode, type InspectionPlace, type InspectionRow, type TestOrder, type Situation } from "@/services/Calidad/qualityControlsApi";

/** Inspecciones externas de las órdenes: a quién se espera, para cuándo y qué falta por hacer. */
const props = defineProps<{ rows: InspectionRow[]; canManage: boolean }>();
const emit = defineEmits<{ open: [orderId: number, controlId: number]; tests: [order: TestOrder]; report: [row: InspectionRow] }>();
const SHOW = [{ value: "OPEN", label: "Pendientes" }, { value: "DATE", label: "Sin fecha o vencidas" }, { value: "REPORT", label: "Realizadas, falta el acta" }, { value: "OUT", label: "En el laboratorio" }, { value: "FAILED", label: "No conformes" }, { value: "ALL", label: "Todas" }];
const show = defineModel<string>("show", { default: "OPEN" });
const search = ref("");
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const fits = (r: InspectionRow) => show.value === "ALL" || (show.value === "FAILED" ? r.failed > 0 : show.value === "OUT" ? r.outside > 0 : show.value === "DATE" ? ["UNPLANNED", "NODATE", "LATE"].includes(r.situation) || (r.situation === "PERFORMED" && (!r.expected || r.late)) : show.value === "REPORT" ? r.situation === "PERFORMED" : r.situation !== "DONE");
const filtered = computed(() => props.rows
  .filter((r) => fits(r) && plain(`${r.order} ${r.workOrder} ${r.productCode} ${r.product} ${r.name} ${r.body ?? ""}`).includes(plain(search.value.trim())))
  .map((r) => ({ ...r, urgency: SITUATION[r.situation].order }))
  .sort((a, b) => a.urgency - b.urgency));
/** «2 de 5 aprobadas, 1 fuera». */
const count = (r: InspectionRow) => [r.performedOn && r.situation === "PERFORMED" ? `Hecha el ${day(r.performedOn)}` : "", r.scope === "UNIT" ? `${r.passed} de ${r.passed + r.todo + r.waiting + r.failed} resueltas` : "", r.outside ? `${r.outside} fuera` : ""].filter(Boolean).join(", ");
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, r: InspectionRow) { items.value = [{ label: "Abrir la inspección", icon: "pi pi-id-card", command: () => emit("open", r.orderId, r.id) }, ...(props.canManage && r.todo ? [{ label: "Registrar acta", icon: "pi pi-file-check", command: () => emit("report", r) }] : []), { label: "Ensayos por serie de la orden", icon: "pi pi-table", command: () => emit("tests", { id: r.orderId, order: r.order, productCode: r.productCode, product: r.product, status: r.orderStatus }) }]; menu.value?.toggle(event); }
</script>

<style scoped>
.co-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; padding-bottom: 0.85rem; }
.co-filters > :first-child { flex: 0 1 28rem; }
.tt-shell { height: var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px)); }
.muted { color: var(--p-text-muted-color); }
small.muted { display: block; }
.none { color: var(--p-orange-700); font-weight: 600; }
.pa-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; cursor: pointer; }
.pa-link:hover { text-decoration: underline; }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
