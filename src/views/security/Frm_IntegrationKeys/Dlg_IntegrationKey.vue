<template>
  <Dialog v-model:visible="visible" :header="titles[mode]" modal :draggable="false" :style="{ width: mode === 'renew' || secret ? '620px' : '1040px' }" :breakpoints="{ '1100px': '96vw' }" class="kiwik-dialog" :closable="!busy">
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

    <div v-else class="flex flex-column gap-4 pt-2">
      <p v-if="mode === 'new'" class="intro">Una clave deja entrar a un programa sin usar la contraseña de nadie. Solo podrá hacer lo que marques aquí, y puedes revocarla cuando quieras.</p>
      <p v-else-if="mode === 'renew'" class="intro">Se crea otra clave para <strong>{{ name }}</strong> con los mismos servicios.</p>

      <div class="grid row-gap-3 key-who">
        <div v-if="mode !== 'renew'" class="col-12" :class="mode === 'new' ? 'md:col-4' : ''">
          <label for="key_name">Programa o equipo</label>
          <InputText id="key_name" v-model="name" maxlength="80" fluid placeholder="Tienda web, lector del almacén…" :invalid="tried && !name.trim()" />
          <small :class="{ missing: tried && !name.trim() }">{{ tried && !name.trim() ? 'Escribe un nombre.' : 'Para reconocerla después en la lista.' }}</small>
        </div>
        <div v-if="mode === 'new'" class="col-12 md:col-4">
          <label for="key_user">Actúa como</label>
          <Select inputId="key_user" v-model="userId" :options="users" optionLabel="name" optionValue="id" filter fluid placeholder="Elige un usuario" :invalid="tried && !userId" :loading="loading" />
          <small :class="{ missing: tried && !userId }">{{ tried && !userId ? 'Elige un usuario.' : 'La clave nunca puede más que este usuario. Los administradores no aparecen.' }}</small>
        </div>
        <div v-if="mode !== 'edit'" class="col-12" :class="mode === 'new' ? 'md:col-4' : ''">
          <label for="key_expires">Vale hasta</label>
          <DatePicker v-model="expires" inputId="key_expires" dateFormat="dd/mm/yy" :minDate="today" :maxDate="limit" showIcon fluid :invalid="tried && !expires" />
          <small :class="{ missing: tried && !expires }">{{ tried && !expires ? 'Elige una fecha.' : 'Un año como máximo. Después se renueva.' }}</small>
        </div>
      </div>

      <section v-if="mode !== 'renew'" aria-labelledby="key_services_title">
        <div class="flex flex-wrap align-items-end justify-content-between gap-3 mb-3">
          <div>
            <h3 id="key_services_title">Qué puede hacer</h3>
            <span class="text-color-secondary">Marca solo lo que necesite. Usuarios, permisos, certificados y firma no se pueden dar a un programa.</span>
          </div>
          <SelectButton v-model="kind" :options="kinds" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-label="Qué servicios se ven" />
        </div>

        <div class="picker" :class="{ 'picker-missing': tried && !services.length }">
          <div v-if="loading" class="picker-loading"><Skeleton v-for="n in 6" :key="n" height="2.2rem" /></div>
          <div v-else-if="!groups.length" class="picker-empty"><i class="pi pi-list"></i><span>No hay servicios que mostrar.</span></div>
          <template v-else>
            <Listbox :modelValue="areaName" @update:modelValue="areaName = $event ?? areaName" :options="areas" optionLabel="label" optionValue="label" :disabled="searching" class="areas" listStyle="max-height: none" aria-label="Áreas">
              <template #option="{ option }">
                <i :class="option.icon"></i><span class="flex-1">{{ option.label }}</span><Badge v-if="option.chosen" :value="option.chosen" :aria-label="`${option.chosen} elegidos`" />
              </template>
            </Listbox>

            <div class="services">
              <IconField><InputIcon class="pi pi-search" /><InputText v-model="search" fluid placeholder="Buscar en todas las áreas: stock, factura, tarifa…" aria-label="Buscar un servicio" /></IconField>
              <div v-if="!searching" class="flex align-items-start justify-content-between gap-3 mt-3">
                <p class="about">{{ AREA_INFO[areaName]?.about }}</p>
                <Button v-if="areaReads.length" :label="allReads ? 'Quitar las consultas' : 'Elegir todas las consultas'" size="small" text class="flex-shrink-0" @click="toggleReads" />
              </div>
              <div v-if="shown.length" class="service-list">
                <label v-for="item in shown" :key="item.value" class="service" :class="{ chosen: chosen.has(item.value) }">
                  <Checkbox v-model="services" :value="item.value" name="key_services" />
                  <span class="flex-1 min-w-0"><span class="service-title">{{ item.title }}</span><span class="service-path">{{ searching ? `${item.area}, ` : '' }}{{ item.value }}</span></span>
                  <Tag :value="item.reads ? 'Consulta' : 'Cambia datos'" :severity="item.reads ? 'secondary' : 'warn'" />
                </label>
              </div>
              <div v-else class="picker-empty"><i class="pi pi-search"></i><span>{{ searching ? 'Nada coincide con lo que buscas.' : 'No hay ninguno de este tipo en esta área.' }}</span></div>
            </div>
          </template>
        </div>

        <div class="flex flex-wrap align-items-center gap-2 mt-3" aria-live="polite">
          <template v-if="services.length">
            <strong>{{ services.length === 1 ? '1 servicio elegido' : `${services.length} servicios elegidos` }}</strong>
            <span class="text-color-secondary">{{ changes ? (changes === 1 ? '1 puede cambiar datos o enviar correos.' : `${changes} pueden cambiar datos o enviar correos.`) : 'Solo podrá consultar.' }}</span>
            <Button label="Quitar todos" size="small" severity="secondary" text class="ml-auto" @click="services = []" />
          </template>
          <span v-else :class="tried ? 'missing' : 'text-color-secondary'">{{ tried ? 'Elige al menos un servicio.' : 'Todavía no has elegido ningún servicio.' }}</span>
        </div>
        <Message v-if="gone" severity="warn" :closable="false" class="mt-2">{{ gone === 1 ? 'Un servicio que tenía esta clave ya no se puede dar a un programa. Se quitará al guardar.' : `${gone} servicios que tenía esta clave ya no se pueden dar a un programa. Se quitarán al guardar.` }}</Message>
      </section>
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
import Badge from 'primevue/badge';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import DatePicker from 'primevue/datepicker';
import Dialog from 'primevue/dialog';
import IconField from 'primevue/iconfield';
import InputGroup from 'primevue/inputgroup';
import InputIcon from 'primevue/inputicon';
import InputText from 'primevue/inputtext';
import Listbox from 'primevue/listbox';
import Message from 'primevue/message';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import Skeleton from 'primevue/skeleton';
import Tag from 'primevue/tag';
import { backendUrl } from '@/services/backendUrl';
import { groupServices, isoDay, type AssignableService, type IntegrationKey } from '@/services/integrationKeys';
import { AREA_INFO, describeService } from '@/services/integrationServiceNames';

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
const groups = computed(() => groupServices(catalogue.value).map((group) => ({ label: group.label, items: group.items.map(({ value }) => ({ value, area: group.label, ...describeService(value) })) })));
const areaName = ref('');
const search = ref('');
const kind = ref<'all' | 'reads' | 'changes' | 'chosen'>('all');
const kinds = [{ label: 'Todos', value: 'all' }, { label: 'Consultar', value: 'reads' }, { label: 'Cambiar', value: 'changes' }, { label: 'Elegidos', value: 'chosen' }];
const gone = ref(0);
const chosen = computed(() => new Set(services.value));
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const searching = computed(() => search.value.trim().length > 1);
const areas = computed(() => groups.value.map(({ label, items }) => ({ label, icon: AREA_INFO[label]?.icon ?? 'pi pi-folder', chosen: items.filter((item) => chosen.value.has(item.value)).length })));
const area = computed(() => groups.value.find((group) => group.label === areaName.value)?.items ?? []);
const areaReads = computed(() => area.value.filter((item) => item.reads).map((item) => item.value));
const allReads = computed(() => areaReads.value.every((value) => chosen.value.has(value)));
const changes = computed(() => services.value.filter((service) => !describeService(service).reads).length);
const shown = computed(() => {
  const words = plain(search.value).split(/\s+/).filter(Boolean);
  const from = searching.value ? groups.value.flatMap((group) => group.items).filter((item) => words.every((word) => plain(`${item.title} ${item.area} ${item.value}`).includes(word))) : area.value;
  return from.filter((item) => kind.value === 'all' || (kind.value === 'chosen' ? chosen.value.has(item.value) : item.reads === (kind.value === 'reads'))).sort((a, b) => Number(b.reads) - Number(a.reads));
});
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
  search.value = '';
  kind.value = 'all';
  gone.value = 0;
  visible.value = true;
  if (next === 'renew') return;
  if (catalogue.value.length) return settle();
  loading.value = true;
  try {
    const { data } = await axios.get(backendUrl('/WebIntegrationKeys/options'));
    users.value = data.users;
    catalogue.value = data.services;
    settle();
  } catch (e) {
    error.value = reason(e);
  } finally {
    loading.value = false;
  }
}

