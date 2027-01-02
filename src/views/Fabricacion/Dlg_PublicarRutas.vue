<template>
  <Dialog v-model:visible="visible" modal :header="order ? `Rutas en borrador de ${order.orderCode}` : 'Rutas en borrador'" class="kiwik-dialog" :style="{ width: 'min(1040px, 97vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving">
    <div v-if="loading" class="grid" role="status" aria-label="Buscando rutas en borrador"><div v-for="i in 5" :key="i" class="col-12"><Skeleton height="2.4rem" /></div></div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }} <Button label="Reintentar" size="small" text @click="load" /></Message>
    <Message v-else-if="!rows.length" severity="success" :closable="false" icon="pi pi-check-circle">Esta orden no tiene rutas en borrador: ni la de su artículo ni las de los componentes que hay que fabricar.</Message>

    <template v-else>
      <Message v-if="saveError" severity="error" :closable="false" class="mb-2">{{ saveError }}</Message>
      <Message severity="warn" :closable="false" icon="pi pi-exclamation-triangle">
        <b>Publicar una ruta la da por buena para fabricar.</b> Mientras siga en borrador, el artículo de la orden no se puede confirmar y los componentes cuentan como material que falta, sin crear su OF.
      </Message>
      <p class="pr-lead">Despliega cada ruta para comprobar el orden y los tiempos: el sistema no puede saber si son correctos. Vienen marcadas las que no tienen avisos. Una ruta con alguna fase sin centro utilizable no se publica hasta corregirla.</p>
      <DataTable v-model:selection="selection" v-model:expandedRows="expanded" :value="rows" dataKey="revisionId" size="small" :paginator="rows.length > 8" :rows="8">
        <Column selectionMode="multiple" style="width: 3rem" />
        <Column expander style="width: 3rem" />
        <Column header="Proceso">
          <template #body="{ data }"><b>{{ data.processCode }}</b><small class="pr-sub">{{ data.products.join(", ") }}</small></template>
        </Column>
        <Column header="Fases" style="width: 5rem"><template #body="{ data }">{{ data.operations.length }}</template></Column>
        <Column header="Al publicar" style="width: 16rem">
          <template #body="{ data }">
            Revisión {{ data.revision }} vigente
            <small class="pr-sub"><template v-if="data.currentRevision">La {{ data.currentRevision }} queda obsoleta. </template>{{ data.productCount === 1 ? "La usa 1 artículo" : `La usan ${data.productCount} artículos` }}</small>
          </template>
        </Column>
        <Column header="Avisos" style="width: 16rem">
          <template #body="{ data }">
            <div class="pr-tags"><Tag v-for="w in data.warnings" :key="w" :value="w" :severity="data.blocked ? 'danger' : 'warn'" /><span v-if="!data.warnings.length" class="pr-muted">Ninguno</span></div>
          </template>
        </Column>
        <template #expansion="{ data }">
          <div class="pr-detail">
            <DataTable :value="data.operations" dataKey="id" size="small" scrollable scrollHeight="16rem">
              <Column field="sequence" header="Pos." style="width: 4rem" />
              <Column header="Fase"><template #body="{ data: o }"><b>{{ o.phaseCode }}</b> {{ o.phaseName }}</template></Column>
              <Column header="Espera a" style="width: 7rem"><template #body="{ data: o }">{{ o.after.length ? o.after.join(", ") : "—" }}</template></Column>
              <Column header="Preparación" style="width: 7rem"><template #body="{ data: o }">{{ minutes(o.setupMinutes) }}</template></Column>
              <Column header="Por unidad" style="width: 7rem"><template #body="{ data: o }"><Tag v-if="o.noTime" value="Sin tiempo" severity="warn" /><template v-else>{{ minutes(o.unitMinutes) }}</template></template></Column>
              <Column header="Centro" style="width: 13rem"><template #body="{ data: o }"><span :class="{ 'pr-bad': o.centerProblem }">{{ o.centerProblem ? capital(o.centerProblem) : o.centerName }}</span></template></Column>
            </DataTable>
            <p v-if="data.change" class="pr-change">{{ data.change }}</p>
          </div>
        </template>
      </DataTable>
      <Message v-if="!canPublish" severity="info" :closable="false" icon="pi pi-lock" class="mt-3">Puedes revisarlas, pero no tienes permiso para publicar rutas.</Message>
      <Message v-if="repeated" severity="error" :closable="false" class="mt-3">{{ repeated }} tiene dos borradores marcados y solo puede quedar uno vigente. Desmarca uno.</Message>
    </template>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <span v-if="rows.length" class="pr-count" aria-live="polite">{{ chosen.length }} de {{ rows.length }} marcadas<template v-if="withWarnings">, {{ withWarnings }} con avisos</template></span>
          <Button :label="rows.length ? 'Cancelar' : 'Cerrar'" severity="secondary" text :disabled="saving" @click="visible = false" />
          <Button v-if="rows.length" :label="chosen.length === 1 ? 'Publicar 1 ruta' : `Publicar ${chosen.length} rutas`" icon="pi pi-check" :loading="saving" :disabled="!canPublish || !chosen.length || !!repeated" @click="publish" />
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
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import { draftRows, preselected, publishPayload, repeatedProcess, type DraftRoute, type DraftRow, type OrderDraftRoutes } from "@/services/Fabricacion/routePublish";

