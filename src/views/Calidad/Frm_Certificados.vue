<template>
  <main class="ft-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-verified" aria-hidden="true"></i></span>
        <div><span class="breadcrumb">KiwiKERP / {{ back.label }}</span><h1>Calidad y certificados</h1><p>Qué certificados usa la empresa y a qué clases y artículos se exigen.</p></div>
      </div>
      <Button :label="back.label" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: back.name })" />
    </header>

    <section class="kpi-grid" aria-label="Resumen">
      <button v-for="k in kpis" :key="k.label" type="button" class="kpi-card" :aria-pressed="k.active" @click="k.show">
        <span class="kpi-icon" :class="k.tone"><i :class="k.icon" aria-hidden="true"></i></span>
        <span class="kpi-text"><small>{{ k.label }}</small><Skeleton v-if="loading && !loaded" width="2.5rem" height="1.4rem" /><strong v-else>{{ loaded ? k.value : "—" }}</strong><em>{{ k.note }}</em></span>
      </button>
    </section>

    <section class="data-panel">
      <div class="ft-head">
        <Tabs v-model:value="tab"><TabList><Tab value="types">Tipos de certificado</Tab><Tab value="classes">Requisitos por clase</Tab><Tab value="products">Artículos con certificado</Tab></TabList></Tabs>
        <span class="ft-actions"><Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Actualizar" v-tooltip.left="'Actualizar'" :loading="loading" @click="load" /><Button v-if="canEdit && loaded && tab !== 'products' && (tab === 'types' || types.length)" :label="tab === 'types' ? 'Nuevo tipo' : 'Nuevo requisito'" icon="pi pi-plus" size="small" @click="tab === 'types' ? typePanel?.create() : classPanel?.create()" /></span>
      </div>
      <Message severity="secondary" :closable="false" icon="pi pi-info-circle" class="ft-soon">Por ahora solo se prepara la configuración: todavía no se piden certificados al comprar ni se retiene material.</Message>
      <Message v-if="error" severity="error" :closable="false" class="m-3">{{ error }}</Message>
      <div class="ft-body">
        <Skeleton v-if="loading && !loaded" height="20rem" class="mb-3" />
        <template v-if="loaded">
          <TiposCertificado v-show="tab === 'types'" ref="typePanel" :types="types" :canEdit="canEdit" @changed="load" />
          <RequisitosClase v-show="tab === 'classes'" ref="classPanel" :types="types" :classes="classes" :requirements="requirements" :canEdit="canEdit" @changed="load" />
          <ArticulosCertificado v-show="tab === 'products'" :products="products" :onlyPending="onlyPending" @changed="load" />
        </template>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import Button from "primevue/button";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import Tabs from "primevue/tabs";
import { certificateMessage, certificatesApi, type CertificateType, type ClassOption, type ClassRequirement, type ProductCertificates } from "@/services/Calidad/certificatesApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import ArticulosCertificado from "./Pn_ArticulosCertificado.vue";
import RequisitosClase from "./Pn_RequisitosClase.vue";
import TiposCertificado from "./Pn_TiposCertificado.vue";

/** Calidad y certificados. Fase 1: tipos, requisitos de las clases y artículos que los necesitan. */
const router = useRouter();
const route = useRoute();
const back = computed(() => (route.query.from === "fabricacion" ? { label: "Fabricación", name: "Fabricacion" } : { label: "Artículos", name: "Productos" }));
const canEdit = computed(() => useSecurityStore().hasPermission(PERM.CERTIFICATES_SETUP));
const tab = ref("types");
const onlyPending = ref(false);
const loading = ref(true);
const loaded = ref(false);
const error = ref("");
const types = ref<CertificateType[]>([]);
const classes = ref<ClassOption[]>([]);
const requirements = ref<ClassRequirement[]>([]);
const products = ref<ProductCertificates[]>([]);
const typePanel = ref<InstanceType<typeof TiposCertificado>>();
const classPanel = ref<InstanceType<typeof RequisitosClase>>();
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [t, c, p] = await Promise.all([certificatesApi.types(), certificatesApi.classes(), certificatesApi.products()]);
    types.value = t;
    classes.value = c.classes;
    requirements.value = c.requirements;
    products.value = p;
    loaded.value = true;
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    loading.value = false;
  }
}
const kpis = computed(() => {
  const active = types.value.filter((t) => t.active).length, pending = products.value.filter((p) => !p.required).length, withClass = new Set(requirements.value.filter((r) => !r.excluded).map((r) => r.classId)).size;
  return [
    { label: "Tipos activos", value: active, note: `${types.value.length} en total`, icon: "pi pi-verified", tone: "total", active: tab.value === "types", show: () => { tab.value = "types"; } },
    { label: "Clases con requisitos", value: withClass, note: "Los heredan sus artículos", icon: "pi pi-sitemap", tone: "templates", active: tab.value === "classes", show: () => { tab.value = "classes"; } },
    { label: "Artículos con certificado", value: products.value.length, note: "Tienen marcada la casilla", icon: "pi pi-box", tone: "draft", active: tab.value === "products" && !onlyPending.value, show: () => { tab.value = "products"; onlyPending.value = false; } },
    { label: "Sin configurar", value: pending, note: "Marcados, pero no dicen cuál", icon: "pi pi-exclamation-triangle", tone: pending ? "changed" : "done", active: tab.value === "products" && onlyPending.value, show: () => { tab.value = "products"; onlyPending.value = true; } },
  ];
});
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
.kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.7rem; }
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
