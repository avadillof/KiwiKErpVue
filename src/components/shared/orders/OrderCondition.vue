<template>
  <details class="order-condition">
    <summary>
      <i class="pi pi-chevron-right" aria-hidden="true"></i>
      <span>{{ label }}</span>
      <small v-if="filled">Con contenido</small>
    </summary>
    <slot />
  </details>
</template>

<script setup lang="ts">
defineProps<{ label: string; filled: boolean }>();
</script>
