<template>
  <main class="ft-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-verified" aria-hidden="true"></i></span>
        <div><span class="breadcrumb">KiwiKERP / {{ back.crumb }}</span><h1>Configuración de calidad y certificados</h1><p>Qué se exige a cada artículo, quién lo comprueba y qué se impide mientras falta.</p></div>
      </div>
      <Button :label="back.label" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: back.name })" />
    </header>

    <section class="setup" aria-label="Configuración">
      <Message v-if="error" severity="error" :closable="false" class="mb-3">{{ error }}</Message>
      <Skeleton v-if="loading && !loaded" height="26rem" />
      <SeccionesFicha v-if="loaded && settings && qualitySetup" v-model="section" :sections="sections">
        <template v-for="s in sections" :key="s.key" #[`${s.key}-actions`]>
          <span class="ft-actions"><Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Actualizar" v-tooltip.left="'Actualizar'" :loading="loading" @click="load" /><Button v-if="(s.key === 'portal' ? canInvite : s.key === 'templates' ? canDesign : canEdit) && CREATE[s.key] && (s.key !== 'classes' || types.length) && (s.key !== 'rules' || qualitySetup.controls.length)" :label="CREATE[s.key]" icon="pi pi-plus" size="small" @click="create(s.key)" /></span>
        </template>
        <template #types><TiposCertificado ref="typePanel" :types="types" :templates="templates" :canEdit="canEdit" @changed="load" /></template>
        <template #classes><RequisitosClase ref="classPanel" :types="types" :templates="templates" :classes="classes" :requirements="requirements" :canEdit="canEdit" @changed="load" /></template>
        <template #templates><PlantillasCertificado ref="templatePanel" :templates="templates" :types="types" :requirements="requirements" :classes="classes" :canEdit="canDesign" @changed="load" /></template>
        <template #retention>
          <Message :severity="settings.retention ? 'success' : 'warn'" :closable="false" :icon="settings.retention ? 'pi pi-shield' : 'pi pi-power-off'" class="ft-power">
            <span class="ft-switch"><span><b>{{ settings.retention ? `Control activo${settings.changedAt ? ` desde el ${day(settings.changedAt)}` : ""}.` : "El control de certificados está apagado." }}</b> {{ settings.retention ? "Los pedidos nuevos piden sus certificados y lo que entra sin validar queda retenido." : "Los pedidos no piden certificados y el material nuevo entra sin retener." }}<template v-if="!settings.retention && settings.batches"> Lo que ya estaba retenido sigue así.</template></span>
              <Button v-if="canEdit" :label="settings.retention ? 'Apagar' : 'Activar'" size="small" :severity="settings.retention ? 'secondary' : undefined" :outlined="settings.retention" :loading="switching" @click="toggle" /></span>
          </Message>
          <p class="ft-note">Solo afecta a los certificados. Los controles en fábrica y las inspecciones externas funcionan aunque esté apagado.</p>
        </template>
        <template #factory><ControlesConfiguracion ref="factoryPanel" view="factory" :setup="qualitySetup" :classes="classes" :canEdit="canEdit" @changed="(s) => (qualitySetup = s)" @rules="showRules" /></template>
        <template #external><ControlesConfiguracion ref="externalPanel" view="external" :setup="qualitySetup" :classes="classes" :canEdit="canEdit" @changed="(s) => (qualitySetup = s)" @rules="showRules" /></template>
        <template #rules><ControlesConfiguracion ref="rulesPanel" v-model:search="ruleSearch" view="rules" :setup="qualitySetup" :classes="classes" :canEdit="canEdit" @changed="(s) => (qualitySetup = s)" /></template>
        <template #portal><AccesoPortal ref="portalPanel" /></template>
      </SeccionesFicha>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { certificateMessage, certificatesApi, type CertificateType, type ClassOption, type ClassRequirement } from "@/services/Calidad/certificatesApi";
