<template>
  <div>
    <div v-if="!requirements.length" class="tt-empty"><i class="pi pi-sitemap" aria-hidden="true"></i><b>Ninguna clase pide certificados</b><p>{{ types.length ? "Lo que pida una clase lo heredan sus artículos y las clases que cuelgan de ella. En cada artículo se puede cambiar." : "Crea antes los tipos de certificado que usa tu empresa." }}</p><Button v-if="canEdit && types.length" label="Nuevo requisito" outlined size="small" @click="create()" /></div>
    <div v-else class="tt-shell">
      <GenericDataTable :localRows="requirements" :showPaginator="false">
        <Column field="className" header="Clase" sortable style="min-width: 14rem"><template #body="{ data }"><b>{{ data.className }}</b></template></Column>
        <Column field="typeCode" header="Certificado" sortable style="min-width: 14rem"><template #body="{ data }">{{ data.typeCode }}<small class="muted">{{ data.typeName }}</small></template></Column>
        <Column header="Hace falta" style="min-width: 11rem"><template #body="{ data }"><Tag v-if="data.excluded" value="No se exige" severity="secondary" /><template v-else>{{ moment(data as unknown as Requirement) }}</template></template></Column>
        <Column header="Ampara" style="min-width: 11rem"><template #body="{ data }">{{ data.excluded ? "—" : SCOPE[data.scope as Scope] }}</template></Column>
        <Column header="Mientras falta, impide" style="min-width: 12rem"><template #body="{ data }">{{ data.excluded ? "—" : STEP[data.duePending as Step] }}</template></Column>
        <Column header="Externo" style="width: 7rem"><template #body="{ data }">{{ data.excluded ? "—" : data.external ? "Sí" : "No" }}</template></Column>
        <Column header="Estado" style="width: 10rem"><template #body="{ data }"><Tag :value="data.typeActive ? 'Activo' : 'Tipo desactivado'" :severity="data.typeActive ? 'success' : 'warn'" /></template></Column>
        <Column v-if="canEdit" header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.typeCode} en ${data.className}`" @click="openMenu($event, data as unknown as ClassRequirement)" /></template></Column>
      </GenericDataTable>
    </div>
    <Menu ref="menu" :model="items" popup />
    <DlgRequisito v-model:visible="editing" :target="target" :types="types" :templates="templates" :classes="line ? undefined : classes" :taken="taken" :line="line" :excludable="!!line" @saved="saved" />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { certificateMessage, certificatesApi, moment, SCOPE, STEP, type CertificateType, type ClassOption, type ClassRequirement, type Requirement, type Scope, type Step } from "@/services/Calidad/certificatesApi";
import type { SheetTemplate } from "@/services/Fabricacion/technicalSheetsApi";
import DlgRequisito from "./Dlg_RequisitoCertificado.vue";

/** Requisitos de las clases: los heredan sus artículos. */
const props = defineProps<{ types: CertificateType[]; templates: SheetTemplate[]; classes: ClassOption[]; requirements: ClassRequirement[]; canEdit: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const toast = useToast();
const confirm = useConfirm();
const editing = ref(false);
const line = ref<ClassRequirement | null>(null);
const target = ref<{ classId?: number; name: string }>({ name: "" });
const taken = (classId: number | null) => props.requirements.filter((r) => r.classId === classId).map((r) => r.typeId);
function create() { line.value = null; target.value = { name: "" }; editing.value = true; }
function edit(r: ClassRequirement) { line.value = r; target.value = { classId: r.classId!, name: r.className }; editing.value = true; }
defineExpose({ create });
function saved(name: string) { toast.add({ severity: "success", summary: "Requisito guardado", detail: name, life: 3000 }); emit("changed"); }
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, r: ClassRequirement) {
  items.value = [
    { label: "Editar", icon: "pi pi-pencil", command: () => edit(r) },
    { separator: true },
    { label: "Quitar", icon: "pi pi-trash", command: () => confirm.require({
      header: "Quitar el requisito", message: `«${r.typeName}» dejará de pedirse en ${r.className} y en los artículos que lo heredan. Los que lo tienen configurado aparte no cambian.`, icon: "pi pi-exclamation-triangle", acceptLabel: "Quitar", rejectLabel: "Cancelar", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true },
      accept: async () => {
        try { await certificatesApi.deleteRequirement(r.id, r.version); toast.add({ severity: "success", summary: "Requisito quitado", detail: r.typeName, life: 3000 }); }
        catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: certificateMessage(e), life: 6000 }); }
        emit("changed");
      } }) },
  ];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.tt-shell { height: var(--setup-height); }
.muted { display: block; color: var(--p-text-muted-color); }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
