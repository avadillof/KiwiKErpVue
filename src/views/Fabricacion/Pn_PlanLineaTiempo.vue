<template>
  <section class="timeline" aria-label="Plan en línea de tiempo">
    <div class="tools">
      <div class="toolbar-field">
        <span class="tool-label">Fecha y periodo</span>
        <div class="date-nav">
          <Button icon="pi pi-chevron-left" text rounded size="small" severity="secondary" :aria-label="period === 'week' ? 'Semana anterior' : 'Día anterior'" @click="shift(-1)" />
          <DatePicker v-model="picked" dateFormat="dd/mm/yy" showIcon iconDisplay="input" class="picker" aria-label="Elegir día" />
          <Button icon="pi pi-chevron-right" text rounded size="small" severity="secondary" :aria-label="period === 'week' ? 'Semana siguiente' : 'Día siguiente'" @click="shift(1)" />
          <Button label="Hoy" text size="small" severity="secondary" :disabled="date === today" @click="date = today" />
          <SelectButton v-model="period" :options="periodOptions" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Periodo" />
        </div>
      </div>
      <div class="toolbar-field">
        <span class="tool-label">Agrupar por</span>
        <SelectButton v-model="groupBy" :options="groupOptions" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Agrupar por">
          <template #option="{ option }"><i :class="option.icon" aria-hidden="true"></i><span>{{ option.label }}</span></template>
        </SelectButton>
      </div>
      <div class="toolbar-refresh">
        <Button label="Actualizar" icon="pi pi-refresh" text size="small" severity="secondary" :loading="loading" @click="load" />
      </div>
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <div v-else-if="loading && !rows.length" class="loading"><Skeleton height="6rem" /><Skeleton height="16rem" /></div>
    <template v-else>
      <PlanCalendario v-model:date="date" :rows="rows" :today="today" :shown="period === 'week' ? week.map((day) => day.date) : [date]" />

      <Panel v-if="people.length" toggleable class="week-panel workload-panel">
        <template #header>
          <span class="workload-heading">
            <i class="pi pi-calendar" aria-hidden="true"></i>
            <span><b>Carga semanal por operario</b><small>{{ weekLabel }}</small></span>
          </span>
        </template>
        <div class="matrix" role="group" aria-label="Carga por día">
          <span class="matrix-label">Operario</span>
          <button
            v-for="day in week"
            :key="day.date"
            type="button"
            class="head"
            :class="{ today: day.date === today, selected: day.date === date, weekend: day.weekend }"
            :aria-label="longDate(day.date)"
            :aria-current="day.date === today ? 'date' : undefined"
            :aria-pressed="day.date === date"
            @click="openDay(day.date)"
          >
            <span>{{ day.weekday }}</span>
            <strong>{{ day.number }}</strong>
            <small v-if="day.date === today">Hoy</small>
          </button>
          <template v-for="person in people" :key="person.id">
            <span class="person">
              <i :class="person.id ? 'pi pi-user' : 'pi pi-user-minus'" aria-hidden="true"></i>
              <span :title="person.name">{{ person.name }}</span>
            </span>
            <button
              v-for="day in week"
              :key="day.date"
              type="button"
              class="cell"
              :class="[loadTone(person.id, day.date), { selected: day.date === date, weekend: day.weekend }]"
              :aria-label="`${person.name}, ${longDate(day.date)}, ${minutesOf(person.id, day.date) ? loadText(person.id, day.date) : 'sin trabajo previsto'}`"
              :aria-pressed="day.date === date"
              @click="openDay(day.date)"
            >
              <i v-if="minutesOf(person.id, day.date)" class="load-dot" aria-hidden="true"></i>
              {{ loadText(person.id, day.date) }}
            </button>
          </template>
          <template v-if="people.length">
            <hr class="matrix-divider" />
            <strong class="matrix-total-label">Total diario</strong>
            <span
              v-for="day in week"
              :key="`total-${day.date}`"
              class="matrix-total"
              :class="{ 'has-load': dailyTotals.get(day.date) }"
            >
              {{ hours(dailyTotals.get(day.date) ?? 0) }}
            </span>
          </template>
        </div>
      </Panel>

      <section class="schedule-panel" aria-label="Plan de trabajo">
        <header class="schedule-heading">
          <div class="workload-heading schedule-title">
            <i class="pi pi-clock" aria-hidden="true"></i>
            <span>
              <h2>Plan de trabajo</h2>
              <small aria-live="polite">{{ periodLabel }}</small>
            </span>
          </div>
          <div v-if="lanes.length" class="zoom" role="group" aria-label="Escala del horario previsto" title="Escala del tiempo (también Ctrl + rueda del ratón)">
            <Button icon="pi pi-search-minus" text rounded size="small" aria-label="Alejar" :disabled="pph <= MIN_PPH" @click="setZoom(pph / 1.35)" />
            <Slider v-model="zoomValue" :min="0" :max="100" class="zoom-slider" aria-label="Escala de tiempo" />
            <Button icon="pi pi-search-plus" text rounded size="small" aria-label="Acercar" :disabled="pph >= MAX_PPH" @click="setZoom(pph * 1.35)" />
            <Button v-tooltip.bottom="'Ajustar al trabajo'" icon="pi pi-arrows-h" text rounded size="small" aria-label="Ajustar la escala al trabajo previsto" @click="fitWork(true)" />
            <Button v-tooltip.bottom="'Ver la jornada completa'" icon="pi pi-calendar" text rounded size="small" aria-label="Ver la jornada completa" @click="fitAll" />
          </div>
        </header>
        <div class="schedule-body">
          <div v-if="bars.length || query" class="filters">
            <IconField class="search">
              <InputIcon class="pi pi-search" />
              <InputText v-model="query" type="search" placeholder="OT, OF, fase, pieza, máquina u operario" aria-label="Buscar fases" />
            </IconField>
            <SelectButton v-if="bars.length" v-model="only" :options="onlyOptions" optionLabel="label" optionValue="value" optionDisabled="none" :allowEmpty="false" class="kinds" aria-label="Resaltar fases">
              <template #option="{ option }"><i v-if="option.value !== 'all'" class="dot" :class="option.value" aria-hidden="true"></i><span>{{ option.label }}</span><b>{{ option.count }}</b></template>
            </SelectButton>
          </div>

          <div v-if="legend.length" class="orders" role="group" aria-label="Órdenes de fabricación que se ven; pulsa una para resaltarla">
            <button v-for="order in legend" :key="order.id" type="button" class="order" :class="{ off: focusOrder !== null && focusOrder !== order.id }" :aria-pressed="focusOrder === order.id"
              @click="focusOrder = focusOrder === order.id ? null : order.id"><i :style="{ background: colors.get(order.id) }" aria-hidden="true"></i><b>{{ order.code }}</b><span>{{ order.product }}</span></button>
          </div>

          <div v-if="!lanes.length && !quality.items.length" class="empty">
            <i class="pi pi-calendar-times" aria-hidden="true"></i>
            <div class="empty-message">
              <strong>{{ isPast ? "Este día ya ha pasado" : period === "week" ? "No hay trabajo previsto esta semana" : "No hay trabajo previsto este día" }}</strong>
              <small v-if="isPast">Lo que se terminó está en el resumen del taller, más abajo.</small>
              <small v-if="nextDate">Próximo día con trabajo · {{ longDate(nextDate) }}</small>
            </div>
            <Button
              v-if="nextDate"
              :label="period === 'week' ? 'Ver esa semana' : 'Ver ese día'"
              icon="pi pi-arrow-right"
              iconPos="right"
              size="small"
              @click="date = nextDate"
            />
          </div>
          <div v-else ref="scroller" class="board" tabindex="0" role="region" :aria-label="`Fases de ${periodLabel}`" @wheel="onWheel" @mousemove="onMove" @mouseleave="hoverX = null">
            <div class="labels">
              <div class="corner"><b>{{ groupTitle }} · {{ lanes.length }}</b><small :title="periodLabel">{{ periodLabel }}</small></div>
              <div v-if="quality.items.length" class="label quality-label" :style="{ height: quality.height + 'px' }"><strong><i class="pi pi-verified" aria-hidden="true"></i> Hitos de Calidad</strong><small>No ocupan recursos</small></div>
              <div v-for="lane in lanes" :key="lane.id" class="label" :style="{ height: laneHeight(lane) + 'px' }">
                <strong :title="lane.label"><i v-if="groupBy === 'orders'" class="lane-color" :style="{ background: colors.get(lane.id) }" aria-hidden="true"></i>{{ lane.label }}</strong>
                <small v-if="lane.sub" :title="lane.sub">{{ lane.sub }}</small>
                <small>{{ phaseCount(lane.phases) }} · {{ hours(lane.minutes) }}</small>
              </div>
            </div>
            <div class="canvas" :style="{ width: width + 'px' }">
              <div class="axis" :style="{ width: width + 'px' }">
                <div v-for="(day, i) in shownDays" :key="day" class="day" :class="{ today: day === today }" :style="{ left: i * dayWidth + 'px', width: dayWidth + 'px' }">
                  <span>{{ shortDay(day) }}</span>
                </div>
                <span v-for="tick in ticks" :key="tick.x" class="tick" :class="{ first: tick.first }" :style="{ left: tick.x + 'px' }">{{ tick.label }}</span>
                <span v-if="hover" class="hover-time" :style="{ left: Math.min(width - 24, Math.max(24, hover.x)) + 'px' }">{{ hover.label }}</span>
              </div>
              <CarrilCalidad v-if="quality.items.length" :items="quality.items" :height="quality.height" />
              <div v-for="lane in lanes" :key="lane.id" class="lane" :style="{ height: laneHeight(lane) + 'px' }">
                <i v-for="tick in ticks" :key="tick.x" class="grid-line" :class="{ start: tick.first }" :style="{ left: tick.x + 'px' }"></i>
                <i v-for="link in linksOf(lane)" :key="link.key" class="link" :style="{ left: link.x + 'px', width: link.width + 'px', top: link.top + 'px' }"></i>
                <button v-for="(bar, i) in lane.bars" :key="`${bar.row.pkid}-${i}`" v-tooltip.top="{ value: barTitle(bar), showDelay: 250 }" type="button" class="bar"
                  :class="[bar.kind, { conflict: bar.conflict, dim: isDim(bar), tight: barWidth(bar) <= 78, same: current && current.orderId === bar.row.orderId, picked: current?.pkid === bar.row.pkid }]"
                  :style="{ left: xOf(bar.date, bar.from) + 'px', width: barWidth(bar) + 'px', top: PAD + bar.level * LEVEL + 'px' }"
                  :aria-label="barTitle(bar)" @click="open(bar)">
                  <i v-for="part in testParts(bar)" :key="part.x" class="bar-test" :style="{ left: part.x + 'px', width: part.width + 'px' }" aria-hidden="true"></i>
                  <i class="stripe" :style="{ background: colors.get(bar.row.orderId) }" aria-hidden="true"></i>
                  <span v-if="barWidth(bar) > 34" class="bar-text">
                    <strong>{{ barWidth(bar) > 120 ? bar.row.code : barWidth(bar) > 78 ? shortCode(bar) : phaseNo(bar) }}<em v-if="barWidth(bar) > 215"> · {{ bar.row.orderCode }}</em></strong>
                    <span v-if="barWidth(bar) > 78">{{ bar.row.operation }}</span>
                    <small v-if="barWidth(bar) > 96">{{ hhmm(bar.from) }} – {{ hhmm(bar.to) }}</small>
                  </span>
                  <DistintivosFase v-if="barWidth(bar) > 60" :phase="planRow(bar)" :mini="barWidth(bar) < 260" class="bar-quality" />
                  <i v-if="planRow(bar).materialBlock && barWidth(bar) > 120" class="pi pi-box mark" aria-hidden="true"></i>
                </button>
                <div v-for="wait in waitsOf(lane)" :key="wait.key" v-tooltip.bottom="{ value: wait.title, showDelay: 250 }" class="wait" :class="{ dim: isDimRow(wait.row) }"
                  :style="{ left: wait.x + 'px', width: wait.width + 'px', top: wait.top + 'px', '--order': colors.get(wait.row.orderId) }" role="img" :aria-label="wait.title">
                  <span v-if="wait.text">{{ wait.text }}</span>
                </div>
              </div>
              <i v-if="nowX !== null" class="now" :style="{ left: nowX + 'px' }"></i>
              <i v-if="hover" class="hover-line" :style="{ left: hover.x + 'px' }"></i>
            </div>
          </div>

          <div v-if="hasTests || hasDocuments" class="quality-key test-key">
            <span v-if="hasSplit" title="La ruta no dice en qué momento se ensaya: se dibuja al final de la OT"><i class="test" aria-hidden="true"></i> Ensayo, incluido en la duración; el resto de la barra es fabricación (posición orientativa)</span>
            <span v-if="hasTests"><b class="pi pi-list-check" aria-hidden="true"></b> Ensayos: conformes de los que lleva (TPI, externos)</span>
            <span v-if="hasDocuments"><b class="pi pi-file" aria-hidden="true"></b> Certificado o acta</span>
          </div>
          <div v-if="quality.items.length" class="quality-key"><span><i aria-hidden="true"></i> Espera estimada</span><span class="real"><i aria-hidden="true"></i> Resuelta</span><small>Hitos de Calidad: pulsa uno para ver la inspección.</small></div>

          <div v-if="proposalIds.length" class="assign-bar">
            <span><Tag :value="proposalIds.length === 1 ? '1 propuesta' : `${proposalIds.length} propuestas`" severity="info" /> sin asignar · {{ periodLabel }}</span>
            <Button :label="period === 'week' ? 'Asignar las de la semana' : 'Asignar las del día'" icon="pi pi-user-edit" size="small" @click="review(proposalIds)" />
          </div>
        </div>
      </section>

      <Panel v-if="unscheduled.length" toggleable :collapsed="!unscheduled.some((row) => blockingMilestone(row.pkid, milestones))" class="week-panel">
        <template #header>
          <span class="week-title"><i class="pi pi-exclamation-triangle warn" aria-hidden="true"></i><b>{{ phaseCount(unscheduled.length) }} sin horario</b><small>sin hueco en el plan</small></span>
        </template>
        <ul class="pending">
          <li v-for="row in unscheduled" :key="row.pkid"><b>{{ row.code }}</b><span>{{ row.operation }}</span><small>{{ row.issue || row.materialBlock || "Sin motivo indicado" }}</small><Tag v-if="blockingMilestone(row.pkid, milestones)" value="Sin previsión" severity="warn" /><Button v-if="blockingMilestone(row.pkid, milestones)" label="Ver inspección" icon="pi pi-verified" size="small" text @click="openInspection(blockingMilestone(row.pkid, milestones)!.orderId, blockingMilestone(row.pkid, milestones)!.id)" /></li>
        </ul>
      </Panel>
    </template>

    <Drawer v-model:visible="drawer" position="right" :style="{ width: 'min(420px, 96vw)' }">
      <template #header>
        <div v-if="current" class="d-head"><strong>{{ current.code }}</strong><Tag :value="KIND_LABEL[kindOf(current)]" :severity="KIND_SEVERITY[kindOf(current)]" /></div>
      </template>
      <div v-if="current" class="detail">
        <div class="d-title"><strong>{{ current.operation ?? "Fase" }}</strong><small>{{ current.orderCode }} · {{ current.productCode }}</small></div>
        <Message v-if="current.materialBlock" severity="warn" icon="pi pi-box" :closable="false">Horario provisional, pendiente de material. {{ current.materialBlock }}</Message>
        <CalidadFase :phase="current" />
        <EsperaCalidad :workOrderId="current.pkid" />
        <Message v-if="currentWait" severity="info" icon="pi pi-hourglass" :closable="false">{{ currentWait.waitMandatory ? "No puede empezar" : "El plan no la coloca" }} antes del {{ dateTime(currentWait.readyAt) }}: «{{ currentWait.operation ?? currentWait.code }}» tiene {{ hours(waitAfter(currentWait)) }} de espera {{ currentWait.waitMandatory ? "obligatoria" : "prevista" }} al terminar.</Message>
        <Message v-if="currentConflict" severity="error" icon="pi pi-exclamation-triangle" :closable="false">Se solapa con otra fase del mismo operario.</Message>
        <dl>
          <div><dt>Inicio</dt><dd>{{ dateTime(current.start) }}</dd></div>
          <div><dt>Fin previsto</dt><dd>{{ dateTime(current.end) }}</dd></div>
          <div v-if="waitAfter(current)" class="wide"><dt>Espera al terminar</dt><dd>{{ hours(waitAfter(current)) }}, hasta el {{ dateTime(current.readyAt) }}</dd></div>
          <div class="wide"><dt>Máquina</dt><dd>{{ current.resource ? collapseLabel(current.resource) : "Sin máquina" }}</dd></div>
          <div class="wide"><dt>Operarios (necesarios {{ current.operatorsNeeded }})</dt><dd>{{ current.operators.join(", ") || "Sin operario asignado" }}</dd></div>
          <div class="wide"><dt>Estado de la OT</dt><dd>{{ WORK_ORDER_STATUS_LABELS[current.status] ?? current.status }}</dd></div>
        </dl>
        <section v-if="links?.previous.length" class="d-links"><h4>Deben terminar antes</h4>
          <button v-for="phase in links.previous" :key="phase.pkid" type="button" @click="current = phase"><b>{{ phase.operation ?? phase.code }}</b><small>{{ phase.code }} · fin {{ dateTime(phase.end) }}<template v-if="waitAfter(phase)"> + {{ hours(waitAfter(phase)) }} de espera</template></small></button>
        </section>
        <section v-if="links?.next.length" class="d-links"><h4>Esperan a esta fase</h4>
          <button v-for="phase in links.next" :key="phase.pkid" type="button" @click="current = phase"><b>{{ phase.operation ?? phase.code }}</b><small>{{ phase.code }} · inicio {{ dateTime(phase.start) }}</small></button>
        </section>
      </div>
      <template #footer>
        <div v-if="current" class="d-foot">
          <div class="d-line"></div>
          <small v-if="!ownCenter(current.centerId)">Esta fase es de un centro donde no trabajas: solo puedes consultarla.</small>
          <small v-else-if="!canAssign(current)">Esta fase ya no admite cambios de máquina ni de equipo.</small>
          <div class="d-actions">
            <Button label="Ver OF y trazabilidad" icon="pi pi-sitemap" size="small" severity="secondary" text @click="emit('open-order', current.orderId)" />
            <Button v-if="canOrders && canAssign(current)" label="Mover la orden" icon="pi pi-calendar-clock" size="small" severity="secondary" outlined @click="openMove(current)" />
            <Button v-if="orderIds.length > 1" :label="`Asignar toda la OF (${orderIds.length})`" icon="pi pi-users" size="small" severity="secondary" outlined @click="review(orderIds)" />
            <Button v-if="canAssign(current)" :label="kindOf(current) === 'assigned' ? 'Cambiar asignación' : 'Asignar'" icon="pi pi-user-edit" size="small" @click="review([current.pkid])" />
          </div>
        </div>
      </template>
    </Drawer>

    <DlgMoverOrden v-model="moveVisible" :orderId="moveOrder.id" :orderCode="moveOrder.code" @moved="onMoved" />
    <DlgPublicarRecursos v-model="publishVisible" :workOrderIds="reviewIds" :plan-rows="rows" @published="onPublished" />
  </section>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Drawer from "primevue/drawer";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Panel from "primevue/panel";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Slider from "primevue/slider";
