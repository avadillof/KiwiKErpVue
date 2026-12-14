<template>
  <div class="trk">
    <section class="trk-filters card">
      <div class="trk-filter-main">
        <label for="trk-customer"><i class="pi pi-building"></i> Cliente</label>
        <Select inputId="trk-customer" v-model="entityId" :options="customers" optionLabel="label" optionValue="entityId" filter showClear
          placeholder="Selecciona un cliente" class="trk-customer" :loading="loadingCustomers" @change="load" />
        <Button icon="pi pi-refresh" severity="secondary" text rounded :disabled="!entityId" :loading="loading" aria-label="Actualizar" @click="load" />
      </div>
      <SelectButton v-model="situation" :options="situations" optionLabel="label" optionValue="value" :allowEmpty="false" />
    </section>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <div v-if="!entityId && !error" class="trk-empty"><i class="pi pi-users"></i><strong>Elige un cliente</strong>
      <span>Verás qué se le ha entregado, qué queda, qué lo bloquea y cuándo se prevé terminar.</span></div>

    <template v-else-if="data">
      <Message v-if="!data.planAvailable" severity="warn" :closable="false"><i class="pi pi-calendar-times"></i> Sin previsión de fabricación: {{ data.planNote }}</Message>
      <Message v-if="data.truncated" severity="info" :closable="false">Se muestran los {{ data.truncated }} pedidos más recientes.</Message>
      <div class="trk-kpis">
        <div class="kpi risk"><i class="pi pi-exclamation-triangle"></i><div><strong>{{ counts.risk }}</strong><span>En riesgo</span></div></div>
        <div class="kpi ready"><i class="pi pi-box"></i><div><strong>{{ counts.ready }}</strong><span>Con unidades listas</span></div></div>
        <div class="kpi done"><i class="pi pi-check-circle"></i><div><strong>{{ counts.delivered }}</strong><span>Entregados</span></div></div>
        <div class="kpi all"><i class="pi pi-list"></i><div><strong>{{ data.orders.length }}</strong><span>Pedidos</span></div></div>
      </div>
      <div class="trk-legend"><span v-for="(m, k) in stateMeta" :key="k"><i class="dot" :style="{ background: m.color }"></i>{{ m.label }}</span><span><i class="dot" style="background:#0f172a"></i>Entregado</span></div>

      <div v-if="!visibleOrders.length" class="trk-empty"><i class="pi pi-inbox"></i><strong>Sin pedidos en esta situación</strong></div>

      <article v-for="o in visibleOrders" :key="o.orderId" class="trk-order" :class="{ risk: o.atRisk }">
        <header class="trk-order-head" @click="toggleOrder(o.orderId)">
          <i :class="isOpen(o.orderId) ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"></i>
          <div class="trk-order-title"><strong>{{ o.code }}</strong><small v-if="o.reference">{{ o.reference }}</small></div>
          <div class="trk-order-tags">
            <Tag v-if="o.atRisk" severity="danger" icon="pi pi-exclamation-triangle" value="En riesgo" />
            <Tag v-if="o.hasReady" severity="success" icon="pi pi-box" :value="`${qty(o.ready)} listas`" />
            <Tag v-if="o.allDelivered" severity="contrast" icon="pi pi-check" value="Entregado" />
          </div>
          <div class="trk-order-dates">
            <span><small>Comprometida al cliente</small><b>{{ day(o.committedDate) }}</b></span>
            <span><small>Fin previsto fabricación</small><b>{{ o.forecastFinish ? day(o.forecastFinish) : o.forecastMissing ? 'Sin previsión' : '—' }}</b></span>
          </div>
          <div class="trk-order-bar"><SegBar :parts="orderParts(o)" /><small>{{ qty(o.delivered) }} de {{ qty(o.ordered) }} entregadas</small></div>
        </header>
        <div v-if="o.risks.length && isOpen(o.orderId)" class="trk-risks"><Tag v-for="r in o.risks" :key="r" severity="danger" :value="riskLabel[r]" /></div>

        <div v-if="isOpen(o.orderId)" class="trk-lines">
          <DataTable :value="o.lines" dataKey="lineId" v-model:expandedRows="expanded[o.orderId]" size="small" class="trk-table">
            <Column header="Artículo"><template #body="{ data: l }"><div class="art"><strong>{{ l.productCode }}</strong><small>{{ l.productName }}</small></div></template></Column>
            <Column header="Pedida" class="num"><template #body="{ data: l }">{{ qty(l.ordered) }}</template></Column>
            <Column header="Entregada" class="num"><template #body="{ data: l }"><b>{{ qty(l.delivered) }}</b></template></Column>
            <Column header="Pendiente" class="num"><template #body="{ data: l }">{{ qty(l.pending) }}</template></Column>
            <Column header="Situación de lo pendiente" style="min-width: 24rem">
              <template #body="{ data: l }">
                <SegBar :parts="lineParts(l)" />
                <div class="chips">
                  <span v-for="s in l.states" :key="s.state" class="chip" :style="{ borderColor: stateMeta[s.state as TrackingState].color, color: stateMeta[s.state as TrackingState].color }">
                    <i :class="stateMeta[s.state as TrackingState].icon"></i>{{ qty(s.quantity) }} · {{ stateMeta[s.state as TrackingState].label }}</span>
                  <span v-if="!l.states.length && l.pending <= 0" class="chip ok"><i class="pi pi-check"></i>Todo entregado</span>
                </div>
                <small v-if="l.service" class="note"><i class="pi pi-wrench"></i> {{ l.service.registered ? serviceText(l.service) : 'Sin estado de prestación registrado' }}</small>
                <small v-if="l.purchase" class="note"><i class="pi pi-info-circle"></i> {{ l.purchase.note }}</small>
                <small v-if="l.draftDeliveries.length" class="note"><i class="pi pi-file-edit"></i> Albarán en borrador ({{ l.draftDeliveries.join(', ') }}): aún no cuenta como entregado.</small>
                <small v-if="l.deliveredMismatch" class="note warn"><i class="pi pi-exclamation-circle"></i> La cantidad entregada guardada en la línea ({{ qty(l.deliveredStoredInLine) }}) no coincide con los albaranes confirmados ({{ qty(l.delivered) }}); se muestran los albaranes.</small>
              </template>
            </Column>
            <Column header="Fechas" style="min-width: 15rem">
              <template #body="{ data: l }">
                <div class="dates">
                  <span><small>Comprometida</small><b>{{ day(l.committedDate) }}</b></span>
                  <span v-if="l.forecast"><small>Fin fabricación</small><b :class="forecastClass(l.forecast)">{{ l.plannedFinish ? stamp(l.plannedFinish) : 'Sin previsión de fabricación' }}</b></span>
                  <span><small>Expedición</small><b class="muted">Sin expedición programada</b></span>
                </div>
                <small v-if="l.forecast === 'BEFORE_NOT_SCHEDULED'" class="note"><i class="pi pi-info-circle"></i> Fabricación acaba a tiempo, pero la entrega no está programada: no está garantizada.</small>
                <div v-if="l.risks.length" class="risk-tags"><Tag v-for="r in l.risks" :key="r" severity="danger" :value="riskLabel[r as TrackingRisk]" /></div>
              </template>
            </Column>
            <Column header="" style="width: 14rem">
              <template #body="{ data: l }"><Button v-if="l.manufacturing" :label="isLineOpen(o.orderId, l.lineId) ? 'Ocultar avance' : 'Ver avance de fabricación'" icon="pi pi-cog" size="small" text @click="toggleLine(o.orderId, l)" /></template>
            </Column>
            <template #expansion="{ data: l }">
              <div class="mfg">
                <div v-if="l.manufacturing.requestedNotLaunched > 0" class="mfg-note"><i class="pi pi-send"></i> {{ qty(l.manufacturing.requestedNotLaunched) }} en solicitudes de fabricación todavía sin convertir en OF.</div>
                <div v-if="!l.manufacturing.orders.length" class="mfg-note"><i class="pi pi-info-circle"></i> Esta línea no tiene OF vinculadas: pendiente de lanzar a fabricación.</div>
                <section v-for="of in l.manufacturing.orders" :key="of.orderId" class="of-card">
                  <header>
                    <strong>{{ of.code }}</strong><Tag :value="ofStatus(of.status)" severity="info" />
                    <span class="of-qty"><small>Asignada a esta línea</small><b>{{ qty(of.assignedQuantity) }}</b></span>
                    <span class="of-qty"><small>Terminada (OF)</small><b>{{ of.finishedQuantity === null ? '—' : qty(of.finishedQuantity) }}</b></span>
                    <span class="of-qty"><small>Fin previsto (plan vigente)</small><b :class="forecastClass(of.forecast)">{{ of.plannedFinish ? stamp(of.plannedFinish) : 'Sin previsión de fabricación' }}</b></span>
                    <Button v-if="canOpenOrder" label="Ver orden de fabricación" icon="pi pi-external-link" size="small" text @click="openOf(of.orderId)" />
                  </header>
                  <small v-if="of.forecastNote" class="note warn"><i class="pi pi-calendar-times"></i> {{ of.forecastNote }}</small>
                  <small v-if="of.sharedWithLines > 0" class="note"><i class="pi pi-share-alt"></i> Esta OF abastece también a {{ of.sharedWithLines }} línea(s) más: la cantidad terminada es de toda la OF y no se atribuye entera a esta línea.</small>
                  <div class="phase-chips">
                    <Tag severity="success" :value="`${of.phaseSummary.done} terminadas`" /><Tag severity="info" :value="`${of.phaseSummary.inProgress} en curso`" />
                    <Tag severity="warn" :value="`${of.phaseSummary.paused} pausadas`" /><Tag severity="danger" :value="`${of.phaseSummary.blocked} bloqueadas`" /><Tag severity="secondary" :value="`${of.phaseSummary.pending} pendientes`" />
                  </div>
                  <Timeline :value="of.phases" class="phase-timeline">
                    <template #marker="{ item }"><span class="pmark" :style="{ background: phaseMeta[item.state as PhaseState].color }"><i :class="phaseMeta[item.state as PhaseState].icon"></i></span></template>
                    <template #content="{ item }">
                      <div class="pitem">
                        <div class="ptop"><strong>{{ item.sequence }} · {{ item.operation }}</strong><Tag :severity="phaseMeta[item.state as PhaseState].severity as any" :value="phaseMeta[item.state as PhaseState].label" />
                          <small v-if="item.workCenter">{{ item.workCenter }}</small></div>
                        <div v-if="item.state === 'BLOCKED' || item.state === 'PAUSED'" class="preasons">
                          <div v-for="(r, i) in item.reasons" :key="i"><i class="pi pi-lock"></i> {{ r }} <em>(fase {{ item.sequence }} · {{ item.operation }})</em></div>
                        </div>
                        <small v-else-if="item.waitsForPreviousPhase" class="muted">Espera a que termine la fase anterior.</small>
                        <small v-if="item.plannedEnd && item.state !== 'DONE'" class="muted">Previsto: {{ stamp(item.plannedStart) }} → {{ stamp(item.plannedEnd) }}{{ item.machine ? ' · ' + item.machine : '' }}</small>
                        <small v-if="item.finishedAt" class="muted">Terminada: {{ stamp(item.finishedAt) }}</small>
                      </div>
                    </template>
                  </Timeline>
                </section>
                <small class="mfg-foot">Las cantidades fabricadas son informativas: lo pendiente ya las descuenta y no se suman otra vez al total.</small>
              </div>
            </template>
          </DataTable>
        </div>
      </article>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, onMounted, reactive, ref } from 'vue';
