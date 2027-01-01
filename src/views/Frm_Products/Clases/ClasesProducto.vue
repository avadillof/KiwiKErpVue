<template>
  <section v-if="page" class="page"><Pn_ArbolClases :rows="classes" :inherited="inheritedCount" :loading="loading" :canEdit="canEdit" v-on="tree" /></section>
  <Dialog v-else v-model:visible="visible" modal header="Clases de producto" :style="{ width: 'min(1100px, 96vw)' }" class="kiwik-dialog" @hide="emit('closed')">
    <p class="lead">{{ HELP }}</p>
    <div class="inside"><Pn_ArbolClases :rows="classes" :inherited="inheritedCount" :loading="loading" :canEdit="canEdit" v-on="tree" /></div>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" icon="pi pi-times" @click="visible = false" /></div></div>
    </template>
  </Dialog>

  <Dialog v-model:visible="formVisible" modal :header="draft.pkid ? 'Editar clase de producto' : 'Nueva clase de producto'" :style="{ width: 'min(620px, 94vw)' }" class="kiwik-dialog">
    <div class="form">
      <FloatLabel variant="on">
        <InputText id="technicalClassName" v-model="draft.name" maxlength="145" class="w-full" autofocus @keydown.enter.prevent="saveClass" />
        <label for="technicalClassName">Nombre *</label>
      </FloatLabel>
      <FloatLabel variant="on">
        <Select id="technicalClassParent" v-model="draft.parentId" :options="parents" optionLabel="path" optionValue="pkid" class="w-full" filter />
        <label for="technicalClassParent">Clase superior *</label>
      </FloatLabel>
      <small v-if="preview"><i class="pi pi-sitemap"></i>Se verá como «{{ preview }}».</small>
    </div>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cancelar" text severity="secondary" @click="formVisible = false" />
        <Button :label="draft.pkid ? 'Guardar' : page ? 'Crear' : 'Crear y seleccionar'" icon="pi pi-check" :loading="saving" @click="saveClass" />
      </div></div>
    </template>
  </Dialog>

  <Dialog
    v-model:visible="copyVisible"
    modal
    header="Copiar atributos técnicos"
    :style="{ width: 'min(620px, 94vw)' }"
    class="kiwik-dialog"
  >
    <div class="copy">
      <Message severity="info" :closable="false" class="w-full">
        Se añadirán a
        <b>{{ target?.path || "la clase seleccionada" }}</b>
        los atributos que todavía no existan. Podrás revisarlos antes de
        guardar.
      </Message>
      <FloatLabel variant="on">
        <Select
          id="technicalAttributeSourceClass"
          v-model="sourceId"
          :options="sources"
          optionLabel="path"
          optionValue="pkid"
          filter
          class="w-full"
        />
        <label for="technicalAttributeSourceClass">Copiar desde *</label>
      </FloatLabel>
    </div>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cancelar" text severity="secondary" @click="copyVisible = false" />
        <Button label="Copiar y revisar" icon="pi pi-copy" :disabled="!sourceId" @click="copyAttributes" />
      </div></div>
    </template>
  </Dialog>

  <Dialog
    v-model:visible="attributesVisible"
    modal
    :header="`Atributos de ${target?.path || 'la clase'}`"
    :style="{ width: 'min(1400px, 97vw)' }"
    class="kiwik-dialog"
  >
    <div class="intro">
      <div>
        <b>Atributos definidos directamente en esta clase</b>
        <small
          >Los atributos heredados se administran desde su clase de
          origen.</small
        >
      </div>
      <Button
        label="Añadir atributo"
        icon="pi pi-plus"
        size="small"
        @click="addAttribute"
      />
    </div>
    <Message
      :closable="false"
      v-if="inheritedHere.length"
      severity="info"
      class="w-full mb-3"
    >
      Esta clase recibe {{ inheritedHere.length }} atributo(s)
      heredado(s):
      {{ inheritedHere.map((item) => item.name).join(", ") }}.
    </Message>
    <DataTable
      :value="drafts"
      dataKey="rowKey"
      stripedRows
      scrollable
      scrollHeight="52vh"
      class="custom-header-table editor"
    >
      <Column header="Código" style="min-width: 135px">
        <template #body="{ data }"
          ><InputText
            v-model="data.code"
            maxlength="50"
            class="w-full"
            placeholder="Automático"
        /></template>
      </Column>
      <Column header="Nombre *" style="min-width: 190px">
        <template #body="{ data }"
          ><InputText v-model="data.name" maxlength="145" class="w-full"
        /></template>
      </Column>
      <Column header="Tipo *" style="min-width: 145px">
        <template #body="{ data }"
          ><Select
            v-model="data.dataType"
            :options="TYPES"
            optionLabel="label"
            optionValue="value"
            class="w-full"
        /></template>
      </Column>
      <Column header="Unidad" style="min-width: 105px">
        <template #body="{ data }"
          ><InputText
            v-model="data.unit"
            maxlength="30"
            class="w-full"
            placeholder="mm, bar..."
        /></template>
      </Column>
      <Column header="Valores permitidos" style="min-width: 230px">
        <template #body="{ data }"
          ><InputText
            v-model="data.options"
            :disabled="data.dataType !== 'LIST'"
            class="w-full"
            placeholder="Valor 1 | Valor 2"
        /></template>
      </Column>
      <Column header="Orden" style="width: 95px">
        <template #body="{ data }"
          ><InputNumber
            v-model="data.sortOrder"
            :min="0"
            :max="9999"
            :useGrouping="false"
            class="order"
        /></template>
      </Column>
      <Column header="Obligatorio" style="width: 105px" bodyClass="text-center">
        <template #body="{ data }"
          ><Checkbox v-model="data.required" binary
        /></template>
      </Column>
      <Column header="Heredable" style="width: 100px" bodyClass="text-center">
        <template #body="{ data }"
          ><Checkbox v-model="data.inheritable" binary
        /></template>
      </Column>
      <Column style="width: 55px">
        <template #body="{ index }"
          ><Button
            icon="pi pi-trash"
            severity="danger"
            text
            rounded
            @click="drafts.splice(index, 1)"
        /></template>
      </Column>
      <template #empty
        ><div class="p-4 text-center text-color-secondary">
          Añade el primer atributo técnico de esta clase.
        </div></template
      >
    </DataTable>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cancelar" text severity="secondary" @click="attributesVisible = false" />
        <Button label="Guardar atributos" icon="pi pi-check" :loading="saving" @click="saveAttributes" />
      </div></div>
    </template>
  </Dialog>

  <Dialog v-model:visible="blockedVisible" modal header="No se puede eliminar la clase" :style="{ width: 'min(620px, 94vw)' }" class="kiwik-dialog">
    <template v-if="blocked">
      <p class="lead"><b>{{ blocked.row.path || blocked.row.name }}</b> está en uso. Esto es lo que lo impide:</p>
      <ul class="uses">
        <li v-for="item in blocked.dependencies" :key="item.key">
          <i :class="['pi', WHERE[item.key]?.icon || 'pi-link']"></i>
          <div><b>{{ item.count }} {{ item.label }}</b><span>{{ names(item) }}</span><small>{{ WHERE[item.key]?.todo }}</small></div>
        </li>
      </ul>
    </template>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" icon="pi pi-times" @click="blockedVisible = false" /></div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { createUuid } from "@/libs/createUuid";