import Tag from "primevue/tag";
import { ownCenter } from "@/services/Fabricacion/workshopRole";
import { canAssign, hasSchedule, loadAgendaRows, phaseCount } from "@/services/Fabricacion/operatorAgenda";
import { WORK_ORDER_STATUS_LABELS, ordMessage, type PlanRow } from "@/services/Fabricacion/ordersApi";
import { breakdown, breakdownText, documentsTitle, testSpans, testsTitle } from "@/services/Fabricacion/phaseQuality";
import CalidadFase from "./Pn_CalidadFase.vue";
import DistintivosFase from "./Pn_DistintivosFase.vue";
import { planDependencies } from "@/services/Fabricacion/planDependencies";
import type { PlanningFocus } from "@/services/Fabricacion/workshopWidgets";
import { axisOf, buildLanes, daySpans, collapseLabel, hours, kindOf, limitingWait, orderColors, tickStep, waitAfter, weekLoad, type Bar, type GroupBy, type Lane, type TimelineRow } from "@/services/Fabricacion/planTimeline";
import { simOptions, toIsoDate } from "@/services/Fabricacion/simulatorApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import { blockingMilestone, milestones, OPEN_INSPECTION, stackMarks } from "@/services/Fabricacion/qualityMilestones";
import CarrilCalidad from "./Pn_CarrilCalidad.vue";
import EsperaCalidad from "./Pn_EsperaCalidad.vue";
import DlgMoverOrden from "./Dlg_MoverOrden.vue";
import DlgPublicarRecursos from "./Dlg_PublicarRecursos.vue";
import PlanCalendario from "./Pn_PlanCalendario.vue";

