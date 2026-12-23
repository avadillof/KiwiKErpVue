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
      <Column header="Naturaleza" style="width: 19rem">
        <template #body="{ node }">
          <div class="flex align-items-center flex-wrap gap-1">
            <Tag :value="node.data.natureLabel" :severity="look(node).severity" />
            <Tag v-if="node.data.process" v-tooltip.top="node.data.process" value="Con ruta" icon="pi pi-cog" severity="success" />
            <Tag v-if="look(node).kind === 'phantom' && !node.children?.length" v-tooltip.top="'Este conjunto no tiene componentes en su lista de materiales.'" value="Sin componentes" icon="pi pi-exclamation-triangle" severity="warn" />
          </div>
        </template>
      </Column>
      <Column v-if="hasControl" header="Control de almacén" style="width: 25rem">
        <template #body="{ node }">
          <span v-if="!node.data.control" class="bom-tree-muted">{{ look(node).kind === "phantom" ? "No aplica" : "—" }}</span>
          <div v-else-if="editable" class="flex align-items-center flex-wrap gap-2">
            <Select :key="`c${reverts}`" :modelValue="node.data.control.tracking" :options="trackingOptions(node.data.control)" optionLabel="label" optionValue="value" optionDisabled="disabled" size="small" class="bom-tree-select" :loading="saving === node.data.productId" :disabled="saving !== null" :aria-label="`Control de almacén de ${node.data.code}`" @update:modelValue="(v: Tracking) => save(node, { tracking: v })">
              <template #option="{ option }"><span v-tooltip.left="option.disabled ? node.data.control.serialIssue : undefined">{{ option.label }}</span></template>
            </Select>
            <Select v-if="node.data.control.tracking === 'SERIAL'" :key="`e${reverts}`" v-tooltip.top="'Etiquetas de las series al fabricar'" :modelValue="node.data.control.serialLabelMode" :options="labelOptions" optionLabel="label" optionValue="value" size="small" class="bom-tree-select" :disabled="saving !== null" :aria-label="`Etiquetas de las series de ${node.data.code}`" @update:modelValue="(v: LabelMode) => save(node, { serialLabelMode: v })" />
          </div>
          <Tag v-else :value="trackingLabel(node.data.control)" :severity="node.data.control.tracking === 'NONE' ? 'secondary' : 'info'" />
        </template>
      </Column>
    </TreeTable>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Column from "primevue/column";
import Select from "primevue/select";
import Tag from "primevue/tag";
import TreeTable from "primevue/treetable";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { useAuthStore } from "@/stores/authStore";
import { backendUrl } from "@/services/backendUrl";
import { allKeys, trackingOf, treeLook, treeSummary, type BomTreeNode, type LabelMode, type ProductTracking, type Tracking } from "@/services/Fabricacion/bomTree";

const props = defineProps<{ nodes: BomTreeNode[]; editable?: boolean }>();
const emit = defineEmits<{ tracked: [productId: number, control: ProductTracking] }>();
const expandedKeys = defineModel<Record<string, boolean>>("expandedKeys", { default: () => ({}) });

/** Sangría por nivel, en rem: la usan el árbol y sus líneas guía. */
const INDENT = 1.75;
const look = treeLook;
const summary = computed(() => treeSummary(props.nodes));
const quantity = (value: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 6 }).format(Number(value) || 0);
const TRACKING: { value: Tracking; label: string }[] = [{ value: "NONE", label: "Sin control" }, { value: "SERIAL", label: "Por serie" }, { value: "LOT", label: "Por lotes" }];
const labelOptions: { value: LabelMode; label: string }[] = [{ value: "NO", label: "No imprimir" }, { value: "ASK", label: "Preguntar" }, { value: "ALWAYS", label: "Imprimir" }];
const trackingOptions = (c: ProductTracking) => TRACKING.map((o) => ({ ...o, disabled: o.value === "SERIAL" && !!c.serialIssue && c.tracking !== "SERIAL" }));
const trackingLabel = (c: ProductTracking) => TRACKING.find((o) => o.value === c.tracking)?.label;
const hasControl = computed(() => { const some = (items: BomTreeNode[]): boolean => items.some((n) => !!n.data.control || some(n.children ?? [])); return some(props.nodes); });

const auth = useAuthStore();
const confirm = useConfirm();
const toast = useToast();
const saving = ref<number | null>(null);
/** El Select conserva lo elegido aunque no se guarde: al fallar o pedir confirmación se vuelve a pintar con el valor real. */
const reverts = ref(0);
/** Se guarda al elegir. El Back aplica las reglas de la ficha y pide confirmación si el artículo ya tiene movimientos. */
async function save(node: BomTreeNode, change: { tracking?: Tracking; serialLabelMode?: LabelMode }, confirmed = false) {
  const productId = node.data.productId;
  if (!productId || saving.value !== null) return;
  saving.value = productId;
  try {
    const control = trackingOf((await axios.post(backendUrl(`/WebSaveProductTracking/${productId}`), { ...change, confirmed }, auth.portalRequestConfig())).data);
    if (control) emit("tracked", productId, control);
    toast.add({ severity: "success", summary: `${node.data.code} actualizado`, detail: control ? trackingLabel(control) : undefined, life: 2500 });
  } catch (e: any) {
    reverts.value++;
    const data = e?.response?.data;
    if (e?.response?.status === 409 && data?.needsConfirmation) {
      confirm.require({ header: "Cambiar control de almacén", message: data.message, icon: "pi pi-exclamation-triangle", rejectLabel: "Cancelar", acceptLabel: "Cambiar", accept: () => void save(node, change, true) });
    } else toast.add({ severity: "error", summary: `No se pudo cambiar ${node.data.code}`, detail: typeof data === "string" && data ? data : "Inténtalo de nuevo.", life: 6000 });
  } finally { saving.value = null; }
}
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
.bom-tree-select { width: 9.5rem; }
.bom-tree-guide { position: absolute; top: 0; bottom: 0; width: 2px; background: color-mix(in srgb, var(--p-primary-color) 45%, transparent); }
.bom-tree-item { display: inline-flex; align-items: center; gap: 0.65rem; min-width: 0; }
.bom-tree-text { display: flex; flex-direction: column; line-height: 1.3; }
.bom-tree-icon { display: grid; place-items: center; flex: 0 0 2rem; width: 2rem; height: 2rem; border-radius: 8px; color: var(--p-text-muted-color); background: color-mix(in srgb, var(--p-text-muted-color) 12%, transparent); }
.bom-tree-icon.is-phantom { color: var(--p-orange-600); background: transparent; border: 1.5px dashed var(--p-orange-400); }
.bom-tree-icon.is-made { color: var(--p-green-700); background: color-mix(in srgb, var(--p-green-500) 16%, transparent); }
.bom-tree-icon.is-assembly { color: var(--p-blue-600); background: color-mix(in srgb, var(--p-blue-500) 14%, transparent); }
</style>
