<template>
  <GenericDataTable
    class="agenda-table"
    :localRows="items"
    :selection="picked"
    :showPaginator="true"
    :pageSize="5"
    :pageSizeOptions="[5, 10, 25, 50]"
  >
    <Column columnKey="pick" style="width: 3rem">
      <template #header><span class="sr-only">Seleccionar fase</span></template>
      <template #body="{ data }">
        <div class="pick" :class="{ checked: selected.has(data.row.pkid) }">
          <Checkbox
            v-if="canAssign(data.row)"
            :modelValue="selected.has(data.row.pkid)"
            :aria-label="`Seleccionar ${data.row.code} · ${data.operation}`"
            binary
            @update:modelValue="emit('toggle', data.row.pkid)"
          />
          <i v-else class="pi pi-lock" title="Esta fase ya no admite cambios de planificación"></i>
        </div>
      </template>
    </Column>

    <Column v-if="!unscheduled" field="start" header="Horario previsto" sortable style="width: 17%; min-width: 12rem">
      <template #body="{ data }">
        <div v-for="slot in data.slots" :key="slot.date" class="shift">
          <time v-if="week" :datetime="slot.date">{{ slot.label }}</time>
          <strong>{{ slot.time }}</strong>
        </div>
        <small v-if="data.row.reservedDay" class="reserved-day">
          Desde el día reservado · {{ formatDay(data.row.reservedDay) }}
        </small>
      </template>
    </Column>

    <Column field="operation" header="Fase · OT / OF" sortable style="min-width: 15rem">
      <template #body="{ data }">
        <strong class="operation">{{ data.operation }}</strong>
        <div class="references">
          <b>{{ data.row.code }}</b>
          <span>{{ data.row.orderCode }}</span>
          <span v-if="data.row.productCode">{{ data.row.productCode }}</span>
        </div>
        <DistintivosFase :phase="data.row" />
        <div v-if="!unscheduled && data.issue" class="reason">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ data.issue }}
        </div>
        <div v-if="data.row.materialBlock" class="reason">
          <i class="pi pi-box" aria-hidden="true"></i>
          <span><b>Provisional · pendiente de material</b> — {{ data.row.materialBlock }}</span>
        </div>
        <small v-if="unscheduled && data.row.reservedDay" class="reserved-day">
          Desde el día reservado · {{ formatDay(data.row.reservedDay) }}
        </small>
        <details v-if="data.predecessors.length" class="phase-links">
          <summary>Depende de {{ data.predecessors.length }} {{ data.predecessors.length === 1 ? "fase" : "fases" }}</summary>
          <ul>
            <li v-for="phase in data.predecessors" :key="phase.pkid">
              <b>{{ phase.operation ?? phase.code }}</b> · {{ phase.orderCode }} · {{ phase.code }}
              <small v-if="phase.readyAt || phase.end">Lista el {{ formatDateTime(phase.readyAt || phase.end) }}</small>
              <small v-else>Sin fin previsto</small>
            </li>
          </ul>
        </details>
      </template>
    </Column>

    <Column field="machine" header="Máquina y equipo" sortable style="width: 26%; min-width: 13rem">
      <template #body="{ data }">
        <span>{{ data.machine }}</span>
        <div v-if="data.published" class="crew">
          <b>Previsto</b> {{ data.plannedCrew || "Sin operario" }}
          <span v-if="data.changed"> · {{ data.plannedMachine }}</span>
        </div>
        <div v-if="data.changed" class="crew">
          <b>{{ data.executing ? "Ejecutado" : "Actual" }}</b> {{ data.crew || "Sin operario" }}
        </div>
        <div v-else-if="!data.published && (unscheduled || data.row.operatorIds.length > 1)" class="crew">
          <i class="pi pi-users" aria-hidden="true"></i> {{ data.crew || "Sin operario asignado" }}
        </div>
      </template>
    </Column>

    <Column v-if="unscheduled" field="issue" header="Motivo del bloqueo" sortable style="width: 30%; min-width: 16rem">
      <template #body="{ data }">
        <div class="reason">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          <span>{{ data.issue || "El plan aún no ha calculado un horario para esta fase." }}</span>
        </div>
      </template>
    </Column>

    <Column field="state" header="Estado" sortable style="width: 14%; min-width: 10rem">
      <template #body="{ data }">
        <div class="state">
          <Tag v-if="data.assignment" v-bind="data.assignment" />
          <span v-if="data.status" class="execution" :class="data.row.status">OT {{ data.status }}</span>
        </div>
      </template>
    </Column>

    <Column columnKey="actions" header="Acciones" style="width: 9rem; min-width: 9rem">
      <template #body="{ data }">
        <Button
          v-if="canAssign(data.row)"
          :label="data.action"
          :aria-label="`${data.action} máquina y operarios de ${data.row.code}`"
          icon="pi pi-user-edit"
          class="assign"
          severity="secondary"
          outlined
          size="small"
          @click.stop="emit('review', data.row.pkid)"
        />
      </template>
    </Column>
  </GenericDataTable>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "primevue/button";
import DistintivosFase from "./Pn_DistintivosFase.vue";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { WORK_ORDER_STATUS_LABELS, type PlanRow } from "@/services/Fabricacion/ordersApi";
import type { PhaseDependencies } from "@/services/Fabricacion/planDependencies";
import { canAssign, type AgendaEntry } from "@/services/Fabricacion/operatorAgenda";

const props = defineProps<{
  entries: AgendaEntry[];
  week?: boolean;
  unscheduled?: boolean;
  names: Map<number, string>;
  machines: Map<number, string>;
  dependencies: Map<number, PhaseDependencies<PlanRow>>;
  selected: Set<number>;
}>();
const emit = defineEmits<{ toggle: [id: number]; review: [id: number] }>();

