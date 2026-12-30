<template>
  <div class="permissions-content">
    <div v-if="section" class="context-strip">
      <div>
        <span>Sección seleccionada</span
        ><strong>{{ section.description || section.name }}</strong>
      </div>
      <span class="permission-count"
        >{{ enabledCount }}/{{ permissions.length }} permitidos</span
      >
    </div>

    <div v-if="disabled" class="empty-state empty-state--locked">
      <span class="empty-icon"><i class="pi pi-lock" /></span
      ><strong>Permisos no disponibles</strong>
      <p>Habilita el módulo para gestionar las acciones de sus secciones.</p>
    </div>
    <div v-else-if="!section" class="empty-state">
      <span class="empty-icon"><i class="pi pi-hand-pointer" /></span
      ><strong>Selecciona una sección</strong>
      <p>
        Elige una sección de la columna anterior para consultar sus permisos.
      </p>
    </div>
    <div v-else-if="loading" class="empty-state">
      <i class="pi pi-spin pi-spinner loading-icon" /><strong
        >Cargando permisos…</strong
      >
    </div>
    <DataTable
      v-else
      :value="permissions"
      scrollable
      scrollHeight="flex"
      class="permissions-table"
    >
      <Column header="Permiso / Acción">
        <template #body="{ data }">
          <div class="permission-row">
            <span class="permission-icon"><i class="pi pi-shield" /></span>
            <div>
              <strong>{{ data.description }}</strong
              ><small>{{ data.code }}</small>
              <span v-if="data.documented" class="permission-reason">{{ decision(data) }}</span>
              <span v-if="data.blocked" class="permission-reason permission-reason--blocked"><i class="pi pi-lock" /> {{ data.blocked }}</span>
            </div>
          </div>
        </template>
      </Column>
      <Column header="Acceso" style="width: 10rem">
        <template #body="{ data }">
          <div class="state-cell">
            <ToggleSwitch
              v-model="data.active"
              :disabled="!!data.blocked"
              :aria-label="`Permiso ${data.description}`"
              @change="changePermissionState(data)"
            />
            <span
              :class="[
                'state-label',
                data.active ? 'state-label--active' : 'state-label--blocked',
              ]"
              >{{ data.active ? "Permitido" : "Denegado" }}</span
            >
          </div>
        </template>
      </Column>
      <template #empty
        ><div class="empty-inline">
          <i class="pi pi-shield" />Esta sección no contiene permisos.
        </div></template
      >
    </DataTable>

    <Dialog v-model:visible="reasonVisible" modal class="kiwik-dialog" header="Conceder permiso" :style="{ width: 'min(520px, 96vw)' }" :draggable="false" :closable="!savingReason" @hide="onReasonHide">
      <form id="permissionReason" class="flex flex-column gap-3" @submit.prevent="grant">
        <p class="m-0 line-height-3">Vas a conceder <b>«{{ asked?.description }}»</b>. {{ explained.why }} Por eso se guarda por qué se concede, quién lo decide y cuándo.</p>
        <div class="flex flex-column gap-2">
          <label for="permReason">Motivo *</label>
          <Textarea id="permReason" v-model="reason" rows="3" maxlength="500" autoResize fluid autofocus aria-describedby="permReasonHelp" />
          <small id="permReasonHelp" class="text-color-secondary">Al menos 10 letras. Por ejemplo: {{ explained.example }}</small>
        </div>
        <Message v-if="reasonError" severity="error" :closable="false">{{ reasonError }}</Message>
      </form>
      <template #footer>
        <div class="dialog-footer"><div class="kiwik-separator"></div><div>
          <Button label="Cancelar" severity="secondary" text :disabled="savingReason" @click="reasonVisible = false" />
          <Button type="submit" form="permissionReason" label="Conceder" icon="pi pi-check" :loading="savingReason" :disabled="reason.trim().length < 10" />
        </div></div>
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  getSecurityAttributesUser,
  updatePermissionUser,
} from "@/services/Frm_Security/SecurityService";
import { documentedPermission } from "@/services/Frm_Security/documentedPermissions";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Textarea from "primevue/textarea";

const props = defineProps<{
  section: any;
  disabled?: boolean;
  userPk: number;
}>();
const toast = useToast();
const permissions = ref<any[]>([]);
const loading = ref(false);
let loadVersion = 0;
const enabledCount = computed(
  () => permissions.value.filter((permission) => permission.active).length,
);

async function loadPermissions(section: any) {
  const version = ++loadVersion;
  permissions.value = [];
  if (!section || props.disabled) return;
  loading.value = true;
  try {
    const result = await getSecurityAttributesUser(
      props.userPk,
      section.categoryPk,
    );
    if (version === loadVersion) permissions.value = result;
  } catch (error) {
    console.error("Error al cargar permisos de seguridad:", error);
  } finally {
    if (version === loadVersion) loading.value = false;
  }
}