import axios from 'axios';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import Message from 'primevue/message';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import Tag from 'primevue/tag';
import Timeline from 'primevue/timeline';
import { backendUrl } from '@/services/backendUrl';
import { useSecurityStore } from '@/stores/securityStore';
import { PERM } from '@/services/Frm_Main/permissions';
import { phaseMeta, riskLabel, stateMeta } from '@/services/Ventas/trackingTypes';
import type { PhaseState, TrackingCustomer, TrackingLine, TrackingOrder, TrackingResult, TrackingRisk, TrackingState } from '@/services/Ventas/trackingTypes';

const router = useRouter();
const securityStore = useSecurityStore();
const canOpenOrder = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));

const customersRaw = ref<TrackingCustomer[]>([]);
const customers = computed(() => customersRaw.value.map(c => ({ ...c, label: `${c.name} (${c.openOrders} abiertos de ${c.orders})` })));
const entityId = ref<number | null>(null);
const data = ref<TrackingResult | null>(null);
const loading = ref(false);
const loadingCustomers = ref(false);
const error = ref('');
const situation = ref('ALL');
const situations = [{ label: 'Todos', value: 'ALL' }, { label: 'En riesgo', value: 'RISK' }, { label: 'Con unidades listas', value: 'READY' }, { label: 'Entregados', value: 'DELIVERED' }];
const open = reactive<Record<number, boolean>>({});
const expanded = reactive<Record<number, Record<number, boolean>>>({});

