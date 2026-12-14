<template>
  <Dialog v-model:visible="visible" modal header="Replanificar taller" :style="{ width: 'min(1180px, 96vw)' }" :draggable="false" class="kiwik-dialog" @show="load">
    <div class="dlg-scroll">
    <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>
      Simulación de todo el trabajo pendiente del horizonte. <strong>No cambia el plan vigente ni guarda nada.</strong> No mueve OT iniciadas, pausadas ni fijadas a mano,
      respeta dependencias, máquinas activas y compatibles, operarios, turnos y festivos, y descarta cualquier plan que retrase un pedido de cliente respecto al vigente
      (salvo que rescate otros y siga cumpliendo su fecha comprometida). Para guardar la propuesta como plan vigente usa «Aplicar plan propuesto»: te pedirá confirmación y, si
      el taller ha cambiado, la rechazará completa. Poder aplicarla no depende de la IA.
    </p></div>
    <p v-if="result?.apply?.lastApplication" class="rp-last"><i class="pi pi-history"></i> Último plan aplicado: <strong>{{ result.apply.lastApplication.label }}</strong> por {{ result.apply.lastApplication.by }}{{ result.apply.lastApplication.at ? " el " + fmt(result.apply.lastApplication.at) : "" }}.</p>
    <div class="rp-horizon">
      <label for="rp-days">Horizonte</label>
      <Select id="rp-days" v-model="days" :options="horizons" optionLabel="label" optionValue="value" :disabled="loading" @change="load" />
    </div>
    <div v-if="loading" class="rp-state"><i class="pi pi-spin pi-spinner"></i> Simulando…</div>
    <div v-else-if="error" class="rp-state rp-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
    <template v-else-if="result">
      <article class="rp-card" :class="result.recommendation.state === 'RECOMMEND' ? 'rec' : 'keep'">
        <header>
          <i :class="result.recommendation.state === 'RECOMMEND' ? 'pi pi-star-fill' : 'pi pi-lock'"></i>
          <strong>{{ result.recommendation.state === "RECOMMEND" ? "Plan recomendado" : "Mantener el plan vigente" }}</strong>
          <Tag v-if="result.recommendation.state === 'RECOMMEND'" severity="info" :value="result.detail.label" />
          <Tag v-if="result.detail.setupSavedMinutes > 0" severity="success" :value="`Preparación: −${result.detail.setupSavedMinutes} min`" />
        </header>
        <p class="rp-origin calc"><i class="pi pi-calculator"></i><span><strong>Calculado y validado por el sistema (reglas, sin IA):</strong> OT, horarios, máquinas, pedidos y minutos. Funciona igual aunque la IA no esté configurada.</span></p>
        <div class="rp-counts">
          <span><b>{{ result.detail.affectedCount }}</b> OT afectadas <small>(cambia su horario, duración o máquina)</small></span>
          <span><b>{{ result.detail.reorderedCount }}</b> OT reordenadas <small>(cambian de posición en la secuencia)</small></span>
          <span><b>{{ result.detail.resourceChangedCount }}</b> con otra máquina</span>
          <span>Preparación prevista: <b>{{ result.detail.setupBefore }} → {{ result.detail.setupAfter }} min</b></span>
        </div>
        <div class="rp-origin" :class="result.recommendation.source === 'AI' ? 'ai' : 'calc'">
          <i :class="result.recommendation.source === 'AI' ? 'pi pi-sparkles' : 'pi pi-file'"></i>
          <span v-if="result.recommendation.source === 'AI'"><strong>Explicación redactada por la IA</strong> a partir de las cifras ya calculadas. La IA no calcula ni decide: solo explica.</span>
          <span v-else-if="!result.recommendation.aiNote || result.recommendation.aiNote === 'IA no configurada'"><strong>Texto automático del sistema (sin IA).</strong> La IA no está activada y no hace falta: el resultado es el mismo.</span>
          <span v-else><strong>Texto automático del sistema.</strong> La IA no ha podido explicarlo ({{ result.recommendation.aiNote }}); el resultado no cambia.</span>
        </div>
        <p class="rp-text">{{ result.recommendation.text }}</p>
      </article>

      <article v-if="result.decisions.length" class="rp-card warn">
        <header><i class="pi pi-exclamation-triangle"></i><strong>OT en curso que necesitan decisión del responsable</strong></header>
        <ul>
          <li v-for="d in result.decisions" :key="d.job.pkid">
            <strong>{{ d.job.code }}</strong> <small>{{ jobContextText(d.job) }}</small><br />
            {{ d.message }} <span v-if="d.machine">(Máquina: {{ d.machine }})</span>
            <small v-if="d.dependents.length"> Se replantean las OT pendientes que dependen de ella: {{ d.dependents.map((j) => j.code).join(", ") }}.</small>
          </li>
        </ul>
      </article>

      <article v-if="result.unavoidable.length" class="rp-card warn">
        <header><i class="pi pi-clock"></i><strong>Retrasos inevitables según las alternativas simuladas</strong><small class="muted">No son una mejora ni se aplican solos.</small></header>
        <ul>
          <li v-for="u in result.unavoidable" :key="u.orderId">
            <strong>{{ u.orderCode }}</strong>:
            <template v-if="u.finish">acaba {{ fmt(u.finish) }} y su fecha comprometida era {{ u.due ? fmt(u.due) : "—" }} ({{ u.lateMinutes }} min de retraso).</template>
            <template v-else>sin fecha prevista: hay trabajo que no se puede planificar.</template>
            {{ u.reason }}
            <template v-if="u.blockedJob"> Bloqueo: <strong>{{ u.blockedJob.code }}</strong> <small>{{ jobContextText(u.blockedJob) }}</small><span v-if="u.issue"> — {{ u.issue }}</span></template>
          </li>
        </ul>
      </article>

      <section v-if="result.detail.orders.length">
        <h4>Pedidos y OF: plan vigente frente a propuesta</h4>
        <table class="rp-table">
          <thead><tr><th>Pedido / OF</th><th>Fecha comprometida</th><th>Fin vigente</th><th>Fin propuesto</th><th>Resultado</th></tr></thead>
          <tbody>
            <tr v-for="o in result.detail.orders" :key="o.orderId">
              <td>{{ o.orderCode }} <Tag v-if="o.customer" severity="info" value="cliente" /></td>
              <td>{{ o.targetDate ?? "—" }}</td>
              <td>{{ o.before ? fmt(o.before) : "sin fecha" }}</td>
              <td>{{ o.after ? fmt(o.after) : "sin fecha" }}</td>
              <td :class="o.state === 'LOSES' || o.state === 'LATE_WORSE' || o.state === 'NO_DATE' ? 'late' : o.state === 'RECOVERS' || o.state === 'LATE_BETTER' ? 'early' : ''">
                {{ orderStateText[o.state] }}<small v-if="o.delayedWithinCommitment"> (acaba más tarde, dentro de su fecha comprometida)</small>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="result.detail.jobs.length">
        <h4>OT que cambian ({{ result.detail.jobs.length }})</h4>
        <table class="rp-table">
          <thead><tr><th>OT</th><th>Máquina vigente → propuesta</th><th>Inicio</th><th>Fin</th><th>Cambia</th></tr></thead>
          <tbody>
            <tr v-for="j in result.detail.jobs" :key="j.pkid">
              <td>{{ j.code }}<small class="rp-ctx">{{ jobContextText(j) }}</small></td>
              <td>{{ j.before.machine ?? "—" }} <template v-if="j.resourceChanged">→ <strong>{{ j.after.machine ?? "—" }}</strong></template></td>
              <td>{{ j.before.start ? fmt(j.before.start) : "—" }} → {{ j.after.start ? fmt(j.after.start) : "—" }}</td>
              <td>{{ j.before.end ? fmt(j.before.end) : "—" }} → {{ j.after.end ? fmt(j.after.end) : "—" }}</td>
              <td>
                <Tag v-if="j.timeChanged" severity="secondary" value="horario" />
                <Tag v-if="j.reordered" severity="warn" value="secuencia" />
                <Tag v-if="j.resourceChanged" severity="info" value="recurso" />
                <small v-if="j.after.issue" class="late"> Sin asignar: {{ j.after.issue }}</small>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <p v-else-if="result.recommendation.state !== 'RECOMMEND'" class="muted"><i class="pi pi-check"></i> El plan vigente no cambia.</p>

      <section v-if="result.detail.unassigned.length">
        <h4>OT sin asignar y motivo</h4>
        <ul class="rp-un">
          <li v-for="u in result.detail.unassigned" :key="u.pkid"><strong>{{ u.code }}</strong> <small>{{ jobContextText(u) }}</small> — {{ u.issue }}<Tag v-if="!u.root" severity="secondary" value="consecuencia" /></li>
        </ul>
      </section>

      <details class="rp-alts">
        <summary>Alternativas simuladas ({{ result.candidates.length }})</summary>
        <table class="rp-table">
          <thead><tr><th>Alternativa</th><th>Pedidos de cliente fuera de fecha</th><th>Preparación ahorrada</th><th>Afectadas</th><th>Reordenadas</th><th>Resultado</th></tr></thead>
          <tbody>
            <tr><td>Plan vigente</td><td>{{ result.baseline.customerLateOrders }}</td><td>{{ result.baseline.setupSavedMinutes }} min</td><td>—</td><td>—</td><td>Referencia</td></tr>
            <tr v-for="c in result.candidates" :key="c.code">
              <td>{{ c.label }}</td><td>{{ c.customerLateOrders }}</td><td>{{ c.setupSavedMinutes }} min</td><td>{{ c.affectedCount }}</td><td>{{ c.reorderedCount }}</td>
              <td><span v-if="c.valid">Válida</span><span v-else class="late">Descartada: {{ c.rejectMessage }}</span></td>
            </tr>
          </tbody>
        </table>
      </details>
    </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <small v-if="result && !loading && !canApply" class="rp-hint"><i class="pi pi-info-circle"></i> No se puede aplicar: {{ applyHint }}</small>
        <div>
          <Button label="Volver a calcular" icon="pi pi-refresh" severity="secondary" text :loading="loading" @click="load" />
          <Button label="Aplicar plan propuesto" icon="pi pi-check" severity="success" :disabled="!canApply" v-tooltip.top="applyHint" @click="confirmVisible = true" />
          <Button label="Cerrar" icon="pi pi-times" @click="visible = false" />
        </div>
      </div>
    </template>
  </Dialog>
  <ConfirmarAplicarPlan v-model="confirmVisible" :result="result" @applied="onApplied" @recalc="load" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Dialog from "primevue/dialog";
