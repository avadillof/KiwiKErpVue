<template>
  <Popover ref="pop" :dismissable="false" :appendTo="appendTo" aria-label="Detalle de la pieza" @hide="onHide">
    <div v-if="box" ref="body" class="pc">
      <header class="pc-head">
        <span class="pc-photo"><img v-if="image" :src="image" alt="" @error="image = ''" /><i v-else class="pi pi-box" aria-hidden="true"></i></span>
        <div><strong>{{ box.code }}</strong><small>{{ box.description }}</small></div>
        <Button icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Cerrar" @click="hide" />
      </header>
      <p class="pc-where"><i class="pi pi-map-marker" aria-hidden="true"></i><b>{{ place?.code }}</b><span>{{ place?.name }}</span></p>

      <table class="pc-table">
        <thead><tr><th></th><th>Esta ubicación</th><th>Total de la pieza</th></tr></thead>
        <tbody>
          <tr><td><i class="pi pi-box" aria-hidden="true"></i>Físico</td><td>{{ num(box.physical) }}</td><td>{{ total("physical") }}</td></tr>
          <tr><td><i class="pi pi-lock" aria-hidden="true"></i>Reservado</td><td :class="{ warn: box.reserved > 0 }">{{ num(box.reserved) }}</td><td>{{ total("reserved") }}</td></tr>
          <tr v-if="box.reserved > 0" class="pc-reservations"><td colspan="3">
            <small v-if="reservations === null" class="pc-note"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Buscando a qué está reservado…</small>
            <ul v-else-if="reservations.length"><li v-for="r in reservations" :key="r.key"><b>{{ num(r.quantity) }}</b><span><strong>{{ r.title }}</strong><small v-if="r.customer">{{ r.customer }}</small></span></li></ul>
            <small v-else class="pc-note">{{ reservationsFailed ? "No se ha podido consultar a qué está reservado." : "Reserva sin pedido asociado." }}</small>
          </td></tr>
          <tr v-if="Number(box.retainedTotal) > 0"><td><i class="pi pi-verified" aria-hidden="true"></i>Retenido por certificados</td><td :class="{ warn: retained > 0 }">{{ num(retained) }}</td><td>{{ num(box.retainedTotal) }}</td></tr>
          <tr v-if="retained > 0" class="pc-reservations"><td colspan="3"><small class="pc-note">{{ box.retainedReason }}</small></td></tr>
          <tr class="strong"><td><i class="pi pi-check-circle" aria-hidden="true"></i>Disponible</td><td :class="available <= 0 ? 'empty' : box.reserved > 0 || retained > 0 ? 'warn' : 'ok'">{{ num(available) }}</td><td>{{ summary ? num(Math.max(0, summary.available - Number(box.retainedTotal || 0))) : "—" }}</td></tr>
          <template v-if="summary?.serialTracking">
            <tr><td><i class="pi pi-qrcode" aria-hidden="true"></i>Con número de serie</td><td>{{ here ? num(here.serialized) : "—" }}</td><td>{{ total("serialized") }}</td></tr>
            <tr v-if="Number(summary.pending) > 0"><td><i class="pi pi-exclamation-triangle" aria-hidden="true"></i>Pendiente de conciliar</td><td>{{ here ? num(here.pending) : "—" }}</td><td>{{ total("pending") }}</td></tr>
          </template>
        </tbody>
      </table>
      <p v-if="here?.lots.length" class="pc-lots"><span>{{ here.lots.length === 1 ? "Lote" : "Lotes" }}</span><Tag v-for="l in here.lots" :key="l.lot" :value="`${l.lot}: ${num(l.physical)}`" severity="secondary" /></p>

      <footer class="pc-foot">
        <Button v-if="places > 1" :label="`Está en ${places} ubicaciones`" icon="pi pi-map" size="small" text @click="emit('product')" />
        <Button label="Ver toda la ubicación" icon="pi pi-table" size="small" outlined @click="emit('place')" />
      </footer>
    </div>
  </Popover>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Popover from "primevue/popover";
