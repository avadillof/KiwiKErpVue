<template>
  <div class="af" :class="{ on: file, over }" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="drop">
    <i class="pi pi-file-pdf" aria-hidden="true"></i>
    <div v-if="file"><b>{{ file.name }}</b><small>{{ fileSize(file.size) }}</small></div>
    <div v-else><b>{{ hint ?? "Suelta aquí el PDF del plano" }}</b><small>PDF sin contraseña, de hasta 15 MB</small></div>
    <FileUpload mode="basic" accept=".pdf,application/pdf" customUpload auto :chooseLabel="file || hint ? 'Cambiar' : 'Elegir el PDF'" chooseIcon="pi pi-upload" :chooseButtonProps="{ severity: 'secondary', outlined: true, size: 'small' }" @uploader="pick" />
  </div>
  <Message v-if="problem" severity="error" size="small" variant="simple">{{ problem }}</Message>
</template>

<script setup lang="ts">
import { ref } from "vue";
import FileUpload from "primevue/fileupload";
import Message from "primevue/message";
import { MAX_PDF } from "@/services/Productos/drawingsApi";
import { fileSize } from "@/services/Productos/fichaSections";

/** Elegir o soltar el PDF de un plano. Con `hint`, ya hay uno guardado y cambiarlo es opcional. */
defineProps<{ hint?: string }>();
const emit = defineEmits<{ chosen: [file: File] }>();
const file = defineModel<File | null>({ required: true });
const over = ref(false);
const problem = ref("");
function choose(chosen?: File) {
  if (!chosen) return;
  problem.value = !/\.pdf$/i.test(chosen.name) ? "Elige un archivo PDF." : chosen.size > MAX_PDF ? "El PDF debe ocupar menos de 15 MB." : "";
  if (problem.value) return;
  file.value = chosen;
  emit("chosen", chosen);
}
const pick = (event: { files: File | File[] }) => choose(Array.isArray(event.files) ? event.files[0] : event.files);
function drop(event: DragEvent) { over.value = false; choose(event.dataTransfer?.files[0]); }
</script>

<style scoped>
.af { display: flex; flex-wrap: wrap; align-items: center; gap: 0.7rem 0.9rem; padding: 0.9rem 1rem; border: 1px dashed var(--p-surface-400); border-radius: 10px; }
.af.on { border-style: solid; border-color: var(--p-primary-color); background: var(--p-primary-50); }
.af.over { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.af > i { color: var(--p-red-600); font-size: 1.7rem; }
.af > div:not(.p-fileupload) { display: grid; flex: 1 1 12rem; gap: 0.15rem; min-width: 0; overflow-wrap: anywhere; }
.af small { color: var(--p-text-muted-color); }
.af :deep(.p-fileupload-basic-content > span) { display: none; }
</style>
