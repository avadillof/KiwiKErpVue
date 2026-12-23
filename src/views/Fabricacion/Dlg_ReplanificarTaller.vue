<template>
  <Dialog v-model:visible="visible" modal header="Replanificar taller" :style="{ width: 'min(1180px, 96vw)' }"
    :draggable="false" class="kiwik-dialog replan-dialog" @show="resetPreview" @hide="resetPreview">
    <div class="dlg-scroll">
    <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>
      Elige el horizonte y calcula una propuesta sobre el trabajo pendiente. El Secuenciador sigue mostrando el plan vigente hasta que confirmes la aplicación.
    </p></div>
    <p v-if="result?.apply?.lastApplication" class="rp-last"><i class="pi pi-history"></i> Último plan aplicado: <strong>{{ result.apply.lastApplication.label }}</strong> por {{ result.apply.lastApplication.by }}{{ result.apply.lastApplication.at ? " el " + fmt(result.apply.lastApplication.at) : "" }}.</p>
    <div class="rp-horizon">
      <label for="rp-days">Horizonte</label>
      <Select id="rp-days" v-model="days" :options="horizons" optionLabel="label" optionValue="value" :disabled="loading" @change="resetPreview" />
      <Button :label="result ? 'Recalcular propuesta' : 'Calcular propuesta'" icon="pi pi-calculator" size="small"
        severity="secondary" outlined :loading="loading" @click="load" />
    </div>
    <label class="rp-optimize" for="rp-optimize">
      <Checkbox v-model="optimizeResources" inputId="rp-optimize" binary :disabled="loading" @update:modelValue="resetPreview" />
      <span><strong>Optimizar carga de operarios y máquinas</strong>
        <small>Prueba otros equipos en OT sin iniciar, aunque tengan recursos fijados.</small></span>
    </label>
    <div v-if="loading" class="rp-state"><i class="pi pi-spin pi-spinner"></i> Simulando…</div>
    <div v-else-if="error" class="rp-state rp-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
    <p v-else-if="!result" class="rp-state">La propuesta respetará las dependencias, los turnos y las fases ya iniciadas o fijadas.</p>
    <template v-else-if="result">
      <article class="rp-card" :class="result.recommendation.state === 'RECOMMEND' ? 'rec' : 'keep'">
        <header>
          <i :class="result.recommendation.state === 'RECOMMEND' ? 'pi pi-star-fill' : 'pi pi-lock'"></i>
          <strong>{{ result.recommendation.state === "RECOMMEND" ? "Propuesta pendiente de aplicar" : "Mantener el plan vigente" }}</strong>
          <Tag v-if="result.recommendation.state === 'RECOMMEND'" severity="info" :value="result.detail.label" />
          <Tag v-if="result.detail.setupSavedMinutes > 0" severity="success" :value="`Preparación: −${result.detail.setupSavedMinutes} min`" />
        </header>
        <div class="rp-counts">
          <span><b>{{ result.detail.affectedCount }}</b> OT afectadas <small>(cambia su horario, duración o máquina)</small></span>
          <span><b>{{ result.detail.reorderedCount }}</b> OT reordenadas <small>(cambian de posición en la secuencia)</small></span>
          <span><b>{{ result.detail.resourceChangedCount }}</b> con otra máquina</span>
          <span v-if="result.optimizeResources"><b>{{ result.detail.reassignedCount }}</b> reasignaciones al aplicar</span>
          <span>Preparación prevista: <b>{{ result.detail.setupBefore }} → {{ result.detail.setupAfter }} min</b></span>
        </div>
        <p v-if="result.resourceReason" class="rp-text">{{ result.resourceReason }}</p>
        <details class="rp-alts">
          <summary>{{ result.recommendation.source === "AI" ? "Explicación de la propuesta · Redactada con IA" : "Explicación de la propuesta" }}</summary>
          <p class="rp-text">{{ result.recommendation.text }}</p>
        </details>
      </article>
      <details v-if="result.detail.crewLoad?.length" class="rp-alts" open>
        <summary>Carga prevista por operario</summary>
        <table class="rp-table">
          <thead><tr><th>Operario</th><th>Plan vigente</th><th>Propuesta</th></tr></thead>
          <tbody><tr v-for="row in result.detail.crewLoad" :key="row.id">
            <td>{{ row.operator }}</td><td>{{ row.jobsBefore }} OT · {{ row.minutesBefore }} min</td>
            <td>{{ row.jobsAfter }} OT · {{ row.minutesAfter }} min</td>
          </tr></tbody>
        </table>
      </details>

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

      <details v-if="result.detail.orders.length" class="rp-alts" open>
        <summary>Pedidos y OF · Vigente frente a propuesta ({{ result.detail.orders.length }})</summary>
        <table class="rp-table">
          <thead><tr><th>Pedido / OF</th><th>Fecha comprometida</th><th>Fin vigente</th><th>Fin propuesto</th><th>Diferencia</th><th>Resultado</th></tr></thead>
          <tbody>
            <tr v-for="o in result.detail.orders" :key="o.orderId">
              <td>{{ o.orderCode }} <Tag v-if="o.customer" severity="info" value="cliente" /></td>
              <td>{{ o.targetDate ?? "—" }}</td>
              <td>{{ o.before ? fmt(o.before) : "sin fecha" }}</td>
              <td>{{ o.after ? fmt(o.after) : "sin fecha" }}</td>
              <td>{{ o.deltaMinutes == null ? "—" : o.deltaMinutes === 0 ? "Igual" : `${Math.abs(o.deltaMinutes)} min ${o.deltaMinutes < 0 ? "antes" : "después"}` }}</td>
              <td :class="o.state === 'LOSES' || o.state === 'LATE_WORSE' || o.state === 'NO_DATE' ? 'late' : o.state === 'RECOVERS' || o.state === 'LATE_BETTER' ? 'early' : ''">
                {{ orderStateText[o.state] }}<small v-if="o.delayedWithinCommitment"> (acaba más tarde, dentro de su fecha comprometida)</small>
              </td>
            </tr>
          </tbody>
        </table>
      </details>

      <details v-if="result.detail.jobs.length" class="rp-alts">
        <summary>OT que cambian ({{ result.detail.jobs.length }})</summary>
        <table class="rp-table">
          <thead><tr><th>OT</th><th>Máquina vigente → propuesta</th><th>Inicio</th><th>Fin</th><th>Cambia</th></tr></thead>
          <tbody>
            <tr v-for="j in result.detail.jobs" :key="j.pkid">
              <td>{{ j.code }}<small class="rp-ctx">{{ jobContextText(j) }}</small></td>
              <td>{{ j.before.machine ?? "—" }} <template v-if="j.resourceChanged">→ <strong>{{ j.after.machine ?? "—" }}</strong></template>
                <small v-if="result.optimizeResources" class="rp-ctx">{{ j.operatorsBefore?.join(", ") || "—" }} → {{ j.operatorsAfter?.join(", ") || "—" }}</small>
              </td>
              <td>{{ j.before.start ? fmt(j.before.start) : "—" }} → {{ j.after.start ? fmt(j.after.start) : "—" }}</td>
              <td>{{ j.before.end ? fmt(j.before.end) : "—" }} → {{ j.after.end ? fmt(j.after.end) : "—" }}</td>
              <td>
                <Tag v-if="j.timeChanged" severity="secondary" value="horario" />
                <Tag v-if="j.reordered" severity="warn" value="secuencia" />
                <Tag v-if="j.resourceChanged" severity="info" value="recurso" />
                <Tag v-if="j.reassigned" severity="warn" value="reasignar" />
                <small v-if="j.after.issue" class="late"> Sin asignar: {{ j.after.issue }}</small>
              </td>
            </tr>
          </tbody>
        </table>
      </details>
      <p v-else-if="result.recommendation.state !== 'RECOMMEND'" class="muted"><i class="pi pi-check"></i> El plan vigente no cambia.</p>

      <details v-if="result.detail.unassigned.length" class="rp-alts">
        <summary>OT sin asignar y motivo ({{ result.detail.unassigned.length }})</summary>
        <ul class="rp-un">
          <li v-for="u in result.detail.unassigned" :key="u.pkid"><strong>{{ u.code }}</strong> <small>{{ jobContextText(u) }}</small> — {{ u.issue }}<Tag v-if="!u.root" severity="secondary" value="consecuencia" /></li>
        </ul>
      </details>

      <details class="rp-alts">
        <summary>Alternativas simuladas ({{ result.candidates.length }})</summary>
        <div v-if="result.optimizeResources" class="rp-alternative-list">
          <details v-for="candidate in result.candidates" :key="candidate.code" class="rp-alts"
            @toggle="toggleAlternative(candidate.code, $event)">
            <summary>
              <strong>{{ candidate.id }} · {{ candidate.label }}</strong>
              <Tag
                v-if="candidate.id === result.recommendation.candidateId"
                severity="success"
                value="Recomendada"
              />
              <span v-else-if="candidate.valid"> · Válida</span>
              <span v-else class="late"> · Descartada</span>
            </summary>
            <p v-if="!candidate.valid" class="late">{{ candidate.rejectMessage }}</p>
            <template v-else-if="expandedAlternatives.has(candidate.code)">
              <p v-if="candidate.rankingReason" class="muted">{{ candidate.rankingReason }}</p>
              <div class="rp-cards">
                <span>Fin del taller <b>{{ gainLabel(candidate.workshopGain) }}</b></span>
                <span>Finalización acumulada <b>{{ gainLabel(candidate.finishGain) }}</b></span>
                <span>Preparación <b>{{ gainLabel(candidate.setupDelta) }}</b></span>
                <span>Entregas fuera de fecha <b>{{ result.baseline.customerLateOrders }} → {{ candidate.customerLateOrders }}</b></span>
                <span>Reasignaciones <b>{{ candidate.reassignedCount }}</b> · OT afectadas <b>{{ candidate.affectedCount }}</b></span>
              </div>
              <table v-if="candidate.crewLoad?.length" class="rp-table">
                <thead><tr><th>Operario</th><th>Carga vigente</th><th>Carga propuesta</th></tr></thead>
                <tbody>
                  <tr v-for="operator in candidate.crewLoad" :key="operator.id">
                    <td>{{ operator.operator }}</td>
                    <td>{{ operator.jobsBefore }} OT · {{ operator.minutesBefore }} min</td>
                    <td>{{ operator.jobsAfter }} OT · {{ operator.minutesAfter }} min</td>
                  </tr>
                </tbody>
              </table>
              <table v-if="candidate.orders?.length" class="rp-table">
                <thead><tr><th>Orden</th><th>Fin vigente</th><th>Fin propuesto</th><th>Objetivo</th><th>Entrega</th></tr></thead>
                <tbody>
                  <tr v-for="order in candidate.orders" :key="order.orderId">
                    <td>{{ order.orderCode || order.orderId }}</td>
                    <td>{{ order.before ? fmt(order.before) : "—" }}</td>
                    <td>{{ order.after ? fmt(order.after) : "—" }}</td>
                    <td>{{ order.targetDate ?? "—" }}</td>
                    <td>
                      {{ orderStateText[order.state] }}
                      <small v-if="order.delayedWithinCommitment"> · Más tarde, dentro del compromiso</small>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p v-else class="muted">Las fechas previstas de las órdenes se mantienen.</p>
            </template>
          </details>
        </div>
        <table v-else class="rp-table">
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
          <Button label="Cerrar" text severity="secondary" @click="visible = false" />
          <Button label="Revisar y aplicar propuesta" icon="pi pi-check" :disabled="!canApply" v-tooltip.top="applyHint" @click="confirmVisible = true" />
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
import Checkbox from "primevue/checkbox";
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
const expandedAlternatives = ref(new Set<string>());

