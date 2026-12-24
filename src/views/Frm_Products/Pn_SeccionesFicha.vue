<template>
  <Tabs :value="modelValue" class="psf" :class="{ 'psf-fixed': fixedHeight }" :showNavigators="false" @update:value="emit('update:modelValue', String($event))">
    <TabList class="psf-nav" :pt="{ activeBar: { style: 'display:none' } }" @keydown.capture="verticalKeys">
      <template v-for="group in groups" :key="group.label">
        <!-- data-p-disabled: las flechas del teclado saltan el rótulo del grupo. -->
        <span class="psf-group" role="presentation" data-p-disabled="true">{{ group.label }}</span>
        <Tab v-for="item in group.items" :key="item.key" :value="item.key" class="psf-tab">
          <i :class="item.icon" aria-hidden="true" />
          <span class="psf-tab-copy">
            <span class="psf-tab-label">{{ item.label }}</span>
            <small v-if="item.status" :class="{ 'is-warn': item.warn }">
              <i v-if="item.warn" class="pi pi-exclamation-triangle" aria-hidden="true" /> {{ item.status }}
            </small>
          </span>
        </Tab>
      </template>
    </TabList>
    <TabPanels class="psf-panels">
      <TabPanel v-for="item in sections" :key="item.key" :value="item.key">
        <header class="psf-head">
          <div>
            <h3>{{ item.label }}</h3>
            <p>{{ item.description }}</p>
          </div>
          <slot :name="`${item.key}-actions`" />
        </header>
        <slot :name="item.key" />
      </TabPanel>
    </TabPanels>
  </Tabs>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Tabs from "primevue/tabs";
import TabList from "primevue/tablist";
import Tab from "primevue/tab";
import TabPanels from "primevue/tabpanels";
import TabPanel from "primevue/tabpanel";
import { groupSections, type FichaSection } from "@/services/Productos/fichaSections";

/** Navegación lateral por secciones. Para añadir una (p. ej. Planos): una entrada en `sections` y un slot con su clave. */
const props = defineProps<{ sections: FichaSection[]; modelValue: string; /** Los dos paneles miden siempre lo mismo y el contenido hace scroll dentro. */ fixedHeight?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const groups = computed(() => groupSections(props.sections));

/** El menú se ve en vertical: arriba/abajo hacen lo mismo que izquierda/derecha. */
function verticalKeys(event: KeyboardEvent) {
  const code = event.code === "ArrowDown" ? "ArrowRight" : event.code === "ArrowUp" ? "ArrowLeft" : "";
  if (!code) return;
  event.preventDefault();
  event.stopPropagation();
  event.target?.dispatchEvent(new KeyboardEvent("keydown", { code, key: code, bubbles: true, cancelable: true }));
}
</script>

<style scoped>
.psf { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 1rem; align-items: start; }
.psf-nav { position: sticky; top: 0; padding: 0.75rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-content-background); }
.psf-nav :deep(.p-tablist-content) { overflow: visible; }
.psf-nav :deep(.p-tablist-tab-list) { flex-direction: column; gap: 0.15rem; border: 0; background: transparent; }
.psf-group { padding: 0.9rem 0.75rem 0.3rem; color: var(--p-text-muted-color); font-size: 0.8rem; }
.psf-group:first-child { padding-top: 0; }
.psf-tab { display: flex; align-items: flex-start; gap: 0.7rem; width: 100%; margin: 0; padding: 0.6rem 0.75rem; border: 0; border-radius: 8px; font-family: inherit; text-align: left; white-space: normal; color: var(--p-text-color); }
.psf-tab > i { margin-top: 0.15rem; color: var(--p-text-muted-color); }
.psf-tab:hover { background: var(--p-surface-100); }
.psf-tab.p-tab-active { background: var(--p-primary-50); box-shadow: inset 3px 0 0 var(--p-primary-color); }
.psf-tab.p-tab-active > i { color: var(--p-primary-700); }
.psf-tab-copy { display: grid; gap: 0.15rem; min-width: 0; }
.psf-tab-label { font-weight: 600; }
.psf-tab-copy small { color: var(--p-text-muted-color); font-weight: 400; }
.psf-tab-copy small.is-warn { color: var(--p-orange-700); }
.psf-tab-copy small i { font-size: 0.72rem; }
.psf-panels { align-self: stretch; min-width: 0; padding: 1rem 1.25rem 1.25rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-content-background); }
.psf-panels :deep(.p-tabpanel) { padding: 0; }
.psf-fixed { align-items: stretch; height: clamp(440px, 58dvh, 720px); }
.psf-fixed .psf-nav { position: static; overflow-y: auto; }
.psf-fixed .psf-panels { min-height: 0; overflow-y: auto; }
.psf-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; margin-bottom: 1.1rem; }
.psf-head h3 { margin: 0; font-size: 1.1rem; }
.psf-head p { margin: 0.2rem 0 0; max-width: 75ch; color: var(--p-text-muted-color); }
@media (max-width: 960px) {
  .psf { grid-template-columns: minmax(0, 1fr); gap: 1rem; }
  .psf-nav { position: relative; }
  .psf-fixed { grid-template-rows: auto minmax(0, 1fr); }
  .psf-fixed .psf-nav { overflow: visible; }
  .psf-nav :deep(.p-tablist-content) { overflow-x: auto; }
  .psf-nav :deep(.p-tablist-tab-list) { flex-direction: row; }
  .psf-group { display: none; }
  .psf-tab { width: auto; flex: 0 0 auto; }
  .psf-head { flex-direction: column; }
}
</style>
