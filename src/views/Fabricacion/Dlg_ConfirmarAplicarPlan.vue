<template>
  <Dialog v-model:visible="visible" modal header="Aplicar plan propuesto" :style="{ width: 'min(1100px, 96vw)' }" :draggable="false" :closable="!saving" class="kiwik-dialog" @show="start">
    <div class="dlg-scroll" v-if="result">
      <div class="ap-warn"><i class="pi pi-exclamation-triangle"></i><p>
        Vas a guardar como <strong>plan vigente</strong> exactamente la propuesta que estás viendo. Se guardan la <strong>secuencia, las máquinas y los horarios</strong> del plan; no se cambian
        estados de OT, partes, stock, reservas, lotes ni series. Si el taller ha cambiado desde la simulación (una OT iniciada, material, máquinas…), el sistema rechazará la propuesta
        completa y tendrás que recalcular. Si cancelas, no se guarda nada.
      </p></div>

      <div class="ap-counts">
        <span><small>Propuesta</small><b>{{ result.detail.label }}</b></span>
        <span><small>Horizonte</small><b>{{ result.horizonDays }} días</b></span>
        <span><small>OT afectadas</small><b>{{ result.detail.affectedCount }}</b></span>
        <span><small>OT reordenadas</small><b>{{ result.detail.reorderedCount }}</b></span>
        <span><small>Con otra máquina</small><b>{{ result.detail.resourceChangedCount }}</b></span>
        <span><small>Preparación prevista</small><b>{{ result.detail.setupBefore }} → {{ result.detail.setupAfter }} min (−{{ result.detail.setupSavedMinutes }})</b></span>
      </div>
      <p class="ap-note"><i class="pi pi-info-circle"></i> El ahorro de preparación es <strong>previsto</strong>: queda como previsto en el Secuenciador hasta que taller lo confirme al iniciar cada OT.</p>

      <article v-if="result.detail.rescue?.active" class="ap-rescue">
        <header><i class="pi pi-flag"></i><strong>Excepción de entregas: se rescata un pedido y otro termina más tarde</strong></header>
        <p>Ningún pedido se retrasa para ahorrar preparación. Aquí sí hay un pedido que termina más tarde, porque la propuesta rescata a otro que iba fuera de fecha y el retrasado sigue cumpliendo su fecha comprometida.</p>
        <ul>
          <li v-for="o in result.detail.rescue.rescued" :key="'r' + o.orderId"><Tag severity="success" value="Se rescata" /> <strong>{{ o.orderCode }}</strong>: pasa de acabar {{ o.before ? fmt(o.before) : "sin fecha" }} a {{ o.after ? fmt(o.after) : "sin fecha" }} (fecha comprometida {{ o.targetDate ?? "—" }}).</li>
          <li v-for="o in result.detail.rescue.delayed" :key="'d' + o.orderId"><Tag severity="warn" value="Termina más tarde" /> <strong>{{ o.orderCode }}</strong>: de {{ o.before ? fmt(o.before) : "—" }} a {{ o.after ? fmt(o.after) : "—" }}
            (+{{ o.deltaMinutes ?? 0 }} min). Fecha comprometida {{ o.targetDate ?? "—" }}; margen que le queda: <strong>{{ margin(o.marginMinutes) }}</strong>.</li>
        </ul>
      </article>

      <section v-if="result.detail.groups?.length">
        <h4>Agrupaciones por preparación ({{ result.detail.groups.length }})</h4>
        <table class="rp-table">
          <thead><tr><th>Máquina</th><th>OT consecutivas y compatibles</th><th>Preparación prevista que se ahorra</th><th></th></tr></thead>
          <tbody>
            <tr v-for="g in result.detail.groups" :key="g.second.pkid">
              <td>{{ g.machine ?? "—" }}</td>
              <td><strong>{{ g.first.code }}</strong> → <strong>{{ g.second.code }}</strong> <small class="rp-ctx">{{ jobContextText(g.second) }}</small></td>
              <td>{{ g.minutes }} min</td>
              <td><Tag :severity="g.isNew ? 'info' : 'secondary'" :value="g.isNew ? 'Nueva' : 'Ya en el plan vigente'" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="result.detail.reassignedCount">
        <h4>Asignaciones que se guardarán</h4>
        <table class="rp-table">
          <thead><tr><th>OT</th><th>Máquina y operarios vigentes</th><th>Máquina y operarios propuestos</th></tr></thead>
          <tbody><tr v-for="job in result.detail.jobs.filter((row) => row.reassigned)" :key="job.pkid">
            <td>{{ job.code }}</td>
            <td>{{ job.before.machine || "—" }} · {{ job.operatorsBefore?.join(", ") || "—" }}</td>
            <td>{{ job.after.machine || "—" }} · {{ job.operatorsAfter?.join(", ") || "—" }}</td>
          </tr></tbody>
        </table>
      </section>
      <section v-if="result.detail.orders.length">
        <h4>Impacto por pedido y OF</h4>
        <table class="rp-table">
          <thead><tr><th>Pedido / OF</th><th>Fecha comprometida</th><th>Fin vigente</th><th>Fin propuesto</th><th>Resultado</th></tr></thead>
          <tbody>
            <tr v-for="o in result.detail.orders" :key="o.orderId">
              <td>{{ o.orderCode }} <Tag v-if="o.customer" severity="info" value="cliente" /></td>
              <td>{{ o.targetDate ?? "—" }}</td>
              <td>{{ o.before ? fmt(o.before) : "sin fecha" }}</td>
              <td>{{ o.after ? fmt(o.after) : "sin fecha" }}</td>
              <td>{{ orderStateText[o.state] }}<small v-if="o.delayedWithinCommitment"> (más tarde, dentro de su fecha)</small></td>
            </tr>
          </tbody>
        </table>
      </section>

      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" icon="pi pi-times" severity="secondary" text :disabled="saving" @click="visible = false" />
          <Button v-if="stale" label="Recalcular" icon="pi pi-refresh" severity="secondary" @click="recalc" />
          <Button v-else label="Aplicar plan" icon="pi pi-check" :loading="saving" :disabled="saving || !result?.apply?.applicable" @click="apply" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Dialog from "primevue/dialog";
