<template>
  <Dialog v-model:visible="visible" modal header="Registrar incidencia" :style="{ width: 'min(680px, 96vw)' }" :draggable="false" class="kiwik-dialog">
    <div v-if="loadError" class="inc-error"><i class="pi pi-exclamation-triangle"></i><span>{{ loadError }}</span></div>
    <template v-else-if="options">
      <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>
        Mientras la incidencia esté abierta, el plan trata al recurso como no disponible. Las órdenes en curso afectadas sólo se pausan si las marcas; nada se reanuda ni se reasigna solo. La cierra un responsable cuando el recurso está recuperado, y hasta entonces no se puede reanudar con él.
      </p></div>

      <SelectButton v-model="kind" :options="kinds" optionLabel="label" optionValue="value" :allowEmpty="false" class="inc-kind" />
      <FloatLabel variant="on" class="inc-field">
        <Select v-if="kind === 'MACHINE'" id="incRes" v-model="resourceId" :options="options.machines" optionLabel="label" optionValue="id" filter class="w-full" :invalid="touched && !resourceId" />
        <Select v-else id="incRes" v-model="resourceId" :options="options.operators" optionLabel="name" optionValue="id" filter class="w-full" :invalid="touched && !resourceId" />
        <label for="incRes">{{ kind === "MACHINE" ? "Máquina *" : "Operario *" }}</label>
      </FloatLabel>

      <div class="inc-dates">
        <FloatLabel variant="on"><DatePicker id="incFrom" v-model="from" showTime hourFormat="24" dateFormat="dd/mm/yy" showIcon class="w-full" /><label for="incFrom">Desde</label></FloatLabel>
        <FloatLabel v-if="!openEnded" variant="on"><DatePicker id="incTo" v-model="to" showTime hourFormat="24" dateFormat="dd/mm/yy" showIcon class="w-full" :invalid="touched && !!endError" /><label for="incTo">Fin estimado</label></FloatLabel>
        <div v-else class="inc-open muted">Sin fecha de fin conocida: el recurso no cuenta en el plan hasta que cierres la incidencia.</div>
      </div>
      <div class="inc-check"><Checkbox v-model="openEnded" inputId="incOpen" binary /><label for="incOpen">No sé cuándo volverá (incidencia abierta)</label></div>
      <small v-if="touched && endError" class="inc-warn">{{ endError }}</small>

      <FloatLabel variant="on" class="inc-field">
        <Textarea id="incReason" v-model="reason" rows="2" autoResize maxlength="160" class="w-full" :invalid="touched && !!reasonError" />
        <label for="incReason">Motivo *</label>
      </FloatLabel>
      <small v-if="touched && reasonError" class="inc-warn">{{ reasonError }}</small>

      <div class="inc-impact-bar">
        <Button label="Ver impacto en el plan" icon="pi pi-chart-line" outlined :loading="calculating" :disabled="!resourceId || calculating || !!endError" @click="calculate" />
        <small v-if="impactError" class="inc-warn">{{ impactError }}</small>
      </div>

      <div v-if="impact" class="inc-impact">
        <p class="inc-headline"><i class="pi pi-lightbulb"></i>{{ headline(impact.summary, impact.orders) }}</p>
        <DataTable v-if="impact.orders.length" :value="impact.orders" size="small" stripedRows :paginator="impact.orders.length > 5" :rows="5" class="inc-table">
          <Column header="OF" style="min-width: 140px"><template #body="{ data }"><strong>{{ data.orderCode }}</strong><br /><small class="muted">{{ data.productCode }}</small></template></Column>
          <Column header="Fin actual" style="width: 130px"><template #body="{ data }">{{ fmt(data.baseFinish) }}</template></Column>
          <Column header="Con la incidencia" style="width: 140px"><template #body="{ data }">{{ fmt(data.scenarioFinish) }}</template></Column>
          <Column header="Retraso" style="width: 120px"><template #body="{ data }">{{ late(data.baseLateDays) }} → {{ late(data.scenarioLateDays) }}</template></Column>
        </DataTable>
        <div v-if="impact.affected.length" class="inc-affected">
          <strong><i class="pi pi-exclamation-circle"></i> Órdenes en curso en {{ impact.affected[0].center ?? "ese centro" }}</strong>
          <small class="muted">Marca las que estaban trabajando en este recurso: se pausarán con el motivo en su historial.</small>
          <small v-if="impact.affected.some((a) => !a.mine)" class="muted">Solo puedes detener las de los centros donde trabajas; de las demás se encarga un responsable.</small>
          <div v-for="a in impact.affected" :key="a.pkid" class="inc-check">
            <Checkbox v-model="pause" :value="a.pkid" :inputId="`inc-wo-${a.pkid}`" :disabled="!a.mine" />
            <label :for="`inc-wo-${a.pkid}`"><strong>{{ a.code }}</strong> <span class="muted">{{ a.orderCode }} · {{ a.productCode }}{{ a.operation ? ` · ${a.operation}` : "" }}</span></label>
          </div>
        </div>
        <small v-else class="muted">No hay órdenes en curso en ese centro: no hay nada que pausar.</small>
      </div>
    </template>
    <div v-else class="inc-state"><i class="pi pi-spin pi-spinner"></i> Cargando recursos…</div>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button label="Registrar incidencia" icon="pi pi-check" severity="danger" :loading="saving" :disabled="saving || !options" @click="save" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import { ordMessage } from "@/services/Fabricacion/ordersApi";
