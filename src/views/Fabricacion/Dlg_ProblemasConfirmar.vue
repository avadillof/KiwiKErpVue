<template>
  <Dialog v-model:visible="visible" modal :header="`No se puede confirmar ${info?.orderCode ?? 'la orden'}`" :style="{ width: 'min(760px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <template v-if="info">
      <Message severity="warn" :closable="false" class="pc-message">
        <b>La orden sigue en borrador.</b> {{ total === 1 ? "Una fase" : `${total} fases` }} de la ruta de
        <template v-if="info.groups.length === 1"><b>{{ info.groups[0].productCode }}</b></template>
        <template v-else>{{ info.groups.length }} artículos (<b>{{ info.groups.map((g) => g.productCode).join(", ") }}</b>)</template>
        no se {{ total === 1 ? "podría" : "podrían" }} planificar, y confirmar así dejaría trabajos huérfanos en el Secuenciador.
        <template v-if="info.groups.some((g) => g.productId !== info!.productId)"> Los componentes que hay que fabricar se confirman con la orden y también necesitan ruta utilizable.</template>
      </Message>
      <section v-for="g in info.groups" :key="g.productId" class="pc-group">
        <h4>
          <i class="pi pi-box"></i> {{ g.productCode }}
          <small class="pc-muted">· proceso {{ g.processCode }} rev. {{ g.revision }}</small>
          <Tag v-if="g.productId !== info.productId" value="Componente" severity="secondary" rounded />
        </h4>
        <DataTable :value="g.items" size="small" stripedRows class="pc-table" scrollable scrollHeight="240px">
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
      </section>
      <div class="pc-how">
        <i class="pi pi-lightbulb"></i>
        <p>
          <template v-if="hasKind('NO_CENTER')">Asigna un <b>centro de trabajo preferente</b> a cada fase en el proceso indicado. </template>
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
          <Button v-for="g in info?.groups ?? []" :key="g.productId" :label="`Abrir proceso ${g.processCode}`" icon="pi pi-sitemap" :severity="g === info?.groups[0] ? undefined : 'secondary'" :outlined="g !== info?.groups[0]" @click="openProcess(g)" />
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

export interface ConfirmProblemItem { sequence: number; phaseCode: string; phaseName: string; problem: string; kind: "NO_CENTER" | "INACTIVE_CENTER" | "NO_MACHINES"; centerName: string | null }
export interface ConfirmProblemGroup {
  productId: number;
  productCode: string;
  processId: number;
  processCode: string;
  revisionId: number;
  revision: string;
  items: ConfirmProblemItem[];
}
export interface ConfirmProblems {
  orderCode: string;
  productId: number;
  productCode: string;
  groups: ConfirmProblemGroup[];
}

const props = defineProps<{ modelValue: boolean; info: ConfirmProblems | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void }>();
const router = useRouter();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const kindLabel = (kind: string) => (kind === "NO_CENTER" ? "Sin centro de trabajo" : kind === "INACTIVE_CENTER" ? "Centro inactivo" : "Centro sin máquinas activas");
const hasKind = (kind: string) => !!props.info?.groups.some((g) => g.items.some((i) => i.kind === kind));
const total = computed(() => props.info?.groups.reduce((n, g) => n + g.items.length, 0) ?? 0);

function go(name: string) {
  visible.value = false;
  void router.push({ name });
}
function openProcess(group: ConfirmProblemGroup) {
  visible.value = false;
  void router.push({ name: "FabricacionProcesos", query: { abrir: String(group.processId), revision: String(group.revisionId) } });
}
</script>

<style scoped>
.pc-message { margin-bottom: 12px; }
.pc-group { margin-bottom: 12px; }
.pc-group h4 { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; font-size: 0.92rem; }
.pc-group h4 i { color: #7d9e0b; }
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
