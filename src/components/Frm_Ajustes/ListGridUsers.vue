<template>
  <div class="users-workspace">
    <Toolbar class="users-toolbar">
      <template #start>
        <div class="users-heading">
          <span class="users-heading__icon"><i class="pi pi-users"></i></span>
          <div>
            <h2>Usuarios del sistema</h2>
            <p>Gestiona accesos, perfiles, roles y permisos de cada usuario.</p>
          </div>
        </div>
      </template>
      <template #end>
        <Button
          v-if="securityStore.hasPermission(PERM.SYS_USERS)"
          label="Nuevo usuario"
          icon="pi pi-plus"
          size="small"
          @click="userFormRef.visibleInputs = true; userFormRef.open(null)"
        />
      </template>
    </Toolbar>

    <GenericDataTable style="flex: 1 1 auto; min-height: 0;" ref="tableRef" dataKey="userKyId" :endpoint="apiUrl"
      :showPaginator="true" :filterable="true" selectionMode="single" v-model:selection="userSelected"
      @row-select="handleRowSelect" @data-loaded="handleDataLoaded" :showActions="true">

      <template #headerActions>
        <Button icon="pi pi-ellipsis-v" severity="secondary" text rounded class="mr-2" @click="openMenuTable($event)" />

        <Menu ref="menuTable" :model="menuItemsTable" popup />
      </template>



      <Column field="userDsCode" header="Código" sortField="userDsCode" sortable style="width: 15%">

      </Column>


      <Column header="Usuario" field="name" sortField="userDsName" sortable style="width: 25%">
        <template #body="slotProps">
          <div class="flex align-items-center gap-2">
            <Avatar shape="circle" style="background-color:#dee9fc; color: #1a2544">

              <img v-if="!imageErrors[slotProps.data.pkid]" :src="getProfilePhotoUrl(slotProps.data.pkid)"
                @error="handleAvatarError(slotProps.data.pkid)" class="w-full h-full" style="object-fit: cover;" />

              <span v-else>
                {{ HelperString.getInitialsFromString(slotProps.data.name) }}
              </span>

            </Avatar>
            <span class="font-bold">{{ slotProps.data.name }}</span>
          </div>
        </template>
      </Column>


      <Column field="groupName" header="Rol"   sortField="userGroup.descriptionEs" sortable style="width: 20%">
        <template #body="slotProps">
          <Tag :severity="getRoleDetails(slotProps.data.groupName).severity" rounded>
            <div class="flex align-items-center gap-2">
              <i :class="getRoleDetails(slotProps.data.groupName).icon"></i>
              {{ getRoleDetails(slotProps.data.groupName).label }}
            </div>
          </Tag>
        </template>
      </Column>



      <Column field="active" header="Estado" style="width: 15%">
        <template #body="slotProps">
          <Tag :value="slotProps.data.active ? 'ACTIVO' : 'INACTIVO'"
            :severity="slotProps.data.active ? 'success' : 'danger'" rounded />
        </template>
      </Column>


      <Column field="lastConexion" header="Última Conexión" style="width: 15%">
        <template #body="slotProps">
          <div class="flex align-items-center gap-2">
            <i class="pi pi-calendar text-primary"></i>
            {{ HelperDates.formatDateFromLocale(slotProps.data.lastConexion) }}
          </div>
        </template>
      </Column>


      <Column header="Acciones" style="width: 5%">
        <template #body="slotProps">
          <Button icon="pi pi-ellipsis-v" text rounded @click="openMenu($event, slotProps.data)" />
        </template>
      </Column>

    </GenericDataTable>


    <Menu ref="menuOptionRegistro" :model="menuItems" :popup="true" />
  </div>

  <HistoricDialog ref="historicDialogRef" />
  <Frm_UserForm ref="userFormRef" @saved="refreshTable" />

</template>