import Button from "primevue/button";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import { jobContextText } from "@/services/Fabricacion/groupingTypes";
import { orderStateText, type ReplanResult } from "@/services/Fabricacion/replanTypes";

const props = defineProps<{ result: ReplanResult | null }>();
const emit = defineEmits<{ (e: "applied"): void; (e: "recalc"): void }>();
const visible = defineModel<boolean>({ default: false });
const toast = useToast();
const saving = ref(false);
const error = ref("");
const stale = ref(false);
let requestKey = "";

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
// Cada confirmación lleva su clave: un doble clic o un reintento no aplica dos veces.
function start() {
  requestKey = newKey();
  error.value = "";
  stale.value = false;
}
const fmt = (iso: string) => iso.replace("T", " ").slice(0, 16);
const margin = (m: number | null | undefined) => {
  if (m === null || m === undefined) return "sin fecha comprometida";
  const h = Math.floor(m / 60);
  return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h} h ${m % 60} min`;
};

async function apply() {
  const r = props.result;
  if (saving.value || !r?.apply?.applicable) return;
  saving.value = true;
  error.value = "";
  try {
    await ordPost("/WebApplyManufacturingReplan", {
      days: r.horizonDays, planVersion: r.apply.planVersion, candidateCode: r.apply.candidateCode,
      signature: r.apply.signature, optimizeResources: r.apply.optimizeResources === true, requestKey,
    });
    toast.add({ severity: "success", summary: "Plan aplicado", detail: "La propuesta es ahora el plan vigente del Secuenciador.", life: 4000 });
    visible.value = false;
    emit("applied");
  } catch (e) {
    error.value = ordMessage(e);
    stale.value = true; // tras un rechazo la propuesta aprobada ya no vale: hay que recalcular
  } finally {
    saving.value = false;
  }
}
function recalc() {
  visible.value = false;
  emit("recalc");
}
</script>

<style scoped>
.dlg-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; max-height: calc(100vh - 15rem); padding-right: .4rem; }
.ap-warn { display: flex; gap: .7rem; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 10px; padding: .8rem 1rem; margin-bottom: 1rem; }
.ap-warn i { color: #ea580c; margin-top: .2rem; }
.ap-warn p { margin: 0; }
.ap-counts { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .6rem; margin-bottom: .5rem; }
.ap-counts span { display: flex; flex-direction: column; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: .5rem .8rem; }
.ap-counts small { color: #64748b; font-size: .75rem; }
.ap-note { color: #475569; font-size: .88rem; }
.ap-rescue { border: 1px solid #fcd34d; background: #fffbeb; border-radius: 12px; padding: .8rem 1rem; margin: .8rem 0; }
.ap-rescue header { display: flex; gap: .5rem; align-items: center; }
.ap-rescue ul { margin: .4rem 0 0; padding-left: 1.1rem; }
.rp-table { width: 100%; border-collapse: collapse; font-size: .88rem; }
.rp-table th, .rp-table td { text-align: left; padding: .35rem .5rem; border-bottom: 1px solid #e5e7eb; }
.rp-ctx { display: block; color: #64748b; }
h4 { margin: 1rem 0 .4rem; }
</style>
