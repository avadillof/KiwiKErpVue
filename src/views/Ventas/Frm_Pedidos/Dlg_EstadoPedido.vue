<template>
  <Dialog v-model:visible="visible" modal maximizable :header="`Estado del pedido${order ? ' ' + order.code : ''}`" :style="{ width: '94vw', maxWidth: '1180px' }" :draggable="false" class="kiwik-dialog estado-pedido-dialog">
    <div class="ep-content">
      <div v-if="loading" class="ep-loading" aria-busy="true">
        <Skeleton height="5.5rem" borderRadius="14px" class="mb-3" />
        <div class="ep-kpis"><Skeleton v-for="n in 5" :key="n" height="4.4rem" borderRadius="12px" /></div>
        <Skeleton height="1rem" borderRadius="8px" class="mt-3 mb-3" />
        <Skeleton height="9rem" borderRadius="12px" />
      </div>
      <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
      <template v-else-if="order">
        <!-- Respuesta rápida: lo que se le diría al cliente por teléfono. -->
        <section class="ep-hero" :class="heroClass">
          <span class="ep-hero-icon"><i :class="heroIcon" aria-hidden="true"></i></span>
          <div class="ep-hero-copy">
            <strong>{{ headline }}</strong>
            <span>{{ subline }}</span>
          </div>
          <div class="ep-hero-dates">
            <div><small>Fecha comprometida</small><strong>{{ day(order.committedDate) }}</strong></div>
            <div v-if="order.forecastFinish || order.forecastMissing">
              <small>Fin de fabricación</small>
              <strong v-if="order.forecastFinish">{{ day(order.forecastFinish) }}</strong>
              <strong v-else class="warn">Sin confirmar</strong>
            </div>
          </div>
        </section>

        <div v-if="order.atRisk" class="ep-risks">
          <Tag v-for="r in order.risks" :key="r" severity="danger" icon="pi pi-exclamation-triangle" :value="riskLabel[r]" />
        </div>
        <Message v-if="planNote" severity="warn" :closable="false" icon="pi pi-info-circle" class="ep-note">{{ planNote }}</Message>

        <!-- Cifras -->
        <section class="ep-kpis" aria-label="Cifras del pedido">
          <div class="ep-kpi"><span class="ep-kpi-icon base"><i class="pi pi-shopping-bag"></i></span><div><b>{{ qty(figures.ordered) }}</b><small>Pedidas</small></div></div>
          <div class="ep-kpi"><span class="ep-kpi-icon done"><i class="pi pi-check-circle"></i></span><div><b>{{ qty(figures.delivered) }}</b><small>Entregadas</small></div></div>
          <div class="ep-kpi ready"><span class="ep-kpi-icon ready"><i class="pi pi-box"></i></span><div><b>{{ qty(figures.available) }}</b><small>Disponibles ahora</small></div></div>
          <div class="ep-kpi"><span class="ep-kpi-icon held"><i class="pi pi-lock"></i></span><div><b>{{ qty(figures.retained) }}</b><small>Retenidas</small></div></div>
          <div v-if="figures.curing > 0" class="ep-kpi"><span class="ep-kpi-icon wait"><i class="pi pi-hourglass"></i></span><div><b>{{ qty(figures.curing) }}</b><small>En espera tras fabricarse</small></div></div>
          <div class="ep-kpi"><span class="ep-kpi-icon prod"><i class="pi pi-cog"></i></span><div><b>{{ qty(figures.production) }}</b><small>En fabricación</small></div></div>
          <div class="ep-kpi"><span class="ep-kpi-icon wait"><i class="pi pi-clock"></i></span><div><b>{{ qty(figures.waiting) }}</b><small>Pendientes de lanzar o material</small></div></div>
        </section>

        <!-- Barra de reparto -->
        <section v-if="figures.ordered > 0" class="ep-bar-wrap" aria-label="Reparto de lo pedido">
          <div class="ep-bar" role="img" :aria-label="barLabel">
            <span v-for="s in segments" :key="s.key" :class="s.key" :style="{ width: s.percent + '%' }" :title="`${s.label}: ${qty(s.value)}`"></span>
          </div>
          <ul class="ep-legend">
            <li v-for="s in segments" :key="s.key"><i :class="s.key"></i>{{ s.label }} <b>{{ qty(s.value) }}</b></li>
          </ul>
          <p class="ep-info"><span>Fabricadas para este pedido <b>{{ qty(figures.made) }}</b></span><span>Reservadas para él <b>{{ qty(figures.reserved) }}</b></span><small>Informativo, no se suma a las cifras de arriba. Lo fabricado no baja al entregarlo.</small></p>
        </section>

        <!-- Detalle por línea: fabricación, fases y series -->
        <h3 class="ep-title"><i class="pi pi-list" aria-hidden="true"></i> Detalle por línea</h3>
        <EstadoPedidoLinea v-for="line in order.lines" :key="line.lineId" :line="line" :figures="lineFigures(line)" />
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div class="ep-footer">
          <small v-if="copyStatus" role="status" class="ep-copy">{{ copyStatus }}</small>
          <Button label="Cerrar" severity="secondary" text @click="visible = false" />
          <Button v-if="order" label="Copiar resumen para el cliente" icon="pi pi-copy" outlined @click="copySummary" />
          <Button label="Actualizar" icon="pi pi-refresh" severity="secondary" outlined :loading="loading" @click="reload" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { backendUrl } from "@/services/backendUrl";
