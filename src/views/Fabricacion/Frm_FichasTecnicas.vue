<template>
  <main class="ft-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-file-pdf" aria-hidden="true"></i></span>
        <div><span class="breadcrumb">KiwiKERP / Fabricación / Ingeniería de producto</span><h1>Fichas técnicas</h1><p>Documento técnico de cada artículo, con sus revisiones, y las plantillas con las que se hacen.</p></div>
      </div>
      <Button label="Fabricación" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'Fabricacion' })" />
    </header>

    <section class="kpi-grid" aria-label="Resumen">
      <button v-for="k in kpis" :key="k.label" type="button" class="kpi-card" :aria-pressed="k.active" @click="k.show">
        <span class="kpi-icon" :class="k.tone"><i :class="k.icon" aria-hidden="true"></i></span>
        <span class="kpi-text"><small>{{ k.label }}</small><Skeleton v-if="loading && !loaded" width="2.5rem" height="1.4rem" /><strong v-else>{{ loaded ? k.value : "—" }}</strong><em>{{ k.note }}</em></span>
      </button>
    </section>

    <section class="data-panel">
      <div class="ft-head">
        <Tabs v-model:value="tab"><TabList><Tab value="sheets">Fichas técnicas de productos</Tab><Tab value="templates">Plantillas de fichas técnicas</Tab></TabList></Tabs>
        <Button v-if="canEdit" :label="tab === 'sheets' ? 'Nueva ficha' : 'Nueva plantilla'" icon="pi pi-plus" size="small" @click="create" />
      </div>
      <Message v-if="error" severity="error" :closable="false" class="m-3">{{ error }}</Message>

      <template v-if="tab === 'sheets'">
        <div class="ft-filters">
          <IconField class="ft-search"><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por código, descripción o clase" aria-label="Buscar fichas" fluid /></IconField>
          <SelectButton v-model="state" :options="STATES" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-label="Situación" />
          <Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Actualizar" v-tooltip.left="'Actualizar'" :loading="loading" @click="load" />
        </div>
        <div v-if="!loading && !sheets.length && !error" class="ft-empty"><i class="pi pi-file-pdf" aria-hidden="true"></i><b>Todavía no hay fichas técnicas</b><p>{{ published ? "Crea la primera eligiendo un artículo: se rellena sola con sus características." : "Primero publica una plantilla. Después podrás crear la ficha de cualquier artículo de su clase." }}</p><Button v-if="canEdit" :label="published ? 'Nueva ficha' : 'Ir a plantillas'" outlined size="small" @click="published ? create() : (tab = 'templates')" /></div>
        <div v-else class="table-shell">
          <GenericDataTable :localRows="sheetRows" :showPaginator="true" :pageSize="25">
            <Column field="productCode" header="Artículo" sortable style="min-width: 10rem"><template #body="{ data }"><button type="button" class="ft-link" @click="openSheet(data.productId)">{{ data.productCode }}</button></template></Column>
            <Column field="productDescription" header="Descripción" sortable style="min-width: 16rem" />
            <Column field="className" header="Clase" sortable style="min-width: 10rem" />
            <Column field="currentLabel" header="Vigente" sortable style="min-width: 10rem"><template #body="{ data }"><template v-if="data.current">{{ rev(data.current.number) }} <small class="muted">{{ day(data.current.publishedAt) }}</small></template><span v-else class="muted">Sin publicar</span></template></Column>
            <Column field="stateOrder" header="Situación" sortable style="min-width: 14rem">
              <template #body="{ data }"><span class="ft-tags"><Tag v-if="data.changes.length" severity="warn" icon="pi pi-exclamation-triangle" value="Desactualizada" v-tooltip.top="data.changes.slice(0, 6).join('\n')" /><Tag v-else-if="data.current" severity="success" value="Al día" /><Tag v-if="data.draft" severity="info" :value="`${rev(data.draft.number)} en borrador`" /></span></template>
            </Column>
            <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.productCode}`" @click="openMenu($event, sheetMenu(data as unknown as SheetRow))" /></template></Column>
          </GenericDataTable>
        </div>
      </template>

      <template v-else>
        <div v-if="!loading && !templates.length && !error" class="ft-empty"><i class="pi pi-objects-column" aria-hidden="true"></i><b>Todavía no hay plantillas</b><p>Sube el Word que ya usas y escribe en él los campos, o diseña la ficha aquí. Con una por clase de producto tienes las fichas de todos sus artículos.</p><Button v-if="canEdit" label="Nueva plantilla" outlined size="small" @click="create" /></div>
        <div v-else class="table-shell">
          <GenericDataTable :localRows="templateRows" :showPaginator="true" :pageSize="25">
            <Column field="name" header="Plantilla" sortable style="min-width: 15rem"><template #body="{ data }"><button type="button" class="ft-link" @click="openDesign(data as unknown as SheetTemplate)">{{ data.name }}</button><br /><small class="muted">{{ data.code }}</small></template></Column>
            <Column field="format" header="Hecha con" sortable style="min-width: 8rem" />
            <Column field="className" header="Clase de producto" sortable style="min-width: 13rem"><template #body="{ data }"><span class="ft-tags">{{ data.className ?? "Cualquiera" }}<Tag v-if="data.classDefault" value="Por defecto" severity="success" /></span></template></Column>
            <Column field="currentLabel" header="Vigente" sortable style="min-width: 10rem"><template #body="{ data }"><template v-if="data.current">{{ rev(data.current.number) }} <small class="muted">{{ day(data.current.publishedAt) }}</small></template><span v-else class="muted">Ninguna</span></template></Column>
            <Column field="draftLabel" header="Borrador" sortable style="min-width: 9rem"><template #body="{ data }"><Tag v-if="data.draft" severity="warn" :value="rev(data.draft.number)" /><span v-else class="muted">—</span></template></Column>
            <Column field="productCount" header="Artículos con plantilla propia" sortable style="min-width: 9rem"><template #body="{ data }">{{ data.productCount || "—" }}</template></Column>
            <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.name}`" @click="openMenu($event, templateMenu(data as unknown as SheetTemplate))" /></template></Column>
          </GenericDataTable>
        </div>
      </template>
    </section>

    <Menu ref="menu" :model="menuItems" popup />
    <FichaArticulo v-model:visible="sheetVisible" :productId="sheetProduct" @changed="load" />
    <DatosPlantilla v-model:visible="headerVisible" :mode="headerMode" :template="chosen" :classes="classes" @saved="onHeaderSaved" />
    <DisenarPlantilla v-model:visible="designVisible" :template="chosen" :canEdit="canEdit" :canPublish="canPublish" @saved="load" />
    <MotivoRevision v-model:visible="reasonVisible" :header="`Nueva revisión de ${chosen?.name ?? ''}`" text="Se abre un borrador igual que la revisión actual, para cambiarlo. La revisión vigente se sigue usando hasta que publiques la nueva." :action="newRevision" />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import axios from "axios";
