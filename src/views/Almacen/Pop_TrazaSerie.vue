<template>
  <Popover ref="pop" class="trace-popover">
    <div class="trace">
      <div v-if="loading" class="trace-state"><i class="pi pi-spin pi-spinner"></i> Cargando trazabilidad…</div>
      <div v-else-if="error" class="trace-state trace-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
      <template v-else-if="trace">
        <header class="trace-head">
          <div>
            <strong>{{ trace.code }}</strong>
            <small>{{ trace.productCode }} · {{ trace.productName }}</small>
            <small v-if="trace.externalCode">Cód. externo {{ trace.externalCode }}<template v-if="trace.lotCode"> · Lote {{ trace.lotCode }}</template></small>
          </div>
          <div class="trace-head-actions">
            <Button icon="pi pi-print" text rounded size="small" severity="secondary" title="Imprimir etiqueta de esta serie" aria-label="Imprimir etiqueta de esta serie" @click="labelVisible = true" />
            <Tag :value="statusLabel(trace.status)" :severity="trace.laboratory ? 'info' : 'secondary'" :icon="trace.laboratory ? 'pi pi-truck' : undefined" />
          </div>
        </header>
        <button v-if="history.length" type="button" class="trace-back" @click="back()"><i class="pi pi-arrow-left"></i> Volver a {{ history[history.length - 1].code }}</button>

        <section>
          <h4><i class="pi pi-map-marker"></i> Dónde está</h4>
          <div v-if="trace.laboratory" class="trace-lab">
            <b>{{ trace.laboratory.laboratory }}</b>
            <span>Fuera desde el {{ new Date(trace.laboratory.since).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) }}, para «{{ trace.laboratory.control }}» de {{ trace.laboratory.order }}.</span>
            <span v-if="trace.laboratory.origin">Volverá a {{ trace.laboratory.origin }}.</span>
            <span v-else-if="trace.laboratory.unmoved">Almacén aún la sitúa en {{ trace.stock.map((s) => s.location).join(", ") }}, pero no se puede usar.</span>
          </div>
          <p v-else-if="!trace.stock.length" class="trace-none">Sin existencia: no está en ninguna ubicación (consumida o entregada).</p>
          <ul v-else class="trace-list">
            <li v-for="s in trace.stock" :key="s.warehouse + s.location"><b>{{ s.location }}</b> <span>{{ s.warehouse }}</span></li>
          </ul>
          <p v-for="r in trace.reservations" :key="r.createdAt + r.sourceCode" class="trace-reserved">
            <i class="pi pi-lock"></i> Reservada para <b>{{ r.sourceCode || r.sourceType }}</b><template v-if="r.order"> · fabricada por {{ r.order }}</template>
          </p>
        </section>

        <section>
          <h4><i class="pi pi-sitemap"></i> Genealogía</h4>
          <p v-if="trace.pendingOrder" class="trace-warn"><i class="pi pi-info-circle"></i> Consumida por {{ trace.pendingOrder }}; aún no consta en qué unidad terminó.</p>
          <template v-if="trace.usedIn.length">
            <div class="trace-sub">Se usó en</div>
            <ul class="trace-list">
              <li v-for="u in trace.usedIn" :key="u.id"><i class="pi pi-arrow-up"></i><a href="#" @click.prevent="go(u.id)">{{ u.code }}</a> <span>{{ u.productCode }} · OF {{ u.order }}</span><em v-if="u.status === 'LABORATORY'">En laboratorio</em></li>
            </ul>
          </template>
          <template v-if="flat.length">
            <div class="trace-sub">Está hecha con</div>
            <ul class="trace-list">
              <li v-for="c in flat" :key="c.id" :style="{ paddingLeft: c.level * 14 + 'px' }"><i class="pi pi-arrow-down"></i><a href="#" @click.prevent="go(c.id)">{{ c.code }}</a> <span>{{ c.productCode }} · OF {{ c.order }}</span><em v-if="c.status === 'LABORATORY'">En laboratorio</em></li>
            </ul>
          </template>
          <p v-if="!trace.usedIn.length && !flat.length && !trace.pendingOrder" class="trace-none">Sin componentes ni unidades madre registradas (compra, saldo inicial o anterior a la genealogía).</p>
        </section>

        <section>
          <h4><i class="pi pi-history"></i> Historial</h4>
          <p v-if="!trace.events.length" class="trace-none">Sin eventos registrados.</p>
          <ol v-else class="trace-events">
            <li v-for="(e, i) in trace.events" :key="i">
              <span class="trace-when">{{ when(e.at) }}</span>
              <span class="trace-what"><b>{{ eventLabel(e.type) }}</b>
                <template v-if="e.laboratory"> · {{ e.laboratory }}</template>
                <template v-if="e.from || e.to"> · {{ e.from || "—" }} → {{ e.to || "—" }}</template>
                <template v-if="e.referenceCode"> · {{ e.referenceCode }}</template></span>
            </li>
          </ol>
        </section>
      </template>
    </div>
  </Popover>
  <DlgEtiquetasSerie v-model:visible="labelVisible" :serials="trace ? [trace.code] : []" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import axios from "axios";