import { backendUrl } from "@/services/backendUrl";
import { PERM } from "@/services/Frm_Main/permissions";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import Pn_ArbolClases from "./Pn_ArbolClases.vue";
import type { ClassChange, TechnicalAttribute, TechnicalClass } from "./clases";

/**
 * El mantenimiento de clases de producto. Es el mismo en la ficha del artículo, en Configuración y en el asistente CAD: en un diálogo o, con `page`, dentro de
 * su pantalla. Quien lo abre se entera de lo que cambia y pone al día lo suyo; aquí no se sabe nada de él.
 */
const props = defineProps<{ page?: boolean }>();
const emit = defineEmits<{ created: [created: TechnicalClass]; changed: [change: ClassChange]; closed: [] }>();
const HELP = "Una clase en uso no se puede desactivar ni eliminar. Los atributos heredables pasan a sus clases hijas.";
const toast = useToast();
const confirm = useConfirm();
const auth = useAuthStore();
const security = useSecurityStore();
const canEdit = computed(() => auth.user?.admin === true || security.hasPermission(PERM.PROD_MASTER_EDIT));

const visible = ref(false);
const loading = ref(false);
const saving = ref(false);
const classes = ref<TechnicalClass[]>([]);
const attributes = ref<TechnicalAttribute[]>([]);