import Button from "primevue/button";
import Column from "primevue/column";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import type { MenuItem } from "primevue/menuitem";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { backendUrl } from "@/services/backendUrl";
import { PERM } from "@/services/Frm_Main/permissions";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import { day, rev, sheetMessage, sheetsApi, type SheetRow, type SheetTemplate } from "@/services/Fabricacion/technicalSheetsApi";
import DatosPlantilla from "./Dlg_DatosPlantilla.vue";
import DisenarPlantilla from "./Dlg_DisenarPlantilla.vue";
import FichaArticulo from "./Dlg_FichaArticulo.vue";
import MotivoRevision from "./Dlg_MotivoRevision.vue";

const router = useRouter();
const auth = useAuthStore();
const security = useSecurityStore();
const toast = useToast();
const confirm = useConfirm();
const canEdit = computed(() => security.hasPermission(PERM.TECHNICAL_SHEETS_EDIT));
const canPublish = computed(() => security.hasPermission(PERM.TECHNICAL_SHEETS_PUBLISH));

const tab = ref("sheets");
const loading = ref(true);
const loaded = ref(false);
const error = ref("");
const sheets = ref<SheetRow[]>([]);
const templates = ref<SheetTemplate[]>([]);
const published = computed(() => templates.value.some((t) => t.current));
async function load() {
  loading.value = true;
  error.value = "";
  try {
    [sheets.value, templates.value] = await Promise.all([sheetsApi.sheets(), sheetsApi.templates()]);
    loaded.value = true;
    if (chosen.value) chosen.value = templates.value.find((t) => t.id === chosen.value!.id) ?? null;
  } catch (e) {
    error.value = sheetMessage(e);
  } finally {
    loading.value = false;
  }
}

