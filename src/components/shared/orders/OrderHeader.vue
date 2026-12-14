<template>
  <div class="order-heading">
    <span class="order-title">{{ title }}</span>
    <template v-if="!loading">
      <Tag v-if="state" severity="secondary" :value="state" rounded />
      <Tag
        v-if="locked"
        icon="pi pi-lock"
        severity="warn"
        value="Solo consulta"
        rounded
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import Tag from "primevue/tag";

defineProps<{
  title: string;
  state: string;
  locked?: boolean;
  loading?: boolean;
}>();
</script>