import { riskLabel, type TrackingOrder, type TrackingResult } from "@/services/Ventas/trackingTypes";
import { addFigures, customerSummary, day, lineFigures, orderSegments, qty } from "@/services/Ventas/trackingPresentation";
import EstadoPedidoLinea from "./EstadoPedidoLinea.vue";

/**
 * «¿Cómo está mi pedido?»: resumen de solo lectura de un pedido de venta (lo pedido, lo entregado, lo que se puede entregar ya, lo que está en
 * fabricación, fechas previstas y detalle por línea). Reutiliza el cálculo del Seguimiento y lo que ya calcula «Preparar albarán»; no cambia nada.
 */
const visible = ref(false);
const loading = ref(false);
const error = ref("");
const order = ref<TrackingOrder | null>(null);
const planNote = ref<string | null>(null);
const copyStatus = ref("");
let current: { orderId: number; entityId: number } | null = null;

async function open(orderId: number, entityId: number | null | undefined) {
  visible.value = true;
  current = entityId ? { orderId, entityId } : null;
  await reload();
}

async function reload() {
  order.value = null;
  error.value = "";
  copyStatus.value = "";
  if (!current) {
    error.value = "No se puede consultar el estado: el pedido no tiene cliente asignado.";
    return;
  }
  loading.value = true;
  try {
    // Con un solo pedido el Back añade las existencias de ahora, con la misma cuenta que «Preparar albarán».
    const tracking = await axios.get<TrackingResult>(backendUrl("/WebGetSalesOrderTracking"), { params: { entityId: current.entityId, orderId: current.orderId } });
    order.value = tracking.data.orders.find((o) => o.orderId === current!.orderId) ?? null;
    planNote.value = tracking.data.planAvailable ? null : tracking.data.planNote;
    if (!order.value) error.value = "No se ha encontrado el pedido en el seguimiento.";
  } catch {
    error.value = "No se pudo consultar el estado del pedido. Pulsa Actualizar para reintentar.";
  } finally {
    loading.value = false;
  }
}

const figures = computed(() => addFigures((order.value?.lines ?? []).map(lineFigures)));
const segments = computed(() => orderSegments(figures.value));
const barLabel = computed(() => segments.value.map((s) => `${s.label} ${qty(s.value)}`).join(", "));

