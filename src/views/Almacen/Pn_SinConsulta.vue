<template>
  <div class="no-consult" role="status">
    <i class="pi pi-lock" aria-hidden="true"></i>
    <strong>Sin permiso</strong>
    <span>No puedes consultar {{ what }}. Lo concede quien gestiona los permisos de la empresa.</span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ what: string }>();
</script>

<style scoped>
.no-consult { display: flex; flex-direction: column; align-items: center; gap: .4rem; padding: 2.5rem 1rem; text-align: center; color: var(--p-text-muted-color); }
.no-consult i { font-size: 1.6rem; }
.no-consult strong { color: var(--p-text-color); }
</style>