<script setup lang="ts">
import { backendUrl } from '@/services/backendUrl';
import { useRouter, } from 'vue-router';
import { useCompanyStore } from '../../stores/companyStore.ts';
import Menu from 'primevue/menu';
import Toolbar from 'primevue/toolbar';
import { ref, computed } from 'vue';

import { FilterMatchMode } from '@primevue/core/api';
import { HelperDates } from '../../libs/HelperDates';
import { useSecurityStore } from '../../stores/securityStore';
import { PERM } from '@/services/Frm_Main/permissions';
const securityStore = useSecurityStore();
import { HelperString } from '../../libs/HelperString';
import HistoricDialog from './Dg_HitoricUserConnections.vue';
import type { MenuItem } from 'primevue/menuitem';
import Frm_UserForm from '../../views/Frm_Main/Frm_Ajustes/Frm_UserForm.vue';
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { useAuthStore } from '../../stores/authStore.ts'

const router = useRouter();
const imageErrors = ref<Record<number, boolean>>({});
const userSelected = ref<User | null>(null);
const historicDialogRef = ref();
const emit = defineEmits(['edit']);
const menuTable = ref();
const menuOptionRegistro = ref();
const apiUrl = ref('WebGetUsers');
const tableRef = ref<any>(null);
const userFormRef = ref();
const confirm = useConfirm();
const toast = useToast();
const companyStore = useCompanyStore();
const authStore = useAuthStore();


type User = {
  pkid: number;
  userDsCode: string;
  name: string;
  email?: string;
  groupName: string;
  admin: boolean

};



const menuItems = computed(() => {
  const items = [
    {
      label: 'Editar',
      icon: 'pi pi-pencil',
      visible: securityStore.hasPermission(PERM.SYS_USERS),
      command: () => {
        const id = userSelected.value?.pkid;
        if (!id || !userFormRef.value) return;
        userFormRef.value.open(id);
      }
    },

    {
      label: 'Historial Conexiones',
      icon: 'pi pi-history',
      visible: securityStore.hasPermission(PERM.SYS_USERS),
      command: () => {
        if (!userSelected.value) return;

        historicDialogRef.value.open(
          userSelected.value.pkid,
          userSelected.value.name
        );
      }
    },

    { separator: true },

    {
      label: 'Borrar',
      icon: 'pi pi-trash',
      style: 'color: var(--red-500)',
      visible: securityStore.hasPermission(PERM.SYS_USERS),
      command: () => deleteUser()
    },

    { separator: true },

    {
      disabled: userSelected.value?.admin,
      label: 'Seguridad de Usuario',
      visible: securityStore.hasPermission(PERM.SYS_SECURITY),
      icon: 'pi pi-shield',
      command: () => {
        if (!userSelected.value) return;
        openUserSecurity(userSelected.value);
      }
    }
  ];

  // 🔥 ocultar si es admin
  return items.filter(item => {
    return true;
  });
});





const menuItemsTable = ref<MenuItem[]>([
  {
    label: 'Acciones',
    items: [
      {
        label: 'Refrescar datos',
        icon: 'pi pi-refresh',
        command: () => {
          try {
            refreshTable();
          } catch (err) {
            console.error("Error al refrescar:", err);
          }
        }
      },
      {
        label: 'Exportar a Excel',
        icon: 'pi pi-file-excel',
        command: () => {
          try {
            exportToExcel();
          } catch (err) {
            console.error("Error al exportar:", err);
          }
        }
      }
    ]
  }



]);



const openMenu = (event: Event, user: any) => {
  userSelected.value = user;
  menuOptionRegistro.value.toggle(event);
};




const openMenuTable = (event: Event) => {
  menuTable.value.toggle(event);
};


function emitEdit(user: any) { emit('edit', user); }



const handleRowSelect = (event: any) => {
  userSelected.value = event.data;
};


const handleDataLoaded = (data: any[], total: number) => {
  imageErrors.value = {};
};