import { recordsApi, type RetentionSettings } from "@/services/Calidad/certificateRecordsApi";
import { qualityApi, type QualitySetup } from "@/services/Calidad/qualityControlsApi";
import { setupSections } from "@/services/Calidad/setupSections";
import { certificateTemplatesApi, day, type SheetTemplate } from "@/services/Fabricacion/technicalSheetsApi";
import { MODULES, PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import SeccionesFicha from "@/views/Frm_Products/Pn_SeccionesFicha.vue";
import AccesoPortal from "./Pn_AccesoPortal.vue";
import ControlesConfiguracion from "./Pn_ControlesConfiguracion.vue";
import PlantillasCertificado from "./Pn_PlantillasCertificado.vue";
import RequisitosClase from "./Pn_RequisitosClase.vue";
import TiposCertificado from "./Pn_TiposCertificado.vue";

/** Configuración de calidad: tipos de certificado, requisitos, controles e inspecciones. Un apartado cada vez. */
const router = useRouter();
const confirm = useConfirm();
const toast = useToast();
const security = useSecurityStore();
/** Vuelve a Fabricación, que es donde está; sin ese módulo, al seguimiento. */
const back = computed(() => (security.hasPermission(PERM.MANUFACTURING_ACCESS) && security.isApplicationModuleEnabled(MODULES.MANUFACTURING) ? { crumb: "Fabricación", label: "Volver", name: "Fabricacion" } : { crumb: "Calidad y certificados", label: "Volver", name: "CalidadCertificados" }));
const canEdit = computed(() => security.hasPermission(PERM.CERTIFICATES_SETUP));
const canInvite = computed(() => security.hasPermission(PERM.QUALITY_PORTAL_ACCESS));
const canDesign = computed(() => security.hasPermission(PERM.OWN_CERTIFICATES_TEMPLATES));
/** Apartado de la configuración, con el botón de crear de los que lo tienen. */
const section = ref("types");
const CREATE: Record<string, string> = { types: "Nuevo tipo", templates: "Nueva plantilla", classes: "Nuevo requisito", factory: "Nuevo control", external: "Nueva inspección", rules: "Aplicar un control", portal: "Autorizar a un contacto" };
const ruleSearch = ref("");
const showRules = (code: string) => { ruleSearch.value = code; section.value = "rules"; };
const loading = ref(true);
const loaded = ref(false);
const error = ref("");
const settings = ref<RetentionSettings>();
const types = ref<CertificateType[]>([]);
const classes = ref<ClassOption[]>([]);
const requirements = ref<ClassRequirement[]>([]);
const qualitySetup = ref<QualitySetup>();
const templates = ref<SheetTemplate[]>([]);
const portalPanel = ref<InstanceType<typeof AccesoPortal>>();
const templatePanel = ref<InstanceType<typeof PlantillasCertificado>>();
const typePanel = ref<InstanceType<typeof TiposCertificado>>();
const classPanel = ref<InstanceType<typeof RequisitosClase>>();
const factoryPanel = ref<InstanceType<typeof ControlesConfiguracion>>();
const externalPanel = ref<InstanceType<typeof ControlesConfiguracion>>();
const rulesPanel = ref<InstanceType<typeof ControlesConfiguracion>>();
const create = (key: string) => ({ types: typePanel, templates: templatePanel, classes: classPanel, factory: factoryPanel, external: externalPanel, rules: rulesPanel, portal: portalPanel })[key]?.value?.create();
/** Aparte: no es una regla de calidad, y tiene su propio permiso. */
const PORTAL = { key: "portal", group: "Personas de fuera", label: "Acceso externo", icon: "pi pi-lock", description: "Quién puede entrar en el apartado de Calidad del Portal. No da acceso al ERP ni a las Tareas." };
const sections = computed(() => [...setupSections({ types: types.value, templates: templates.value, requirements: requirements.value.map((r) => ({ classId: r.classId!, excluded: r.excluded })), retention: !!settings.value?.retention, controls: qualitySetup.value?.controls ?? [], rules: qualitySetup.value?.rules ?? [] }), ...(canInvite.value ? [PORTAL] : [])]);
async function load() {
  loading.value = true;
  error.value = "";
  try {
    void portalPanel.value?.reload();
    const [s, t, c, q, p] = await Promise.all([recordsApi.settings(), certificatesApi.types(), certificatesApi.classes(), qualityApi.setup(), certificateTemplatesApi.templates()]);
    templates.value = p;
    settings.value = s;
    types.value = t;
    classes.value = c.classes;
    requirements.value = c.requirements;
    qualitySetup.value = q;
    loaded.value = true;
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    loading.value = false;
  }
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
.toolbar-side { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.6rem; }
.ft-switch { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.25rem; }
.ft-actions { display: inline-flex; align-items: center; gap: 0.35rem; }
/* Alto de las tablas de la configuración: llegan hasta el pie sin desplazar la página. */
.setup { --setup-height: clamp(380px, calc(100dvh - 330px), 820px); }
.ft-note { margin: 0.9rem 0 0; color: var(--p-text-muted-color); }
.ft-power :deep(.p-message-text) { flex: 1 1 auto; }
@media (max-width: 640px) { .page-toolbar { flex-direction: column; align-items: flex-start; gap: 8px; } }
</style>
