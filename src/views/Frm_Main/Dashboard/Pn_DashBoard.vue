<template>
  <main class="dashboard">
    <section class="dashboard-hero">
      <div class="hero-main">
        <span class="hero-icon"><i class="pi pi-th-large" /></span>
        <div class="hero-copy">
          <span class="hero-eyebrow">Espacio de trabajo</span>
          <h1>Panel de control</h1>
          <p>Accede a las áreas de KiwiKERP y continúa con la gestión diaria de tu empresa.</p>
        </div>
      </div>
    </section>

    <section v-if="recents.length" class="recents-section" aria-label="Módulos recientes">
      <div class="section-heading compact">
        <div><span class="section-kicker">Continuar</span><h2>Accesos recientes</h2></div>
      </div>
      <div class="recents-row">
        <button
          v-for="r in recents"
          :key="r.name"
          type="button"
          class="recent-chip"
          @click="navegarA(r.name)"
        >
          <span class="recent-icon" :style="{ color: r.color }"
            ><i :class="r.icon" /></span
          ><span>{{ r.label }}</span>
        </button>
      </div>
    </section>

    <section v-if="generalActionCards.length || salesActionCards.length || purchaseActionCards.length || manufacturingActionCards.length" class="actions-section" aria-label="Acciones pendientes">
      <div class="section-heading compact">
        <div><span class="section-kicker">Atención general</span><h2>Tu trabajo pendiente</h2></div>
      </div>
      <div v-if="generalActionCards.length" class="actions-grid actions-grid--general">
        <button
          v-for="k in generalActionCards"
          :key="k.key"
          type="button"
          class="action-card"
          :class="{ 'action-card--quiet': k.value === 0, 'action-card--pending': k.value != null && k.value > 0 }"
          @click="navegarA(k.route)"
        >
          <span class="action-icon" :style="{ background: k.gradient }"><i :class="k.icon" /></span>
          <span class="action-copy">
            <strong>{{ k.value == null ? "—" : fmt(k.value) }}</strong>
            <span>{{ k.label }}</span>
            <small>{{ k.sub }}</small>
          </span>
          <i class="pi pi-chevron-right action-arrow" />
        </button>
      </div>

      <div v-if="salesActionCards.length" class="area-actions area-actions--sales">
        <div class="area-actions__heading">
          <span class="area-actions__icon"><i class="pi pi-shopping-cart" /></span>
          <div><span>Área de Ventas</span><small>Clientes, entregas y cobros</small></div>
        </div>
        <div class="actions-grid">
          <button v-for="k in salesActionCards" :key="k.key" type="button" class="action-card" :class="{ 'action-card--quiet': k.value === 0, 'action-card--pending': k.value != null && k.value > 0 }" @click="navegarA(k.route)">
            <span class="action-icon" :style="{ background: k.gradient }"><i :class="k.icon" /></span>
            <span class="action-copy"><strong>{{ k.value == null ? '—' : fmt(k.value) }}</strong><span>{{ k.label }}</span><small>{{ k.sub }}</small></span>
            <i class="pi pi-chevron-right action-arrow" />
          </button>
        </div>
      </div>

      <div v-if="purchaseActionCards.length" class="area-actions area-actions--purchases">
        <div class="area-actions__heading">
          <span class="area-actions__icon"><i class="pi pi-truck" /></span>
          <div><span>Área de Compras</span><small>Proveedores, recepciones y pagos</small></div>
        </div>
        <div class="actions-grid">
          <button v-for="k in purchaseActionCards" :key="k.key" type="button" class="action-card" :class="{ 'action-card--quiet': k.value === 0, 'action-card--pending': k.value != null && k.value > 0 }" @click="navegarA(k.route)">
            <span class="action-icon" :style="{ background: k.gradient }"><i :class="k.icon" /></span>
            <span class="action-copy"><strong>{{ k.value == null ? '—' : fmt(k.value) }}</strong><span>{{ k.label }}</span><small>{{ k.sub }}</small></span>
            <i class="pi pi-chevron-right action-arrow" />
          </button>
        </div>
      </div>

      <div v-if="manufacturingActionCards.length" class="area-actions area-actions--manufacturing">
        <div class="area-actions__heading">
          <span class="area-actions__icon"><i class="pi pi-cog" /></span>
          <div><span>Área de Fabricación</span><small>Productos técnicos y estructuras de materiales</small></div>
        </div>
        <div class="actions-grid">
          <button v-for="k in manufacturingActionCards" :key="k.key" type="button" class="action-card" :class="{ 'action-card--quiet': k.value === 0, 'action-card--pending': k.value != null && k.value > 0 }" @click="navegarA(k.route)">
            <span class="action-icon" :style="{ background: k.gradient }"><i :class="k.icon" /></span>
            <span class="action-copy"><strong>{{ k.value == null ? '—' : fmt(k.value) }}</strong><span>{{ k.label }}</span><small>{{ k.sub }}</small></span>
            <i class="pi pi-chevron-right action-arrow" />
          </button>
        </div>
      </div>
    </section>

    <SalesCalendar v-if="showCalendar" />
    <CompanySnapshot v-if="showCompanySnapshot" />
  </main>
