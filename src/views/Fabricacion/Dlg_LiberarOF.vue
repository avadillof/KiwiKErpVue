<template>
  <Dialog v-model:visible="visible" modal :header="`Liberar ${state?.orderCode ?? 'la OF'} al taller`" :style="{ width: 'min(760px, 96vw)' }" :draggable="false" class="kiwik-dialog">
    <div v-if="loading" class="lib-state" role="status"><i class="pi pi-spin pi-spinner"></i> Comprobando el material…</div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else-if="state">
      <Message :severity="verdict.severity" :closable="false" class="lib-verdict" :icon="verdict.icon">
        <strong>{{ verdict.title }}</strong>
        <span class="lib-text">{{ verdict.text }}</span>
      </Message>

      <DataTable :value="rows" size="small" stripedRows class="lib-table" dataKey="productId" aria-label="Material de la OF">
        <Column field="code" header="Componente" style="min-width: 10rem"><template #body="{ data }"><strong>{{ data.code }}</strong><small v-if="branchText(data.branches)" class="lib-branches">{{ branchText(data.branches) }}</small></template></Column>
        <Column header="Necesario" class="num"><template #body="{ data }">{{ q(data.needed) }}</template></Column>
        <Column header="Reservado" class="num"><template #body="{ data }">{{ q(data.reserved) }}</template></Column>
        <Column header="Libre ahora" class="num"><template #body="{ data }">{{ q(data.free) }}</template></Column>
        <Column header="Ya pedido" class="num"><template #body="{ data }">{{ n(data.onOrder) > 0 ? q(data.onOrder) : "–" }}</template></Column>
        <Column header="Falta" class="num"><template #body="{ data }"><span :class="{ 'lib-miss': n(data.missing) > 0 }">{{ q(data.missing) }}</span></template></Column>
        <Column header="Estado" style="width: 13rem">
          <template #body="{ data }">
            <Tag :value="data.label" :severity="data.severity" :icon="data.icon" />
            <small v-if="n(data.unidentified) > 0 && n(data.unidentified) < n(data.missing)" class="lib-curing">{{ q(data.unidentified) }} en Almacén · {{ identificationLabel(data.identification).toLowerCase() }}</small>
            <small v-if="data.curing" class="lib-curing"><i class="pi pi-hourglass" aria-hidden="true"></i> {{ data.curing }}</small>
            <small v-if="data.certificate" class="lib-curing"><i class="pi pi-lock" aria-hidden="true"></i> {{ data.certificate }}</small>
          </template>
        </Column>
      </DataTable>

      <small v-if="missingCount" class="lib-hint"><i class="pi pi-info-circle" aria-hidden="true"></i> Solo cuenta el material físico que hay en stock y libre. Una compra pedida y sin recibir o una OF hija sin terminar no cuentan todavía; «Ya pedido» es solo informativo. Lo que «Se fabrica» espera a su OF hija y no se compra; para lo que «Falta», mira «Cuándo pedir».</small>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" :disabled="!!acting" @click="visible = false" />
          <Button v-if="state && !state.released && state.canReserve && !state.canRelease" label="Reservar lo disponible" icon="pi pi-lock" severity="secondary" outlined :loading="acting === 'reserve'" :disabled="!!acting" @click="run('reserve')" />
          <Button v-if="state && state.canRelease && (!state.released || !!state.startBlock)" :label="state.released ? 'Reponer reservas' : 'Reservar y liberar'" icon="pi pi-send" :loading="acting === 'release'" :disabled="!!acting" @click="run('release')" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { formatQuantity, ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import type { ReleaseState } from "@/services/Fabricacion/releaseStage";
import { branchText } from "@/services/Fabricacion/bomBranches";
import { releaseVerdict, componentRows, identificationLabel } from "@/services/Fabricacion/releaseDialog";

const props = defineProps<{ modelValue: boolean; orderId: number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void; (e: "done", orderId: number): void }>();
const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const state = ref<ReleaseState | null>(null);
const loading = ref(false);
const error = ref("");
const acting = ref<"" | "reserve" | "release">("");

const n = (v: string | number | null | undefined) => Number(v) || 0;
const q = (v: string | number | null | undefined) => formatQuantity(v);
const rows = computed(() => (state.value ? componentRows(state.value.components) : []));
const missingCount = computed(() => rows.value.filter((r) => n(r.missing) > 0).length);
const verdict = computed(() => releaseVerdict(state.value));

async function load() {
  const id = props.orderId;
  if (!id) return;
  loading.value = true;
  error.value = "";
  state.value = null;
  try {
    state.value = await ordGet<ReleaseState>(`/WebGetManufacturingOrderRelease/${id}`);
  } catch (e) {
    error.value = ordMessage(e, "No se pudo consultar el material de la OF.");
  } finally {
    loading.value = false;
  }
}
watch(() => [props.modelValue, props.orderId] as const, ([open]) => { if (open) void load(); }, { immediate: true });

/** El Back decide: si no alcanza el material devuelve lo que falta y no cambia nada. Al terminar bien se cierra el diálogo. */
async function run(kind: "reserve" | "release") {
  const id = props.orderId;
  if (!id || acting.value) return;
  acting.value = kind;
  try {
    const result = await ordPost<ReleaseState & { message?: string }>(`/${kind === "reserve" ? "WebReserveManufacturingOrder" : "WebReleaseManufacturingOrder"}/${id}`);
    toast.add({ severity: "success", summary: kind === "reserve" ? "Material reservado" : "OF liberada", detail: result.message, life: 5000 });
    emit("done", id);
    visible.value = false;
  } catch (e) {
    toast.add({ severity: "warn", summary: kind === "reserve" ? "No se pudo reservar" : "No se puede liberar", detail: ordMessage(e), life: 15000 });
    await load();
  } finally {
    acting.value = "";
  }
}
</script>

<style scoped>
.lib-branches { display: block; white-space: pre-line; margin-top: 0.2rem; color: var(--p-text-muted-color, #64748b); }
.lib-curing { display: block; margin-top: 0.25rem; color: #764300; }
.lib-state { display: flex; align-items: center; gap: 0.6rem; padding: 1rem 0; color: #5a6a7e; }
.lib-verdict { margin-bottom: 0.9rem; }
.lib-verdict strong { display: block; }
.lib-text { display: block; margin-top: 0.15rem; font-size: 0.9rem; }
.lib-table :deep(.num) { text-align: right; white-space: nowrap; }
.lib-table :deep(th.num .p-datatable-column-header-content) { justify-content: flex-end; }
.lib-miss { color: #b3541c; font-weight: 700; }
.lib-hint { display: block; margin-top: 0.7rem; color: #5a6a7e; line-height: 1.4; }
</style>