function toggleAlternative(code: string, event: Event) {
  if ((event.currentTarget as HTMLDetailsElement).open) expandedAlternatives.value.add(code);
  else expandedAlternatives.value.delete(code);
}

function gainLabel(minutes = 0) {
  if (minutes === 0) return "Sin cambio";
  return `${Math.abs(minutes)} min ${minutes > 0 ? "menos" : "más"}`;
}
const loading = ref(false);
const error = ref("");
const days = ref(30);
const optimizeResources = ref(false);
const horizons = [{ label: "7 días", value: 7 }, { label: "15 días", value: 15 }, { label: "30 días", value: 30 }, { label: "60 días", value: 60 }];
let calculation = 0;
function resetPreview() {
  expandedAlternatives.value.clear();
  calculation++;
  result.value = null;
  loading.value = false;
  error.value = "";
}

// Siempre se recalcula con los datos de ese momento; cerrar el diálogo no deja nada guardado.
async function load() {
  const mine = ++calculation;
  loading.value = true;
  error.value = "";
  result.value = null;
  try {
    const next = await ordGet<ReplanResult>("/WebGetManufacturingReplan", { days: days.value, optimizeResources: String(optimizeResources.value) });
    if (optimizeResources.value && next.optimizeResources !== true) throw new Error("El servidor todavía no admite la optimización de recursos.");
    if (mine === calculation) result.value = next;
  } catch (e) {
    if (mine === calculation) error.value = ordMessage(e);
  } finally {
    if (mine === calculation) loading.value = false;
  }
}
const fmt = (iso: string) => iso.replace("T", " ").slice(0, 16);
</script>