import Button from "primevue/button";
import Tag from "primevue/tag";
import Select from "primevue/select";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import ConfirmarAplicarPlan from "./Dlg_ConfirmarAplicarPlan.vue";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { jobContextText } from "@/services/Fabricacion/groupingTypes";
import { orderStateText, type ReplanResult } from "@/services/Fabricacion/replanTypes";

const visible = defineModel<boolean>({ default: false });
const emit = defineEmits<{ (e: "applied"): void }>();
const securityStore = useSecurityStore();
const confirmVisible = ref(false);
// Solo se puede aplicar una propuesta válida y distinta del plan vigente, y solo quien gestiona órdenes de fabricación.
const canOrders = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));
const canApply = computed(() => !loading.value && !!result.value && result.value.recommendation.state === "RECOMMEND" && result.value.apply?.applicable === true && canOrders.value);
const applyHint = computed(() => {
  if (!canOrders.value) return "No tienes permiso para gestionar órdenes de fabricación.";
  if (!result.value || result.value.recommendation.state !== "RECOMMEND") return "No hay una propuesta distinta del plan vigente.";
  return result.value.apply?.applicable ? "Guarda la propuesta como plan vigente (pide confirmación)." : result.value.apply?.reason ?? "La propuesta no se puede aplicar.";
});
function onApplied() {
  visible.value = false;
  emit("applied");
}
const result = ref<ReplanResult | null>(null);
const loading = ref(false);
const error = ref("");
const days = ref(30);
const horizons = [{ label: "7 días", value: 7 }, { label: "15 días", value: 15 }, { label: "30 días", value: 30 }, { label: "60 días", value: 60 }];

