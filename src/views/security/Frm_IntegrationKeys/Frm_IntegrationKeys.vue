<template>
  <div class="keys-page">
    <header class="page-header">
      <div class="flex align-items-center gap-3">
        <div class="page-icon"><i class="pi pi-key"></i></div>
        <div>
          <span class="breadcrumb">Configuración / Datos maestros</span>
          <h1>Claves de programas</h1>
          <p>Cada programa o equipo que habla con KiwiKERP entra con su propia clave.</p>
        </div>
      </div>
      <nav class="flex align-items-center gap-1">
        <Button label="Ajustes" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'Frm_Ajustes', query: { tab: '3' } })" />
        <Button label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Dashboard' })" />
      </nav>
    </header>

    <section class="keys-card">
      <Toolbar class="keys-toolbar">
        <template #start><ToggleSwitch v-model="showClosed" inputId="closed" /><label for="closed" class="ml-2">Ver caducadas y revocadas</label></template>
        <template #end><Button label="Nueva clave" icon="pi pi-plus" size="small" @click="dialog?.open('new')" /></template>
      </Toolbar>
      <Message v-if="error" severity="error" :closable="false" class="m-3">{{ error }}</Message>
      <div v-else-if="loaded && !rows.length" class="empty">
        <i class="pi pi-key"></i>
        <strong>{{ keys.length ? 'No hay ninguna clave activa' : 'Todavía no hay claves' }}</strong>
        <span>Crea una para cada programa, en lugar de darle el usuario y la contraseña de una persona.</span>
      </div>
      <div v-else class="keys-table">
        <GenericDataTable :localRows="rows" dataKey="id" showPaginator>
          <Column field="name" header="Programa" sortable />
          <Column field="userName" header="Actúa como" sortable />
          <Column header="Servicios" style="width: 9rem"><template #body="{ data }"><span v-tooltip.top="serviceNames(data.services)">{{ data.services.length }}</span></template></Column>
          <Column field="expiresAt" header="Vale hasta" sortable style="width: 9rem"><template #body="{ data }">{{ day(data.expiresAt) }}</template></Column>
          <Column field="lastUsedAt" header="Último uso" sortable style="width: 11rem"><template #body="{ data }">{{ data.lastUsedAt ? moment(data.lastUsedAt) : 'Nunca' }}</template></Column>
          <Column field="status" header="Estado" sortable style="width: 11rem"><template #body="{ data }"><Tag :value="KEY_STATUS[data.status as IntegrationKey['status']].label" :severity="KEY_STATUS[data.status as IntegrationKey['status']].severity" /> </template></Column>
          <Column header="Acciones" style="width: 5rem"><template #body="{ data }"><Button v-if="data.status !== 'REVOKED'" icon="pi pi-ellipsis-v" text rounded :aria-label="`Acciones de ${data.name}`" @click="openMenu($event, data)" /></template></Column>
        </GenericDataTable>
      </div>
    </section>
    <Menu ref="menu" :model="actions" popup />
    <Dlg_IntegrationKey ref="dialog" @saved="load" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import axios from 'axios';
import Button from 'primevue/button';
import Column from 'primevue/column';
import Menu from 'primevue/menu';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import ToggleSwitch from 'primevue/toggleswitch';
import Toolbar from 'primevue/toolbar';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import GenericDataTable from '@/components/shared/GenericDataTable.vue';
import Dlg_IntegrationKey from './Dlg_IntegrationKey.vue';
import { backendUrl } from '@/services/backendUrl';
import { KEY_STATUS, type IntegrationKey } from '@/services/integrationKeys';
import { describeService } from '@/services/integrationServiceNames';

const router = useRouter();
const confirm = useConfirm();
const toast = useToast();
const dialog = ref<InstanceType<typeof Dlg_IntegrationKey>>();
const menu = ref();
const keys = ref<IntegrationKey[]>([]);
const loaded = ref(false);
const error = ref('');
const showClosed = ref(false);
const selected = ref<IntegrationKey | null>(null);
const rows = computed(() => keys.value.filter((key) => showClosed.value || key.status === 'ACTIVE' || key.status === 'EXPIRING') as unknown as Record<string, unknown>[]);
const actions = computed(() => [
  { label: 'Cambiar servicios', icon: 'pi pi-list-check', command: () => dialog.value?.open('edit', selected.value!) },
  { label: 'Renovar', icon: 'pi pi-refresh', command: () => dialog.value?.open('renew', selected.value!) },
  { separator: true },
  { label: 'Revocar', icon: 'pi pi-ban', command: revoke },
]);

const serviceNames = (services: string[]) => services.slice(0, 12).map((service) => describeService(service).title).join('\n') + (services.length > 12 ? `\ny ${services.length - 12} más` : '');
const day = (value: string) => new Date(value).toLocaleDateString('es-ES');
const moment = (value: string) => new Date(value).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });

async function load() {
  error.value = '';
  try {
    keys.value = (await axios.get(backendUrl('/WebIntegrationKeys'))).data;
  } catch {
    error.value = 'No se han podido cargar las claves.';
  } finally {
    loaded.value = true;
  }
}

function openMenu(event: Event, key: IntegrationKey) {
  selected.value = key;
  menu.value.toggle(event);
}

function revoke() {
  const key = selected.value!;
  confirm.require({
    header: 'Revocar la clave',
    message: `${key.name} dejará de poder entrar ahora mismo. No se puede deshacer.`,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'Cancelar', severity: 'secondary' },
    acceptProps: { label: 'Revocar', severity: 'danger' },
    accept: async () => {
      try {
        await axios.post(backendUrl(`/WebIntegrationKeys/${key.id}/revoke`));
        toast.add({ severity: 'success', summary: 'Clave revocada', life: 3000 });
        await load();
      } catch {
        toast.add({ severity: 'error', summary: 'No se ha podido revocar', detail: 'La clave sigue activa. Inténtalo de nuevo.', life: 6000 });
      }
    },
  });
}

onMounted(load);
</script>

<style scoped>
.keys-page { min-height: calc(100dvh - 66px); padding: 18px 16px 72px; box-sizing: border-box; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 18px; padding: 15px 20px; border: 1px solid #e3e8d2; border-radius: 15px; background: var(--p-content-background); box-shadow: 0 6px 18px rgba(31, 41, 55, .055); }
.page-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #38a4d8, #2875b6); }
.page-icon i { font-size: 1.3rem; }
.breadcrumb { color: var(--p-text-muted-color); font-size: .8rem; font-weight: 700; }
h1 { margin: 3px 0 2px; font-size: 1.38rem; }
.page-header p { margin: 0; color: var(--p-text-muted-color); font-size: .92rem; }
.keys-card { display: flex; flex-direction: column; height: clamp(480px, calc(100dvh - 270px), 800px); border: 1px solid var(--p-content-border-color); border-radius: 14px; overflow: hidden; background: var(--p-content-background); box-shadow: 0 5px 18px rgba(30, 41, 59, .055); }
.keys-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid var(--p-content-border-color); border-radius: 0; }
.keys-table { flex: 1 1 auto; min-height: 0; padding: 1rem; }
.empty { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: .5rem; padding: 2rem; text-align: center; color: var(--p-text-muted-color); }
.keys-table :deep(.p-tag) { white-space: nowrap; }
.empty i { font-size: 2rem; }
.empty strong { color: var(--p-text-color); }
@media (max-width: 700px) { .page-header { align-items: flex-start; } .page-header p, .page-header nav :deep(.p-button-label) { display: none; } }
</style>