<style scoped>
:global(.kiwik-dialog.replan-dialog.p-dialog) { max-height: 94dvh; }
:global(.kiwik-dialog.replan-dialog > .p-dialog-content) { display: block !important; height: auto !important; min-height: 0; overflow: auto !important; }
:global(.kiwik-dialog.replan-dialog > .p-dialog-header),
:global(.kiwik-dialog.replan-dialog > .p-dialog-footer) { flex-shrink: 0; }
.rp-hint { display: block; text-align: right; color: #92400e; margin: .5rem 0 0; }
.rp-last { color: #475569; font-size: .88rem; margin: 0 0 .6rem; }
.rp-horizon { display: flex; align-items: center; flex-wrap: wrap; gap: .6rem; margin: .4rem 0 .6rem; font-size: .85rem; color: #475569; }
.rp-optimize { display: flex; gap: .6rem; align-items: flex-start; margin: .65rem 0; cursor: pointer; }
.rp-optimize small { display: block; color: #566479; }
.rp-state { padding: 1rem; color: #64748b; }
.rp-error { color: #a12d2d; }
.rp-card { border: 1px solid #dfe6cc; border-radius: 10px; padding: .8rem 1rem; margin: .7rem 0; background: #fbfdf6; }
.rp-card.rec { border: 2px solid var(--p-primary-color, #1f9d55); }
.rp-card.keep { border: 2px solid var(--p-surface-300, #bbb); }
.rp-card.warn { border-color: #e2b25a; background: #fff9ec; }
.rp-card header { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
.rp-card ul { margin: .4rem 0 0; padding-left: 1.1rem; }
.rp-card li { margin: .35rem 0; }
.rp-counts { display: flex; gap: 1.2rem; flex-wrap: wrap; font-size: .88rem; margin: .4rem 0; }
.rp-counts small { color: #64748b; }
.rp-text { margin: .5rem 0 0; }
.rp-table { width: 100%; border-collapse: collapse; margin-top: .4rem; font-size: .85rem; }
.rp-table th, .rp-table td { text-align: left; padding: .25rem .4rem; border-bottom: 1px solid #e8edd9; vertical-align: top; }
.rp-ctx { display: block; font-size: .72rem; color: #5b6b7b; }
.rp-un { margin: .3rem 0; padding-left: 1.1rem; }
.rp-alts { margin-top: .8rem; }
.rp-alternative-list { padding-inline: .5rem; }
.rp-cards { display: flex; flex-wrap: wrap; gap: .45rem .9rem; margin-block: .6rem; }
.rp-cards span { display: inline-flex; gap: .35rem; padding: .3rem .5rem; border-radius: .35rem; background: var(--p-surface-100); }
.muted { color: #64748b; }
.late { color: #a12d2d; font-weight: 600; }
.early { color: #1d5c32; font-weight: 600; }
h4 { margin: .9rem 0 .2rem; font-size: .95rem; }
</style>
