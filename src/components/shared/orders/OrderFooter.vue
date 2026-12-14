<template>
  <div class="order-footer">
    <div class="kiwik-separator"></div>
    <div v-if="!loading" class="order-balance">
      <span>{{ count }} {{ count === 1 ? "línea" : "líneas" }}</span>
      <span class="order-total"
        >Total <strong>{{ total }}</strong></span
      >
    </div>
    <div class="order-actions">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ count: number; total: string; loading?: boolean }>();
</script>
