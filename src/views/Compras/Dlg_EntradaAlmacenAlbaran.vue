<template>
  <Dialog v-model:visible="visible" modal :header="`Entrada en Almacén${code ? ' · ' + code : ''}`" :style="{ width: 'min(980px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <div class="ent-scroll">
      <Message severity="info" :closable="false" icon="pi pi-warehouse">
        Estas líneas no han entrado solas en Almacén porque llevan lote, número de serie o una unidad distinta a la de stock.
        Indica lo que falta y se dará entrada en la ubicación elegida. Deja la cantidad a 0 en las que quieras dejar para más tarde.
      </Message>
      <div v-if="loading" class="ent-state"><i class="pi pi-spin pi-spinner"></i> Cargando líneas pendientes…</div>
      <div v-else-if="error" class="ent-state ent-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
      <Message v-else-if="!rows.length" severity="success" :closable="false" icon="pi pi-check-circle">Todas las líneas de este albarán ya tienen su entrada en Almacén.</Message>
      <template v-else>
        <div class="ent-location">
          <label for="ent-location">Ubicación de recepción</label>
          <Select inputId="ent-location" v-model="locationId" :options="locations" optionLabel="label" optionValue="id" placeholder="Elige una ubicación" filter fluid />
          <small v-if="!locations.length" class="ent-warn">No hay ubicaciones de almacenaje activas. Créalas en Almacén.</small>
        </div>
        <div v-for="row in rows" :key="row.key" class="ent-line" :class="{ 'is-skipped': !row.entry.quantity }">
          <div class="ent-head">
            <div>
              <strong>{{ row.productCode }}</strong>
              <span class="ent-desc">{{ row.description }}</span>
            </div>
            <div class="ent-tags">
              <Tag v-if="row.lotTracking" value="Lleva lote" severity="info" rounded />
              <Tag v-if="row.serialTracking" value="Lleva nº de serie" severity="info" rounded />
              <Tag v-if="!row.sameUnit" :value="`Unidad de stock: ${row.stockUom || '-'}`" severity="warn" rounded />
            </div>
          </div>
          <div class="ent-grid">
            <div class="ent-field">
              <label :for="`q-${row.key}`">Cantidad a dar de entrada{{ row.sameUnit ? ` (pendiente ${qty(row.quantity)} ${row.uom || ''})` : ` (en ${row.stockUom || 'unidad de stock'})` }}</label>
              <InputNumber :inputId="`q-${row.key}`" v-model="row.entry.quantity" :min="0" :max="row.sameUnit ? Number(row.quantity) : undefined" :maxFractionDigits="3" locale="de-DE" fluid />
              <small v-if="!row.sameUnit" class="ent-warn">El albarán está en {{ row.uom || 'otra unidad' }}: indica la cantidad ya convertida a {{ row.stockUom || 'la unidad de stock' }}.</small>
            </div>
            <div v-if="row.lotTracking" class="ent-field">
              <label :for="`l-${row.key}`">Lote<span class="required">*</span></label>
              <InputText :id="`l-${row.key}`" v-model="row.entry.lotCode" maxlength="60" placeholder="Código de lote" fluid />
            </div>
            <div v-if="row.serialTracking" class="ent-field ent-serials">
              <div class="ent-serial-top">
                <label :for="`s-${row.key}`">Números de serie<span class="required">*</span></label>
                <span class="ent-auto"><ToggleSwitch v-model="row.entry.autoSerials" :inputId="`a-${row.key}`" /><label :for="`a-${row.key}`">Generar automáticamente</label></span>
              </div>
              <Textarea v-if="!row.entry.autoSerials" :id="`s-${row.key}`" v-model="row.entry.serialsText" rows="3" placeholder="Uno por línea" fluid />
              <small v-if="!row.entry.autoSerials" :class="{ 'ent-warn': serialCount(row) !== Number(row.entry.quantity || 0) }">{{ serialCount(row) }} de {{ qty(row.entry.quantity || 0) }} números</small>
            </div>
          </div>
        </div>
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator dialog-footer-separator"></div>
        <div class="dialog-actions">
          <Button label="Cerrar" severity="secondary" text :disabled="saving" @click="visible = false" />
          <Button v-if="rows.length" label="Dar entrada en Almacén" icon="pi pi-download" :loading="saving" :disabled="saving || !canSubmit" @click="submit" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import axios from "axios";
import { backendUrl } from "@/services/backendUrl";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { useToast } from "primevue/usetoast";

interface EntryRow {
  key: string; productId: number; productCode: string; description: string; quantity: number; uom: string | null;
  serialTracking: boolean; lotTracking: boolean; sameUnit: boolean; stockUom: string | null;
  entry: { quantity: number; lotCode: string; serialsText: string; autoSerials: boolean };
}

const props = defineProps<{ deliveryId: number | null }>();
const emit = defineEmits<{ (e: "done"): void }>();
const visible = defineModel<boolean>("visible", { default: false });
const toast = useToast();

