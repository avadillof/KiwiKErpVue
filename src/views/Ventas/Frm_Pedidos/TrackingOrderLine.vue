<template>
  <section class="product-line" :aria-label="line.productName || line.productCode">
    <div class="line-header">
      <div class="product">
        <small>{{ line.productCode }}</small>
        <h3>{{ line.productName || "Artículo sin descripción" }}</h3>
        <span v-if="line.canceled > 0" class="muted"
          >{{ qty(line.canceled) }}
          {{ line.canceled === 1 ? "cancelada, ya descontada" : "canceladas, ya descontadas" }}</span
        >
      </div>
      <div v-if="line.service" class="service">
        <strong><i class="pi pi-wrench" aria-hidden="true"></i> {{ lineStatus(line) }}</strong>
        <span v-if="line.service.registered && line.service.note">{{ line.service.note }}</span>
        <span v-if="!line.service.registered && line.pending > 0" class="muted"
          >Falta confirmar si se ha realizado el servicio.</span
        >
      </div>
      <div v-else class="breakdown">
        <div v-if="line.pending > 0" class="pending">
          <strong>{{ qty(line.pending) }} por entregar</strong>
          <div class="buckets">
            <span v-for="s in line.states" :key="s.state" :class="s.state">
              <i :class="stateMeta[s.state].icon" aria-hidden="true"></i>
              <b>{{ qty(s.quantity) }}</b> {{ s.state === 'CURING' && heldByCertificate(line.curing) ? 'Retenido por certificados' : stateMeta[s.state].label
              }}<template v-if="s.state === 'CURING' && line.curing?.availableAt"> · desde {{ stamp(line.curing.availableAt) }}</template>
            </span>
          </div>
          <span v-if="line.curing && !line.curing.mandatory" class="muted"><i class="pi pi-hourglass" aria-hidden="true"></i> {{ line.curing.label }}</span>
        </div>
        <strong v-else class="completed"
          ><i class="pi pi-check-circle" aria-hidden="true"></i> {{ lineStatus(line) }}</strong
        >
        <span v-if="line.purchase?.note" class="muted">{{ line.purchase.note }}</span>
      </div>
      <div class="figures">
        <div>
          <small>Cantidad pedida</small><strong>{{ qty(line.ordered) }}</strong>
        </div>
        <div v-if="!line.service">
          <small>Entregada</small><strong>{{ qty(line.delivered) }}</strong>
          <div v-if="delivered.length === 1" class="delivered-id">
            <small>Serie entregada</small>
            <b><i class="pi pi-tag" aria-hidden="true"></i> {{ delivered[0].code }}</b>
            <small v-if="delivered[0].deliveryCode">Albarán {{ delivered[0].deliveryCode }}</small>
            <small v-if="delivered[0].orderId && orderCodes.has(delivered[0].orderId)">{{
              orderCodes.get(delivered[0].orderId)
            }}</small>
          </div>
        </div>
        <div v-else-if="line.delivered > 0">
          <small>En albaranes</small><strong>{{ qty(line.delivered) }}</strong>
        </div>
      </div>
      <div v-if="!onlyLine || line.forecast || (!line.service && line.pending > 0)" class="dates">
        <div v-if="!onlyLine">
          <small>Compromiso</small><strong>{{ day(line.committedDate) }}</strong>
        </div>
        <div v-if="line.forecast">
          <small>Fin previsto de fabricación</small>
          <strong :class="{ warn: line.forecast === 'LATE' }">{{
            line.plannedFinish ? stamp(line.plannedFinish) : "Sin previsión"
          }}</strong>
        </div>
        <span v-if="!line.service && line.pending > 0 && !line.dispatchScheduled" class="muted">
          <i class="pi pi-truck" aria-hidden="true"></i> Sin expedición programada
        </span>
      </div>
    </div>

    <div v-if="line.risks.length && (!onlyLine || line.risks.length > 1)" class="alerts">
      <Tag v-for="r in line.risks" :key="r" severity="danger" :value="riskLabel[r]" />
    </div>
    <p v-if="line.draftDeliveries.length" class="notice">
      <i class="pi pi-file-edit" aria-hidden="true"></i> Albaranes en borrador ({{
        line.draftDeliveryRows?.length
          ? line.draftDeliveryRows.map((d) => d.code + " · " + qty(d.quantity) + " uds.").join(", ")
          : line.draftDeliveries.join(", ")
      }}). Hasta que se confirmen no cuentan como entregas.
    </p>
    <p v-if="line.deliveredMismatch" class="notice warn">
      La línea indica {{ qty(line.deliveredStoredInLine) }} entregadas. Se muestran las
      {{ qty(line.delivered) }} de los albaranes confirmados.
    </p>

    <div v-if="manufacturing && manufacturing.orders.length" class="of-cards">
      <TrackingOfCard v-for="of in manufacturing.orders" :key="of.orderId" :of="of" :can-open="canOpen" @open="emit('open', $event)" />
    </div>
    <TrackingTimeline v-else :order="order" :line="line" />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Tag from "primevue/tag";
