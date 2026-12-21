<template>
  <main class="settings-page">
    <header class="page-header">
      <div class="title-wrap">
        <span class="icon"><i class="pi pi-sliders-h" aria-hidden="true"></i></span>
        <div><small>KiwiKERP / Fabricación</small><h1>Ajustes de Fabricación</h1></div>
      </div>
      <div class="actions">
        <Button label="Volver" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'Fabricacion' })" />
      </div>
    </header>

    <div v-if="loading" class="set-state"><i class="pi pi-spin pi-spinner"></i> Cargando ajustes…</div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else>
      <Message v-if="!canEdit" severity="warn" :closable="false" class="set-note">No tienes permiso para gestionar órdenes de fabricación: solo puedes consultarlo.</Message>

      <section class="set-card first" :class="{ on: requireRelease }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-lock" aria-hidden="true"></i></span>
            <div><label for="requireRelease" class="set-title">Exigir liberación al taller</label><p>Una OF nueva no se puede iniciar en el taller hasta que Planificación la libere y todo su material almacenable esté disponible y reservado para ella.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="requireRelease ? 'Activado' : 'Desactivado'" :severity="requireRelease ? 'success' : 'secondary'" />
            <ToggleSwitch v-model="requireRelease" inputId="requireRelease" :disabled="!canEdit || saving" />
          </div>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle" class="set-note">Una compra prevista o una OF hija sin terminar no habilitan la ejecución. Solo afecta a las OF que se confirmen a partir de que lo actives: las ya confirmadas y las que estén en ejecución siguen como están.</Message>
      </section>

      <section class="set-card" :class="{ on: allowClosedDays }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-calendar-times" aria-hidden="true"></i></span>
            <div><label for="allowClosedDays" class="set-title">Permitir planificar en días no laborables</label><p>Por defecto, «Reservar recursos por fase» no deja elegir un día en que los operarios tienen festivo o ausencia. Actívalo solo si algún taller trabaja en festivos.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="allowClosedDays ? 'Permitido' : 'Bloqueado'" :severity="allowClosedDays ? 'warn' : 'success'" />
            <ToggleSwitch v-model="allowClosedDays" inputId="allowClosedDays" :disabled="!canEdit || saving" />
          </div>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle" class="set-note">Los festivos salen del calendario laboral de cada empleado (el personal del año, si no el de su centro, si no el general). Si no hay un calendario activo y por defecto para el año, los festivos no se aplican. El plan automático y el simulador siempre respetan festivos, ausencias y turnos.</Message>
      </section>

      <section class="set-card" :class="{ on: childrenNearParent }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-sitemap" aria-hidden="true"></i></span>
            <div><label for="childrenNearParent" class="set-title">Planificar las hijas cerca de su padre</label><p>Si una OF padre tiene reservado un día, sus OF hijas (las que fabrican un componente suyo) no se planifican antes de ese día menos unos días laborables de margen. Así acaban justo antes de que la padre las necesite, en vez de adelantarse una semana.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="childrenNearParent ? 'Activado' : 'Desactivado'" :severity="childrenNearParent ? 'success' : 'secondary'" />
            <ToggleSwitch v-model="childrenNearParent" inputId="childrenNearParent" :disabled="!canEdit || saving" />
          </div>
        </div>
        <div class="set-grid">
          <div class="set-field"><label for="childrenMargin">Margen antes del día de la padre (días laborables)</label><InputNumber inputId="childrenMargin" v-model="childrenMarginDays" :min="0" :max="14" showButtons :disabled="!canEdit || saving || !childrenNearParent" /></div>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle" class="set-note">Solo afecta a las hijas sin día propio y a las que no han empezado. Si una hija no llega a acabar antes de que empiece su padre, el Secuenciador lo avisa. Con la padre sin día reservado no cambia nada.</Message>
      </section>

      <section class="set-card" :class="{ on: startedFirst }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-flag" aria-hidden="true"></i></span>
            <div><label for="startedFirst" class="set-title">Terminar antes lo ya empezado</label><p>Las órdenes que ya tienen alguna fase empezada o terminada se colocan antes que las que aún no han empezado, aunque estas tengan una fecha objetivo más cercana. Se acaba lo que está en marcha antes de abrir otra orden.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="startedFirst ? 'Activado' : 'Desactivado'" :severity="startedFirst ? 'success' : 'secondary'" />
            <ToggleSwitch v-model="startedFirst" inputId="startedFirst" :disabled="!canEdit || saving" />
          </div>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle" class="set-note">Solo cambia el orden entre órdenes con la misma prioridad; la prioridad que pongas a mano sigue mandando. Una orden sin empezar con fecha muy ajustada puede salir más tarde: revisa los avisos de retraso del Secuenciador.</Message>
      </section>

      <section class="set-card" :class="{ on: noSplit }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-minus-circle" aria-hidden="true"></i></span>
            <div><label for="noSplit" class="set-title">No partir las fases</label><p>Cada fase se coloca entera en un hueco continuo del Secuenciador, en lugar de repartirse en trozos entre otras órdenes. Así una fase de 16 minutos no queda dividida en cinco tramos.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="noSplit ? 'Activado' : 'Desactivado'" :severity="noSplit ? 'success' : 'secondary'" />
            <ToggleSwitch v-model="noSplit" inputId="noSplit" :disabled="!canEdit || saving" />
          </div>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle" class="set-note">Puede alargar un poco el plan, porque una fase espera al primer hueco donde quepa seguida. Si no cabe seguida en ningún sitio (por ejemplo, dura más que un turno), se coloca como siempre. No toca las fases empezadas, pausadas ni las fijadas a mano.</Message>
      </section>

      <section class="set-card" :class="{ on: parentWaits }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-sitemap" aria-hidden="true"></i></span>
            <div><label for="parentWaits" class="set-title">La principal espera a sus hijas</label><p>Ninguna fase de la orden principal empieza hasta que terminan las fases de sus órdenes hijas (por ejemplo, la torre y la placa). Es lo que indica la hoja de ruta: la fabricación se desbloquea cuando todo está hecho y reservado.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="parentWaits ? 'Activado' : 'Desactivado'" :severity="parentWaits ? 'success' : 'secondary'" />
            <ToggleSwitch v-model="parentWaits" inputId="parentWaits" :disabled="!canEdit || saving" />
          </div>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle" class="set-note">Solo añade esperas: no cambia órdenes, reservas ni stock. No toca las fases ya empezadas ni pausadas. La principal puede acabar más tarde, porque ya no aprovecha los huecos mientras las hijas trabajan.</Message>
      </section>

      <section class="set-card" :class="{ on: processOrder }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-list-check" aria-hidden="true"></i></span>
            <div><label for="processOrder" class="set-title">Respetar el orden de las fases del proceso</label><p>Si el proceso de fabricación no define qué fase va detrás de cuál, cada fase de la OF espera a la anterior por su número (10, 20, 30…), también cuando planificas para un día futuro. Así el plan no coloca el montaje antes de la preparación.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="processOrder ? 'Activado' : 'Desactivado'" :severity="processOrder ? 'success' : 'secondary'" />
            <ToggleSwitch v-model="processOrder" inputId="processOrder" :disabled="!canEdit || saving" />
          </div>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle" class="set-note">Solo afecta a las OF cuyas fases no tienen ninguna dependencia definida. Si el proceso sí las define («tras 10», «tras 20»…), mandan esas y no cambia nada. No toca las fases ya empezadas ni pausadas.</Message>
      </section>

      <section class="set-card" :class="{ on: reserveOnConfirm }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-lock" aria-hidden="true"></i></span>
            <div><label for="reserveOnConfirm" class="set-title">Reservar existencias al confirmar el pedido</label><p>Al confirmar un pedido de venta se reservan, línea a línea, las existencias que ya hay libres en Almacén (series concretas si el artículo lleva serie). Así el pedido cuenta como cubierto por el almacén y no compite por fecha con otros pedidos.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="reserveOnConfirm ? 'Activado' : 'Desactivado'" :severity="reserveOnConfirm ? 'success' : 'secondary'" />
            <ToggleSwitch v-model="reserveOnConfirm" inputId="reserveOnConfirm" :disabled="!canEdit || saving" />
          </div>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle" class="set-note">Reserva solo lo que hay libre (puede ser parcial) y nunca toca lo reservado por otros. No crea OF, pedidos de compra ni movimientos, y no afecta a pedidos ya confirmados ni a los artículos con lote. Las reservas se pueden liberar en Almacén → Reservas.</Message>
      </section>

      <section class="set-card" :class="{ on: timing.enabled }">
        <div class="set-head">
          <div class="set-heading">
            <span class="set-icon"><i class="pi pi-shopping-cart" aria-hidden="true"></i></span>
            <div><label for="timingEnabled" class="set-title">Avisar cuándo pedir el material</label><p>Cada día, desde que un pedido está aceptado, calcula cuándo hay que pedir cada material al proveedor (fecha en que se necesita − plazo de entrega del proveedor − margen) y avisa por la campana y por correo a los responsables de Fabricación. Pide lo más tarde posible para no inmovilizar dinero. Solo avisa: no crea pedidos.</p></div>
          </div>
          <div class="set-switch">
            <Tag :value="timing.enabled ? 'Activado' : 'Desactivado'" :severity="timing.enabled ? 'success' : 'secondary'" />
            <ToggleSwitch v-model="timing.enabled" inputId="timingEnabled" :disabled="!canEdit || saving" />
          </div>
        </div>
        <div class="set-grid">
          <div class="set-field"><label for="tSafety">Margen de seguridad (días)</label><InputNumber inputId="tSafety" v-model="timing.safetyDays" :min="0" :max="365" showButtons :disabled="!canEdit || saving" /></div>
          <div class="set-field"><label for="tLead">Plazo por defecto si el proveedor no lo indica (días)</label><InputNumber inputId="tLead" v-model="timing.defaultLeadDays" :min="0" :max="365" showButtons :disabled="!canEdit || saving" /></div>
          <div class="set-field"><label for="tNotice">Avisar con antelación de (días)</label><InputNumber inputId="tNotice" v-model="timing.noticeDays" :min="0" :max="365" showButtons :disabled="!canEdit || saving" /></div>
          <div class="set-field"><label for="tCons">Agrupar necesidades de hasta (días)</label><InputNumber inputId="tCons" v-model="timing.consolidateDays" :min="0" :max="365" showButtons :disabled="!canEdit || saving" /></div>
          <div class="set-field"><label for="tHorizon">Mirar hacia delante (días)</label><InputNumber inputId="tHorizon" v-model="timing.horizonDays" :min="1" :max="365" showButtons :disabled="!canEdit || saving" /></div>
          <div class="set-field"><label for="tHour">Hora de ejecución</label><InputNumber inputId="tHour" v-model="timing.runHour" :min="0" :max="23" suffix=" h" showButtons :disabled="!canEdit || saving" /></div>
        </div>
        <div class="set-inline"><ToggleSwitch v-model="timing.sendEmail" inputId="timingEmail" :disabled="!canEdit || saving" /><label for="timingEmail">Enviar también un correo con el resumen</label></div>
        <div class="set-actions">
          <Button label="Ver cuándo pedir" icon="pi pi-list" size="small" outlined severity="secondary" @click="timingVisible = true" />
          <Button label="Ejecutar ahora" icon="pi pi-bell" size="small" outlined :loading="running" :disabled="!canEdit || saving || !timing.enabled" @click="runNow" />
          <small v-if="timing.lastRun" class="set-last">Última ejecución: {{ timing.lastRun.replace("T", " ").slice(0, 16) }} · {{ timing.lastAlerts ?? 0 }} avisos</small>
        </div>
      </section>
      <footer v-if="canEdit" class="save-bar">
        <div class="save-line"></div>
        <div class="save-actions">
          <Button label="Guardar cambios" icon="pi pi-save" :loading="saving" :disabled="loading || !!error" @click="save" />
        </div>
      </footer>
    </template>
    <DlgCuandoPedir v-model:visible="timingVisible" />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Message from "primevue/message";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import InputNumber from "primevue/inputnumber";
