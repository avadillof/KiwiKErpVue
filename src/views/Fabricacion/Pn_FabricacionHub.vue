<template>
  <main class="manufacturing-hub">
    <header class="manufacturing-toolbar">
      <div class="toolbar-title">
        <div class="app-icon"><i class="pi pi-wrench"></i></div>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación</span>
          <h1>Módulo de Fabricación</h1>
        </div>
      </div>
      <Button label="Inicio" icon="pi pi-home" text severity="secondary" @click="router.push({ name: 'Dashboard' })" />
    </header>

    <section v-if="flowSteps.length" class="manufacturing-flow" aria-label="Flujo de fabricación">
      <div class="flow-copy">
        <span>Flujo de fabricación</span>
        <small>De la definición técnica del producto a su fabricación y montaje.</small>
      </div>
      <div class="flow-steps">
        <template v-for="(step, index) in flowSteps" :key="step.route">
          <i v-if="index" class="pi pi-angle-right"></i>
          <button type="button" @click="step.open"><i :class="step.icon"></i><span>{{ step.label }}</span></button>
        </template>
      </div>
    </section>

    <section class="kpi-row" aria-label="Indicadores de fabricación">
      <article v-for="item in kpis" :key="item.label" class="kpi-card">
        <span class="kpi-icon" :style="{ background: item.gradient }"><i :class="item.icon"></i></span>
        <span class="kpi-copy"><strong>{{ item.value == null ? '—' : fmt(item.value) }}</strong><span>{{ item.label }}</span><small>{{ item.detail }}</small></span>
      </article>
    </section>

    <section v-if="['FabricacionCentrosTrabajo', 'FabricacionMaquinas', 'FabricacionFases', 'FabricacionProcesos'].some(canOpen)" class="app-section process-configuration">
      <div class="section-title">
        <div><i class="pi pi-cog"></i><h2>Configuración de procesos</h2></div>
        <p>Operaciones reutilizables que definirán cómo se fabrica cada producto.</p>
      </div>
      <div class="app-grid">
        <button v-if="canOpen('FabricacionCentrosTrabajo')" class="app-card" type="button" @click="openWorkCenters">
          <span class="app-card-icon work-centers"><i class="pi pi-building"></i></span>
          <span class="app-card-copy"><strong>Centros de trabajo</strong><small>Mantén máquinas, puestos, líneas, áreas y centros externos disponibles para las fases.</small><span><i class="pi pi-check"></i> Capacidad y coste <i class="pi pi-check"></i> Recursos alternativos</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
        <button v-if="canOpen('FabricacionMaquinas')" class="app-card" type="button" @click="openMachines">
          <span class="app-card-icon machines"><i class="pi pi-cog"></i></span>
          <span class="app-card-copy"><strong>Máquinas y operarios</strong><small>Distingue el centro de la máquina física y decide qué empleados están autorizados a manejarla.</small><span><i class="pi pi-check"></i> Máximo de operarios <i class="pi pi-check"></i> Autorizaciones</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
        <button v-if="canOpen('FabricacionFases')" class="app-card" type="button" @click="openPhases">
          <span class="app-card-icon phases"><i class="pi pi-list-check"></i></span>
          <span class="app-card-copy"><strong>Maestro de fases</strong><small>Define mecanizado, montaje, soldadura, calidad, pruebas, subcontratación y otras operaciones.</small><span><i class="pi pi-check"></i> Catálogo reutilizable <i class="pi pi-check"></i> Costes y centros</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
        <button v-if="canOpen('FabricacionProcesos')" class="app-card" type="button" @click="openProcesses"><span class="app-card-icon process"><i class="pi pi-sliders-h"></i></span><span class="app-card-copy"><strong>Procesos de fabricación</strong><small>Revisiones, operaciones, dependencias y tiempos para organizar flujos secuenciales o paralelos.</small><span><i class="pi pi-check"></i> Revisiones protegidas <i class="pi pi-check"></i> Dependencias sin ciclos</span></span><i class="pi pi-angle-right card-arrow"></i></button>
      </div>
    </section>

    <section v-if="['ProductosFabricacion', 'ClasesProducto', 'FabricacionFichasTecnicas', 'Planos', 'CalidadCertificados'].some(canOpen) || cadVisible" class="app-section">
      <div class="section-title">
        <div><i class="pi pi-database"></i><h2>Ingeniería de producto</h2></div>
        <p>Información técnica que define qué se fabrica y con qué componentes.</p>
      </div>
      <div class="app-grid">
        <button v-if="canOpen('ProductosFabricacion')" class="app-card" type="button" @click="openProducts">
          <span class="app-card-icon products"><i class="pi pi-box"></i></span>
          <span class="app-card-copy"><strong>Productos de fabricación</strong><small>Configura estrategia de suministro, naturaleza, clases y características técnicas.</small><span><i class="pi pi-check"></i> Clasificación técnica <i class="pi pi-check"></i> Parámetros de fabricación</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
        <button v-if="canOpen('ClasesProducto')" class="app-card" type="button" @click="router.push({ name: 'ClasesProducto' })">
          <span class="app-card-icon assembly"><i class="pi pi-sitemap"></i></span>
          <span class="app-card-copy"><strong>Clases de producto</strong><small>Jerarquía de clases y sus características técnicas. Hacen falta para fabricar un artículo.</small><span><i class="pi pi-check"></i> Atributos heredados <i class="pi pi-check"></i> Clases en uso protegidas</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
        <button v-if="cadVisible && canReadCad()" class="app-card" type="button" @click="router.push({ name: 'AsistenteCad' })">
          <span class="app-card-icon orders"><i class="pi pi-box"></i></span>
          <span class="app-card-copy"><strong>Del diseño a fabricación</strong><small>Parte del diseño de un producto y prepara sus artículos, listas de materiales y rutas de fabricación.</small><span><i class="pi pi-check"></i> Rutas a mano o con IA <i class="pi pi-check"></i> Todo en borrador hasta confirmar</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
        <button v-if="securityStore.hasPermission(PERM.TECHNICAL_SHEETS_VIEW)" class="app-card" type="button" @click="router.push({ name: 'FabricacionFichasTecnicas' })">
          <span class="app-card-icon orders"><i class="pi pi-file-pdf"></i></span>
          <span class="app-card-copy"><strong>Fichas técnicas</strong><small>Plantillas A4 por clase de producto y la ficha de cada artículo, con sus revisiones y su PDF.</small><span><i class="pi pi-check"></i> Datos del artículo <i class="pi pi-check"></i> Revisiones protegidas</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
        <button v-if="securityStore.hasPermission(PERM.DRAWINGS_VIEW)" class="app-card" type="button" @click="router.push({ name: 'Planos', query: { from: 'fabricacion' } })">
          <span class="app-card-icon process"><i class="pi pi-compass"></i></span>
          <span class="app-card-copy"><strong>Planos</strong><small>Planos en PDF de los artículos, clasificados por las categorías de tu empresa y con sus revisiones.</small><span><i class="pi pi-check"></i> Categorías propias <i class="pi pi-check"></i> Obsoletos marcados</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
        <button v-if="securityStore.hasPermission(PERM.CERTIFICATES_VIEW)" class="app-card" type="button" @click="router.push({ name: 'CalidadCertificados', query: { from: 'fabricacion' } })">
          <span class="app-card-icon phases"><i class="pi pi-verified"></i></span>
          <span class="app-card-copy"><strong>Calidad y certificados</strong><small>Certificados que faltan, controles e inspecciones de las órdenes, material retenido e incidencias.</small><span><i class="pi pi-check"></i> Por pedir y por validar <i class="pi pi-check"></i> No conformidades</span></span>
          <i class="pi pi-angle-right card-arrow"></i>
        </button>
      </div>
    </section>

    <section v-if="['FabricacionMrp', 'FabricacionSolicitudes', 'FabricacionOrdenes', 'FabricacionTablero'].some(canOpen)" class="app-section">
      <div class="section-title">
        <div><i class="pi pi-forward"></i><h2>Producción</h2></div>
        <p>Órdenes de fabricación y seguimiento del taller.</p>
      </div>
      <div class="app-grid future-grid">
        <button v-if="canOpen('FabricacionMrp')" class="app-card" type="button" @click="openMrp"><span class="app-card-icon assembly"><i class="pi pi-calculator"></i></span><span class="app-card-copy"><strong>Necesidades (MRP)</strong><small>Qué fabricar según los pedidos de cliente pendientes, el stock y lo que ya está en marcha. Solo propone.</small><span><i class="pi pi-check"></i> Pedidos de cliente <i class="pi pi-check"></i> Crea solicitudes</span></span><i class="pi pi-angle-right card-arrow"></i></button>
        <button v-if="canOpen('FabricacionSolicitudes')" class="app-card" type="button" @click="openRequests"><span class="app-card-icon process"><i class="pi pi-inbox"></i></span><span class="app-card-copy"><strong>Solicitudes de fabricación</strong><small>La necesidad de producir un artículo para una fecha: se aprueba y se convierte en orden en borrador.</small><span><i class="pi pi-check"></i> Aprobación <i class="pi pi-check"></i> Orden en borrador</span></span><i class="pi pi-angle-right card-arrow"></i></button>
        <button v-if="canOpen('FabricacionOrdenes')" class="app-card" type="button" @click="openOrders"><span class="app-card-icon orders"><i class="pi pi-wrench"></i></span><span class="app-card-copy"><strong>Órdenes de fabricación</strong><small>Fabricación para stock: borrador, confirmación y copia congelada de lista y ruta.</small><span><i class="pi pi-check"></i> Revisiones fijadas <i class="pi pi-check"></i> Sin tocar el almacén</span></span><i class="pi pi-angle-right card-arrow"></i></button>
        <button v-if="canOpen('FabricacionTablero')" class="app-card" type="button" @click="openBoard"><span class="app-card-icon assembly"><i class="pi pi-th-large"></i></span><span class="app-card-copy"><strong>Tablero de taller</strong><small>Planificación y Secuenciador: qué se fabrica, cuándo, dónde y con quién, y qué está bloqueado.</small><span><i class="pi pi-check"></i> Bloqueos visibles <i class="pi pi-check"></i> Alertas de riesgo</span></span><i class="pi pi-angle-right card-arrow"></i></button>
      </div>
    </section>

    <section v-if="securityStore.hasPermission(PERM.MANUFACTURING_ORDERS) || securityStore.hasPermission(PERM.CERTIFICATES_VIEW)" class="app-section">
      <div class="section-title">
        <div>
          <i class="pi pi-sliders-h" aria-hidden="true"></i>
          <h2>Configuración de fabricación</h2>
        </div>
      </div>
      <div class="app-grid settings-grid">
        <button v-if="securityStore.hasPermission(PERM.MANUFACTURING_ORDERS)" class="app-card" type="button" @click="router.push({ name: 'AjustesFabricacion' })">
          <span class="app-card-icon settings"><i class="pi pi-cog" aria-hidden="true"></i></span>
          <span class="app-card-copy">
            <strong>Ajustes de Fabricación</strong>
            <small>Define los requisitos para iniciar nuevas órdenes de fabricación.</small>
            <span><i class="pi pi-check" aria-hidden="true"></i> Liberación al taller</span>
          </span>
          <i class="pi pi-angle-right card-arrow" aria-hidden="true"></i>
        </button>
        <button v-if="securityStore.hasPermission(PERM.CERTIFICATES_VIEW)" class="app-card" type="button" @click="router.push({ name: 'CalidadConfiguracion' })">
          <span class="app-card-icon phases"><i class="pi pi-verified" aria-hidden="true"></i></span>
          <span class="app-card-copy">
            <strong>Configuración de calidad</strong>
            <small>Define qué certificados, controles e inspecciones se exigen y a qué artículos.</small>
            <span><i class="pi pi-check" aria-hidden="true"></i> Certificados <i class="pi pi-check" aria-hidden="true"></i> Controles</span>
          </span>
          <i class="pi pi-angle-right card-arrow" aria-hidden="true"></i>
        </button>
      </div>
    </section>

  </main>
