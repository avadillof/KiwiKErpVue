<template>
  <main class="ft-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-verified" aria-hidden="true"></i></span>
        <div><span class="breadcrumb">KiwiKERP / {{ back.label }}</span><h1>Calidad y certificados</h1><p>Proveedores, inspectores externos y pruebas de fábrica, cada cosa por separado.</p></div>
      </div>
      <div class="toolbar-side"><Button v-if="!manufacturing" label="Configuración" icon="pi pi-cog" text severity="secondary" @click="configure" /><Button :label="back.label" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: back.name })" /></div>
    </header>

    <section class="ft-body" aria-label="Seguimiento">
      <Message v-if="error" severity="error" :closable="false" class="mb-3">{{ error }} <Button v-if="!loaded" label="Reintentar" size="small" text :loading="loading" @click="load" /></Message>
      <Skeleton v-if="loading && !loaded" height="30rem" />
      <SeccionesFicha v-if="loaded" v-model="tab" :sections="sections">
        <template v-for="s in sections" :key="s.key" #[`${s.key}-actions`]>
          <span class="ft-actions"><Button v-for="p in open(s.key)" :key="p.many" :label="pendingText(p)" size="small" outlined severity="secondary" @click="p.show" /><Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Actualizar" v-tooltip.left="'Actualizar'" :loading="loading" @click="load" /></span>
        </template>
        <template #needs>
          <CertificadosApagados v-if="settings && !settings.retention" :settings="settings" :canEdit="canEdit" @configure="configure" />
          <NecesidadesCertificado v-model:state="needState" :needs="needs" :receptions="receptions" :active="!!settings?.retention" :canRegister="canRegister" :canValidate="canValidate" @changed="load" @register="register" @open="show" />
        </template>
        <template #records>
          <CertificadosApagados v-if="settings && !settings.retention" :settings="settings" :canEdit="canEdit" @configure="configure" />
          <CertificadosRecibidos v-model:status="recordStatus" :records="records" @open="show" @document="(c) => ficha?.openDocument(c)" />
        </template>
        <template #held>
          <CertificadosApagados v-if="settings && !settings.retention" :settings="settings" :canEdit="canEdit" @configure="configure" />
          <MaterialRetenido :receptions="receptions" :canRegister="canRegister" :canValidate="canValidate" @changed="load" @register="register" />
        </template>
        <template #inspections><InspeccionesExternas v-model:show="inspectionShow" :rows="inspections" :canManage="canManage" @tests="showTests" @report="(r) => reporting?.open({ orderId: r.orderId, body: r.body, testedOn: r.performedOn })" @open="(order, control) => controls?.show(order, { controlId: control })" /></template>
        <template #reports><ActasInspeccion v-model:mode="reportMode" v-model:show="reportShow" :rows="reports" :submissions="submissions" @review="(s) => revising?.show(s)" :canManage="canManage" @open="(id) => act?.show(id)" @document="seeReport" @register="reporting?.open()" /></template>
        <template #controls><ControlesOrdenes v-model:show="controlShow" :rows="board" @tests="showTests" @open="(order, control) => controls?.show(order, { controlId: control })" /></template>
        <template #own><CertificadosPropios v-model:mode="ownMode" v-model:status="ownStatus" :records="ownRecords" :missing="ownMissing" :canPrepare="canPrepare" @open="(id) => propio?.show(id)" @prepare="prepare" /></template>
        <template #incidents><IncidenciasCalidad :incidents="incidents" :canValidate="canValidate" @changed="load" @open="show" @controls="(order) => controls?.show(order)" /></template>
        <template #tests><EnsayosPorSerie ref="tests" /></template>
        <template #products>
          <CertificadosApagados v-if="settings && !settings.retention" :settings="settings" :canEdit="canEdit" @configure="configure" />
          <ArticulosCertificado v-model:onlyPending="onlyPending" :products="products" @changed="load" />
        </template>
      </SeccionesFicha>
    </section>
    <DlgPropio ref="propio" @changed="load" />
    <DlgPreparar ref="preparing" @saved="prepared" />
    <DlgRegistrar ref="registering" @saved="registered" />
    <DlgControles ref="controls" @changed="load" />
    <DlgPaginas ref="pages" />
    <DlgActa ref="reporting" @saved="reported" />
    <DlgRevisar ref="revising" :canManage="canManage" @accepted="(r) => { reportMode = 'reports'; reported(r); }" @returned="(list) => { submissions = list; toast.add({ severity: 'success', summary: 'Acta devuelta', detail: 'El inspector lo verá en el Portal.', life: 4000 }); }" @analyzing="(list) => { submissions = list; looks = 0; toast.add({ severity: 'info', summary: 'Analizando el archivo otra vez', life: 4000 }); }" />
    <DlgFichaActa ref="act" @changed="load" @control="(order, control, unit) => controls?.show(order, { controlId: control, unitId: unit })" />
    <DlgFicha ref="ficha" :canRegister="canRegister" :canValidate="canValidate" @changed="load" />
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import Button from "primevue/button";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import { useToast } from "primevue/usetoast";
import { certificateMessage, certificatesApi, type ProductCertificates } from "@/services/Calidad/certificatesApi";
import { recordsApi, type CertificateDetail, type CertificateRecord, type HoldReason, type Incident, type Need, type NeedState, type Reception, type RecordStatus, type RetentionSettings } from "@/services/Calidad/certificateRecordsApi";
import { ownApi, type OwnCertificate, type OwnDetail, type OwnMissing, type OwnStatus } from "@/services/Calidad/ownCertificatesApi";
import { isTracking, pendingText, trackingSections, type Pending, type TrackingKey } from "@/services/Calidad/trackingSections";
import { MODULES, PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import { isReviewable, qualityApi, type BoardRow, type InspectionRow, type PortalSubmission, type TestOrder } from "@/services/Calidad/qualityControlsApi";
import type { ReportDetail, ReportRow } from "@/services/Calidad/inspectionReports";
import SeccionesFicha from "@/views/Frm_Products/Pn_SeccionesFicha.vue";
import CertificadosApagados from "./Pn_CertificadosApagados.vue";
import DlgPaginas from "./Dlg_PaginasSeguras.vue";
import ActasInspeccion from "./Pn_ActasInspeccion.vue";
import CertificadosPropios from "./Pn_CertificadosPropios.vue";
import DlgPropio from "./Dlg_CertificadoPropio.vue";
import DlgPreparar from "./Dlg_PrepararCertificado.vue";
import DlgActa from "./Dlg_ActaInspeccion.vue";
import DlgFichaActa from "./Dlg_FichaActa.vue";
import DlgRevisar from "./Dlg_RevisarEnvio.vue";
import ArticulosCertificado from "./Pn_ArticulosCertificado.vue";
import ControlesOrdenes from "./Pn_ControlesOrdenes.vue";
import DlgControles from "./Dlg_ControlesOF.vue";
import CertificadosRecibidos from "./Pn_CertificadosRecibidos.vue";
import DlgFicha from "./Dlg_FichaCertificado.vue";
import DlgRegistrar from "./Dlg_RegistrarCertificado.vue";
import EnsayosPorSerie from "./Pn_EnsayosPorSerie.vue";
import InspeccionesExternas from "./Pn_InspeccionesExternas.vue";
import IncidenciasCalidad from "./Pn_IncidenciasCalidad.vue";
import MaterialRetenido from "./Pn_MaterialRetenido.vue";
import NecesidadesCertificado from "./Pn_NecesidadesCertificado.vue";

/** Calidad y certificados: el día a día. Qué falta, qué ha llegado, qué está retenido y qué hay que decidir. */
const router = useRouter();
const route = useRoute();
const toast = useToast();
const security = useSecurityStore();
const back = computed(() => (route.query.from === "fabricacion" ? { label: "Fabricación", name: "Fabricacion" } : { label: "Artículos", name: "Productos" }));
const canEdit = computed(() => security.hasPermission(PERM.CERTIFICATES_SETUP));
const canRegister = computed(() => security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canValidate = computed(() => security.hasPermission(PERM.CERTIFICATES_VALIDATE));
const tab = ref<string>("needs");
/** La configuración está en Fabricación. Sin ese módulo se entra desde aquí. */
const manufacturing = computed(() => security.hasPermission(PERM.MANUFACTURING_ACCESS) && security.isApplicationModuleEnabled(MODULES.MANUFACTURING));
const configure = () => router.push({ name: "CalidadConfiguracion", query: route.query });
const needState = ref<NeedState | "OPEN" | "ALL">("OPEN");
const recordStatus = ref<RecordStatus | "ALL">("RECEIVED");
const loading = ref(true);
const loaded = ref(false);
const error = ref("");
const settings = ref<RetentionSettings>();
const needs = ref<Need[]>([]);
const records = ref<CertificateRecord[]>([]);
const receptions = ref<Reception[]>([]);
const incidents = ref<Incident[]>([]);
const products = ref<ProductCertificates[]>([]);
const onlyPending = ref(false);
/** Marcados «Con certificado» sin que nadie haya decidido qué se les pide. */
const unset = computed(() => products.value.filter((p) => p.state === "UNSET").length);
const board = ref<BoardRow[]>([]);
const controlShow = ref("OPEN");
const inspections = ref<InspectionRow[]>([]);
const inspectionShow = ref("OPEN");
const reports = ref<ReportRow[]>([]);
/** Actas que los inspectores envían desde el Portal. */
const submissions = ref<PortalSubmission[]>([]);
const reportMode = ref<"reports" | "inbox">("reports");
const reportShow = ref("WAITING");
const revising = ref<InstanceType<typeof DlgRevisar>>();
const toReview = computed(() => submissions.value.filter(isReviewable).length);
const ownRecords = ref<OwnCertificate[]>([]);
const ownMissing = ref<OwnMissing[]>([]);
const ownMode = ref<"records" | "missing">("records");
const ownStatus = ref<OwnStatus | "ALL" | "OPEN" | "BROKEN">("ALL");
const canPrepare = computed(() => security.hasPermission(PERM.OWN_CERTIFICATES_PREPARE));
const propio = ref<InstanceType<typeof DlgPropio>>();
const preparing = ref<InstanceType<typeof DlgPreparar>>();
function prepare(from?: { productId: number; typeId: number; orderId: number }) {
  const m = from && ownMissing.value.find((x) => x.orderId === from.orderId && x.typeId === from.typeId);
  void preparing.value?.open(m ? { product: { id: m.productId, code: m.productCode, description: m.product, className: "" }, typeId: m.typeId, orderId: m.orderId } : {});
}
function prepared(d: OwnDetail) { toast.add({ severity: "success", summary: `${d.code} creado`, detail: "Queda en borrador.", life: 4000 }); void load(); propio.value?.start(d); }
const reporting = ref<InstanceType<typeof DlgActa>>();
const act = ref<InstanceType<typeof DlgFichaActa>>();
/** Lo de un organismo externo lo registra quien lleva los certificados, o Calidad. */
const canManage = computed(() => canRegister.value || security.hasPermission(PERM.QUALITY_RESOLVE));
function reported(r: ReportDetail) { toast.add({ severity: "success", summary: `Acta ${r.reference} registrada`, life: 4000 }); void load(); act.value?.show(r.id); }
const pages = ref<InstanceType<typeof DlgPaginas>>();
async function seeReport(id: number) { try { await pages.value?.show(id, `Acta ${reports.value.find((r) => r.id === id)?.reference ?? ""}`.trim()); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido abrir", detail: certificateMessage(e), life: 6000 }); } }
const controls = ref<InstanceType<typeof DlgControles>>();
const tests = ref<InstanceType<typeof EnsayosPorSerie>>();
function showTests(o: TestOrder) { tab.value = "tests"; tests.value?.show(o); }
const registering = ref<InstanceType<typeof DlgRegistrar>>();
const ficha = ref<InstanceType<typeof DlgFicha>>();
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [s, n, r, h, i, b, x, p, a, o, m] = await Promise.all([recordsApi.settings(), recordsApi.needs(), recordsApi.list(), recordsApi.receptions(), recordsApi.incidents(), qualityApi.board(), qualityApi.inspections(), certificatesApi.products(), qualityApi.reports(), ownApi.list(), ownApi.missing()]);
    ownRecords.value = o;
    ownMissing.value = m;
    reports.value = a;
    products.value = p;
    inspections.value = x;
    board.value = b;
    settings.value = s;
    needs.value = n;
    records.value = r;
    receptions.value = h;
    incidents.value = i;
    loaded.value = true;
    // Con un Back anterior no existe; sin permiso, no se ve.
    submissions.value = canManage.value ? await qualityApi.submissions().catch(() => []) : [];
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    loading.value = false;
  }
}
/** Lo que hay por atender en cada apartado. Lo más grave, primero: es lo que se lee en el menú. */
const pending = computed<Partial<Record<TrackingKey, Pending[]>>>(() => {
  const count = <T,>(all: T[], ok: (x: T) => boolean) => all.filter(ok).length;
  const late = (x: InspectionRow) => ["UNPLANNED", "NODATE", "LATE"].includes(x.situation) || (x.situation === "PERFORMED" && (!x.expected || x.late));
  const own = (status: OwnStatus | "OPEN" | "BROKEN") => () => { ownMode.value = "records"; ownStatus.value = status; };
  return {
    needs: [{ value: count(needs.value, (n) => n.state === "PENDING"), one: "por pedir", many: "por pedir", show: () => { needState.value = "PENDING"; } }],
    records: [{ value: count(records.value, (r) => r.status === "RECEIVED"), one: "por validar", many: "por validar", show: () => { recordStatus.value = "RECEIVED"; } }],
    held: [{ value: receptions.value.length, one: "entrada retenida", many: "entradas retenidas", show: () => {} }],
    inspections: [
      { value: count(inspections.value, (x) => x.failed > 0), one: "no conforme", many: "no conformes", show: () => { inspectionShow.value = "FAILED"; } },
      { value: count(inspections.value, late), one: "sin fecha o vencida", many: "sin fecha o vencidas", show: () => { inspectionShow.value = "DATE"; } },
    ],
    reports: [
      { value: toReview.value, one: "del Portal por revisar", many: "del Portal por revisar", show: () => { reportMode.value = "inbox"; } },
      { value: count(reports.value, (r) => r.waiting > 0), one: "por validar", many: "por validar", show: () => { reportMode.value = "reports"; reportShow.value = "WAITING"; } },
    ],
    controls: [
      { value: board.value.reduce((n, b) => n + b.failed, 0), one: "no conforme", many: "no conformes", show: () => { controlShow.value = "failed"; } },
      { value: board.value.reduce((n, b) => n + b.waiting, 0), one: "por validar", many: "por validar", show: () => { controlShow.value = "waiting"; } },
    ],
    own: [
      { value: count(ownRecords.value, (c) => c.problems.length > 0), one: "con una evidencia que no vale", many: "con evidencias que no valen", show: own("BROKEN") },
      { value: ownMissing.value.length, one: "falta emitir", many: "faltan por emitir", show: () => { ownMode.value = "missing"; } },
      { value: count(ownRecords.value, (c) => c.status === "REVIEW" || c.status === "SIGNING"), one: "en trámite", many: "en trámite", show: own("OPEN") },
    ],
    incidents: [{ value: count(incidents.value, (i) => i.status === "OPEN"), one: "abierta", many: "abiertas", show: () => {} }],
    products: [{ value: unset.value, one: "sin configurar", many: "sin configurar", show: () => { onlyPending.value = true; } }],
  };
});
const sections = computed(() => trackingSections(pending.value));
/** Los atajos que filtran la lista. Donde solo se ve lo pendiente no hacen falta. */
const open = (key: string) => (key === "held" || key === "incidents" ? [] : pending.value[key as TrackingKey] ?? []).filter((p) => p.value > 0);
const show = (id: number) => ficha.value?.show(id);
const register = (from: Need | (Reception & { reason: HoldReason })) => registering.value?.open({ typeId: from.typeId, typeName: from.typeName, supplierId: from.supplierId, supplier: from.supplier, scope: from.scope, needId: "needId" in from ? from.needId : from.id, ...("reason" in from ? { group: from.key.slice(0, from.key.lastIndexOf("|")), replaces: from.reason === "revoked" || from.reason === "rejected" } : {}) });
function registered(c: CertificateDetail) {
  toast.add({ severity: "success", summary: "Certificado registrado", detail: c.sameFile?.length ? `Ese mismo archivo ya estaba en ${c.sameFile.join(", ")}.` : "Queda por validar.", life: c.sameFile?.length ? 9000 : 4000 });
  void load();
  if (canValidate.value) show(c.id);
}
/** Mientras se analiza un acta recién llegada, se mira de vez en cuando; lo demás no se recarga. */
let looks = 0;
const timer = window.setInterval(async () => {
  if (looks >= 60 || document.hidden || loading.value || tab.value !== "reports" || !submissions.value.some((s) => s.status === "SENT" && s.analysis?.state === "WAITING")) return;
  looks++;
  submissions.value = await qualityApi.submissions().catch(() => submissions.value);
  revising.value?.refresh(submissions.value);
}, 10000);
onBeforeUnmount(() => window.clearInterval(timer));
onMounted(async () => {
  if (isTracking(route.query.tab)) tab.value = route.query.tab;
  await load();
  if (tab.value === "reports" && toReview.value) reportMode.value = "inbox";
});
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
.toolbar-side { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.6rem; }
/* Alto de las listas: llegan hasta el pie sin desplazar la página. */
.ft-body { --quality-height: clamp(380px, calc(100dvh - 370px), 860px); }
.ft-actions { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.4rem; }
@media (max-width: 640px) {
  .page-toolbar { flex-direction: column; align-items: flex-start; gap: 8px; }
}
</style>