const LEVEL = 60;
const BAR_H = 54;
const PAD = 8;
/** Alto de cada línea de esperas, debajo de las fases. */
const WAIT_H = 22;
const MIN_PPH = 8;
/** Mismo tope que el Secuenciador: una fase de 5 minutos se lee entera. */
const MAX_PPH = 1600;
const ZOOM_KEY = "kiwik.fabricacion.plan-timeline.zoom.v1";

const loading = ref(false);
const error = ref("");
const rows = ref<PlanRow[]>([]);
const operators = ref(new Map<number, string>());
const machines = ref(new Map<number, string>());

// ------------------------------------------------------------------ periodo
const today = ref(toIsoDate(new Date()));
/** Día elegido (AAAA-MM-DD): lo comparten las vistas de Planificación y el informe «Plan del día». */
const date = defineModel<string>("day", { required: true });
const props = defineProps<{ workshopFocus?: PlanningFocus }>();
const emit = defineEmits<{ changed: []; "open-order": [orderId: number] }>();
const local = (iso: string) => new Date(`${iso}T12:00:00`);
const picked = computed<Date | null>({ get: () => local(date.value), set: (value) => { if (value) date.value = toIsoDate(value); } });
const period = ref<"day" | "week">("day");
const periodOptions = [{ label: "Día", value: "day" }, { label: "Semana", value: "week" }];
const groupBy = ref<GroupBy>("operators");
const groupOptions = [
  { label: "Operarios", value: "operators", icon: "pi pi-users" },
  { label: "Máquinas", value: "machines", icon: "pi pi-cog" },
  { label: "Órdenes", value: "orders", icon: "pi pi-sitemap" },
];
const groupTitle = computed(() => groupOptions.find((option) => option.value === groupBy.value)!.label);
const week = computed(() => {
  const d = local(date.value);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, () => {
    const day = {
      date: toIsoDate(d),
      weekday: d.toLocaleDateString("es-ES", { weekday: "short" }),
      number: d.getDate(),
      weekend: d.getDay() % 6 === 0,
    };
    d.setDate(d.getDate() + 1);
    return day;
  });
});
const weekLabel = computed(() => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" }).formatRange(local(week.value[0].date), local(week.value[6].date)));
const longDate = (iso: string) => local(iso).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
const shortDay = (iso: string) => local(iso).toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "2-digit" });
const periodLabel = computed(() => (period.value === "week" ? `semana del ${weekLabel.value}` : longDate(date.value)));
function shift(step: number) {
  const d = local(date.value);
  d.setDate(d.getDate() + step * (period.value === "week" ? 7 : 1));
  date.value = toIsoDate(d);
}
function openDay(day: string) {
  period.value = "day";
  date.value = day;
}