</template>

<script setup lang="ts">
import { cadAccess, canReadCad } from './Cad/consulta';
import { computed, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import axios from "axios";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";

const router = useRouter();
const auth = useAuthStore();
const cadVisible = ref(false);
onMounted(async () => {
  cadVisible.value = (await cadAccess()) === true;
});
const securityStore = useSecurityStore();
const stats = reactive({ manufacturingProducts: null as number | null, productsWithBom: null as number | null, activeBoms: null as number | null, draftBoms: null as number | null });
const fmt = (value: number) => Number(value || 0).toLocaleString("es-ES", { maximumFractionDigits: 0 });
const openProducts = () => router.push({ name: "ProductosFabricacion", query: { from: "fabricacion" } });
const openPhases = () => router.push({ name: "FabricacionFases" });
const openWorkCenters = () => router.push({ name: "FabricacionCentrosTrabajo" });
const openMachines = () => router.push({ name: "FabricacionMaquinas" });
const openOrders = () => router.push({ name: "FabricacionOrdenes" });
const openRequests = () => router.push({ name: "FabricacionSolicitudes" });
const openMrp = () => router.push({ name: "FabricacionMrp" });
const openBoard = () => router.push({ name: "FabricacionTablero" });
const openProcesses = () => router.push({ name: "FabricacionProcesos" });
/** Solo se enseña lo que se puede abrir: el mismo permiso que pide cada pantalla. */
const canOpen = (name: string) => {
  const perm = router.resolve({ name }).meta.perm as string | string[] | undefined;
  return !perm || [perm].flat().some((p) => securityStore.hasPermission(p));
};
const flowSteps = computed(() => [
  { route: "ProductosFabricacion", label: "Producto", icon: "pi pi-box", open: openProducts },
  { route: "FabricacionFases", label: "Fases", icon: "pi pi-list-check", open: openPhases },
  { route: "FabricacionProcesos", label: "Proceso", icon: "pi pi-sliders-h", open: openProcesses },
  { route: "FabricacionSolicitudes", label: "Solicitud", icon: "pi pi-inbox", open: openRequests },
  { route: "FabricacionOrdenes", label: "Orden", icon: "pi pi-wrench", open: openOrders },
].filter((step) => canOpen(step.route)));
const kpis = computed(() => [
  { label: "Productos fabricables", value: stats.manufacturingProducts, detail: "Fabricación interna, externa o mixta", icon: "pi pi-box", gradient: "linear-gradient(135deg,#8eaf23,#536d12)" },
  { label: "Productos con formación", value: stats.productsWithBom, detail: "Con lista vigente o en borrador", icon: "pi pi-sitemap", gradient: "linear-gradient(135deg,#38a4d8,#2875b6)" },
  { label: "Listas vigentes", value: stats.activeBoms, detail: "Revisiones activas", icon: "pi pi-check-circle", gradient: "linear-gradient(135deg,#42b99b,#16846e)" },
  { label: "Listas en borrador", value: stats.draftBoms, detail: "Pendientes de completar", icon: "pi pi-file-edit", gradient: "linear-gradient(135deg,#e8a25c,#c96a1e)" },
]);
onMounted(async () => {
  try {
    const { data } = await axios.get(backendUrl("/WebGetManufacturingStatistics"), auth.portalRequestConfig());
    Object.assign(stats, data || {});
  } catch {
    // El panel sigue siendo navegable aunque los indicadores no estén disponibles.
  }
});
</script>

<style scoped>
.manufacturing-hub{width:100%;padding:18px 16px 94px;color:#243044;background:linear-gradient(180deg,#f7faf1 0%,#fff 32%)}
.manufacturing-toolbar{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:24px;padding:15px 20px;border:1px solid #dfe8c8;border-radius:15px;background:#fff;box-shadow:0 6px 18px rgba(31,41,55,.055)}
.manufacturing-toolbar::after{content:"";position:absolute;z-index:0;width:300px;height:300px;right:20px;top:50%;transform:translateY(-50%);background:url('/logos/logo512.png') center/contain no-repeat;filter:grayscale(1);opacity:.075;pointer-events:none}.manufacturing-toolbar>*{position:relative;z-index:1}
.toolbar-title{display:flex;align-items:center;gap:14px}.app-icon{display:grid;width:48px;height:48px;place-items:center;border-radius:12px;color:#fff;background:linear-gradient(135deg,#9cc10a,#536d12);box-shadow:0 7px 16px rgba(83,109,18,.22)}.app-icon i{font-size:1.25rem}.breadcrumb{color:#596475;font-size:.9rem;font-weight:650}.toolbar-title h1{margin:3px 0 0;color:#202939;font-size:1.45rem}
.manufacturing-flow{display:flex;align-items:center;justify-content:space-between;gap:.7rem;margin-top:14px;padding:12px 16px;border:1px solid #dfe8c8;border-left:4px solid #7d9e0b;border-radius:11px;background:#fbfdf7;box-shadow:0 4px 14px rgba(55,75,30,.05)}.flow-copy span,.flow-copy small{display:block}.flow-copy span{color:#44522f;font-size:.86rem;font-weight:800}.flow-copy small{margin-top:.15rem;color:#596475;font-size:.92rem}.flow-steps{display:flex;align-items:center;flex-wrap:wrap;justify-content:flex-end;gap:.35rem}.flow-steps>i{color:#aab39d;font-size:.7rem}.flow-steps button{display:flex;align-items:center;gap:.35rem;padding:.45rem .6rem;border:0;border-radius:7px;color:#53623d;background:#f0f5e5;font:inherit;font-size:.75rem;font-weight:700;cursor:pointer}.flow-steps button:disabled{opacity:.52;cursor:default}.flow-steps button:not(:disabled):hover{background:#e7efcf}.flow-steps button i{color:#708d0b}
.kpi-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:16px}.kpi-card{display:flex;align-items:center;gap:14px;padding:14px 16px;border:1px solid #e3e8d2;border-radius:12px;background:#fff;box-shadow:0 4px 14px rgba(31,41,55,.05)}.kpi-icon{display:grid;width:46px;height:46px;flex:0 0 auto;place-items:center;border-radius:12px;color:#fff}.kpi-copy{display:flex;min-width:0;flex-direction:column}.kpi-copy strong{font-size:1.35rem;line-height:1.1}.kpi-copy>span{font-size:.82rem;font-weight:700}.kpi-copy small{margin-top:2px;color:#596475;font-size:.9rem;line-height:1.4}
.app-section{margin-top:25px}.section-title{display:flex;align-items:end;justify-content:space-between;gap:24px;margin-bottom:12px}.section-title>div{display:flex;align-items:center;gap:8px}.section-title i{color:#7d9e0b}.section-title h2{margin:0;font-size:1rem}.section-title p{margin:0;color:#596475;font-size:.95rem;line-height:1.4}.app-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:14px;border:1px solid #dfe4ea;border-radius:14px;background:#f7f9f4}.future-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.app-card{display:flex;align-items:center;gap:15px;min-height:132px;padding:17px 18px;border:1px solid #eef1f4;border-radius:12px;color:inherit;background:#fff;text-align:left;cursor:pointer;box-shadow:0 4px 14px rgba(31,41,55,.05);transition:transform .16s,box-shadow .16s,border-color .16s}.app-card:hover:not(.app-card--disabled){transform:translateY(-3px);border-color:#dceac0;box-shadow:0 10px 24px rgba(31,41,55,.1)}.app-card--disabled{opacity:.58;cursor:default;box-shadow:none}.app-card-icon{display:grid;width:52px;height:52px;flex:0 0 auto;place-items:center;border-radius:12px;color:#fff}.products{background:linear-gradient(135deg,#9cc10a,#719808)}.process{background:linear-gradient(135deg,#8d78dc,#6250ad)}.orders{background:linear-gradient(135deg,#e8a25c,#c96a1e)}.assembly{background:linear-gradient(135deg,#42b99b,#16846e)}.app-card-copy{display:flex;min-width:0;flex:1;flex-direction:column;gap:5px}.app-card-copy strong{font-size:1.02rem}.app-card-copy small{color:#526071;font-size:1rem;line-height:1.4}.app-card-copy span{display:flex;flex-wrap:wrap;gap:.35rem .75rem;color:#526148;font-size:.86rem}.app-card-copy span i{color:#86a906;font-size:.6rem}.app-card-copy em{align-self:flex-start;padding:3px 7px;border-radius:5px;color:#786a75;background:#eee8ed;font-size:.66rem;font-style:normal;font-weight:800;text-transform:uppercase}.card-arrow{color:#7d9e0b}.card-lock{color:#a3aab5}
@media(max-width:1100px){.kpi-row,.future-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:720px){.manufacturing-hub{padding:12px 10px 84px}.manufacturing-flow{align-items:flex-start;flex-direction:column}.flow-steps{width:100%;justify-content:center}.kpi-row,.app-grid,.future-grid{grid-template-columns:1fr}.section-title{align-items:flex-start;flex-direction:column;gap:5px}}
.phases{background:linear-gradient(135deg,#8d78dc,#6250ad)}
.work-centers{background:linear-gradient(135deg,#38a4d8,#2875b6)}
.machines{background:linear-gradient(135deg,#e8a25c,#c96a1e)}
.settings-grid {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr));
}
.app-card-icon.settings {
  background: linear-gradient(135deg, #87909f, #596273);
}
.process-configuration .app-grid{padding:10px;gap:10px}
.process-configuration .app-card{min-height:100px;padding:10px 18px}
.app-card:focus-visible,.flow-steps button:focus-visible{outline:2px solid #648506;outline-offset:3px}
.manufacturing-hub,.toolbar-title,.flow-copy{min-width:0}
.app-card-copy{overflow-wrap:anywhere}
@media(max-width:720px){.manufacturing-toolbar{flex-wrap:wrap;gap:12px}.toolbar-title{gap:10px}.app-icon{flex-shrink:0}}
</style>
