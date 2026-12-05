import { createApp, h } from 'vue';
import { createPinia } from 'pinia';
import { createRouter, createMemoryHistory, RouterView } from 'vue-router';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import ConfirmationService from 'primevue/confirmationservice';
import KiwiKTheme from '../src/theme/KiwiKTheme';
import Dashboard from '../src/views/Frm_Main/Dashboard/Pn_DashBoard.vue';
import Manufacturing from '../src/views/Fabricacion/Pn_FabricacionHub.vue';
import Warehouse from '../src/views/Almacen/Frm_Almacen.vue';
import { useAuthStore } from '../src/stores/authStore';
import { useSecurityStore } from '../src/stores/securityStore';
import { recordRecent } from '../src/services/Frm_Main/recentModules';
import { primeVueLocaleEs } from '../src/config/primeVueLocaleEs';
import axios from 'axios';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';
import '../src/assets/styles/global.css';

const stock = [
 {stockKey:'1',productCode:'RAT-MOU',productDescription:'Ratón óptico — dato simulado de precisión',warehouseName:'Principal',locationCode:'A-01',lotCode:null,physical:8.000001,reserved:0,available:8.000001},
 {stockKey:'2',productCode:'ACE-001',productDescription:'Aceite hidráulico (litros)',warehouseName:'Principal',locationCode:'A-02',lotCode:'L-1',physical:1234.56789,reserved:1.234567,available:1233.333323},
 {stockKey:'3',productCode:'TOR-001',productDescription:'Tornillos (unidades)',warehouseName:'Principal',locationCode:'A-03',lotCode:null,physical:0,reserved:2,available:-2},
];
axios.defaults.adapter = async config => {
 if(config.method !== 'get') throw Error('Escritura bloqueada en prueba local');
 const path = new URL(config.url!, location.origin).pathname;
 let data:any = [];
 if(path.endsWith('WebGetWarehouseStock')) {
   let rows=stock.filter(r=>JSON.stringify(r).toLowerCase().includes(decodeURIComponent(config.params?.query||'').toLowerCase()));
   // Simula búsqueda y la ordenación fija del endpoint actual, que ignora sort.
   rows=[...rows].sort((a,b)=>a.productCode.localeCompare(b.productCode));
   data={content:rows,totalElements:rows.length};
 } else if(path.endsWith('WebGetWarehouseOptions')) data={warehouses:[{id:1,label:'Principal'}],locations:[]};
 else if(path.endsWith('WebGetManufacturingStatistics')) data={manufacturingProducts:18,productsWithBom:12,activeBoms:9,draftBoms:3};
 else if(path.endsWith('WebGetTaskStats')) data={mine:4,overdue:2};
 else if(path.endsWith('WebGetSalesOrderStatistics')) data={pendingOrders:5,deliveryPendingQuantity:21};
 else if(path.endsWith('WebGetSalesInvoiceStatistics')) data={pendingCount:3,pendingAmount:2140,overdueCount:1};
 else if(path.includes('Statistics')||path.includes('Summary')) data={pendingCount:0,pendingAmount:0,issuedCount:0,draftCount:0,pendingInvoiceCount:0,overdueCount:0};
 else if(path.includes('Warehouse')) data={content:[],totalElements:0};
 return {config,status:200,statusText:'OK',headers:{},data};
};
const routes=[{path:'/',name:'Dashboard',component:Dashboard},{path:'/fabricacion',name:'Fabricacion',component:Manufacturing},{path:'/almacen',name:'Almacen',component:Warehouse}];
for(const name of ['Tareas','TareasPendientes','Presupuestos','Pedidos','Facturas','Rectificativas','AlbaranesCompra','FacturasCompra','ProductosFabricacion','FabricacionFases','FabricacionCentrosTrabajo','FabricacionProcesos']) routes.push({path:'/'+name,name,component:{render:()=>h('p','Destino: '+name)}} as any);
const router=createRouter({history:createMemoryHistory(),routes});
const pinia=createPinia();
const app=createApp({render:()=>h('div',[h('nav',{style:'display:flex;flex-wrap:wrap;gap:12px;padding:12px;background:white'},[h('span','Prueba local · datos simulados'),...['Dashboard','Fabricacion','Almacen'].map(name=>h('button',{onClick:()=>router.push({name})},name))]),h(RouterView)])});
app.use(pinia);
useAuthStore(pinia).setUser({pkid:1,name:'Prueba',admin:true,userDsCode:'TEST'},'fixture-only');
useSecurityStore(pinia).admin=true;
recordRecent('Fabricacion');recordRecent('Almacen');
app.use(router).use(PrimeVue,{locale:primeVueLocaleEs,theme:{preset:KiwiKTheme,options:{cssLayer:{name:'primevue',order:'tailwind-base, primevue, tailwind-utilities'}}},size:'small'}).use(ToastService).use(ConfirmationService);
router.isReady().then(()=>app.mount('#app'));