// ------------------------------------------------------------------ datos
const scheduled = computed(() => rows.value.filter(hasSchedule));
const unscheduled = computed(() => rows.value.filter((row) => !hasSchedule(row)));
const names = computed(() => ({ operators: operators.value, machines: machines.value }));
const loadByPerson = computed(() => weekLoad(scheduled.value, week.value.map((day) => day.date)));
const dailyTotals = computed(() => {
  const totals = new Map<string, number>();
  for (const days of loadByPerson.value.values()) {
    for (const [day, minutes] of days) totals.set(day, (totals.get(day) ?? 0) + minutes);
  }
  return totals;
});
const people = computed(() => [...loadByPerson.value.keys()]
  .map((id) => ({ id, name: id ? operators.value.get(id) ?? `Operario ${id}` : "Sin operario asignado" }))
  .sort((a, b) => Number(!a.id) - Number(!b.id) || a.name.localeCompare(b.name, "es")));
const minutesOf = (id: number, day: string) => loadByPerson.value.get(id)?.get(day) ?? 0;
const loadText = (id: number, day: string) => (minutesOf(id, day) ? hours(minutesOf(id, day)) : "–");
const loadTone = (id: number, day: string) => { const m = minutesOf(id, day); return m > 480 ? "high" : m >= 360 ? "mid" : m ? "ok" : "none"; };

/** En la semana, el sábado y el domingo solo se dibujan si hay trabajo. */
const shownDays = computed(() => {
  if (period.value === "day") return [date.value];
  const busy = new Set([...loadByPerson.value.values()].flatMap((days) => [...days.keys()]));
  for (const m of milestones.value) if (m.at) busy.add(m.at.slice(0, 10));
  return week.value.filter((day) => !day.weekend || busy.has(day.date)).map((day) => day.date);
});
const lanes = computed<Lane[]>(() => buildLanes(scheduled.value, shownDays.value, groupBy.value, names.value));
const bars = computed(() => lanes.value.flatMap((lane) => lane.bars));
const planRow = (bar: Bar) => bar.row as PlanRow;
const isPast = computed(() => period.value === "day" && date.value < today.value);
const nextDate = computed(() => {
  const last = shownDays.value[shownDays.value.length - 1];
  const starts = scheduled.value.flatMap((row) => (row.segments?.length ? row.segments.map(([start]) => start) : [row.start ?? ""]));
  return starts.map((start) => start.slice(0, 10)).filter((day) => day > last).sort()[0] ?? "";
});

// ------------------------------------------------------------------ resaltar: lo que no coincide se atenúa, no desaparece
type Only = "all" | "running" | "assigned" | "proposal" | "conflict";
const only = ref<Only>("all");
const query = ref("");
const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const terms = computed(() => normalize(query.value).split(/\s+/).filter(Boolean));
const found = computed(() => new Set(!terms.value.length ? [] : rows.value.filter((row) => {
  const text = normalize([row.code, row.orderCode, row.operation, row.resource, row.productCode, ...row.operators].join(" "));
  return terms.value.every((term) => text.includes(term));
}).map((row) => row.pkid)));
const isKind = (bar: Bar, kind: Only) => kind === "all" || (kind === "conflict" ? bar.conflict : bar.kind === kind);
const colors = computed(() => orderColors(rows.value));
const focusOrder = ref<number | null>(null);
watch(() => props.workshopFocus, (focus) => {
  if (!focus) return;
  query.value = focus.query ?? "";
  only.value = "all";
  focusOrder.value = null;
  period.value = "day";
  if (focus.group) groupBy.value = focus.group;
}, { immediate: true });
const legend = computed(() => [...new Map(bars.value.map((bar) => [bar.row.orderId, { id: bar.row.orderId, code: bar.row.orderCode, product: bar.row.productCode }])).values()].sort((a, b) => a.code.localeCompare(b.code)));
watch(legend, (list) => { if (!list.some((order) => order.id === focusOrder.value)) focusOrder.value = null; });
const isDimRow = (row: TimelineRow) => (focusOrder.value !== null && row.orderId !== focusOrder.value) || (terms.value.length > 0 && !found.value.has(row.pkid));
const isDim = (bar: Bar) => isDimRow(bar.row) || !isKind(bar, only.value);
const countOf = (kind: Only) => new Set(bars.value.filter((bar) => isKind(bar, kind)).map((bar) => bar.row.pkid)).size;
const onlyOptions = computed(() => ([["all", "Todas"], ["running", "En curso"], ["assigned", "Asignadas"], ["proposal", "Propuestas"], ["conflict", "Solapes"]] as [Only, string][])
  // El solape es de personas: en las otras dos vistas no se calcula, y un 0 daría a entender que no hay.
  .filter(([value]) => value !== "conflict" || groupBy.value === "operators")
  .map(([value, label]) => ({ value, label, count: countOf(value), none: value !== "all" && value !== only.value && !countOf(value) })));

