<template>
  <Message severity="warn" :closable="false" icon="pi pi-power-off" class="ca">
    <span class="flex flex-wrap align-items-center justify-content-between gap-2"><span><b>El control de certificados está apagado.</b> Los pedidos no piden certificados y el material nuevo entra sin retener.<template v-if="settings.batches"> Lo que ya estaba retenido sigue así.</template></span><Button v-if="canEdit" label="Ir a la configuración" size="small" @click="emit('configure')" /></span>
  </Message>
</template>

<script setup lang="ts">
import Button from "primevue/button";
import Message from "primevue/message";
import type { RetentionSettings } from "@/services/Calidad/certificateRecordsApi";

/** Aviso donde importa: sin el control activo, a las compras no se les pide nada. */
defineProps<{ settings: RetentionSettings; canEdit: boolean }>();
const emit = defineEmits<{ configure: [] }>();
</script>

<style scoped>
.ca { margin-bottom: 1rem; }
.ca :deep(.p-message-text) { flex: 1 1 auto; }
</style>
