<template>
  <Dialog v-model:visible="visible" modal :header="`No se puede confirmar ${info?.orderCode ?? 'la orden'}`" :style="{ width: 'min(760px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <template v-if="info">
      <Message severity="warn" :closable="false" class="pc-message">
        <b>La orden sigue en borrador.</b> {{ info.items.length === 1 ? "Una fase de la ruta" : `${info.items.length} fases de la ruta` }} de
        <b>{{ info.productCode }}</b> no se {{ info.items.length === 1 ? "podría" : "podrían" }} planificar, y confirmar así dejaría trabajos huérfanos en el Secuenciador.
      </Message>
      <DataTable :value="info.items" size="small" stripedRows class="pc-table" scrollable scrollHeight="300px">
        <Column header="Fase" style="min-width: 260px">
          <template #body="{ data }">
            <span class="pc-seq">{{ data.sequence }}</span>
            <b>{{ data.phaseCode }}</b>
            <small class="pc-muted"> · {{ data.phaseName }}</small>
          </template>
        </Column>
        <Column header="Qué pasa" style="width: 230px">
          <template #body="{ data }">
            <Tag :value="kindLabel(data.kind)" :severity="data.kind === 'NO_CENTER' ? 'danger' : 'warn'" rounded />
            <small v-if="data.centerName" class="pc-muted"> {{ data.centerName }}</small>
          </template>
        </Column>
      </DataTable>
      <div class="pc-how">
        <i class="pi pi-lightbulb"></i>
        <p>
          <template v-if="hasKind('NO_CENTER')">Asigna un <b>centro de trabajo preferente</b> a cada fase en el proceso <b>{{ info.processCode }}</b>. </template>
          <template v-if="hasKind('INACTIVE_CENTER')">Reactiva el centro o cambia el de la fase. </template>
          <template v-if="hasKind('NO_MACHINES')">Crea o reactiva al menos una máquina en el centro. </template>
          Si la revisión del proceso está vigente se abre en modo consulta: crea una revisión nueva, cámbiala y actívala. Después vuelve aquí y confirma de nuevo.
        </p>
      </div>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" @click="visible = false" />
          <Button v-if="info && hasKind('NO_MACHINES')" label="Ir a Máquinas" icon="pi pi-cog" severity="secondary" outlined @click="go('FabricacionMaquinas')" />
          <Button v-if="info && hasKind('INACTIVE_CENTER')" label="Ir a Centros de trabajo" icon="pi pi-building" severity="secondary" outlined @click="go('FabricacionCentrosTrabajo')" />
          <Button v-if="info?.processId" :label="`Abrir proceso ${info.processCode}`" icon="pi pi-sitemap" @click="openProcess" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";

export interface ConfirmProblems {
  orderCode: string;
  productId: number;
  productCode: string;
  processId?: number;
  processCode?: string;
  revisionId?: number;
  revision?: string;
  items: Array<{ sequence: number; phaseCode: string; phaseName: string; problem: string; kind: "NO_CENTER" | "INACTIVE_CENTER" | "NO_MACHINES"; centerName: string | null }>;
}

const props = defineProps<{ modelValue: boolean; info: ConfirmProblems | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void }>();
const router = useRouter();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const kindLabel = (kind: string) => (kind === "NO_CENTER" ? "Sin centro de trabajo" : kind === "INACTIVE_CENTER" ? "Centro inactivo" : "Centro sin máquinas activas");
const hasKind = (kind: string) => !!props.info?.items.some((i) => i.kind === kind);

function go(name: string) {
  visible.value = false;
  void router.push({ name });
}
function openProcess() {
  if (!props.info?.processId) return;
  visible.value = false;
  void router.push({ name: "FabricacionProcesos", query: { abrir: String(props.info.processId), revision: props.info.revisionId ? String(props.info.revisionId) : undefined } });
}
</script>

<style scoped>
.pc-message { margin-bottom: 12px; }
.pc-table { border: 1px solid #e5ecd0; border-radius: 9px; overflow: hidden; }
.pc-seq { display: inline-grid; min-width: 28px; height: 22px; margin-right: 8px; padding: 0 6px; place-items: center; border-radius: 11px; color: #fff; background: #648506; font-size: 0.74rem; font-weight: 800; }
.pc-muted { color: #8a93a2; }
.pc-how { display: flex; gap: 10px; align-items: flex-start; margin-top: 12px; padding: 11px 13px; border: 1px solid #e5ecd0; border-radius: 9px; background: #f9fbf4; }
.pc-how i { margin-top: 2px; color: #9cc10a; }
.pc-how p { margin: 0; font-size: 0.85rem; color: #4a5565; }
</style>
<style>
.kiwik-dialog .dialog-footer { width: 100%; }
.kiwik-dialog .dialog-footer > div:last-child { display: flex; justify-content: flex-end; gap: 8px; }
.kiwik-dialog .kiwik-separator { height: 1.5px; margin: 4px 0 12px; background: #9cc10a; }
</style>
