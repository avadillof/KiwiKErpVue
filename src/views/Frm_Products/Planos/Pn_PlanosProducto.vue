<template>
  <Message v-if="!product.id" severity="info" :closable="false" icon="pi pi-info-circle">Guarda primero el producto para poder añadir sus planos.</Message>
  <Skeleton v-else-if="loading && !loaded" height="7rem" />
  <Message v-else-if="error" severity="error" :closable="false"><span class="pp-error">{{ error }}<Button label="Reintentar" icon="pi pi-refresh" size="small" text @click="load" /></span></Message>
  <template v-else>
    <div v-if="!drawings.length" class="pp-empty"><i class="pi pi-compass" aria-hidden="true"></i><b>Sin planos</b><p>{{ canEdit ? "Sube el primero en PDF y clasifícalo por categoría. Cada cambio queda como una revisión." : "Este artículo todavía no tiene planos." }}</p><Button v-if="canEdit" label="Nuevo plano" icon="pi pi-plus" size="small" outlined @click="create()" /></div>
    <ListaPlanos v-show="drawings.length" ref="list" :drawings="drawings" :categories="categories" :product="{ ...product, id: product.id! }" @changed="load" />
  </template>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import Button from "primevue/button";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import { PERM } from "@/services/Frm_Main/permissions";
import { drawingMessage, drawingsApi, type Drawing, type DrawingCategory } from "@/services/Productos/drawingsApi";
import { useSecurityStore } from "@/stores/securityStore";
import ListaPlanos from "./Pn_ListaPlanos.vue";

/** Apartado «Planos» del artículo. */
const props = defineProps<{ product: { id: number | null; code: string; description: string } }>();
const emit = defineEmits<{ state: [value: { status: string; warn: boolean }] }>();
const canEdit = computed(() => useSecurityStore().hasPermission(PERM.DRAWINGS_EDIT));
const drawings = ref<Drawing[]>([]);
const categories = ref<DrawingCategory[]>([]);
const loading = ref(false);
const loaded = ref(false);
const error = ref("");
const list = ref<InstanceType<typeof ListaPlanos>>();
function summary(all: Drawing[]) {
  const drafts = all.filter((d) => d.draft).length;
  if (!all.length) return "Sin planos";
  return `${all.length === 1 ? "1 plano" : `${all.length} planos`}${drafts ? `, ${drafts} en borrador` : ""}`;
}
async function load() {
  const id = props.product.id;
  if (!id) return;
  loading.value = true;
  error.value = "";
  try {
    const [found, all] = await Promise.all([drawingsApi.list(id), drawingsApi.categories()]);
    if (id !== props.product.id) return;
    drawings.value = found;
    categories.value = all;
    loaded.value = true;
    emit("state", { status: summary(found), warn: false });
  } catch (e) {
    if (id === props.product.id) { error.value = drawingMessage(e); emit("state", { status: "No disponible", warn: false }); }
  } finally {
    if (id === props.product.id) loading.value = false;
  }
}
/** Lo que se pide antes de terminar de cargar (por ejemplo, desde «Convertir en plano») espera su turno. */
let waiting: { file: File | null } | null = null;
async function create(file: File | null = null) {
  if (!loaded.value) { waiting = { file }; return; }
  await nextTick();
  list.value?.create(file);
}
watch(loaded, (ready) => { if (ready && waiting) { const w = waiting; waiting = null; void create(w.file); } });
defineExpose({ create });
watch(() => props.product.id, (id) => { drawings.value = []; loaded.value = false; error.value = ""; emit("state", { status: id ? "" : "Sin planos", warn: false }); void load(); }, { immediate: true });
</script>

<style scoped>
.pp-error { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
.pp-empty { display: grid; justify-items: center; gap: 0.4rem; padding: 2rem 1rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; text-align: center; }
.pp-empty > i { color: var(--p-primary-color); font-size: 1.8rem; }
.pp-empty p { max-width: 52ch; margin: 0 0 0.4rem; color: var(--p-text-muted-color); }
</style>