import DlgCuandoPedir from "./Dlg_CuandoPedir.vue";
import { ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";

const router = useRouter();
const toast = useToast();
const securityStore = useSecurityStore();
const canEdit = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const requireRelease = ref(false);
const allowClosedDays = ref(false);
const childrenNearParent = ref(false);
const childrenMarginDays = ref(2);
const reserveOnConfirm = ref(false);
const processOrder = ref(false);
const parentWaits = ref(false);
const noSplit = ref(false);
const startedFirst = ref(false);
interface TimingSettings { enabled: boolean; safetyDays: number; defaultLeadDays: number; noticeDays: number; consolidateDays: number; horizonDays: number; runHour: number; sendEmail: boolean; lastRun: string | null; lastAlerts: number | null }
const timing = ref<TimingSettings>({ enabled: false, safetyDays: 5, defaultLeadDays: 14, noticeDays: 7, consolidateDays: 14, horizonDays: 365, runHour: 8, sendEmail: true, lastRun: null, lastAlerts: null });
const timingVisible = ref(false);
const running = ref(false);
async function runNow() {
  running.value = true;
  try {
    const r = await ordPost<{ alerts: number; recipients: number; emails: number }>("/WebRunManufacturingPurchaseTiming", {});
    toast.add({ severity: r.alerts ? "success" : "info", summary: r.alerts ? "Avisos enviados" : "Sin avisos", detail: r.alerts ? `${r.alerts} materiales por pedir · ${r.recipients} responsables · ${r.emails} correos.` : "No hay materiales que pedir ahora.", life: 6000 });
    await load();
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudo ejecutar", detail: ordMessage(e), life: 8000 });
  } finally {
    running.value = false;
  }
}

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const data = await ordGet<{ requireRelease: boolean; allowClosedDays?: boolean; childrenNearParent?: boolean; childrenMarginDays?: number; reserveOnConfirm?: boolean; processOrder?: boolean; parentWaits?: boolean; noSplit?: boolean; startedFirst?: boolean }>("/WebGetManufacturingSettings");
    requireRelease.value = !!data.requireRelease;
    allowClosedDays.value = !!data.allowClosedDays;
    childrenNearParent.value = !!data.childrenNearParent;
    reserveOnConfirm.value = !!data.reserveOnConfirm;
    processOrder.value = !!data.processOrder;
    parentWaits.value = !!data.parentWaits;
    noSplit.value = !!data.noSplit;
    startedFirst.value = !!data.startedFirst;
    childrenMarginDays.value = typeof data.childrenMarginDays === "number" ? data.childrenMarginDays : 2;
    timing.value = await ordGet<TimingSettings>("/WebGetManufacturingPurchaseTimingSettings");
  } catch (e) {
    error.value = ordMessage(e, "No se pudieron cargar los ajustes de Fabricación.");
  } finally {
    loading.value = false;
  }
}

