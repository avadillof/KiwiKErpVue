<template>
  <article class="phase" :class="{ 'no-time': !slots.length, selected }">
    <div class="pick">
      <Checkbox
        v-if="canAssign(row)"
        :modelValue="selected"
        :aria-label="`Seleccionar ${row.code} · ${row.operation || row.orderCode}`"
        binary
        @update:modelValue="emit('toggle')"
      />
      <i v-else class="pi pi-lock" title="Esta fase ya no admite cambios de planificación"></i>
    </div>

    <div v-if="slots.length" class="hours">
      <span class="caption">Horario de la OT</span>
      <div v-for="slot in slots" :key="slot.date" class="shift">
        <time v-if="week" :datetime="slot.date">{{ slot.label }}</time>
        <strong>{{ slot.time }}</strong>
      </div>
    </div>

    <div class="identity">
      <strong>{{ row.operation || "Fase sin nombre" }}</strong>
      <div class="references">
        <b>{{ row.code }}</b>
        <span>{{ row.orderCode }}</span>
        <span v-if="row.productCode">{{ row.productCode }}</span>
      </div>
    </div>

    <div class="equipment">
      <span class="caption">Máquina</span>
      <span>{{ row.resource || machineName(row.pinnedMachineId) }}</span>
      <span v-if="!slots.length || row.operatorIds.length > 1" class="crew">
        <i class="pi pi-users" aria-hidden="true"></i> {{ crew || "Sin operario asignado" }}
      </span>
    </div>

    <div class="state">
      <Tag v-if="published && !changed" icon="pi pi-check-circle" severity="success" value="Publicada" />
      <Tag v-else-if="changed && !executing" icon="pi pi-pencil" severity="warn" value="Modificada" />
      <Tag v-else-if="!executing && (row.pinnedMachineId || row.crewFixed)" icon="pi pi-lock" severity="secondary" value="Fijada manualmente" />
      <Tag v-else-if="!executing && slots.length" icon="pi pi-calendar" severity="info" value="Propuesta" />
      <span v-if="!row.materialBlock || row.status !== 'READY'" class="execution" :class="row.status">
        OT {{ WORK_ORDER_STATUS_LABELS[row.status]?.toLowerCase() || row.status }}
      </span>
    </div>

    <div class="action">
      <Button
        v-if="canAssign(row)"
        :label="actionLabel"
        :aria-label="`${actionLabel} máquina y operarios de ${row.code}`"
        icon="pi pi-user-edit"
        severity="secondary"
        outlined
        size="small"
        @click="emit('review')"
      />
    </div>

    <div v-if="row.issue || row.materialBlock || published || !slots.length" class="notes">
      <div v-if="row.issue || !slots.length" class="reason">
        <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
        <span>{{ issue || "El plan aún no ha calculado un horario para esta fase." }}</span>
      </div>
      <div v-if="row.materialBlock" class="reason material">
        <i class="pi pi-box" aria-hidden="true"></i>
        <span><b>Provisional · pendiente de material</b> — {{ row.materialBlock }}</span>
      </div>
      <div v-if="published" class="snapshot">
        <span><b>Previsto</b> {{ plannedCrew || "Sin operario" }} · {{ machineName(row.publishedMachineId) }}</span>
        <span v-if="changed && executing"><b>Ejecutado</b> {{ crew || "Sin operario" }} · {{ row.resource || machineName(row.machineId) }}</span>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Tag from "primevue/tag";
import { WORK_ORDER_STATUS_LABELS, type PlanRow } from "@/services/Fabricacion/ordersApi";
import { canAssign, type AgendaSlot } from "@/services/Fabricacion/operatorAgenda";

const props = defineProps<{
  row: PlanRow;
  slots: AgendaSlot[];
  week?: boolean;
  names: Map<number, string>;
  machines: Map<number, string>;
  selected: boolean;
}>();
const emit = defineEmits<{ toggle: []; review: [] }>();

const machineName = (id: number | null) => id == null ? "Sin máquina" : props.machines.get(id) || `Máquina ${id}`;
const crewNames = (ids: number[]) => ids.map((id) => props.names.get(id) || `Operario ${id}`).join(", ");
const crew = computed(() => crewNames(props.row.operatorIds));
const plannedCrew = computed(() => crewNames(props.row.publishedEmployeeIds ?? []));
const published = computed(() => props.row.publishedEmployeeIds != null);
const actionLabel = computed(() => published.value || props.row.crewFixed || props.row.pinnedMachineId ? "Revisar" : "Asignar");
const executing = computed(() => ["IN_PROGRESS", "PAUSED", "DONE"].includes(props.row.status));
const changed = computed(() => {
  const row = props.row;
  const planned = row.publishedEmployeeIds;
  if (!planned) return false;
  const machine = executing.value ? row.machineId : row.pinnedMachineId;
  return row.publishedMachineId !== machine || planned.length !== row.operatorIds.length
    || planned.some((id) => !row.operatorIds.includes(id));
});

