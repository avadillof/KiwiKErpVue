<template>
  <div class="transition-page">
    <header class="page-header">
      <div class="flex align-items-center gap-3">
        <div class="page-icon"><i class="pi pi-lock"></i></div>
        <div>
          <span class="breadcrumb">Configuración / Datos maestros</span>
          <h1>Permisos obligatorios</h1>
          <p>A quién le falta un permiso para lo que hace. Lo decide el responsable de la empresa; aquí no se concede nada.</p>
        </div>
      </div>
      <nav class="flex align-items-center gap-1">
        <Button label="Ajustes" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'Frm_Ajustes', query: { tab: '3' } })" />
        <Button label="Actualizar" icon="pi pi-refresh" severity="secondary" text :loading="loading" @click="load" />
      </nav>
    </header>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Skeleton v-else-if="!report" height="22rem" borderRadius="14px" />
    <template v-else>
      <section class="state">
        <Tag :value="MODES[report.mode].label" :severity="MODES[report.mode].severity" />
        <p>{{ MODES[report.mode].about }}</p>
        <span class="text-color-secondary">{{ report.explicit ? 'Fijado en esta instalación.' : 'Es el valor de serie: puede cambiar con una actualización.' }} El Portal, las contraseñas y PIN y la comprobación de la AEAT se activan aparte.</span>
      </section>
      <Message v-if="report.modeProblem" severity="error" :closable="false" class="mb-3">
        {{ report.modeProblem }} Mientras se corrige se aplica el modo «{{ MODES[report.mode].label }}» y no se rebaja al reiniciar. Hay que escribir un solo «mode» válido en gate.properties, en el servidor.
      </Message>
      <Message v-if="report.anonymousServices.length" severity="warn" :closable="false" class="mb-3">
        Hasta el {{ day(report.anonymousUntil) }}, {{ report.anonymousServices.length === 1 ? 'un servicio responde' : `${report.anonymousServices.length} servicios responden` }} sin identificarse por un programa antiguo. Dale una clave antes de esa fecha.
      </Message>

      <section class="transition-card">
        <Toolbar class="transition-toolbar">
          <template #start><SelectButton v-model="view" :options="views" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-label="Qué se ve" /></template>
          <template #end><ToggleSwitch v-model="showSolved" inputId="solved" /><label for="solved" class="ml-2">Ver también lo ya decidido</label></template>
        </Toolbar>
        <div v-if="!rows.length" class="empty">
          <i class="pi pi-check-circle"></i>
          <strong>{{ emptyTitle }}</strong>
          <span>{{ emptyText }}</span>
        </div>
        <div v-else class="transition-table">
          <GenericDataTable :localRows="rows" dataKey="key" showPaginator>
            <Column field="who" :header="view === 'users' ? 'Usuario' : 'Programa y equipo'" sortable style="width: 14rem" />
            <Column field="title" header="Qué hace" sortable><template #body="{ data }"><span v-tooltip.top="data.service">{{ data.title }}</span></template></Column>
            <Column field="effect" header="Qué pasa" sortable style="width: 13rem" />
            <Column field="needs" header="Permiso necesario" sortable />
            <Column field="times" header="Veces" sortable style="width: 6rem" />
            <Column field="lastSeen" header="Última vez" sortable style="width: 10rem"><template #body="{ data }">{{ moment(data.lastSeen) }}</template></Column>
            <Column field="state" header="Estado" sortable style="width: 11rem"><template #body="{ data }"><Tag v-tooltip.left="data.note" :value="data.state" :severity="data.severity" /></template></Column>
            <Column header="Acciones" style="width: 5rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Acciones de ${data.who}`" @click="openMenu($event, data)" /></template></Column>
          </GenericDataTable>
        </div>
      </section>
    </template>
    <Menu ref="menu" :model="actions" popup />
    <Dlg_NotGranted ref="dialog" @saved="load" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import axios from 'axios';
import Button from 'primevue/button';
import Column from 'primevue/column';
import Menu from 'primevue/menu';
import Message from 'primevue/message';
import SelectButton from 'primevue/selectbutton';
import Skeleton from 'primevue/skeleton';
import Tag from 'primevue/tag';
import ToggleSwitch from 'primevue/toggleswitch';
import Toolbar from 'primevue/toolbar';
import GenericDataTable from '@/components/shared/GenericDataTable.vue';
import { backendUrl } from '@/services/backendUrl';
import { describeService } from '@/services/integrationServiceNames';
import Dlg_NotGranted from './Dlg_NotGranted.vue';
import { decide, decisionError, MODES, permissionText, REASONS, STATUS, type TransitionReport, type TransitionRow } from '@/services/securityTransition';

