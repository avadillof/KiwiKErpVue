<template>

    <Dialog v-model:visible="visible" :header="certificate.pkid
        ? 'Ficha del Certificado - ' + certificate.description
        : 'Nuevo Certificado'" :modal="true" :closable="true" :draggable="false" :style="{ width: '500px' }"
        class="kiwik-dialog" :dismissableMask="true">


        <Panel style="margin-top: 5px;margin-bottom: 20px; ">

            <template #header>
                <div class="flex align-items-center gap-2">
                    <div class="flex align-items-center justify-content-center bg-primary-100 border-circle"
                        style="width: 32px; height: 32px;">
                        <i class="pi pi-info text-primary"></i>
                    </div>
                    <span class="font-bold">Datos Generales.</span>
                </div>



            </template>
            <div class="flex flex-column gap-4">





                <div>

                    <label class="font-semibold block mb-2">
                        Tipo de certificado
                    </label>

                    <Select v-model="certificate.typeId" :options="certificateTypes" optionLabel="description"
                        optionValue="id" placeholder="Seleccione un tipo" fluid />
                    <InlineMessage v-if="errors.typeId" severity="error">
                        {{ errors.typeId }}
                    </InlineMessage>

                </div>


                <div>

                    <label class="font-semibold block mb-2">
                        Descripción
                    </label>

                    <InputText v-model="certificate.description" class="w-full"
                        placeholder="Descripción del certificado" maxlength="350" />
                    <InlineMessage v-if="errors.description" severity="error">
                        {{ errors.description }}
                    </InlineMessage>


                </div>


                <div>

                    <label class="font-semibold block mb-2">
                        Archivo certificado (.p12 / .pfx)
                    </label>


                    <FileUpload mode="basic" accept=".p12,.pfx" :maxFileSize="5000000"
                        chooseLabel="Seleccionar certificado" @select="onFileSelect" />
                    <small class="text-color-secondary">
                        Seleccione un certificado en formato PKCS#12 (.p12 o .pfx).
                    </small>

                    <p>
                        <Message v-if="certificate.file" severity="success" :closable="false" class="mt-3">

                            <i class="pi pi-file mr-2"></i>
                            {{ fileDisplayName }}

                        </Message>
                    </p>

                </div>


            </div>

        </Panel>






        <template #footer>


            <Button label="Cancelar" icon="pi pi-times" text @click="close" />


            <Button v-if="securityStore.hasPermission(PERM.CERT_MANAGE)" label="Guardar" icon="pi pi-save" @click="save" />


        </template>

        <div class="kiwik-separator" style="margin-top: 10px;"></div>
    </Dialog>
    <CertificatePasswordDialog ref="passwordDialog"
        message="Introduzca la contraseña del certificado para validar e importar el archivo." />

</template>


<script setup lang='ts'>
import { backendUrl } from '@/services/backendUrl';
import { computed, ref } from 'vue';
import Dialog from 'primevue/dialog';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import FileUpload from 'primevue/fileupload';
import Button from 'primevue/button';
import { useFormValidator } from '../../../libs/HelperView';
import { useToast } from 'primevue/usetoast';
import { useCompanyStore } from '@/stores/companyStore';
import { useSecurityStore } from '@/stores/securityStore';
import { PERM } from '@/services/Frm_Main/permissions';
const securityStore = useSecurityStore();
import CertificatePasswordDialog from '../../../components/CertificatePasswordDialog.vue';

const emit = defineEmits([
    'saved'
]);

const { setRef, scrollToError } = useFormValidator();
const toast = useToast();
const passwordDialog = ref();

const companyStore = useCompanyStore();

const toastLife = companyStore.companyInfo.toastDuration ?? 3000;



const visible = ref(false);


const certificateTypes = ref([]);




type ErrorKey =
    | 'description'
    | 'typeId'
    ;

type FormErrors = Record<ErrorKey, string>;


const errors = ref<FormErrors>({
    description: '',
    typeId: ''

});

const clearErrors = () => {
    errors.value = {
        description: '',
        typeId: ''

    };
};



const certificate = ref({

    pkid: null,

    typeId: null,

    description: '',

    file: null

});

