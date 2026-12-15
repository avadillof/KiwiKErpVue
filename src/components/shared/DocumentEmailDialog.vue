<template>
  <Dialog v-model:visible="visible" modal :header="title" :style="{ width: '34rem' }" :closable="!sending" class="kiwik-dialog">
    <div class="doc-send-intro">
      <i class="pi pi-send"></i>
      <span>Selecciona el contacto de {{ partyLabel }} que recibirá <b>{{ code }}</b> con el PDF corporativo adjunto.</span>
    </div>
    <div v-if="loading" class="flex justify-content-center py-5"><i class="pi pi-spin pi-spinner text-primary text-2xl"></i></div>
    <Message v-else-if="!contacts.length" severity="warn" :closable="false">
      {{ emptyMessage }}
    </Message>
    <div v-else class="doc-recipient-list">
      <label v-for="contact in contacts" :key="contact.pkid" class="doc-recipient" :class="{ selected: selectedId === contact.pkid }">
        <RadioButton v-model="selectedId" name="docRecipient" :value="contact.pkid" />
        <span class="doc-recipient-data"><b>{{ contact.name }}</b><small>{{ contact.email }}</small></span>
        <Tag v-if="contact.defaultContact" value="Principal" severity="success" rounded />
      </label>
    </div>
    <Message v-if="alreadySent" severity="info" :closable="false" icon="pi pi-info-circle">
      Este documento ya se envió el {{ alreadySent }}. Un nuevo envío actualizará esa fecha.
    </Message>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div class="doc-actions">
          <Button label="Cancelar" severity="secondary" text :disabled="sending" @click="visible = false" />
          <Button label="Enviar" icon="pi pi-send" v-tooltip.bottom="'Envía el PDF por correo. Queda registrada la fecha de envío.'" :loading="sending" :disabled="!selectedId || !contacts.length" @click="send" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import axios from 'axios';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import RadioButton from 'primevue/radiobutton';
import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast';
import { backendUrl } from '@/services/backendUrl';

/**
 * Envío por correo de un documento comercial (pedido de venta o de compra). El Back genera el PDF corporativo, lo envía al contacto elegido y
 * registra la fecha de envío; si el correo falla no se registra nada y el diálogo queda abierto para reintentar.
 */
const props = withDefaults(defineProps<{
  /** Cabecera del diálogo: «Enviar pedido por correo». */
  title: string;
  /** «el cliente» / «el proveedor». */
  partyLabel: string;
  /** Prefijo de los endpoints: `/WebGetSalesOrderEmailContacts` y `/WebSendSalesOrder`. */
  contactsPath: string;
  sendPath: string;
  emptyMessage?: string;
  /** Cabeceras de autenticación de la petición (Compras usa la sesión del portal). */
  requestConfig?: () => Record<string, any>;
}>(), { emptyMessage: 'No hay contactos activos con una dirección de correo válida.' });
const emit = defineEmits<{ sent: [document: any] }>();

const toast = useToast();
const visible = ref(false);
const loading = ref(false);
const sending = ref(false);
const contacts = ref<any[]>([]);
const selectedId = ref<number | null>(null);
const id = ref<number | null>(null);
const code = ref('');
const alreadySent = ref('');

const open = async (documentId: number, documentCode: string, dateSend?: string | null) => {
  if (!documentId) return;
  id.value = documentId;
  code.value = documentCode;
  alreadySent.value = dateSend ? new Date(dateSend).toLocaleString('es-ES') : '';
  contacts.value = [];
  selectedId.value = null;
  loading.value = true;
  visible.value = true;
  try {
    const { data } = await axios.get(backendUrl(`${props.contactsPath}/${documentId}`), props.requestConfig?.());
    contacts.value = data ?? [];
    selectedId.value = contacts.value.find((c) => c.defaultContact)?.pkid ?? contacts.value[0]?.pkid ?? null;
  } catch (error: any) {
    visible.value = false;
    toast.add({ severity: 'error', summary: 'No se pueden cargar los contactos', detail: error.response?.data || 'Inténtalo de nuevo.', life: 5000 });
  } finally {
    loading.value = false;
  }
};

const send = async () => {
  if (!id.value || !selectedId.value) return;
  sending.value = true;
  try {
    const { data } = await axios.post(backendUrl(`${props.sendPath}/${id.value}`), null, { ...(props.requestConfig?.() ?? {}), params: { contactId: selectedId.value } });
    visible.value = false;
    toast.add({ severity: 'success', summary: 'Documento enviado', detail: `${code.value} se ha enviado por correo al contacto seleccionado.`, life: 4000 });
    emit('sent', data);
  } catch (error: any) {
    toast.add({ severity: 'error', summary: 'No se pudo enviar el correo', detail: error.response?.data || 'Revisa la configuración de correo.', life: 6000 });
  } finally {
    sending.value = false;
  }
};

defineExpose({ open });
</script>

<style scoped>
.doc-send-intro { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 1rem; color: var(--p-text-color, #303b32); }
.doc-send-intro .pi { color: #86a906; font-size: 1.2rem; }
.doc-recipient-list { display: flex; flex-direction: column; gap: 0.5rem; max-height: 18rem; overflow-y: auto; }
.doc-recipient { display: flex; align-items: center; gap: 0.75rem; padding: 0.6rem 0.8rem; border: 1px solid var(--surface-300, #dfe3d6); border-radius: 8px; cursor: pointer; }
.doc-recipient.selected { border-color: #86a906; background: #f8fbef; }
.doc-recipient-data { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; }
.doc-recipient-data small { color: #7b8492; overflow: hidden; text-overflow: ellipsis; }
.dialog-footer { width: 100%; }
.doc-actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
</style>
