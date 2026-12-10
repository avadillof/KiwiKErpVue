<template>
  <div v-if="choices.length" class="sp-box">
    <div class="sp-head"><i class="pi pi-tag"></i> Series de componentes que se consumen</div>
    <small class="sp-help">Si no eliges ninguna se consumen automáticamente las más antiguas. Si eliges, tienen que ser exactamente las necesarias.</small>
    <div v-for="c in choices" :key="c.materialId" class="sp-row">
      <label :for="`sp-${c.materialId}`"><b>{{ c.componentCode }}</b> · {{ c.units }} {{ c.units === 1 ? "serie" : "series" }}</label>
      <MultiSelect :id="`sp-${c.materialId}`" v-model="selected[c.materialId]" :options="c.options" optionLabel="label" optionValue="code" :selectionLimit="c.units"
        filter display="chip" placeholder="Automático (las más antiguas)" class="w-full" :maxSelectedLabels="3" />
      <small v-if="problem(c)" class="sp-error"><i class="pi pi-exclamation-circle"></i> {{ problem(c) }}</small>
    </div>
  </div>
  <small v-else-if="error" class="sp-error"><i class="pi pi-exclamation-circle"></i> {{ error }}</small>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import MultiSelect from "primevue/multiselect";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";

interface Choice { materialId: number; componentCode: string; units: number; options: { code: string; location: string; label: string }[] }

const props = defineProps<{ workOrderId: number | null; quantity: number | null }>();
/** `chosen`: solo los materiales donde se ha elegido; `valid`: false si alguna elección está incompleta. */
const emit = defineEmits<{ (e: "update", value: { chosen: Record<number, string[]> | undefined; valid: boolean }): void }>();

const choices = ref<Choice[]>([]);
const error = ref("");
const selected = reactive<Record<number, string[]>>({});
let timer: ReturnType<typeof setTimeout> | null = null;
let ticket = 0;

const problem = (c: Choice) => {
  const n = (selected[c.materialId] ?? []).length;
  return n > 0 && n !== c.units ? `Has elegido ${n}; hacen falta ${c.units}.` : "";
};

function publish() {
  const chosen: Record<number, string[]> = {};
  let valid = true;
  for (const c of choices.value) {
    const list = selected[c.materialId] ?? [];
    if (list.length === 0) continue;
    if (list.length !== c.units) valid = false;
    chosen[c.materialId] = list;
  }
  emit("update", { chosen: Object.keys(chosen).length ? chosen : undefined, valid });
}

async function load() {
  const mine = ++ticket;
  if (props.workOrderId == null || !props.quantity || props.quantity <= 0) {
    choices.value = [];
    error.value = "";
    publish();
    return;
  }
  try {
    const res = await ordGet<{ materialId: number; componentCode: string; units: number; options: { code: string; location: string }[] }[]>(
      `/WebGetManufacturingWorkOrderSerialChoices/${props.workOrderId}`, { quantity: props.quantity });
    if (mine !== ticket) return;
    choices.value = res.map((r) => ({ ...r, options: r.options.map((o) => ({ ...o, label: `${o.code} · ${o.location}` })) }));
    for (const key of Object.keys(selected)) delete selected[Number(key)];
    error.value = "";
  } catch (e) {
    if (mine !== ticket) return;
    choices.value = [];
    error.value = `No se pudieron cargar las series (se consumirán las más antiguas). ${ordMessage(e)}`;
  }
  publish();
}

watch(() => [props.workOrderId, props.quantity] as const, () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(load, 350);
}, { immediate: true });
watch(selected, publish, { deep: true });
</script>

<style scoped>
.sp-box { margin-top: 0.9rem; padding: 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 8px; }
.sp-head { font-weight: 600; margin-bottom: 0.2rem; }
.sp-help { display: block; color: var(--p-text-muted-color); margin-bottom: 0.6rem; }
.sp-row { margin-top: 0.6rem; display: flex; flex-direction: column; gap: 0.3rem; }
.sp-error { color: var(--p-red-500); display: block; }
</style>