async function load() {
  loading.value = true;
  try {
    const [maintenance, catalog] = await Promise.all([axios.get(backendUrl("/WebGetProductTechnicalClassMaintenance")), axios.get(backendUrl("/WebLoadProductCatalog"))]);
    classes.value = maintenance.data || [];
    attributes.value = catalog.data?.productTechnicalAttributes || [];
    return true;
  } catch (error) {
    fail("No se pudieron cargar las clases de producto", error, "Comprueba la conexión y vuelve a intentarlo.");
    return false;
  } finally {
    loading.value = false;
  }
}
function fail(summary: string, error: any, otherwise: string) {
  const status = error?.response?.status, data = error?.response?.data;
  const detail = status === 403 ? "Tu usuario no tiene permiso para cambiar clases y atributos de producto." : typeof data === "string" && data ? data : data?.message || otherwise;
  toast.add({ severity: "error", summary, detail, life: 5000 });
}
onMounted(() => { if (props.page) void load(); });

// ---- Jerarquía
const byId = computed(() => new Map(classes.value.map((item) => [item.pkid, item])));
const ancestors = (id: number | null | undefined) => {
  const out: number[] = [];
  for (let parent = id ? byId.value.get(id)?.parentId : null; parent && out.length < 20; parent = byId.value.get(parent)?.parentId) out.push(parent);
  return out;
};
const inheritedBy = (id: number | null) => {
  const from = ancestors(id);
  return attributes.value.filter((item) => item.inheritable && from.includes(item.classId)).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name, "es"));
};
const inheritedCount = computed(() => new Map(classes.value.map((item) => [item.pkid, inheritedBy(item.pkid).length])));

// ---- Alta y edición
const formVisible = ref(false);
const draft = ref<{ pkid: number | null; name: string; parentId: number | null }>({ pkid: null, name: "", parentId: null });
/** Una clase no puede colgar de sí misma ni de una de las suyas. */
const parents = computed(() => classes.value.filter((item) => item.active && (!draft.value.pkid || (item.pkid !== draft.value.pkid && !ancestors(item.pkid).includes(draft.value.pkid)))));
const preview = computed(() => draft.value.name.trim() && draft.value.parentId ? `${byId.value.get(draft.value.parentId)?.path ?? ""} / ${draft.value.name.trim()}` : "");
async function openNew(parentId?: number | null) {
  if (!classes.value.length && !(await load())) return;
  const parent = parentId && byId.value.get(parentId)?.active ? parentId : classes.value.find((item) => item.code === "PRODUCT")?.pkid;
  draft.value = { pkid: null, name: "", parentId: parent ?? null };
  formVisible.value = true;
}
function openEdit(row: TechnicalClass) {
  draft.value = { pkid: row.pkid, name: row.name, parentId: row.parentId };
  formVisible.value = true;
}
async function saveClass() {
  if (saving.value) return;
  if (!draft.value.name.trim() || !draft.value.parentId) {
    toast.add({ severity: "warn", summary: "Datos incompletos", detail: "Indica el nombre y la clase superior.", life: 3500 });
    return;
  }
  saving.value = true;
  try {
    const created = !draft.value.pkid;
    const { data } = await axios.post(backendUrl("/WebSaveProductTechnicalClass"), draft.value);
    formVisible.value = false;
    await load();
    if (created) emit("created", data);
    else emit("changed", {});
    toast.add({ severity: "success", summary: created ? "Clase creada" : "Clase guardada", detail: data.path, life: 3000 });
  } catch (error) {
    fail("No se pudo guardar la clase", error, "Revisa los datos e inténtalo de nuevo.");
  } finally {
    saving.value = false;
  }
}

