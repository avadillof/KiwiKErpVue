<template>
  <main class="ft-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-verified" aria-hidden="true"></i></span>
        <div><span class="breadcrumb">KiwiKERP / {{ back.label }}</span><h1>Calidad y certificados</h1><p>Certificados, controles, inspecciones externas, material retenido e incidencias.</p></div>
      </div>
      <div class="toolbar-side"><SelectButton :modelValue="mode" :options="MODES" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Qué ver" @update:modelValue="go" /><Button :label="back.label" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: back.name })" /></div>
    </header>

    <section class="kpi-grid" aria-label="Resumen">
      <button v-for="k in kpis" :key="k.label" type="button" class="kpi-card" :aria-pressed="k.active" @click="k.show">
        <span class="kpi-icon" :class="k.tone"><i :class="k.icon" aria-hidden="true"></i></span>
        <span class="kpi-text"><small>{{ k.label }}</small><Skeleton v-if="loading && !loaded" width="2.5rem" height="1.4rem" /><strong v-else>{{ loaded ? k.value : "—" }}</strong><em>{{ k.note }}</em></span>
      </button>
    </section>

    <section class="data-panel">
      <div class="ft-head">
        <Tabs v-model:value="tab"><TabList><Tab v-for="t in TABS[mode]" :key="t.value" :value="t.value">{{ t.label }}</Tab></TabList></Tabs>
        <span class="ft-actions"><Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Actualizar" v-tooltip.left="'Actualizar'" :loading="loading" @click="load" /><Button v-if="mode === 'setup' && canEdit && loaded && tab !== 'products' && tab !== 'factory' && (tab === 'types' || types.length)" :label="tab === 'types' ? 'Nuevo tipo' : 'Nuevo requisito'" icon="pi pi-plus" size="small" @click="tab === 'types' ? typePanel?.create() : classPanel?.create()" /></span>
      </div>
      <Message v-if="settings && tab !== 'controls' && tab !== 'inspections' && tab !== 'factory' && (!settings.retention || mode === 'setup')" :severity="settings.retention ? 'success' : 'warn'" :closable="false" :icon="settings.retention ? 'pi pi-shield' : 'pi pi-power-off'" class="ft-soon">
        <span class="ft-switch"><span><b>{{ settings.retention ? `Control activo${settings.changedAt ? ` desde el ${day(settings.changedAt)}` : ""}.` : "El control de certificados está apagado." }}</b> {{ settings.retention ? "Los pedidos nuevos piden sus certificados y lo que entra sin validar queda retenido." : "Los pedidos no piden certificados y el material nuevo entra sin retener." }}<template v-if="!settings.retention && settings.batches"> Lo que ya estaba retenido sigue así.</template></span>
          <Button v-if="canEdit" :label="settings.retention ? 'Apagar' : 'Activar'" size="small" :severity="settings.retention ? 'secondary' : undefined" :outlined="settings.retention" :loading="switching" @click="toggle" /></span>
      </Message>
      <Message v-if="error" severity="error" :closable="false" class="m-3">{{ error }}</Message>
      <div class="ft-body">
        <Skeleton v-if="loading && !loaded" height="20rem" class="mb-3" />
        <template v-if="loaded">
          <NecesidadesCertificado v-show="tab === 'needs'" v-model:state="needState" :needs="needs" :receptions="receptions" :active="!!settings?.retention" :canRegister="canRegister" :canValidate="canValidate" @changed="load" @register="register" @open="show" />
          <CertificadosRecibidos v-show="tab === 'records'" v-model:status="recordStatus" :records="records" @open="show" @document="(c) => ficha?.openDocument(c)" />
          <MaterialRetenido v-show="tab === 'held'" :receptions="receptions" :canRegister="canRegister" :canValidate="canValidate" @changed="load" @register="register" />
          <ControlesOrdenes v-show="tab === 'controls'" v-model:show="controlShow" :rows="board" @open="(order, control) => controls?.show(order, { controlId: control })" />
          <InspeccionesExternas v-show="tab === 'inspections'" v-model:show="inspectionShow" :rows="inspections" @open="(order, control) => controls?.show(order, { controlId: control })" />
          <IncidenciasCalidad v-show="tab === 'incidents'" :incidents="incidents" :canValidate="canValidate" @changed="load" @open="show" @controls="(order) => controls?.show(order)" />
          <ControlesConfiguracion v-if="qualitySetup" v-show="tab === 'factory'" :setup="qualitySetup" :classes="classes" :canEdit="canEdit" @changed="(s) => (qualitySetup = s)" />
          <TiposCertificado v-show="tab === 'types'" ref="typePanel" :types="types" :canEdit="canEdit" @changed="load" />
          <RequisitosClase v-show="tab === 'classes'" ref="classPanel" :types="types" :classes="classes" :requirements="requirements" :canEdit="canEdit" @changed="load" />
          <ArticulosCertificado v-show="tab === 'products'" :products="products" :onlyPending="onlyPending" @changed="load" />
        </template>
      </div>
    </section>
    <DlgRegistrar ref="registering" @saved="registered" />
    <DlgControles ref="controls" @changed="load" />
    <DlgFicha ref="ficha" :canRegister="canRegister" :canValidate="canValidate" @changed="load" />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import Button from "primevue/button";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import Tabs from "primevue/tabs";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { certificateMessage, certificatesApi, type CertificateType, type ClassOption, type ClassRequirement, type ProductCertificates } from "@/services/Calidad/certificatesApi";