/** Al abrir: el área donde ya hay algo elegido y fuera lo que ya no se puede dar, que el servidor rechazaría. */
function settle() {
  const known = new Set(catalogue.value.map((item) => item.service));
  const before = services.value.length;
  services.value = services.value.filter((service) => known.has(service));
  gone.value = before - services.value.length;
  areaName.value = (areas.value.find((item) => item.chosen) ?? areas.value[0])?.label ?? '';
}

function toggleReads() {
  const reads = new Set(areaReads.value);
  services.value = allReads.value ? services.value.filter((service) => !reads.has(service)) : [...new Set([...services.value, ...reads])];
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
.intro { margin: 0; max-width: 75ch; color: var(--p-text-muted-color); line-height: 1.5; }
.key-who label { display: block; margin-bottom: .4rem; font-weight: 600; }
.key-who small { display: block; margin-top: .35rem; color: var(--p-text-muted-color); }
.key-who .missing, .missing { color: var(--p-red-600); }
h3 { margin: 0 0 .2rem; font-size: 1.1rem; }
.picker { display: grid; grid-template-columns: 260px minmax(0, 1fr); height: min(430px, 48vh); border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); overflow: hidden; }
.picker-missing { border-color: var(--p-red-400); }
.areas { border: 0; border-right: 1px solid var(--p-content-border-color); border-radius: 0; box-shadow: none; overflow-y: auto; background: var(--p-content-hover-background); }
.areas :deep(.p-listbox-option) { gap: .65rem; }
.services { display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: .9rem 1rem 0; }
.about { margin: .3rem 0 0; color: var(--p-text-muted-color); font-size: .92rem; line-height: 1.4; }
.service-list { flex: 1; min-height: 0; margin: .75rem -1rem 0; overflow-y: auto; border-top: 1px solid var(--p-content-border-color); }
.service { display: flex; align-items: center; gap: .75rem; padding: .55rem 1rem; cursor: pointer; }
.service:hover { background: var(--p-content-hover-background); }
.service.chosen { background: var(--p-highlight-background); }
.service-title, .service-path { display: block; }
.service-path { overflow: hidden; color: var(--p-text-muted-color); font-size: .78rem; text-overflow: ellipsis; white-space: nowrap; }
.service :deep(.p-tag) { white-space: nowrap; }
.picker-loading, .picker-empty { display: flex; flex: 1; flex-direction: column; gap: .6rem; grid-column: 1 / -1; padding: 1rem; }
.picker-empty { align-items: center; justify-content: center; color: var(--p-text-muted-color); text-align: center; }
.picker-empty i { font-size: 1.5rem; }
@media (max-width: 760px) {
  .picker { grid-template-columns: 1fr; grid-template-rows: 150px minmax(0, 1fr); height: 520px; }
  .areas { border-right: 0; border-bottom: 1px solid var(--p-content-border-color); }
}
</style>