const allDone = computed(() => !!order.value && figures.value.ordered > 0 && figures.value.delivered >= figures.value.ordered - 0.0001);
// Lo que el cliente quiere saber manda sobre el riesgo: si hay algo para recoger se ve en verde y el riesgo sale debajo como aviso.
const heroClass = computed(() => (allDone.value ? "done" : figures.value.available > 0 ? "ready" : order.value?.atRisk ? "risk" : "wait"));
const heroIcon = computed(() => (allDone.value ? "pi pi-check-circle" : figures.value.available > 0 ? "pi pi-box" : order.value?.atRisk ? "pi pi-exclamation-triangle" : "pi pi-clock"));
const headline = computed(() => {
  const f = figures.value;
  if (!order.value) return "";
  if (allDone.value) return "Pedido entregado por completo.";
  if (f.available > 0) return `Se pueden recoger ya ${qty(f.available)} de ${qty(f.ordered - f.delivered)} unidades pendientes.`;
  if (f.production > 0) return "Todavía no hay unidades listas para recoger.";
  return "Todavía no hay nada listo para entregar.";
});
const subline = computed(() => {
  const f = figures.value;
  const o = order.value;
  if (!o || allDone.value) return f.delivered > 0 ? `Entregadas ${qty(f.delivered)} de ${qty(f.ordered)}.` : "";
  const parts: string[] = [];
  if (f.delivered > 0) parts.push(`Ya se han entregado ${qty(f.delivered)}`);
  if (f.production > 0) parts.push(`${qty(f.production)} en fabricación`);
  if (f.retained > 0) parts.push(`${qty(f.retained)} ${f.retained === 1 ? "retenida" : "retenidas"}`);
  if (f.curing > 0) parts.push(`${qty(f.curing)} en espera tras fabricarse`);
  if (f.waiting > 0) parts.push(`${qty(f.waiting)} ${f.waiting === 1 ? "pendiente" : "pendientes"} de lanzar o de material`);
  const when = o.forecastFinish ? `Fin de fabricación previsto el ${day(o.forecastFinish)}.` : o.forecastMissing ? "El fin de fabricación aún no está confirmado." : "";
  return [parts.length ? parts.join(" · ") + "." : "", when].filter(Boolean).join(" ");
});

async function copySummary() {
  if (!order.value) return;
  try {
    await navigator.clipboard.writeText(customerSummary(order.value));
    copyStatus.value = "Resumen copiado.";
  } catch {
    copyStatus.value = "No se pudo copiar: abre el Seguimiento para seleccionar el texto.";
  }
}

defineExpose({ open });
</script>

