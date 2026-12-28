<template>
  <Dialog
    v-model:visible="dialogVisible"
    modal
    header="Hoja de ruta de fabricación"
    :style="{ width: '38rem' }"
    :draggable="false"
    :pt="{
      root: { class: 'kiwik-dialog' },
      header: { class: 'kiwik-dialog-header' },
      content: { class: 'kiwik-dialog-content' },
      footer: { class: 'kiwik-dialog-footer' },
    }"
  >
    <div class="route-dialog">
      <div class="route-dialog__product">
        <b>{{ product.code }}</b>
        <span>{{ product.description }}</span>
      </div>

      <InlineMessage severity="info" class="w-full">
        Informe informativo: no crea órdenes, series, reservas ni movimientos.
      </InlineMessage>

      <FloatLabel variant="on">
        <InputNumber
          id="routeQuantity"
          v-model="quantity"
          :min="1"
          :maxFractionDigits="4"
          class="w-full"
          inputClass="w-full"
        />
        <label for="routeQuantity">Cantidad a fabricar</label>
      </FloatLabel>

      <FloatLabel v-if="boms.length" variant="on">
        <Select
          id="routeBom"
          v-model="bomId"
          :options="bomOptions"
          optionLabel="label"
          optionValue="value"
          class="w-full"
        />
        <label for="routeBom">Revisión de la lista de materiales</label>
      </FloatLabel>

      <FloatLabel variant="on">
        <Select
          id="routeProcess"
          v-model="processRevisionId"
          :options="processOptions"
          optionLabel="label"
          optionValue="value"
          :loading="loadingProcess"
          class="w-full"
        />
        <label for="routeProcess">Revisión del proceso</label>
      </FloatLabel>

      <FloatLabel v-if="canWarehouses" variant="on">
        <Select
          id="routeWarehouse"
          v-model="warehouseId"
          :options="warehouses"
          optionLabel="label"
          optionValue="value"
          showClear
          :loading="loadingWarehouses"
          class="w-full"
        />
        <label for="routeWarehouse">Almacén de referencia</label>
      </FloatLabel>

      <div class="route-dialog__mode">
        <b>Formato</b>
        <label class="route-dialog__radio" for="routeFull">
          <RadioButton v-model="condensed" inputId="routeFull" name="routeFormat" :value="false" />
          <span>
            Completa
            <small>{{ canStock ? "Cada orden en su página, con materiales, cuadre de almacén y trazabilidad." : "Cada ruta en su página, con materiales y comprobaciones." }}</small>
          </span>
        </label>
        <label class="route-dialog__radio" for="routeCondensed">
          <RadioButton v-model="condensed" inputId="routeCondensed" name="routeFormat" :value="true" />
          <span>
            Condensada
            <small>{{ canStock ? "Una fila por fase y las órdenes seguidas. Sin cuadre de almacén ni trazabilidad." : "Una fila por fase y las rutas seguidas." }}</small>
          </span>
        </label>
      </div>

      <Message v-if="!canStock" severity="warn" icon="pi pi-lock" :closable="false">
        <b>Necesidad neta no calculada: sin permiso de consulta de existencias</b>
        <div class="text-sm mt-1">La hoja lleva rutas, tiempos, procesos y necesidades brutas. No dice qué reservar, comprar ni fabricar.</div>
      </Message>
      <div v-else class="route-dialog__mode">
        <b>Modo de simulación</b>
        <label class="route-dialog__radio">
          <RadioButton v-model="useStock" :value="true" />
          <span>
            Aprovechar existencias disponibles
            <small>Reserva lo que hay en almacén y sólo fabrica o compra el faltante.</small>
          </span>
        </label>
        <label class="route-dialog__radio">
          <RadioButton v-model="useStock" :value="false" />
          <span>
            Simulación completa de fabricación
            <small>No usa existencias de los componentes fabricables.</small>
          </span>
        </label>
      </div>

      <InlineMessage v-if="draftSelected" severity="warn" class="w-full">
        Hay revisiones en borrador seleccionadas: el informe quedará marcado como BORRADOR.
      </InlineMessage>
      <InlineMessage v-if="errorMessage" severity="error" class="w-full">{{ errorMessage }}</InlineMessage>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" severity="secondary" text :disabled="generating" @click="dialogVisible = false" />
          <Button label="Generar PDF" icon="pi pi-file-pdf" :loading="generating" :disabled="!canGenerate" @click="generate" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import axios from "axios";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import Dialog from "primevue/dialog";
import Button from "primevue/button";
import Select from "primevue/select";
import InputNumber from "primevue/inputnumber";
import RadioButton from "primevue/radiobutton";
import FloatLabel from "primevue/floatlabel";
import InlineMessage from "primevue/inlinemessage";
import Message from "primevue/message";
import { useToast } from "primevue/usetoast";
import { backendUrl } from "@/services/backendUrl";
import {
  downloadRouteSheet,
  generateManufacturingRouteSheet,
} from "@/services/Informes/manufacturingRouteService";

/**
 * Diálogo único de la hoja de ruta de fabricación. Lo usan los dos accesos de la ficha de producto (botón de
 * «Parámetros de fabricación» y opción del menú «Acciones» de la lista de materiales).
 */
interface BomChoice {
  pkid: number | null;
  revision: string;
  status: string;
}

const props = defineProps<{
  visible: boolean;
  product: { pkid: number | null; code: string; description: string };
  boms: BomChoice[];
  /** Revisión de la lista de materiales que se muestra en la ficha (se propone por defecto). */
  initialBomId?: number | null;
  /** Revisión de proceso asignada al producto. */
  processRevisionId: number | null;
  /** Proceso asignado, para listar todas sus revisiones. */
  processId?: number | null;
  processLabel?: string;
}>();
const emit = defineEmits<{ (e: "update:visible", value: boolean): void }>();

