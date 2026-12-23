<template>
  <section class="bom-tree-panel">
    <header class="flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
      <div class="flex align-items-center gap-2">
        <span class="bom-tree-badge"><i class="pi pi-sitemap" aria-hidden="true"></i></span>
        <div>
          <b class="block">Vista en árbol</b>
          <small class="bom-tree-muted">{{ summary }}</small>
        </div>
      </div>
      <div class="flex gap-1">
        <Button label="Desplegar todo" icon="pi pi-angle-double-down" text size="small" @click="expandedKeys = allKeys(nodes)" />
        <Button label="Plegar todo" icon="pi pi-angle-double-up" text size="small" @click="expandedKeys = {}" />
      </div>
    </header>
    <TreeTable :value="nodes" v-model:expandedKeys="expandedKeys" :indentation="INDENT" class="bom-tree" size="small">
      <Column field="label" header="Componente" expander>
        <template #body="{ node }">
          <span v-for="level in node.data.level" :key="level" class="bom-tree-guide" :style="{ left: `calc(var(--bom-guide) + ${(level - 1) * INDENT}rem)` }" aria-hidden="true"></span>
          <span class="bom-tree-item">
            <span class="bom-tree-icon" :class="`is-${look(node).kind}`"><i :class="look(node).icon" aria-hidden="true"></i></span>
            <span class="bom-tree-text">
              <strong>{{ node.data.code || "Sin elegir" }}</strong>
              <span class="bom-tree-muted">{{ node.data.description }}</span>
            </span>
          </span>
        </template>
      </Column>
      <Column header="Cantidad" style="width: 9rem" headerClass="bom-tree-right" bodyClass="bom-tree-right">
        <template #body="{ node }"><strong>{{ quantity(node.data.quantity) }}</strong> <span class="bom-tree-muted">{{ unit(node.data.unit) }}</span></template>
      </Column>
      <Column header="Naturaleza" style="width: 21rem">
        <template #body="{ node }">
          <div class="flex align-items-center flex-wrap gap-1">
            <Tag :value="node.data.natureLabel" :severity="look(node).severity" />
            <Tag v-if="node.data.process" v-tooltip.top="node.data.process" value="Con ruta" icon="pi pi-cog" severity="success" />
            <Tag v-if="look(node).kind === 'phantom' && !node.children?.length" v-tooltip.top="'Este conjunto no tiene componentes en su lista de materiales.'" value="Sin componentes" icon="pi pi-exclamation-triangle" severity="warn" />
          </div>
        </template>
      </Column>
    </TreeTable>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Tag from "primevue/tag";
import TreeTable from "primevue/treetable";
import { allKeys, treeLook, treeSummary, type BomTreeNode } from "@/services/Fabricacion/bomTree";

const props = defineProps<{ nodes: BomTreeNode[] }>();
const expandedKeys = defineModel<Record<string, boolean>>("expandedKeys", { default: () => ({}) });

/** Sangría por nivel, en rem: la usan el árbol y sus líneas guía. */
const INDENT = 1.75;
const look = treeLook;
const summary = computed(() => treeSummary(props.nodes));
const quantity = (value: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 6 }).format(Number(value) || 0);
const unit = (value: string) => (/^(unit\(s\)|units|unidad\(es\))$/i.test((value || "").trim()) ? "Ud." : value);
</script>

<style scoped>
.bom-tree-panel { --bom-guide: 1.4rem; margin-top: 1.5rem; padding: 1rem; border: 1px solid var(--p-content-border-color); border-radius: 12px; background: var(--p-content-background); }
.bom-tree-badge { display: grid; place-items: center; width: 2.35rem; height: 2.35rem; border-radius: 10px; color: var(--p-primary-contrast-color); background: var(--p-primary-color); }
.bom-tree-muted { color: var(--p-text-muted-color); }
.bom-tree :deep(td) { position: relative; }
.bom-tree :deep(.p-treetable-body-cell-content) { gap: 0.25rem; }
.bom-tree :deep(.bom-tree-right) { text-align: right; padding-right: 1.5rem; }
.bom-tree :deep(.bom-tree-right .p-treetable-body-cell-content), .bom-tree :deep(.bom-tree-right .p-treetable-column-header-content) { justify-content: flex-end; }
.bom-tree-guide { position: absolute; top: 0; bottom: 0; width: 2px; background: color-mix(in srgb, var(--p-primary-color) 45%, transparent); }
.bom-tree-item { display: inline-flex; align-items: center; gap: 0.65rem; min-width: 0; }
.bom-tree-text { display: flex; flex-direction: column; line-height: 1.3; }
.bom-tree-icon { display: grid; place-items: center; flex: 0 0 2rem; width: 2rem; height: 2rem; border-radius: 8px; color: var(--p-text-muted-color); background: color-mix(in srgb, var(--p-text-muted-color) 12%, transparent); }
.bom-tree-icon.is-phantom { color: var(--p-orange-600); background: transparent; border: 1.5px dashed var(--p-orange-400); }
.bom-tree-icon.is-made { color: var(--p-green-700); background: color-mix(in srgb, var(--p-green-500) 16%, transparent); }
.bom-tree-icon.is-assembly { color: var(--p-blue-600); background: color-mix(in srgb, var(--p-blue-500) 14%, transparent); }
</style>
