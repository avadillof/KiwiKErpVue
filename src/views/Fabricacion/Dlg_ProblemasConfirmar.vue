<template>
  <Dialog v-model:visible="visible" modal :header="`No se puede confirmar ${info?.orderCode ?? 'la orden'}`" :style="{ width: 'min(960px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <template v-if="info">
      <Message severity="warn" :closable="false" icon="pi pi-exclamation-triangle">
        <b>La orden sigue en borrador.</b>
        Falta por resolver el centro de trabajo de <b>{{ total === 1 ? "1 fase" : `${total} fases` }}</b>
        <template v-if="products.length > 1"> en <b>{{ products.length }} artículos</b>: el de la orden y los componentes que también hay que fabricar</template>.
      </Message>

      <p class="pc-how">
        <template v-if="hasKind('NO_CENTER')">En el menú «…» del artículo, «Corregir la ruta» asigna los centros de un solo proceso. </template>
        <template v-if="products.length > 1">«Asignar en bloque» pide un centro por fase y lo aplica a todos. </template>
        <template v-if="hasKind('INACTIVE_CENTER')">Un centro inactivo se puede reactivar en Centros de trabajo. </template>
        <template v-if="hasKind('NO_MACHINES')">A un centro sin máquinas activas le basta con una, en Máquinas. </template>
      </p>

      <div class="pc-tools">
        <SelectButton v-if="products.length > 1" v-model="mode" :options="modes" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Agrupar por" />
        <IconField v-if="products.length > 5" class="pc-search">
          <InputIcon class="pi pi-search" />
          <InputText v-model="query" type="search" placeholder="Artículo, proceso, fase o centro" aria-label="Buscar" class="w-full" />
        </IconField>
      </div>

      <DataTable v-if="mode === 'product'" v-model:expandedRows="expandedProducts" :value="visibleProducts" dataKey="productId" size="small" :loading="checking"
        :paginator="visibleProducts.length > 7" :rows="7">
        <template #empty>Ningún artículo coincide con la búsqueda.</template>
        <Column expander style="width: 3rem" />
        <Column header="Artículo">
          <template #body="{ data }">
            <b>{{ data.productCode }}</b> <Tag v-if="data.main && products.length > 1" value="Artículo de la orden" severity="info" />
            <small class="pc-sub">{{ data.processCode }}, rev. {{ data.revision }}</small>
          </template>
        </Column>
        <Column header="Fases por resolver" style="width: 9rem"><template #body="{ data }">{{ data.items.length }}</template></Column>
        <Column header="Qué falta" style="width: 15rem">
          <template #body="{ data }"><div class="pc-tags"><Tag v-for="kind in data.kinds" :key="kind" :value="KIND_LABEL[kind as ProblemKind]" :severity="severity(kind)" /></div></template>
        </Column>
        <Column header="Acciones" style="width: 5rem">
          <template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded severity="secondary" :aria-label="`Acciones de ${data.productCode}`" aria-haspopup="true" @click="openMenu($event, data)" /></template>
        </Column>
        <template #expansion="{ data }">
          <ul class="pc-list">
            <li v-for="item in data.items" :key="item.sequence">
              <span class="pc-seq">{{ item.sequence }}</span>
              <span><b>{{ item.phaseCode }}</b> {{ item.phaseName }}</span>
              <small>{{ KIND_LABEL[item.kind as ProblemKind] }}<template v-if="item.centerName">: {{ item.centerName }}</template></small>
            </li>
          </ul>
        </template>
      </DataTable>

      <DataTable v-else v-model:expandedRows="expandedPhases" :value="visiblePhases" dataKey="key" size="small" :loading="checking" :paginator="visiblePhases.length > 7" :rows="7">
        <template #empty>Ninguna fase coincide con la búsqueda.</template>
        <Column expander style="width: 3rem" />
        <Column header="Fase"><template #body="{ data }"><b>{{ data.phaseCode }}</b><small class="pc-sub">{{ data.phaseName }}</small></template></Column>
        <Column header="Veces" style="width: 6rem"><template #body="{ data }">{{ data.count }}</template></Column>
        <Column header="Artículos" style="width: 6rem"><template #body="{ data }">{{ data.products.length }}</template></Column>
        <Column header="Qué falta" style="width: 17rem">
          <template #body="{ data }"><Tag :value="KIND_LABEL[data.kind as ProblemKind]" :severity="severity(data.kind)" /><small v-if="data.centerName" class="pc-sub">{{ data.centerName }}</small></template>
        </Column>
        <template #expansion="{ data }">
          <ul class="pc-list">
            <li v-for="p in data.products" :key="p.productId"><span><b>{{ p.productCode }}</b></span><small>{{ p.sequences.length === 1 ? "Posición" : "Posiciones" }} {{ p.sequences.join(", ") }}</small></li>
          </ul>
        </template>
      </DataTable>
    </template>
    <Menu ref="menu" :model="menuItems" popup />
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button v-if="hasKind('NO_MACHINES')" label="Ir a Máquinas" icon="pi pi-cog" severity="secondary" outlined @click="go('FabricacionMaquinas')" />
          <Button v-if="hasKind('INACTIVE_CENTER')" label="Ir a Centros de trabajo" icon="pi pi-building" severity="secondary" outlined @click="go('FabricacionCentrosTrabajo')" />
          <Button label="Cerrar" severity="secondary" text @click="visible = false" />
          <Button v-if="products.length > 1" label="Asignar en bloque" icon="pi pi-list-check" @click="bulkVisible = true" />
        </div>
      </div>
    </template>
  </Dialog>
  <DlgCorregirRuta v-model:visible="fixVisible" :productId="fixProductId" @fixed="emit('fixed', $event)" />
  <DlgCorregirRutas v-model:visible="bulkVisible" :revisionIds="revisionIds" @fixed="emit('fixed-many', $event)" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import DlgCorregirRuta from "./Dlg_CorregirRuta.vue";
