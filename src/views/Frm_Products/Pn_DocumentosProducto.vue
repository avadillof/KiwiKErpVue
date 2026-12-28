<template>
  <Message v-if="!productId" severity="info" :closable="false" icon="pi pi-info-circle">Guarda primero el producto para poder adjuntar documentos.</Message>
  <Skeleton v-else-if="loading && !loaded" height="7rem" />
  <Message v-else-if="error" severity="error" :closable="false"><span class="pd-error">{{ error }}<Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="load" /></span></Message>
  <template v-else>
    <GenericDataTable v-if="files.length" class="pd-table" :localRows="files" :showPaginator="false">
      <Column field="name" header="Documento" sortable style="min-width: 16rem">
        <template #body="{ data }"><span class="pd-name"><i :class="icon(data.extension)" aria-hidden="true"></i><button v-if="viewable(data as unknown as ProductFile)" type="button" @click="view(data as unknown as ProductFile)">{{ data.name }}</button><span v-else>{{ data.name }}</span></span></template>
      </Column>
      <Column field="extension" header="Tipo" sortable style="width: 8rem"><template #body="{ data }">{{ String(data.extension || "—").toUpperCase() }}</template></Column>
      <Column field="size" header="Tamaño" sortable style="width: 9rem"><template #body="{ data }">{{ fileSize(Number(data.size)) }}</template></Column>
      <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.name}`" @click="openMenu($event, data as unknown as ProductFile)" /></template></Column>
    </GenericDataTable>
    <div v-else class="pd-empty"><i class="pi pi-paperclip" aria-hidden="true"></i><b>Sin documentos</b><p>Adjunta certificados, manuales o cualquier archivo de este artículo.</p><Button label="Añadir documentos" icon="pi pi-plus" size="small" outlined @click="adding = true" /></div>
  </template>

  <Menu ref="menu" :model="items" popup />
  <AttachmentsDialog v-if="productId" v-model:visible="adding" :moduleFolder="FOLDER" :entityId="productId" :title="title" @update:visible="closed" />
  <Dialog v-model:visible="viewing" modal class="kiwik-dialog" :header="viewed?.name" :style="{ width: 'min(75rem, 95vw)', height: '88vh' }" :draggable="false" dismissableMask>
    <iframe v-if="viewedUrl && viewed?.extension.toLowerCase() === 'pdf'" class="pd-view" :src="viewedUrl" :title="viewed.name"></iframe>
    <img v-else-if="viewedUrl && viewed" class="pd-view" :src="viewedUrl" :alt="viewed.name" />
  </Dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import AttachmentsDialog from "@/components/attachments/AttachmentsDialog.vue";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { backendUrl } from "@/services/backendUrl";
import { canRemove } from "@/services/recordPermissions";
import { refusal, sessionBlob } from "@/services/sessionFiles";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { fileSize } from "@/services/Productos/fichaSections";

/** Documentos adjuntos del artículo: los mismos de siempre (menú «Documentos» del listado), dentro de su ficha. */
type ProductFile = { name: string; extension: string; size: number };
const FOLDER = "ATTACHEMENTS_PRODUCTS_DOCUMENTS";
const props = defineProps<{ productId: number | null; title: string; /** Se puede pasar un PDF a los planos del artículo. */ toDrawing?: boolean }>();
const emit = defineEmits<{ state: [files: number | null]; changed: []; drawing: [file: File] }>();
const toast = useToast();
const confirm = useConfirm();
const company = useCompanyStore();
const security = useSecurityStore();
const mayRemove = computed(() => !company.companyInfo.secured || canRemove(FOLDER, security.hasPermission));
const files = ref<ProductFile[]>([]);
const loading = ref(false);
const loaded = ref(false);
const error = ref("");
const adding = ref(false);
const viewing = ref(false);
const viewed = ref<ProductFile | null>(null);

const link = (action: "preview" | "download", file: ProductFile) => backendUrl(`/api/gestdoc/${action}?entity=${FOLDER}&entityId=${props.productId}&fileName=${encodeURIComponent(file.name)}`);
async function load() {
  const id = props.productId;
  if (!id) return;
  loading.value = true;
  error.value = "";
  try {
    const response = await fetch(backendUrl(`/api/gestdoc/list?entity=${FOLDER}&entityId=${id}`));
    if (!response.ok) throw new Error(await refusal(response, "No se han podido cargar los documentos."));
    const list = (await response.json()) as ProductFile[];
    if (id !== props.productId) return;
    files.value = list.sort((a, b) => a.name.localeCompare(b.name, "es"));
    loaded.value = true;
    emit("state", list.length);
  } catch (e) {
    if (id === props.productId) { files.value = []; error.value = e instanceof TypeError || !(e instanceof Error) ? "No hay conexión con el servidor." : e.message; emit("state", null); }
  } finally {
    if (id === props.productId) loading.value = false;
  }
}
watch(() => props.productId, () => { files.value = []; loaded.value = false; void load(); }, { immediate: true });
function closed(open: boolean) { if (!open) { void load(); emit("changed"); } }
defineExpose({ add: () => { adding.value = true; } });

const icon = (extension: string) => { const e = String(extension).toLowerCase(); return e === "pdf" ? "pi pi-file-pdf" : ["jpg", "jpeg", "png", "webp"].includes(e) ? "pi pi-image" : ["xls", "xlsx"].includes(e) ? "pi pi-file-excel" : ["doc", "docx"].includes(e) ? "pi pi-file-word" : "pi pi-file"; };
const viewable = (file: ProductFile) => ["pdf", "jpg", "jpeg", "png"].includes(file.extension.toLowerCase());
const viewedUrl = ref("");
function release() { if (viewedUrl.value) URL.revokeObjectURL(viewedUrl.value); viewedUrl.value = ""; }
watch(viewing, (open) => { if (!open) release(); });
onBeforeUnmount(release);
async function view(file: ProductFile) {
  try {
    const url = URL.createObjectURL(await sessionBlob(link("preview", file)));
    release();
    viewed.value = file;
    viewedUrl.value = url;
    viewing.value = true;
  } catch (e) {
    toast.add({ severity: "error", summary: "Documentos", detail: e instanceof Error ? e.message : `No se ha podido abrir ${file.name}.`, life: 5000 });
  }
}

const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, file: ProductFile) {
  items.value = [
    ...(viewable(file) ? [{ label: "Ver", icon: "pi pi-eye", command: () => view(file) }] : []),
    { label: "Descargar", icon: "pi pi-download", command: () => void download(file) },
    ...(props.toDrawing && file.extension.toLowerCase() === "pdf" ? [{ label: "Convertir en plano", icon: "pi pi-compass", command: () => void convert(file) }] : []),
    ...(mayRemove.value ? [{ separator: true }, { label: "Eliminar", icon: "pi pi-trash", command: () => remove(file) }] : []),
  ];
  menu.value?.toggle(event);
}
async function download(file: ProductFile) {
  try {
    const response = await fetch(link("download", file));
    if (!response.ok) throw new Error(await refusal(response, `No se ha podido descargar ${file.name}.`));
    const url = URL.createObjectURL(await response.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    toast.add({ severity: "error", summary: "Documentos", detail: e instanceof Error && e.message ? e.message : `No se ha podido descargar ${file.name}.`, life: 5000 });
  }
}
/** Copia el PDF a un plano nuevo. El adjunto se queda donde está. */
async function convert(file: ProductFile) {
  try {
    const response = await fetch(link("download", file));
    if (!response.ok) throw new Error();
    emit("drawing", new File([await response.blob()], file.name, { type: "application/pdf" }));
  } catch {
    toast.add({ severity: "error", summary: "Documentos", detail: `No se ha podido leer ${file.name}.`, life: 5000 });
  }
}
function remove(file: ProductFile) {
  confirm.require({
    header: "Eliminar documento", message: `Se elimina «${file.name}» de este artículo. No se puede deshacer.`, icon: "pi pi-exclamation-triangle",
    acceptLabel: "Eliminar", rejectLabel: "Cancelar", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true },
    accept: async () => {
      try {
        const response = await fetch(backendUrl("/api/gestdoc/delete"), { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity: FOLDER, entityId: props.productId, fileName: file.name }) });
        if (!response.ok) throw new Error(await refusal(response, `No se ha podido eliminar ${file.name}.`));
        toast.add({ severity: "success", summary: "Documento eliminado", detail: file.name, life: 3000 });
        emit("changed");
      } catch (e) {
        toast.add({ severity: "error", summary: "Documentos", detail: e instanceof Error && e.message ? e.message : `No se ha podido eliminar ${file.name}.`, life: 5000 });
      }
      await load();
    },
  });
}
</script>

<style scoped>
.pd-table { height: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.pd-error { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
.pd-name { display: flex; align-items: center; gap: 0.6rem; overflow-wrap: anywhere; }
.pd-name i { color: var(--p-primary-700); font-size: 1.15rem; }
.pd-name button { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 600; text-align: left; cursor: pointer; }
.pd-name button:hover { text-decoration: underline; }
.pd-empty { display: grid; justify-items: center; gap: 0.4rem; padding: 2rem 1rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; text-align: center; }
.pd-empty > i { color: var(--p-primary-color); font-size: 1.8rem; }
.pd-empty p { margin: 0 0 0.4rem; color: var(--p-text-muted-color); }
.pd-view { display: block; width: 100%; height: 100%; min-height: 60vh; border: 0; object-fit: contain; }
</style>
