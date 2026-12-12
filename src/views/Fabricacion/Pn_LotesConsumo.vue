<template>
  <div v-if="choices.length" class="lc-box">
    <div class="lc-head"><i class="pi pi-box"></i> Material con lote que se consume</div>
    <small class="lc-help">Elige de qué lote y ubicación sale. Solo se ofrece lo disponible: lo reservado a pedidos u otras órdenes no cuenta.</small>
    <section v-for="choice in choices" :key="choice.materialId" class="lc-component">
      <header>
        <strong>{{ choice.componentCode }}</strong>
        <span v-if="choice.componentDescription" class="lc-desc">{{ choice.componentDescription }}</span>
        <span class="lc-need">Necesitas <b>{{ qty(choice.required) }}</b></span>
      </header>
      <table v-if="choice.options.length" class="lc-table">
        <thead><tr><th>Lote</th><th>Ubicación</th><th class="num">Disponible</th><th class="num">A consumir</th></tr></thead>
        <tbody>
          <tr v-for="option in choice.options" :key="lotKey(option)" :class="{ picked: (amounts[choice.materialId]?.[lotKey(option)] ?? 0) > 0 }">
            <td class="lc-lot">{{ option.lot }}</td>
            <td>{{ option.locationCode }}</td>
            <td class="num">{{ qty(option.available) }}</td>
            <td class="num">
              <InputNumber v-model="amounts[choice.materialId][lotKey(option)]" :min="0" :max="Number(option.available)" :maxFractionDigits="6" :minFractionDigits="0"
                locale="es-ES" size="small" inputClass="lc-input" :disabled="disabled" placeholder="0" />
            </td>
          </tr>
        </tbody>
      </table>
      <div class="lc-sum" :class="{ ok: !problem(choice), bad: !!problem(choice) }">
        <i :class="problem(choice) ? 'pi pi-exclamation-circle' : 'pi pi-check-circle'"></i>
        <span v-if="problem(choice)">{{ problem(choice) }}</span>
        <span v-else>Repartido {{ qty(pickedTotal(amounts[choice.materialId] ?? {})) }} de {{ qty(choice.required) }}.</span>
      </div>
    </section>
  </div>
  <small v-else-if="error" class="lc-error"><i class="pi pi-exclamation-circle"></i> {{ error }}</small>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import InputNumber from "primevue/inputnumber";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { initialAmounts, lotKey, lotPicksError, lotPicksPayload, pickedTotal, type LotAmounts, type LotChoice, type LotPickPayload } from "@/services/Fabricacion/lotPicks";

/** `quantity` nulo: cierre de la OT (lo pendiente de consumir); con cantidad: un parte de esa cantidad. */
const props = defineProps<{ workOrderId: number | null; quantity: number | null; mode: "report" | "finish"; disabled?: boolean }>();
/** `chosen`: el reparto a enviar; `valid`: false si algún componente no está bien repartido; `count`: cuántos componentes con lote hay. */
const emit = defineEmits<{ (e: "update", value: { chosen: Record<number, LotPickPayload[]> | undefined; valid: boolean; count: number; loaded: boolean }): void }>();

const choices = ref<LotChoice[]>([]);
const error = ref("");
const amounts = reactive<Record<number, LotAmounts>>({});
let timer: ReturnType<typeof setTimeout> | null = null;
let ticket = 0;

const qty = (value: number | string) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 6 }).format(Number(value));
const problem = (choice: LotChoice) => lotPicksError(choice, amounts[choice.materialId] ?? {});

function publish(loaded: boolean) {
  const valid = choices.value.every((c) => !problem(c));
  const chosen = lotPicksPayload(choices.value, amounts);
  emit("update", { chosen: Object.keys(chosen).length ? chosen : undefined, valid, count: choices.value.length, loaded });
}

async function load() {
  const mine = ++ticket;
  const needsQuantity = props.mode === "report";
  if (props.workOrderId == null || (needsQuantity && (!props.quantity || props.quantity <= 0))) {
    choices.value = [];
    error.value = "";
    publish(false);
    return;
  }
  try {
    const res = await ordGet<LotChoice[]>(`/WebGetManufacturingWorkOrderLotChoices/${props.workOrderId}`, needsQuantity ? { quantity: props.quantity } : undefined);
    if (mine !== ticket) return;
    for (const key of Object.keys(amounts)) delete amounts[Number(key)];
    for (const choice of res) {
      const initial = initialAmounts(choice);
      const row: LotAmounts = {};
      for (const option of choice.options) row[lotKey(option)] = initial[lotKey(option)] ?? null;
      amounts[choice.materialId] = row;
    }
    choices.value = res;
    error.value = "";
    publish(true);
  } catch (e) {
    if (mine !== ticket) return;
    choices.value = [];
    error.value = `No se pudieron cargar los lotes disponibles. ${ordMessage(e)}`;
    publish(false);
  }
}

watch(() => [props.workOrderId, props.quantity, props.mode] as const, () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(load, 350);
}, { immediate: true });
watch(amounts, () => publish(true), { deep: true });
</script>

<style scoped>
.lc-box { margin-top: 0.9rem; padding: 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 8px; }
.lc-head { font-weight: 700; margin-bottom: 0.2rem; }
.lc-head i { margin-right: 6px; color: #9cc10a; }
.lc-help { display: block; color: var(--p-text-muted-color); margin-bottom: 0.6rem; }
.lc-component { margin-top: 0.7rem; }
.lc-component header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; margin-bottom: 0.35rem; }
.lc-desc { color: var(--p-text-muted-color); font-size: 0.82rem; }
.lc-need { margin-left: auto; font-size: 0.85rem; }
.lc-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.lc-table th { padding: 4px 8px; color: #8a93a2; font-size: 0.7rem; font-weight: 750; text-align: left; text-transform: uppercase; }
.lc-table td { padding: 5px 8px; border-top: 1px solid #edf1e1; font-size: 0.86rem; }
.lc-table .num { text-align: right; }
.lc-table tr.picked td { background: #f6fae9; }
.lc-lot { font-weight: 800; color: #52670b; }
:deep(.lc-input) { width: 7.5rem; text-align: right; }
.lc-sum { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-size: 0.8rem; }
.lc-sum.ok { color: #1d7a4a; }
.lc-sum.bad { color: #b3261e; }
.lc-error { color: var(--p-red-500); display: block; margin-top: 0.6rem; }
</style>