import {
  createIncident, headline, incidentImpact, simOptions, toIsoDateTime,
  type IncidentImpact, type IncidentInput, type IncidentKind, type SimOptions,
} from "@/services/Fabricacion/simulatorApi";

const props = defineProps<{ modelValue: boolean; kind?: IncidentKind; resourceId?: number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void; (e: "created"): void }>();

const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const kinds = [{ label: "Máquina averiada", value: "MACHINE" }, { label: "Operario que se marcha", value: "OPERATOR" }];
const options = ref<SimOptions | null>(null);
const loadError = ref("");
const kind = ref<IncidentKind>("MACHINE");
const resourceId = ref<number | null>(null);
const from = ref<Date>(new Date());
const to = ref<Date | null>(null);
const openEnded = ref(true);
const reason = ref("");
const touched = ref(false);
const saving = ref(false);
const calculating = ref(false);
const impact = ref<IncidentImpact | null>(null);
const impactError = ref("");
const pause = ref<number[]>([]);

const reasonError = computed(() => (reason.value.trim().length < 5 ? "Indica el motivo (mínimo 5 caracteres)." : ""));
const endError = computed(() => {
  if (openEnded.value) return "";
  if (!to.value) return "Indica el fin estimado o marca «No sé cuándo volverá».";
  return to.value.getTime() <= from.value.getTime() ? "El fin estimado debe ser posterior al inicio." : "";
});
const input = (): IncidentInput => ({ kind: kind.value, resourceId: resourceId.value as number, from: toIsoDateTime(from.value), to: openEnded.value || !to.value ? null : toIsoDateTime(to.value), reason: reason.value.trim() });

async function calculate() {
  if (!resourceId.value || endError.value) return;
  calculating.value = true;
  impactError.value = "";
  try {
    impact.value = await incidentImpact(input());
    pause.value = [];
  } catch (e) {
    impact.value = null;
    impactError.value = ordMessage(e);
  } finally {
    calculating.value = false;
  }
}

async function save() {
  touched.value = true;
  if (!resourceId.value || reasonError.value || endError.value || saving.value) return;
  saving.value = true;
  try {
    const res = await createIncident(input(), pause.value);
    toast.add({ severity: "success", summary: "Incidencia registrada", detail: `El plan se ha recalculado.${res.paused ? ` ${res.paused} orden(es) en curso pausadas.` : ""}`, life: 5000 });
    visible.value = false;
    emit("created");
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudo registrar la incidencia; no se ha cambiado nada", detail: ordMessage(e), life: 7000 });
  } finally {
    saving.value = false;
  }
}

// Lo que cambia el cálculo del impacto lo invalida.
watch([kind, resourceId, from, to, openEnded], () => { impact.value = null; pause.value = []; impactError.value = ""; });
watch(kind, () => { resourceId.value = null; });

watch(() => props.modelValue, async (open) => {
  if (!open) return;
  touched.value = false;
  reason.value = "";
  impact.value = null;
  pause.value = [];
  impactError.value = "";
  from.value = new Date();
  to.value = null;
  openEnded.value = true;
  kind.value = props.kind ?? "MACHINE";
  resourceId.value = props.resourceId ?? null;
  if (!options.value) {
    try {
      options.value = await simOptions();
      loadError.value = "";
    } catch (e) {
      loadError.value = `No se pudieron cargar los recursos. ${ordMessage(e)}`;
    }
  }
}, { immediate: true });

const fmt = (value: string | null) => (value ? `${value.substring(8, 10)}/${value.substring(5, 7)} ${value.substring(11, 16)}` : "Sin fecha");
const late = (days: number | null) => (days === null || days === undefined ? "—" : days > 0 ? `${days} d` : "A tiempo");
</script>

<style scoped>
.inc-kind { margin: 1rem 0 0.8rem; }
.inc-field { display: block; margin-top: 1rem; }
.inc-dates { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 1rem; align-items: center; }
.inc-open { font-size: 0.84rem; }
.inc-check { display: flex; gap: 0.5rem; align-items: center; margin: 0.6rem 0 0.2rem; }
.inc-warn { display: block; margin-top: 6px; color: #c0392b; font-weight: 600; }
.inc-error { display: flex; gap: 8px; color: #c0392b; align-items: center; }
.inc-state { padding: 1rem; text-align: center; color: var(--p-text-muted-color); }
.inc-impact-bar { margin-top: 1.1rem; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.inc-impact { margin-top: 0.9rem; display: grid; gap: 10px; border-top: 1px dashed #f1d9a8; padding-top: 0.9rem; }
.inc-headline { margin: 0; display: flex; gap: 8px; align-items: center; font-weight: 700; color: #7c4a03; }
.inc-affected { display: grid; gap: 2px; padding: 0.7rem 0.9rem; border-radius: 10px; background: #fff8ec; border: 1px solid #f1d9a8; }
.muted { color: var(--p-text-muted-color); }
.inc-table :deep(td), .inc-table :deep(th) { white-space: nowrap; }
</style>