</template>

<script lang="ts">
import { computed, defineComponent, watch } from 'vue';
import { DashboardController } from '../../../services/Frm_Main/Dashboard/Pn_DashBoard';
import { useMessagesStore } from '@/stores/messagesStore';
import SalesCalendar from './SalesCalendar.vue';
import CompanySnapshot from './CompanySnapshot.vue';
import { useSecurityStore } from '@/stores/securityStore';
import { PERM } from '@/services/Frm_Main/permissions';
import { commercialAccess } from '@/services/Frm_Main/Dashboard/commercialAccess';

export default defineComponent({
  name: 'Pn_DashBoard',
  components: { SalesCalendar, CompanySnapshot },
  setup() {
    const { recents, generalActionCards, salesActionCards, purchaseActionCards, manufacturingActionCards, fmt, navegarA, refresh } = DashboardController();
    const messagesStore = useMessagesStore();
    const security = useSecurityStore();
    // Sin permiso en Ventas ni en Compras no se enseñan sus cifras ni su calendario.
    const commercial = computed(() => commercialAccess(security));
    const showCalendar = computed(() =>
      commercial.value.quotes || commercial.value.orders || commercial.value.invoices || commercial.value.deliveries || commercial.value.purchases
      || (security.isApplicationModuleEnabled('TASKS') && security.hasPermission(PERM.TASK_ACCESS))
      || (security.isApplicationModuleEnabled('MANUFACTURING') && security.hasPermission(PERM.MANUFACTURING_ACCESS) && security.hasPermission(PERM.MANUFACTURING_ORDERS))
    );
    const showCompanySnapshot = computed(() => commercial.value.sales || commercial.value.purchases);
    watch(
      () => messagesStore.feedVersion,
      () => refresh()
    );
    return {
      recents,
      generalActionCards,
      salesActionCards,
      purchaseActionCards,
      manufacturingActionCards,
      fmt,
      navegarA,
      showCalendar,
      showCompanySnapshot
    };
  }
});
</script>

