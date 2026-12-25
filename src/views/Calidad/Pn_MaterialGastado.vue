<template>
  <section class="mg">
    <Skeleton v-if="loading" height="4rem" />
    <Message v-else-if="failed" severity="error" :closable="false">{{ failed }}</Message>
    <template v-else-if="rows.length">
      <header><b>¿Qué material llevaba ya puesto?</b><small>Marca solo lo que se ha gastado: saldrá del almacén como merma. Lo que no marques sigue disponible.</small></header>
      <div v-for="r in rows" :key="r.materialId" class="mg-row" :class="{ on: r.on }">
        <label :for="`mg-${r.materialId}`"><Checkbox v-model="r.on" :inputId="`mg-${r.materialId}`" binary /><span><b>{{ r.code }}</b><small>{{ r.description }}</small></span></label>
        <div v-if="r.on" class="mg-how">
          <FloatLabel v-if="r.serialized" variant="on"><MultiSelect v-model="r.chosen" :inputId="`mg-s${r.materialId}`" :options="r.serials" filter fluid :selectionLimit="Number(r.max)" :invalid="tried && !r.chosen.length" /><label :for="`mg-s${r.materialId}`">Qué series *</label></FloatLabel>
          <template v-else>
            <FloatLabel v-if="r.lotControlled" variant="on"><Select v-model="r.lot" :inputId="`mg-l${r.materialId}`" :options="r.lots" :optionLabel="(l: ScrapLot) => `${l.lot}, ${l.location} (${amount(l.available)})`" fluid :invalid="tried && !r.lot" /><label :for="`mg-l${r.materialId}`">De qué lote *</label></FloatLabel>
            <FloatLabel variant="on"><InputNumber v-model="r.quantity" :inputId="`mg-q${r.materialId}`" :min="0" :max="Number(r.max)" :maxFractionDigits="6" locale="es-ES" fluid :invalid="tried && !r.quantity" /><label :for="`mg-q${r.materialId}`">Cantidad (hasta {{ amount(r.max) }}{{ r.uom ? ` ${r.uom}` : "" }}) *</label></FloatLabel>
          </template>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import Checkbox from "primevue/checkbox";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Select from "primevue/select";
import Skeleton from "primevue/skeleton";
import { amount } from "@/services/Calidad/certificateRecordsApi";
import { qualityMessage, type ScrapLot, type ScrapMaterial, type ScrapUse } from "@/services/Calidad/qualityControlsApi";

/** Al desechar: material de una fase empezada que la unidad ya llevaba y que todavía no consta como consumido. */
const props = defineProps<{ load: () => Promise<ScrapMaterial[]> }>();
type Row = ScrapMaterial & { on: boolean; quantity: number | null; chosen: string[]; lot: ScrapLot | null };
const rows = ref<Row[]>([]);
const loading = ref(true);
const failed = ref("");
const tried = ref(false);
onMounted(async () => {
  try {
    rows.value = (await props.load()).map((m) => ({ ...m, on: false, quantity: Number(m.max), chosen: [], lot: m.lots.length === 1 ? m.lots[0] : null }));
  } catch (e) {
    failed.value = qualityMessage(e);
  } finally {
    loading.value = false;
  }
});
/** Lo marcado, o null si falta algo. */
function used(): ScrapUse[] | null {
  tried.value = true;
  const on = rows.value.filter((r) => r.on);
  if (loading.value || failed.value || on.some((r) => (r.serialized ? !r.chosen.length : !r.quantity || (r.lotControlled && !r.lot)))) return null;
  return on.map((r) => (r.serialized ? { materialId: r.materialId, serials: r.chosen } : { materialId: r.materialId, quantity: r.quantity!, ...(r.lotControlled ? { lot: r.lot!.lot, locationId: r.lot!.locationId } : {}) }));
}
defineExpose({ used });
</script>

<style scoped>
.mg { display: grid; gap: 0.6rem; }
.mg:empty { display: none; }
.mg header, .mg label span { display: grid; }
.mg small { color: var(--p-text-muted-color); }
.mg-row { display: grid; gap: 0.75rem; padding: 0.7rem 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.mg-row.on { border-color: var(--p-primary-color); }
.mg-row > label { display: flex; align-items: center; gap: 0.7rem; cursor: pointer; }
.mg-how { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.75rem; }
</style>