import { recordsApi, type CertificateDetail, type CertificateRecord, type HoldReason, type Incident, type Need, type NeedState, type Reception, type RecordStatus, type RetentionSettings } from "@/services/Calidad/certificateRecordsApi";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import { qualityApi, type BoardRow, type InspectionRow, type QualitySetup } from "@/services/Calidad/qualityControlsApi";
import ControlesConfiguracion from "./Pn_ControlesConfiguracion.vue";
import ControlesOrdenes from "./Pn_ControlesOrdenes.vue";
import DlgControles from "./Dlg_ControlesOF.vue";
import ArticulosCertificado from "./Pn_ArticulosCertificado.vue";
import CertificadosRecibidos from "./Pn_CertificadosRecibidos.vue";
import DlgFicha from "./Dlg_FichaCertificado.vue";
import DlgRegistrar from "./Dlg_RegistrarCertificado.vue";
import InspeccionesExternas from "./Pn_InspeccionesExternas.vue";
import IncidenciasCalidad from "./Pn_IncidenciasCalidad.vue";
import MaterialRetenido from "./Pn_MaterialRetenido.vue";
import NecesidadesCertificado from "./Pn_NecesidadesCertificado.vue";
import RequisitosClase from "./Pn_RequisitosClase.vue";
import TiposCertificado from "./Pn_TiposCertificado.vue";