// ---- Estado y eliminación: las dependencias las comprueba el Back
async function toggle(row: TechnicalClass) {
  try {
    await axios.post(backendUrl(`/WebToggleProductTechnicalClass/${row.pkid}`));
    await load();
    emit("changed", row.active ? { disabled: row.pkid } : {});
    toast.add({ severity: "success", summary: row.active ? "Clase desactivada" : "Clase activada", detail: row.name, life: 3000 });
  } catch (error) {
    fail("No se pudo cambiar el estado", error, "La clase tiene dependencias.");
  }
}
/** Lo que usa una clase y, por tanto, impide eliminarla. */
type Dependency = { key: string; label: string; count: number; examples: string[] };
const blocked = ref<{ row: TechnicalClass; dependencies: Dependency[] } | null>(null);
const blockedVisible = ref(false);
const WHERE: Record<string, { icon: string; todo: string }> = {
  products: { icon: "pi-box", todo: "Cámbiales la clase en su ficha." },
  deletedProducts: { icon: "pi-history", todo: "Forman parte del histórico y la conservan." },
  children: { icon: "pi-sitemap", todo: "Muévelas a otra clase o elimínalas antes." },
  families: { icon: "pi-bookmark", todo: "Cambia la clase que proponen en Familias de productos." },
  controls: { icon: "pi-check-circle", todo: "Quítalos de la clase en la configuración de Calidad." },
  certificates: { icon: "pi-verified", todo: "Quítalos de la clase en los requisitos de certificados." },
  sheets: { icon: "pi-file", todo: "Cambia la clase de la plantilla." },
  values: { icon: "pi-sliders-h", todo: "Son datos ya guardados y se conservan." },
};
const names = (item: Dependency) => item.examples.filter(Boolean).join(", ") + (item.count > item.examples.length ? ` y ${item.count - item.examples.length} más` : "");
function showBlocked(row: TechnicalClass, dependencies: Dependency[]) {
  blocked.value = { row, dependencies };
  blockedVisible.value = true;
}
/** Solo se ofrece eliminar lo que nadie usa; el Back lo vuelve a comprobar. */
async function remove(row: TechnicalClass) {
  let dependencies: Dependency[];
  try {
    dependencies = (await axios.get(backendUrl(`/WebGetProductTechnicalClassUsage/${row.pkid}`))).data.dependencies;
  } catch (error) {
    fail("No se pudo comprobar si la clase está en uso", error, "Comprueba la conexión y vuelve a intentarlo.");
    return;
  }
  if (dependencies.length) {
    showBlocked(row, dependencies);
    return;
  }
  confirm.require({
    header: "Eliminar clase de producto",
    message: `«${row.path || row.name}» no está en uso. Se eliminará${row.attributeCount ? ` con ${row.attributeCount === 1 ? "su atributo" : `sus ${row.attributeCount} atributos`}` : ""} y no se puede deshacer.`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Eliminar clase",
    rejectLabel: "Cancelar",
    acceptProps: { severity: "danger" },
    rejectProps: { severity: "secondary", text: true },
    accept: async () => {
      try {
        await axios.delete(backendUrl(`/WebDeleteProductTechnicalClass/${row.pkid}`));
        await load();
        emit("changed", { deleted: row.pkid });
        toast.add({ severity: "success", summary: "Clase eliminada", detail: row.name, life: 3000 });
      } catch (error: any) {
        // Alguien ha empezado a usarla mientras se confirmaba.
        if (error?.response?.status === 409 && error.response.data?.dependencies?.length) {
          showBlocked(row, error.response.data.dependencies);
          void load();
        } else fail("No se pudo eliminar la clase", error, "Inténtalo de nuevo.");
      }
    },
  });
}

