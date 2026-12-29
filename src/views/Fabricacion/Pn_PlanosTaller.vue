<template>
  <section v-if="error || data?.items.length" class="pt" aria-label="Planos">
    <h3><i class="pi pi-compass" aria-hidden="true"></i> {{ data?.items.length === 1 ? "Plano" : "Planos" }}</h3>
    <p v-if="error" class="pt-error"><span>{{ error }}</span><Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="load" /></p>
    <button v-for="d in data?.items ?? []" :key="d.revisionId" type="button" @click="open(d.revisionId)">
      <i class="pi pi-file-pdf" aria-hidden="true"></i>
      <span><b>{{ d.code }} Rev. {{ d.label }}</b><small>{{ d.title }}</small>
        <small v-if="d.state !== 'CURRENT'" class="pt-warn"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ d.state === "NEWER" ? `Existe la Rev. ${d.newer!.label}. Esta orden sigue con la ${d.label}.` : "Este plano se ha dejado de usar. Consulta antes de seguir." }}</small></span>
      <i class="pi pi-chevron-right" aria-hidden="true"></i>
    </button>
    <DlgPlano v-if="data" v-model:visible="viewing" :orderId="orderId" :orderCode="data.orderCode" :views="views" :first="first" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import { orderDrawingsApi, orderDrawingsMessage, viewOf, type OrderDrawings } from "@/services/Fabricacion/orderDrawingsApi";
import DlgPlano from "./Dlg_PlanoOF.vue";

/** Planos de la orden en el detalle de una fase del taller. Solo salen los de categorías que se ven en el taller; si no hay, no ocupa sitio. */
const props = defineProps<{ orderId: number }>();
const emit = defineEmits<{ /** Cuántos hay. */ loaded: [count: number] }>();
const data = ref<OrderDrawings | null>(null);
const error = ref("");
const views = computed(() => (data.value?.items ?? []).map(viewOf));
const viewing = ref(false);
const first = ref<number | null>(null);
function open(revisionId: number) { first.value = revisionId; viewing.value = true; }
let turn = 0;
async function load() {
  const mine = ++turn;
  error.value = "";
  try {
    const found = await orderDrawingsApi.list(props.orderId, true);
    if (mine === turn) { data.value = found; emit("loaded", found.items.length); }
  } catch (e) {
    if (mine === turn) error.value = `No se han podido cargar los planos. ${orderDrawingsMessage(e)}`;
  }
}
watch(() => props.orderId, () => { data.value = null; void load(); }, { immediate: true });
</script>

<style scoped>
.pt { display: grid; gap: 0.5rem; }
.pt h3 { margin: 0; font-size: 1rem; }
.pt h3 i { color: var(--p-primary-color); }
.pt > button { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0.75rem; width: 100%; min-height: 3.25rem; padding: 0.6rem 0.85rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-content-background); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.pt > button:hover { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.pt > button > .pi-file-pdf { color: var(--p-red-600); font-size: 1.35rem; }
.pt > button span { display: grid; gap: 0.1rem; overflow-wrap: anywhere; }
.pt small { color: var(--p-text-muted-color); }
.pt small.pt-warn { color: var(--p-orange-700); }
.pt-warn i { font-size: 0.8rem; }
.pt-error { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0; color: var(--p-red-700); }
</style>