// Las dependencias ya se identifican en «Sin horario». Deja visible la OT que bloquea y su causa completa.
const issue = computed(() => props.row.issueInherited
  ? props.row.issue?.replace(/^No se puede planificar porque antes hay una fase sin resolver\.\s*/, "")
  : props.row.issue);
</script>

<style scoped>
.phase {
  display: grid;
  grid-template-columns: 1.65rem minmax(9rem, .85fr) minmax(13rem, 1.8fr) minmax(9rem, 1.2fr) minmax(8rem, .9fr) 7.6rem;
  grid-template-areas: "pick hours identity equipment state action" ". notes notes notes notes notes";
  align-items: center;
  column-gap: 1rem;
  padding: .85rem 1rem;
  color: #23354a;
  border-top: 1px solid #e4e9ec;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.no-time {
  grid-template-columns: 1.65rem minmax(14rem, 1.2fr) minmax(10rem, 1fr) minmax(15rem, 1.6fr) minmax(8rem, .75fr) 7.6rem;
  grid-template-areas: "pick identity equipment notes state action";
}
.phase:hover { background: #f8fafc; }
.phase.selected { background: #f5fae7; box-shadow: inset 4px 0 #91b10b; }
.pick { grid-area: pick; display: grid; place-items: center; color: #64748b; }
.hours { grid-area: hours; font-variant-numeric: tabular-nums; }
.caption { display: block; color: #546478; font-size: .86rem; margin-bottom: .12rem; }
.shift { display: flex; flex-wrap: wrap; column-gap: .5rem; }
.shift + .shift { margin-top: .25rem; }
.shift time { color: #305f87; font-weight: 600; }
.identity { grid-area: identity; }
.identity > strong { color: #182b41; font-size: 1.06rem; }
.references, .snapshot { display: flex; flex-wrap: wrap; gap: .1rem .7rem; color: #526379; font-size: .91rem; }
.references { margin-top: .2rem; }
.references b { color: #36506b; }
.equipment { grid-area: equipment; }
.crew { display: block; color: #40546d; font-size: .91rem; margin-top: .22rem; }
.crew i { font-size: .88rem; }
.state { grid-area: state; display: flex; flex-direction: column; align-items: flex-start; gap: .2rem; }
.state :deep(.p-tag) { font-size: .86rem; }
.execution { font-size: .92rem; color: #506074; }
.IN_PROGRESS, .READY, .PAUSED { font-weight: 700; }
.IN_PROGRESS { color: #14539a; }
.READY { color: #266434; }
.PAUSED { color: #92500c; }
.action { grid-area: action; justify-self: end; }
.action :deep(button) { color: #384d0a !important; background: #fff; border-color: #b7c98a; min-height: 2.45rem; }
.action :deep(button:hover) { background: #eef6d6; border-color: #8ca61b; }
.notes { grid-area: notes; display: grid; gap: .35rem; margin-top: .5rem; font-size: .93rem; }
.no-time .notes { margin-top: 0; }
.reason { display: flex; align-items: baseline; gap: .55rem; color: #83470b; }
.reason i { font-size: .9rem; }
.material { color: #89410b; }
.snapshot b { color: #36566d; margin-right: .25rem; }

@container agenda (max-width: 72rem) {
  .phase, .no-time {
    grid-template-columns: 1.5rem minmax(0, 1.45fr) minmax(0, 1fr) 9rem 7rem;
    grid-template-areas: "pick identity equipment state action" ". hours equipment state action" ". notes notes notes notes";
    gap: .35rem .7rem;
  }
  .hours, .hours .shift { display: flex; flex-wrap: wrap; gap: .2rem .55rem; align-items: baseline; }
  .hours .caption { margin: 0; }
  .notes { margin: 0; }
}
@container agenda (max-width: 48rem) {
  .phase, .no-time {
    grid-template-columns: 1.4rem minmax(0, 1fr) auto;
    grid-template-areas: "pick identity action" ". hours hours" ". equipment equipment" ". state state" ". notes notes";
    padding: .8rem;
  }
  .state { flex-flow: row wrap; gap: .5rem; align-items: center; }
  .equipment .caption { display: inline; margin-right: .4rem; }
}
@container agenda (max-width: 29rem) {
  .phase, .no-time {
    grid-template-columns: 1.4rem minmax(0, 1fr);
    grid-template-areas: "pick identity" ". hours" ". equipment" ". state" ". notes" ". action";
  }
  .action { justify-self: start; }
}
</style>