import DlgCorregirRutas from "./Dlg_CorregirRutas.vue";
import type { BulkResult } from "@/services/Fabricacion/routeBulkFix";
import { phaseRows, productRows, type ConfirmProblems, type ProblemKind, type ProductProblemRow } from "@/services/Fabricacion/confirmProblems";
import type { RouteFixResult } from "@/services/Fabricacion/promiseApi";

const props = defineProps<{ modelValue: boolean; info: ConfirmProblems | null; checking?: boolean }>();
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void; (e: "fixed", result: RouteFixResult): void; (e: "fixed-many", result: BulkResult): void }>();
const router = useRouter();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const KIND_LABEL: Record<ProblemKind, string> = { NO_CENTER: "Sin centro de trabajo", INACTIVE_CENTER: "Centro inactivo", NO_MACHINES: "Centro sin máquinas activas" };
const severity = (kind: string) => (kind === "NO_CENTER" ? "danger" : "warn");

const mode = ref<"product" | "phase">("product");
const query = ref("");
const expandedProducts = ref<Record<string, boolean>>({});
const expandedPhases = ref<Record<string, boolean>>({});
const products = computed(() => (props.info ? productRows(props.info) : []));
const total = computed(() => products.value.reduce((n, g) => n + g.items.length, 0));
const modes = computed(() => [
  { label: `Por artículo (${products.value.length})`, value: "product" },
  { label: `Por fase (${props.info ? phaseRows(props.info).length : 0})`, value: "phase" },
]);
const visibleProducts = computed(() => (props.info ? productRows(props.info, query.value) : []));
const visiblePhases = computed(() => (props.info ? phaseRows(props.info, query.value) : []));
const hasKind = (kind: ProblemKind) => products.value.some((g) => g.kinds.includes(kind));

// Al abrir se empieza de cero; con un solo artículo sus fases salen ya desplegadas.
watch(() => props.modelValue, (open) => {
  if (!open) return;
  mode.value = "product";
  query.value = "";
  expandedPhases.value = {};
  expandedProducts.value = products.value.length === 1 ? { [products.value[0].productId]: true } : {};
});
watch(() => products.value.length, (count) => { if (count <= 1) mode.value = "product"; if (count <= 5) query.value = ""; });

const menu = ref();
const menuRow = ref<ProductProblemRow | null>(null);
const openMenu = (event: Event, row: ProductProblemRow) => { menuRow.value = row; menu.value?.toggle(event); };
const bulkVisible = ref(false);
const revisionIds = computed(() => [...new Set(products.value.map((g) => g.revisionId))]);
const fixVisible = ref(false);
const fixProductId = ref<number | null>(null);
const menuItems = computed(() => {
  const row = menuRow.value;
  if (!row) return [];
  return [
    { label: "Corregir la ruta", icon: "pi pi-wrench", command: () => { fixProductId.value = row.productId; fixVisible.value = true; } },
    { label: "Abrir el proceso", icon: "pi pi-sitemap", command: () => openProcess(row) },
  ];
});

function go(name: string) {
  visible.value = false;
  void router.push({ name });
}
function openProcess(row: ProductProblemRow) {
  visible.value = false;
  void router.push({ name: "FabricacionProcesos", query: { abrir: String(row.processId), revision: String(row.revisionId) } });
}
</script>

<style scoped>
.pc-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin: 1rem 0 0.75rem; }
.pc-search { flex: 1 1 16rem; }
.pc-sub { display: block; color: var(--p-text-muted-color); }
.pc-tags { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.pc-list { max-height: 16rem; margin: 0; padding: 0 0.5rem 0 3rem; overflow-y: auto; list-style: none; }
.pc-list li { display: flex; align-items: center; gap: 0.75rem; padding: 0.35rem 0; }
.pc-list small { margin-left: auto; color: var(--p-text-muted-color); }
.pc-seq { min-width: 2rem; color: var(--p-text-muted-color); font-variant-numeric: tabular-nums; }
.pc-how { margin: 0.75rem 0 0; max-width: 80ch; color: var(--p-text-muted-color); }
</style>
