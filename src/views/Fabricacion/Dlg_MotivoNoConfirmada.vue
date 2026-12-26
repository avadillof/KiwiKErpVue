<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="`No se ha podido confirmar ${info?.code || 'la orden'}`" :style="{ width: 'min(620px, 96vw)' }" :draggable="false">
    <div v-if="info" class="nc">
      <Message severity="error" :closable="false" icon="pi pi-exclamation-circle"><span class="nc-why">{{ info.reason }}</span></Message>
      <p>La orden sigue en borrador y no se ha creado ninguna orden de trabajo.</p>
      <p v-if="info.drafts">Además, hay {{ info.drafts === 1 ? "una ruta" : `${info.drafts} rutas` }} en borrador de este artículo o de sus componentes.</p>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text @click="visible = false" /><Button v-if="info?.drafts" label="Revisar rutas en borrador" icon="pi pi-sitemap" outlined @click="publish" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";

/** Por qué una OF no se ha confirmado. Se queda en pantalla hasta cerrarlo: en un aviso que se va solo no da tiempo a leerlo. */
defineProps<{ info: { code: string; reason: string; /** Rutas en borrador que también necesita. */ drafts: number } | null }>();
const emit = defineEmits<{ publish: [] }>();
const visible = defineModel<boolean>("visible", { default: false });
function publish() { visible.value = false; emit("publish"); }
</script>

<style scoped>
.nc { display: grid; gap: 0.9rem; }
.nc p { margin: 0; color: var(--p-text-muted-color); }
.nc-why { overflow-wrap: anywhere; line-height: 1.5; }
</style>
