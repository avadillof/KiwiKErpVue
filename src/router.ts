import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from './stores/authStore';
import { useSecurityStore } from './stores/securityStore';
import { PERM, TPV_GROUP_ID, PURCHASE_SECTIONS, SALES_SECTIONS } from './services/Frm_Main/permissions';
import { accessNotice, missingPermission } from './services/Frm_Main/accessNotice';

// 1. Importaciones eager: solo el shell de la app y las pantallas imprescindibles
// antes de autenticar. El resto de módulos se cargan bajo demanda para reducir
// el bundle inicial.

import Frm_Login from './views/Frm_Login/Frm_Login.vue';
import Frm_Installation from './views/Installation/Frm_Installation.vue';
import Frm_ServiceUnavailable from './views/System/Frm_ServiceUnavailable.vue';
import Frm_Main from './views/Frm_Main/Frm_Main.vue';
import { getInstallationState } from './services/Installation/installationService';

// 2. Definición de rutas con jerarquía (Layout Persistente)
const routes = [
  {
    path: '/',
    redirect: '/Frm_Login'
  },
  {
    path: '/Frm_Login',
    name: 'Login',
    component: Frm_Login
  },
  {
    path: '/installation',
    name: 'Installation',
    component: Frm_Installation,
    meta: { installationRoute: true }
  },
  {
    path: '/tpv',
    alias: '/ventas/tpv',
    name: 'TPV',
    component: () => import('./views/TPV/Frm_Tpv.vue'),
    meta: { requiresAuth: true, perm: PERM.SALES_OPTIONS, applicationModule: 'SALES' }
  },
  {
    path: '/portal',
    name: 'Portal',
    component: () => import('./views/Portal/Frm_Portal.vue')
  },
  {
    path: '/vincular-notificaciones',
    name: 'PushPairing',
    component: () => import('./views/Push/Frm_PushPairing.vue')
  },
  {
    path: '/service-unavailable',
    name: 'ServiceUnavailable',
    component: Frm_ServiceUnavailable,
    meta: { serviceUnavailableRoute: true }
  },
  {
    path: '/Frm_Main',
    name: 'MainPanel',
    component: Frm_Main, // Este componente contiene ahora el <router-view />
    meta: { requiresAuth: true },
    children: [
      {
        path: '/autoayuda',
        name: 'Autoayuda',
        component: () => import('./views/Help/Frm_HelpCenter.vue')
      },
      {
        path: '', // Ruta por defecto dentro de Frm_Main
        name: 'Dashboard',
        component: () => import('./views/Frm_Main/Dashboard/Pn_DashBoard.vue')
      },
      {
        path: 'Frm_Ajustes', // URL: /Frm_Main/ajustes
        name: 'Frm_Ajustes',
        meta: { perm: PERM.SYS_ACCESS },
        component: () => import('./views/Frm_Main/Frm_Ajustes/Frm_Ajustes.vue')
      },
      {
        path: '/ventas',
        name: 'Ventas', // Este nombre debe coincidir con el 'ruta' en tu lista
        meta: { perm: SALES_SECTIONS, applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Pn_VentasHub.vue')
      },
      {
        path: '/ventas/clientes',
        name: 'Clientes', // <--- Este nombre debe coincidir EXACTAMENTE con la 'ruta' en tu lista
        meta: { perm: [PERM.SALES_OPTIONS, PERM.PURCHASE_OPTIONS], applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Frm_Clientes/Frm_Clientes.vue')
      },
      {
        path: '/ventas/presupuestos',
        name: 'Presupuestos',
        meta: { perm: PERM.SALES_NAV_QUOTES, applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Frm_Presupuestos/Frm_Presupuestos.vue')
      },
      {
        path: '/ventas/pedidos',
        name: 'Pedidos',
        meta: { perm: PERM.SALES_NAV_ORDERS, applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Frm_Pedidos/Frm_Pedidos.vue')
      },
      {
        path: '/ventas/albaranes',
        name: 'Albaranes',
        meta: { perm: PERM.SALES_NAV_DELIVERY, applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Frm_Albaranes/Frm_Albaranes.vue')
      },
{
        path: '/ventas/facturas',
        name: 'Facturas',
        meta: { perm: PERM.SALES_NAV_INVOICES, applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Frm_Facturas/Frm_Facturas.vue')
      },
      {
        path: '/ventas/rectificativas',
        name: 'Rectificativas',
        meta: { perm: PERM.SALES_NAV_CREDIT, applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Frm_Rectificativas/Frm_Rectificativas.vue')
      },
      {
        path: '/ventas/lista-precios',
        name: 'ListaPrecios',
        meta: { perm: PERM.SALES_NAV_PRICELIST, applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Frm_ListaPrecios.vue')
      },
      {
        path: '/ventas/ajustes',
        name: 'AjustesVentas',
        meta: { perm: PERM.SALES_SETTINGS, applicationModule: 'SALES' },
        component: () => import('./views/Ventas/Frm_AjustesVentas/Frm_AjustesVentas.vue')
      },
      {
        path: '/ventas/informes',
        name: 'InformesVentas',
        meta: { perm: PERM.RPT_SALES, applicationModule: 'REPORTS' },
        component: () => import('./views/Ventas/Frm_InformesVentas.vue')
      },
      {
        path: '/compras',
        name: 'Compras',
        meta: { perm: PURCHASE_SECTIONS, applicationModule: 'PURCHASES' },
        component: () => import('./views/Compras/Pn_ComprasHub.vue')
      },
      {
        path: '/compras/pedidos',
        name: 'PedidosCompra',
        meta: { perm: PERM.PURCHASE_NAV_ORDERS, applicationModule: 'PURCHASES' },
        component: () => import('./views/Compras/Frm_PedidosCompra.vue')
      },
      {
        path: '/compras/seguimiento',
        name: 'SeguimientoCompras',
        meta: { perm: PERM.PURCHASE_NAV_ORDERS, applicationModule: 'PURCHASES' },
        component: () => import('./views/Compras/Frm_SeguimientoCompras.vue')
      },
      {
        path: '/compras/albaranes',
        name: 'AlbaranesCompra',
        meta: { perm: PERM.PURCHASE_NAV_DELIVERY, applicationModule: 'PURCHASES' },
        component: () => import('./views/Compras/Frm_AlbaranesCompra.vue')
      },
      {
        path: '/compras/facturas',
        name: 'FacturasCompra',
        meta: { perm: PERM.PURCHASE_NAV_INVOICES, applicationModule: 'PURCHASES' },
        component: () => import('./views/Compras/Frm_FacturasCompra.vue')
      },
      {
        path: '/compras/ajustes',
        name: 'AjustesCompras',
        meta: { perm: PERM.PURCHASE_SETTINGS, applicationModule: 'PURCHASES' },
        component: () => import('./views/Compras/Frm_AjustesCompras.vue')
      },
      {
        path: '/almacen',
        name: 'Almacen',
        meta: { perm: PERM.WAREHOUSE_ACCESS, applicationModule: 'WAREHOUSE' },
        component: () => import('./views/Almacen/Frm_Almacen.vue')
      },
      {
        path: '/fabricacion',
        name: 'Fabricacion',
        meta: { perm: PERM.MANUFACTURING_ACCESS, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Pn_FabricacionHub.vue')
      },
      {
        path: '/fabricacion/asistente-cad',
        name: 'AsistenteCad',
        meta: { perm: PERM.MANUFACTURING_ACCESS, applicationModule: 'MANUFACTURING' },
        beforeEnter: async () => {
          const { cadAccess } = await import('./views/Fabricacion/Cad/consulta');
          return await cadAccess() || { name: 'Fabricacion' };
        },
        component: () => import('./views/Fabricacion/Cad/AsistenteCad.vue')
      },
      {
        path: '/fabricacion/productos',
        name: 'ProductosFabricacion',
        meta: { perm: PERM.MANUFACTURING_PRODUCTS, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Frm_Products/Frm_Products.vue')
      },
      {
        path: '/fabricacion/fichas-tecnicas',
        name: 'FabricacionFichasTecnicas',
        meta: { perm: PERM.TECHNICAL_SHEETS_VIEW, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_FichasTecnicas.vue')
      },
      {
        path: '/fabricacion/fases',
        name: 'FabricacionFases',
        meta: { perm: PERM.MANUFACTURING_PHASES, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_FasesFabricacion.vue')
      },
      {
        path: '/fabricacion/centros-trabajo',
        name: 'FabricacionCentrosTrabajo',
        meta: { perm: PERM.MANUFACTURING_WORK_CENTERS, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_CentrosTrabajo.vue')
      },
      {
        path: '/fabricacion/maquinas',
        name: 'FabricacionMaquinas',
        meta: { perm: PERM.MANUFACTURING_MACHINES, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_Maquinas.vue')
      },
      {
        path: '/fabricacion/ajustes',
        name: 'AjustesFabricacion',
        meta: { perm: PERM.MANUFACTURING_ACCESS, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_AjustesFabricacion.vue')
      },
      {
        path: '/fabricacion/ordenes',
        name: 'FabricacionOrdenes',
        meta: { perm: PERM.MANUFACTURING_ORDERS, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_OrdenesFabricacion.vue')
      },
      {
        path: '/fabricacion/solicitudes',
        name: 'FabricacionSolicitudes',
        meta: { perm: PERM.MANUFACTURING_ORDERS, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_SolicitudesFabricacion.vue')
      },
      {
        path: '/fabricacion/mrp',
        name: 'FabricacionMrp',
        meta: { perm: PERM.MANUFACTURING_ORDERS, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_MrpFabricacion.vue')
      },
      {
        path: '/fabricacion/necesidades',
        name: 'FabricacionNecesidades',
        meta: { perm: PERM.MANUFACTURING_ORDERS, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_NecesidadesMaterial.vue')
      },
      {
        path: '/fabricacion/tablero',
        name: 'FabricacionTablero',
        // Lo mismo que pide el Back para verlo: gestionar órdenes o ejecutarlas.
        meta: { perm: [PERM.MANUFACTURING_ORDERS, PERM.MANUFACTURING_EXECUTION], applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_TableroTaller.vue')
      },
      {
        path: '/fabricacion/procesos',
        name: 'FabricacionProcesos',
        meta: { perm: PERM.MANUFACTURING_PHASES, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Fabricacion/Frm_ProcesosFabricacion.vue')
      },
      {
        path: '/rrhh',
        name: 'RecursosHumanos',
        meta: { perm: PERM.HR_ACCESS, applicationModule: 'HR' },
        component: () => import('./views/RecursosHumanos/Pn_RrhhHub.vue')
      },
      {
        path: '/rrhh/empleados',
        name: 'RrhhEmpleados',
        meta: { perm: PERM.HR_VIEW, applicationModule: 'HR' },
        component: () => import('./views/RecursosHumanos/Frm_Empleados.vue')
      },
      {
        path: '/rrhh/turnos',
        name: 'RrhhTurnos',
        meta: { perm: PERM.HR_VIEW, applicationModule: 'HR' },
        component: () => import('./views/RecursosHumanos/Frm_TurnosTrabajo.vue')
      },
      {
        path: '/rrhh/calendarios',
        name: 'RrhhCalendarios',
        meta: { perm: PERM.HR_VIEW, applicationModule: 'HR' },
        component: () => import('./views/RecursosHumanos/Frm_CalendariosLaborales.vue')
      },
      {
        path: '/tareas',
        name: 'Tareas',
        meta: { perm: PERM.TASK_ACCESS, applicationModule: 'TASKS' },
        component: () => import('./views/Tasks/Frm_Tareas.vue')
      },
      {
        path: '/tareas/pendientes',
        name: 'TareasPendientes',
        meta: { perm: PERM.TASK_BILLING_PENDING, applicationModule: 'TASKS' },
        component: () => import('./views/Tasks/Frm_BillingPending.vue')
      },
      {
        path: '/security',
        name: 'security',
        meta: { perm: PERM.SYS_SECURITY },
        component: () => import('@/views/security/Frm_Security.vue')
      },
      {
        path: '/Frm_Products',
        name: 'Productos', // <--- Este nombre debe coincidir EXACTAMENTE con la 'ruta' en tu lista
        meta: { module: 'PRODUCTS' },
        component: () => import('./views/Frm_Products/Frm_Products.vue')
      },
      {
        path: '/Frm_SalexTax',
        name: 'Taxas', // <--- Este nombre debe coincidir EXACTAMENTE con la 'ruta' en tu lista
        meta: { perm: PERM.SYS_TAX },
        component: () => import('./views/Frm_SalexTax/Frm_SalesTax.vue')
      },
      {
        path: '/configuracion/cuentas-bancarias',
        name: 'BankAccounts',
        meta: { perm: PERM.SYS_BANK },
        component: () => import('./views/Frm_Main/Frm_Ajustes/Frm_BankAccounts.vue')
      },
      {
        path: '/security/Frm_Certificates',
        name: 'Certificates', // <--- Este nombre debe coincidir EXACTAMENTE con la 'ruta' en tu lista
        meta: { perm: PERM.CERT_ACCESS },
        component: () => import('./views/security/Frm_Certificates/Frm_Certificates.vue')
      },
      {
        path: '/security/IntegrationKeys',
        name: 'IntegrationKeys',
        meta: { admin: true },
        component: () => import('./views/security/Frm_IntegrationKeys/Frm_IntegrationKeys.vue')
      },
      {
        path: '/security/SecurityTransition',
        name: 'SecurityTransition',
        meta: { admin: true },
        component: () => import('./views/security/Frm_SecurityTransition/Frm_SecurityTransition.vue')
      },
      {
        path: '/Frm_Products/Frm_FamiliasProductos',
        name: 'FamiliasProductos',
        meta: { perm: PERM.PROD_FAMILIES_NAV },
        component: () => import('./views/Frm_Products/Frm_FamiliasProductos/Frm_FamiliasProductos.vue')
      },
      {
        path: '/fabricacion/clases-producto',
        name: 'ClasesProducto',
        meta: { perm: PERM.PROD_MASTER_EDIT, applicationModule: 'MANUFACTURING' },
        component: () => import('./views/Frm_Products/Clases/Frm_ClasesProducto.vue')
      },
      {
        path: '/Calidad/Certificados',
        name: 'CalidadCertificados',
        meta: { perm: PERM.CERTIFICATES_VIEW },
        component: () => import('./views/Calidad/Frm_Certificados.vue')
      },
      {
        path: '/Calidad/Configuracion',
        name: 'CalidadConfiguracion',
        meta: { perm: PERM.CERTIFICATES_VIEW },
        component: () => import('./views/Calidad/Frm_ConfiguracionCalidad.vue')
      },
      {
        path: '/Frm_Products/Planos',
        name: 'Planos',
        meta: { perm: PERM.DRAWINGS_VIEW },
        component: () => import('./views/Frm_Products/Planos/Frm_Planos.vue')
      },
      {
        path: '/configuracion/etiquetas',
        name: 'Etiquetas',
        meta: { perm: PERM.PROD_FAMILIES_NAV },
        component: () => import('./views/Frm_Products/Frm_Etiquetas/Frm_LabelTemplates.vue')
      },


    ]
  }

];

// 3. Inicialización del Enrutador
export const router = createRouter({
  history: createWebHistory(),
  routes: routes
});

// 4. El Guardián de seguridad
router.beforeEach(async (to, from) => {
  const authStore = useAuthStore();

  // Sólo se consulta antes del acceso. Una caída de red o un backend sin el
  // endpoint de instalación nunca deben permitir que se muestre el login.
  if (to.name === 'Login' || to.path === '/') {
    const installation = await getInstallationState();
    if (installation.activationPending || installation.status === 'NEW' || installation.status === 'DATABASE_EXISTS' || installation.status === 'IN_PROGRESS') {
      return { name: 'Installation' };
    }
    if (installation.status === 'ERROR') {
      return { name: 'ServiceUnavailable' };
    }
  }

  if (to.meta.installationRoute) {
    const installation = await getInstallationState();
    if (installation.status === 'COMPLETED' && !installation.activationPending) {
      return { name: 'Login' };
    }
  }

  // Verificamos si la ruta requiere autenticación
  const requiereAutenticacion = to.matched.some((record) => record.meta.requiresAuth);

  // Si requiere autenticación y no estamos logueados, redirigimos al Login
  if (requiereAutenticacion && !authStore.isAuthenticated) {
    if (to.name === 'TPV') return { name: 'Login', query: { access: 'tpv' } };
    return { name: 'Login' }; // Redirección moderna
  }

  // Securizacion por modulo/permiso (modelo security_attributes).
  // Fail-closed: una ruta con permiso exigido NUNCA se abre sin seguridad
  // cargada. El Dashboard no exige permiso y queda como destino de rebote.
  const securityStore = useSecurityStore();
  // La sesión abierta con PIN solo sirve para el TPV: el Back rechaza el resto.
  const till = authStore.isAuthenticated && authStore.loginAccess === 'tpv' && authStore.user?.groupKyId === TPV_GROUP_ID;
  if (till && requiereAutenticacion && to.name !== 'TPV') {
    if (from.name === 'TPV') return false;
    authStore.logout();
    return { name: 'Login', query: { access: 'tpv' } };
  }
  if (to.matched.some((record) => record.meta.admin) && authStore.user?.admin !== true) return { name: 'Dashboard' };
  if (to.name === 'TPV' && authStore.isAuthenticated && from.name !== 'TPV') {
    const fromErp = from.matched.some(record => record.name === 'MainPanel');
    // El TPV solo se abre desde el acceso del portal: PIN de operario o
    // credenciales de administrador. Desde el ERP no entra nadie.
    const tpvSession = authStore.loginAccess === 'tpv';
    const tpvOperator = authStore.user?.groupKyId === TPV_GROUP_ID;
    const tpvAdmin = authStore.user?.admin === true;
    if (fromErp || !tpvSession || (!tpvOperator && !tpvAdmin)) {
      return { name: 'Dashboard' };
    }
  }
  if (to.name === 'TPV' && authStore.isAuthenticated && !securityStore.loaded && authStore.user) {
    try { await securityStore.loadSecurity(authStore.user.pkid); }
    catch { return { name: 'Dashboard' }; }
  }
  if (requiereAutenticacion && authStore.isAuthenticated) {
    const applicationModule = to.matched
      .map((record) => (record.meta as any)?.applicationModule)
      .find(Boolean) as string | undefined;
    const needModule = to.matched.map((r) => (r.meta as any)?.module).find(Boolean) as string | undefined;
    // Uno, o una lista de la que basta con tener cualquiera.
    const needPerm = to.matched.map((r) => (r.meta as any)?.perm).find(Boolean) as string | string[] | undefined;
    if (applicationModule || needModule || needPerm) {
      if (to.name === 'Dashboard') return true;
      // Nunca se vuelve al Inicio en silencio: se dice qué falta. Desde otra pantalla del ERP, además, no se sale de ella.
      const refuse = (why: string) => {
        accessNotice.value = why;
        return from.matched.some((record) => record.name === 'MainPanel') ? false : { name: 'Dashboard' };
      };
      if (!securityStore.loaded) return refuse('Todavía no se han cargado tus permisos. Espera unos segundos y vuelve a intentarlo.');
      if (applicationModule && !securityStore.isApplicationModuleEnabled(applicationModule)) return refuse('Este módulo no está habilitado para la empresa.');
      if (needModule && !securityStore.hasModule(needModule)) return refuse('No tienes acceso a este módulo. Pídeselo a un administrador.');
      if (needPerm && ![needPerm].flat().some((perm) => securityStore.hasPermission(perm))) return refuse(missingPermission(needPerm, securityStore.attributes));
    }
  }

  // Si todo está bien o no requiere autenticación, retornamos true para permitir el acceso
  return true;
});
