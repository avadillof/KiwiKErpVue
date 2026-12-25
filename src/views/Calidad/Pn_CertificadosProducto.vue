<template>
  <div class="cx">
    <label v-if="editFlag" class="cx-flag"><ToggleSwitch v-model="flagged" inputId="cx-flag" :disabled="phantom" /><span><b>Con certificado</b><small>{{ phantom ? "Un conjunto fantasma no existe como pieza: los certificados se piden a sus componentes." : "Se guarda con el producto. Sin marcar no se le exige ningún certificado, aunque lo pida su clase." }}</small></span></label>
    <Message v-if="!productId" severity="info" :closable="false" icon="pi pi-info-circle">Guarda primero el producto para poder configurar sus certificados.</Message>
    <Skeleton v-else-if="loading && !data" height="7rem" />
    <Message v-else-if="error" severity="error" :closable="false"><span class="cx-line">{{ error }}<Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="load" /></span></Message>
    <template v-else-if="data && !phantom">
      <Message v-if="flagged && data.state === 'EXEMPT'" severity="secondary" :closable="false" icon="pi pi-check-circle"><b>Exento.</b> Todo lo que le pedían está puesto como «No se exige», así que no necesita ningún certificado.</Message>
      <Message v-else-if="flagged && data.state === 'UNSET'" severity="warn" :closable="false" icon="pi pi-exclamation-triangle"><b>Falta decir qué certificados necesita.</b> Está marcado «Con certificado», pero no hay ninguno que pedir. Añade un requisito o desmarca la casilla.</Message>
      <Message v-else-if="!flagged && data.required" severity="info" :closable="false" icon="pi pi-info-circle">{{ data.required === 1 ? "Hay 1 requisito configurado" : `Hay ${data.required} requisitos configurados` }}, pero no {{ data.required === 1 ? "se exige" : "se exigen" }} porque «Con certificado» está sin marcar.</Message>
      <div v-if="!data.lines.length" class="cx-empty"><i class="pi pi-verified" aria-hidden="true"></i><b>Sin requisitos</b><p>{{ types.length ? "Añádelos aquí para este artículo, o en su clase para todos los que sean como él." : "Todavía no hay tipos de certificado. Se crean en «Calidad y certificados»." }}</p></div>
      <ul v-else class="cx-list" :class="{ off: !flagged }">
        <li v-for="l in data.lines" :key="l.id">
          <div class="cx-name"><b>{{ l.typeName }}</b><small>{{ l.typeCode }}, {{ ORIGIN[l.origin].toLowerCase() }}</small></div>
          <div class="cx-tags"><Tag v-if="l.excluded" value="No se exige" severity="secondary" /><Tag v-else-if="!l.typeActive" value="Tipo desactivado" severity="warn" /><Tag v-if="l.inherited" :value="`De la clase ${l.className}`" severity="info" /><Tag v-else :value="l.hidesClass ? `Propio, en vez del de ${l.hidesClass}` : 'Propio del artículo'" severity="success" /></div>
          <Button v-if="canEdit" icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${l.typeName}`" @click="openMenu($event, l)" />
          <dl v-if="!l.excluded"><div><dt>Hace falta</dt><dd>{{ moment(l) }}</dd></div><div><dt>Ampara</dt><dd>{{ SCOPE[l.scope] }}</dd></div><div><dt>Mientras falta, impide</dt><dd>{{ STEP[l.duePending] }}</dd></div><div><dt>Inspección o firma externa</dt><dd>{{ l.external ? "Sí" : "No" }}</dd></div></dl>
          <p v-if="l.notes" class="cx-notes">{{ l.notes }}</p>
          <p v-for="w in l.warnings" :key="w" class="cx-warn"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ w }}</p>
        </li>
      </ul>
      <Button v-if="canEdit && types.some((t) => t.active)" label="Añadir requisito" icon="pi pi-plus" size="small" outlined class="cx-add" @click="open(null)" />
    </template>
    <Menu ref="menu" :model="items" popup />
    <DlgRequisito v-if="productId" v-model:visible="editing" :target="{ productId, name: data?.code ?? '' }" :types="types" :taken="() => (data?.lines ?? []).map((l) => l.typeId)" :line="line" :override="line?.inherited" :excludable="!!line && (line.inherited || !!line.hidesClass)" @saved="saved" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { certificateMessage, certificatesApi, moment, ORIGIN, SCOPE, STEP, type CertificateType, type ProductCertificates, type ProductRequirement } from "@/services/Calidad/certificatesApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgRequisito from "./Dlg_RequisitoCertificado.vue";

/** Certificados que se exigen a un artículo y de dónde sale cada uno. La casilla es del producto; los requisitos se guardan al momento. */
const props = defineProps<{ productId: number | null; phantom?: boolean; /** La casilla se puede cambiar aquí (en la ficha del producto). */ editFlag?: boolean }>();
const emit = defineEmits<{ state: [value: { status: string; warn: boolean }]; changed: [] }>();
const flagged = defineModel<boolean>("flagged", { required: true });
const toast = useToast();
const confirm = useConfirm();
const canEdit = computed(() => useSecurityStore().hasPermission(PERM.CERTIFICATES_SETUP));
const types = ref<CertificateType[]>([]);
const data = ref<ProductCertificates | null>(null);
const loading = ref(false);
const error = ref("");
let turn = 0;
async function load() {
  const id = props.productId, mine = ++turn;
  if (!id) return;
  loading.value = true;
  error.value = "";
  try {
    const [found, all] = await Promise.all([certificatesApi.product(id), certificatesApi.types()]);
    if (mine !== turn) return;
    data.value = found;
    types.value = all;
  } catch (e) {
    if (mine === turn) error.value = certificateMessage(e);
  } finally {
    if (mine === turn) loading.value = false;
  }
}
watch(() => props.productId, () => { data.value = null; void load(); }, { immediate: true });
watch([data, flagged, error, () => props.phantom], () => {
  const n = data.value?.required ?? 0;
  emit("state", props.phantom || !flagged.value ? { status: "No necesita", warn: false } : error.value ? { status: "No disponible", warn: false } : !data.value ? { status: "", warn: false } : n ? { status: n === 1 ? "1 requisito" : `${n} requisitos`, warn: false } : data.value.state === "EXEMPT" ? { status: "Exento", warn: false } : { status: "Sin configurar", warn: true });
}, { immediate: true });

const editing = ref(false);
const line = ref<ProductRequirement | null>(null);
function open(l: ProductRequirement | null) { line.value = l; editing.value = true; }
function saved(name: string) { toast.add({ severity: "success", summary: "Requisito guardado", detail: name, life: 3000 }); emit("changed"); void load(); }
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, l: ProductRequirement) {
  items.value = l.inherited
    ? [{ label: "Cambiar solo en este artículo", icon: "pi pi-pencil", command: () => open(l) }]
    : [
        { label: "Editar", icon: "pi pi-pencil", command: () => open(l) },
        { separator: true },
        { label: l.hidesClass ? "Volver a lo que pide la clase" : "Quitar", icon: l.hidesClass ? "pi pi-undo" : "pi pi-trash", command: () => confirm.require({
          header: l.hidesClass ? "Volver a lo que pide la clase" : "Quitar el requisito", message: l.hidesClass ? `Este artículo pasará a pedir «${l.typeName}» como lo tenga la clase ${l.hidesClass}.` : `«${l.typeName}» dejará de pedirse en este artículo.`, icon: "pi pi-exclamation-triangle", acceptLabel: l.hidesClass ? "Volver a la clase" : "Quitar", rejectLabel: "Cancelar", acceptProps: l.hidesClass ? {} : { severity: "danger" }, rejectProps: { severity: "secondary", text: true },
          accept: async () => {
            try { await certificatesApi.deleteRequirement(l.id, l.version); toast.add({ severity: "success", summary: l.hidesClass ? "Vuelve a la clase" : "Requisito quitado", detail: l.typeName, life: 3000 }); emit("changed"); }
            catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: certificateMessage(e), life: 6000 }); }
            void load();
          } }) },
      ];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.cx { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; }
.cx-flag { display: flex; align-items: flex-start; gap: 0.75rem; }
.cx-flag span { display: grid; gap: 0.15rem; }
.cx small { color: var(--p-text-muted-color); }
.cx-line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
.cx-list { display: grid; margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.cx-list.off dl, .cx-list.off .cx-name { opacity: 0.6; }
.cx-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 0.5rem 0.9rem; padding: 0.85rem 1rem; }
.cx-list li + li { border-top: 1px solid var(--p-content-border-color); }
.cx-name { display: grid; overflow-wrap: anywhere; }
.cx-tags { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.35rem; }
.cx-list dl, .cx-notes, .cx-warn { grid-column: 1 / -1; margin: 0; }
.cx-list dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.5rem 1rem; }
.cx-list dt { color: var(--p-text-muted-color); font-size: 0.82rem; }
.cx-list dd { margin: 0; font-weight: 600; }
.cx-warn { color: var(--p-orange-700); font-size: 0.88rem; }
.cx-warn i { font-size: 0.85rem; }
.cx-add { justify-self: start; }
.cx-empty { display: grid; justify-items: center; gap: 0.4rem; padding: 1.75rem 1rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; text-align: center; }
.cx-empty > i { color: var(--p-primary-color); font-size: 1.8rem; }
.cx-empty p { max-width: 56ch; margin: 0; color: var(--p-text-muted-color); }
@media (max-width: 640px) { .cx-list li { grid-template-columns: minmax(0, 1fr) auto; } .cx-tags { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; } }
</style>
