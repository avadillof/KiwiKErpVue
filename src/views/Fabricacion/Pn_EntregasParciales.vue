<template>
  <section class="ep" aria-label="Entregas parciales">
    <header>
      <h3>Qué puedes entregar el {{ promiseDate(targetDate) }}</h3>
      <Tag :value="PARTIAL_STATUS[partial.status].label" :severity="PARTIAL_STATUS[partial.status].severity" />
    </header>

    <dl v-if="single" class="ep-sum">
      <div><dt>Solicitadas</dt><dd>{{ formatQuantity(single.asked) }}</dd><small>{{ origin(single) }}</small></div>
      <div :class="{ 'is-main': Number(single.deliverable) > 0 }"><dt>Entregables el {{ promiseDate(targetDate) }}</dt><dd>{{ formatQuantity(single.deliverable) }}</dd><small v-if="Number(single.deliverable) > 0">Con el margen incluido</small></div>
      <div><dt>Pendientes</dt><dd>{{ formatQuantity(single.pending) }}</dd><small v-if="Number(single.undated) > 0">{{ formatQuantity(single.undated) }} sin fecha</small></div>
      <div v-if="Number(single.pending) > 0"><dt>Próxima entrega viable</dt><dd :class="{ 'is-unknown': !single.next }">{{ single.next ? promiseDate(single.next) : "Sin fecha" }}</dd></div>
    </dl>
    <DataTable v-else :value="partial.lines" size="small" dataKey="line" class="mt-2" tableStyle="min-width: 40rem">
      <Column header="Artículo"><template #body="{ data }"><b>{{ data.productCode }}</b><small class="ep-sub">{{ origin(data) }}</small></template></Column>
      <Column header="Solicitadas" class="ep-num"><template #body="{ data }">{{ formatQuantity(data.asked) }}</template></Column>
      <Column header="Entregables" class="ep-num"><template #body="{ data }"><b>{{ formatQuantity(data.deliverable) }}</b></template></Column>
      <Column header="Pendientes" class="ep-num"><template #body="{ data }">{{ formatQuantity(data.pending) }}</template></Column>
      <Column header="Próxima entrega"><template #body="{ data }"><template v-if="Number(data.pending) > 0"><span :class="{ 'is-unknown': !data.next }">{{ data.next ? promiseDate(data.next) : "Sin fecha" }}</span></template><template v-else>—</template></template></Column>
      <Column header="Resultado"><template #body="{ data }"><Tag :value="PARTIAL_STATUS[data.status as PartialStatus].label" :severity="PARTIAL_STATUS[data.status as PartialStatus].severity" /></template></Column>
    </DataTable>

    <div v-if="retained.length" class="ep-held">
      <h4>Ya fabricado, pero retenido</h4>
      <ul>
        <li v-for="(r, i) in retained" :key="i">
          <Tag :value="RETAINED_TYPE[r.type]" :severity="r.type === 'SCRAP' ? 'danger' : 'warn'" />
          <span><b>{{ formatQuantity(r.quantity) }} {{ Number(r.quantity) === 1 ? "unidad" : "unidades" }}<template v-if="!single"> de {{ r.productCode }}</template>.</b> <span v-for="t in r.reasons" :key="t">{{ t }}. </span><small v-if="r.reserved" class="ep-sub">Reservado para otro pedido u orden.</small></span>
          <span class="ep-when"><b :class="{ 'is-unknown': !r.date }">{{ retainedDate(r).text }}</b><small v-if="retainedDate(r).note" class="ep-sub">{{ retainedDate(r).note }}</small></span>
        </li>
      </ul>
      <p v-for="l in releasable" :key="l.line"><template v-if="!single">{{ l.productCode }}: </template>mientras siga retenido no se cuenta para entregar, y el plan prevé fabricar {{ formatQuantity(l.make) }}. Si se libera, {{ rest(l) }}.</p>
    </div>

    <div v-if="limits.length" class="ep-limits">
      <h4>Por qué no más</h4>
      <ul><li v-for="(r, i) in limits" :key="i"><Tag :value="PARTIAL_REASON[r.type]" severity="secondary" /><span><b v-if="!single">{{ r.productCode }}: </b>{{ r.text }}</span></li></ul>
    </div>

    <h4>Entregas</h4>
    <DataTable :value="partial.deliveries" size="small" tableStyle="min-width: 46rem">
      <Column header="Fecha"><template #body="{ data }">
        <b :class="{ 'is-unknown': !data.date }">{{ data.source === "STOCK" ? "Ya disponible" : data.date ? promiseDate(data.date) : "Sin fecha" }}</b>
        <small v-if="data.finish" class="ep-sub">El taller acaba el {{ promiseDate(data.finish, true) }}</small>
      </template></Column>
      <Column v-if="!single" field="productCode" header="Artículo" />
      <Column header="Cantidad" class="ep-num"><template #body="{ data }">{{ formatQuantity(data.quantity) }}</template></Column>
      <Column header="Acumulado" class="ep-num"><template #body="{ data }">{{ formatQuantity(data.cumulative) }}</template></Column>
      <Column header="Origen"><template #body="{ data }">{{ data.source === "STOCK" ? "Stock" : "Fabricar" }}<small v-if="data.orders.length > 1" class="ep-sub">{{ data.orders.length }} órdenes: {{ data.orders.map(formatQuantity).join(" + ") }}</small></template></Column>
      <Column header="Depende de"><template #body="{ data }"><span v-for="c in data.conditions" :key="c" class="ep-cond">{{ c }}</span><span v-if="!data.conditions.length" class="ep-sub">Nada pendiente</span></template></Column>
    </DataTable>

    <p class="ep-foot">
      <template v-if="withStock">Las fechas de arriba cuentan con fabricar toda la cantidad, sin usar el stock. </template>
      <template v-if="!single">Los artículos se atienden en el orden en que los has puesto. </template>
      <template v-if="partial.affected.length">Con este reparto se retrasarían {{ partial.affected.join(", ") }}. </template>
      <template v-if="!partial.exact">No se han probado todas las cantidades: podría caber alguna unidad más. </template>
      Es una simulación: no crea pedidos, órdenes ni reservas.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Tag from "primevue/tag";