import TrackingOfCard from "./TrackingOfCard.vue";
import TrackingTimeline from "./TrackingTimeline.vue";
import { heldByCertificate } from "@/services/Ventas/trackingPresentation";
import { riskLabel, stateMeta, type TrackingLine, type TrackingOrder } from "@/services/Ventas/trackingTypes";
import {
  day,
  deliveredSerials,
  lineStatus,
  qty,
  stamp,
} from "@/services/Ventas/trackingPresentation";

const props = defineProps<{ order: TrackingOrder; line: TrackingLine; canOpen: boolean; search: string; onlyLine: boolean }>();
const emit = defineEmits<{ open: [orderId: number] }>();
const manufacturing = computed(() => props.line.manufacturing);
const orderCodes = computed(() => new Map(manufacturing.value?.orders.map((of) => [of.orderId, of.code])));
const delivered = computed(() => deliveredSerials(props.line));
</script>

<style scoped>
.product-line {
  padding: 1.15rem 1.25rem;
  overflow-wrap: anywhere;
}
.product-line + .product-line {
  border-top: 1px solid var(--trk-line);
}
.product-line h3,
.product-line h4,
.product-line p {
  margin: 0;
}
.line-header {
  display: grid;
  align-items: start;
  gap: 1rem;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.75fr) auto minmax(0, 1fr);
}
.product,
.service,
.breakdown,
.pending,
.dates,
.dates div,
.figures div {
  display: grid;
  gap: 0.35rem;
}
.product h3 {
  font-size: 1.1rem;
  line-height: 1.35;
}
.product small {
  font-weight: 650;
  color: var(--trk-green);
}
.figures {
  display: flex;
  align-items: flex-start;
  gap: 1.1rem;
  text-align: right;
}
.delivered-id {
  max-width: 15rem;
  text-align: left;
  border-radius: 0.5rem;
  padding: 0.5rem 0.7rem;
  background: #f3f8e9;
  color: var(--trk-green);
}
.delivered-id b {
  user-select: text;
  overflow-wrap: anywhere;
}
.figures strong {
  font-size: 1.15rem;
}
small,
.muted,
.notice {
  color: var(--trk-muted);
  font-size: 0.94rem;
  line-height: 1.4;
}
.notice,
.alerts {
  margin-top: 0.65rem;
}
.alerts,
.buckets,
.buckets span,
h4 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.buckets span {
  background: #f0f3f6;
  color: #38475b;
  padding: 0.35rem 0.55rem;
  border-radius: 0.4rem;
  gap: 0.35rem;
  font-size: 0.94rem;
}
.buckets .IN_PRODUCTION {
  background: #edf4ff;
  color: #1b4e96;
}
.buckets .PENDING_LAUNCH {
  background: #fff4df;
  color: #88450b;
}
.buckets .CURING {
  background: #fff3da;
  color: #764300;
}
.buckets .READY {
  background: #e8f7ed;
}
.completed,
.buckets .READY {
  color: #106338;
}
.warn {
  color: #b42318;
}
.production {
  margin-top: 0.9rem;
}
.phase-detail summary {
  cursor: pointer;
  color: var(--trk-green);
  font-weight: 650;
  margin-bottom: 0.6rem;
}
.phase-detail {
  display: grid;
  gap: 0.6rem;
}
h4 {
  font-size: 1rem;
  color: var(--trk-ink);
}
h4 i {
  color: var(--trk-green);
}
@media (max-width: 1050px) {
  .line-header {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
  }
  .figures {
    text-align: left;
  }
}
@media (max-width: 630px) {
  .line-header {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.65rem;
  }
  .product-line {
    padding: 0.9rem;
  }
}
.of-cards {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  margin-top: 0.9rem;
}
</style>