const search = ref("");
const state = ref("all");
const STATES = [{ label: "Todas", value: "all" }, { label: "Al día", value: "ok" }, { label: "Desactualizadas", value: "changed" }, { label: "En borrador", value: "draft" }];
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const inState = (s: SheetRow, value: string) => value === "all" || (value === "ok" ? !!s.current && !s.changes.length : value === "changed" ? s.changes.length > 0 : !!s.draft);
/** Indicadores de arriba: cada uno lleva a sus fichas o a las plantillas. */
const kpis = computed(() => {
  const count = (value: string) => sheets.value.filter((s) => inState(s, value)).length;
  const inUse = templates.value.filter((t) => t.current);
  const drafts = templates.value.filter((t) => t.draft).length;
  const sheetKpi = (value: string, label: string, note: string, icon: string, tone: string) => ({ label, note, icon, tone, value: count(value), active: tab.value === "sheets" && state.value === value, show: () => { tab.value = "sheets"; state.value = value; search.value = ""; } });
  return [
    sheetKpi("all", "Artículos con ficha", "Publicada o en borrador", "pi pi-file-pdf", "total"),
    sheetKpi("ok", "Al día", "Publicadas y sin cambios", "pi pi-check-circle", "done"),
    sheetKpi("changed", "Desactualizadas", "Ha cambiado algo desde que se publicaron", "pi pi-exclamation-triangle", "changed"),
    sheetKpi("draft", "En borrador", "Pendientes de publicar", "pi pi-pencil", "draft"),
    { label: "Plantillas vigentes", note: drafts ? `${drafts} con borrador abierto` : "Ningún borrador abierto", icon: "pi pi-objects-column", tone: "templates", value: inUse.length, active: tab.value === "templates", show: () => { tab.value = "templates"; } },
  ];
});
const sheetRows = computed(() => sheets.value
  .filter((s) => plain(`${s.productCode} ${s.productDescription} ${s.className}`).includes(plain(search.value.trim())) && inState(s, state.value))
  .map((s) => ({ ...s, currentLabel: s.current?.publishedAt ?? "", stateOrder: s.changes.length ? 0 : s.draft ? 1 : 2 })));
const templateRows = computed(() => templates.value.map((t) => ({ ...t, currentLabel: t.current?.publishedAt ?? "", draftLabel: t.draft?.number ?? "", format: (t.draft ?? t.current ?? t.revisions[0])?.word ? "Word" : "Diseñador" })));

// ------------------------------------------------------------------ menú «…»
const menu = ref<InstanceType<typeof Menu>>();
const menuItems = ref<MenuItem[]>([]);
function openMenu(event: Event, items: MenuItem[]) { menuItems.value = items; menu.value?.toggle(event); }
const sheetMenu = (s: SheetRow): MenuItem[] => [
  { label: "Abrir la ficha", icon: "pi pi-file-pdf", command: () => openSheet(s.productId) },
];
function templateMenu(t: SheetTemplate): MenuItem[] {
  const items: MenuItem[] = [{ label: t.draft && canEdit.value ? "Editar la plantilla" : "Ver la plantilla", icon: t.draft && canEdit.value ? "pi pi-pencil" : "pi pi-eye", command: () => openDesign(t) }];
  if (canEdit.value) {
    if (!t.draft) items.push({ label: "Nueva revisión", icon: "pi pi-plus", command: () => { chosen.value = t; reasonVisible.value = true; } });
    items.push({ label: "Datos y clase", icon: "pi pi-sliders-h", command: () => openHeader("edit", t) }, { label: "Duplicar", icon: "pi pi-copy", command: () => openHeader("copy", t) });
  }
  const danger: MenuItem[] = [];
  if (canEdit.value && t.draft) danger.push({ label: t.revisions.length > 1 ? "Descartar el borrador" : "Borrar la plantilla", icon: "pi pi-trash", command: () => discard(t) });
  if (canPublish.value && t.current) danger.push({ label: "Dejar de usar", icon: "pi pi-ban", command: () => retire(t) });
  return danger.length ? [...items, { separator: true }, ...danger] : items;
}
async function act(action: () => Promise<unknown>, summary: string, detail: string) {
  try {
    await action();
    toast.add({ severity: "success", summary, detail, life: 3500 });
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha podido", detail: sheetMessage(e), life: 7000 });
  }
  await load();
}
const ask = (header: string, message: string, acceptLabel: string, accept: () => void) => confirm.require({ header, message, icon: "pi pi-exclamation-triangle", acceptLabel, rejectLabel: "Cancelar", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true }, accept });
function discard(t: SheetTemplate) {
  const only = t.revisions.length === 1;
  ask(only ? "Borrar plantilla" : "Descartar borrador", only ? `«${t.name}» no se ha publicado nunca. Se borra entera.` : `Se elimina el borrador ${rev(t.draft!.number)} de «${t.name}». Lo publicado sigue igual.`, only ? "Borrar" : "Descartar", () => void act(() => sheetsApi.discardTemplateDraft(t.id, t.draft!.version), only ? "Plantilla borrada" : "Borrador descartado", t.name));
}
function retire(t: SheetTemplate) {
  ask("Dejar de usar la plantilla", `«${t.name}» queda obsoleta y no se propondrá para fichas nuevas. Las fichas publicadas con ella no cambian. Puedes recuperarla publicando una revisión nueva.`, "Dejar de usar", () => void act(() => sheetsApi.retireTemplate(t.id), "Plantilla obsoleta", t.name));
}

