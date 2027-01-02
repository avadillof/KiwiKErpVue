<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="rule ? `${rule.controlName} en ${rule.owner}` : 'Aplicar un control'" :style="{ width: own && !excluded ? 'min(860px, 96vw)' : 'min(600px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="qr-form" class="qr" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <template v-if="!rule">
        <FloatLabel variant="on"><Select v-model="controlId" inputId="qr-control" :options="active" :optionLabel="(c) => `${c.code} ${c.name}`" optionValue="id" fluid filter :invalid="tried && !controlId" /><label for="qr-control">Control *</label></FloatLabel>
        <SelectButton v-model="byClass" :options="OWNER" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="A quién se aplica" />
        <FloatLabel v-if="byClass" variant="on"><Select v-model="classId" inputId="qr-class" :options="classes" optionLabel="name" optionValue="id" fluid filter :invalid="tried && !classId" /><label for="qr-class">Clase *</label></FloatLabel>
        <FloatLabel v-else variant="on"><AutoComplete v-model="product" inputId="qr-product" :suggestions="found" :optionLabel="(p) => (typeof p === 'string' ? p : `${p.code} ${p.name ?? ''}`)" forceSelection fluid :delay="300" :invalid="tried && !product?.id" @complete="search($event.query)" /><label for="qr-product">Artículo, por código o nombre *</label></FloatLabel>
      </template>
      <label v-if="rule ? rule.productId : !byClass" class="qr-check"><ToggleSwitch v-model="excluded" /><span>No se le hace<small>Para quitarle uno que hereda de su clase.</small></span></label>
      <template v-if="!excluded">
        <div>
          <FloatLabel variant="on"><Select v-model="phaseId" inputId="qr-phase" :options="offered" optionLabel="name" optionValue="id" fluid :filter="offered.length > 8" :loading="loading" :disabled="!forClass && !offered.length" :invalid="tried && !phaseId" /><label for="qr-phase">En qué fase de la ruta *</label></FloatLabel>
          <small v-if="!forClass && !routeProblem" class="qr-hint">{{ loading ? "Buscando las fases de su ruta…" : route?.route ? `Fases de su ruta vigente, ${route.route}.` : "Elige antes el artículo: salen solo las fases de su ruta vigente." }}</small>
        </div>
        <div v-if="repeated.length > 1">
          <FloatLabel variant="on"><Select v-model="operation" inputId="qr-operation" :options="[{ sequence: 0, name: 'En todas' }, ...repeated]" optionLabel="name" optionValue="sequence" fluid /><label for="qr-operation">En qué operación</label></FloatLabel>
          <small class="qr-hint">Esa fase se repite en su ruta. Elige dónde se hace para que no se pida dos veces.</small>
        </div>
        <Message v-if="routeProblem" severity="warn" :closable="false" icon="pi pi-directions">{{ routeProblem }}</Message>
        <Message v-else-if="lost" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">Se hacía en {{ rule?.phase }}, que ya no está en la ruta vigente. Hasta que elijas otra fase o quites el ensayo, sus órdenes nuevas no se pueden confirmar.</Message>
      </template>
      <template v-if="!excluded">
        <label class="qr-check"><ToggleSwitch v-model="own" :disabled="!type" /><span>Configuración propia en esta fase<small>{{ own ? "Vale solo aquí. Los cambios del catálogo no le llegan." : "Usa la del catálogo. Actívala si aquí cambian la cota, la tolerancia, las evidencias o quién lo hace." }}</small></span></label>
        <ConfiguracionEnsayo v-if="own" v-model="config" choose :tried="tried" />
      </template>
      <Message v-if="!excluded && forClass" severity="info" :closable="false" icon="pi pi-info-circle">La ruta de cada artículo de la clase tiene que incluir esa fase. Si no, sus órdenes no se podrán confirmar: así ningún control se pierde sin avisar.</Message>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Guardar" icon="pi pi-check" type="submit" form="qr-form" :loading="saving" :disabled="!excluded && !forClass && (loading || !!routeProblem)" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AutoComplete from "primevue/autocomplete";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import ToggleSwitch from "primevue/toggleswitch";
import type { ClassOption } from "@/services/Calidad/certificatesApi";
import { configProblem, editable, emptyConfig, qualityApi, qualityMessage, type ControlRule, type QualityControl, type QualitySetup, type RoutePhases } from "@/services/Calidad/qualityControlsApi";
import ConfiguracionEnsayo from "./Pn_ConfiguracionEnsayo.vue";

