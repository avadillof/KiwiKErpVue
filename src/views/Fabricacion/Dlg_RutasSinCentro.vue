<template>
  <Dialog v-model:visible="visible" modal maximizable :style="{ width: 'min(1240px, 97vw)', height: '84vh' }" class="kiwik-dialog" header="Rutas en uso sin centro válido">
    <div class="flex flex-column gap-3">
      <Message :severity="found && !found.routes ? 'success' : 'info'" :closable="false" :icon="found && !found.routes ? 'pi pi-check-circle' : 'pi pi-info-circle'">
        <template v-if="found && !found.routes">Todas las rutas en uso tienen un centro válido en cada fase.</template>
        <template v-else><template v-if="found"><b>{{ found.routes === 1 ? "1 ruta" : `${found.routes} rutas` }}</b> con {{ found.operations === 1 ? "1 fase" : `${found.operations} fases` }} por revisar. </template>Es solo una consulta: siguen vigentes y no se cambia nada. Las órdenes ya confirmadas conservan su copia de la ruta. Una orden en borrador no se podrá confirmar hasta poner el centro.</template>
      </Message>
      <GenericDataTable v-if="visible" ref="table" endpoint="WebGetManufacturingRoutesWithoutCenter" dataKey="key" :requestConfig="() => auth.portalRequestConfig()" showPaginator filterable :showActions="false" :pageSize="25" :pageSizeOptions="[25, 50, 100]" @load-error="failed">
        <template #headerActions>
          <Button icon="pi pi-file-excel" text rounded title="Exportar Excel" aria-label="Exportar Excel" @click="table?.exportToExcel?.()" />
        </template>
        <Column field="processCode" header="Proceso" style="min-width: 15rem"><template #body="{ data }"><button type="button" class="rc-link" :title="`Abrir ${data.processCode}`" @click="go(data)">{{ data.processCode }}</button><small class="rc-sub">{{ data.processDescription }}</small></template></Column>
        <Column field="revision" header="Revisión" style="width: 8.5rem"><template #body="{ data }">{{ data.revision }}<small class="rc-sub">{{ data.status === "ACTIVE" ? "Vigente" : "Obsoleta, en uso" }}{{ data.processActive ? "" : ", proceso inactivo" }}</small></template></Column>
        <Column field="phase" header="Fase" style="min-width: 13rem"><template #body="{ data }"><b>{{ data.sequence }}</b> {{ data.phase }} <Tag v-if="data.optional" value="Opcional" severity="secondary" /></template></Column>
        <Column field="problem" header="Qué le pasa" style="min-width: 14rem"><template #body="{ data }"><Tag :value="data.problem.charAt(0).toUpperCase() + data.problem.slice(1)" severity="warn" /><small v-if="data.centerName" class="rc-sub">{{ data.centerName }}</small></template></Column>
        <Column field="products" header="Artículos" style="width: 7rem" />
        <Column field="draftOrders" header="OF en borrador" style="width: 9rem" />
      </GenericDataTable>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div><Button label="Cerrar" severity="secondary" text @click="visible = false" /></div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";

/** Las rutas que ya estaban en uso y hoy no se podrían publicar. Solo informa: corregirlas lo decide una persona, abriendo el proceso. */
const emit = defineEmits<{ (e: "open", process: { pkid: number }): void }>();
const auth = useAuthStore();
const toast = useToast();
const visible = ref(false);
const table = ref<any>(null);
const found = ref<{ routes: number; operations: number } | null>(null);
/** Cuántas hay en total, sin el filtro de la tabla. */
async function count() {
  found.value = null;
  try {
    const { data } = await axios.get(backendUrl("/WebGetManufacturingRoutesWithoutCenter"), { ...auth.portalRequestConfig(), params: { size: 1 } });
    found.value = { routes: data.routes, operations: data.operations };
  } catch { /* la tabla ya avisa */ }
}
const failed = () => toast.add({ severity: "error", summary: "Rutas sin centro válido", detail: "No se ha podido leer el informe. Vuelve a intentarlo.", life: 5000 });
function go(row: any) {
  visible.value = false;
  emit("open", { pkid: row.processId });
}
defineExpose({ open: () => { visible.value = true; void count(); } });
</script>

<style scoped>
.rc-sub { display: block; color: var(--p-text-muted-color); }
.rc-link { padding: 0; border: 0; background: none; color: var(--p-primary-700); font: inherit; font-weight: 600; text-align: left; text-decoration: underline; cursor: pointer; }
</style>
