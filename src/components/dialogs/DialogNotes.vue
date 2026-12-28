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

        <Skeleton v-if="loading" height="65vh" />

        <Message v-else-if="failure" severity="error" :closable="false">
            <span class="flex flex-wrap align-items-center gap-2">
                {{ failure }}
                <Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="load" />
            </span>
        </Message>

        <div v-else class="note-container">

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
                v-if="!locked && loaded"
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
import { refusal } from '@/services/sessionFiles'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Skeleton from 'primevue/skeleton'
import Textarea from 'primevue/textarea'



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
const loading = ref(false)
/** Se ha leído la nota que hay. Sin eso no se puede guardar: el texto vacío la borraría. */
const loaded = ref(false)
const failure = ref('')
/** El texto que se leyó: si alguien lo cambia mientras tanto, el Back no deja pisarlo. */
let original = ''
/** De qué expediente es lo que se ve. Las pantallas reutilizan el mismo objeto y le cambian el número. */
let current: NoteRequest | null = null

const dialogVisible = computed({
    get: () => props.visible,
    set: (value: boolean) => emit('update:visible', value)
})

watch(
    () => [props.visible, props.request] as const,
    ([visible]) => {
        note.value = original = ''
        loaded.value = false
        loading.value = false
        failure.value = ''
        current = null
        if (visible && props.request) void load()
    }
)


async function load() {
    if (!props.request) return
    const request = (current = { ...props.request })
    loading.value = true
    failure.value = ''
    try {
        const response = await fetch(backendUrl('/api/notes/load'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request)
        })
        if (!response.ok) throw new Error(await refusal(response, 'No se pudo cargar la nota.'))
        const data = await response.json()
        // Mientras llegaba se ha abierto otra.
        if (request !== current || !props.visible) return
        note.value = original = data.note ?? ''
        loaded.value = true
    } catch (error) {
        if (request !== current) return
        failure.value = error instanceof TypeError || !(error instanceof Error) ? 'No hay conexión con el servidor.' : error.message
    } finally {
        if (request === current) loading.value = false
    }
}



function close() {
    note.value = ''
    dialogVisible.value = false
}

async function save() {

    if (!current || !loaded.value) {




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

        table: current.table,
        pkField: current.pkField,
        field: current.field,
        id: current.id,
        note: note.value,
        previous: original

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
            throw new Error(await refusal(response, 'No se pudo guardar la nota.'))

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