<style scoped>
.dashboard { --kiwi: #9cc10a; --kiwi-dark: #648506; width: 100%; padding: 18px 18px 88px; color: #243044; background: linear-gradient(180deg, #f7fbee 0%, #fff 32%); }
.dashboard-hero { position: relative; isolation:isolate; display: flex; align-items: center; justify-content: space-between; min-height: 96px; padding: 15px 24px; overflow: hidden; border: 1px solid #e3e8d2; border-radius: 16px; background: linear-gradient(120deg, #fff 0%, #fbfdf3 62%, #f3f8e4 100%); box-shadow: 0 6px 18px rgba(31,41,55,.07); }
.dashboard-hero::after { content:""; position:absolute; z-index:0; width:300px; height:300px; right:20px; top:50%; transform:translateY(-50%); background:url('/logos/logo512.png') center/contain no-repeat; filter:grayscale(1); opacity:.075; pointer-events:none; }
.hero-main { position: relative; z-index: 1; display: flex; align-items: center; gap: 16px; }
.hero-icon { display: grid; width: 52px; height: 52px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #b1d70e, #719808); box-shadow: 0 9px 20px rgba(113,152,8,.24); }
.hero-icon i { font-size: 1.35rem; }
.hero-copy { position: relative; z-index: 1; max-width: 720px; }
.hero-eyebrow,.section-kicker { color: var(--kiwi-dark); font-size: .78rem; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.hero-eyebrow { display: inline-flex; align-items: center; gap: 8px; }
.dashboard-hero h1 { margin: 5px 0 3px; color: #172033; font-size: clamp(1.5rem,2.5vw,1.85rem); line-height: 1.05; }
.dashboard-hero p { margin: 0; color: #657084; font-size: 1rem; line-height: 1.4; }

.recents-section { margin-top: 22px; }
.section-heading { display: flex; align-items: end; justify-content: space-between; gap: 20px; margin-bottom: 16px; }
.section-heading.compact { margin-bottom: 10px; }
.section-heading h2 { margin: 4px 0 0; color: #253047; font-size: 1.3rem; }
.recents-row { display: flex; flex-wrap: wrap; gap: 10px; }
.recent-chip { display: inline-flex; align-items: center; gap: 9px; padding: 7px 14px 7px 8px; border: 1px solid #e5e9f0; border-radius: 999px; background: #fff; color: #344054; font: inherit; font-size: .88rem; font-weight: 700; cursor: pointer; box-shadow: 0 3px 10px rgba(17,24,39,.05); transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease; }
.recent-chip:hover { transform: translateY(-2px); border-color: #cfe0a8; box-shadow: 0 8px 18px rgba(17,24,39,.09); }
.recent-icon { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 50%; font-size: .8rem; background: #f2f7e2; }

.actions-section { margin-top: 22px; }
.actions-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.actions-grid--general { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 760px; }
.area-actions { margin-top: 18px; padding: 14px; border: 1px solid #e6ecd7; border-radius: 16px; background: #fbfdf4; }
.area-actions--sales { border-left: 4px solid #9cc10a; }
.area-actions--purchases { border-color: #f2e2d0; border-left: 4px solid #dc7c22; background: #fff8f1; }
.area-actions--manufacturing { border-color: #e4ecd4; border-left: 4px solid #6f8e11; background: #f8fbf0; }
.area-actions__heading { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.area-actions__heading > div { display: flex; flex-direction: column; }
.area-actions__heading span { color: #253047; font-size: .92rem; font-weight: 800; }
.area-actions__heading small { color: #596475; font-size: .86rem; }
.area-actions__icon { display: grid; width: 34px; height: 34px; place-items: center; border-radius: 9px; background: #eef4dc; color: #648506 !important; }
.area-actions--purchases .area-actions__icon { background: #fbe9d7; color: #c96a1e !important; }
.area-actions--manufacturing .area-actions__icon { background: #edf4dc; color: #536d12 !important; }
.action-card { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid #e3e8d2; border-radius: 12px; background: #fff; text-align: left; cursor: pointer; box-shadow: 0 4px 14px rgba(31,41,55,.05); transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease; }
.action-card:hover { transform: translateY(-3px); border-color: #cfe0a8; box-shadow: 0 10px 24px rgba(31,41,55,.1); }
.action-card--pending { border-left: 4px solid var(--kiwi); border-color: #dbe8b8; background: #fcfef7; }
.action-card--quiet { background: #fff; border-color: #e7ecdd; box-shadow: 0 3px 10px rgba(31,41,55,.04); }
.action-card--quiet .action-copy strong { color: #243044; }
.action-card:focus-visible, .recent-chip:focus-visible { outline: 2px solid var(--kiwi-dark); outline-offset: 3px; }
.action-icon { display: grid; width: 44px; height: 44px; flex: 0 0 auto; place-items: center; border-radius: 12px; color: #fff; box-shadow: inset 0 1px rgba(255,255,255,.25), 0 4px 10px rgba(38,48,68,.12); }
.action-icon i { font-size: 1.15rem; }
.action-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; }
.action-copy strong { font-size: 1.3rem; line-height: 1.1; color: #172033; font-variant-numeric: tabular-nums; }
.action-copy > span { font-size: .92rem; font-weight: 700; color: #202939; }
.action-copy small { color: #596475; font-size: .86rem; margin-top: 3px; line-height: 1.4; overflow-wrap: anywhere; }
.action-arrow { flex: 0 0 auto; color: #c3cad6; font-size: .75rem; }

@media (max-width: 1400px) { .actions-grid:not(.actions-grid--general) { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 1180px) { .actions-grid:not(.actions-grid--general) { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 720px) {
  .dashboard { padding: 18px 15px 78px; }
  .dashboard-hero { min-height: auto; padding: 27px 24px; }
  .dashboard-hero::after { width: 220px; height: 220px; right: -25px; opacity: .05; }
  .section-heading { align-items: flex-start; flex-direction: column; }
  .actions-grid { grid-template-columns: 1fr; }
}
</style>
