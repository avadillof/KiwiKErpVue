<template>
  <div v-if="codes.length" class="pr-cell">
    <span v-if="prefix" class="pr-prefix"><i class="pi pi-cog" aria-hidden="true"></i> {{ prefix }}</span>
    <span v-for="code in codes" :key="code" class="pr-chip" tabindex="0" @mouseenter="show($event, code)" @mouseleave="hide" @focus="show($event, code)" @blur="hide">{{ code }}</span>
    <Popover ref="pop" class="pr-pop">
      <div v-if="loading" class="pr-state"><i class="pi pi-spin pi-spinner"></i> Cargando…</div>
      <div v-else-if="brief" class="pr-brief">
        <header>
          <strong>{{ brief.code }}</strong>
          <Tag :value="ORDER_STATUS_LABELS[brief.status] ?? brief.status" :severity="brief.status === 'CONFIRMED' ? 'info' : 'secondary'" />
        </header>
        <p class="pr-product"><b>{{ brief.productCode }}</b><span>{{ brief.productDescription }}</span></p>
        <dl>
          <div><dt>Cantidad</dt><dd>{{ formatQuantity(brief.quantity) }}</dd></div>
          <div><dt>Objetivo</dt><dd>{{ brief.targetDate ? day(brief.targetDate) : "Sin fecha" }}</dd></div>
        </dl>
        <div v-if="brief.sales?.length" class="pr-sales">
          <small>Para el pedido de venta</small>
          <span v-for="s in brief.sales" :key="s.orderCode"><i class="pi pi-shopping-cart" aria-hidden="true"></i><b>{{ s.orderCode }}</b>{{ s.customer ? " · " + s.customer : "" }}</span>
        </div>
        <small v-else class="pr-none">Sin pedido de venta asociado (OF para stock).</small>
      </div>
      <div v-else class="pr-state">No hay más datos de esta OF.</div>
    </Popover>
  </div>
  <span v-else class="pr-plain">{{ reference || "-" }}</span>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Popover from "primevue/popover";
import Tag from "primevue/tag";
import { formatQuantity, ordGet, ORDER_STATUS_LABELS } from "@/services/Fabricacion/ordersApi";
import { day } from "@/services/Ventas/trackingPresentation";

interface Brief { code: string; status: string; productCode: string; productDescription: string | null; quantity: number | string; targetDate: string | null; sales: { orderCode: string; customer: string | null }[] }

const props = defineProps<{ reference: string | null | undefined }>();

// «Fabricación: OF-000112, OF-000113» → una etiqueta por OF. Cualquier otra referencia se muestra tal cual.
const codes = computed(() => (/^\s*Fabricación:/i.test(props.reference ?? "") ? Array.from(new Set((props.reference ?? "").match(/OF-\d+/g) ?? [])) : []));
const prefix = computed(() => (codes.value.length ? "Fabricación" : ""));

const cache = new Map<string, Brief | null>();
const pop = ref<InstanceType<typeof Popover> | null>(null);
const brief = ref<Brief | null>(null);
const loading = ref(false);
let current = "";

async function show(event: Event, code: string) {
  current = code;
  brief.value = cache.get(code) ?? null;
  loading.value = !cache.has(code);
  pop.value?.show(event);
  if (cache.has(code)) return;
  try {
    // Una sola petición trae las OF de esta referencia; las siguientes salen de la caché.
    const data = await ordGet<{ orders: Brief[] }>("/WebGetManufacturingOrderBriefs?codes=" + encodeURIComponent(codes.value.join(",")));
    for (const c of codes.value) cache.set(c, data.orders?.find((o) => o.code === c) ?? null);
  } catch {
    cache.set(code, null);
  } finally {
    if (current === code) {
      brief.value = cache.get(code) ?? null;
      loading.value = false;
    }
  }
}
function hide() {
  pop.value?.hide();
}
</script>

<style scoped>
.pr-cell { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; }
.pr-prefix { display: inline-flex; align-items: center; gap: 0.3rem; color: var(--p-text-muted-color); font-size: 0.78rem; font-weight: 600; margin-right: 0.15rem; }
.pr-chip { display: inline-flex; align-items: center; padding: 0.12rem 0.55rem; border-radius: 999px; border: 1px solid #dbe6b8; background: #f1f5e4; color: #3f5208; font-size: 0.78rem; font-weight: 700; white-space: nowrap; cursor: default; }
.pr-chip:hover, .pr-chip:focus { background: #e6efc9; outline: none; }
.pr-plain { color: inherit; }
.pr-state { display: flex; align-items: center; gap: 0.5rem; padding: 0.3rem; color: var(--p-text-muted-color); }
.pr-brief { display: flex; flex-direction: column; gap: 0.55rem; min-width: 260px; max-width: 340px; }
.pr-brief header { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; }
.pr-product { margin: 0; display: flex; flex-direction: column; font-size: 0.86rem; }
.pr-product span { color: var(--p-text-muted-color); }
.pr-brief dl { margin: 0; display: flex; gap: 1.4rem; }
.pr-brief dt { font-size: 0.7rem; color: var(--p-text-muted-color); }
.pr-brief dd { margin: 0.1rem 0 0; font-weight: 700; }
.pr-sales { display: flex; flex-direction: column; gap: 0.25rem; padding-top: 0.5rem; border-top: 1px solid #e5e9dd; font-size: 0.84rem; }
.pr-sales small, .pr-none { color: var(--p-text-muted-color); font-size: 0.74rem; }
.pr-sales span { display: flex; align-items: center; gap: 0.4rem; }
.pr-sales i { color: #5a8a2c; }
</style>