// ------------------------------------------------------------------ diálogos
const chosen = ref<SheetTemplate | null>(null);
const sheetVisible = ref(false);
const sheetProduct = ref<number | null>(null);
const headerVisible = ref(false);
const headerMode = ref<"new" | "edit" | "copy">("new");
const designVisible = ref(false);
const reasonVisible = ref(false);
const classes = ref<{ pkid: number; label: string }[]>([]);
function openSheet(id: number | null) { sheetProduct.value = id; sheetVisible.value = true; }
function openDesign(t: SheetTemplate) { chosen.value = t; designVisible.value = true; }
async function openHeader(mode: "new" | "edit" | "copy", t: SheetTemplate | null) {
  if (!classes.value.length) {
    try {
      const { data } = await axios.get(backendUrl("/WebLoadProductCatalog"), auth.portalRequestConfig());
      classes.value = (data?.productTechnicalClasses ?? []).filter((c: any) => c.active !== false).map((c: any) => ({ pkid: c.pkid, label: c.path || c.name }));
    } catch (e) {
      toast.add({ severity: "error", summary: "Clases de producto", detail: "No se han podido cargar. Vuelve a intentarlo.", life: 6000 });
      return;
    }
  }
  chosen.value = t;
  headerMode.value = mode;
  headerVisible.value = true;
}
const create = () => (tab.value === "sheets" ? openSheet(null) : void openHeader("new", null));
async function onHeaderSaved(t: SheetTemplate, created: boolean) {
  await load();
  if (created) openDesign(templates.value.find((x) => x.id === t.id) ?? t);
}
async function newRevision(reason: string) {
  const t = await sheetsApi.newTemplateRevision(chosen.value!.id, reason);
  await load();
  openDesign(templates.value.find((x) => x.id === t.id) ?? t);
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
.ft-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; padding: 0.85rem 1rem; }
.ft-filters :deep(.p-togglebutton:not(.p-togglebutton-checked, .p-disabled)) { color: var(--p-text-color); }
.ft-search { flex: 1 1 260px; }
.table-shell { height: clamp(380px, calc(100dvh - 435px), 760px); }
.ft-link { padding: 0; border: 0; background: none; color: #4c6b06; font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.ft-link:hover { text-decoration: underline; }
.muted { color: var(--p-text-muted-color); }
.ft-tags { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
.ft-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.ft-empty i { color: #8eaf23; font-size: 2.2rem; }
.ft-empty p { margin: 0 0 0.5rem; max-width: 52ch; color: var(--p-text-muted-color); line-height: 1.5; }
@media (max-width: 1100px) { .kpi-grid { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); } }
@media (max-width: 640px) {
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kpi-card { gap: 0.6rem; padding: 0.7rem; }
  .kpi-text em { display: none; }
  .page-toolbar { flex-direction: column; align-items: flex-start; gap: 8px; }
  .ft-search { flex-basis: 100%; }
}
</style>
