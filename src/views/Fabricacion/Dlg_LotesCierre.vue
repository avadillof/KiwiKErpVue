<template>
  <Dialog :visible="modelValue" modal header="Terminar: material con lote" :style="{ width: 'min(640px, 96vw)' }" :draggable="false" class="kiwik-dialog" @update:visible="emit('update:modelValue', $event)">
    <template v-if="row">
      <p class="lc-title"><strong>{{ row.code }}</strong> · {{ row.operation }}<br /><small class="lc-muted">{{ row.orderCode }} · {{ row.productCode }}</small></p>
      <p class="lc-intro"><i class="pi pi-info-circle"></i> Al terminar se descuenta del almacén el material pendiente de esta operación. Confirma de qué lote y ubicación sale.</p>
      <LotesConsumo :workOrderId="row.pkid" :quantity="null" mode="finish" :disabled="acting" @update="onUpdate" />
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text severity="secondary" :disabled="acting" @click="emit('update:modelValue', false)" />
          <Button label="Terminar" icon="pi pi-check" :loading="acting" :disabled="acting || !valid" @click="confirm" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import LotesConsumo from "./Pn_LotesConsumo.vue";
import type { WorkOrderRow } from "@/services/Fabricacion/ordersApi";
import type { LotPickPayload } from "@/services/Fabricacion/lotPicks";

const props = defineProps<{ modelValue: boolean; row: WorkOrderRow | null; acting: boolean }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void; (e: "confirm", chosen: Record<number, LotPickPayload[]> | undefined): void }>();

const valid = ref(false);
let chosen: Record<number, LotPickPayload[]> | undefined;
const onUpdate = (v: { chosen: Record<number, LotPickPayload[]> | undefined; valid: boolean; loaded: boolean }) => { chosen = v.chosen; valid.value = v.loaded && v.valid; };
const confirm = () => { if (!props.acting && valid.value) emit("confirm", chosen); };
watch(() => props.modelValue, (open) => { if (open) { valid.value = false; chosen = undefined; } });
</script>

<style scoped>
.lc-title { margin: 0 0 0.5rem; }
.lc-muted { color: var(--p-text-muted-color); }
.lc-intro { display: flex; gap: 8px; margin: 0 0 0.4rem; color: var(--p-text-muted-color); font-size: 0.86rem; }
.lc-intro i { margin-top: 2px; color: #9cc10a; }
</style>