import Popover from "primevue/popover";
import Tag from "primevue/tag";
import Button from "primevue/button";
import DlgEtiquetasSerie from "../Frm_Products/Frm_Etiquetas/Dlg_EtiquetasSerie.vue";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";

interface TraceNode { id: number; code: string; status: string; productCode: string; productName: string; order: string; components?: TraceNode[] }
interface Trace {
  id: number; code: string; status: string; externalCode: string | null; productCode: string; productName: string; lotCode: string | null;
  laboratory: { laboratory: string; since: string; order: string; control: string; origin: string | null; unmoved: boolean } | null;
  stock: { warehouse: string; location: string; type: string; quantity: number }[];
  reservations: { sourceType: string; sourceCode: string | null; createdAt: string; order: string | null }[];
  events: { at: string; type: string; from: string | null; to: string | null; referenceType: string | null; referenceCode: string | null; laboratory: string | null }[];
  components: TraceNode[]; usedIn: TraceNode[]; pendingOrder: string | null;
}

const auth = useAuthStore();
const pop = ref<InstanceType<typeof Popover>>();
const labelVisible = ref(false);
const trace = ref<Trace | null>(null);
const loading = ref(false);
const error = ref("");
const history = ref<{ id: number; code: string }[]>([]);
const currentId = ref<number | null>(null);

const STATUS: Record<string, string> = {
  AVAILABLE: "Disponible", RESERVED: "Reservada", GENERATED: "Generada", RECEIVING: "En recepción", IN_PRODUCTION: "En producción",
  EXTERNAL: "Ubicación externa", LABORATORY: "En laboratorio", BLOCKED: "Bloqueada", CONSUMED: "Consumida", UNVERIFIED: "Sin verificar",
};
const EVENTS: Record<string, string> = {
  GENERATED: "Generada", RECONCILED: "Regularizada", OPENING: "Saldo inicial", PURCHASE_RECEIPT: "Recepción de compra", PRODUCTION_OUTPUT: "Entrada de fabricación",
  PRODUCTION_CONSUMPTION: "Consumida en fabricación", SALES_DELIVERY: "Entrega a cliente", TRANSFER: "Traslado", ISSUE: "Salida", RETURN: "Devolución",
  INSPECTION_OUT: "Sale a un laboratorio", INSPECTION_BACK: "Vuelve del laboratorio", ADJUSTMENT_IN: "Ajuste de entrada", ADJUSTMENT_OUT: "Ajuste de salida",
};
const statusLabel = (v: string) => STATUS[v] ?? v;
const eventLabel = (v: string) => EVENTS[v] ?? v;
const when = (v: string) => (v ? v.replace("T", " ").slice(0, 16) : "");

