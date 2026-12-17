<template>
  <Dialog v-model:visible="visible" modal :header="`Hay reservas que ya no encajan en ${info?.orderCode ?? 'la orden'}`" :style="{ width: 'min(680px, 96vw)' }" :draggable="false" class="kiwik-dialog" :closable="false" :dismissableMask="false">
    <template v-if="info">
      <Message severity="warn" :closable="false" class="rn-message">
        {{ info.failing === 1 ? "Una reserva de recursos hecha en el borrador ya no es válida." : `${info.failing} reservas de recursos hechas en el borrador ya no son válidas.` }}
        Si confirmas igualmente, esa parte <b>no se aplica</b> y la coloca el plan; el resto de reservas sí pasa a las OT.
      </Message>
      <ul class="rn-list">
        <li v-for="item in failingItems" :key="item.sequence">
          <div class="rn-head"><span class="rn-seq">{{ item.sequence }}</span><strong>{{ item.phaseCode }}</strong><small v-if="item.phaseName"> · {{ item.phaseName }}</small></div>
          <ul><li v-for="problem in item.problems" :key="problem">{{ problem }}</li></ul>
        </li>
      </ul>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text severity="secondary" @click="emit('answer', 'cancel')" />
          <Button label="Revisar reservas" icon="pi pi-users" severity="secondary" outlined @click="emit('answer', 'review')" />
          <Button label="Confirmar igualmente" icon="pi pi-check" @click="emit('answer', 'confirm')" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";

export interface ReservationCheckItem { sequence: number; phaseCode: string; phaseName: string | null; day: string | null; ok: boolean; problems: string[] }
export interface ReservationCheck { orderCode: string; total: number; failing: number; items: ReservationCheckItem[] }

const props = defineProps<{ modelValue: boolean; info: ReservationCheck | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void; (e: "answer", choice: "confirm" | "review" | "cancel"): void }>();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const failingItems = computed(() => (props.info?.items ?? []).filter((i) => !i.ok));
</script>

<style scoped>
.rn-message { margin-bottom: 12px; }
.rn-list { margin: 0; padding: 0; list-style: none; }
.rn-list > li { margin-bottom: 10px; padding: 10px 12px; border: 1px solid #e5ecd0; border-radius: 9px; background: #f9fbf4; }
.rn-head { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.rn-head small { color: var(--p-text-muted-color, #8a93a2); }
.rn-seq { display: inline-grid; min-width: 28px; height: 22px; padding: 0 6px; place-items: center; border-radius: 11px; color: #fff; background: #648506; font-size: 0.74rem; font-weight: 800; }
.rn-list ul { margin: 0; padding-left: 1.2rem; color: #822821; font-size: 0.85rem; }
</style>
<style>
.kiwik-dialog .dialog-footer { width: 100%; }
.kiwik-dialog .dialog-footer > div:last-child { display: flex; justify-content: flex-end; gap: 8px; }
.kiwik-dialog .kiwik-separator { height: 1.5px; margin: 4px 0 12px; background: #9cc10a; }
</style>
