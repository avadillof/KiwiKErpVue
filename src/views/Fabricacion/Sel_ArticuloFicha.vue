<template>
  <AutoComplete v-model="value" :suggestions="options" :optionLabel="label" forceSelection dropdown completeOnFocus :delay="250" :inputId="inputId" placeholder="Código o descripción" fluid @complete="search">
    <template #option="{ option }"><div class="opt"><b>{{ option.code }}</b><span>{{ option.description }}</span><small>{{ option.className }}</small></div></template>
    <template #empty>No hay artículos con ese texto.</template>
  </AutoComplete>
</template>

<script setup lang="ts">
import { ref } from "vue";
import AutoComplete from "primevue/autocomplete";
import { useToast } from "primevue/usetoast";
import { sheetMessage, useSheetsApi, type ProductOption } from "@/services/Fabricacion/technicalSheetsApi";

const sheetsApi = useSheetsApi();
defineProps<{ inputId: string }>();
const value = defineModel<ProductOption | null>({ required: true });
const options = ref<ProductOption[]>([]);
const toast = useToast();
const label = (o: ProductOption) => (typeof o === "object" && o ? `${o.code} — ${o.description}` : String(o ?? ""));
let last = 0;
async function search(event: { query: string }) {
  const mine = ++last;
  try {
    const found = await sheetsApi.products(event.query ?? "");
    if (mine === last) options.value = found;
  } catch (error) {
    if (mine === last) options.value = [];
    toast.add({ severity: "error", summary: "Artículos", detail: sheetMessage(error), life: 6000 });
  }
}
</script>

<style scoped>
.opt { display: grid; grid-template-columns: auto 1fr; gap: 0 0.6rem; }
.opt small { grid-column: 1 / -1; color: var(--p-text-muted-color); }
</style>