import Tag from "primevue/tag";
import type { MapLocation, MapStock } from "@/libs/warehouse/warehousePlan";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";

/** Globo de una caja del plano: la pieza, cuánto hay aquí y en total, y a qué está reservada. Mismo contenido que el de Existencias. */
const props = defineProps<{ appendTo: string | HTMLElement; warehouse: string; /** En cuántas ubicaciones de este almacén está la pieza. */ places: number }>();
const emit = defineEmits<{ place: []; product: []; closed: [] }>();
type Amounts = { physical: number; reserved: number; available: number; serialized: number; pending: number };
type Summary = Amounts & { serialTracking: boolean; moreLocations?: boolean; locations?: (Amounts & { warehouse: string; location: string; lot: string | null })[] };
type Reservation = { key: string; title: string; customer: string; quantity: number };

const auth = useAuthStore();
const pop = ref<any>(null);
const body = ref<HTMLElement>();
const box = shallowRef<MapStock | null>(null);
const place = shallowRef<MapLocation | null>(null);
const summary = shallowRef<Summary | null>(null);
const reservations = shallowRef<Reservation[] | null>(null);
const reservationsFailed = ref(false);
const image = ref("");
const num = (v: number | string | null | undefined) => Number(v || 0).toLocaleString("es-ES", { maximumFractionDigits: 6 });
const total = (key: keyof Amounts) => (summary.value ? num(summary.value[key]) : "—");
const retained = computed(() => Number(box.value?.retained || 0));
const available = computed(() => { const free = box.value ? box.value.physical - box.value.reserved : 0; return retained.value > 0 ? Math.max(0, free - retained.value) : free; });
/** Lo de esta ubicación, sumando sus lotes. El resumen trae hasta 20 ubicaciones: si falta alguna, no se da un dato a medias. */
const here = computed(() => {
  const s = summary.value, rows = (s?.locations ?? []).filter((l) => l.location === place.value?.code && props.warehouse.endsWith(l.warehouse));
  if (!rows.length || s?.moreLocations) return null;
  const sum = (key: keyof Amounts) => rows.reduce((n, r) => n + Number(r[key] || 0), 0);
  return { serialized: sum("serialized"), pending: sum("pending"), lots: rows.filter((r) => r.lot).map((r) => ({ lot: r.lot!, physical: r.physical })) };
});

let turn = 0;
/** Lo que ya sabe el plano sale al momento; el total, las reservas y la foto llegan después. Si algo falla, el resto se ve igual. */
async function show(target: HTMLElement, s: MapStock, at: MapLocation | null) {
  const mine = ++turn, config = auth.portalRequestConfig();
  box.value = s;
  place.value = at;
  summary.value = null;
  reservations.value = null;
  reservationsFailed.value = false;
  image.value = "";
  pop.value?.show({ currentTarget: target }, target);
  await nextTick();
  if (body.value) pop.value?.alignOverlay();
  axios.get(backendUrl("/WebGetProductsStockSummary"), { ...config, params: { ids: s.productId } }).then(({ data }) => { if (mine === turn) summary.value = data?.[String(s.productId)] ?? null; }).catch(() => undefined);
  axios.get(backendUrl(`/WebGetProduct/${s.productId}`), config).then(({ data }) => { if (mine === turn) image.value = data?.image || ""; }).catch(() => undefined);
  if (!(s.reserved > 0)) return;
  try {
    const { data } = await axios.get(backendUrl("/WebGetWarehouseStockReservations"), { ...config, params: { productId: s.productId, locationId: s.locationId, allLots: true } });
    if (mine === turn) reservations.value = grouped(data?.reservations ?? []);
  } catch {
    if (mine === turn) { reservationsFailed.value = true; reservations.value = []; }
  }
}
/** Una línea por pedido u orden, aunque haya una reserva por número de serie. */
function grouped(list: any[]): Reservation[] {
  const groups = new Map<string, Reservation>();
  for (const r of list) {
    const title = r.orderCode ? `Pedido ${r.orderCode}` : r.manufacturingCode ? `Orden ${r.manufacturingCode}` : r.sourceCode || "Reserva manual", key = `${title}|${r.customer ?? ""}`;
    const g = groups.get(key) ?? { key, title, customer: r.customer ?? "", quantity: 0 };
    g.quantity += Number(r.quantity) || 0;
    groups.set(key, g);
  }
  return [...groups.values()];
}
function hide() { pop.value?.hide(); }
function onHide() { turn++; emit("closed"); }
defineExpose({ show, hide });

