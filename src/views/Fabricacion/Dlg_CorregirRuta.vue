<template>
  <Dialog v-model:visible="visible" modal header="Corregir la ruta" class="kiwik-dialog" :style="{ width: 'min(920px, 96vw)' }" :draggable="false">
    <div v-if="loading" class="cr-state"><i class="pi pi-spin pi-spinner"></i> Cargando la ruta…</div>
    <div v-else-if="error" class="cr-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>
    <template v-else-if="preview">
      <div class="cr-route">
        <div><span>Ruta</span><b>{{ preview.processCode }}</b><small>{{ preview.processDescription }}</small></div>
        <div><span>Revisión</span><b>{{ preview.revision }}</b><Tag :value="preview.status === 'ACTIVE' ? 'Vigente' : draft ? 'Borrador' : 'Obsoleta'" :severity="preview.status === 'ACTIVE' ? 'success' : 'warn'" /></div>
        <div><span>Se usa en</span><b>{{ preview.productCount }} artículo(s)</b></div>
      </div>

      <div class="cr-products">
        <Tag v-for="p in preview.products" :key="p.id" :value="p.code" severity="secondary" :title="p.description ?? ''" />
        <small v-if="preview.productCount > preview.products.length">… y {{ preview.productCount - preview.products.length }} más</small>
      </div>

      <div v-if="!preview.canFix" class="cr-warn"><i class="pi pi-info-circle"></i><span>{{ preview.status !== 'ACTIVE' && !draft ? 'La revisión de este artículo es obsoleta: no se puede corregir desde aquí.' : 'Todas las fases tienen ya un centro de trabajo utilizable.' }}</span></div>

      <DataTable :value="preview.operations" size="small" stripedRows class="cr-table">
        <Column field="sequence" header="Pos." style="width: 4rem" />
        <Column field="phase" header="Fase" />
        <Column header="Centro de trabajo" style="min-width: 300px">
          <template #body="{ data }">
            <Select v-if="data.problem" v-model="chosen[data.id]" :options="optionsFor(data)" optionLabel="label" optionValue="id" optionDisabled="disabled"
              placeholder="Elige un centro" class="w-full" size="small" filter :class="{ 'p-invalid': touched && !chosen[data.id] }" />
            <span v-else>{{ data.centerName }}</span>
          </template>
        </Column>
        <Column header="Estado" style="width: 14rem"><template #body="{ data }"><Tag v-if="data.problem" :value="data.problem" severity="danger" /><Tag v-else value="Correcta" severity="success" /></template></Column>
      </DataTable>

      <p v-if="draft" class="cr-note">★ marca los centros que el catálogo de fases admite para cada fase. Los centros se guardan en este mismo borrador, que sigue sin publicar. No cambia nada más.</p>
      <p v-else class="cr-note">★ marca los centros que el catálogo de fases admite para cada fase. Se creará la revisión {{ nextHint }} con los mismos tiempos, dependencias y datos que la actual, solo con los centros elegidos, y se publicará como vigente. La actual quedará obsoleta y los {{ preview.productCount }} artículo(s) de arriba pasarán a la nueva con sus tiempos propios. Las OF ya confirmadas no cambian: se actualizan después con «Actualizar a la revisión vigente».</p>
      <div v-if="preview.canFix && !allowed" class="cr-warn"><i class="pi pi-lock"></i><span>{{ draft ? "No tienes permiso para modificar rutas." : "No tienes permiso para publicar rutas, y corregir esta publica una revisión nueva." }}</span></div>
      <div v-if="saveError" class="cr-error"><i class="pi pi-exclamation-triangle"></i><span>{{ saveError }}</span></div>
    </template>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" severity="secondary" text @click="visible = false" />
          <Button :label="draft ? 'Guardar en el borrador' : 'Crear revisión y publicar'" icon="pi pi-check" :loading="saving" :disabled="!allowed || !preview || !preview.canFix" @click="apply" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Select from "primevue/select";
