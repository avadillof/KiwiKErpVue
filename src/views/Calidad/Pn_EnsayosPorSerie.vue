<template>
  <div class="es">
    <FloatLabel variant="on" class="es-order"><AutoComplete v-model="order" inputId="es-order" :suggestions="found" :optionLabel="(o) => (typeof o === 'string' ? o : `${o.order}, ${o.productCode}`)" dropdown completeOnFocus forceSelection fluid :delay="300" @complete="search($event.query)"><template #option="{ option }"><span class="es-option"><b>{{ option.order }}</b><small>{{ option.productCode }} {{ option.product }}</small></span></template><template #empty>Ninguna orden con ensayos coincide.</template></AutoComplete><label for="es-order">Orden, artículo o número de serie</label></FloatLabel>
    <Message v-if="failed" severity="error" :closable="false">{{ failed }}</Message>
    <MatrizEnsayos v-if="order?.id" :orderId="order.id" />
    <div v-else class="es-empty"><i class="pi pi-table" aria-hidden="true"></i><b>Elige una orden para ver sus ensayos</b><p>Verás cada serie o unidad con todos los ensayos de su ruta, internos y externos.</p></div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import AutoComplete from "primevue/autocomplete";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import { qualityApi, qualityMessage, type TestOrder } from "@/services/Calidad/qualityControlsApi";
import MatrizEnsayos from "./Pn_MatrizEnsayos.vue";

/** La matriz de ensayos fuera de la ficha de la OF: se elige la orden aquí. */
const order = ref<TestOrder | null>(null);
const found = ref<TestOrder[]>([]);
const failed = ref("");
async function search(query: string) { failed.value = ""; try { found.value = await qualityApi.orders(query); } catch (e) { found.value = []; failed.value = qualityMessage(e); } }
defineExpose({ show: (o: TestOrder) => { order.value = o; } });
</script>

<style scoped>
.es { display: grid; gap: 1rem; padding-bottom: 1rem; }
.es-order { max-width: 34rem; }
.es-option { display: grid; }
.es-option small { color: var(--p-text-muted-color); }
.es-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.es-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.es-empty p { margin: 0; color: var(--p-text-muted-color); }
</style>
