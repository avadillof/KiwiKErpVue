<template>
  <Dialog v-model:visible="visible" modal maximizable :style="{ width: 'min(1100px, 96vw)', height: '80vh' }" class="kiwik-dialog" :header="`Productos del proceso · ${process.code || ''}`">
    <div class="process-products flex flex-column gap-3">
      <Message severity="info" variant="simple" icon="pi pi-info-circle">
        {{ process.description }}. Productos que tienen asignada alguna revisión de este proceso (se asignan desde la ficha del producto).
      </Message>
      <GenericDataTable
        v-if="visible && process.pkid"
        :key="process.pkid"
        endpoint="WebGetManufacturingProcessProducts"
        dataKey="key"
        :params="{ processId: process.pkid }"
        :requestConfig="() => auth.portalRequestConfig()"
        :showPaginator="true"
        :filterable="true"
        :showActions="false"
        :pageSize="10"
        :pageSizeOptions="[10, 25, 50]"
        @load-error="loadError"
      >
        <Column field="code" sortField="code" header="Código" sortable style="min-width: 150px">
          <template #body="{ data }"><b>{{ data.code }}</b></template>
        </Column>
        <Column field="description" sortField="description" header="Descripción" sortable style="min-width: 260px">
          <template #body="{ data }">{{ data.description }}<Tag v-if="!data.productActive" value="Inactivo" severity="secondary" rounded class="ml-2" /></template>
        </Column>
        <Column field="revision" sortField="revision" header="Revisión" sortable style="width: 110px" />
        <Column header="Estado revisión" style="width: 140px">
          <template #body="{ data }"><Tag :value="statusLabel(data.revisionStatus)" :severity="statusSeverity(data.revisionStatus)" rounded /></template>
        </Column>
        <Column field="preferred" sortField="preferred" header="Preferente" sortable style="width: 110px">
          <template #body="{ data }"><i v-if="data.preferred" class="pi pi-star-fill preferred-star" title="Revisión preferente del producto"></i><span v-else>—</span></template>
        </Column>
        <Column header="Vigencia" style="min-width: 190px">
          <template #body="{ data }">{{ validity(data.validFrom, data.validTo) }}</template>
        </Column>
      </GenericDataTable>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator dialog-footer-separator"></div>
        <div class="dialog-actions"><Button label="Cerrar" severity="secondary" text @click="visible = false" /></div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useToast } from "primevue/usetoast";
import { useAuthStore } from "@/stores/authStore";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";

/** Consulta de los productos asignados a un proceso de fabricación (solo lectura). */
const auth = useAuthStore();
const toast = useToast();
const visible = ref(false);
const process = ref<any>({});
const open = (selected: any) => { process.value = { pkid: selected?.pkid, code: selected?.code, description: selected?.description }; visible.value = true; };
const statusLabel = (value: string) => (({ DRAFT: "Borrador", ACTIVE: "Vigente", OBSOLETE: "Obsoleta" }) as any)[value] || value || "—";
const statusSeverity = (value: string) => (({ ACTIVE: "success", DRAFT: "warn", OBSOLETE: "secondary" }) as any)[value] || "secondary";
const day = (value?: string | null) => (value ? value.split("-").reverse().join("/") : "");
const validity = (from?: string | null, to?: string | null) => (!from && !to ? "Sin límite" : `${from ? `Desde ${day(from)}` : ""}${from && to ? " " : ""}${to ? `hasta ${day(to)}` : ""}`);
const loadError = () => toast.add({ severity: "error", summary: "No se pudieron cargar los productos del proceso", life: 4000 });
defineExpose({ open });
</script>

<style scoped>
.preferred-star { color: #c99a06; }
.dialog-footer { width: 100%; }
.dialog-footer-separator { width: 100%; min-height: 1px; margin: 0 0 0.75rem; border-top: 1px solid var(--surface-300); }
.dialog-actions { display: flex; justify-content: flex-end; gap: 0.5rem; width: 100%; }
</style>
