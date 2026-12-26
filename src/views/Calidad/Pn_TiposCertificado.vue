<template>
  <div>
    <div v-if="!types.length" class="tt-empty"><i class="pi pi-verified" aria-hidden="true"></i><b>Todavía no hay tipos de certificado</b><p>Crea los que use tu empresa: de materiales, de conformidad, de ensayo… Cada uno dice quién lo emite, qué ampara, qué impide mientras falta y quién lo firma.</p><Button v-if="canEdit" label="Nuevo tipo" outlined size="small" @click="open(null)" /></div>
    <div v-else class="tt-shell">
      <GenericDataTable :localRows="types" :showPaginator="false">
        <Column field="code" header="Código" sortable style="min-width: 8rem"><template #body="{ data }"><b>{{ data.code }}</b></template></Column>
        <Column field="name" header="Nombre" sortable style="min-width: 14rem"><template #body="{ data }">{{ data.name }}<small v-if="data.description" class="muted">{{ data.description }}</small></template></Column>
        <Column field="origin" header="Lo emite" sortable style="min-width: 9rem"><template #body="{ data }">{{ ORIGIN[data.origin as Origin] }}</template></Column>
        <Column field="scope" header="Ampara" sortable style="min-width: 11rem"><template #body="{ data }">{{ SCOPE[data.scope as Scope] }}</template></Column>
        <Column field="duePending" header="Mientras falta, impide" sortable style="min-width: 12rem"><template #body="{ data }">{{ STEP[data.duePending as Step] }}<small v-if="data.dueRejected !== data.duePending" class="muted">Si se rechaza: {{ STEP[data.dueRejected as Step].toLowerCase() }}</small></template></Column>
        <Column field="signatures" header="Firmas" style="min-width: 12rem"><template #body="{ data }"><ol v-if="data.signatures.length" class="tt-signs"><li v-for="(s, i) in data.signatures as Signature[]" :key="i">{{ s.title }}<small v-if="s.party === 'EXTERNAL'" class="tt-ext"> (externa)</small></li></ol><span v-else class="muted">Sin firmas</span></template></Column>
        <Column field="uses" header="Lo piden" sortable style="width: 8rem"><template #body="{ data }"><span v-tooltip.top="'Clases y artículos que lo tienen configurado'">{{ data.uses }}</span></template></Column>
        <Column field="active" header="Estado" sortable style="width: 9rem"><template #body="{ data }"><Tag :value="data.active ? 'Activo' : 'Desactivado'" :severity="data.active ? 'success' : 'secondary'" /></template></Column>
        <Column v-if="canEdit" header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="openMenu($event, data as unknown as CertificateType)" /></template></Column>
      </GenericDataTable>
    </div>
    <Menu ref="menu" :model="items" popup />
    <DlgTipo v-model:visible="editing" :type="chosen" :templates="templates" @saved="saved" />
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
import { certificateMessage, certificatesApi, ORIGIN, SCOPE, STEP, type CertificateType, type Origin, type Scope, type Signature, type Step } from "@/services/Calidad/certificatesApi";
import type { SheetTemplate } from "@/services/Fabricacion/technicalSheetsApi";
import DlgTipo from "./Dlg_TipoCertificado.vue";

/** Catálogo de tipos de certificado de la empresa. */
defineProps<{ types: CertificateType[]; templates: SheetTemplate[]; canEdit: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const toast = useToast();
const confirm = useConfirm();
const editing = ref(false);
const chosen = ref<CertificateType | null>(null);
function open(t: CertificateType | null) { chosen.value = t; editing.value = true; }
defineExpose({ create: () => open(null) });
function saved(name: string) { toast.add({ severity: "success", summary: "Tipo guardado", detail: name, life: 3000 }); emit("changed"); }
async function act(action: () => Promise<unknown>, summary: string, detail: string) {
  try { await action(); toast.add({ severity: "success", summary, detail, life: 3000 }); }
  catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: certificateMessage(e), life: 6000 }); }
  emit("changed");
}
const ask = (header: string, message: string, acceptLabel: string, accept: () => void) => confirm.require({ header, message, icon: "pi pi-exclamation-triangle", acceptLabel, rejectLabel: "Cancelar", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true }, accept });
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, t: CertificateType) {
  const toggle = () => void act(() => certificatesApi.saveType(t.id, { ...t, active: !t.active }), t.active ? "Tipo desactivado" : "Tipo activado", t.name);
  items.value = [
    { label: "Editar", icon: "pi pi-pencil", command: () => open(t) },
    { label: t.active ? "Desactivar" : "Activar", icon: t.active ? "pi pi-eye-slash" : "pi pi-eye", command: () => (t.active && t.uses ? ask("Desactivar el tipo", `«${t.name}» dejará de exigirse en ${t.uses === 1 ? "la clase o el artículo que lo pide" : `las ${t.uses} clases o artículos que lo piden`}. Lo configurado se conserva.`, "Desactivar", toggle) : toggle()) },
    ...(t.uses ? [] : [{ separator: true }, { label: "Borrar", icon: "pi pi-trash", command: () => ask("Borrar el tipo", `Se borra «${t.name}». Nadie lo pide.`, "Borrar", () => void act(() => certificatesApi.deleteType(t.id), "Tipo borrado", t.name)) }]),
  ];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.tt-shell { height: var(--setup-height); }
.muted { color: var(--p-text-muted-color); }
small.muted { display: block; }
.tt-signs { margin: 0; padding-left: 1.1rem; }
.tt-ext { color: var(--p-text-muted-color); }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
