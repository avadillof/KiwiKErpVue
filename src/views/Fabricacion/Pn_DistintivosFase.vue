<template>
  <span v-if="phase.tests || documents.length" class="dq" :class="{ mini }">
    <span v-if="phase.tests" class="dq-chip" :class="[TEST_STATUS[testState(phase.tests)].tone, { live: canTests }]" :title="testsTitle(phase.tests)" :role="canTests && !mini ? 'button' : 'img'" :tabindex="canTests && !mini ? 0 : undefined"
      :aria-label="testsTitle(phase.tests)" @click="openTests" @keydown.enter.stop.prevent="openTests"><i class="pi pi-list-check" aria-hidden="true"></i><template v-if="!mini">{{ progressText(phase.tests) }}</template></span>
    <span v-if="documents.length" class="dq-chip" :class="[DOCUMENT_STATUS[worst].tone, { live: canOpen }]" :title="documentsTitle(documents)" :role="canOpen && !mini ? 'button' : 'img'" :tabindex="canOpen && !mini ? 0 : undefined"
      :aria-label="documentsTitle(documents)" @click="openDocument" @keydown.enter.stop.prevent="openDocument"><i :class="DOCUMENT_STATUS[worst].icon" aria-hidden="true"></i><template v-if="!mini && documents.length > 1">{{ documents.length }}</template></span>
  </span>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { DOCUMENT_STATUS, documentsTitle, documentState, PHASE_QUALITY, progressText, TEST_STATUS, testState, testsTitle, type QualityPhase } from "@/services/Fabricacion/phaseQuality";

/** Los dos distintivos de una OT: sus ensayos y los documentos que se le exigen. Van dentro de barras que ya son botones, por eso no lo son ellos. */
const props = defineProps<{ phase: QualityPhase; /** Solo los iconos, para una barra estrecha. */ mini?: boolean }>();
const emit = defineEmits<{ /** Hay varios documentos: que se vean en la ficha. */ detail: [] }>();
const actions = inject(PHASE_QUALITY, undefined);
const documents = computed(() => props.phase.documents ?? []);
const worst = computed(() => documentState(documents.value));
const canTests = computed(() => !!actions?.canTests());
const canOpen = computed(() => documents.value.length > 1 || (documents.value.length === 1 && !!actions?.canOpen(documents.value[0]!)));
function openTests(event: Event) {
  if (!canTests.value) return; // el clic sigue y abre la ficha de la OT
  event.stopPropagation();
  actions!.tests(props.phase);
}
function openDocument(event: Event) {
  if (documents.value.length > 1) { emit("detail"); return; }
  if (!canOpen.value) return;
  event.stopPropagation();
  actions!.document(props.phase, documents.value[0]!);
}
</script>

<style scoped>
.dq { display: inline-flex; flex: none; flex-wrap: wrap; gap: 4px; vertical-align: middle; }
.dq.mini { gap: 2px; }
.dq-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border: 1px solid; border-radius: 6px; font-size: .78rem; font-weight: 700; line-height: 1.25; white-space: nowrap; font-variant-numeric: tabular-nums; }
.dq-chip i { font-size: .82rem; }
.mini .dq-chip { padding: 2px 3px; }
.dq-chip.ok { color: #1b6539; background: #e9f7ee; border-color: #a9d8bb; }
.dq-chip.bad { color: #9c2130; background: #ffeceb; border-color: #eeb0b0; }
.dq-chip.info { color: #1f5a94; background: #eaf3fd; border-color: #aecdeb; }
.dq-chip.todo { color: #7a4a00; background: #fff6e2; border-color: #ecce93; }
.dq-chip.live { cursor: pointer; }
.dq-chip.live:hover { filter: brightness(.95); }
.dq-chip:focus-visible { outline: 2px solid #253549; outline-offset: 1px; }
</style>
