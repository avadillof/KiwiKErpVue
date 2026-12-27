<template>
  <Dialog v-model:visible="visible" modal header="Asignar centros en bloque" class="kiwik-dialog" :style="{ width: 'min(1040px, 97vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving">
    <div v-if="loading" class="grid" role="status" aria-label="Cargando las rutas"><div v-for="i in 6" :key="i" class="col-12"><Skeleton height="2.4rem" /></div></div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }} <Button label="Reintentar" size="small" text @click="load" /></Message>
    <Message v-else-if="preview && !rows.length" severity="info" :closable="false">{{ blocked.length ? "Las rutas con fases pendientes son obsoletas: asigna a esos artículos una revisión vigente." : "No queda ninguna fase sin centro utilizable." }}</Message>

    <Stepper v-else-if="preview" v-model:value="step" linear>
      <StepList>
        <Step value="1">Elegir centros</Step>
        <Step value="2">Revisar y aprobar</Step>
      </StepList>
      <StepPanels class="crb-panels">
        <StepPanel value="1">
          <p class="crb-lead">Elige un centro por fase y se aplicará en todos los procesos donde aparece. ★ marca los que admite el catálogo de fases.</p>
          <div class="crb-tools">
            <IconField class="crb-search">
              <InputIcon class="pi pi-search" />
              <InputText v-model="query" type="search" placeholder="Buscar fase" aria-label="Buscar fase" class="w-full" />
            </IconField>
            <SelectButton v-model="only" :options="onlyOptions" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Mostrar" />
          </div>
          <div v-if="selection.length" class="crb-bulk" role="group" aria-label="Asignar a las marcadas">
            <span><b>{{ selection.length }}</b> {{ selection.length === 1 ? "fase marcada" : "fases marcadas" }}</span>
            <Select v-model="bulkCenter" :options="bulkOptions" optionLabel="label" optionValue="id" optionDisabled="disabled" placeholder="Centro para todas" filter class="crb-bulk-select" aria-label="Centro para las fases marcadas" />
            <Button label="Asignar" icon="pi pi-check" size="small" :disabled="!bulkCenter" @click="assignSelected" />
            <Button label="Desmarcar" size="small" text severity="secondary" @click="selection = []" />
          </div>
          <DataTable v-model:selection="selection" :value="shownRows" dataKey="key" size="small" :paginator="shownRows.length > 8" :rows="8">
            <template #empty>{{ only === "pending" && !query ? "Todas las fases tienen ya centro elegido." : "Ninguna fase coincide con la búsqueda." }}</template>
            <Column selectionMode="multiple" style="width: 3rem" />
            <Column header="Fase">
              <template #body="{ data }"><b>{{ data.phase }}</b><small v-if="data.centerName" class="crb-sub">Ahora: {{ data.centerName }}, {{ data.problem.toLowerCase() }}</small></template>
            </Column>
            <Column header="Se repite" style="width: 13rem">
              <template #body="{ data }">{{ data.count }} {{ data.count === 1 ? "vez" : "veces" }} en {{ data.routes }} {{ data.routes === 1 ? "proceso" : "procesos" }}</template>
            </Column>
            <Column header="Centro de trabajo" style="width: 21rem">
              <template #body="{ data }">
                <Select v-model="chosen[data.key]" :options="options.get(data.key)" optionLabel="label" optionValue="id" optionDisabled="disabled" placeholder="Elige un centro" showClear filter fluid :aria-label="`Centro de ${data.phase}`" />
              </template>
            </Column>
          </DataTable>
        </StepPanel>

        <StepPanel value="2">
          <Message v-if="saveError" severity="error" :closable="false" class="mb-2">{{ saveError }}</Message>
          <Message v-if="ready.length && !allowed" severity="info" :closable="false" icon="pi pi-lock" class="mb-2">No tienes permiso para {{ publishes ? "publicar rutas, y corregir las vigentes publica una revisión nueva" : "modificar rutas" }}.</Message>
          <Message v-if="ready.length" severity="warn" :closable="false" icon="pi pi-info-circle">
            Se {{ ready.length === 1 ? "corregirá" : "corregirán" }} <b>{{ ready.length }} {{ ready.length === 1 ? "proceso" : "procesos" }}</b> con el centro elegido.
            <template v-if="readyActive"> En {{ readyActive === 1 ? "el que está vigente" : `los ${readyActive} vigentes` }} se publica una revisión nueva y la actual queda obsoleta.</template>{{ " " }}
            <template v-if="readyDraft"> {{ readyDraft === 1 ? "El que está en borrador se corrige" : `Los ${readyDraft} en borrador se corrigen` }} ahí mismo y {{ readyDraft === 1 ? "sigue" : "siguen" }} sin publicar.</template>{{ " " }}
            El orden, los tiempos y las dependencias no cambian.
          </Message>
          <Message v-if="plans.length > ready.length" severity="secondary" :closable="false" class="mt-2">
            {{ plans.length - ready.length === 1 ? "1 proceso no cambia: le falta elegir el centro de alguna fase o es obsoleto." : `${plans.length - ready.length} procesos no cambian: les falta elegir el centro de alguna fase o son obsoletos.` }}
          </Message>
          <DataTable :value="plans" dataKey="revisionId" size="small" :paginator="plans.length > 8" :rows="8" class="mt-3">
            <Column header="Proceso"><template #body="{ data }"><b>{{ data.processCode }}</b><small class="crb-sub">{{ data.processDescription }}</small></template></Column>
            <Column header="Fases" style="width: 5rem"><template #body="{ data }">{{ data.phases }}</template></Column>
            <Column header="Artículos que lo usan" style="width: 9rem"><template #body="{ data }">{{ data.productCount }}</template></Column>
            <Column header="Qué pasará" style="width: 19rem">
              <template #body="{ data }">
                <Tag v-if="data.ready && data.status === 'DRAFT'" severity="info" :value="`Borrador ${data.revision} corregido`" />
                <Tag v-else-if="data.ready" severity="success" :value="`Revisión ${data.revision} → ${data.newRevision}`" />
                <Tag v-else-if="!data.canFix" severity="secondary" value="Obsoleto: no se toca" />
                <Tag v-else severity="warn" :value="data.missing === 1 ? 'Falta elegir 1 fase' : `Falta elegir ${data.missing} fases`" />
              </template>
            </Column>
          </DataTable>
        </StepPanel>
      </StepPanels>
    </Stepper>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <span v-if="rows.length && step === '1'" class="crb-progress" aria-live="polite">{{ rows.length - pending }} de {{ rows.length }} fases con centro</span>
          <Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" />
          <Button v-if="step === '1'" label="Revisar" icon="pi pi-arrow-right" iconPos="right" :disabled="!ready.length" @click="step = '2'" />
          <template v-else>
            <Button label="Volver" icon="pi pi-arrow-left" severity="secondary" outlined :disabled="saving" @click="step = '1'" />
            <Button :label="ready.length === 1 ? 'Corregir 1 proceso' : `Corregir ${ready.length} procesos`" icon="pi pi-check" :loading="saving" :disabled="!ready.length || !allowed" @click="apply" />
          </template>
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Step from "primevue/step";
import StepList from "primevue/steplist";
import StepPanel from "primevue/steppanel";
import StepPanels from "primevue/steppanels";
import Stepper from "primevue/stepper";
import Tag from "primevue/tag";
import { ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import { bulkPayload, centerOptions, phaseChoices, routePlans, suggested, type BulkPreview, type BulkResult, type Chosen, type PhaseChoice } from "@/services/Fabricacion/routeBulkFix";

/** Asigna centro a las fases que no lo tienen, una vez por fase, en todas las rutas indicadas. Nada se guarda hasta aprobarlo en el segundo paso. */
const props = defineProps<{ revisionIds: number[] }>();
const emit = defineEmits<{ (e: "fixed", result: BulkResult): void }>();
const visible = defineModel<boolean>("visible", { default: false });

const loading = ref(false);
const saving = ref(false);
const error = ref("");
const saveError = ref("");
const step = ref("1");
const query = ref("");
const only = ref<"all" | "pending">("all");
const preview = ref<BulkPreview | null>(null);
const chosen = ref<Chosen>({});
const selection = ref<PhaseChoice[]>([]);
const bulkCenter = ref<number | null>(null);

const rows = computed(() => (preview.value ? phaseChoices(preview.value) : []));
const options = computed(() => new Map(rows.value.map((row) => [row.key, centerOptions(preview.value!, row)])));
const pending = computed(() => rows.value.filter((row) => !chosen.value[row.key]).length);
const onlyOptions = computed(() => [{ label: `Todas (${rows.value.length})`, value: "all" }, { label: `Sin elegir (${pending.value})`, value: "pending" }]);
const shownRows = computed(() => {
  const q = query.value.trim().toLocaleLowerCase("es");
  return rows.value.filter((row) => (!q || row.phase.toLocaleLowerCase("es").includes(q)) && (only.value === "all" || !chosen.value[row.key]));
});
const plans = computed(() => (preview.value ? routePlans(preview.value, chosen.value) : []));
const ready = computed(() => plans.value.filter((r) => r.ready));
const security = useSecurityStore();
/** Corregir un borrador es editarlo; corregir una ruta vigente publica otra revisión. */
const publishes = computed(() => ready.value.some((r) => r.status !== "DRAFT"));
const allowed = computed(() => (!publishes.value || security.hasPermission(PERM.MANUFACTURING_PUBLISH)) && (ready.value.every((r) => r.status !== "DRAFT") || security.hasPermission(PERM.MANUFACTURING_PHASES)));
const readyDraft = computed(() => ready.value.filter((r) => r.status === "DRAFT").length);
const readyActive = computed(() => ready.value.length - readyDraft.value);
const blocked = computed(() => plans.value.filter((r) => !r.canFix));

/** Para varias a la vez vale el centro que admite la fase más exigente en operarios. */
const bulkOptions = computed(() => {
  if (!preview.value || !selection.value.length) return [];
  const demanding = selection.value.reduce((a, b) => (b.operators > a.operators ? b : a));
  return centerOptions(preview.value, demanding).map((o) => ({ ...o, label: o.label.replace("★ ", "") })).sort((a, b) => a.label.localeCompare(b.label, "es"));
});
function assignSelected() {
  for (const row of selection.value) chosen.value[row.key] = bulkCenter.value;
  selection.value = [];
  bulkCenter.value = null;
}

watch(visible, (open) => { if (open) void load(); });
async function load() {
  loading.value = true;
  error.value = "";
  saveError.value = "";
  step.value = "1";
  query.value = "";
  only.value = "all";
  preview.value = null;
  chosen.value = {};
  selection.value = [];
  bulkCenter.value = null;
  try {
    const loaded = await ordGet<BulkPreview>("/WebGetManufacturingRoutesFixPreview", { revisionIds: props.revisionIds.join(",") });
    chosen.value = suggested(loaded, phaseChoices(loaded));
    preview.value = loaded;
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}

async function apply() {
  if (!preview.value || saving.value) return;
  saving.value = true;
  saveError.value = "";
  try {
    const result = await ordPost<BulkResult>("/WebFixManufacturingRoutes", bulkPayload(preview.value, chosen.value));
    visible.value = false;
    emit("fixed", result);
  } catch (e) {
    saveError.value = ordMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.crb-panels { padding: 0.75rem 0 0; }
:deep(.p-step-header) { font-family: inherit; }
.crb-lead { margin: 0 0 0.75rem; max-width: 80ch; color: var(--p-text-muted-color); }
.crb-tools, .crb-bulk { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; }
.crb-search { flex: 1 1 16rem; }
.crb-bulk { padding: 0.6rem 0.75rem; border-radius: 8px; background: var(--p-primary-50); }
.crb-bulk-select { flex: 1 1 14rem; max-width: 22rem; }
.crb-sub { display: block; color: var(--p-text-muted-color); }
.crb-progress { margin-right: auto; align-self: center; color: var(--p-text-muted-color); }
</style>
