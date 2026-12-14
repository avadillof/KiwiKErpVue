<template>
  <section v-if="summary?.available" class="ai-panel" aria-label="Qué conviene lanzar primero">
    <header class="ai-head">
      <span class="ai-icon" aria-hidden="true"><i class="pi pi-sparkles"></i></span>
      <div class="ai-title">
        <strong>Qué conviene lanzar primero</strong>
        <small>{{ summary.cards?.length ?? 0 }} primeras de {{ summary.open ?? 0 }} solicitudes abiertas, en el orden calculado por el sistema</small>
      </div>
      <Button :label="summary.text ? 'Volver a generar' : 'Explicarlo con IA'" icon="pi pi-sparkles" size="small" :outlined="!!summary.text" :loading="loading" @click="generate" />
    </header>

    <div v-if="summary.text" class="ai-text">
      <Tag v-if="summary.source === 'AI'" value="Redactado por la IA" severity="info" rounded />
      <Tag v-else value="Calculado por el sistema" severity="secondary" rounded />
      <p>{{ summary.text }}</p>
      <small v-if="summary.aiNote" class="ai-note">Aviso: {{ summary.aiNote }}.</small>
    </div>
    <small v-else-if="summary.failed" class="ai-note">No se pudo generar la explicación; las tarjetas siguen siendo válidas.</small>

    <ol class="cards">
      <li v-for="c in summary.cards" :key="c.pkid" class="card" :class="c.level.toLowerCase()">
        <div class="card-top">
          <span class="rank" aria-label="Posición">{{ c.rank }}</span>
          <Tag :value="LABEL[c.level]" :severity="SEVERITY[c.level]" rounded />
          <Tag v-if="c.status === 'PENDING'" value="Falta aprobarla" severity="warn" rounded />
          <span class="req-code">{{ c.code }}</span>
        </div>
        <div class="card-main">
          <strong>{{ c.productCode }}</strong>
          <small v-if="c.productDescription" class="desc">{{ c.productDescription }}</small>
        </div>
        <ul class="facts">
          <li><i class="pi pi-box" aria-hidden="true"></i><span><small>Cantidad</small><b>{{ formatQuantity(c.quantity) }} uds</b></span></li>
          <li><i class="pi pi-calendar" aria-hidden="true"></i><span><small>Se necesita para</small><b>{{ date(c.neededDate) }}</b></span></li>
          <li v-if="c.customers?.length"><i class="pi pi-user" aria-hidden="true"></i><span><small>Cliente</small><b>{{ c.customers.join(", ") }}</b></span></li>
          <li v-if="c.salesOrders?.length"><i class="pi pi-shopping-cart" aria-hidden="true"></i><span><small>Pedido</small><b>{{ c.salesOrders.map((o: any) => o.code).join(", ") }}</b></span></li>
          <li><i class="pi pi-stopwatch" aria-hidden="true"></i><span><small>Margen</small><b :class="{ neg: c.marginDays < 0 }">{{ margin(c.marginDays) }}</b><em v-if="c.leadDays != null">fabricar tarda {{ c.leadDays }} {{ c.leadDays === 1 ? "día" : "días" }}</em></span></li>
        </ul>
        <small class="why" :title="c.reasons.join('\n')">{{ c.reasons[0] }}</small>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { formatQuantity, ordGet } from "@/services/Fabricacion/ordersApi";

interface Card {
  rank: number; level: "LATE" | "NOW" | "SOON" | "LATER"; marginDays: number; leadDays: number | null; reasons: string[]; pkid: number; code: string; status: string
  productCode: string; productDescription?: string | null; quantity: number | string; neededDate: string | null
  customers?: string[]; salesOrders?: { code: string }[]
}
interface Summary { available: boolean; open?: number; cards?: Card[]; text?: string; source?: "AI" | "CALCULATED"; aiNote?: string | null; failed?: boolean }