import Tag from "primevue/tag";
import { ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import type { RouteFixOperation, RouteFixPreview, RouteFixResult } from "@/services/Fabricacion/promiseApi";

/** Corrección guiada de la ruta de un artículo: asigna centro a las fases que no lo tienen y publica una revisión nueva. */
const props = defineProps<{ productId: number | null }>();
const emit = defineEmits<{ (e: "fixed", result: RouteFixResult): void }>();
const visible = defineModel<boolean>("visible", { default: false });

const loading = ref(false);
const saving = ref(false);
const error = ref("");
const saveError = ref("");
const touched = ref(false);
const preview = ref<RouteFixPreview | null>(null);
const chosen = ref<Record<number, number | null>>({});
const draft = computed(() => preview.value?.status === "DRAFT");
/** Corregir un borrador es editarlo; corregir una ruta vigente publica otra revisión. */
const allowed = computed(() => useSecurityStore().hasPermission(draft.value ? PERM.MANUFACTURING_PHASES : PERM.MANUFACTURING_PUBLISH));

/** Centros para una fase: primero los que el catálogo de fases admite para ella (marcados), luego el resto; sin máquinas, deshabilitados. */
function optionsFor(op: RouteFixOperation) {
  const allowed = new Set(op.allowedCenterIds ?? []);
  const all = (preview.value?.centers ?? []).map((c) => ({
    id: c.id,
    label: `${allowed.has(c.id) ? "★ " : ""}${c.name} · ${c.external ? "externo" : `${c.machines} máquina(s)`}`,
    disabled: !c.external && c.machines === 0,
    rank: allowed.has(c.id) ? 0 : 1,
  }));
  return all.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label));
}
const nextHint = computed(() => {
  const current = preview.value?.revision ?? "";
  return /^\d{1,18}$/.test(current) ? String(Number(current) + 1).padStart(current.length, "0") : `${current}.1`;
});

watch(visible, (open) => { if (open) void load(); });
async function load() {
  loading.value = true;
  error.value = "";
  saveError.value = "";
  touched.value = false;
  preview.value = null;
  chosen.value = {};
  try {
    if (props.productId == null) throw new Error("Falta el artículo.");
    const loaded = await ordGet<RouteFixPreview>("/WebGetManufacturingRouteFixPreview", { productId: props.productId });
    preview.value = loaded;
    // Si el catálogo de fases marca un centro preferido con máquinas, se propone ya elegido (se puede cambiar).
    for (const op of loaded.operations) {
      const preferred = loaded.centers.find((c) => c.id === op.preferredCenterId);
      if (op.problem && preferred && (preferred.external || preferred.machines > 0)) chosen.value[op.id] = preferred.id;
    }
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}

async function apply() {
  const p = preview.value;
  if (!p || saving.value) return;
  touched.value = true;
  const pending = p.operations.filter((o) => o.problem);
  if (pending.some((o) => !chosen.value[o.id])) return;
  saving.value = true;
  saveError.value = "";
  try {
    const centers: Record<string, number> = {};
    for (const o of pending) centers[String(o.id)] = chosen.value[o.id] as number;
    const result = await ordPost<RouteFixResult>("/WebFixManufacturingRoute", { productId: props.productId, revisionId: p.revisionId, centers });
    visible.value = false;
    emit("fixed", result);
  } catch (e) {
    saveError.value = ordMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.cr-state { display: flex; align-items: center; gap: 8px; padding: 1.2rem 0; color: #6b7280; }
.cr-error { display: flex; gap: 8px; align-items: flex-start; margin: 0.6rem 0; padding: 0.6rem 0.8rem; border-radius: 8px; background: #fdeeee; color: #a32a2a; }
.cr-warn { display: flex; gap: 8px; align-items: flex-start; margin: 0.6rem 0; padding: 0.6rem 0.8rem; border-radius: 8px; background: #fff7e6; color: #7a5a14; }
.cr-route { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 0.7rem; }
.cr-route > div { display: flex; flex-direction: column; gap: 2px; padding: 0.55rem 0.8rem; border: 1px solid #e5e7eb; border-radius: 10px; }
.cr-route span { font-size: 0.7rem; font-weight: 700; color: #6b7280; text-transform: uppercase; }
.cr-route small { color: #6b7280; }
.cr-products { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 0.7rem; }
.cr-table { margin-top: 0.3rem; }
.cr-note { margin: 0.8rem 0 0; font-size: 0.82rem; color: #4b5563; }
</style>