import { formatQuantity } from "@/services/Fabricacion/ordersApi";
import { PARTIAL_REASON, PARTIAL_STATUS, RETAINED_TYPE, partialOrigin as origin, promiseDate, retainedDate, type PartialLine, type PartialStatus, type PromisePartial } from "@/services/Fabricacion/promiseApi";

const props = defineProps<{ partial: PromisePartial; targetDate: string }>();
const single = computed(() => (props.partial.lines.length === 1 ? props.partial.lines[0]! : null));
const withStock = computed(() => props.partial.lines.some((l) => Number(l.stock) > 0));
const limits = computed(() => props.partial.lines.flatMap((l) => l.reasons.map((r) => ({ ...r, productCode: l.productCode }))));
/** Lo retenido es del artículo: si sale en dos líneas, se cuenta una vez. */
const retained = computed(() => props.partial.lines.filter((l, i, all) => all.findIndex((x) => x.productCode === l.productCode) === i).flatMap((l) => (l.retained ?? []).map((r) => ({ ...r, productCode: l.productCode }))));
const releasable = computed(() => props.partial.lines.filter((l) => Number(l.ifReleased) > 0));
const rest = (l: PartialLine) => { const left = Number(l.make) - Number(l.ifReleased); return left > 0 ? `bastaría con fabricar ${formatQuantity(left)}` : "no haría falta fabricar ninguna"; };
</script>

<style scoped>
.ep { margin: 0 0 1.1rem; padding: .85rem 1rem .8rem; border: 1px solid var(--p-content-border-color); border-radius: 8px; }
.ep header { display: flex; align-items: center; justify-content: space-between; gap: .75rem; }
.ep header > :last-child { flex-shrink: 0; }
.ep h3 { margin: 0; font-size: 1rem; font-weight: 650; }
.ep h4 { margin: .9rem 0 .35rem; font-size: .9rem; font-weight: 600; }
.ep-sum { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: .5rem 1.25rem; margin: .7rem 0 0; }
.ep-sum dt { font-size: .82rem; color: var(--p-text-muted-color); }
.ep-sum dd { margin: 0; font-size: 1.35rem; font-weight: 650; font-variant-numeric: tabular-nums; }
.ep-sum .is-main dd { color: var(--p-green-700); }
.ep-sum small, .ep-sub { display: block; font-size: .8rem; line-height: 1.4; color: var(--p-text-muted-color); }
.ep .is-unknown { color: #825308; }
.ep-limits ul, .ep-held ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .35rem; }
.ep-held li { grid-template-columns: 7.5rem minmax(0, 1fr) 14rem; }
.ep-held p { margin: .5rem 0 0; font-size: .85rem; line-height: 1.5; }
.ep-held p::first-letter { text-transform: uppercase; }
.ep-limits li { grid-template-columns: 7.5rem minmax(0, 1fr); }
.ep-limits li, .ep-held li { display: grid; align-items: start; gap: .7rem; font-size: .88rem; line-height: 1.5; }
.ep-limits li :deep(.p-tag), .ep-held li :deep(.p-tag) { justify-self: start; }
.ep-cond { display: block; line-height: 1.45; }
.ep :deep(.ep-num) { text-align: right; font-variant-numeric: tabular-nums; }
.ep :deep(.ep-num .p-datatable-column-header-content) { justify-content: flex-end; }
.ep-foot { margin: .7rem 0 0; font-size: .83rem; line-height: 1.45; color: var(--p-text-muted-color); }
@media (max-width: 760px) { .ep-limits li, .ep-held li { grid-template-columns: 1fr; gap: .15rem; } }
</style>
