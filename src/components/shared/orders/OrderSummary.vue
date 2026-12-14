<template>
  <div class="order-summary">
    <div class="order-conditions">
      <slot />
    </div>
    <section class="order-totals" aria-label="Resumen económico">
      <h3 class="order-section-title">
        <i class="pi pi-calculator" aria-hidden="true"></i>
        Resumen económico
      </h3>
      <dl>
        <div v-if="discount">
          <dt>Descuento</dt>
          <dd>{{ discount }}</dd>
        </div>
        <div>
          <dt>Base imponible</dt>
          <dd>{{ net }}</dd>
        </div>
        <div>
          <dt>IVA</dt>
          <dd>{{ tax }}</dd>
        </div>
        <div v-if="retention">
          <dt>Retención</dt>
          <dd>{{ retention }}</dd>
        </div>
        <div class="order-total">
          <dt>Total</dt>
          <dd>{{ total }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  net: string;
  tax: string;
  total: string;
  discount?: string;
  retention?: string;
}>();
</script>
