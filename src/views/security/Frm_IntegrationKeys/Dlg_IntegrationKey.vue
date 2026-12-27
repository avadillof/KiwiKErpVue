<template>
  <Dialog v-model:visible="visible" :header="titles[mode]" modal :draggable="false" :style="{ width: '620px' }" :breakpoints="{ '700px': '96vw' }" class="kiwik-dialog" :closable="!busy">
    <!-- La clave solo se puede leer aquí y ahora -->
    <div v-if="secret" class="flex flex-column gap-3 pt-2">
      <Message severity="warn" :closable="false">Copia la clave ahora. Al cerrar esta ventana ya no se podrá ver.</Message>
      <InputGroup>
        <InputText :modelValue="secret" readonly aria-label="Clave" class="key-text" @focus="($event.target as HTMLInputElement).select()" />
        <Button :icon="copied ? 'pi pi-check' : 'pi pi-copy'" :label="copied ? 'Copiada' : 'Copiar'" @click="copy" />
      </InputGroup>
      <span class="text-color-secondary">El programa la envía en cada petición, en la cabecera <code>X-KERP-Key</code>.</span>
      <Message v-if="mode === 'renew'" severity="info" :closable="false">La clave anterior sigue valiendo 7 días, como mucho, para que puedas cambiarla sin cortes.</Message>
    </div>

    <div v-else class="flex flex-column gap-4 pt-3">
      <template v-if="mode !== 'renew'">
        <FloatLabel variant="on">
          <InputText id="key_name" v-model="name" maxlength="80" fluid :invalid="tried && !name.trim()" />
          <label for="key_name">Programa o equipo</label>
        </FloatLabel>
        <div v-if="mode === 'new'">
          <FloatLabel variant="on">
            <Select id="key_user" v-model="userId" :options="users" optionLabel="name" optionValue="id" filter fluid :invalid="tried && !userId" :loading="loading" />
            <label for="key_user">Usuario en cuyo nombre actúa</label>
          </FloatLabel>
          <small class="text-color-secondary">La clave nunca puede más que este usuario. Los administradores no aparecen.</small>
        </div>
        <div>
          <FloatLabel variant="on">
            <MultiSelect id="key_services" v-model="services" :options="groups" optionLabel="label" optionValue="value" optionGroupLabel="label" optionGroupChildren="items" filter fluid :maxSelectedLabels="2"
              selectedItemsLabel="{0} servicios elegidos" :showToggleAll="false" :invalid="tried && !services.length" :loading="loading" :virtualScrollerOptions="{ itemSize: 38 }" />
            <label for="key_services">Servicios que puede usar</label>
          </FloatLabel>
          <small class="text-color-secondary">Da solo los que necesite. Usuarios, permisos, certificados y firma no se pueden dar a un programa.</small>
        </div>
      </template>
      <span v-else>Se crea otra clave para <strong>{{ name }}</strong> con los mismos servicios.</span>
      <div v-if="mode !== 'edit'">
        <FloatLabel variant="on">
          <DatePicker v-model="expires" inputId="key_expires" dateFormat="dd/mm/yy" :minDate="today" :maxDate="limit" showIcon fluid :invalid="tried && !expires" />
          <label for="key_expires">Vale hasta</label>
        </FloatLabel>
        <small class="text-color-secondary">Un año como máximo.</small>
      </div>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>

    <template #footer>
      <Button v-if="secret" label="Ya la he guardado" icon="pi pi-check" @click="visible = false" />
      <template v-else>
        <Button label="Cancelar" severity="secondary" text :disabled="busy" @click="visible = false" />
        <Button :label="actions[mode]" icon="pi pi-key" :loading="busy" @click="save" />
      </template>
    </template>
    <div class="kiwik-separator mt-3"></div>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import axios from 'axios';
import Button from 'primevue/button';
import DatePicker from 'primevue/datepicker';
import Dialog from 'primevue/dialog';
import FloatLabel from 'primevue/floatlabel';
import InputGroup from 'primevue/inputgroup';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import MultiSelect from 'primevue/multiselect';
import Select from 'primevue/select';
import { backendUrl } from '@/services/backendUrl';
import { groupServices, isoDay, type AssignableService, type IntegrationKey } from '@/services/integrationKeys';

type Mode = 'new' | 'edit' | 'renew';
const emit = defineEmits<{ saved: [] }>();
const titles: Record<Mode, string> = { new: 'Nueva clave', edit: 'Servicios de la clave', renew: 'Renovar la clave' };
const actions: Record<Mode, string> = { new: 'Crear clave', edit: 'Guardar', renew: 'Renovar' };

const visible = ref(false);
const mode = ref<Mode>('new');
const id = ref<number | null>(null);
const name = ref('');
const userId = ref<number | null>(null);
const services = ref<string[]>([]);
const expires = ref<Date | null>(null);
const secret = ref('');
const copied = ref(false);
const tried = ref(false);
const busy = ref(false);
const loading = ref(false);
const error = ref('');
const users = ref<{ id: number; name: string }[]>([]);
const catalogue = ref<AssignableService[]>([]);
const groups = computed(() => groupServices(catalogue.value));
const today = new Date();
const limit = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());

async function open(next: Mode, key?: IntegrationKey) {
  mode.value = next;
  id.value = key?.id ?? null;
  name.value = key?.name ?? '';
  userId.value = null;
  services.value = [...(key?.services ?? [])];
  expires.value = next === 'edit' ? null : limit;
  secret.value = error.value = '';
  copied.value = tried.value = false;
  visible.value = true;
  if (next === 'renew' || catalogue.value.length) return;
  loading.value = true;
  try {
    const { data } = await axios.get(backendUrl('/WebIntegrationKeys/options'));
    users.value = data.users;
    catalogue.value = data.services;
  } catch (e) {
    error.value = reason(e);
  } finally {
    loading.value = false;
  }
}

async function save() {
  tried.value = true;
  error.value = '';
  if (mode.value !== 'renew' && (!name.value.trim() || !services.value.length) || mode.value === 'new' && !userId.value || mode.value !== 'edit' && !expires.value) return;
  busy.value = true;
  try {
    if (mode.value === 'edit') {
      await axios.put(backendUrl(`/WebIntegrationKeys/${id.value}`), { name: name.value, services: services.value });
      visible.value = false;
    } else {
      const { data } = mode.value === 'new'
        ? await axios.post(backendUrl('/WebIntegrationKeys'), { name: name.value, userId: userId.value, services: services.value, expires: isoDay(expires.value!) })
        : await axios.post(backendUrl(`/WebIntegrationKeys/${id.value}/renew`), { expires: isoDay(expires.value!) });
      secret.value = data.key;
    }
    emit('saved');
  } catch (e) {
    error.value = reason(e);
  } finally {
    busy.value = false;
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(secret.value);
    copied.value = true;
  } catch {
    error.value = ''; // sin permiso para el portapapeles se copia a mano: el texto se selecciona al pulsarlo
  }
}

function reason(e: unknown) {
  return axios.isAxiosError(e) && typeof e.response?.data === 'string' && e.response.data ? e.response.data : 'No se ha podido completar. Inténtalo de nuevo.';
}

defineExpose({ open });
</script>

<style scoped>
.key-text { font-family: monospace; }
small { display: block; margin-top: .35rem; }
</style>
