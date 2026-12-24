<template>
  <section class="sa" :class="{ bad: invalid }" aria-labelledby="sa-title">
    <header>
      <b id="sa-title">Artículos que usan este plano</b>
      <Tag v-if="products.length" :value="products.length === 1 ? '1 elegido' : `${products.length} elegidos`" severity="success" />
      <Button :label="products.length ? 'Cambiar' : 'Elegir artículos'" icon="pi pi-list-check" size="small" severity="secondary" outlined type="button" @click="choosing = true" />
    </header>
    <div v-if="products.length" class="sa-chips">
      <Chip v-for="p in shown" :key="p.id" :label="p.code" v-tooltip.top="p.description" removable @remove="products = products.filter((x) => x.id !== p.id)" />
      <Button v-if="products.length > shown.length" :label="`y ${products.length - shown.length} más`" type="button" size="small" text @click="choosing = true" />
    </div>
    <Message v-else-if="invalid" severity="error" size="small" variant="simple">Elige al menos un artículo.</Message>
    <small>Al publicar otra revisión, el plano cambia en todos.</small>
    <ElegirArticulos v-model:visible="choosing" v-model="products" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Chip from "primevue/chip";
import Message from "primevue/message";
import Tag from "primevue/tag";
import type { DrawingProduct } from "@/services/Productos/drawingsApi";
import ElegirArticulos from "./Dlg_ElegirArticulos.vue";

/** Artículos de un plano dentro del formulario: unos pocos a la vista y el resto en su ventana. */
defineProps<{ invalid?: boolean }>();
const products = defineModel<DrawingProduct[]>({ required: true });
const choosing = ref(false);
const shown = computed(() => products.value.slice(0, products.value.length > 9 ? 8 : 9));
</script>

<style scoped>
.sa { display: grid; gap: 0.7rem; padding: 0.85rem 1rem; border: 1px solid var(--p-inputtext-border-color); border-radius: 10px; }
.sa.bad { border-color: var(--p-inputtext-invalid-border-color); }
.sa header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
.sa header > :last-child { margin-left: auto; }
.sa-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
.sa-chips :deep(.p-chip) { max-width: 100%; overflow-wrap: anywhere; }
.sa small { color: var(--p-text-muted-color); }
</style>