/** Árbol de componentes aplanado con sangría, para pintarlo como lista. */
const flat = computed(() => {
  const out: (TraceNode & { level: number })[] = [];
  const walk = (nodes: TraceNode[], level: number) => nodes.forEach((n) => { out.push({ ...n, level }); walk(n.components ?? [], level + 1); });
  walk(trace.value?.components ?? [], 0);
  return out;
});

async function load(id: number) {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await axios.get(backendUrl(`/WebGetWarehouseSerialTrace/${id}`), auth.portalRequestConfig());
    trace.value = data as Trace;
    currentId.value = id;
  } catch (e: any) {
    trace.value = null;
    error.value = typeof e?.response?.data === "string" ? e.response.data : "No se pudo cargar la trazabilidad de la serie.";
  } finally {
    loading.value = false;
  }
}

/** Abre (o cierra, si ya estaba abierto con esa serie) el panel de una serie. */
function toggle(event: Event, serialId: number) {
  if ((pop.value as any)?.visible && currentId.value === serialId && !history.value.length) {
    pop.value?.hide();
    return;
  }
  history.value = [];
  pop.value?.show(event);
  void load(serialId);
}

function go(id: number) {
  if (trace.value) history.value.push({ id: trace.value.id, code: trace.value.code });
  void load(id);
}
function back() {
  const previous = history.value.pop();
  if (previous) void load(previous.id);
}

defineExpose({ toggle });
</script>

<style scoped>
.trace-head-actions { display: flex; flex-shrink: 0; align-items: center; gap: 4px; white-space: nowrap; }
.trace { min-width: 340px; max-width: 460px; max-height: 70vh; overflow: auto; }
.trace-state { padding: 18px; color: #778192; display: flex; align-items: center; gap: 8px; }
.trace-error { color: #b23131; }
.trace-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.trace-head strong { display: block; font-size: 1.05rem; }
.trace-head small { display: block; color: #778192; }
.trace-back { margin: 6px 0 0; padding: 0; border: 0; background: none; color: #6d8a0a; cursor: pointer; font-size: 0.8rem; }
.trace section { margin-top: 12px; padding-top: 10px; border-top: 1px solid #edf1e1; }
.trace h4 { margin: 0 0 6px; font-size: 0.74rem; font-weight: 750; text-transform: uppercase; color: #8a93a2; }
.trace h4 i { margin-right: 6px; color: #9cc10a; }
.trace-sub { margin: 6px 0 2px; font-size: 0.78rem; font-weight: 700; color: #4a5568; }
.trace-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 3px; font-size: 0.86rem; }
.trace-list span { color: #8a93a2; font-size: 0.78rem; margin-left: 4px; }
.trace-list li i { margin-right: 6px; color: #9cc10a; font-size: 0.75rem; }
.trace-list a { color: #3c6e00; font-weight: 700; text-decoration: none; }
.trace-list a:hover { text-decoration: underline; }
.trace-lab { display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; background: #e3eefb; color: #1d4f8c; font-size: 0.82rem; line-height: 1.45; }
.trace-lab b { font-size: 0.92rem; }
.trace-list em { margin-left: 6px; color: #1d4f8c; font-size: 0.78rem; font-style: normal; font-weight: 700; }
.trace-none { margin: 0; color: #8a93a2; font-size: 0.82rem; }
.trace-warn { margin: 0 0 4px; padding: 6px 8px; border-radius: 8px; background: #fff7e8; color: #9a5b00; font-size: 0.8rem; }
.trace-reserved { margin: 6px 0 0; padding: 6px 8px; border-radius: 8px; background: #fff7e8; color: #9a5b00; font-size: 0.82rem; }
.trace-events { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; font-size: 0.82rem; }
.trace-events li { display: grid; grid-template-columns: 112px 1fr; gap: 8px; }
.trace-when { color: #8a93a2; font-variant-numeric: tabular-nums; }
</style>