const qty = (v: number | null | undefined) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 }).format(Number(v ?? 0));
const day = (v: string | null) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('es-ES') : 'Sin fecha');
const stamp = (v: string | null) => (v ? new Date(v).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const forecastClass = (f: string) => (f === 'LATE' ? 'late' : f === 'NONE' ? 'muted' : 'okf');
const ofStatus = (s: string) => ({ DRAFT: 'Borrador', CONFIRMED: 'Confirmada', IN_PROGRESS: 'En curso', FINISHED: 'Terminada', CANCELLED: 'Cancelada' } as Record<string, string>)[s] ?? s;
const serviceText = (s: NonNullable<TrackingLine['service']>) => `Prestación registrada${s.performedAt ? ` el ${day(s.performedAt)}` : ''}${s.performedQuantity > 0 ? ` (${qty(s.performedQuantity)})` : ''}${s.note ? ` · ${s.note}` : ''}`;

const counts = computed(() => {
  const os = data.value?.orders ?? [];
  return { risk: os.filter(o => o.atRisk).length, ready: os.filter(o => o.hasReady).length, delivered: os.filter(o => o.allDelivered).length };
});
const visibleOrders = computed(() => {
  const os = data.value?.orders ?? [];
  if (situation.value === 'RISK') return os.filter(o => o.atRisk);
  if (situation.value === 'READY') return os.filter(o => o.hasReady);
  if (situation.value === 'DELIVERED') return os.filter(o => o.allDelivered);
  return os;
});

const isOpen = (id: number) => !!open[id];
const toggleOrder = (id: number) => { open[id] = !open[id]; };
const isLineOpen = (orderId: number, lineId: number) => !!expanded[orderId]?.[lineId];
const toggleLine = (orderId: number, l: TrackingLine) => {
  if (!expanded[orderId]) expanded[orderId] = {};
  expanded[orderId][l.lineId] = !expanded[orderId][l.lineId];
  if (!expanded[orderId][l.lineId]) delete expanded[orderId][l.lineId];
};
const openOf = (id: number) => { void router.push({ name: 'FabricacionOrdenes', query: { abrir: String(id) } }); };

const lineParts = (l: TrackingLine) => [{ color: '#0f172a', value: l.delivered, label: 'Entregado' }, ...l.states.map(s => ({ color: stateMeta[s.state as TrackingState].color, value: s.quantity, label: stateMeta[s.state as TrackingState].label }))];
const orderParts = (o: TrackingOrder) => {
  const sums: Record<string, number> = {};
  o.lines.forEach(l => l.states.forEach(s => { sums[s.state] = (sums[s.state] ?? 0) + Number(s.quantity); }));
  return [{ color: '#0f172a', value: o.delivered, label: 'Entregado' }, ...Object.keys(sums).map(k => ({ color: stateMeta[k as TrackingState].color, value: sums[k], label: stateMeta[k as TrackingState].label }))];
};

// Barra segmentada: cada tramo es una parte de la cantidad pedida (nunca se suman cantidades fabricadas).
const SegBar = defineComponent({
  props: { parts: { type: Array as () => { color: string; value: number; label: string }[], required: true } },
  setup(props) {
    return () => {
      const total = props.parts.reduce((a, p) => a + Number(p.value), 0) || 1;
      return h('div', { class: 'segbar' }, props.parts.filter(p => p.value > 0).map(p => h('span', { style: { width: `${(Number(p.value) / total) * 100}%`, background: p.color }, title: `${p.label}: ${qty(p.value)}` })));
    };
  }
});

const loadCustomers = async () => {
  loadingCustomers.value = true;
  try { customersRaw.value = (await axios.get<TrackingCustomer[]>(backendUrl('/WebGetSalesTrackingCustomers'))).data; }
  catch { error.value = 'No se pudo cargar la lista de clientes. Actualiza el backend e inténtalo de nuevo.'; }
  finally { loadingCustomers.value = false; }
};
const load = async () => {
  error.value = '';
  data.value = null;
  if (!entityId.value) return;
  loading.value = true;
  try {
    const res = await axios.get<TrackingResult>(backendUrl('/WebGetSalesOrderTracking'), { params: { entityId: entityId.value } });
    data.value = res.data;
    res.data.orders.forEach(o => { if (open[o.orderId] === undefined) open[o.orderId] = o.atRisk; if (!expanded[o.orderId]) expanded[o.orderId] = {}; });
  } catch (e: any) { error.value = typeof e?.response?.data === 'string' ? e.response.data : 'No se pudo cargar el seguimiento del cliente.'; }
  finally { loading.value = false; }
};
onMounted(loadCustomers);
</script>

<style scoped>
.trk { display: flex; flex-direction: column; gap: 1rem; }
.trk-filters { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; padding: 1rem 1.25rem; }
.trk-filter-main { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
.trk-filter-main label { font-weight: 600; color: var(--p-text-muted-color); }
.trk-customer { min-width: 22rem; }
.trk-empty { display: flex; flex-direction: column; align-items: center; gap: .4rem; padding: 3rem 1rem; color: var(--p-text-muted-color); text-align: center; }
.trk-empty i { font-size: 2.2rem; color: var(--kiwik-green, #84cc16); }
.trk-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: .75rem; }
.kpi { display: flex; align-items: center; gap: .8rem; padding: .9rem 1rem; border-radius: 12px; background: var(--p-content-background); border: 1px solid var(--p-content-border-color); }
.kpi > i { font-size: 1.5rem; }
.kpi strong { display: block; font-size: 1.5rem; line-height: 1; }
.kpi span { color: var(--p-text-muted-color); font-size: .85rem; }
.kpi.risk > i { color: #dc2626; } .kpi.ready > i { color: #16a34a; } .kpi.done > i { color: #0f172a; } .kpi.all > i { color: #2563eb; }
.trk-legend { display: flex; flex-wrap: wrap; gap: .4rem 1rem; font-size: .8rem; color: var(--p-text-muted-color); }
.dot { display: inline-block; width: .65rem; height: .65rem; border-radius: 50%; margin-right: .3rem; }
.trk-order { border: 1px solid var(--p-content-border-color); border-radius: 14px; background: var(--p-content-background); overflow: hidden; }
.trk-order.risk { border-left: 5px solid #dc2626; }
.trk-order-head { display: grid; grid-template-columns: auto minmax(9rem, 1fr) auto auto minmax(14rem, 1.2fr); align-items: center; gap: 1rem; padding: .9rem 1.1rem; cursor: pointer; }
.trk-order-title strong { display: block; font-size: 1.05rem; } .trk-order-title small { color: var(--p-text-muted-color); }
.trk-order-tags { display: flex; gap: .35rem; flex-wrap: wrap; }
.trk-order-dates { display: flex; gap: 1.2rem; }
.trk-order-dates span, .dates span { display: flex; flex-direction: column; }
.trk-order-dates small, .dates small { color: var(--p-text-muted-color); font-size: .72rem; }
.trk-order-bar small { color: var(--p-text-muted-color); font-size: .75rem; }
.trk-risks, .risk-tags { display: flex; gap: .4rem; flex-wrap: wrap; padding: 0 1.1rem .7rem; }
.risk-tags { padding: .4rem 0 0; }
.trk-lines { padding: 0 1rem 1rem; }
.segbar { display: flex; height: .7rem; border-radius: 999px; overflow: hidden; background: var(--p-surface-200, #e2e8f0); margin: .25rem 0; }
.segbar span { display: block; min-width: 3px; }
.chips { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .3rem; }
.chip { display: inline-flex; align-items: center; gap: .3rem; border: 1px solid; border-radius: 999px; padding: .12rem .6rem; font-size: .78rem; font-weight: 600; background: var(--p-content-background); }
.chip.ok { color: #16a34a; border-color: #16a34a; }
.art { display: flex; flex-direction: column; } .art small { color: var(--p-text-muted-color); }
.note { display: block; margin-top: .3rem; color: var(--p-text-muted-color); } .note.warn { color: #b45309; }
.dates { display: flex; flex-direction: column; gap: .3rem; }
.late { color: #dc2626; } .okf { color: #16a34a; } .muted { color: var(--p-text-muted-color); font-weight: 400; }
:deep(.num) { text-align: right; }
.mfg { display: flex; flex-direction: column; gap: .8rem; padding: .5rem .5rem .8rem; background: var(--p-surface-50, #f8fafc); border-radius: 10px; }
.mfg-note { color: var(--p-text-muted-color); } .mfg-foot { color: var(--p-text-muted-color); }
.of-card { border: 1px solid var(--p-content-border-color); background: var(--p-content-background); border-radius: 12px; padding: .8rem 1rem; }
.of-card header { display: flex; flex-wrap: wrap; align-items: center; gap: .8rem 1.4rem; }
.of-qty { display: flex; flex-direction: column; } .of-qty small { color: var(--p-text-muted-color); font-size: .72rem; }
.phase-chips { display: flex; gap: .35rem; flex-wrap: wrap; margin: .6rem 0; }
.pmark { display: inline-flex; align-items: center; justify-content: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; color: #fff; font-size: .75rem; }
.pitem { padding-bottom: .8rem; display: flex; flex-direction: column; gap: .2rem; }
.ptop { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.preasons { color: #b91c1c; font-size: .85rem; } .preasons em { color: var(--p-text-muted-color); font-style: normal; }
:deep(.phase-timeline .p-timeline-event-opposite) { display: none; }
:deep(.phase-timeline .p-timeline-event-content) { padding-left: .6rem; }
@media (max-width: 1100px) { .trk-order-head { grid-template-columns: auto 1fr; } .trk-customer { min-width: 14rem; } }
</style>