// ---- Atributos técnicos
type Draft = Omit<TechnicalAttribute, "pkid"> & { pkid: number | null; rowKey: string };
const TYPES = [
  { label: "Texto", value: "TEXT" },
  { label: "Número", value: "NUMBER" },
  { label: "Sí / No", value: "BOOLEAN" },
  { label: "Fecha", value: "DATE" },
  { label: "Lista", value: "LIST" },
];
const attributesVisible = ref(false);
const copyVisible = ref(false);
const sourceId = ref<number | null>(null);
const targetId = ref<number | null>(null);
const drafts = ref<Draft[]>([]);
const target = computed(() => (targetId.value ? byId.value.get(targetId.value) : null) ?? null);
const inheritedHere = computed(() => inheritedBy(targetId.value));
const sources = computed(() => classes.value.filter((item) => item.active && item.code !== "PRODUCT" && item.pkid !== targetId.value && attributes.value.some((attribute) => attribute.classId === item.pkid)));
function prepare(row: TechnicalClass) {
  targetId.value = row.pkid;
  drafts.value = attributes.value.filter((item) => item.classId === row.pkid).map((item) => ({ ...item, rowKey: `attribute-${item.pkid}`, unit: item.unit || "", options: item.options || "" }));
}
function openAttributes(row: TechnicalClass) {
  prepare(row);
  attributesVisible.value = true;
}
function openCopy(row: TechnicalClass) {
  prepare(row);
  sourceId.value = null;
  copyVisible.value = true;
}
function copyAttributes() {
  const classId = targetId.value;
  if (!sourceId.value || !classId) return;
  const used = new Set([...drafts.value, ...inheritedHere.value].map((item) => item.code.toUpperCase()));
  const copied = attributes.value
    .filter((item) => item.classId === sourceId.value && !used.has(item.code.toUpperCase()))
    .map((item, index) => ({ ...item, pkid: null, classId, rowKey: createUuid(), unit: item.unit || "", options: item.options || "", sortOrder: (drafts.value.length + index + 1) * 10 }));
  drafts.value.push(...copied);
  copyVisible.value = false;
  attributesVisible.value = true;
  toast.add({
    severity: copied.length ? "success" : "info",
    summary: copied.length ? `${copied.length} atributo(s) preparados` : "No hay atributos nuevos",
    detail: copied.length ? "Revisa la configuración y pulsa Guardar atributos." : "La clase de destino ya contiene todos los atributos de origen.",
    life: 3500,
  });
}
function addAttribute() {
  drafts.value.push({ rowKey: createUuid(), pkid: null, classId: targetId.value!, code: "", name: "", dataType: "TEXT", unit: "", required: false, inheritable: true, options: "", sortOrder: (drafts.value.length + 1) * 10 });
}
async function saveAttributes() {
  if (saving.value) return;
  const invalid = drafts.value.find((item) => !item.name.trim() || !item.dataType || (item.dataType === "LIST" && !item.options?.trim()));
  if (invalid) {
    toast.add({
      severity: "warn",
      summary: "Atributo incompleto",
      detail: invalid.dataType === "LIST" && !invalid.options?.trim() ? `Define los valores permitidos de ${invalid.name || "la lista"}.` : "Todos los atributos necesitan nombre y tipo.",
      life: 4000,
    });
    return;
  }
  saving.value = true;
  try {
    const classId = targetId.value!;
    await axios.post(backendUrl(`/WebSaveProductTechnicalAttributes/${classId}`), drafts.value);
    attributesVisible.value = false;
    await load();
    emit("changed", { attributes: classId });
    toast.add({ severity: "success", summary: "Atributos actualizados", life: 3000 });
  } catch (error) {
    fail("No se pudieron guardar los atributos", error, "Revisa la configuración.");
  } finally {
    saving.value = false;
  }
}

const tree = { create: (parent?: TechnicalClass) => openNew(parent?.pkid), edit: openEdit, attributes: openAttributes, copy: openCopy, toggle, remove, refresh: load };
async function open() {
  visible.value = true;
  if (!(await load()) && !classes.value.length) visible.value = false;
}
defineExpose({ open, openNew });
</script>

<style scoped>
.page { display: flex; flex: 1; min-height: 0; }
.page > * { flex: 1; min-width: 0; }
.lead { margin: 0 0 0.75rem; color: #64707d; font-size: 0.9rem; }
.inside { height: clamp(320px, calc(100dvh - 300px), 620px); }
.form, .copy { display: grid; gap: 1.1rem; padding-top: 0.35rem; }
.form small { display: flex; align-items: center; gap: 0.5rem; color: #64707d; }
.form small i { color: #7d9900; }
.lead b { color: #213342; }
.uses { display: grid; margin: 0; padding: 0; list-style: none; border: 1px solid #e5e7eb; border-radius: 8px; }
.uses li { display: flex; gap: 0.75rem; padding: 0.7rem 0.9rem; }
.uses li + li { border-top: 1px solid #edf0f2; }
.uses i { margin-top: 0.15rem; color: #7d9900; }
.uses div { min-width: 0; }
.uses b, .uses span, .uses small { display: block; overflow-wrap: anywhere; }
.uses span { font-size: 0.9rem; }
.uses small { margin-top: 0.15rem; color: #64707d; }
.intro { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
.intro b, .intro small { display: block; }
.intro small { margin-top: 0.2rem; color: #64707d; }
.editor { font-size: 0.86rem; }
.order :deep(input) { width: 4.5rem; }
@media (max-width: 640px) { .intro { align-items: flex-start; flex-direction: column; } }
</style>