/** Guarda los dos bloques de ajustes y se queda en la página con los valores ya guardados. */
async function save() {
  saving.value = true;
  try {
    await ordPost("/WebSaveManufacturingSettings", { requireRelease: requireRelease.value, allowClosedDays: allowClosedDays.value, childrenNearParent: childrenNearParent.value, childrenMarginDays: childrenMarginDays.value ?? 2, reserveOnConfirm: reserveOnConfirm.value, processOrder: processOrder.value, parentWaits: parentWaits.value, noSplit: noSplit.value, startedFirst: startedFirst.value });
    await ordPost("/WebSaveManufacturingPurchaseTimingSettings", { ...timing.value });
    toast.add({ severity: "success", summary: "Ajustes guardados", detail: requireRelease.value ? "Las OF que confirmes a partir de ahora exigirán liberación al taller." : "Las OF que confirmes a partir de ahora no exigirán liberación.", life: 4000 });
    await load();
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudieron guardar los ajustes", detail: ordMessage(e), life: 8000 });
  } finally {
    saving.value = false;
  }
}

onMounted(() => { void load(); });
</script>

<style scoped>
.save-bar { margin-top: 18px; }
.save-line { height: 2px; margin-bottom: 14px; background: #9cc10a; }
.save-actions { display: flex; justify-content: flex-end; }
.settings-page { width: 100%; padding: 18px 16px 90px; color: #273244; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 14px; padding: 15px 18px; border: 1px solid #e1e6eb; border-radius: 14px; background: #fff; box-shadow: 0 5px 16px rgba(31, 41, 55, .05); }
.title-wrap { display: flex; align-items: center; gap: 12px; min-width: 0; }
.title-wrap .icon { display: grid; flex: 0 0 auto; width: 45px; height: 45px; place-items: center; border-radius: 11px; color: #fff; background: linear-gradient(135deg, #87909f, #596273); }
.title-wrap small { color: #8b95a4; }
.title-wrap h1 { margin: 2px 0 0; font-size: 1.35rem; }
.actions { display: flex; gap: 6px; flex-wrap: wrap; }
.set-state { display: flex; align-items: center; justify-content: center; gap: .6rem; min-height: 200px; color: var(--p-text-muted-color, #687386); }
.set-card { margin-top: 14px; padding: 20px; border: 1px solid #e1e6eb; border-radius: 13px; background: #fff; box-shadow: 0 3px 11px rgba(30, 41, 59, .04); }
.set-card.first { margin-top: 0; }
.set-card.on { border-color: #9cc10a; background: color-mix(in srgb, #9cc10a 6%, #fff); }
.set-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 1.2rem; }
.set-heading { display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
.set-icon { display: grid; flex: 0 0 auto; width: 37px; height: 37px; place-items: center; border-radius: 9px; color: #5c7508; background: #eef5d3; }
.set-title { font-weight: 700; font-size: 1rem; cursor: pointer; }
.set-heading p { margin: 4px 0 0; color: #6b7686; font-size: .88rem; line-height: 1.45; max-width: 70ch; }
.set-switch { display: flex; align-items: center; gap: .75rem; flex: 0 0 auto; }
.set-switch :deep(.p-toggleswitch) { flex: 0 0 auto; width: 3rem; height: 1.75rem; }
.set-note { margin-top: 14px; }
.set-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .9rem 1.2rem; margin-top: 18px; }
.set-field { display: flex; flex-direction: column; gap: .3rem; min-width: 0; }
.set-field label { font-size: .82rem; color: var(--p-text-muted-color, #64748b); }
.set-inline { display: flex; align-items: center; gap: .6rem; margin-top: 16px; font-size: .9rem; }
.set-actions { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; margin-top: 16px; }
.set-last { color: var(--p-text-muted-color, #64748b); }
@media (max-width: 1000px) { .set-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 640px) { .set-grid { grid-template-columns: 1fr; } .set-head { flex-direction: column; } .page-header { flex-direction: column; align-items: flex-start; } }
</style>
