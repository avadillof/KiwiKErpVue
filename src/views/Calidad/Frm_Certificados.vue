<template>
  <main class="ft-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-verified" aria-hidden="true"></i></span>
        <div><span class="breadcrumb">KiwiKERP / {{ back.label }}</span><h1>Calidad y certificados</h1><p>Proveedores, inspectores externos y pruebas de fábrica, cada cosa por separado.</p></div>
      </div>
      <div class="toolbar-side"><Button v-if="!manufacturing" label="Configuración" icon="pi pi-cog" text severity="secondary" @click="configure" /><Button :label="back.label" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: back.name })" /></div>
    </header>

    <section class="ar-grid" aria-label="Qué quieres seguir">
      <article v-for="a in areas" :key="a.key" class="ar-card" :class="{ on: a.key === area.key }">
        <button type="button" class="ar-main" :aria-pressed="a.key === area.key" @click="go(a)">
          <span class="ar-icon" :class="a.key"><i :class="a.icon" aria-hidden="true"></i></span>
          <span class="ar-text"><strong>{{ a.label }}</strong><small>{{ a.note }}</small></span>
        </button>
        <ul>
          <li v-for="f in a.figures" :key="f.label"><button type="button" :aria-label="`${f.label}: ${loaded ? f.value : 'cargando'}`" @click="f.show"><span>{{ f.label }}</span><Skeleton v-if="loading && !loaded" width="1.5rem" height="1rem" /><b v-else :class="f.value ? f.tone : 'none'">{{ loaded ? f.value : "—" }}</b></button></li>
        </ul>
      </article>
    </section>

    <section class="data-panel">
      <div class="ft-head">
        <Tabs v-model:value="tab" scrollable><TabList><Tab v-for="t in area.tabs" :key="t" :value="t"><span class="ft-tab">{{ TABS[t] }}<Badge v-if="t === 'products' && unset" :value="unset" severity="warn" v-tooltip.top="`${unset} sin configurar`" :aria-label="`${unset} sin configurar`" /><Badge v-if="t === 'reports' && toReview" :value="toReview" severity="info" v-tooltip.top="`${toReview} por revisar`" :aria-label="`${toReview} por revisar`" /></span></Tab></TabList></Tabs>
        <span class="ft-actions"><Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Actualizar" v-tooltip.left="'Actualizar'" :loading="loading" @click="load" /></span>
      </div>
      <Message v-if="settings && !settings.retention && (area.key === 'supplier' || tab === 'products' || tab === 'incidents')" severity="warn" :closable="false" icon="pi pi-power-off" class="ft-soon"><span class="ft-switch"><span><b>El control de certificados está apagado.</b> Los pedidos no piden certificados y el material nuevo entra sin retener.<template v-if="settings.batches"> Lo que ya estaba retenido sigue así.</template></span><Button v-if="canEdit" label="Ir a la configuración" size="small" @click="configure" /></span></Message>
      <Message v-if="error" severity="error" :closable="false" class="m-3">{{ error }}</Message>
      <div class="ft-body">
        <Skeleton v-if="loading && !loaded" height="20rem" class="mb-3" />
        <template v-if="loaded">
          <NecesidadesCertificado v-show="tab === 'needs'" v-model:state="needState" :needs="needs" :receptions="receptions" :active="!!settings?.retention" :canRegister="canRegister" :canValidate="canValidate" @changed="load" @register="register" @open="show" />
          <CertificadosRecibidos v-show="tab === 'records'" v-model:status="recordStatus" :records="records" @open="show" @document="(c) => ficha?.openDocument(c)" />
          <CertificadosPropios v-show="tab === 'own'" v-model:mode="ownMode" v-model:status="ownStatus" :records="ownRecords" :missing="ownMissing" :canPrepare="canPrepare" @open="(id) => propio?.show(id)" @prepare="prepare" />
          <ArticulosCertificado v-show="tab === 'products'" v-model:onlyPending="onlyPending" :products="products" @changed="load" />
          <MaterialRetenido v-show="tab === 'held'" :receptions="receptions" :canRegister="canRegister" :canValidate="canValidate" @changed="load" @register="register" />
          <ControlesOrdenes v-show="tab === 'controls'" v-model:show="controlShow" :rows="board" @tests="showTests" @open="(order, control) => controls?.show(order, { controlId: control })" />
          <InspeccionesExternas v-show="tab === 'inspections'" v-model:show="inspectionShow" :rows="inspections" :canManage="canManage" @tests="showTests" @report="(r) => reporting?.open({ orderId: r.orderId, body: r.body, testedOn: r.performedOn })" @open="(order, control) => controls?.show(order, { controlId: control })" />
          <ActasInspeccion v-show="tab === 'reports'" v-model:mode="reportMode" v-model:show="reportShow" :rows="reports" :submissions="submissions" @review="(s) => revising?.show(s)" :canManage="canManage" @open="(id) => act?.show(id)" @document="seeReport" @register="reporting?.open()" />
          <EnsayosPorSerie v-show="tab === 'tests'" ref="tests" />
          <IncidenciasCalidad v-show="tab === 'incidents'" :incidents="incidents" :canValidate="canValidate" @changed="load" @open="show" @controls="(order) => controls?.show(order)" />
        </template>
      </div>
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
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Badge from "primevue/badge";
import Button from "primevue/button";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import Tabs from "primevue/tabs";
import { useToast } from "primevue/usetoast";
import { certificateMessage, certificatesApi, type ProductCertificates } from "@/services/Calidad/certificatesApi";
import { recordsApi, type CertificateDetail, type CertificateRecord, type HoldReason, type Incident, type Need, type NeedState, type Reception, type RecordStatus, type RetentionSettings } from "@/services/Calidad/certificateRecordsApi";
import { ownApi, type OwnCertificate, type OwnDetail, type OwnMissing, type OwnStatus } from "@/services/Calidad/ownCertificatesApi";
import { ORIGIN, type Origin } from "@/services/Calidad/origins";
import { MODULES, PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import { isReviewable, qualityApi, type BoardRow, type InspectionRow, type PortalSubmission, type TestOrder } from "@/services/Calidad/qualityControlsApi";
import type { ReportDetail, ReportRow } from "@/services/Calidad/inspectionReports";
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
const TABS = { needs: "Lo que falta", records: "Certificados recibidos", held: "Material retenido", inspections: "Inspecciones", reports: "Actas", controls: "Controles en fábrica", own: "Certificados propios", incidents: "Incidencias", tests: "Ensayos por serie", products: "Artículos" };
type TabKey = keyof typeof TABS;
const router = useRouter();
const route = useRoute();
const toast = useToast();
const security = useSecurityStore();
const back = computed(() => (route.query.from === "fabricacion" ? { label: "Fabricación", name: "Fabricacion" } : { label: "Artículos", name: "Productos" }));
const canEdit = computed(() => security.hasPermission(PERM.CERTIFICATES_SETUP));
const canRegister = computed(() => security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canValidate = computed(() => security.hasPermission(PERM.CERTIFICATES_VALIDATE));
const tab = ref<TabKey>("needs");
/** La configuración está en Fabricación. Sin ese módulo se entra desde aquí. */
const manufacturing = computed(() => security.hasPermission(PERM.MANUFACTURING_ACCESS) && security.isApplicationModuleEnabled(MODULES.MANUFACTURING));
const configure = () => router.push({ name: "CalidadConfiguracion", query: route.query });
const needState = ref<NeedState | "OPEN" | "ALL">("OPEN");
const recordStatus = ref<RecordStatus | "ALL">("ALL");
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
const reportShow = ref("ALL");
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
type Figure = { label: string; value: number; tone: "warn" | "info" | "bad"; show: () => void };
type Area = { key: Origin | "general"; label: string; note: string; icon: string; tabs: TabKey[]; figures: Figure[] };
/** Cada cosa, con quien la hace. Las cifras llevan a su lista ya filtrada. */
const areas = computed<Area[]>(() => {
  const count = <T,>(all: T[], ok: (x: T) => boolean) => all.filter(ok).length;
  const late = (x: InspectionRow) => ["UNPLANNED", "NODATE", "LATE"].includes(x.situation) || (x.situation === "PERFORMED" && (!x.expected || x.late));
  const own = (status: OwnStatus | "OPEN" | "BROKEN") => () => { tab.value = "own"; ownMode.value = "records"; ownStatus.value = status; };
  const factory = (show: "waiting" | "failed") => () => { tab.value = "controls"; controlShow.value = show; };
  return [
    { key: "supplier", ...ORIGIN.supplier, note: "Certificados del material que compras", tabs: ["needs", "records", "held"], figures: [
      { label: "Por pedir", value: count(needs.value, (n) => n.state === "PENDING"), tone: "warn", show: () => { tab.value = "needs"; needState.value = "PENDING"; } },
      { label: "Por validar", value: count(records.value, (r) => r.status === "RECEIVED"), tone: "info", show: () => { tab.value = "records"; recordStatus.value = "RECEIVED"; } },
      { label: "Material retenido", value: receptions.value.length, tone: "warn", show: () => { tab.value = "held"; } },
    ] },
    { key: "inspector", ...ORIGIN.inspector, note: "Inspecciones, laboratorios y actas", tabs: ["inspections", "reports"], figures: [
      { label: "Sin convocar o vencidas", value: count(inspections.value, late), tone: "warn", show: () => { tab.value = "inspections"; inspectionShow.value = "DATE"; } },
      { label: "Actas por validar", value: count(reports.value, (r) => r.waiting > 0), tone: "info", show: () => { tab.value = "reports"; reportMode.value = "reports"; reportShow.value = "WAITING"; } },
      { label: "No conformes", value: count(inspections.value, (x) => x.failed > 0), tone: "bad", show: () => { tab.value = "inspections"; inspectionShow.value = "FAILED"; } },
      ...(submissions.value.length ? [{ label: "Recibidas del Portal", value: toReview.value, tone: "info" as const, show: () => { tab.value = "reports"; reportMode.value = "inbox"; } }] : []),
    ] },
    { key: "internal", ...ORIGIN.internal, note: "Controles y ensayos que haces en fábrica", tabs: ["controls"], figures: [
      { label: "Por validar", value: board.value.reduce((n, b) => n + b.waiting, 0), tone: "info", show: factory("waiting") },
      { label: "No conformes", value: board.value.reduce((n, b) => n + b.failed, 0), tone: "bad", show: factory("failed") },
    ] },
    { key: "own", ...ORIGIN.own, note: "Los que emite tu empresa", tabs: ["own"], figures: [
      { label: "Falta emitir", value: ownMissing.value.length, tone: "warn", show: () => { tab.value = "own"; ownMode.value = "missing"; } },
      { label: "Por validar, firmar o emitir", value: count(ownRecords.value, (c) => c.status === "REVIEW" || c.status === "SIGNING"), tone: "info", show: own("OPEN") },
      { label: "Con una evidencia que no vale", value: count(ownRecords.value, (c) => c.problems.length > 0), tone: "bad", show: own("BROKEN") },
    ] },
    { key: "general", label: "Todo junto", note: "Incidencias, series y artículos", icon: "pi pi-th-large", tabs: ["incidents", "tests", "products"], figures: [
      { label: "Incidencias abiertas", value: count(incidents.value, (i) => i.status === "OPEN"), tone: "bad", show: () => { tab.value = "incidents"; } },
      { label: "Artículos sin configurar", value: unset.value, tone: "warn", show: () => { tab.value = "products"; onlyPending.value = true; } },
    ] },
  ];
});
const area = computed(() => areas.value.find((a) => a.tabs.includes(tab.value))!);
/** Al volver a un grupo se sigue donde se dejó. */
const seen: Partial<Record<Area["key"], TabKey>> = {};
watch(tab, (now) => { seen[area.value.key] = now; });
const go = (a: Area) => { if (a.key !== area.value.key) tab.value = seen[a.key] ?? a.tabs[0]!; };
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
  if (String(route.query.tab) in TABS) tab.value = String(route.query.tab) as TabKey;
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
.ft-soon { margin: 0.85rem 1rem 0; }
.ar-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16.5rem), 1fr)); gap: 0.7rem; }
.ar-card { display: flex; flex-direction: column; min-width: 0; overflow: hidden; border: 1px solid #dde4d1; border-radius: 12px; background: #fff; transition: border-color 0.15s, background-color 0.15s; }
.ar-card:hover { border-color: #a9c43f; }
.ar-card.on { border-color: #8eaf23; background: #f6faea; box-shadow: inset 0 3px 0 #8eaf23; }
.ar-card button { border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ar-card button:focus-visible { outline: 2px solid #6f9c1f; outline-offset: -2px; }
.ar-main { display: flex; align-items: center; gap: 0.75rem; padding: 0.85rem 0.95rem 0.6rem; }
.ar-icon { display: grid; place-items: center; width: 40px; height: 40px; flex: 0 0 40px; border-radius: 11px; background: #eef1f4; color: #46515f; }
.ar-icon.supplier { background: #e8f1ff; color: #2758a5; }
.ar-icon.inspector { background: #f2edff; color: #6941b8; }
.ar-icon.internal { background: #fdf0e3; color: #a84f0c; }
.ar-icon.own { background: #eaf3cf; color: #536d12; }
.ar-text { display: grid; min-width: 0; }
.ar-text strong { font-size: 1rem; }
.ar-text small { color: var(--p-text-muted-color); font-size: 0.8rem; line-height: 1.3; }
.ar-card ul { display: grid; margin: 0; padding: 0 0.45rem 0.5rem; list-style: none; }
.ar-card li button { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; width: 100%; padding: 0.3rem 0.5rem; border-radius: 7px; font-size: 0.86rem; }
.ar-card li button:hover { background: #eef5d8; }
.ar-card li b { min-width: 1.6rem; font-size: 0.95rem; text-align: right; }
.ar-card li b.none { color: var(--p-text-muted-color); font-weight: 500; }
.ar-card li b.warn { color: #a84f0c; }
.ar-card li b.info { color: #2758a5; }
.ar-card li b.bad { color: #b42323; }
.toolbar-side { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.6rem; }
.ft-switch { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.25rem; }
.ft-soon :deep(.p-message-text) { flex: 1 1 auto; }
.data-panel { overflow: hidden; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.ft-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; padding: 0.35rem 1rem 0 0.5rem; border-bottom: 1px solid var(--p-content-border-color); }
.ft-head > :first-child { min-width: 0; }
.ft-head :deep(.p-tablist-tab-list) { border: 0; }
.ft-actions { display: inline-flex; align-items: center; gap: 0.35rem; }
.ft-tab { display: inline-flex; align-items: center; gap: 0.45rem; }
.ft-body { padding: 0.85rem 1rem 0; }
.ft-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.ft-empty i { color: #8eaf23; font-size: 2.2rem; }
.ft-empty p { margin: 0 0 0.5rem; max-width: 52ch; color: var(--p-text-muted-color); line-height: 1.5; }
@media (max-width: 640px) {
  .page-toolbar { flex-direction: column; align-items: flex-start; gap: 8px; }
}
</style>