const router = useRouter();
const report = ref<TransitionReport | null>(null);
const loading = ref(false);
const error = ref('');
const view = ref<'users' | 'programs'>('users');
const showSolved = ref(false);
interface Shown { key: number; who: string; service: string; userId: number | null; title: string; effect: string; needs: string; times: number; lastSeen: string; status: TransitionRow['status']; state: string; severity: string; note: string }
const toast = useToast();
const menu = ref();
const dialog = ref<InstanceType<typeof Dlg_NotGranted>>();
const selected = ref<Shown | null>(null);
const actions = computed(() => {
  const row = selected.value;
  if (view.value === 'programs') return [{ label: 'Darle una clave', icon: 'pi pi-key', command: () => router.push({ name: 'IntegrationKeys' }) }];
  const users = { label: 'Ir a usuarios y permisos', icon: 'pi pi-users', command: () => router.push({ name: 'Frm_Ajustes', query: { tab: '2' } }) };
  if (row?.status === 'PENDING') return [users, { label: 'No conceder', icon: 'pi pi-ban', command: () => dialog.value?.open({ who: row.who, title: row.title, service: row.service, userId: row.userId! }) }];
  if (row?.status === 'DENIED') return [users, { label: 'Volver a estudiarlo', icon: 'pi pi-replay', command: () => review(row) }];
  return [users];
});

const open = (row: TransitionRow) => row.status === 'PENDING' || row.status === 'WORKS';
const kind = (users: boolean) => (report.value?.rows ?? []).filter((row) => (row.kind === 'USER') === users);
const views = computed(() => [{ label: `Usuarios (${kind(true).filter(open).length})`, value: 'users' }, { label: `Programas (${kind(false).filter(open).length})`, value: 'programs' }]);
const rows = computed(() => kind(view.value === 'users').filter((row) => showSolved.value || open(row)).map((row, index): Shown => {
  const user = row.userName ?? `Usuario ${row.userId}`;
  const program = [row.program && row.program !== 'null' ? row.program : 'Programa sin nombre', row.origin, row.userId !== null ? `como ${user}` : ''].filter(Boolean).join(', ');
  return {
    key: index, service: row.service, userId: row.userId, times: row.times, lastSeen: row.lastSeen, status: row.status,
    who: row.kind === 'USER' ? user : program,
    title: row.title ?? (row.service.includes(' ') ? describeService(row.service).title : report.value!.names[row.service] || row.service),
    effect: REASONS[row.reason] ?? row.reason,
    needs: permissionText(row.permission, report.value!.names) || 'Lo comprueba la propia función',
    state: STATUS[row.status].label, severity: STATUS[row.status].severity,
    note: row.status === 'DENIED' ? [row.decision, row.decidedBy, row.decidedAt ? moment(row.decidedAt) : ''].filter(Boolean).join('\n') : '',
  };
}) as unknown as Record<string, unknown>[]);
const watching = computed(() => !!report.value && report.value.mode !== 'OFF' && report.value.mode !== 'LOCKS');
const emptyTitle = computed(() => (view.value === 'users' && !watching.value ? 'No se está observando' : 'Nada pendiente'));
const emptyText = computed(() => {
  if (view.value === 'programs') return `Ningún programa ha entrado sin clave ni ha pedido más de lo que tiene en los últimos ${report.value?.days} días.`;
  if (watching.value) return `No queda nada por decidir de los últimos ${report.value?.days} días. Comprueba que en ese tiempo se han usado todos los módulos.`;
  return 'Hay que activar la observación en el servidor para saber a quién le falta algo.';
});

const day = (value: string | null) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString('es-ES') : '');
const moment = (value: string) => new Date(value.replace(' ', 'T')).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });

function openMenu(event: Event, row: unknown) {
  selected.value = row as Shown;
  menu.value.toggle(event);
}

async function review(row: Shown) {
  try {
    await decide(row.service, row.userId!, 'REVIEW');
    await load();
  } catch (e) {
    toast.add({ severity: 'error', summary: 'No se ha guardado', detail: decisionError(e), life: 6000 });
  }
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    report.value = (await axios.get(backendUrl('/WebSecurityTransition'))).data;
  } catch {
    error.value = 'No se ha podido cargar. Inténtalo de nuevo.';
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.transition-page { min-height: calc(100dvh - 66px); padding: 18px 16px 72px; box-sizing: border-box; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 18px; padding: 15px 20px; border: 1px solid #e3e8d2; border-radius: 15px; background: var(--p-content-background); box-shadow: 0 6px 18px rgba(31, 41, 55, .055); }
.page-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #38a4d8, #2875b6); }
.page-icon i { font-size: 1.3rem; }
.breadcrumb { color: var(--p-text-muted-color); font-size: .8rem; font-weight: 700; }
h1 { margin: 3px 0 2px; font-size: 1.38rem; }
.page-header p { margin: 0; color: var(--p-text-muted-color); font-size: .92rem; }
.state { margin: 0 4px 16px; }
.state p { max-width: 85ch; margin: .5rem 0 .2rem; }
.transition-card { display: flex; flex-direction: column; height: clamp(440px, calc(100dvh - 350px), 800px); border: 1px solid var(--p-content-border-color); border-radius: 14px; overflow: hidden; background: var(--p-content-background); }
.transition-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid var(--p-content-border-color); border-radius: 0; }
.transition-table { flex: 1 1 auto; min-height: 0; padding: 1rem; }
.transition-table :deep(.p-tag) { white-space: nowrap; }
.empty { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: .5rem; padding: 2rem; text-align: center; color: var(--p-text-muted-color); }
.empty i { font-size: 2rem; }
.empty strong { color: var(--p-text-color); }
@media (max-width: 700px) { .page-header { align-items: flex-start; } .page-header p, .page-header nav :deep(.p-button-label) { display: none; } }
</style>