// ------------------------------------------------------------------ escala: píxeles por hora, igual que el Secuenciador
const scroller = ref<HTMLElement>();
function savedZoom() {
  try {
    const zoom = Number(window.localStorage.getItem(ZOOM_KEY));
    if (zoom >= MIN_PPH && zoom <= MAX_PPH) return zoom;
  } catch {
    // La escala sigue funcionando durante la sesión si el navegador restringe el almacenamiento.
  }
  return null;
}

const chosenZoom = ref(savedZoom());
const pph = ref(chosenZoom.value ?? 160);
const axis = computed(() => axisOf(lanes.value));
const dayWidth = computed(() => ((axis.value.to - axis.value.from) / 60) * pph.value);
const width = computed(() => dayWidth.value * shownDays.value.length);
const xOf = (day: string, minute: number) => shownDays.value.indexOf(day) * dayWidth.value + ((minute - axis.value.from) / 60) * pph.value;
/** Hitos de Calidad de los días que se ven. Los de última hora van al borde de la jornada dibujada. */
const quality = computed(() => stackMarks(milestones.value.filter((m) => m.at && shownDays.value.includes(m.at.slice(0, 10))).map((m) => {
  const minute = Number(m.at!.slice(11, 13)) * 60 + Number(m.at!.slice(14, 16));
  return { m, x: Math.max(12, Math.min(width.value - 12, xOf(m.at!.slice(0, 10), Math.min(axis.value.to, Math.max(axis.value.from, minute))))) };
}), width.value));
const openInspection = inject(OPEN_INSPECTION, () => {});
const barWidth = (bar: Bar) => Math.max(3, ((bar.to - bar.from) / 60) * pph.value - 2);
const barsHeight = (lane: Lane) => PAD * 2 + lane.levels * LEVEL - (LEVEL - BAR_H);
const laneHeight = (lane: Lane) => Math.max(72, barsHeight(lane) + lane.waitLevels * WAIT_H);
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (minute: number) => `${pad(Math.floor(minute / 60))}:${pad(Math.floor(minute % 60))}`;
const ticks = computed(() => {
  const step = tickStep(pph.value);
  return shownDays.value.flatMap((day) => {
    const out: { x: number; label: string; first: boolean }[] = [];
    for (let m = axis.value.from; m < axis.value.to; m += step) out.push({ x: xOf(day, m), label: hhmm(m), first: m === axis.value.from });
    return out;
  });
});
const zoomValue = computed({
  get: () => Math.round((Math.log(pph.value / MIN_PPH) / Math.log(MAX_PPH / MIN_PPH)) * 100),
  set: (value: number) => setZoom(MIN_PPH * Math.pow(MAX_PPH / MIN_PPH, value / 100)),
});
const labelWidth = () => scroller.value?.querySelector<HTMLElement>(".labels")?.offsetWidth ?? 0;
const viewWidth = () => (scroller.value?.clientWidth ?? 0) - labelWidth();
function applyZoom(next: number, remember: boolean) {
  pph.value = Math.min(MAX_PPH, Math.max(MIN_PPH, next));
  if (!remember) return;
  chosenZoom.value = pph.value;
  try {
    window.localStorage.setItem(ZOOM_KEY, String(pph.value));
  } catch {
    // El valor elegido permanece en memoria mientras se usa la vista.
  }
}

/** Cambia la escala sin mover la hora que está bajo el ratón (o en el centro). */
function setZoom(next: number, anchor = viewWidth() / 2) {
  const el = scroller.value;
  const previous = pph.value;
  const at = ((el?.scrollLeft ?? 0) + anchor) / previous;
  applyZoom(next, true);
  if (!el || previous === pph.value) return;
  void nextTick(() => {
    if (scroller.value === el) el.scrollLeft = Math.max(0, at * pph.value - anchor);
  });
}
function onWheel(event: WheelEvent) {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  if (!event.deltaY) return;
  const x = event.clientX - (scroller.value?.getBoundingClientRect().left ?? 0) - labelWidth();
  setZoom(pph.value * (event.deltaY < 0 ? 1.15 : 1 / 1.15), x > 0 ? x : undefined);
}
function fitAll() {
  if (viewWidth() <= 0) return;
  applyZoom((viewWidth() - 2) / (((axis.value.to - axis.value.from) / 60) * shownDays.value.length), true);
  void nextTick(() => { if (scroller.value) scroller.value.scrollLeft = 0; });
}
/** Llena el ancho con el trabajo previsto: 36 minutos no se quedan en una esquina de la jornada. */
function fitWork(explicit = false) {
  if (!bars.value.length || viewWidth() <= 0) return;
  const at = (day: string, minute: number) => shownDays.value.indexOf(day) * (axis.value.to - axis.value.from) + minute - axis.value.from;
  let from = Infinity;
  let to = -Infinity;
  for (const bar of bars.value) {
    from = Math.min(from, at(bar.date, bar.from));
    to = Math.max(to, at(bar.date, bar.to));
  }
  for (const m of milestones.value) if (m.at && shownDays.value.includes(m.at.slice(0, 10))) to = Math.max(to, at(m.at.slice(0, 10), Math.min(axis.value.to, Number(m.at.slice(11, 13)) * 60 + Number(m.at.slice(14, 16)))));
  if (explicit || chosenZoom.value === null) applyZoom((viewWidth() - 48) / ((to - from) / 60), explicit);
  void nextTick(() => { if (scroller.value) scroller.value.scrollLeft = Math.max(0, (from / 60) * pph.value - 24); });
}
watch([date, period], () => void nextTick(() => fitWork()));
watch(groupBy, () => { if (only.value === "conflict") only.value = "all"; });
watch([terms, only], () => void nextTick(() => {
  const hits = bars.value.filter((bar) => !isDim(bar)).map((bar) => xOf(bar.date, bar.from));
  if (hits.length && (terms.value.length || only.value !== "all")) scroller.value?.scrollTo({ left: Math.max(0, Math.min(...hits) - 40), behavior: "smooth" });
}));

/** Une con puntos los tramos de una fase que el plan reparte en varios huecos. */
function linksOf(lane: Lane) {
  const last = new Map<number, Bar>();
  const out: { key: string; x: number; width: number; top: number }[] = [];
  for (const bar of lane.bars) {
    const prev = last.get(bar.row.pkid);
    if (prev) {
      const x = xOf(prev.date, prev.to);
      out.push({ key: `${bar.row.pkid}-${x}`, x, width: Math.max(0, xOf(bar.date, bar.from) - x), top: PAD + bar.level * LEVEL + BAR_H / 2 });
    }
    last.set(bar.row.pkid, bar);
  }
  return out;
}

