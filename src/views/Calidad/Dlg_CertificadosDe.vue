<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="`Certificados propios de ${about?.title ?? ''}`" :style="{ width: 'min(1180px, 97vw)' }" :draggable="false">
    <CertificadosDe v-if="about" :about="about" />
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text @click="visible = false" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import type { OwnAbout } from "@/services/Calidad/ownCertificatesApi";
import CertificadosDe from "./Pn_CertificadosDe.vue";

/** Ventana con los certificados propios de una orden, una serie o un pedido. */
const visible = ref(false);
const about = ref<OwnAbout>();
defineExpose({ open: (a: OwnAbout) => { about.value = a; visible.value = true; } });
</script>
