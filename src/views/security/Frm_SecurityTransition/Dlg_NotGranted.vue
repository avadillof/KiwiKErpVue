<template>
  <Dialog v-model:visible="visible" header="No conceder el permiso" modal :draggable="false" :style="{ width: '560px' }" :breakpoints="{ '640px': '96vw' }" class="kiwik-dialog" :closable="!busy">
    <div v-if="row" class="flex flex-column gap-3 pt-2">
      <span><strong>{{ row.who }}</strong> no podrá: {{ row.title }}.</span>
      <span class="text-color-secondary">Queda anotado con tu nombre y la fecha. No cambia sus permisos y se puede volver a estudiar.</span>
      <div>
        <label for="not_granted_reason" class="block mb-2 font-semibold">Motivo</label>
        <Textarea id="not_granted_reason" v-model="reason" rows="3" maxlength="300" autoResize fluid autofocus :invalid="tried && !reason.trim()" placeholder="Quién lo ha decidido y por qué" />
        <small v-if="tried && !reason.trim()" class="missing">Escribe el motivo.</small>
      </div>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>
    <template #footer>
      <Button label="Cancelar" severity="secondary" text :disabled="busy" @click="visible = false" />
      <Button label="No conceder" icon="pi pi-check" :loading="busy" @click="save" />
    </template>
    <div class="kiwik-separator mt-3"></div>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import Textarea from 'primevue/textarea';
import { decide, decisionError } from '@/services/securityTransition';

export interface NotGrantedRow { who: string; title: string; service: string; userId: number }
const emit = defineEmits<{ saved: [] }>();
const visible = ref(false);
const row = ref<NotGrantedRow | null>(null);
const reason = ref('');
const tried = ref(false);
const busy = ref(false);
const error = ref('');

function open(next: NotGrantedRow) {
  row.value = next;
  reason.value = error.value = '';
  tried.value = false;
  visible.value = true;
}

async function save() {
  tried.value = true;
  error.value = '';
  if (!row.value || !reason.value.trim()) return;
  busy.value = true;
  try {
    await decide(row.value.service, row.value.userId, 'DENY', reason.value.trim());
    visible.value = false;
    emit('saved');
  } catch (e) {
    error.value = decisionError(e);
  } finally {
    busy.value = false;
  }
}

defineExpose({ open });
</script>

<style scoped>
.missing { display: block; margin-top: .35rem; color: var(--p-red-600); }
</style>