/** Permiso que espera su motivo. */
const asked = ref<any>(null);
const explained = computed(() => documentedPermission(asked.value?.code));
const reasonVisible = ref(false);
const reason = ref("");
const reasonError = ref("");
const savingReason = ref(false);

function decision(p: any) {
  if (!p.decidedBy) return p.active ? "Concedido, sin motivo guardado" : "Denegado mientras nadie lo conceda";
  const [day, time] = String(p.decidedAt ?? "").split("T");
  const why = p.reason && p.reason !== "Retirado" ? `: ${p.reason}` : "";
  return `${p.active ? "Concedido" : "Retirado"} por ${p.decidedBy} el ${day.split("-").reverse().join("/")} ${time ?? ""}${why}`;
}
function onReasonHide() {
  // Cerrar sin conceder lo deja como estaba.
  if (asked.value) asked.value.active = false;
  asked.value = null;
}
async function grant() {
  if (!asked.value || reason.value.trim().length < 10) return;
  savingReason.value = true;
  reasonError.value = "";
  try {
    await updatePermissionUser(props.userPk, asked.value.attributePk, true, reason.value.trim());
    asked.value = null;
    reasonVisible.value = false;
    await loadPermissions(props.section);
  } catch (error) {
    reasonError.value = error instanceof Error ? error.message : "No se pudo conceder el permiso.";
  } finally {
    savingReason.value = false;
  }
}

async function changePermissionState(permission: any) {
  if (permission.documented && permission.active) {
    asked.value = permission;
    reason.value = "";
    reasonError.value = "";
    reasonVisible.value = true;
    return;
  }
  const oldValue = !permission.active;
  try {
    await updatePermissionUser(
      props.userPk,
      permission.attributePk,
      permission.active,
    );
    if (permission.documented) await loadPermissions(props.section);
  } catch (error) {
    permission.active = oldValue;
    toast.add({
      severity: "error",
      summary: "No se pudo guardar",
      detail:
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el permiso.",
      life: 5000,
    });
  }
}

watch(
  () => [props.section, props.disabled, props.userPk],
  () => loadPermissions(props.section),
  { immediate: true },
);
</script>

<style scoped>
.permissions-content {
  min-height: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
}
.context-strip {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 13px 15px;
  border-bottom: 1px solid #e8ecf0;
  background: #fff;
}
.context-strip > div {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.context-strip div > span {
  color: #8b96a5;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.context-strip strong {
  overflow: hidden;
  color: #2d3748;
  font-size: 0.9rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.permission-count {
  flex: 0 0 auto;
  padding: 5px 8px;
  border-radius: 999px;
  color: #5f7b00;
  background: #eff6db;
  font-size: 0.72rem;
  font-weight: 800;
}
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 32px 22px;
  text-align: center;
}
.empty-icon {
  width: 54px;
  height: 54px;
  display: grid;
  place-items: center;
  margin-bottom: 14px;
  border-radius: 16px;
  color: #769900;
  background: #f0f6df;
  font-size: 1.35rem;
}
.empty-state--locked .empty-icon {
  color: #8a94a3;
  background: #eef1f4;
}
.empty-state strong {
  color: #344054;
  font-size: 1rem;
}
.empty-state p {
  max-width: 290px;
  margin: 6px 0 0;
  color: #7b8797;
  font-size: 0.84rem;
  line-height: 1.5;
}
.loading-icon {
  margin-bottom: 12px;
  color: #769900;
  font-size: 1.6rem;
}
.permissions-table {
  min-height: 0;
  flex: 1;
  overflow: hidden;
  padding: 8px;
}
.permission-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.permission-icon {
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  color: #587100;
  background: #f0f6df;
}
.permission-row div {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.permission-row strong {
  color: #293548;
  font-size: 0.87rem;
  line-height: 1.3;
}
.permission-row small {
  margin-top: 2px;
  color: #98a2b0;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.7rem;
}
.permission-reason {
  margin-top: 4px;
  color: var(--p-text-muted-color);
  font-size: 0.76rem;
  line-height: 1.4;
}
.permission-reason--blocked .pi {
  font-size: 0.7rem;
}
.state-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}
.state-label {
  min-width: 60px;
  font-size: 0.72rem;
  font-weight: 700;
}
.state-label--active {
  color: #5d7c00;
}
.state-label--blocked {
  color: #9a4c4c;
}
.empty-inline {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 28px 12px;
  color: #8993a1;
  font-size: 0.84rem;
}
:deep(.p-datatable-table-container) {
  height: 100%;
}
:deep(.p-datatable-thead > tr > th) {
  padding: 10px 12px;
  color: #697386;
  background: #f7f9fb;
  border-color: #e8ecf0;
  font-size: 0.72rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
:deep(.p-datatable-tbody > tr > td) {
  padding: 9px 12px;
  border-color: #edf0f3;
}
</style>