// Se cierra al pulsar fuera. El plano queda aparte: allí, pulsar otra caja cambia el globo en vez de cerrarlo.
const outside = (e: PointerEvent) => {
  const to = e.target as HTMLElement;
  if (body.value && !(to instanceof HTMLCanvasElement) && !to.closest(".p-popover")) hide();
};
onMounted(() => document.addEventListener("pointerdown", outside));
onBeforeUnmount(() => document.removeEventListener("pointerdown", outside));
</script>

<style scoped>
.pc { width: min(400px, calc(100vw - 3rem)); max-height: calc(100dvh - 6rem); overflow-y: auto; font-variant-numeric: tabular-nums; }
.pc-head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; gap: 0.75rem; }
.pc-head strong { display: block; font-size: 1rem; overflow-wrap: anywhere; }
.pc-head small { color: var(--p-text-muted-color); }
.pc-photo { display: grid; place-items: center; width: 3.25rem; height: 3.25rem; overflow: hidden; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-primary-50); }
.pc-photo img { width: 100%; height: 100%; background: #fff; object-fit: contain; }
.pc-photo i { color: var(--p-primary-700); font-size: 1.35rem; }
.pc-where { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.45rem; margin: 0.6rem 0 0.7rem; font-size: 0.86rem; }
.pc-where b { color: var(--p-primary-800); }
.pc-where i { color: var(--p-primary-700); font-size: 0.85rem; }
.pc-where span { color: var(--p-text-muted-color); }
.pc-table { width: 100%; border-collapse: collapse; }
.pc-table th { padding: 0.25rem 0.5rem; color: var(--p-text-muted-color); font-size: 0.76rem; font-weight: 600; text-align: right; }
.pc-table td { padding: 0.45rem 0.5rem; border-top: 1px solid var(--p-content-border-color); font-size: 0.88rem; text-align: right; }
.pc-table td:first-child { text-align: left; }
.pc-table td > i { margin-right: 0.4rem; color: var(--p-primary-color); }
.pc-table .strong td { font-weight: 700; }
.pc-table .warn { color: var(--p-orange-700); font-weight: 700; }
.pc-table .ok { color: var(--p-green-700); }
.pc-table .empty { color: var(--p-red-700); }
.pc-table .pc-reservations td { padding-top: 0; border-top: 0; }
.pc-reservations ul { display: grid; gap: 0.3rem; max-height: 11rem; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.pc-reservations li { display: flex; align-items: center; gap: 0.6rem; padding: 0.4rem 0.6rem; border: 1px solid var(--p-orange-200); border-radius: 8px; background: var(--p-orange-50); }
.pc-reservations li > b { min-width: 1.8rem; color: var(--p-orange-700); text-align: center; }
.pc-reservations span { display: grid; min-width: 0; overflow-wrap: anywhere; }
.pc-reservations small, .pc-note { color: var(--p-text-muted-color); }
.pc-lots { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; margin: 0.6rem 0 0; font-size: 0.86rem; }
.pc-foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; margin-top: 0.7rem; padding-top: 0.7rem; border-top: 1px solid var(--p-primary-color); }
</style>
