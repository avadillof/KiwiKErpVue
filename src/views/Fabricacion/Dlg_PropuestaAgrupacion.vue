<template>
  <Dialog v-model:visible="visible" modal header="Proponer agrupaciones" :style="{ width: 'min(1180px, 96vw)' }" :draggable="false" class="kiwik-dialog" @show="load">
    <div class="dlg-scroll">
    <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>
      Simulación: acerca OT compatibles (misma máquina, artículo, operación y revisión de ruta) para ahorrar preparación. <strong>No cambia el plan vigente ni guarda nada.</strong>
      Solo reordena OT sin iniciar y sin fijar; no cambia máquinas. Se descarta cualquier propuesta que retrase el fin previsto de un pedido de cliente
      (tolerancia {{ result?.toleranceMinutes ?? 0 }} min) o que haga incumplir la fecha objetivo de una OF interna. La recomendación compara alternativas contra el plan vigente; las que se combinan se simulan juntas, sin sumar ahorros sueltos. El ahorro es previsto hasta que el operario lo confirme al iniciar.
    </p></div>
    <div v-if="loading" class="grp-state"><i class="pi pi-spin pi-spinner"></i> Simulando…</div>
    <div v-else-if="error" class="grp-state grp-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
    <template v-else-if="result">
      <p v-if="result.alreadySavedMinutes" class="muted"><i class="pi pi-replay"></i> El plan vigente ya descuenta {{ result.alreadySavedMinutes }} min de preparación en OT consecutivas.</p>
      <article v-if="result.recommendation" class="grp-card grp-reco" :class="{ keep: result.recommendation.state === 'KEEP' }">
        <header>
          <i :class="result.recommendation.state === 'KEEP' ? 'pi pi-lock' : 'pi pi-star-fill'"></i>
          <strong>{{ result.recommendation.state === "KEEP" ? "Mantener el plan vigente" : "Recomendación" }}</strong>
          <Tag v-if="result.recommendation.alternative" severity="success" :value="`Ahorro neto previsto: −${result.recommendation.alternative.savedMinutes} min`" />
          <Tag v-if="result.recommendation.alternative?.combined" severity="info" value="Varias agrupaciones simuladas juntas" />
        </header>
        <template v-if="result.recommendation.alternative">
          <p class="grp-origin calc"><i class="pi pi-calculator"></i><span><strong>Calculado por el sistema (reglas, sin IA):</strong> orden, OT, minutos y fechas. Funciona igual aunque la IA no esté configurada.</span></p>
          <ul class="grp-involved">
            <li v-for="part in result.recommendation.alternative.parts" :key="`i${part.first.pkid}-${part.second.pkid}`">
              <strong>{{ part.first.code }}</strong> <small>{{ jobContextText(part.first) }}</small><br />
              <strong>{{ part.second.code }}</strong> <small>{{ jobContextText(part.second) }}</small>
            </li>
          </ul>
          <div v-for="part in result.recommendation.alternative.parts" :key="`${part.first.pkid}-${part.second.pkid}`" class="grp-orders">
            <div><span class="grp-label">{{ part.machine || machineName(part.machineId) }} · orden actual</span><ol><li v-for="j in part.before" :key="j.pkid" :class="{ hit: j.pkid === part.first.pkid || j.pkid === part.second.pkid }">{{ j.code }}</li></ol></div>
            <i class="pi pi-arrow-right"></i>
            <div><span class="grp-label">Orden propuesto</span><ol><li v-for="j in part.after" :key="j.pkid" :class="{ hit: j.pkid === part.first.pkid || j.pkid === part.second.pkid }">{{ j.code }}</li></ol></div>
          </div>
          <p class="grp-label">OT afectadas ({{ result.recommendation.alternative.affectedCount ?? result.recommendation.alternative.movedCount }}, cambian de horario, duración o preparación): {{ result.recommendation.alternative.moved.map((j) => j.code).join(", ") || "ninguna más" }}</p>
          <p v-if="result.recommendation.alternative.reordered" class="grp-label">OT reordenadas ({{ result.recommendation.alternative.reorderedCount }}, cambian de posición): {{ result.recommendation.alternative.reordered.map((j) => j.code).join(", ") || "ninguna" }}</p>
          <p class="grp-label">Ahorro de preparación: <strong>−{{ result.recommendation.alternative.savedMinutes }} min netos</strong>
            <template v-if="result.recommendation.alternative.pairSavedMinutes !== result.recommendation.alternative.savedMinutes"> ({{ result.recommendation.alternative.pairSavedMinutes }} de las parejas y el resto de otras fases)</template>.</p>
          <table v-if="result.recommendation.alternative.impacts.length" class="grp-table">
            <thead><tr><th>Pedido / OF</th><th>Fin previsto ahora</th><th>Fin previsto propuesto</th><th>Impacto</th></tr></thead>
            <tbody>
              <tr v-for="i in result.recommendation.alternative.impacts" :key="i.orderId">
                <td>{{ i.orderCode }} <Tag v-if="i.customer" severity="info" value="cliente" /></td>
                <td>{{ fmt(i.before) }}</td><td>{{ fmt(i.after) }}</td>
                <td :class="i.deltaMinutes > 0 ? 'late' : 'early'">{{ deliveryText(i) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="muted"><i class="pi pi-check"></i> No cambia la fecha prevista de ninguna OF.</p>
        </template>
        <div class="grp-origin" :class="result.recommendation.source === 'AI' ? 'ai' : 'calc'">
          <i :class="result.recommendation.source === 'AI' ? 'pi pi-sparkles' : 'pi pi-file'"></i>
          <span v-if="result.recommendation.source === 'AI'"><strong>Explicación redactada por la IA</strong> a partir de las cifras ya calculadas y validadas. La IA no calcula ni decide: solo explica.</span>
          <span v-else-if="result.recommendation.state === 'KEEP'"><strong>Texto automático del sistema.</strong> No usa IA.</span>
          <span v-else-if="!result.recommendation.aiNote || result.recommendation.aiNote === 'IA no configurada'"><strong>Texto automático del sistema (sin IA).</strong> La IA no está activada y no hace falta: la recomendación es la misma.</span>
          <span v-else><strong>Texto automático del sistema.</strong> La IA no ha podido explicarla ({{ result.recommendation.aiNote }}); la recomendación y las cifras no cambian.</span>
        </div>
        <p class="grp-sum">{{ result.recommendation.text }}</p>
        <small class="muted">Solo simulación: no se aplica ningún cambio ni se guarda nada.</small>
        <details v-if="result.conflicts?.length" class="grp-reject">
          <summary>{{ result.conflicts.length }} combinación(es) descartada(s)</summary>
          <p v-for="(c, n) in result.conflicts" :key="n" class="muted">{{ c.seconds.join(" + ") }}: {{ c.message }}</p>
        </details>
      </article>
      <div v-if="!result.proposals.length" class="grp-none"><i class="pi pi-ban"></i><span>{{ result.message }}</span></div>
      <article v-for="p in result.proposals" :key="`${p.first.pkid}-${p.second.pkid}`" class="grp-card">
        <header>
          <Tag severity="success" :value="`Neto del candidato: −${p.savedMinutes} min`" />
          <strong>{{ p.first.code }} + {{ p.second.code }}</strong>
          <small class="muted">Pareja: −{{ p.pairSavedMinutes }} min de preparación</small>
          <small class="muted">{{ machineName(p.machineId) }}</small>
        </header>
        <p class="grp-ctx-line"><strong>{{ p.first.code }}</strong> {{ jobContextText(p.first) }}<br /><strong>{{ p.second.code }}</strong> {{ jobContextText(p.second) }}</p>
        <p class="grp-sum">{{ proposalSummary(p) }}</p>
        <div class="grp-orders">
          <div><span class="grp-label">Orden ahora</span><ol><li v-for="j in p.before" :key="j.pkid" :class="{ hit: isPair(p, j) }">{{ j.code }}</li></ol></div>
          <i class="pi pi-arrow-right"></i>
          <div><span class="grp-label">Orden propuesto</span><ol><li v-for="j in p.after" :key="j.pkid" :class="{ hit: isPair(p, j) }">{{ j.code }}</li></ol></div>
        </div>
        <p class="grp-label">OT afectadas: {{ p.moved.map((j) => j.code).join(", ") || "ninguna más" }}</p>
        <table v-if="p.impacts.length" class="grp-table">
          <thead><tr><th>Pedido / OF</th><th>Fin previsto ahora</th><th>Fin previsto propuesto</th><th>Impacto</th></tr></thead>
          <tbody>
            <tr v-for="i in p.impacts" :key="i.orderId">
              <td>{{ i.orderCode }} <Tag v-if="i.customer" severity="info" value="cliente" /></td>
              <td>{{ fmt(i.before) }}</td><td>{{ fmt(i.after) }}</td>
              <td :class="i.deltaMinutes > 0 ? 'late' : 'early'">{{ deliveryText(i) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="muted"><i class="pi pi-check"></i> No cambia la fecha prevista de ninguna OF.</p>
        <p class="grp-label">Preparación efectiva de las OT implicadas: <strong>{{ p.setupBefore }} → {{ p.setupAfter }} min</strong> (solo ahorro previsto de la simulación; no incluye lo confirmado en taller).</p>
        <table class="grp-table">
          <thead><tr><th>OT</th><th>Máquina</th><th>OT anterior (ahora → propuesta)</th><th>Preparación</th><th>Duración</th><th>Motivo</th></tr></thead>
          <tbody>
            <tr v-for="c in p.setupChanges" :key="c.job.pkid">
              <td>{{ c.job.code }}<small class="grp-ctx">{{ jobContextText(c.job) }}</small></td><td>{{ machineName(c.machineId) }}</td>
              <td>{{ c.prevBefore?.code ?? "—" }} → {{ c.prevAfter?.code ?? "—" }}</td>
              <td :class="c.setupAfter > c.setupBefore ? 'late' : c.setupAfter < c.setupBefore ? 'early' : ''">{{ c.setupBefore }} → {{ c.setupAfter }} min</td>
              <td>{{ c.workBefore }} → {{ c.workAfter }} min</td>
              <td>{{ c.reason }}</td>
            </tr>
          </tbody>
        </table>
      </article>
      <details v-if="result.rejections.length" class="grp-rej" :open="!result.proposals.length">
        <summary>{{ result.rejections.length }} oportunidad(es) descartada(s) y por qué</summary>
        <ul>
          <li v-for="(r, i) in result.rejections" :key="i">
            <strong>{{ r.first.code }} / {{ r.second.code }}</strong> · {{ r.message }}
            <table v-if="r.setupChanges?.length" class="grp-table">
              <thead><tr><th>OT</th><th>Máquina</th><th>OT anterior (ahora → simulada)</th><th>Preparación</th><th>Duración</th><th>Motivo</th></tr></thead>
              <tbody>
                <tr v-for="c in r.setupChanges" :key="c.job.pkid">
                  <td>{{ c.job.code }}<small class="grp-ctx">{{ jobContextText(c.job) }}</small></td><td>{{ machineName(c.machineId) }}</td>
                  <td>{{ c.prevBefore?.code ?? "—" }} → {{ c.prevAfter?.code ?? "—" }}</td>
                  <td :class="c.setupAfter > c.setupBefore ? 'late' : c.setupAfter < c.setupBefore ? 'early' : ''">{{ c.setupBefore }} → {{ c.setupAfter }} min</td>
                  <td>{{ c.workBefore }} → {{ c.workAfter }} min</td>
                  <td>{{ c.reason }}</td>
                </tr>
              </tbody>
            </table>
          </li>
        </ul>
      </details>
    </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Volver a calcular" icon="pi pi-refresh" severity="secondary" text :loading="loading" @click="load" />
          <Button label="Cerrar" icon="pi pi-times" @click="visible = false" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Dialog from "primevue/dialog";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { deliveryText, jobContextText, proposalSummary, type GroupingJobRef, type GroupingProposal, type GroupingResult } from "@/services/Fabricacion/groupingTypes";

const props = defineProps<{ machineNames?: Record<number, string> }>();
const visible = defineModel<boolean>({ default: false });
const result = ref<GroupingResult | null>(null);
const loading = ref(false);
const error = ref("");

// Siempre se vuelve a calcular con los datos de ese momento; cerrar el diálogo no deja nada guardado.
async function load() {
  loading.value = true;
  error.value = "";
  try {
    result.value = await ordGet<GroupingResult>("/WebGetManufacturingGroupingProposals");
  } catch (e) {
    result.value = null;
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}
const machineName = (id: number) => props.machineNames?.[id] ?? `Máquina ${id}`;
const isPair = (p: GroupingProposal, j: GroupingJobRef) => j.pkid === p.first.pkid || j.pkid === p.second.pkid;
const fmt = (iso: string) => iso.replace("T", " ").slice(0, 16);
</script>

<style scoped>
.dlg-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; max-height: calc(100vh - 15rem); padding-right: .4rem; }
.grp-state { padding: 1rem; color: #64748b; }
.grp-error { color: #a12d2d; }
.grp-none { display: flex; gap: .6rem; align-items: flex-start; padding: .8rem; border-radius: 8px; background: #fff7e8; color: #7a4b00; margin: .5rem 0; }
.grp-card { border: 1px solid #dfe6cc; border-radius: 10px; padding: .8rem 1rem; margin: .7rem 0; background: #fbfdf6; }
.grp-reco { border-width: 2px; border-color: var(--p-primary-color, #1f9d55); }
.grp-reco.keep { border-width: 2px; border-color: var(--p-surface-300, #bbb); }
.grp-origin { display: flex; gap: .5rem; align-items: flex-start; font-size: .82rem; padding: .35rem .6rem; border-radius: 6px; margin: .5rem 0 .3rem; }
.grp-origin.calc { background: #eef3e0; color: #3c4a12; }
.grp-origin.ai { background: #e8eefb; color: #1f3a6e; }
.grp-ctx { display: block; font-size: .72rem; color: #5b6b7b; font-weight: normal; }
.grp-involved { list-style: none; margin: .5rem 0; padding: 0; font-size: .85rem; }
.grp-involved li { margin-bottom: .35rem; }
.grp-ctx-line { font-size: .82rem; color: #3d4b5a; margin: .3rem 0; }
.grp-card header { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
.grp-sum { margin: .5rem 0; }
.grp-orders { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; margin: .4rem 0; }
.grp-orders ol { margin: .2rem 0 0; padding-left: 1.2rem; }
.grp-orders li.hit { font-weight: 700; color: #3f5a12; }
.grp-label { font-size: .78rem; color: #64748b; display: block; }
.grp-table { width: 100%; border-collapse: collapse; margin-top: .5rem; font-size: .85rem; }
.grp-table th, .grp-table td { text-align: left; padding: .25rem .4rem; border-bottom: 1px solid #e8edd9; }
.late { color: #a12d2d; font-weight: 600; }
.early { color: #1d5c32; font-weight: 600; }
.grp-rej { margin-top: .8rem; }
.grp-rej li { margin: .3rem 0; }
</style>