/** Calidad y certificados: el día a día (qué falta, qué ha llegado, qué está retenido) y, aparte, la configuración. */
type Mode = "work" | "setup";
const MODES = [{ label: "Seguimiento", value: "work" }, { label: "Configuración", value: "setup" }];
const TABS: Record<Mode, { value: string; label: string }[]> = {
  work: [{ value: "needs", label: "Lo que falta" }, { value: "records", label: "Certificados" }, { value: "held", label: "Material retenido" }, { value: "controls", label: "Controles en fábrica" }, { value: "inspections", label: "Inspecciones externas" }, { value: "incidents", label: "Incidencias" }],
  setup: [{ value: "types", label: "Tipos de certificado" }, { value: "classes", label: "Requisitos por clase" }, { value: "products", label: "Artículos con certificado" }, { value: "factory", label: "Controles en fábrica" }],
};
const router = useRouter();
const route = useRoute();
const confirm = useConfirm();
const toast = useToast();
const security = useSecurityStore();
const back = computed(() => (route.query.from === "fabricacion" ? { label: "Fabricación", name: "Fabricacion" } : { label: "Artículos", name: "Productos" }));
const canEdit = computed(() => security.hasPermission(PERM.CERTIFICATES_SETUP));
const canRegister = computed(() => security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canValidate = computed(() => security.hasPermission(PERM.CERTIFICATES_VALIDATE));
const mode = ref<Mode>("work");
const tab = ref("needs");
const go = (m: Mode) => { mode.value = m; tab.value = TABS[m][0].value; };
const needState = ref<NeedState | "OPEN" | "ALL">("OPEN");
const recordStatus = ref<RecordStatus | "ALL">("ALL");
const onlyPending = ref(false);
const loading = ref(true);
const loaded = ref(false);
const error = ref("");
const settings = ref<RetentionSettings>();
const needs = ref<Need[]>([]);
const records = ref<CertificateRecord[]>([]);
const receptions = ref<Reception[]>([]);
const incidents = ref<Incident[]>([]);
const types = ref<CertificateType[]>([]);
const board = ref<BoardRow[]>([]);
const controlShow = ref("OPEN");
const inspections = ref<InspectionRow[]>([]);
const inspectionShow = ref("OPEN");
const qualitySetup = ref<QualitySetup>();
const controls = ref<InstanceType<typeof DlgControles>>();
const classes = ref<ClassOption[]>([]);
const requirements = ref<ClassRequirement[]>([]);
const products = ref<ProductCertificates[]>([]);
const typePanel = ref<InstanceType<typeof TiposCertificado>>();
const classPanel = ref<InstanceType<typeof RequisitosClase>>();
const registering = ref<InstanceType<typeof DlgRegistrar>>();
const ficha = ref<InstanceType<typeof DlgFicha>>();
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [s, n, r, h, i, t, c, p, b, q, x] = await Promise.all([recordsApi.settings(), recordsApi.needs(), recordsApi.list(), recordsApi.receptions(), recordsApi.incidents(), certificatesApi.types(), certificatesApi.classes(), certificatesApi.products(), qualityApi.board(), qualityApi.setup(), qualityApi.inspections()]);
    inspections.value = x;
    board.value = b;
    qualitySetup.value = q;
    settings.value = s;
    needs.value = n;
    records.value = r;
    receptions.value = h;
    incidents.value = i;
    types.value = t;
    classes.value = c.classes;
    requirements.value = c.requirements;
    products.value = p;
    // Sin nada configurado ni en marcha, lo primero es configurar.
    if (!loaded.value && !t.length && !n.length) go("setup");
    loaded.value = true;
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    loading.value = false;
  }
}
const kpis = computed(() => {
  if (mode.value === "work") {
    const attend = board.value.reduce((n, b) => n + b.waiting + b.failed, 0), ask = needs.value.filter((n) => n.state === "PENDING").length, check = records.value.filter((r) => r.status === "RECEIVED").length, open = incidents.value.filter((i) => i.status === "OPEN").length, late = inspections.value.filter((x) => ["UNPLANNED", "NODATE", "LATE"].includes(x.situation)).length;
    return [
      { label: "Por pedir", value: ask, note: "A proveedores y laboratorios", icon: "pi pi-send", tone: ask ? "changed" : "done", active: tab.value === "needs" && needState.value === "PENDING", show: () => { tab.value = "needs"; needState.value = "PENDING"; } },
      { label: "Por validar", value: check, note: "Recibidos, sin revisar", icon: "pi pi-file-check", tone: "draft", active: tab.value === "records" && recordStatus.value === "RECEIVED", show: () => { tab.value = "records"; recordStatus.value = "RECEIVED"; } },
      { label: "Material retenido", value: receptions.value.length, note: "Entradas sin amparar del todo", icon: "pi pi-lock", tone: receptions.value.length ? "changed" : "done", active: tab.value === "held", show: () => { tab.value = "held"; } },
      { label: "Controles por atender", value: attend, note: "Por validar o no conformes", icon: "pi pi-list-check", tone: attend ? "alert" : "done", active: tab.value === "controls", show: () => { tab.value = "controls"; controlShow.value = "OPEN"; } },
      { label: "Inspecciones sin fecha", value: late, note: "Sin convocar o vencidas", icon: "pi pi-calendar-times", tone: late ? "changed" : "done", active: tab.value === "inspections" && inspectionShow.value === "DATE", show: () => { tab.value = "inspections"; inspectionShow.value = "DATE"; } },
      { label: "Incidencias abiertas", value: open, note: `${incidents.value.length} en total`, icon: "pi pi-exclamation-triangle", tone: open ? "alert" : "done", active: tab.value === "incidents", show: () => { tab.value = "incidents"; } },
    ];
  }
  const active = types.value.filter((t) => t.active).length, pending = products.value.filter((p) => p.state === "UNSET").length, exempt = products.value.filter((p) => p.state === "EXEMPT").length, withClass = new Set(requirements.value.filter((r) => !r.excluded).map((r) => r.classId)).size;
  return [
    { label: "Tipos activos", value: active, note: `${types.value.length} en total`, icon: "pi pi-verified", tone: "total", active: tab.value === "types", show: () => { tab.value = "types"; } },
    { label: "Clases con requisitos", value: withClass, note: "Los heredan sus artículos", icon: "pi pi-sitemap", tone: "templates", active: tab.value === "classes", show: () => { tab.value = "classes"; } },
    { label: "Artículos con certificado", value: products.value.length, note: exempt ? `${exempt === 1 ? "1 exento" : `${exempt} exentos`}` : "Tienen marcada la casilla", icon: "pi pi-box", tone: "draft", active: tab.value === "products" && !onlyPending.value, show: () => { tab.value = "products"; onlyPending.value = false; } },
    { label: "Sin configurar", value: pending, note: "Marcados, pero no dicen cuál", icon: "pi pi-exclamation-triangle", tone: pending ? "changed" : "done", active: tab.value === "products" && onlyPending.value, show: () => { tab.value = "products"; onlyPending.value = true; } },
  ];
});
const show = (id: number) => ficha.value?.show(id);
const register = (from: Need | (Reception & { reason: HoldReason })) => registering.value?.open({ typeId: from.typeId, typeName: from.typeName, supplierId: from.supplierId, supplier: from.supplier, scope: from.scope, needId: "needId" in from ? from.needId : from.id, ...("reason" in from ? { group: from.key.slice(0, from.key.lastIndexOf("|")), replaces: from.reason === "revoked" || from.reason === "rejected" } : {}) });
function registered(c: CertificateDetail) {
  toast.add({ severity: "success", summary: "Certificado registrado", detail: c.sameFile?.length ? `Ese mismo archivo ya estaba en ${c.sameFile.join(", ")}.` : "Queda por validar.", life: c.sameFile?.length ? 9000 : 4000 });
  void load();
  if (canValidate.value) show(c.id);
}
const switching = ref(false);
function toggle() {
  const on = !settings.value!.retention;
  confirm.require({
    header: on ? "Activar el control de certificados" : "Apagar el control de certificados", icon: "pi pi-exclamation-triangle", acceptLabel: on ? "Activar" : "Apagar", rejectLabel: "Cancelar", rejectProps: { severity: "secondary", text: true },
    message: on ? "Desde ahora, los pedidos a proveedor que se confirmen pedirán sus certificados y el material que entre sin validar quedará retenido según cada requisito. Las existencias, reservas y documentos anteriores no cambian." : "Los pedidos y las entradas nuevas dejarán de controlarse. Lo que ya está retenido seguirá así hasta que se valide o se retire.",
    accept: async () => {
      switching.value = true;
      try { settings.value = await recordsApi.saveSettings(on); toast.add({ severity: "success", summary: on ? "Control activado" : "Control apagado", life: 3500 }); }
      catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: certificateMessage(e), life: 7000 }); }
      finally { switching.value = false; }
    },
  });
}
onMounted(load);
</script>