/** Revisa y publica de una vez las rutas en borrador que necesita una OF: la de su artículo y las de los componentes que hay que fabricar. */
const props = defineProps<{ orderId: number | null }>();
const emit = defineEmits<{ (e: "published", count: number): void }>();
const visible = defineModel<boolean>("visible", { default: false });

const loading = ref(false);
const saving = ref(false);
const error = ref("");
const saveError = ref("");
const order = ref<OrderDraftRoutes | null>(null);
const rows = ref<DraftRow[]>([]);
const selection = ref<DraftRow[]>([]);
const expanded = ref<Record<string, boolean>>({});
const canPublish = computed(() => useSecurityStore().hasPermission(PERM.MANUFACTURING_PUBLISH));
const chosen = computed(() => selection.value.filter((r) => !r.blocked));
const withWarnings = computed(() => chosen.value.filter((r) => r.warnings.length).length);
const repeated = computed(() => repeatedProcess(chosen.value));

const minutes = (value: number) => (value ? `${value.toLocaleString("es-ES", { maximumFractionDigits: 2 })} min` : "—");
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

watch(visible, (open) => { if (open) void load(); });
async function load() {
  loading.value = true;
  error.value = "";
  saveError.value = "";
  order.value = null;
  rows.value = [];
  selection.value = [];
  expanded.value = {};
  try {
    const found = await ordGet<OrderDraftRoutes>(`/WebGetManufacturingOrderDraftRoutes/${props.orderId}`);
    order.value = found;
    if (found.routes.length) {
      const detail = await ordGet<{ routes: DraftRoute[] }>("/WebGetManufacturingDraftRoutes", { revisionIds: found.routes.map((r) => r.revisionId).join(",") });
      rows.value = draftRows(found, detail.routes);
      selection.value = preselected(rows.value);
    }
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}

async function publish() {
  if (saving.value) return;
  saving.value = true;
  saveError.value = "";
  try {
    const done = await ordPost<{ routes: unknown[] }>("/WebPublishManufacturingRoutes", publishPayload(chosen.value));
    visible.value = false;
    emit("published", done.routes.length);
  } catch (e) {
    saveError.value = ordMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.pr-lead { margin: 0.75rem 0; max-width: 80ch; color: var(--p-text-muted-color); }
.pr-sub { display: block; color: var(--p-text-muted-color); }
.pr-muted { color: var(--p-text-muted-color); }
.pr-tags { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.pr-detail { padding: 0 0 0.5rem 3rem; }
.pr-change { margin: 0.75rem 0 0; max-width: 90ch; white-space: pre-line; color: var(--p-text-muted-color); }
.pr-bad { color: var(--p-red-600); }
.pr-count { margin-right: auto; align-self: center; color: var(--p-text-muted-color); }
</style>
