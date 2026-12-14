<template>
  <section v-if="summary?.available" class="ai-panel" aria-label="Resumen de lanzamiento redactado por la IA">
    <span class="ai-icon" aria-hidden="true"><i class="pi pi-sparkles"></i></span>
    <div class="ai-body">
      <div class="ai-head">
        <strong>Qué conviene lanzar primero</strong>
        <Tag v-if="summary.source === 'AI'" value="Redactado por la IA" severity="info" rounded />
        <Tag v-else value="Calculado por el sistema" severity="secondary" rounded />
        <Button icon="pi pi-refresh" text rounded size="small" :loading="loading" title="Volver a generar el resumen" aria-label="Volver a generar el resumen" @click="load" />
      </div>
      <p>{{ summary.text }}</p>
      <small class="ai-note">
        El orden y los márgenes los calcula el sistema; la IA solo los explica.
        <template v-if="summary.aiNote"> Aviso: {{ summary.aiNote }}.</template>
      </small>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { ordGet } from "@/services/Fabricacion/ordersApi";

interface Summary { available: boolean; text?: string; source?: "AI" | "CALCULATED"; aiNote?: string | null }

const summary = ref<Summary | null>(null);
const loading = ref(false);

// Sin IA activa (o sin solicitudes abiertas) el Back responde available=false y el panel no aparece. Un fallo de red tampoco debe mostrar nada.
async function load() {
  loading.value = true;
  try {
    summary.value = await ordGet<Summary>("/WebGetManufacturingRequestAiSummary");
  } catch {
    summary.value = null;
  } finally {
    loading.value = false;
  }
}
defineExpose({ load });
onMounted(load);
</script>

<style scoped>
.ai-panel { display: flex; gap: 14px; margin-top: 14px; padding: 14px 17px; border: 1px solid #d8d3f3; border-left: 4px solid #7c6bd6; border-radius: 12px; background: linear-gradient(180deg, #faf9ff, #fff); }
.ai-icon { display: grid; width: 38px; height: 38px; flex: 0 0 auto; place-items: center; border-radius: 11px; color: #fff; background: linear-gradient(135deg, #8d78dc, #6250ad); }
.ai-body { display: grid; gap: 6px; min-width: 0; }
.ai-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.ai-body p { margin: 0; color: #344054; line-height: 1.5; }
.ai-note { color: #8a93a2; }
</style>