// Nombre a mostrar: el File seleccionado expone .name; al editar, el back
// puede devolver el nombre ya como cadena.
const fileDisplayName = computed(() => {
    const f: any = certificate.value.file;
    if (!f) return '';
    if (typeof f === 'string') return f;
    return f.name ?? '';
});



const open = async (id = null) => {

    await loadTypes();

    if (id == null) {

        certificate.value = {
            pkid: null,
            typeId: null,
            description: '',
            file: null
        };

    } else {

        if (!(await loadCertificate(id))) return;

    }

    visible.value = true;

};



defineExpose({

    open

});





const loadTypes = async () => {


    try {


        const response = await fetch(
            backendUrl(`/WebGetCertificateTypes`)
        );


        if (!response.ok)
            throw new Error();


        certificateTypes.value = await response.json();


    } catch (error) {


        toast.add({

            severity: 'error',

            summary: 'Error',

            detail: 'No se pudieron cargar los tipos de certificado',

            life: toastLife

        });


    }


};





const onFileSelect = (event: any) => {


    if (event.files && event.files.length > 0) {

        certificate.value.file = event.files[0];

    }


};




const save = async () => {
    if (!(await validate())) return;
    if (!certificate.value.typeId) {

        toast.add({
            severity: 'warn',
            summary: 'Aviso',
            detail: 'Seleccione un tipo de certificado',
            life: toastLife
        });

        return;
    }

    if (!certificate.value.description) {

        toast.add({
            severity: 'warn',
            summary: 'Aviso',
            detail: 'Introduzca una descripción',
            life: toastLife
        });

        return;
    }

    // Solo en ALTA es obligatorio seleccionar el fichero
    if (certificate.value.pkid == null && !certificate.value.file) {

        toast.add({
            severity: 'warn',
            summary: 'Aviso',
            detail: 'Seleccione el archivo del certificado',
            life: toastLife
        });

        return;
    }

    try {

        let password = '';

        // En alta y cuando se sustituye el archivo se valida su contraseña.
        if (certificate.value.pkid == null || certificate.value.file) {

            password = await passwordDialog.value.open();

            if (!password)
                return;

        }

        const formData = new FormData();

        formData.append(
            'id',
            certificate.value.pkid ?? ''
        );

        formData.append(
            'typeId',
            certificate.value.typeId
        );

        formData.append(
            'description',
            certificate.value.description
        );

        // Solo enviar el fichero si existe
        if (certificate.value.file) {

            formData.append(
                'file',
                certificate.value.file
            );

        }

        // Solo enviar la contraseña si existe
        if (password) {

            formData.append(
                'password',
                password
            );

        }

        const response = await fetch(

            backendUrl(`/api/certificates/UploadCertificateWithValidaTePassword`),

            {
                method: 'POST',
                body: formData
            }

        );

        if (!response.ok) {

            const error = await response.text();
            throw new Error(error);

        }

        toast.add({
            severity: 'success',
            summary: 'Guardado',
            detail: 'Certificado guardado correctamente',
            life: toastLife
        });

        emit('saved');

        close();

    } catch (error) {

        console.error(error);

        toast.add({
            severity: 'error',
            summary: 'Error',
            detail: 'No se pudo guardar el certificado',
            life: toastLife
        });

    }

};


const loadCertificate = async (id: number) => {

    const response = await fetch(
        backendUrl(`/WebGetCertificateById?id=${id}`)
    );

    if (!response.ok) {
        toast.add({ severity: 'error', summary: 'No se pudo abrir el certificado', detail: response.status === 403 ? 'No tienes permiso para consultarlo.' : 'Inténtalo de nuevo.', life: 5000 });
        return false;
    }

    certificate.value = await response.json();
    return true;

};




const close = () => {

    visible.value = false;

};

const validate = async (): Promise<boolean> => {
    clearErrors();

    let valid = true;
    let firstError: ErrorKey | '' = '';

    const setError = (field: ErrorKey, msg: string) => {
        errors.value[field] = msg;
        if (!firstError) firstError = field;
        valid = false;
    };

    if (!certificate.value.description?.trim()) setError('description', 'Obligatorio');
    if (certificate.value.typeId == null) {
        setError('typeId', 'Obligatorio');
    }




    await scrollToError(firstError);

    return valid;
};

</script>