/** A qué clase o artículo se le hace un ensayo y en qué fase, con la configuración del catálogo o con una propia. */
const props = defineProps<{ rule: ControlRule | null; /** Control ya elegido. */ controlId?: number; controls: QualityControl[]; classes: ClassOption[]; phases: { id: number; name: string }[] }>();
const emit = defineEmits<{ saved: [setup: QualitySetup] }>();
const visible = defineModel<boolean>("visible", { default: false });
const OWNER = [{ value: true, label: "Una clase" }, { value: false, label: "Un artículo" }];
const active = computed(() => props.controls.filter((c) => c.active));
const controlId = ref<number | null>(null);
const byClass = ref(true);
const classId = ref<number | null>(null);
const product = ref<{ id: number; code: string; name: string } | null>(null);
const found = ref<{ id: number; code: string; name: string }[]>([]);
const phaseId = ref<number | null>(null);
/** Número de la operación; 0, en todas las de esa fase. */
const operation = ref(0);
const excluded = ref(false);
const own = ref(false);
const config = ref(emptyConfig(false));
const type = computed(() => props.controls.find((c) => c.id === (props.rule?.controlId ?? controlId.value)));
/** Al activarla se parte de lo que dice el catálogo. */
watch([own, type], ([yes, t]) => { if (yes && t && !props.rule?.config) config.value = editable(t); });
/** Una clase ofrece todo el catálogo: cada artículo suyo puede tener otra ruta. Un artículo, solo las fases de la suya. */
const forClass = computed(() => (props.rule ? !props.rule.productId : byClass.value));
const productId = computed(() => (forClass.value ? null : props.rule?.productId ?? product.value?.id ?? null));
const route = ref<RoutePhases | null>(null);
const loading = ref(false);
const failed = ref("");
const routeProblem = computed(() => (forClass.value || !productId.value ? "" : failed.value || route.value?.problem || ""));
const offered = computed(() => (forClass.value ? props.phases : route.value?.phases ?? []));
/** Las operaciones de la ruta con la fase elegida, si se repite. */
const repeated = computed(() => (forClass.value ? [] : route.value?.phases.find((f) => f.id === phaseId.value)?.operations ?? []));
watch(phaseId, (id) => { operation.value = id && id === props.rule?.phaseId ? props.rule?.operation ?? 0 : 0; });
/** La fase que tenía guardada ya no está en la ruta. */
const lost = computed(() => !!props.rule?.productId && !!props.rule.phaseId && !!route.value && !route.value.phases.some((f) => f.id === props.rule!.phaseId));
let turn = 0;
async function loadPhases() {
  const mine = ++turn, id = productId.value;
  route.value = null;
  failed.value = "";
  loading.value = !!id;
  if (!id) return;
  try {
    const found = await qualityApi.routePhases(id);
    if (mine !== turn) return;
    route.value = found;
    const kept = props.rule?.phaseId;
    phaseId.value = kept && found.phases.some((f) => f.id === kept) ? kept : found.phases.length === 1 && !kept ? found.phases[0].id : null;
  } catch (e) {
    if (mine === turn) failed.value = `No se han podido consultar las fases de su ruta. ${qualityMessage(e)}`;
  } finally {
    if (mine === turn) loading.value = false;
  }
}
// Al cambiar de artículo, o de artículo a clase, la fase elegida ya no vale.
watch(productId, () => { if (visible.value) { phaseId.value = null; void loadPhases(); } });
const saving = ref(false);
const tried = ref(false);
const error = ref("");
watch(visible, (open) => {
  if (!open) return;
  controlId.value = props.controlId ?? (active.value.length === 1 ? active.value[0].id : null);
  byClass.value = true;
  classId.value = null;
  product.value = null;
  phaseId.value = props.rule?.phaseId ?? null;
  operation.value = props.rule?.operation ?? 0;
  excluded.value = props.rule?.excluded ?? false;
  if (props.rule?.config) config.value = editable(props.rule.config);
  own.value = !!props.rule?.config;
  tried.value = false;
  error.value = "";
  void loadPhases();
});
watch(byClass, (yes) => { if (yes) excluded.value = false; if (visible.value && !props.rule) phaseId.value = null; });
async function search(query: string) { try { found.value = await qualityApi.products(query); } catch (e) { found.value = []; error.value = qualityMessage(e); } }
async function save() {
  tried.value = true;
  if ((!props.rule && (!controlId.value || (byClass.value ? !classId.value : !product.value?.id))) || (!excluded.value && !phaseId.value)) { error.value = "Completa los campos marcados."; return; }
  const mine = own.value && !excluded.value;
  error.value = mine ? configProblem(config.value) : "";
  if (error.value) return;
  saving.value = true;
  error.value = "";
  try {
    const setup = await qualityApi.saveRule(props.rule?.id ?? null, { phaseId: excluded.value ? null : phaseId.value, operation: !excluded.value && repeated.value.some((x) => x.sequence === operation.value) && repeated.value.length > 1 ? operation.value : null, excluded: excluded.value, config: mine ? config.value : null, ...(props.rule ? { version: props.rule.version } : { controlId: controlId.value!, ...(byClass.value ? { classId: classId.value! } : { productId: product.value!.id }) }) });
    visible.value = false;
    emit("saved", setup);
  } catch (e) {
    error.value = qualityMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.qr { display: grid; gap: 1.1rem; }
.qr-hint { display: block; margin-top: 0.35rem; color: var(--p-text-muted-color); }
.qr-check { display: flex; align-items: center; gap: 0.7rem; }
.qr-check span { display: grid; }
.qr-check small { color: var(--p-text-muted-color); }
</style>
