<template>
  <article class="el-card">
    <header class="el-head">
      <div class="el-product">
        <small>{{ line.productCode }}</small>
        <h3>{{ line.productName || "Artículo sin descripción" }}</h3>
      </div>
      <dl class="el-figures">
        <div><dt>Pedidas</dt><dd>{{ qty(figures.ordered) }}</dd></div>
        <div><dt>Entregadas</dt><dd>{{ qty(figures.delivered) }}</dd></div>
        <div class="ready"><dt>Entregables ya</dt><dd>{{ qty(figures.ready) }}</dd></div>
        <div class="prod"><dt>En fabricación</dt><dd>{{ qty(figures.production) }}</dd></div>
        <div v-if="figures.waiting > 0" class="wait"><dt>Pendientes</dt><dd>{{ qty(figures.waiting) }}</dd></div>
      </dl>
    </header>

    <p v-if="line.service" class="el-service"><i class="pi pi-wrench" aria-hidden="true"></i> {{ lineStatus(line) }}</p>

    <ul v-if="line.deliveries?.length" class="el-deliveries" aria-label="Albaranes de la línea">
      <li v-for="d in line.deliveries" :key="d.code"><i class="pi pi-truck" aria-hidden="true"></i><b>{{ d.code }}</b> · {{ qty(d.quantity) }} uds. · {{ d.date ? day(d.date) : "sin fecha" }}</li>
    </ul>

    <p v-if="requestedNotLaunched > 0" class="el-hint"><i class="pi pi-send" aria-hidden="true"></i> {{ qty(requestedNotLaunched) }} unidades todavía sin lanzar a fabricación.</p>

    <TrackingOfCard v-for="of in orders" :key="of.orderId" :of="of" />
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { TrackingLine, TrackingOf } from "@/services/Ventas/trackingTypes";
import { day, lineStatus, qty } from "@/services/Ventas/trackingPresentation";
import TrackingOfCard from "./TrackingOfCard.vue";

const props = defineProps<{ line: TrackingLine; figures: { ordered: number; delivered: number; ready: number; production: number; waiting: number } }>();

const orders = computed<TrackingOf[]>(() => props.line.manufacturing?.orders ?? []);
const requestedNotLaunched = computed(() => Number(props.line.manufacturing?.requestedNotLaunched ?? 0));
</script>

<style scoped>
.el-card { padding: 1.1rem 1.2rem; border: 1px solid #e3e8d0; border-radius: 14px; background: #fff; box-shadow: 0 3px 12px rgba(60, 80, 10, .05); display: flex; flex-direction: column; gap: .9rem; }
.el-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
.el-product small { color: #7a8594; font-size: .78rem; }
.el-product h3 { margin: .1rem 0 0; font-size: 1.05rem; color: #1f2937; }
.el-figures { display: flex; gap: .5rem; margin: 0; flex-wrap: wrap; }
.el-figures > div { min-width: 5.2rem; padding: .4rem .7rem; border: 1px solid #e5e9ef; border-radius: 10px; background: #fafbfc; text-align: center; }
.el-figures dt { font-size: .68rem; color: #7a8594; }
.el-figures dd { margin: .1rem 0 0; font-size: 1.1rem; font-weight: 800; color: #1f2937; font-variant-numeric: tabular-nums; }
.el-figures .ready { border-color: #bfe3c9; background: #f4fbf6; } .el-figures .ready dd { color: #15803d; }
.el-figures .prod { border-color: #cfe0fa; background: #f3f8fe; } .el-figures .prod dd { color: #2563eb; }
.el-figures .wait { border-color: #f4dfb8; background: #fffaf0; } .el-figures .wait dd { color: #b45309; }
.el-service, .el-hint { margin: 0; display: flex; align-items: center; gap: .5rem; color: #5b6677; font-size: .88rem; }
.el-hint i { color: #d97706; }
.el-deliveries { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: .4rem; }
.el-deliveries li { display: inline-flex; align-items: center; gap: .4rem; padding: .3rem .7rem; border-radius: 999px; background: #eef7ee; color: #2f5f33; font-size: .82rem; }
</style>
