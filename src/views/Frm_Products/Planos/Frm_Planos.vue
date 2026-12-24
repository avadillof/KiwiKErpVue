<template>
  <main class="ft-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-compass" aria-hidden="true"></i></span>
        <div><span class="breadcrumb">KiwiKERP / Datos maestros / Artículos</span><h1>Planos</h1><p>Planos en PDF de los artículos, por categorías y con sus revisiones.</p></div>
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
        <Tabs v-model:value="tab"><TabList><Tab value="drawings">Planos de artículos</Tab><Tab value="categories">Categorías</Tab></TabList></Tabs>
        <Button v-if="canEdit && loaded" :label="tab === 'drawings' ? 'Nuevo plano' : 'Nueva categoría'" icon="pi pi-plus" size="small" @click="tab === 'drawings' ? list?.create() : categoryPanel?.create()" />
      </div>
      <Message v-if="error" severity="error" :closable="false" class="m-3">{{ error }}</Message>
      <div v-show="tab === 'drawings'" class="ft-body">
        <div v-if="loaded && !drawings.length" class="ft-empty"><i class="pi pi-compass" aria-hidden="true"></i><b>Todavía no hay planos</b><p>Sube el primero en PDF y elige su categoría y los artículos que lo usan. También puedes hacerlo desde cada artículo, en «Documentación».</p><Button v-if="canEdit" label="Nuevo plano" outlined size="small" @click="list?.create()" /></div>
        <Skeleton v-if="loading && !loaded" height="20rem" class="mb-3" />
        <ListaPlanos v-show="drawings.length" ref="list" full :drawings="drawings" :categories="categories" :state="state" @changed="load">
          <template #filters><Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Actualizar" v-tooltip.left="'Actualizar'" :loading="loading" @click="load" /></template>
        </ListaPlanos>
      </div>
      <CategoriasPlanos v-if="loaded" v-show="tab === 'categories'" ref="categoryPanel" :categories="categories" :canEdit="canEdit" @changed="load" />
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
import { PERM } from "@/services/Frm_Main/permissions";
import { drawingMessage, drawingsApi, type Drawing, type DrawingCategory } from "@/services/Productos/drawingsApi";
import { useSecurityStore } from "@/stores/securityStore";
import CategoriasPlanos from "./Pn_CategoriasPlanos.vue";
import ListaPlanos from "./Pn_ListaPlanos.vue";

/** Todos los planos de la empresa y las categorías con las que se clasifican. */
const router = useRouter();
const route = useRoute();
const back = computed(() => (route.query.from === "fabricacion" ? { label: "Fabricación", name: "Fabricacion" } : { label: "Artículos", name: "Productos" }));
const canEdit = computed(() => useSecurityStore().hasPermission(PERM.DRAWINGS_EDIT));
const tab = ref("drawings");
const state = ref("all");
const loading = ref(true);
const loaded = ref(false);
const error = ref("");
const drawings = ref<Drawing[]>([]);
const categories = ref<DrawingCategory[]>([]);
const list = ref<InstanceType<typeof ListaPlanos>>();
const categoryPanel = ref<InstanceType<typeof CategoriasPlanos>>();
async function load() {
  loading.value = true;
  error.value = "";
  try {
    [drawings.value, categories.value] = await Promise.all([drawingsApi.list(), drawingsApi.categories()]);
    loaded.value = true;
  } catch (e) {
    error.value = drawingMessage(e);
  } finally {
    loading.value = false;
  }
}
const kpis = computed(() => {
  const all = drawings.value, articles = new Set(all.flatMap((d) => d.products.map((p) => p.id))).size, active = categories.value.filter((c) => c.active).length;
  const kpi = (value: string, label: string, count: number, note: string, icon: string, tone: string) => ({ label, value: count, note, icon, tone, active: tab.value === "drawings" && state.value === value, show: () => { tab.value = "drawings"; state.value = value; } });
  return [
    kpi("all", "Planos", all.length, articles === 1 ? "En 1 artículo" : `En ${articles} artículos`, "pi pi-compass", "total"),
    kpi("current", "Vigentes", all.filter((d) => d.current).length, "Con una revisión publicada", "pi pi-check-circle", "done"),
    kpi("draft", "En borrador", all.filter((d) => d.draft).length, "Pendientes de publicar", "pi pi-pencil", "draft"),
    kpi("retired", "Sin vigente", all.filter((d) => !d.current && !d.draft).length, "Se han dejado de usar", "pi pi-ban", "changed"),
    { label: "Categorías activas", value: active, note: `${categories.value.length} en total`, icon: "pi pi-tags", tone: "templates", active: tab.value === "categories", show: () => { tab.value = "categories"; } },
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
.kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.7rem; }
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
