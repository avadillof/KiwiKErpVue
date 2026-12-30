<template>

    <Dialog v-model:visible="visible" header="Usuarios autorizados" :modal="true" :closable="true" :draggable="false"
        :style="{ width: '900px', height: '1000px' }" class="kiwik-dialog" :dismissableMask="true">

        <Message severity="info" :closable="false" class="mb-3">
            {{ securityStore.admin ? 'Seleccione los usuarios autorizados para utilizar este certificado.' : 'Usuarios que pueden utilizar este certificado. Solo un administrador los cambia.' }}
        </Message>

        <GenericDataTable ref="tableRef" dataKey="pkid" :endpoint="apiUrl" :showPaginator="true" :filterable="true"
            :showActions="false" @data-loaded="handleDataLoaded"  selectionMode="single"
                        v-model:selection="selectedCertificate">

            <Column field="code" header="Usuario" sortable sortField="userDsCode" />

            <Column field="name" header="Nombre" sortable sortField="userDsName" />

            <Column field="email" header="Email" sortable sortField="userDsEmail" />

            <Column header="Autorizado" style="width: 120px; text-align:center">

                <template #body="slotProps">

                    <Checkbox v-model="slotProps.data.assigned" binary :disabled="!securityStore.admin" />

                </template>

            </Column>

        </GenericDataTable>

        <template #footer>

            <Button label="Cancelar" icon="pi pi-times" text @click="close" />

            <Button v-if="securityStore.admin" label="Guardar" icon="pi pi-save" @click="save" />

        </template>
        <div class="kiwik-separator" style="margin-top: 10px;"></div>
    </Dialog>

</template>

<script setup>
import { backendUrl } from '@/services/backendUrl';
import { ref, nextTick } from 'vue';

import Dialog from 'primevue/dialog';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';

import GenericDataTable from '../../../components/shared/GenericDataTable.vue';

import { useToast } from 'primevue/usetoast';
import { useCompanyStore } from '@/stores/companyStore';
import { useSecurityStore } from '@/stores/securityStore';


const toast = useToast();
const securityStore = useSecurityStore();
const companyStore = useCompanyStore();

const toastLife = companyStore.companyInfo.toastDuration ?? 3000;

const visible = ref(false);
const selectedCertificate = ref();
const tableRef = ref();

const certificateId = ref(null);

const apiUrl = ref('');

const users = ref([]);


const open = async (id) => {

    console.log('Abriendo usuarios del certificado:', id);

    certificateId.value = id;

    apiUrl.value = `WebGetCertificateUsers?certificateId=${id}`;

    users.value = [];

    visible.value = true;

    await nextTick();

    if (tableRef.value) {
        await tableRef.value.refresh();
    }

};


const handleDataLoaded = (data, total) => {

    console.log('🔥 DATA-LOADED RECIBIDO');
    console.log('Datos:', data);
    console.log('Total:', total);

    users.value = data;

};


defineExpose({
    open
});


const close = () => {

    visible.value = false;

};


const save = async () => {

    try {

        console.log('Usuarios almacenados:', users.value);

        const userIds = users.value
            .filter(user => user.assigned === true)
            .map(user => user.pkid);

        console.log('Usuarios autorizados:', userIds);
        console.log('Certificado:', certificateId.value);

        const response = await fetch(
            backendUrl(`/WebSaveCertificateUsers`),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    certificateId: certificateId.value,
                    userIds: userIds
                })
            }
        );

        if (!response.ok) {
            throw new Error('No se pudieron guardar los usuarios autorizados');
        }

        toast.add({
            severity: 'success',
            summary: 'Usuarios autorizados',
            detail: 'Los usuarios autorizados se han actualizado correctamente',
            life: toastLife
        });

        visible.value = false;

    } catch (error) {

        console.error(error);

        toast.add({
            severity: 'error',
            summary: 'Error',
            detail: 'No se pudieron guardar los usuarios autorizados',
            life: toastLife
        });

    }

};


</script>