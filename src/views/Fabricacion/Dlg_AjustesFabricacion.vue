<template>
  <Dialog v-model:visible="visible" modal header="Ajustes de Fabricación" :style="{ width: 'min(620px, 96vw)' }" :draggable="false" class="kiwik-dialog">
    <div class="dlg-scroll">
      <div v-if="loading" class="set-state"><i class="pi pi-spin pi-spinner"></i> Cargando ajustes…</div>
      <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
      <template v-else>
        <div class="set-card" :class="{ on: requireRelease }">
          <div class="set-head">
            <label for="requireRelease" class="set-title"><i class="pi pi-lock" aria-hidden="true"></i> Exigir liberación al taller</label>
            <div class="set-switch">
              <Tag :value="requireRelease ? 'Activado' : 'Desactivado'" :severity="requireRelease ? 'success' : 'secondary'" />
              <ToggleSwitch v-model="requireRelease" inputId="requireRelease" :disabled="!canEdit || saving" />
            </div>
          </div>
          <p>Con el ajuste activo, una OF nueva no se puede iniciar en el taller hasta que Planificación la libere y todo su material almacenable esté físicamente disponible y reservado para ella. Una compra prevista o una OF hija sin terminar no habilitan la ejecución.</p>
        </div>
        <Message severity="info" :closable="false" icon="pi pi-info-circle">Apagado por defecto. Solo afecta a las OF que se confirmen a partir de que lo actives: las ya confirmadas, y las que estén en ejecución, siguen como están.</Message>
        <Message v-if="!canEdit" severity="warn" :closable="false">No tienes permiso para gestionar órdenes de fabricación: solo puedes consultarlo.</Message>
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button label="Guardar" icon="pi pi-save" :loading="saving" :disabled="loading || !!error || !canEdit" @click="save" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import { ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";

const visible = defineModel<boolean>("visible", { default: false });
const toast = useToast();
const securityStore = useSecurityStore();
const canEdit = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const requireRelease = ref(false);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const data = await ordGet<{ requireRelease: boolean }>("/WebGetManufacturingSettings");
    requireRelease.value = !!data.requireRelease;
  } catch (e) {
    error.value = ordMessage(e, "No se pudieron cargar los ajustes de Fabricación.");
  } finally {
    loading.value = false;
  }
}

/** Guarda y cierra el diálogo. */
async function save() {
  saving.value = true;
  try {
    await ordPost("/WebSaveManufacturingSettings", { requireRelease: requireRelease.value });
    toast.add({ severity: "success", summary: "Ajustes guardados", detail: requireRelease.value ? "Las OF que confirmes a partir de ahora exigirán liberación al taller." : "Las OF que confirmes a partir de ahora no exigirán liberación.", life: 4000 });
    visible.value = false;
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudieron guardar los ajustes", detail: ordMessage(e), life: 8000 });
  } finally {
    saving.value = false;
  }
}

watch(visible, (open) => { if (open) void load(); });
</script>

<style scoped>
.set-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color, #64748b); }
.set-card { border: 1px solid var(--p-content-border-color, #e2e8f0); border-radius: var(--p-border-radius-lg, 10px); padding: 1rem 1.1rem; margin-bottom: 1rem; background: var(--p-content-background, #fff); }
.set-card.on { border-color: #9cc10a; background: color-mix(in srgb, #9cc10a 7%, var(--p-content-background, #fff)); }
.set-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.set-title { display: flex; align-items: center; gap: .5rem; font-weight: 700; font-size: 1rem; cursor: pointer; }
.set-title i { color: #7a9a08; }
.set-switch { display: flex; align-items: center; gap: .75rem; flex: 0 0 auto; }
.set-switch :deep(.p-toggleswitch) { flex: 0 0 auto; width: 3rem; height: 1.75rem; }
.set-card p { margin: .6rem 0 0; color: var(--p-text-muted-color, #64748b); font-size: .92rem; line-height: 1.45; }
</style>
