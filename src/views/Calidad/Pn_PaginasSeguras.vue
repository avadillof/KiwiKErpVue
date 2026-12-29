<template>
  <section class="ps" :aria-label="`Páginas de ${name}`">
    <Message v-if="analysis.incomplete.length" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">{{ analysis.incomplete.length === 1 ? `La página ${analysis.incomplete[0]} lleva` : `Las páginas ${analysis.incomplete.join(", ")} llevan` }} algo que no se ha podido dibujar. Compruébalo en el original antes de decidir.</Message>
    <Message v-if="analysis.signatures" severity="secondary" :closable="false" icon="pi pi-pen-to-square">Lleva {{ analysis.signatures === 1 ? "una firma digital" : `${analysis.signatures} firmas digitales` }}, <b>sin comprobar</b>. KiwiKERP todavía no verifica si son válidas ni de quién son.</Message>
    <div class="ps-bar">
      <span class="ps-nav"><Button icon="pi pi-chevron-left" text rounded severity="secondary" aria-label="Página anterior" :disabled="page <= 1 || loading" @click="go(page - 1)" /><span aria-live="polite">Página {{ page }} de {{ analysis.pages }}</span><Button icon="pi pi-chevron-right" text rounded severity="secondary" aria-label="Página siguiente" :disabled="page >= analysis.pages || loading" @click="go(page + 1)" /></span>
      <span class="ps-nav"><Button :icon="big ? 'pi pi-search-minus' : 'pi pi-search-plus'" :label="big ? 'Ajustar' : 'Ampliar'" text size="small" @click="big = !big" /><Button v-if="canDownload" icon="pi pi-download" label="Descargar el original" text size="small" :loading="saving" @click="download" /></span>
    </div>
    <div class="ps-view" tabindex="0"><Skeleton v-if="loading" height="28rem" /><img v-else-if="url" :src="url" :class="{ big }" :alt="`Página ${page} de ${name}`" /></div>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import Button from "primevue/button";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import { saveOriginal } from "@/services/Calidad/openEvidence";
import { qualityApi, qualityMessage, type FileAnalysis } from "@/services/Calidad/qualityControlsApi";

/** Un documento que llegó de fuera, página a página y como imagen: el archivo original no se abre en el navegador. */
const props = defineProps<{ kind: "submission" | "report"; id: number; name: string; analysis: FileAnalysis; canDownload: boolean }>();
const page = ref(1);
const url = ref("");
const big = ref(false);
const loading = ref(false);
const saving = ref(false);
const error = ref("");
let turn = 0;
function drop() { if (url.value) URL.revokeObjectURL(url.value); url.value = ""; }
async function go(n: number) {
  const mine = ++turn;
  loading.value = true;
  error.value = "";
  page.value = n;
  try {
    const blob = await (props.kind === "report" ? qualityApi.reportPage(props.id, n) : qualityApi.submissionPage(props.id, n));
    if (mine !== turn) return;
    drop();
    url.value = URL.createObjectURL(blob);
  } catch (e) { if (mine === turn) { drop(); error.value = qualityMessage(e); } } finally { if (mine === turn) loading.value = false; }
}
async function download() {
  saving.value = true;
  error.value = "";
  try { saveOriginal(await (props.kind === "report" ? qualityApi.reportFile(props.id) : qualityApi.submissionFile(props.id)), props.name); } catch (e) { error.value = qualityMessage(e); } finally { saving.value = false; }
}
watch(() => [props.kind, props.id], () => void go(1), { immediate: true });
onBeforeUnmount(() => { turn++; drop(); });
</script>

<style scoped>
.ps { display: grid; align-content: start; gap: 0.6rem; min-width: 0; }
.ps-bar, .ps-nav { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.3rem; }
.ps-view { height: min(62vh, 44rem); overflow: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-surface-100); }
.ps-view img { display: block; width: 100%; height: auto; }
.ps-view img.big { width: 200%; }
</style>