/** Esperas del proceso de la fila, recortadas a las horas que se dibujan. El texto dice siempre la hora real en que acaban. */
function waitsOf(lane: Lane) {
  return lane.waits.flatMap((wait) => {
    const from = Math.max(wait.from, axis.value.from);
    const to = Math.min(wait.to, axis.value.to);
    if (to <= from) return [];
    const x = xOf(wait.date, from);
    const w = Math.max(3, xOf(wait.date, to) - x - 2);
    const end = wait.row.readyAt!;
    const until = end.slice(0, 10) === wait.date ? `las ${end.slice(11, 16)}` : `el ${dateTime(end)}`;
    const length = `Espera ${hours(wait.minutes)}`;
    const full = `${length} · hasta ${until}`;
    return [{ key: `${wait.row.code}-${wait.date}`, row: wait.row, x, width: w, top: barsHeight(lane) - 5 + wait.level * WAIT_H,
      text: w > full.length * 6.6 + 14 ? full : w > length.length * 6.6 + 14 ? length : "",
      title: `${wait.row.code} · ${wait.row.operation ?? "Fase"}: ${hours(wait.minutes)} de espera al terminar, hasta ${until}. No ocupa máquina ni operario.` }];
  });
}

const clock = ref(new Date());
const timer = window.setInterval(() => { clock.value = new Date(); }, 30_000);
onBeforeUnmount(() => window.clearInterval(timer));
const nowX = computed(() => {
  const minute = clock.value.getHours() * 60 + clock.value.getMinutes();
  const day = toIsoDate(clock.value);
  return shownDays.value.includes(day) && minute >= axis.value.from && minute <= axis.value.to ? xOf(day, minute) : null;
});
const hoverX = ref<number | null>(null);
function onMove(event: MouseEvent) {
  const el = scroller.value;
  if (!el) return;
  const x = event.clientX - el.getBoundingClientRect().left - labelWidth();
  hoverX.value = x < 0 ? null : x + el.scrollLeft;
}
const hover = computed(() => (hoverX.value === null || hoverX.value >= width.value ? null
  : { x: hoverX.value, label: hhmm(axis.value.from + ((hoverX.value % dayWidth.value) / pph.value) * 60) }));

// ------------------------------------------------------------------ detalle y asignación
const KIND_LABEL = { running: "En curso", assigned: "Asignada", proposal: "Propuesta" } as const;
const KIND_SEVERITY = { running: "success", assigned: "info", proposal: "secondary" } as const;
const shortCode = (bar: Bar) => bar.row.code.replace(/^OT-0*/, "");
const phaseNo = (bar: Bar) => bar.row.code.split("-").pop() ?? "";
const qualityText = (row: PlanRow) => [breakdownText(row), row.tests ? testsTitle(row.tests) : "", row.documents?.length ? documentsTitle(row.documents) : ""].filter(Boolean).map((text) => `\n${text}`).join("");
/** Parte de una barra que es ensayo, en píxeles desde su comienzo. */
const testParts = (bar: Bar) => {
  const segments = testSpans(bar.row);
  if (!segments.length) return [];
  return daySpans({ ...bar.row, segments }, bar.date).flatMap(([from, to]) => {
    const x = Math.max(from, bar.from), end = Math.min(to, bar.to);
    return end > x ? [{ x: ((x - bar.from) / 60) * pph.value, width: ((end - x) / 60) * pph.value }] : [];
  });
};
const hasSplit = computed(() => bars.value.some((bar) => breakdown(planRow(bar))));
const hasTests = computed(() => bars.value.some((bar) => planRow(bar).tests));
const hasDocuments = computed(() => bars.value.some((bar) => planRow(bar).documents?.length));
const barTitle = (bar: Bar) => `${bar.row.code} · ${bar.row.operation ?? "Fase"} · ${bar.row.orderCode} · ${hhmm(bar.from)} – ${hhmm(bar.to)} · ${KIND_LABEL[bar.kind]}${bar.conflict ? " · se solapa" : ""}${waitText(bar.row.pkid)}${qualityText(planRow(bar))}`;
const dateTime = (value?: string | null) => (value ? `${value.slice(8, 10)}/${value.slice(5, 7)} ${value.slice(11, 16)}` : "sin hora");
const current = ref<PlanRow | null>(null);
const drawer = computed({ get: () => !!current.value, set: (value: boolean) => { if (!value) current.value = null; } });
const dependencies = computed(() => planDependencies(rows.value));
const links = computed(() => (current.value ? dependencies.value.get(current.value.pkid) : undefined));
type WaitSource = { code: string; operation: string | null; end: string | null; readyAt?: string | null; waitMandatory?: boolean };
const finishedWaits = computed(() => new Map(rows.value.flatMap((row) => (row.finishedWait ? [[row.pkid, row.finishedWait] as const] : []))));
/** Entre las fases anteriores, abiertas o recién terminadas, la que con su espera marca la primera hora posible. */
function waitBefore(id: number) {
  const done = finishedWaits.value.get(id);
  const previous: WaitSource[] = dependencies.value.get(id)?.previous ?? [];
  return limitingWait(done ? [...previous, done] : previous);
}
const waitText = (id: number) => { const wait = waitBefore(id); return wait ? ` · no antes del ${dateTime(wait.readyAt)} por la espera de «${wait.operation ?? wait.code}»` : ""; };
const currentWait = computed(() => (current.value ? waitBefore(current.value.pkid) : null));
const currentConflict = computed(() => bars.value.some((bar) => bar.conflict && bar.row.pkid === current.value?.pkid));
const open = (bar: Bar) => { current.value = planRow(bar); };
const pendingOf = (list: PlanRow[]) => [...new Set(list.filter((row) => kindOf(row) === "proposal" && canAssign(row)).map((row) => row.pkid))];
const proposalIds = computed(() => pendingOf(bars.value.map(planRow)));
const orderIds = computed(() => pendingOf(scheduled.value.filter((row) => row.orderId === current.value?.orderId)));
const reviewIds = ref<number[]>([]);
const publishVisible = ref(false);
function review(ids: number[]) {
  reviewIds.value = ids;
  current.value = null;
  publishVisible.value = true;
}

// Mover la orden completa: lo calcula y lo guarda el Back; aquí solo se abre y, al terminar, se va al día donde ha quedado.
const securityStore = useSecurityStore();
const canOrders = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));
const moveVisible = ref(false);
const moveOrder = ref<{ id: number | null; code: string }>({ id: null, code: "" });
function openMove(row: PlanRow) {
  moveOrder.value = { id: row.orderId, code: row.orderCode };
  current.value = null;
  moveVisible.value = true;
}
async function onMoved(start: string | null) {
  await load();
  if (start) date.value = start.slice(0, 10);
  emit("changed");
}

async function onPublished() {
  await load();
  emit("changed");
}

async function load() {
  if (loading.value) return;
  const first = !rows.value.length;
  loading.value = true;
  error.value = "";
  try {
    const [plan, options] = await Promise.all([loadAgendaRows(), simOptions()]);
    const known = new Map(options.operators.map((person) => [person.id, person.name]));
    for (const row of plan) row.operatorIds.forEach((id, i) => { if (!known.has(id)) known.set(id, row.operators[i] || `Operario ${id}`); });
    operators.value = known;
    machines.value = new Map(options.machines.map((machine) => [machine.id, machine.label]));
    rows.value = plan;
    if (current.value) current.value = plan.find((row) => row.pkid === current.value!.pkid) ?? null; // la ficha abierta, con lo nuevo
    today.value = toIsoDate(new Date());
  } catch (e) {
    error.value = ordMessage(e) || "No se pudo cargar el plan.";
  } finally {
    loading.value = false;
  }
  if (first) void nextTick(() => fitWork());
}
onMounted(load);
useQualityLive(() => void load(), { busy: () => loading.value });
</script>