<style scoped>
.ft-page { display: flex; flex-direction: column; gap: 14px; width: 100%; padding: 18px 16px 94px; }
.page-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dfe8c8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.toolbar-title { display: flex; align-items: center; gap: 15px; }
.toolbar-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #8eaf23, #536d12); }
.toolbar-icon i { font-size: 1.3rem; }
.breadcrumb { color: #5f790a; font-size: 0.76rem; font-weight: 700; }
.toolbar-title h1 { margin: 2px 0 0; font-size: 1.45rem; }
.toolbar-title p { margin: 3px 0 0; color: var(--p-text-muted-color); font-size: 0.88rem; }
.kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr)); gap: 0.7rem; }
.ft-soon { margin: 0.85rem 1rem 0; }
.kpi-card { display: flex; align-items: center; gap: 0.8rem; min-width: 0; padding: 0.85rem 0.95rem; border: 1px solid #dde4d1; border-radius: 12px; background: #fff; color: inherit; font: inherit; text-align: left; cursor: pointer; transition: border-color 0.15s, background-color 0.15s; }
.kpi-card:hover { border-color: #a9c43f; background: #fbfdf7; }
.kpi-card:focus-visible { outline: 2px solid #6f9c1f; outline-offset: 2px; }
.kpi-card[aria-pressed="true"] { border-color: #8eaf23; background: #f6faea; }
.kpi-icon { display: grid; place-items: center; width: 42px; height: 42px; flex: 0 0 42px; border-radius: 11px; }
.kpi-icon i { font-size: 1.1rem; }
.kpi-icon.total { background: #f1f6e0; color: #5f790a; }
.kpi-icon.done { background: #dcf7e7; color: #22774a; }
.kpi-icon.changed { background: #fdf0e3; color: #b3560f; }
.kpi-icon.draft { background: #f0f6ff; color: #2758a5; }
.kpi-icon.templates { background: #f2edff; color: #6941b8; }
.kpi-icon.alert { background: #fdeaea; color: #b42323; }
.toolbar-side { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.6rem; }
.ft-switch { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.25rem; }
.ft-soon :deep(.p-message-text) { flex: 1 1 auto; }
.kpi-text { display: grid; min-width: 0; }
.kpi-text small { font-size: 0.85rem; font-weight: 600; }
.kpi-text strong { font-size: 1.4rem; line-height: 1.25; }
.kpi-text em { color: var(--p-text-muted-color); font-size: 0.78rem; font-style: normal; line-height: 1.3; }
.data-panel { overflow: hidden; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.ft-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; padding: 0.35rem 1rem 0 0.5rem; border-bottom: 1px solid var(--p-content-border-color); }
.ft-head :deep(.p-tablist-tab-list) { border: 0; }
.ft-actions { display: inline-flex; align-items: center; gap: 0.35rem; }
.ft-body { padding: 0.85rem 1rem 0; }
.ft-body.flush { padding: 0; }
.ft-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.ft-empty i { color: #8eaf23; font-size: 2.2rem; }
.ft-empty p { margin: 0 0 0.5rem; max-width: 52ch; color: var(--p-text-muted-color); line-height: 1.5; }
@media (max-width: 1100px) { .kpi-grid { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); } }
@media (max-width: 640px) {
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kpi-card { gap: 0.6rem; padding: 0.7rem; }
  .kpi-text em { display: none; }
  .page-toolbar { flex-direction: column; align-items: flex-start; gap: 8px; }
}
</style>