<style scoped>
.ep-content { min-height: min(60vh, 560px); display: flex; flex-direction: column; gap: .9rem; }
.ep-loading .mb-3 { margin-bottom: .8rem; }
.ep-hero { display: flex; align-items: center; gap: 1.1rem; padding: 1.1rem 1.3rem; border: 1px solid #dfe9bd; border-left: 5px solid #9cc10a; border-radius: 14px; background: linear-gradient(90deg, #f6faea, #fff); box-shadow: 0 4px 14px rgba(120, 150, 10, .08); }
.ep-hero.ready { border-color: #bfe3c9; border-left-color: #16a34a; background: linear-gradient(90deg, #effaf2, #fff); }
.ep-hero.wait { border-color: #d6e4f7; border-left-color: #2563eb; background: linear-gradient(90deg, #f1f6fe, #fff); }
.ep-hero.risk { border-color: #f6d3d3; border-left-color: #dc2626; background: linear-gradient(90deg, #fef3f3, #fff); }
.ep-hero.done { border-color: #bfe3c9; border-left-color: #15803d; }
.ep-hero-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 3.2rem; height: 3.2rem; border-radius: 50%; background: #9cc10a; color: #fff; font-size: 1.4rem; }
.ep-hero.ready .ep-hero-icon, .ep-hero.done .ep-hero-icon { background: #16a34a; }
.ep-hero.wait .ep-hero-icon { background: #2563eb; }
.ep-hero.risk .ep-hero-icon { background: #dc2626; }
.ep-hero-copy { display: flex; flex-direction: column; gap: .2rem; min-width: 0; margin-right: auto; }
.ep-hero-copy strong { font-size: 1.15rem; color: #1f2937; }
.ep-hero-copy span { color: #5b6677; font-size: .9rem; line-height: 1.4; }
.ep-hero-dates { display: flex; gap: .8rem; flex: none; }
.ep-hero-dates > div { display: flex; flex-direction: column; padding: .5rem .9rem; border: 1px solid #e3e8d0; border-radius: 10px; background: #fff; text-align: center; }
.ep-hero-dates small { font-size: .7rem; color: #7a8594; }
.ep-hero-dates strong { font-size: 1rem; color: #2f3c0c; }
.ep-hero-dates strong.warn { color: #b45309; }
.ep-risks { display: flex; flex-wrap: wrap; gap: .4rem; }
.ep-note { margin: 0; }
.ep-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: .7rem; }
.ep-kpi { display: flex; align-items: center; gap: .7rem; padding: .75rem .9rem; border: 1px solid #e5e9ef; border-radius: 12px; background: #fff; }
.ep-kpi.ready { border-color: #bfe3c9; background: #f4fbf6; }
.ep-kpi b { display: block; font-size: 1.35rem; line-height: 1.1; color: #1f2937; font-variant-numeric: tabular-nums; }
.ep-kpi small { color: #6b7686; font-size: .74rem; line-height: 1.2; display: block; }
.ep-kpi-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 2.2rem; height: 2.2rem; border-radius: 10px; }
.ep-kpi-icon.base { background: #eef1f6; color: #475569; }
.ep-kpi-icon.done { background: #e6f4ea; color: #15803d; }
.ep-kpi-icon.ready { background: #dcf3e3; color: #16a34a; }
.ep-kpi-icon.prod { background: #e3edfd; color: #2563eb; }
.ep-kpi-icon.held { background: #fbe9e7; color: #b42318; }
.ep-kpi-icon.wait { background: #fdf0dc; color: #d97706; }
.ep-bar-wrap { display: flex; flex-direction: column; gap: .5rem; }
.ep-bar { display: flex; height: .9rem; overflow: hidden; border-radius: 999px; background: #eef1f4; }
.ep-bar span { display: block; height: 100%; }
.ep-bar .done, .ep-legend .done { background: #15803d; }
.ep-bar .ready, .ep-legend .ready { background: #4ade80; }
.ep-bar .prod, .ep-legend .prod { background: #3b82f6; }
.ep-bar .held, .ep-legend .held { background: #b42318; }
.ep-bar .curing, .ep-legend .curing { background: #b45309; }
.ep-bar .wait, .ep-legend .wait { background: #f59e0b; }
.ep-legend { display: flex; flex-wrap: wrap; gap: .4rem 1.1rem; margin: 0; padding: 0; list-style: none; font-size: .82rem; color: #4a5568; }
.ep-legend li { display: inline-flex; align-items: center; gap: .4rem; }
.ep-legend i { display: inline-block; width: .7rem; height: .7rem; border-radius: 50%; }
.ep-info { display: flex; flex-wrap: wrap; align-items: baseline; gap: .3rem 1.1rem; margin: 0; font-size: .82rem; color: #4a5568; }
.ep-info small { color: #6b7686; }
.ep-title { display: flex; align-items: center; gap: .5rem; margin: .4rem 0 0; font-size: 1rem; color: #3f5208; }
.ep-title i { color: #7d9e0b; }
.ep-footer { display: flex; align-items: center; justify-content: flex-end; gap: .5rem; flex-wrap: wrap; }
.ep-copy { margin-right: auto; color: #5f7d06; }
.dialog-footer { width: 100%; }
@media (max-width: 1000px) { .ep-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ep-hero { flex-wrap: wrap; } }
</style>
<style>
.estado-pedido-dialog.kiwik-dialog { max-height: 92vh; }
.estado-pedido-dialog.kiwik-dialog .p-dialog-content { overflow-y: auto !important; }
</style>