<style scoped>
.timeline {
  --label-w: 210px;
  --rule: #dce3db;
  --heading: #1c3041;
  --olive: #41571a;
  --selected-day: #708d1a;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  padding: .8rem 14px 14px;
}
.tools, .filters, .date-nav { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.tools {
  align-items: flex-end;
  gap: 12px 20px;
  padding: 11px 14px;
  border: 1px solid #dfe7d7;
  border-radius: 12px;
  background: #f9fbf5;
}
.toolbar-field { display: grid; justify-items: start; gap: 5px; min-width: 0; }
.toolbar-refresh { margin-inline-start: auto; }
.tool-label { color: #485d3c; font-size: .75rem; font-weight: 700; }
.date-nav { gap: 4px; }
.date-nav > :deep(.p-selectbutton) { margin-inline-start: .2rem; }
.picker { width: 9.5rem; }
.zoom { display: inline-flex; align-items: center; gap: 2px; padding: 0 4px; border: 1px solid #e3e8d4; border-radius: 999px; background: #fbfdf6; }
.zoom-slider { width: clamp(80px, 9vw, 140px); margin: 0 8px; }
.loading { display: grid; gap: 12px; }

.week-panel :deep(.p-panel-header) { padding: 8px 14px; }
.week-panel :deep(.p-panel-content) { padding: 0 14px 12px; }
.week-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; }
.week-title i { align-self: center; color: var(--p-primary-color); }
.week-title i.warn { color: #b86e00; }
.week-title small { color: #56637a; }
.workload-panel {
  overflow: hidden;
  border-color: #dfe7d7;
  border-radius: 12px;
  box-shadow: 0 3px 12px #25300008;
}
.workload-panel :deep(.p-panel-header) { padding: 11px 14px; }
.workload-heading { display: flex; align-items: center; gap: 10px; color: var(--heading); }
.workload-heading > i {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 9px;
  background: #edf4da;
  color: var(--olive);
}
.workload-heading > span { display: grid; gap: 2px; }
.workload-heading b { font-size: .98rem; }
.workload-heading small { color: #56637a; font-size: .79rem; }
.matrix {
  display: grid;
  grid-template-columns: minmax(9rem, 13rem) repeat(7, minmax(5.15rem, 1fr));
  gap: 5px;
  overflow-x: auto;
  padding: 2px 3px 5px;
  font-size: .84rem;
}
.matrix-label { align-self: end; padding: 0 8px 7px; color: #56637a; font-size: .76rem; font-weight: 650; }
.head, .cell {
  min-width: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  font: inherit;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.head {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .3rem;
  padding: 7px 4px;
  background: #f0f4eb;
  color: #43574a;
}
.head span { font-size: .77rem; text-transform: capitalize; }
.head strong { font-size: 1rem; line-height: 1; }
.head small { color: var(--olive); font-size: .67rem; font-weight: 650; }
.head.weekend { background: #f5f6f5; color: #56637a; }
.head.today { color: var(--olive); }
.head.selected { border-color: #b9cd89; background: #e8f1d4; color: #344a13; }
.person {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 8px;
  color: var(--heading);
  font-weight: 650;
}
.person i { color: #657f51; font-size: .82rem; }
.person span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cell {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .33rem;
  min-height: 36px;
  padding: 5px 4px;
  border-color: #e5e9e3;
  background: #f7f9f6;
  color: #5d6878;
  white-space: nowrap;
}
.cell.none.weekend { background: #fafbfa; }
.cell.ok { background: #eaf5df; border-color: #cfdfbd; color: #31541d; font-weight: 650; }
.cell.mid { background: #fff4d9; border-color: #f0d794; color: #6d4a00; font-weight: 650; }
.cell.high { background: #ffe2dc; border-color: #f3b8ad; color: #822821; font-weight: 700; }
.load-dot { flex: 0 0 5px; height: 5px; border-radius: 50%; background: currentColor; }
.cell.selected { border-color: var(--selected-day); box-shadow: inset 0 0 0 1px var(--selected-day); }
.matrix-divider { grid-column: 1 / -1; margin: 3px 0 0; border: 0; border-top: 1px solid #cbd9b7; }
.matrix-total-label, .matrix-total { align-self: center; padding: 5px 8px; white-space: nowrap; }
.matrix-total-label { color: var(--heading); }
.matrix-total { padding-inline: 0; text-align: center; color: #5d6878; font-variant-numeric: tabular-nums; }
.matrix-total.has-load { color: #31541d; font-weight: 700; }
.head:hover, .cell:hover { filter: brightness(.96); }
.head:focus-visible, .cell:focus-visible { outline: 2px solid #526c10; outline-offset: 1px; }

.schedule-panel {
  min-width: 0;
  border: 1px solid #dfe7d7;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 3px 12px #25300008;
}
.schedule-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: .5rem .85rem;
  padding: .75rem .85rem;
}
.schedule-heading h2 { margin: 0; color: var(--heading); font-size: 1.05rem; }
.schedule-title small::first-letter { text-transform: uppercase; }
.schedule-body { display: flex; flex-direction: column; min-width: 0; gap: .75rem; padding: 0 .85rem .85rem; }
.search { flex: 0 1 340px; }
.search :deep(input) { width: 100%; }
.kinds :deep(.p-togglebutton-content) { gap: 6px; }
.kinds b { font-variant-numeric: tabular-nums; }
.dot { width: 12px; height: 12px; border-radius: 3px; box-sizing: border-box; }

.orders { display: flex; flex-wrap: wrap; gap: 6px; max-height: 5.2rem; overflow-y: auto; }
.order { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 4px; border: 1px solid #dfe5da; border-radius: 6px; background: #fff; font: inherit; font-size: .8rem; cursor: pointer; }
.order i { width: 6px; height: 18px; border-radius: 3px; }
.order span { color: #56637a; }
.order.off { opacity: .5; }
.order:hover, .order[aria-pressed="true"] { border-color: #253549; }
.order:focus-visible { outline: 2px solid #9cc10a; outline-offset: 1px; }
.lane-color { display: inline-block; width: 6px; height: 14px; margin-right: 7px; border-radius: 3px; vertical-align: -2px; }

.empty {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  padding: 22px;
  border: 1px solid #dce6d0;
  border-radius: 12px;
  background: #f6f9f0;
}
.empty > i {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid #e0e9ce;
  border-radius: 11px;
  background: #edf4df;
  color: var(--olive);
  font-size: 1.2rem;
}
.empty-message { flex: 1 1 15rem; display: grid; gap: 4px; color: var(--heading); }
.empty-message small { color: #56637a; }

.board { position: relative; display: flex; max-height: 62vh; overflow: auto; border: 1px solid #cfd8c6; border-radius: 12px; background: #fff; }
.board:focus-visible { outline: 2px solid #9cc10a; outline-offset: 1px; }
.labels { position: sticky; left: 0; z-index: 6; flex: 0 0 var(--label-w); width: var(--label-w); height: max-content; box-sizing: border-box; background: #fff; border-right: 1px solid #cfd8c6; }
.corner { position: sticky; top: 0; z-index: 7; display: flex; flex-direction: column; justify-content: center; height: 54px; padding: 0 12px; box-sizing: border-box; background: #f3f8e6; border-bottom: 1px solid #cfd8c6; }
.corner small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #56637a; }
.label { display: flex; flex-direction: column; justify-content: center; gap: 1px; padding: 0 12px; box-sizing: border-box; border-bottom: 1px solid var(--rule); overflow: hidden; }
.label strong, .label small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.label strong { font-size: .92rem; }
.label small { color: #56637a; font-size: .8rem; }
.label:nth-child(odd), .lane:nth-child(odd) { background: #f7faf6; }
.quality-label { border-bottom-color: #dce3db; background: #faf8ff !important; }
.quality-label i { color: #6941b8; }
.quality-key { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; font-size: .84rem; }
.quality-key span { display: inline-flex; align-items: center; gap: 8px; }
.quality-key span i { width: 11px; height: 11px; box-sizing: border-box; border: 2px solid #6941b8; border-radius: 2px; transform: rotate(45deg); }
.quality-key .real i { border-style: solid; border-color: #22774a; background: #22774a; }
.quality-key small { color: #56637a; }
.canvas { position: relative; flex: none; height: max-content; }
.axis { position: sticky; top: 0; z-index: 5; height: 54px; box-sizing: border-box; background: #f8fbf1; border-bottom: 1px solid #cfd8c6; }
.day { position: absolute; top: 0; height: 26px; box-sizing: border-box; border-left: 1px solid #b9c7a5; }
.day span { position: sticky; left: calc(var(--label-w) + 4px); display: inline-block; padding: 4px 8px; color: #35502a; font-size: .84rem; font-weight: 700; text-transform: capitalize; white-space: nowrap; }
.day.today { background: #e7f2c4; }
.tick { position: absolute; bottom: 5px; transform: translateX(-50%); color: #445369; font-size: .8rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.tick.first { transform: translateX(5px); }
.lane { position: relative; box-sizing: border-box; border-bottom: 1px solid var(--rule); }
.grid-line { position: absolute; inset-block: 0; width: 1px; background: #64748b1f; }
.grid-line.start { background: #b9c7a5; }
.link { position: absolute; border-top: 2px dotted #7f8ea3; }

.bar { position: absolute; display: flex; align-items: center; height: 54px; padding: 0 7px 0 12px; box-sizing: border-box; border: 1px solid transparent; border-radius: 6px; overflow: clip; font: inherit; text-align: left; cursor: pointer; transition: opacity .15s; }
.bar-text { position: sticky; left: calc(var(--label-w) + 12px); display: grid; min-width: 0; line-height: 1.22; white-space: nowrap; }
.bar-text > * { overflow: hidden; text-overflow: ellipsis; }
.bar-text strong { font-size: .84rem; font-weight: 700; }
.bar-text span { font-size: .82rem; }
.bar-text small { font-size: .76rem; font-variant-numeric: tabular-nums; }
.bar.running, .dot.running { background: #147452; color: #fff; }
.bar.assigned, .dot.assigned { background: #d7e1ef; border: 1px solid #7d9cc9; color: #263a57; }
.bar.proposal, .dot.proposal { background: #fff; border: 1.5px dashed #3f6bb0; color: #274a80; }
.bar.conflict, .dot.conflict { background: #ffe2dc; border: 1.5px solid #bc2638; color: #822821; }
.bar-test { position: absolute; inset-block: 0; background: #dccff5; border-left: 2px solid #6941b8; }
.bar.running .bar-test { background: #6941b8; border-left-color: #fff; }
.bar-quality { position: relative; margin-left: auto; padding-left: 5px; }
.bar-quality.mini { flex-direction: column; }
.test-key { flex-wrap: wrap; gap: 4px 18px; }
.test-key span i.test { width: 14px; height: 11px; border: 0; border-radius: 3px; transform: none; background: #6941b8; }
.bar.tight { justify-content: center; padding: 0 0 0 5px; }
/* La franja dice de qué orden es; el relleno y el borde siguen diciendo el estado. */
.stripe { position: absolute; inset-block: 0; left: 0; width: min(6px, 60%); border-right: 1px solid #fff; }
.bar-text em { font-style: normal; font-weight: 500; opacity: .85; }
.bar.dim { opacity: .38; }
.bar.same { box-shadow: 0 0 0 2px #c5dc73; }
.bar:hover, .bar.picked, .bar:focus-visible { outline: 2px solid #253549; outline-offset: 1px; z-index: 2; }
/* Espera del proceso: rayada y sin aspecto de botón, porque no es trabajo. El borde lleva el color de su orden. */
.wait { position: absolute; display: flex; align-items: center; height: 18px; padding: 0 6px; box-sizing: border-box; border: 1px solid #c3cbd6; border-left: 4px solid var(--order); border-radius: 4px; background: repeating-linear-gradient(135deg, #eef1f5 0 5px, #fff 5px 10px); color: #3c4a5e; font-size: .74rem; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: clip; }
.wait span { position: sticky; left: calc(var(--label-w) + 8px); padding: 0 3px; border-radius: 3px; background: #ffffffd9; }
.wait.dim { opacity: .38; }
.mark { position: absolute; right: 6px; top: 6px; color: #b86e00; font-size: .78rem; }
.now, .hover-line { position: absolute; top: 54px; bottom: 0; pointer-events: none; }
.now { z-index: 4; width: 2px; background: #bf2638; }
.hover-line { z-index: 3; width: 1px; background: #55637a; }
.hover-time { position: absolute; bottom: 3px; z-index: 1; transform: translateX(-50%); padding: 2px 7px; border-radius: 6px; background: #253549; color: #fff; font-size: .78rem; font-weight: 700; font-variant-numeric: tabular-nums; pointer-events: none; }

.assign-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding: 8px 12px; border: 1px solid #e3e8d4; border-radius: 10px; background: #fbfdf6; }
.pending { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: .86rem; }
.pending li { display: flex; flex-wrap: wrap; gap: 2px 10px; }
.pending small { color: #56637a; }

.d-head { display: flex; align-items: center; gap: 10px; font-size: 1.1rem; }
.detail { display: grid; gap: 14px; }
.d-title strong { display: block; font-size: 1.05rem; }
.d-title small, .detail dt, .d-links small { color: #56637a; }
.detail dl { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 0; padding: 14px; border-radius: 10px; background: #f5f8ef; }
.detail dl .wide { grid-column: 1 / -1; }
.detail dt { font-size: .8rem; }
.detail dd { margin: 0; font-weight: 600; }
.d-links { display: grid; gap: 6px; }
.d-links h4 { margin: 0; font-size: .88rem; }
.d-links button { display: grid; padding: 8px 10px; border: 1px solid #e3e7e4; border-radius: 8px; background: #fff; font: inherit; text-align: left; cursor: pointer; }
.d-links button:hover { border-color: #9cc10a; }
.d-foot { display: grid; gap: 10px; width: 100%; }
.d-line { height: 2px; background: #9cc10a; }
.d-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
@media (max-width: 720px) {
  .timeline { --label-w: 130px; padding-inline: 8px; }
  .tools { padding: 10px; }
  .toolbar-refresh { margin-inline-start: 0; }
  .matrix { grid-template-columns: minmax(8rem, 10rem) repeat(7, 5.15rem); }
  .empty { padding: 14px; }
}
</style>