function getRoleDetails(roleName: string) {
  const name = roleName?.toLowerCase() || '';
  if (name.includes('administrador') || name.includes('administrator')) {
    return { severity: 'danger', icon: 'pi pi-shield', label: 'Administrador' };
  }
  if (name.includes('tpv')) {
    return { severity: 'warn', icon: 'pi pi-desktop', label: 'Usuario TPV' };
  }
  return { severity: 'info', icon: 'pi pi-user', label: 'Usuario' };
}



const refreshTable = () => {
  if (tableRef.value) {
    tableRef.value.refresh();
  }
};

const exportToExcel = () => {
  if (tableRef.value) {
    tableRef.value.exportToExcel();
  }
};


const getProfilePhotoUrl = (pkid: number) => {
  // Si necesitas caché busting, mantén el timestamp, 
  // aunque en una tabla con muchos registros, a veces es mejor omitirlo para que el navegador cachee bien.

  const timestamp = new Date().getTime();
  return backendUrl(`/gestdoc/users/${pkid}/photoPerfil.jpg?t=${timestamp}`);
};

const deleteUser = () => {
  if (!userSelected.value) return;

  confirm.require({
    message: `¿Estás seguro de que quieres borrar al usuario ${userSelected.value.name}? Esta acción no se puede deshacer.`,
    header: 'Confirmar eliminación',
    icon: 'pi pi-exclamation-triangle',
    rejectProps: {
      label: 'Cancelar',
      severity: 'secondary'
    },
    acceptProps: {
      label: 'Borrar',
      severity: 'danger'
    },
    accept: async () => {
      try {
        const response = await fetch(
          backendUrl(`/WebDeleteUser`),
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...authStore.portalRequestConfig().headers
            },
            body: JSON.stringify({
              pkid: userSelected.value!.pkid
            })
          }
        );

        if (!response.ok) {
          throw new Error((response.status === 403 && await response.text()) || 'No se pudo eliminar el usuario');
        }

        toast.add({
          severity: 'success',
          summary: 'Borrado',
          detail: 'Usuario eliminado correctamente',
          life: companyStore.companyInfo.toastDuration ?? 3000
        });

        refreshTable();
      } catch (error) {
        console.error(error);

        toast.add({
          severity: 'error',
          summary: 'Error',
          detail: error instanceof Error ? error.message : 'No se pudo eliminar el usuario',
          life: companyStore.companyInfo.toastDuration ?? 3000
        });
      }
    }
  });
};

const handleAvatarError = (pkid: number) => {
  // Marcamos este pkid como "con error"
  imageErrors.value[pkid] = true;
};


const openUserSecurity = (user: User) => {
  sessionStorage.setItem('temp_user', JSON.stringify(user));
  router.push({ name: 'security' });
}

</script>

<style scoped>
.users-workspace {
  height: clamp(600px, calc(100dvh - 285px), 790px);
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.users-toolbar {
  flex: 0 0 auto;
  margin-bottom: 18px;
  padding: 0 0 18px;
  border: 0;
  border-bottom: 1px solid #e7ebef;
  border-radius: 0;
  background: transparent;
}

.users-heading {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 13px;
}

.users-heading__icon {
  width: 42px;
  height: 42px;
  flex: 0 0 42px;
  display: grid;
  place-items: center;
  border-radius: 11px;
  color: #648506;
  background: #f0f7d5;
}

.users-heading h2 {
  margin: 0;
  color: #263144;
  font-size: 1.18rem;
}

.users-heading p {
  margin: 3px 0 0;
  color: #7b8595;
  font-size: .9rem;
}

@media (max-width: 640px) {
  .users-workspace {
    height: calc(100dvh - 225px);
    min-height: 520px;
  }

  .users-toolbar :deep(.p-toolbar) {
    align-items: flex-start;
  }

  .users-toolbar :deep(.p-toolbar-end),
  .users-toolbar :deep(.p-button) {
    width: 100%;
  }

  .users-heading p {
    display: none;
  }
}
</style>
