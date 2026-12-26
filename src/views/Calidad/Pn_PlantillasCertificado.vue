<template>
  <div>
    <div v-if="!templates.length" class="tt-empty"><i class="pi pi-objects-column" aria-hidden="true"></i><b>Todavía no hay plantillas de certificado</b><p>Sube el Word que ya usa tu empresa o diséñala aquí. Lleva los datos reales de lo fabricado: series, ensayos, materiales y firmas. Después se elige en el tipo de certificado.</p></div>
    <div v-else class="tt-shell">
      <GenericDataTable :localRows="templateRows" :showPaginator="true" :pageSize="25">
        <Column field="name" header="Plantilla" sortable style="min-width: 15rem"><template #body="{ data }"><button type="button" class="pc-link" @click="openDesign(data as unknown as SheetTemplate)">{{ data.name }}</button><small class="muted block">{{ data.code }}</small></template></Column>
        <Column field="format" header="Hecha con" sortable style="min-width: 8rem" />
        <Column field="className" header="Características de" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.className ?? "Cualquier clase" }}</template></Column>
        <Column field="currentLabel" header="Vigente" sortable style="min-width: 10rem"><template #body="{ data }"><template v-if="data.current">{{ rev(data.current.number) }} <small class="muted">{{ day(data.current.publishedAt) }}</small></template><span v-else class="muted">Ninguna</span></template></Column>
        <Column field="draftLabel" header="Borrador" sortable style="min-width: 9rem"><template #body="{ data }"><Tag v-if="data.draft" severity="warn" :value="rev(data.draft.number)" /><span v-else class="muted">—</span></template></Column>
        <Column field="typeCount" header="La usan" sortable style="min-width: 9rem"><template #body="{ data }">{{ data.typeCount ? (data.typeCount === 1 ? "1 tipo" : `${data.typeCount} tipos`) : "—" }}</template></Column>
        <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.name}`" @click="openMenu($event, templateMenu(data as unknown as SheetTemplate))" /></template></Column>
      </GenericDataTable>
    </div>
    <Menu ref="menu" :model="menuItems" popup />
    <DatosPlantilla v-model:visible="headerVisible" :mode="headerMode" :template="chosen" :classes="options" @saved="headerSaved" />
    <DisenarPlantilla v-model:visible="designVisible" :template="chosen" :canEdit="canEdit" :canPublish="canEdit" @saved="emit('changed')" />
    <MotivoRevision v-model:visible="reasonVisible" :header="`Nueva revisión de ${chosen?.name ?? ''}`" text="Se abre un borrador igual que la revisión actual, para cambiarlo. La vigente se sigue usando hasta que publiques la nueva." :action="newRevision" />
  </div>
</template>

<script setup lang="ts">
import { computed, provide, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import type { CertificateType, ClassOption, ClassRequirement } from "@/services/Calidad/certificatesApi";
import { certificateTemplatesApi, day, rev, sheetMessage, SHEETS_API, type SheetTemplate } from "@/services/Fabricacion/technicalSheetsApi";
import DatosPlantilla from "@/views/Fabricacion/Dlg_DatosPlantilla.vue";
import DisenarPlantilla from "@/views/Fabricacion/Dlg_DisenarPlantilla.vue";
import MotivoRevision from "@/views/Fabricacion/Dlg_MotivoRevision.vue";

/** Plantillas de los certificados propios. El diseñador, el Word y las revisiones son los de las fichas técnicas. */
const props = defineProps<{ templates: SheetTemplate[]; types: CertificateType[]; requirements: ClassRequirement[]; classes: ClassOption[]; canEdit: boolean }>();
const emit = defineEmits<{ changed: [] }>();
provide(SHEETS_API, certificateTemplatesApi);
const toast = useToast();
const confirm = useConfirm();
const canEdit = computed(() => props.canEdit);
const options = computed(() => props.classes.map((c) => ({ pkid: c.id, label: c.name })));
const templateRows = computed(() => props.templates.map((t) => ({ ...t, currentLabel: t.current?.publishedAt ?? "", draftLabel: t.draft?.number ?? "", format: (t.draft ?? t.current ?? t.revisions[0])?.word ? "Word" : "Diseñador", typeCount: new Set([...props.types.filter((x) => x.templateId === t.id).map((x) => x.id), ...props.requirements.filter((x) => x.own.templateId === t.id).map((x) => x.typeId)]).size })));

// ------------------------------------------------------------------ menú «…»
const menu = ref<InstanceType<typeof Menu>>();
const menuItems = ref<MenuItem[]>([]);
function openMenu(event: Event, items: MenuItem[]) { menuItems.value = items; menu.value?.toggle(event); }
function templateMenu(t: SheetTemplate): MenuItem[] {
  const items: MenuItem[] = [{ label: t.draft && canEdit.value ? "Editar la plantilla" : "Ver la plantilla", icon: t.draft && canEdit.value ? "pi pi-pencil" : "pi pi-eye", command: () => openDesign(t) }];
  if (canEdit.value) {
    if (!t.draft) items.push({ label: "Nueva revisión", icon: "pi pi-plus", command: () => { chosen.value = t; reasonVisible.value = true; } });
    items.push({ label: "Datos y clase", icon: "pi pi-sliders-h", command: () => openHeader("edit", t) }, { label: "Duplicar", icon: "pi pi-copy", command: () => openHeader("copy", t) });
  }
  const danger: MenuItem[] = [];
  if (canEdit.value && t.draft) danger.push({ label: t.revisions.length > 1 ? "Descartar el borrador" : "Borrar la plantilla", icon: "pi pi-trash", command: () => discard(t) });
  if (canEdit.value && t.current) danger.push({ label: "Dejar de usar", icon: "pi pi-ban", command: () => retire(t) });
  return danger.length ? [...items, { separator: true }, ...danger] : items;
}
async function act(action: () => Promise<unknown>, summary: string, detail: string) {
  try {
    await action();
    toast.add({ severity: "success", summary, detail, life: 3500 });
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha podido", detail: sheetMessage(e), life: 7000 });
  }
  emit("changed");
}
const ask = (header: string, message: string, acceptLabel: string, accept: () => void) => confirm.require({ header, message, icon: "pi pi-exclamation-triangle", acceptLabel, rejectLabel: "Cancelar", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true }, accept });
function discard(t: SheetTemplate) {
  const only = t.revisions.length === 1;
  ask(only ? "Borrar plantilla" : "Descartar borrador", only ? `«${t.name}» no se ha publicado nunca. Se borra entera.` : `Se elimina el borrador ${rev(t.draft!.number)} de «${t.name}». Lo publicado sigue igual.`, only ? "Borrar" : "Descartar", () => void act(() => certificateTemplatesApi.discardTemplateDraft(t.id, t.draft!.version), only ? "Plantilla borrada" : "Borrador descartado", t.name));
}
function retire(t: SheetTemplate) {
  ask("Dejar de usar la plantilla", `«${t.name}» queda obsoleta y no se podrá usar en certificados nuevos. Los ya validados no cambian. Puedes recuperarla publicando una revisión nueva.`, "Dejar de usar", () => void act(() => certificateTemplatesApi.retireTemplate(t.id), "Plantilla obsoleta", t.name));
}

// ------------------------------------------------------------------ diálogos
const chosen = ref<SheetTemplate | null>(null);
const headerVisible = ref(false);
const headerMode = ref<"new" | "edit" | "copy">("new");
const designVisible = ref(false);
const reasonVisible = ref(false);
/** Con el diálogo abierto llega la lista nueva: se sigue con la misma plantilla. */
watch(() => props.templates, (list) => { if (chosen.value) chosen.value = list.find((t) => t.id === chosen.value!.id) ?? chosen.value; });
function openDesign(t: SheetTemplate) { chosen.value = t; designVisible.value = true; }
function openHeader(mode: "new" | "edit" | "copy", t: SheetTemplate | null) { chosen.value = t; headerMode.value = mode; headerVisible.value = true; }
function headerSaved(t: SheetTemplate, created: boolean) { emit("changed"); if (created) openDesign(t); }
async function newRevision(reason: string) { const t = await certificateTemplatesApi.newTemplateRevision(chosen.value!.id, reason); emit("changed"); openDesign(t); }
defineExpose({ create: () => openHeader("new", null) });
</script>

<style scoped>
.tt-shell { height: var(--setup-height, 60vh); }
.muted { color: var(--p-text-muted-color); }
.pc-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.pc-link:hover { text-decoration: underline; }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
