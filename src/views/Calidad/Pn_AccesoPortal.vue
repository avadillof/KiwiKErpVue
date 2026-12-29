<template>
  <div>
    <Message v-if="error" severity="error" :closable="false" class="mb-3">{{ error }}</Message>
    <Message v-if="data && !data.open" severity="warn" :closable="false" icon="pi pi-power-off" class="mb-3">El apartado de Calidad del Portal está cerrado en esta instalación: ninguna de estas personas puede entrar.</Message>
    <Message v-else-if="data && !data.written" severity="info" :closable="false" icon="pi pi-info-circle" class="mb-3">En esta instalación todavía entra cualquier inspector convocado, como antes. Estas autorizaciones se exigirán al activar por separado el apartado de Calidad del Portal.</Message>
    <Skeleton v-if="!data && !error" height="12rem" />
    <div v-else-if="data && !data.rows.length" class="pa-empty"><i class="pi pi-lock" aria-hidden="true"></i><b>No hay nadie de fuera autorizado</b><p>Autoriza a los inspectores que quieras que vean sus inspecciones y envíen sus actas desde el Portal.</p></div>
    <div v-else-if="data" class="pa-shell">
      <GenericDataTable :localRows="data.rows" :showPaginator="true" :pageSize="25">
        <Column field="contact" header="Contacto" sortable style="min-width: 14rem"><template #body="{ data: r }"><b>{{ r.contact ?? "Contacto borrado" }}</b><small class="muted">{{ r.email }}</small></template></Column>
        <Column field="company" header="Empresa" sortable style="min-width: 12rem" />
        <Column field="profile" header="Colabora como" sortable style="min-width: 9rem"><template #body="{ data: r }">{{ PORTAL_PROFILE[r.profile as PortalProfileKind] }}</template></Column>
        <Column field="grantedAt" header="Autorizado" sortable style="min-width: 11rem"><template #body="{ data: r }">{{ stamp(r.grantedAt) }}<small class="muted">{{ r.grantedBy }}</small></template></Column>
        <Column field="state" header="Estado" sortable style="min-width: 12rem"><template #body="{ data: r }"><Tag :value="PORTAL_STATE[r.state as PortalAccessState].label" :severity="PORTAL_STATE[r.state as PortalAccessState].severity" /><small v-if="r.revokedAt" class="muted">{{ stamp(r.revokedAt) }}, {{ r.revokedBy }}. {{ r.reason }}</small></template></Column>
        <Column header="" style="width: 4rem"><template #body="{ data: r }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${r.contact ?? r.email}`" @click="openMenu($event, r as unknown as PortalAccessRow)" /></template></Column>
      </GenericDataTable>
    </div>
    <Menu ref="menu" :model="items" popup />
    <DlgAcceso ref="dialog" @changed="load" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { plantShort as stamp } from "@/libs/plantTime";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { PORTAL_PROFILE, PORTAL_STATE, portalAccessApi, type PortalAccessList, type PortalAccessRow, type PortalAccessState, type PortalProfileKind } from "@/services/Calidad/portalAccessApi";
import DlgAcceso from "./Dlg_AccesoPortal.vue";

/** Personas de fuera autorizadas en el apartado de Calidad del Portal, con las que ya no lo están. */
const data = ref<PortalAccessList>();
const error = ref("");
const dialog = ref<InstanceType<typeof DlgAcceso>>();
async function load() { try { data.value = await portalAccessApi.list(); error.value = ""; } catch (e) { error.value = certificateMessage(e); } }
defineExpose({ create: () => dialog.value?.open(), reload: load });
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, r: PortalAccessRow) {
  const who = { id: r.contactId, name: r.contact ?? r.email, company: r.company };
  items.value = [
    { label: r.state === "ACTIVE" ? "Ver o enviar enlace" : "Volver a autorizar", icon: r.state === "ACTIVE" ? "pi pi-envelope" : "pi pi-user-plus", disabled: !r.contact, command: () => dialog.value?.open(who) },
    ...(r.state === "ACTIVE" ? [{ separator: true }, { label: "Retirar acceso", icon: "pi pi-ban", command: () => dialog.value?.open(who, true) }] : []),
  ];
  menu.value?.toggle(event);
}
onMounted(load);
</script>

<style scoped>
.pa-shell { height: var(--setup-height); }
.muted { display: block; color: var(--p-text-muted-color); }
.pa-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.pa-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.pa-empty p { max-width: 60ch; margin: 0; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
