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
        <div class="ready"><dt>Disponibles ahora</dt><dd>{{ qty(figures.available) }}</dd></div>
        <div v-if="figures.retained > 0" class="wait"><dt>Retenidas</dt><dd>{{ qty(figures.retained) }}</dd></div>
        <div v-if="figures.curing > 0" class="wait"><dt>En espera</dt><dd>{{ qty(figures.curing) }}</dd></div>
        <div class="prod"><dt>En fabricación</dt><dd>{{ qty(figures.production) }}</dd></div>
        <div v-if="figures.waiting > 0" class="wait"><dt>Pendientes</dt><dd>{{ qty(figures.waiting) }}</dd></div>
      </dl>
    </header>

    <p v-if="line.service" class="el-service"><i class="pi pi-wrench" aria-hidden="true"></i> {{ lineStatus(line) }}</p>

    <div v-if="!line.service && (stock || notes.length)" class="el-why">
      <p v-if="stock" class="el-hint"><i class="pi pi-box" aria-hidden="true"></i> {{ stock }}</p>
      <p v-for="n in notes" :key="n.text" class="el-hint"><i :class="n.icon" aria-hidden="true"></i> {{ n.text }}</p>
    </div>

    <div v-if="line.deliveries?.length || draftRows.length" class="el-notes">
      <small>Albaranes de la línea</small>
      <ul aria-label="Albaranes de la línea">
        <li v-for="d in line.deliveries ?? []" :key="'c' + d.code" class="done"><i class="pi pi-check-circle" aria-hidden="true"></i><b>{{ d.code }}</b><span>{{ qty(d.quantity) }} uds. · {{ d.date ? day(d.date) : "sin fecha" }}</span><em>Confirmado: ya entregado</em></li>
        <li v-for="d in draftRows" :key="'d' + d.code" class="draft"><i class="pi pi-file-edit" aria-hidden="true"></i><b>{{ d.code }}</b><span v-if="d.quantity > 0">{{ qty(d.quantity) }} uds. · {{ d.date ? day(d.date) : "sin fecha" }}</span><em>Borrador: todavía no cuenta como entregado</em></li>
      </ul>
    </div>

    <p v-if="requestedNotLaunched > 0" class="el-hint"><i class="pi pi-send" aria-hidden="true"></i> {{ qty(requestedNotLaunched) }} unidades todavía sin lanzar a fabricación.</p>

    <TrackingOfCard v-for="of in orders" :key="of.orderId" :of="of" />
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { TrackingLine, TrackingOf } from "@/services/Ventas/trackingTypes";
import { day, lineStatus, mrpText, qty, type LineFigures } from "@/services/Ventas/trackingPresentation";
import TrackingOfCard from "./TrackingOfCard.vue";

const props = defineProps<{ line: TrackingLine; figures: LineFigures }>();

// Albaranes en borrador: ya preparados pero sin confirmar. Con datos antiguos del Back solo se conocen los códigos.
const draftRows = computed(() => props.line.draftDeliveryRows?.length ? props.line.draftDeliveryRows : (props.line.draftDeliveries ?? []).map((code) => ({ code, date: null, quantity: 0 })));
const orders = computed<TrackingOf[]>(() => props.line.manufacturing?.orders ?? []);
const stock = computed(() => {
  const f = props.figures;
  return [
    f.made > 0 && `Fabricadas para esta línea: ${qty(f.made)}`,
    f.reserved > 0 && `reservadas para ella: ${qty(f.reserved)}`,
    f.reservedByOthers > 0 && `reservadas para otros: ${qty(f.reservedByOthers)}, no se pueden entregar aquí`,
  ].filter((x): x is string => !!x).join("; ").replace(/^r/, "R").replace(/(.)$/, "$1.");
});
const notes = computed(() => {
  const b = props.line.balance, sentence = (t: string) => t.charAt(0).toUpperCase() + t.slice(1) + (/[.]$/.test(t) ? "" : ".");
  return [
    b?.retainedReason && { icon: "pi pi-lock", text: "Retenidas: " + sentence(b.retainedReason) },
    b?.curingLabel && { icon: "pi pi-hourglass", text: sentence(b.curingLabel) },
    mrpText(b) && { icon: "pi pi-chart-line", text: mrpText(b) },
  ].filter((x): x is { icon: string; text: string } => !!x);
});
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
.el-why { display: flex; flex-direction: column; gap: .35rem; }
.el-hint i { color: #d97706; }
.el-notes { display: flex; flex-direction: column; gap: .35rem; }
.el-notes > small { color: #7a8594; font-size: .74rem; font-weight: 700; }
.el-notes ul { margin: 0; padding: 0; list-style: none; display: grid; gap: .35rem; }
.el-notes li { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; padding: .45rem .75rem; border-radius: 10px; border: 1px solid #e5e9ef; font-size: .86rem; }
.el-notes li span { color: #5b6677; }
.el-notes li em { margin-left: auto; font-style: normal; font-size: .78rem; font-weight: 700; }
.el-notes li.done { background: #f4fbf6; border-color: #bfe3c9; } .el-notes li.done i, .el-notes li.done em { color: #15803d; }
.el-notes li.draft { background: #fffaf0; border-color: #f4dfb8; } .el-notes li.draft i, .el-notes li.draft em { color: #b45309; }
</style>