const LABEL: Record<string, string> = { LATE: "Ya no llega", NOW: "Lanzar ya", SOON: "Pronto", LATER: "Sin prisa" };
const SEVERITY: Record<string, "danger" | "warn" | "info" | "secondary"> = { LATE: "danger", NOW: "warn", SOON: "info", LATER: "secondary" };
const date = (v: string | null) => (v ? v.substring(0, 10).split("-").reverse().join("/") : "—");
const margin = (d: number) => (d < 0 ? `Pasado en ${-d} ${d === -1 ? "día" : "días"}` : `${d} ${d === 1 ? "día" : "días"}`);

const summary = ref<Summary | null>(null);
const loading = ref(false);

// Sin IA activa (o sin solicitudes abiertas) el Back responde available=false y el panel no aparece. Un fallo de red tampoco debe mostrar nada.
// Cargar solo trae las tarjetas del motor; la IA no se llama hasta pulsar «Explicarlo con IA».
async function load() {
  try {
    const found = await ordGet<Summary>("/WebGetManufacturingRequestAiSummary");
    const keep = summary.value?.text ? { text: summary.value.text, source: summary.value.source, aiNote: summary.value.aiNote } : {};
    summary.value = found.available ? { ...found, ...keep } : null;
  } catch {
    summary.value = null;
  }
}
async function generate() {
  loading.value = true;
  try {
    summary.value = await ordGet<Summary>("/WebGetManufacturingRequestAiSummary", { generate: true });
  } catch {
    if (summary.value) summary.value = { ...summary.value, failed: true };
  } finally {
    loading.value = false;
  }
}
defineExpose({ load });
onMounted(load);
</script>

<style scoped>
.ai-panel { display: grid; gap: 12px; margin-top: 14px; padding: 14px 17px 17px; border: 1px solid #d8d3f3; border-left: 4px solid #7c6bd6; border-radius: 12px; background: linear-gradient(180deg, #faf9ff, #fff); }
.ai-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.ai-icon { display: grid; width: 38px; height: 38px; flex: 0 0 auto; place-items: center; border-radius: 11px; color: #fff; background: linear-gradient(135deg, #8d78dc, #6250ad); }
.ai-title { display: flex; flex-direction: column; flex: 1 1 260px; }
.ai-title strong { color: #243044; }
.ai-title small, .ai-note { color: #8a93a2; }
.ai-text { display: flex; align-items: flex-start; gap: 10px; padding: 10px 13px; border-radius: 10px; background: #f1eefc; }
.ai-text p { margin: 0; color: #344054; line-height: 1.45; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
.card { --tone: #94a3b8; display: grid; gap: 9px; align-content: start; padding: 12px 13px; border: 1px solid #e3e6ee; border-top: 4px solid var(--tone); border-radius: 11px; background: #fff; }
.card.late { --tone: #dc2626; }
.card.now { --tone: #f59e0b; }
.card.soon { --tone: #2563eb; }
.card-top { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.rank { display: grid; width: 26px; height: 26px; place-items: center; border-radius: 50%; color: #fff; background: var(--tone); font-weight: 800; font-size: 0.85rem; }
.req-code { margin-left: auto; color: #315f7d; background: #e8f5fb; padding: 3px 8px; border-radius: 6px; font-size: 0.76rem; font-weight: 800; }
.card-main { display: flex; flex-direction: column; min-width: 0; }
.card-main strong { font-size: 1.02rem; overflow-wrap: anywhere; }
.desc { color: #8a93a2; overflow-wrap: anywhere; }
.facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 10px; margin: 0; padding: 0; list-style: none; }
.facts li { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.facts i { margin-top: 2px; color: #7a9a1a; font-size: 0.85rem; }
.facts span { display: flex; flex-direction: column; min-width: 0; }
.facts small { color: #8a93a2; font-size: 0.74rem; }
.facts b { font-size: 0.9rem; overflow-wrap: anywhere; }
.facts b.neg { color: #b42318; }
.facts em { color: #8a93a2; font-size: 0.74rem; font-style: normal; }
.why { color: #5b6677; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
@media (max-width: 600px) { .facts { grid-template-columns: 1fr; } }
</style>
