<template>
  <section v-if="summary?.available" class="ai-panel" aria-label="Resumen de lanzamiento redactado por la IA">
    <span class="ai-icon" aria-hidden="true"><i class="pi pi-sparkles"></i></span>
    <div class="ai-body">
      <div class="ai-head">
        <strong>Qué conviene lanzar primero</strong>
        <template v-if="summary.text">
          <Tag v-if="summary.source === 'AI'" value="Redactado por la IA" severity="info" rounded />
          <Tag v-else value="Calculado por el sistema" severity="secondary" rounded />
        </template>
      </div>
      <p v-if="summary.text">{{ summary.text }}</p>
      <p v-else class="ai-idle">Pídele a la IA un resumen de qué conviene lanzar primero. No se genera hasta que lo pidas.</p>
      <div class="ai-actions">
        <Button :label="summary.text ? 'Volver a generar' : 'Generar resumen con IA'" icon="pi pi-sparkles" size="small" :outlined="!!summary.text" :loading="loading" @click="generate" />
      </div>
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
  // Solo comprueba si hay IA activa: no la llama. Si ya había un resumen generado, se conserva al refrescar la tabla.
  try {
    const found = await ordGet<Summary>("/WebGetManufacturingRequestAiSummary");
    summary.value = found.available ? { ...found, ...(summary.value?.text ? { text: summary.value.text, source: summary.value.source, aiNote: summary.value.aiNote } : {}) } : null;
  } catch {
    summary.value = null;
  }
}
async function generate() {
  loading.value = true;
  try {
    summary.value = await ordGet<Summary>("/WebGetManufacturingRequestAiSummary", { generate: true });
  } catch {
    summary.value = { available: true, text: undefined, aiNote: "No se pudo generar el resumen" };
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
.ai-idle { color: #64748b !important; }
.ai-actions { display: flex; gap: 8px; }
</style>