// Siempre se recalcula con los datos de ese momento; cerrar el diálogo no deja nada guardado.
async function load() {
  loading.value = true;
  error.value = "";
  try {
    result.value = await ordGet<ReplanResult>(`/WebGetManufacturingReplan?days=${days.value}`);
  } catch (e) {
    result.value = null;
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}
const fmt = (iso: string) => iso.replace("T", " ").slice(0, 16);
</script>

<style scoped>
.rp-hint { display: block; text-align: right; color: #92400e; margin: .5rem 0 0; }
.rp-last { color: #475569; font-size: .88rem; margin: 0 0 .6rem; }
.dlg-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; max-height: calc(100vh - 15rem); padding-right: .4rem; }
.rp-horizon { display: flex; align-items: center; gap: .6rem; margin: .4rem 0 .6rem; font-size: .85rem; color: #475569; }
.rp-state { padding: 1rem; color: #64748b; }
.rp-error { color: #a12d2d; }
.rp-card { border: 1px solid #dfe6cc; border-radius: 10px; padding: .8rem 1rem; margin: .7rem 0; background: #fbfdf6; }
.rp-card.rec { border: 2px solid var(--p-primary-color, #1f9d55); }
.rp-card.keep { border: 2px solid var(--p-surface-300, #bbb); }
.rp-card.warn { border-color: #e2b25a; background: #fff9ec; }
.rp-card header { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
.rp-card ul { margin: .4rem 0 0; padding-left: 1.1rem; }
.rp-card li { margin: .35rem 0; }
.rp-origin { display: flex; gap: .5rem; align-items: flex-start; font-size: .82rem; padding: .35rem .6rem; border-radius: 6px; margin: .5rem 0 .3rem; }
.rp-origin.calc { background: #eef3e0; color: #3c4a12; }
.rp-origin.ai { background: #e8eefb; color: #1f3a6e; }
.rp-counts { display: flex; gap: 1.2rem; flex-wrap: wrap; font-size: .88rem; margin: .4rem 0; }
.rp-counts small { color: #64748b; }
.rp-text { margin: .5rem 0 0; }
.rp-table { width: 100%; border-collapse: collapse; margin-top: .4rem; font-size: .85rem; }
.rp-table th, .rp-table td { text-align: left; padding: .25rem .4rem; border-bottom: 1px solid #e8edd9; vertical-align: top; }
.rp-ctx { display: block; font-size: .72rem; color: #5b6b7b; }
.rp-un { margin: .3rem 0; padding-left: 1.1rem; }
.rp-alts { margin-top: .8rem; }
.muted { color: #64748b; }
.late { color: #a12d2d; font-weight: 600; }
.early { color: #1d5c32; font-weight: 600; }
h4 { margin: .9rem 0 .2rem; font-size: .95rem; }
</style>
