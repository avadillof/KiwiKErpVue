<template>
  <div ref="box" class="im" :class="size">
    <Image v-if="url && !broken" :src="url" :alt="alt" preview :pt="{ mask: { onKeydown: stay } }" @error="broken = true"><template #previewicon><i class="pi pi-search-plus" aria-hidden="true"></i></template></Image>
    <span v-else-if="broken" class="im-none"><i class="pi pi-image" aria-hidden="true"></i><small>No se puede ver aquí</small></span>
    <Skeleton v-else width="100%" height="100%" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import Image from "primevue/image";
import Skeleton from "primevue/skeleton";
import { qualityApi } from "@/services/Calidad/qualityControlsApi";

/** Una foto a la vista, que se amplía al pulsarla: la recién elegida (file) o una evidencia guardada (id). Las guardadas se piden al llegar a verse. */
const props = withDefaults(defineProps<{ file?: File; id?: number; alt: string; size?: "small" | "large" }>(), { size: "large" });
const box = ref<HTMLElement>();
const url = ref("");
const broken = ref(false);
let turn = 0, watcher: IntersectionObserver | undefined;
function clear() { if (url.value) URL.revokeObjectURL(url.value); url.value = ""; }
async function load() {
  const mine = ++turn;
  clear();
  broken.value = false;
  try {
    const blob = props.file ?? (await qualityApi.file(props.id!));
    if (mine === turn) url.value = URL.createObjectURL(blob);
  } catch { if (mine === turn) broken.value = true; }
}
/** Escape cierra la foto ampliada, no el diálogo que hay debajo. */
function stay(e: KeyboardEvent) { if (e.code === "Escape") e.stopPropagation(); }
function start() {
  watcher?.disconnect();
  if (props.file || !box.value) { void load(); return; }
  watcher = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) { watcher?.disconnect(); void load(); } });
  watcher.observe(box.value);
}
onMounted(start);
watch(() => [props.file, props.id], start);
onBeforeUnmount(() => { turn++; watcher?.disconnect(); clear(); });
</script>

<style scoped>
.im { display: block; flex: 0 0 auto; overflow: hidden; width: 200px; height: 150px; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-surface-100); }
.im.small { width: 120px; height: 90px; }
.im :deep(.p-image) { display: block; width: 100%; height: 100%; }
.im :deep(.p-image > img) { display: block; width: 100%; height: 100%; object-fit: cover; }
.im-none { display: grid; place-content: center; justify-items: center; gap: 0.25rem; height: 100%; padding: 0.5rem; color: var(--p-text-muted-color); text-align: center; }
.im-none i { font-size: 1.4rem; }
</style>