const toast = useToast();
const dialogVisible = computed({
  get: () => props.visible,
  set: (value) => emit("update:visible", value),
});

const quantity = ref<number>(1);
const bomId = ref<number | null>(null);
const processRevisionId = ref<number | null>(null);
const warehouseId = ref<number | null>(null);
const security = useSecurityStore();
const canWarehouses = computed(() => security.hasPermission(PERM.WAREHOUSE_VIEW));
const canStock = canWarehouses;
const useStock = ref(true);
const condensed = ref(false);
const generating = ref(false);
const errorMessage = ref("");
const loadingWarehouses = ref(false);
const loadingProcess = ref(false);
const warehouses = ref<{ label: string; value: number }[]>([]);
const processRevisions = ref<{ pkid: number; revision: string; status: string }[]>([]);

const statusLabel = (status: string) =>
  status === "ACTIVE" ? "vigente" : status === "OBSOLETE" ? "obsoleta" : "borrador";

const bomOptions = computed(() =>
  props.boms
    .filter((b) => b.pkid)
    .map((b) => ({ label: `Rev. ${b.revision} · ${statusLabel(b.status)}`, value: b.pkid as number })),
);
const processOptions = computed(() => {
  if (processRevisions.value.length) {
    return processRevisions.value.map((r) => ({
      label: `${props.processLabel ? `${props.processLabel.split(" · Rev.")[0]} · ` : ""}Rev. ${r.revision} · ${statusLabel(r.status)}`,
      value: r.pkid,
    }));
  }
  return props.processRevisionId ? [{ label: props.processLabel || "Proceso asignado", value: props.processRevisionId }] : [];
});
const draftSelected = computed(() => {
  const bom = props.boms.find((b) => b.pkid === bomId.value);
  const rev = processRevisions.value.find((r) => r.pkid === processRevisionId.value);
  return bom?.status === "DRAFT" || rev?.status === "DRAFT";
});
const canGenerate = computed(
  () => !!props.product.pkid && !!processRevisionId.value && quantity.value > 0 && !generating.value,
);

const loadWarehouses = async () => {
  if (!canWarehouses.value) return;
  loadingWarehouses.value = true;
  try {
    const { data } = await axios.get(backendUrl("/WebGetWarehouses"), { params: { page: 0, size: 200 } });
    const rows: any[] = data?.content ?? [];
    warehouses.value = rows
      .filter((w) => w.active)
      .map((w) => ({ label: `${w.code} — ${w.name}`, value: Number(w.pkid) }));
    if (warehouseId.value == null) {
      const def = rows.find((w) => w.defaultWarehouse && w.active);
      warehouseId.value = def ? Number(def.pkid) : null;
    }
  } catch (error) {
    console.error(error);
    warehouses.value = [];
  } finally {
    loadingWarehouses.value = false;
  }
};

const loadProcessRevisions = async () => {
  processRevisions.value = [];
  if (!props.processId) return;
  loadingProcess.value = true;
  try {
    const { data } = await axios.get(backendUrl(`/WebGetManufacturingProcess/${props.processId}`));
    processRevisions.value = (data?.revisions ?? [])
      .filter((r: any) => r.status !== "OBSOLETE" || r.pkid === props.processRevisionId)
      .map((r: any) => ({ pkid: Number(r.pkid), revision: String(r.revision), status: String(r.status) }));
  } catch (error) {
    console.error(error);
  } finally {
    loadingProcess.value = false;
  }
};

watch(
  () => props.visible,
  (open) => {
    if (!open) return;
    quantity.value = 1;
    useStock.value = true;
    errorMessage.value = "";
    processRevisionId.value = props.processRevisionId;
    const wanted = props.initialBomId && props.boms.some((b) => b.pkid === props.initialBomId) ? props.initialBomId : null;
    bomId.value =
      wanted ?? props.boms.find((b) => b.status === "ACTIVE")?.pkid ?? props.boms.find((b) => b.pkid)?.pkid ?? null;
    void loadWarehouses();
    void loadProcessRevisions();
  },
);

const generate = async () => {
  if (!canGenerate.value) return;
  generating.value = true;
  errorMessage.value = "";
  try {
    const warehouseName = warehouses.value.find((w) => w.value === warehouseId.value)?.label;
    const { url } = await generateManufacturingRouteSheet({
      productId: props.product.pkid as number,
      quantity: quantity.value,
      warehouseId: warehouseId.value,
      warehouseName,
      bomId: bomId.value,
      processRevisionId: processRevisionId.value,
      useStock: useStock.value,
      showStock: canStock.value,
      condensed: condensed.value,
    });
    downloadRouteSheet(url, props.product.code, condensed.value);
    dialogVisible.value = false;
  } catch (error: any) {
    console.error(error);
    const detail = typeof error?.response?.data === "string" ? error.response.data : "";
    errorMessage.value = detail || "No se pudo generar la hoja de ruta. Revisa los parámetros e inténtalo de nuevo.";
    toast.add({ severity: "error", summary: "No se pudo generar el PDF", detail: errorMessage.value, life: 4500 });
  } finally {
    generating.value = false;
  }
};
</script>

<style scoped>
.route-dialog {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  padding-top: 0.4rem;
}
.route-dialog__product {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.route-dialog__mode {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.route-dialog__radio {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  cursor: pointer;
}
.route-dialog__radio small {
  display: block;
  color: var(--p-text-muted-color, #5b6b66);
}
</style>
