<template>
    <Dialog 
        v-model:visible="dialogVisible"
        modal
        :header="locked ? 'Consultar observaciones' : 'Editar observaciones'"
        :style="{ width: '55rem' }"
        :closable="true"
        :draggable="false"
        :resizable="false"
        :dismissableMask="true"
        :pt="{
            root: {
                class: 'kiwik-dialog'
            },
            header: {
                class: 'kiwik-dialog-header'
            },
            content: {
                class: 'kiwik-dialog-content'
            },
            footer: {
                class: 'kiwik-dialog-footer'
            }
        }"
    >

        <div class="note-container">

            <Textarea 
                v-model="note"
                rows="18"
                autoResize
                fluid
                class="note-textarea"
                :readonly="locked"
            />

        </div>

        <div class="kiwik-separator"></div>
        
        <template #footer>

            <Button 
                :label="locked ? 'Cerrar' : 'Cancelar'"
                :icon="locked ? 'pi pi-check' : 'pi pi-times'"
                severity="secondary"
                outlined
                @click="close"
            />


            <Button
                v-if="!locked"
                label="Guardar"
                icon="pi pi-save"
                :loading="isSaving"
                :disabled="isSaving"
                @click="save"
            />

        </template>


    </Dialog>
</template>


<style scoped>

.note-container {
    width: 100%;
}


.note-textarea {
    width: 100%;
    min-height: 65vh;
}



/* Estilo general del Dialog */

:deep(.kiwik-dialog) {
    border-radius: 12px;
}



/* Cabecera */

:deep(.kiwik-dialog-header) {
    padding: 1rem;
    font-weight: 600;
}



/* Contenido */

:deep(.kiwik-dialog-content) {
    padding: 1rem;
}



/* Footer */

:deep(.kiwik-dialog-footer) {
    padding: 1rem;
    border-top: 1px solid var(--p-surface-border);
    gap: 0.5rem;
}



</style>



<script setup lang="ts">
import { backendUrl } from '@/services/backendUrl';
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { useCompanyStore } from '@/stores/companyStore'
import { useSecurityStore } from '@/stores/securityStore'
import { canEditNote } from '@/services/recordPermissions'



interface NoteRequest {

    table: string

    pkField: string

    field: string

    id: number

}

const props = defineProps<{
    visible: boolean
    request: NoteRequest | null
    readonly?: boolean
}>()

const emit = defineEmits<{
    (e: 'update:visible', value: boolean): void
    (e: 'saved'): void
}>()

const toast = useToast()
const companyStore = useCompanyStore()
const securityStore = useSecurityStore()
const locked = computed(() => props.readonly || !!props.request && companyStore.companyInfo.secured && !canEditNote(props.request.table, securityStore.hasPermission))
const note = ref('')
const isSaving = ref(false)

const dialogVisible = computed({
    get: () => props.visible,
    set: (value: boolean) => emit('update:visible', value)
})

watch(
    () => props.visible,
    async (value) => {

        if (value && props.request) {

            await load()

        }


        if (!value) {

            note.value = ''

        }

    }
)


async function load() {

    if (!props.request) {
        return
    }


    try {

        const endpoint = '/api/notes/load'


        const response = await fetch(
            backendUrl(`${endpoint}`),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(props.request)
            }
        )


        if (!response.ok) {

            throw new Error(
                `Error cargando nota (${response.status})`
            )

        }


        const data = await response.json()


        note.value = data.note ?? ''


    } catch (error) {


        console.error(error)


        toast.add({

            severity: 'error',

            summary: 'Error',

            detail: 'No se pudo cargar la nota.',

            life: companyStore.companyInfo?.toastDuration ?? 3000

        })


        note.value = ''

    }

}



function close() {
    note.value = ''
    dialogVisible.value = false
}

async function save() {

    if (!props.request) {




        toast.add({
            severity: 'warn',
            summary: 'Aviso',
            detail: 'No hay registro seleccionado para guardar la nota.',
            life: companyStore.companyInfo?.toastDuration ?? 3000
        })

        return
    }


    isSaving.value = true


    const payload = {

        table: props.request.table,
        pkField: props.request.pkField,
        field: props.request.field,
        id: props.request.id,
        note: note.value

    }


    try {


        const endpoint = '/api/notes/save'


        const response = await fetch(
            backendUrl(`${endpoint}`),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            }
        )


        if (!response.ok) {
            const detail = await response.text()
            throw new Error(detail || `Error al guardar la nota (${response.status})`)

        }


        emit('saved')


        toast.add({
            severity: 'success',
            summary: 'Guardado',
            detail: 'La nota se guardó correctamente.',
            life: companyStore.companyInfo?.toastDuration ?? 3000
        })


        close()


    } catch (error) {

        console.error(error)

        toast.add({
            severity: 'error',
            summary: 'Error',
            detail: error instanceof Error ? error.message : 'No se pudo guardar la nota.',
            life: companyStore.companyInfo?.toastDuration ?? 3000
        })


    } finally {

        isSaving.value = false

    }





}


</script>

<style scoped>
.note-container {
    width: 100%;
}

.note-textarea {
    width: 100%;
    min-height: 65vh;
}
</style>
