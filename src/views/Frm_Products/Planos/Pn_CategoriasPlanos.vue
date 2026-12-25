<template>
  <div>
    <div v-if="!categories.length" class="cp-empty"><i class="pi pi-tags" aria-hidden="true"></i><b>Todavía no hay categorías</b><p>Crea las que uses en tu empresa: de fabricación, dimensionales, de motor…</p><Button v-if="canEdit" label="Nueva categoría" outlined size="small" @click="open(null)" /></div>
    <div v-else class="cp-shell">
      <GenericDataTable :localRows="categories" :showPaginator="false">
        <Column field="name" header="Categoría" sortable style="min-width: 14rem"><template #body="{ data }"><b>{{ data.name }}</b></template></Column>
        <Column field="description" header="Descripción" style="min-width: 16rem"><template #body="{ data }">{{ data.description || "—" }}</template></Column>
        <Column field="drawings" header="Planos" sortable style="width: 8rem" />
        <Column field="workshop" header="En el taller" sortable style="width: 10rem"><template #body="{ data }"><Tag v-if="data.workshop" value="Sí" severity="info" /><span v-else class="muted">No</span></template></Column>
        <Column field="active" header="Estado" sortable style="width: 9rem"><template #body="{ data }"><Tag :value="data.active ? 'Activa' : 'Desactivada'" :severity="data.active ? 'success' : 'secondary'" /></template></Column>
        <Column v-if="canEdit" header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.name}`" @click="openMenu($event, data as unknown as DrawingCategory)" /></template></Column>
      </GenericDataTable>
    </div>
    <Menu ref="menu" :model="items" popup />
    <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="chosen ? 'Editar categoría' : 'Nueva categoría'" :style="{ width: 'min(520px, 95vw)' }" :draggable="false" :closable="!saving">
      <form id="cp-form" class="cp" @submit.prevent="save">
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
        <FloatLabel variant="on"><InputText id="cp-name" v-model="form.name" :maxlength="100" autofocus fluid :invalid="tried && !form.name.trim()" /><label for="cp-name">Nombre</label></FloatLabel>
        <FloatLabel variant="on"><Textarea id="cp-text" v-model="description" :maxlength="300" rows="2" autoResize fluid /><label for="cp-text">Descripción (opcional)</label></FloatLabel>
        <FloatLabel variant="on"><InputNumber v-model="form.sortOrder" inputId="cp-order" :min="0" :max="9999" showButtons fluid /><label for="cp-order">Orden en las listas</label></FloatLabel>
        <label class="cp-check"><ToggleSwitch v-model="form.workshop" inputId="cp-workshop" /><span><b>Se ve en el taller</b><small>El operario verá los planos de esta categoría en sus órdenes de trabajo, aunque no tenga permiso de planos.</small></span></label>
        <label class="cp-check"><ToggleSwitch v-model="form.active" inputId="cp-active" /><span><b>Activa</b><small>Desactivada no se ofrece para planos nuevos. Los que ya tiene siguen igual.</small></span></label>
      </form>
      <template #footer>
        <div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Guardar" icon="pi pi-check" type="submit" form="cp-form" :loading="saving" /></div></div>
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { drawingMessage, drawingsApi, type CategoryInput, type DrawingCategory } from "@/services/Productos/drawingsApi";

/** Categorías de planos: las define cada empresa. */
const props = defineProps<{ categories: DrawingCategory[]; canEdit: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const toast = useToast();
const confirm = useConfirm();
const visible = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const chosen = ref<DrawingCategory | null>(null);
const description = ref("");
const form = reactive({ name: "", sortOrder: 0, workshop: false, active: true });
function open(c: DrawingCategory | null) {
  chosen.value = c;
  Object.assign(form, { name: c?.name ?? "", sortOrder: c?.sortOrder ?? Math.max(0, ...props.categories.map((x) => x.sortOrder)) + 1, workshop: c?.workshop ?? false, active: c?.active ?? true });
  description.value = c?.description ?? "";
  tried.value = false;
  error.value = "";
  visible.value = true;
}
defineExpose({ create: () => open(null) });
async function save() {
  tried.value = true;
  if (!form.name.trim()) return;
  saving.value = true;
  error.value = "";
  try {
    await drawingsApi.saveCategory(chosen.value?.id ?? null, { ...form, name: form.name.trim(), sortOrder: form.sortOrder ?? 0, description: description.value.trim() || null });
    visible.value = false;
    toast.add({ severity: "success", summary: "Categoría guardada", detail: form.name.trim(), life: 3000 });
    emit("changed");
  } catch (e) {
    error.value = drawingMessage(e);
  } finally {
    saving.value = false;
  }
}
async function act(action: () => Promise<unknown>, summary: string, detail: string) {
  try { await action(); toast.add({ severity: "success", summary, detail, life: 3000 }); }
  catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: drawingMessage(e), life: 6000 }); }
  emit("changed");
}
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, c: DrawingCategory) {
  const input: CategoryInput = { name: c.name, description: c.description, sortOrder: c.sortOrder, workshop: c.workshop, active: !c.active };
  items.value = [
    { label: "Editar", icon: "pi pi-pencil", command: () => open(c) },
    { label: c.active ? "Desactivar" : "Activar", icon: c.active ? "pi pi-eye-slash" : "pi pi-eye", command: () => void act(() => drawingsApi.saveCategory(c.id, input), c.active ? "Categoría desactivada" : "Categoría activada", c.name) },
    ...(c.drawings ? [] : [{ separator: true }, { label: "Borrar", icon: "pi pi-trash", command: () => confirm.require({ header: "Borrar categoría", message: `Se borra «${c.name}». No tiene ningún plano.`, icon: "pi pi-exclamation-triangle", acceptLabel: "Borrar", rejectLabel: "Cancelar", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true }, accept: () => void act(() => drawingsApi.deleteCategory(c.id), "Categoría borrada", c.name) }) }]),
  ];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.cp-shell { height: clamp(380px, calc(100dvh - 435px), 760px); }
.cp { display: flex; flex-direction: column; gap: 1.15rem; padding-top: 0.35rem; }
.cp-check { display: flex; align-items: flex-start; gap: 0.75rem; }
.cp-check span { display: grid; gap: 0.15rem; }
.cp-check small, .muted { color: var(--p-text-muted-color); }
.cp-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.cp-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.cp-empty p { margin: 0 0 0.5rem; max-width: 52ch; color: var(--p-text-muted-color); }
</style>
