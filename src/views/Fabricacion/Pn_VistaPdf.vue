<template>
  <section class="pdf" aria-live="polite">
    <div v-if="issues.length" class="pdf-issues">
      <Message v-if="errors.length" severity="error" :closable="false" icon="pi pi-ban">
        <b>{{ errors.length === 1 ? "Hay 1 problema que impide publicar" : `Hay ${errors.length} problemas que impiden publicar` }}</b>
        <ul><li v-for="i in errors" :key="i.message + i.elementId"><button v-if="linkable && i.elementId" type="button" @click="emit('locate', i.elementId)">{{ i.message }}</button><template v-else>{{ i.message }}</template></li></ul>
      </Message>
      <Message v-if="warnings.length" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">
        <b>{{ warnings.length === 1 ? "1 aviso" : `${warnings.length} avisos` }}</b>
        <ul><li v-for="i in warnings" :key="i.message + i.elementId">{{ i.message }}</li></ul>
      </Message>
    </div>
    <Skeleton v-if="loading" class="pdf-frame" height="auto" />
    <iframe v-else-if="url" class="pdf-frame" :src="`${url}#view=${whole ? 'Fit' : 'FitH'}&navpanes=0`" :title="title"></iframe>
    <div v-else class="pdf-frame pdf-empty"><i class="pi pi-file-pdf" aria-hidden="true"></i><p>{{ empty }}</p></div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import type { SheetIssue } from "@/services/Fabricacion/technicalSheetsApi";

const props = withDefaults(defineProps<{ blob: Blob | null; issues?: SheetIssue[]; loading?: boolean; empty?: string; title?: string; linkable?: boolean; /** Página entera a la vista, en vez de ajustada al ancho. */ whole?: boolean }>(), { issues: () => [], empty: "", title: "Ficha técnica en PDF" });
const emit = defineEmits<{ locate: [elementId: string] }>();
const errors = computed(() => props.issues.filter((i) => i.level === "ERROR"));
const warnings = computed(() => props.issues.filter((i) => i.level === "WARNING"));
const url = ref("");
const release = () => { if (url.value) URL.revokeObjectURL(url.value); url.value = ""; };
watch(() => props.blob, (blob) => { release(); if (blob) url.value = URL.createObjectURL(blob); }, { immediate: true });
onBeforeUnmount(release);
</script>

<style scoped>
.pdf { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; min-height: 0; height: 100%; }
.pdf-issues { display: flex; flex-direction: column; gap: 0.5rem; flex: 0 1 auto; max-height: 35%; overflow-y: auto; }
.pdf-issues ul { margin: 0.35rem 0 0; padding-left: 1.1rem; }
.pdf-issues li { margin: 0.15rem 0; font-weight: 400; }
.pdf-issues button { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; text-decoration: underline; cursor: pointer; }
.pdf-frame { flex: 1 1 auto !important; width: 100%; min-height: 320px; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-surface-100); }
.pdf-empty { display: grid; place-content: center; justify-items: center; gap: 0.5rem; padding: 2rem; color: var(--p-text-muted-color); text-align: center; }
.pdf-empty i { font-size: 2rem; }
.pdf-empty p { margin: 0; max-width: 42ch; }
</style>