const loading = ref(false);
const saving = ref(false);
const error = ref("");
const code = ref("");
const rows = ref<EntryRow[]>([]);
const locations = ref<{ id: number; label: string }[]>([]);
const locationId = ref<number | null>(null);

const qty = (value: any) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 3 }).format(Number(value || 0));
const serialList = (row: EntryRow) => row.entry.serialsText.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
const serialCount = (row: EntryRow) => serialList(row).length;

const buildRows = (lines: any[]) => {
  rows.value = lines.map((line: any, index: number) => ({
    key: `${line.productId}-${index}`, productId: line.productId, productCode: line.productCode || "", description: line.description || "",
    quantity: Number(line.quantity), uom: line.uom ?? null, serialTracking: !!line.serialTracking, lotTracking: !!line.lotTracking,
    sameUnit: !!line.sameUnit, stockUom: line.stockUom ?? null,
    entry: { quantity: line.sameUnit ? Number(line.quantity) : 0, lotCode: "", serialsText: "", autoSerials: false },
  }));
};

const load = async () => {
  if (!props.deliveryId) return;
  loading.value = true; error.value = "";
  try {
    const { data } = await axios.get(backendUrl(`/WebGetPurchasesDeliveryEntryLines/${props.deliveryId}`));
    code.value = data.code || "";
    locations.value = data.locations || [];
    locationId.value = data.defaultLocationId ?? null;
    buildRows(data.lines || []);
  } catch (e: any) {
    error.value = typeof e.response?.data === "string" ? e.response.data : "No se pudieron cargar las líneas pendientes.";
  } finally { loading.value = false; }
};

watch(visible, (value) => { if (value) void load(); });

const lineIssue = (row: EntryRow): string | null => {
  const quantity = Number(row.entry.quantity || 0);
  if (!quantity) return null;
  if (row.lotTracking && !row.entry.lotCode.trim()) return "lote";
  if (row.serialTracking && !row.entry.autoSerials && serialCount(row) !== quantity) return "series";
  return null;
};
const canSubmit = computed(() => !!locationId.value && rows.value.some(row => Number(row.entry.quantity || 0) > 0) && rows.value.every(row => !lineIssue(row)));

const submit = async () => {
  if (saving.value || !canSubmit.value) return;
  saving.value = true;
  try {
    const entries = rows.value.filter(row => Number(row.entry.quantity || 0) > 0).map(row => ({
      productId: row.productId, quantity: Number(row.entry.quantity),
      lotCode: row.lotTracking ? row.entry.lotCode.trim() : null,
      serialCodes: row.serialTracking && !row.entry.autoSerials ? serialList(row) : [],
      autoGenerateSerials: row.serialTracking && row.entry.autoSerials,
    }));
    await axios.post(backendUrl(`/WebReceivePurchasesDeliveryLines/${props.deliveryId}`), { locationId: locationId.value, entries });
    toast.add({ severity: "success", summary: "Entrada registrada", detail: `Se ha dado entrada en Almacén a ${entries.length} línea${entries.length === 1 ? "" : "s"}.`, life: 4000 });
    visible.value = false;
    emit("done");
  } catch (e: any) {
    toast.add({ severity: "error", summary: "No se pudo dar entrada", detail: typeof e.response?.data === "string" ? e.response.data : "Inténtalo de nuevo. No se ha movido nada.", life: 6000 });
  } finally { saving.value = false; }
};
</script>

<style scoped>
.ent-scroll { display: flex; flex-direction: column; gap: 1rem; height: min(540px, 62vh); overflow-y: auto; padding-right: 0.25rem; }
.ent-state { display: flex; align-items: center; gap: 0.5rem; color: var(--p-text-muted-color); padding: 1rem 0; }
.ent-error { color: var(--p-red-600); }
.ent-location { display: grid; gap: 0.35rem; max-width: 420px; }
.ent-location label, .ent-field label { font-weight: 600; font-size: 0.9rem; }
.ent-line { border: 1px solid var(--p-content-border-color); border-left: 4px solid #9cc10a; border-radius: 8px; padding: 0.9rem 1rem; display: grid; gap: 0.75rem; background: var(--p-content-background); }
.ent-line.is-skipped { border-left-color: var(--p-surface-300); opacity: 0.8; }
.ent-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
.ent-desc { margin-left: 0.6rem; color: var(--p-text-muted-color); }
.ent-tags { display: flex; gap: 0.4rem; flex-wrap: wrap; }
.ent-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.9rem; }
.ent-field { display: grid; gap: 0.35rem; align-content: start; }
.ent-serials { grid-column: 1 / -1; }
.ent-serial-top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
.ent-auto { display: inline-flex; align-items: center; gap: 0.5rem; }
.ent-auto label { font-weight: 400; }
.ent-warn { color: var(--p-orange-600); }
.required { color: var(--p-red-500); margin-left: 0.15rem; }
</style>