const machineName = (id: number | null) => id == null ? "Sin máquina" : props.machines.get(id) || `Máquina ${id}`;
const crewNames = (ids: number[]) => ids.map((id) => props.names.get(id) || `Operario ${id}`).join(", ");
const formatDay = (day: string) => day.slice(0, 10).split("-").reverse().join("/");
const formatDateTime = (value: string) => `${formatDay(value)} a las ${value.slice(11, 16)}`;

function assignmentTag(published: boolean, changed: boolean, executing: boolean, fixed: boolean) {
  if (published && !changed) return { value: "Publicada", icon: "pi pi-check-circle", severity: "success" };
  if (executing) return null;
  if (changed) return { value: "Modificada", icon: "pi pi-pencil", severity: "warn" };
  if (fixed) return { value: "Fijada manualmente", icon: "pi pi-lock", severity: "secondary" };
  return props.unscheduled ? null : { value: "Propuesta", icon: "pi pi-calendar", severity: "info" };
}

// La selección se mantiene fuera de las filas para que marcar una OT no reinicie la página del operario.
const items = computed(() => props.entries.map(({ row, slots }) => {
  const planned = row.publishedEmployeeIds;
  const published = planned != null;
  const executing = ["IN_PROGRESS", "PAUSED", "DONE"].includes(row.status);
  const fixed = !!row.pinnedMachineId || row.crewFixed;
  const changed = published && (
    row.publishedMachineId !== (executing ? row.machineId : row.pinnedMachineId)
    || planned.length !== row.operatorIds.length
    || planned.some((id) => !row.operatorIds.includes(id))
  );
  const assignment = assignmentTag(published, changed, executing, fixed);
  const status = row.materialBlock && row.status === "READY"
    ? ""
    : WORK_ORDER_STATUS_LABELS[row.status]?.toLowerCase() || row.status;
  return {
    row,
    slots,
    predecessors: props.dependencies.get(row.pkid)?.previous ?? [],
    start: slots.length ? `${slots[0].date}T${slots[0].time}` : "",
    operation: row.operation || "Fase sin nombre",
    machine: row.resource || machineName(row.pinnedMachineId ?? row.machineId),
    crew: crewNames(row.operatorIds),
    state: [assignment?.value, status].filter(Boolean).join(" "),
    assignment,
    status,
    issue: row.issueInherited
      ? row.issue?.replace(/^No se puede planificar porque antes hay una fase sin resolver\.\s*/, "")
      : row.issue,
    plannedCrew: crewNames(planned ?? []),
    plannedMachine: machineName(row.publishedMachineId),
    published,
    executing,
    changed,
    action: published || fixed ? "Revisar" : "Asignar",
  };
}));
const picked = computed(() => items.value.filter(({ row }) => props.selected.has(row.pkid)));
</script>

<style scoped>
/* Las tablas de cada persona crecen con la página activa y el desplazamiento queda dentro de la tabla. */
.agenda-table.table-container {
  height: auto;
  min-width: 0;
  border: 0;
  border-radius: 0 0 .8rem .8rem;
}
.agenda-table :deep(.datatable-wrapper),
.agenda-table :deep(.p-datatable) {
  flex: 0 0 auto;
  min-width: 0;
  height: auto;
}
.agenda-table :deep(.p-datatable-table-container) { overflow: auto; }
.agenda-table :deep(.p-datatable-thead > tr > th) { color: #334609 !important; }
.agenda-table :deep(.p-datatable-tbody > tr) { cursor: default; }
.agenda-table :deep(.p-datatable-tbody > tr:has(.pick.checked) > td) { background: #f5fae7; }
.agenda-table :deep(.p-datatable-tbody > tr > td) {
  color: #23354a;
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.4;
  padding: .7rem .75rem;
}
.agenda-table :deep(.p-paginator) { flex-wrap: wrap; gap: .4rem; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.pick { display: grid; place-items: center; color: #64748b; }
.shift { display: flex; flex-wrap: wrap; column-gap: .5rem; font-variant-numeric: tabular-nums; }
.shift + .shift { margin-top: .25rem; }
.shift time { color: #305f87; font-weight: 600; }
.reserved-day { display: block; margin-top: .25rem; color: #526379; }
.phase-links { margin-top: .35rem; color: #40571a; font-size: .88rem; }
.phase-links summary { cursor: pointer; font-weight: 600; }
.phase-links ul { margin: .25rem 0; padding-left: 1.2rem; }
.phase-links small { display: block; color: #526379; }
.operation { color: #182b41; font-size: 1.06rem; }
.references { display: flex; flex-wrap: wrap; gap: .1rem .7rem; color: #526379; font-size: .91rem; margin-top: .2rem; }
.references b { color: #36506b; }
.crew { color: #40546d; font-size: .91rem; margin-top: .22rem; }
.crew b { margin-right: .25rem; }
.crew i { font-size: .88rem; }
.state { display: flex; flex-direction: column; align-items: flex-start; gap: .2rem; }
.state :deep(.p-tag) { font-size: .86rem; }
.execution { font-size: .92rem; color: #506074; }
.IN_PROGRESS, .READY, .PAUSED { font-weight: 700; }
.IN_PROGRESS { color: #14539a; }
.READY { color: #266434; }
.PAUSED { color: #92500c; }
.assign { color: #384d0a !important; background: #fff; border-color: #b7c98a; min-height: 2.45rem; }
.assign:hover { background: #eef6d6; border-color: #8ca61b; }
.reason { display: flex; align-items: baseline; gap: .5rem; color: #83470b; font-size: .93rem; }
.references + .reason, .reason + .reason { margin-top: .35rem; }
.reason i { font-size: .9rem; }
</style>
