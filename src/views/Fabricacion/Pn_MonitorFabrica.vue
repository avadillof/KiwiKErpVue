<template>
  <section class="monitor">
    <div class="monitor-bar">
      <div class="monitor-title">
        <i class="pi pi-sliders-h"></i>
        <div>
          <strong>Monitor de fábrica</strong>
          <small>Qué hace cada máquina ahora y qué le toca después, según el plan calculado.</small>
        </div>
      </div>
      <div class="monitor-controls">
        <SelectButton v-if="sim" v-model="viewMode" :options="viewOptions" optionLabel="label" optionValue="value" :allowEmpty="false" class="view-switch" aria-label="Plan que se muestra" />
        <Button label="Incidencia" icon="pi pi-exclamation-triangle" size="small" severity="danger" outlined @click="incidentVisible = true" />
        <Button :label="simOpen ? 'Ocultar simulador' : 'Simulador'" icon="pi pi-compass" size="small" :outlined="!simOpen" severity="warn" @click="simOpen = !simOpen" />
        <SelectButton v-model="mode" :options="modeOptions" optionLabel="label" optionValue="value" :allowEmpty="false" class="mode-switch" aria-label="Ver por">
          <template #option="{ option }"><i :class="option.icon"></i><span>{{ option.label }}</span></template>
        </SelectButton>
        <SelectButton v-model="days" :options="dayOptions" optionLabel="label" optionValue="value" :allowEmpty="false" />
        <div class="zoom" title="Escala del tiempo (también Ctrl + rueda del ratón)">
          <Button icon="pi pi-search-minus" text rounded size="small" title="Alejar" :disabled="pph <= MIN_PPH" @click="zoomBy(1 / 1.35)" />
          <Slider v-model="zoomValue" :min="0" :max="100" class="zoom-slider" />
          <Button icon="pi pi-search-plus" text rounded size="small" title="Acercar" :disabled="pph >= MAX_PPH" @click="zoomBy(1.35)" />
          <Button icon="pi pi-arrows-h" text rounded size="small" title="Ajustar todo el periodo al ancho" @click="fit" />
        </div>
        <span class="auto" :class="{ on: auto }" title="Actualizar cada 30 segundos" @click="auto = !auto">
          <i class="pi" :class="auto ? 'pi-sync pi-spin' : 'pi-pause'"></i>{{ auto ? "En vivo" : "Pausado" }}
        </span>
        <Button icon="pi pi-refresh" text rounded title="Actualizar" :loading="loading" @click="load(true)" />
        <Button icon="pi pi-bullseye" text rounded title="Ir a ahora" @click="scrollToNow(true)" />
      </div>
    </div>

    <div class="legend">
      <span class="stat run"><i class="dot run"></i><b>{{ stats.run }}</b> en curso</span>
      <span class="stat pause"><i class="dot pause"></i><b>{{ stats.pause }}</b> pausadas</span>
      <span class="stat ready"><i class="dot ready"></i><b>{{ stats.ready }}</b> listas</span>
      <span class="stat wait"><i class="dot wait"></i><b>{{ stats.wait }}</b> esperan a otras fases</span>
      <span class="stat late" :class="{ none: !stats.late }"><i class="dot late"></i><b>{{ stats.late }}</b> con la OF tarde</span>
      <span class="stat unassigned" :class="{ none: !stats.unassigned }"><i class="pi pi-exclamation-circle"></i><b>{{ stats.unassigned }}</b> sin máquina</span>
      <span class="legend-shift"><i class="dot shift"></i>Hay operarios (turno)</span>
      <span v-if="shareStats.pairs" class="stat share" title="Aviso, el plan no cambia: OT de la misma máquina, artículo, operación y ruta que pueden ir seguidas y reutilizar la preparación.">
        <i class="pi pi-link"></i><b>{{ shareStats.pairs }}</b> OT pueden compartir preparación · ahorro estimado {{ shareStats.minutes }} min<template v-if="shareStats.already"> ({{ shareStats.alreadyMinutes }} min en OT que ya van seguidas)</template>
      </span>
    </div>

    <article v-if="incidents.length" class="incidents">
      <header><i class="pi pi-exclamation-triangle"></i><strong>Incidencias abiertas ({{ incidents.length }})</strong><small>El plan no cuenta con estos recursos mientras estén abiertas.</small></header>
      <ul>
        <li v-for="inc in incidents" :key="inc.id">
          <i :class="inc.kind === 'MACHINE' ? 'pi pi-cog' : 'pi pi-user'"></i>
          <span class="inc-text"><strong>{{ inc.resource ?? (inc.kind === "MACHINE" ? "Máquina" : "Operario") }}</strong>
            <small>{{ inc.kind === "MACHINE" ? "parada" : "ausente" }} desde {{ fmt(inc.from) }} · {{ inc.to ? `hasta ${fmt(inc.to)}` : "sin fecha de fin conocida" }} · {{ inc.reason }}{{ inc.by ? ` (${inc.by})` : "" }}</small></span>
          <template v-if="closingId === inc.id">
            <Button label="Confirmar cierre" size="small" severity="danger" :loading="closing" @click="closeIncidentNow(inc.id)" />
            <Button label="Cancelar" size="small" text severity="secondary" :disabled="closing" @click="closingId = null" />
          </template>
          <Button v-else label="Cerrar incidencia" icon="pi pi-check-circle" size="small" outlined severity="secondary" @click="closingId = inc.id" />
        </li>
      </ul>
    </article>
    <div v-if="sim && viewMode !== 'actual'" class="sim-banner">
      <i class="pi pi-compass"></i>
      <span><strong>Simulación:</strong> {{ viewMode === "compare" ? "se muestra el escenario; el contorno discontinuo marca dónde estaba cada fase en el plan actual." : "se muestra el plan del escenario." }} No se ha modificado nada.</span>
      <span v-if="viewMode === 'compare'" class="sim-key"><i class="key better"></i>termina antes <i class="key worse"></i>termina después <i class="key moved"></i>cambia de sitio</span>
    </div>
    <Simulador v-if="simOpen" :days="7" @close="simOpen = false" @result="onSimResult" />

    <div v-if="error" class="monitor-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>

    <div v-if="data" class="sequencer">
      <div class="labels" :style="{ paddingTop: `${axisHeight}px` }">
        <div v-for="(l, i) in lanes" :key="l.id" class="label-row" :class="{ busy: runningOf(l), odd: i % 2 === 1 }" :style="{ height: `${laneHeightOf(l)}px` }">
          <span class="led" :class="ledClass(l)"></span>
          <div class="label-text">
            <strong :title="l.label">{{ l.label }}</strong>
            <span class="state-pill" :class="ledClass(l)">{{ laneState(l) }}</span>
            <small>{{ l.sub }}</small>
            <small class="crew"><i :class="mode === 'machines' ? 'pi pi-users' : 'pi pi-cog'"></i>{{ l.crew }}</small>
          </div>
        </div>
        <div v-if="!lanes.length" class="label-row"><div class="label-text"><strong>{{ mode === "machines" ? "Sin máquinas activas" : "Sin operarios autorizados" }}</strong></div></div>
      </div>

      <div ref="scroller" class="scroller" @scroll.passive="hideTipNow" @mousemove="onMove" @mouseleave="hoverX = null" @wheel="onWheel">
        <div class="canvas" :style="{ width: `${width}px` }">
          <div class="axis" :style="{ height: `${axisHeight}px` }">
            <div v-for="d in dayCells" :key="d.key" class="day-cell" :style="{ left: `${d.x}px`, width: `${24 * pph}px` }" :class="{ today: d.today, weekend: d.weekend }">{{ d.label }}</div>
            <span v-for="t in ticks" :key="t.x" class="tick" :style="{ left: `${t.x}px` }">{{ t.label }}</span>
          </div>

          <div class="time-grid" :style="{ backgroundSize: `${pph * gridHours}px 100%` }">
            <div v-for="(l, i) in lanes" :key="l.id" class="lane" :data-lane="l.id" :class="{ odd: i % 2 === 1 }" :style="{ height: `${laneHeightOf(l)}px` }">
              <i v-for="(w, n) in l.windows" :key="n" class="shift" :style="winStyle(w)"></i>
              <i v-for="(w, n) in l.downs ?? []" :key="'d' + n" class="down" :style="winStyle(w)" title="Máquina parada en el escenario"></i>
              <i v-for="g in ghostsOf(l)" :key="'g' + g.pkid" class="ghost" :style="barStyle(g)" @mouseenter="showTip($event, 'ghost', g)" @mousemove="moveTip($event, 'ghost', g)" @mouseleave="hideTip"></i>
              <template v-for="j in l.jobs" :key="'c' + j.pkid">
                <i v-for="(g, n) in gapsOf(j, l)" :key="'o' + n" class="off-shift" :style="{ left: `${g.abs}px`, width: `${g.width}px`, top: `${11 + 27 + (packing.get(l.id)?.rows.get(j.pkid) ?? 0) * laneHeight}px` }"
                  @mouseenter="showTip($event, 'gap', j)" @mousemove="moveTip($event, 'gap', j)" @mouseleave="hideTip"></i>
              </template>
              <button v-for="j in l.jobs" :key="j.pkid" class="bar" :class="barClass(j)" :style="barStyleIn(j, l)" type="button"
                @mouseenter="showTip($event, 'job', j)" @mousemove="moveTip($event, 'job', j)" @mouseleave="hideTip" @focus="showTip($event, 'job', j, 0)" @blur="hideTip" @click="hideTipNow(); pick(j)">
                <span v-if="barWidth(j) > 22" class="bar-text"><strong>{{ barWidth(j) > 118 ? j.code : shortCode(j) }}</strong><small v-if="j.operation && barWidth(j) > 56" class="bar-op">{{ j.operation }}</small><small v-if="mode === 'machines' && barWidth(j) > 150" class="bar-time bar-who"><i class="pi pi-user"></i>{{ barWho(j) }}<template v-if="barWidth(j) > 330"> · {{ barTimes(j) }}</template></small><small v-else-if="mode === 'machines' && barWidth(j) > 118">{{ j.productCode }}</small><small v-else-if="mode === 'operators' && barWidth(j) > 118" class="bar-time">{{ j.resource ?? j.productCode }}<template v-if="barWidth(j) > 190"> · {{ barTimes(j) }}</template></small></span>
                <i v-if="isBlocked(j)" class="pi pi-lock bar-lock"></i><i v-else-if="late(j)" class="pi pi-flag-fill flag"></i>
              </button>
              <template v-for="j in l.jobs" :key="'s' + j.pkid">
                <span v-for="(x, n) in tailsOf(j, l)" :key="'t' + n" class="seg-label" :style="{ left: `${x}px`, top: `${11 + (packing.get(l.id)?.rows.get(j.pkid) ?? 0) * laneHeight}px`, color: tailColor(j) }">
                  <strong>{{ j.code }}</strong><small v-if="j.operation" class="seg-op">{{ j.operation }}</small><small>{{ j.productCode }}</small>
                </span>
              </template>
            </div>
          </div>

          <div v-if="nowX > 0" class="past" :style="{ width: `${Math.min(nowX, width)}px`, top: `${axisHeight}px` }"></div>
          <div v-if="nowX >= 0 && nowX <= width" class="now" :style="{ left: `${nowX}px` }"><span>{{ nowLabel }}</span></div>
          <div v-if="hoverX !== null" class="hover" :style="{ left: `${hoverX}px` }"><span>{{ hoverLabel }}</span></div>
        </div>
      </div>
    </div>

    <div v-else-if="loading" class="monitor-empty"><i class="pi pi-spin pi-spinner"></i> Cargando el monitor…</div>

    <Teleport to="body">
    <div v-if="tip && tipOpen" ref="tipBox" class="job-popover" :class="{ clickable: tip.kind === 'job' }" :style="tipStyle" @mouseenter="clearTipTimer" @mouseleave="hideTip" @click="onTipClick">
      <div class="job-pop">
        <template v-if="tip.kind === 'job'">
          <header class="job-pop-head">
            <div>
              <strong>{{ tip.job.code }}</strong>
              <small>{{ tip.job.operation ?? "Fase sin nombre" }}</small>
            </div>
            <Tag :severity="statusSeverity(shownStatus(tip.job))" :value="WORK_ORDER_STATUS_LABELS[shownStatus(tip.job)] ?? shownStatus(tip.job)" />
          </header>
          <p class="job-pop-where">{{ tip.job.orderCode }} · <span class="code-pill">{{ tip.job.productCode }}</span></p>
          <table class="job-pop-table">
            <tbody>
              <tr><td><i class="pi pi-cog"></i>Máquina</td><td>{{ tip.job.resource ?? "Sin máquina" }}</td></tr>
              <tr><td><i class="pi pi-users"></i>Operarios</td><td :class="{ 'is-warn': !(tip.job.operators ?? []).length }">{{ barWho(tip.job) }} <small>({{ (tip.job.operators ?? []).length }}/{{ tip.job.operatorsNeeded ?? 1 }})</small></td></tr>
              <tr><td><i class="pi pi-play"></i>{{ tip.job.status === "IN_PROGRESS" ? "Inicio real" : "Inicio" }}</td><td>{{ fmt(barStart(tip.job)) }}</td></tr>
              <tr><td><i class="pi pi-stop"></i>Fin previsto</td><td>{{ fmt(barEnd(tip.job)) }}</td></tr>
              <tr><td><i class="pi pi-stopwatch"></i>Duración</td><td>{{ durationLabel(tip.job) }}</td></tr>
              <tr class="is-strong"><td><i class="pi pi-flag"></i>Fin de la OF</td><td :class="{ 'is-bad': late(tip.job) }">{{ fmt(tip.job.orderFinish) }}</td></tr>
              <tr v-if="tip.job.targetDate"><td><i class="pi pi-calendar"></i>Objetivo</td><td>{{ tip.job.targetDate.split("-").reverse().join("/") }}</td></tr>
            </tbody>
          </table>
          <div v-if="tipRoute.steps.length > 1" class="job-route">
            <p class="job-route-title"><i class="pi pi-sitemap"></i> Camino de la OF <small>fase {{ tipRoute.index + 1 }} de {{ tipRoute.total }}</small></p>
            <ol>
              <li v-if="tipRoute.hiddenBefore" class="route-more">… {{ tipRoute.hiddenBefore }} fase(s) anteriores</li>
              <li v-for="step in tipRoute.steps" :key="step.job.pkid" :class="['route-step', step.rel, `st-${step.job.status.toLowerCase()}`]">
                <i class="route-dot"></i>
                <div class="route-body">
                  <strong>{{ step.job.operation ?? step.job.code }}<em v-if="step.rel === 'before'">viene de</em><em v-else-if="step.rel === 'after'">sigue</em><em v-else>esta fase</em></strong>
                  <small>{{ step.job.resource ?? "Sin máquina" }} · {{ fmt(barStart(step.job)) }} → {{ (barEnd(step.job) ?? "").substring(11, 16) || "—" }}</small>
                </div>
              </li>
              <li v-if="tipRoute.hiddenAfter" class="route-more">… {{ tipRoute.hiddenAfter }} fase(s) posteriores</li>
              <li class="route-end" :class="{ 'is-bad': late(tip.job) }"><i class="pi pi-flag-fill"></i> Fin de la OF · {{ fmt(tip.job.orderFinish) }}</li>
            </ol>
          </div>
          <div v-if="isBlocked(tip.job)" class="job-block">
            <p class="job-block-title"><i class="pi pi-lock"></i> Bloqueada: no puede empezar todavía</p>
            <ul>
              <li v-for="(reason, n) in blockInfo(tip.job)?.reasons ?? []" :key="n">{{ reason }}</li>
            </ul>
            <p v-if="blockInfo(tip.job)?.canStartAt" class="job-block-when"><i class="pi pi-clock"></i> Podrá iniciar el {{ fmt(blockInfo(tip.job)?.canStartAt) }}</p>
          </div>
          <p v-if="late(tip.job)" class="job-pop-note is-bad"><i class="pi pi-flag-fill"></i> La OF acabaría {{ tip.job.lateDays }} d después del objetivo.</p>
          <p v-if="shareNote(tip.job)" class="job-pop-note is-share"><i class="pi pi-link"></i> {{ shareNote(tip.job) }}</p>
          <p v-if="(tip.job.finalWaitMinutes ?? 0) > 0" class="job-pop-note"><i class="pi pi-clock"></i> Espera final de la OF: {{ Math.round(tip.job.finalWaitMinutes ?? 0) }} min.</p>
          <p v-if="tip.job.segments && tip.job.segments.length > 1" class="job-pop-note"><i class="pi pi-moon"></i> Se para fuera de turno y sigue en el siguiente.</p>
          <p v-if="tipBefore" class="job-pop-note is-moved"><i class="pi pi-history"></i> Plan actual: {{ tipBefore.resource ?? "sin máquina" }}, {{ fmt(tipBefore.start) }} → {{ fmt(tipBefore.end) }}</p>
          <p v-if="tip.job.issue" class="job-pop-note is-bad"><i class="pi pi-exclamation-triangle"></i> {{ tip.job.issue }}</p>
          <footer class="job-pop-foot">Clic para ver el detalle y las acciones</footer>
        </template>
        <template v-else-if="tip.kind === 'ghost'">
          <header class="job-pop-head"><div><strong>{{ tip.job.code }}</strong><small>Posición en el plan actual</small></div></header>
          <table class="job-pop-table">
            <tbody>
              <tr><td><i class="pi pi-cog"></i>Máquina</td><td>{{ tip.job.resource ?? "Sin máquina" }}</td></tr>
              <tr><td><i class="pi pi-play"></i>Inicio</td><td>{{ fmt(barStart(tip.job)) }}</td></tr>
              <tr><td><i class="pi pi-stop"></i>Fin previsto</td><td>{{ fmt(barEnd(tip.job)) }}</td></tr>
            </tbody>
          </table>
        </template>
        <template v-else>
          <header class="job-pop-head"><div><strong>{{ tip.job.code }}</strong><small>Fuera de turno</small></div></header>
          <p class="job-pop-note"><i class="pi pi-moon"></i> La fase se para y sigue en el siguiente turno.</p>
        </template>
      </div>
    </div>
    </Teleport>

    <article v-if="picked" class="picked">
      <header>
        <Tag :severity="statusSeverity(shownStatus(picked))" :value="WORK_ORDER_STATUS_LABELS[shownStatus(picked)] ?? shownStatus(picked)" />
        <strong>{{ picked.code }}</strong>
        <Tag v-if="picked.operation" class="phase-tag" icon="pi pi-cog" :value="picked.operation" />
        <span class="muted">{{ picked.orderCode }} · {{ picked.productCode }}</span>
        <Button icon="pi pi-times" text rounded size="small" severity="secondary" title="Cerrar" @click="picked = null" />
      </header>
      <div class="picked-grid">
        <div><small>Máquina</small><span>{{ picked.resource ?? "—" }}</span></div>
        <div><small>Inicio</small><span>{{ fmt(picked.status === "IN_PROGRESS" && picked.startedAt ? picked.startedAt : picked.start) }}</span></div>
        <div><small>Fin previsto</small><span>{{ fmt(picked.end) }}</span></div>
        <div><small>Operarios</small><span>{{ picked.operators?.length ? picked.operators.join(", ") : "—" }} (necesarios: {{ picked.operatorsNeeded ?? 1 }})</span></div>
        <div><small>Fin de la OF</small><span>{{ fmt(picked.orderFinish) }}</span><em v-if="(picked.finalWaitMinutes ?? 0) > 0" class="final-wait" title="La OF acaba cuando termina la última fase más su espera.">Espera final: {{ Math.round(picked.finalWaitMinutes ?? 0) }} min · última fase hasta {{ fmt(picked.lastPhaseEnd ?? null) }}</em></div>
        <div><small>Objetivo</small><span>{{ picked.targetDate ? picked.targetDate.split("-").reverse().join("/") : "—" }}</span></div>
      </div>
      <p v-if="pickedBefore" class="picked-before"><i class="pi pi-history"></i> Plan actual: {{ pickedBefore.resource ?? "sin máquina" }}, {{ fmt(pickedBefore.start) }} → {{ fmt(pickedBefore.end) }}{{ pickedBefore.operators?.length ? ` · ${pickedBefore.operators.join(", ")}` : "" }}</p>
      <div v-if="isBlocked(picked)" class="job-block">
        <p class="job-block-title"><i class="pi pi-lock"></i> Bloqueada: no puede empezar todavía</p>
        <ul><li v-for="(reason, n) in blockInfo(picked)?.reasons ?? []" :key="n">{{ reason }}</li></ul>
      </div>
      <p v-if="shareNote(picked)" class="picked-share"><i class="pi pi-link"></i> {{ shareNote(picked) }}</p>
      <p v-if="late(picked)" class="picked-late"><i class="pi pi-flag-fill"></i> La OF acabaría {{ picked.lateDays }} día(s) después del objetivo.</p>
      <div class="picked-actions">
        <Button v-for="action in pickedActions" :key="action" :label="WORK_ORDER_ACTIONS[action].label" :icon="WORK_ORDER_ACTIONS[action].icon" size="small"
          :severity="action === 'FINISH' ? 'success' : action === 'PAUSE' ? 'warn' : 'primary'" outlined @click="emit('act', picked.pkid, action)" />
        <Button v-if="picked.canPin" :label="picked.pinnedMachineId || picked.crewFixed ? 'Cambiar máquina y operarios' : 'Fijar máquina y operarios'" icon="pi pi-wrench" size="small" text :severity="picked.machineId ? 'secondary' : 'warn'" @click="openPin(picked)" />
        <Button label="Ver OF y trazabilidad" icon="pi pi-sitemap" size="small" text @click="emit('open-order', picked.orderId)" />
        <Button v-if="canAssign(picked)" :label="picked.machineId ? 'Cambiar centro de trabajo' : 'Asignar centro de trabajo'" icon="pi pi-cog" size="small" text :severity="picked.machineId ? 'secondary' : 'warn'" @click="openAssign(picked)" />
      </div>
    </article>

    <article v-if="data && data.unassigned.length" class="unassigned">
      <header><i class="pi pi-exclamation-circle"></i><strong>Sin máquina asignada ({{ data.unassigned.length }})</strong></header>
      <ul>
        <li v-for="j in data.unassigned" :key="j.pkid" @click="pick(j)">
          <strong>{{ j.code }}</strong> <span class="muted">{{ j.orderCode }} · {{ j.productCode }}</span>
          <small>{{ j.issue ?? (j.noTimes ? "Sin tiempos (preparación y tiempo por unidad): el plan no puede darle duración." : "Sin máquina.") }}</small>
          <Button v-if="j.canPin" label="Fijar máquina y operarios" icon="pi pi-wrench" size="small" severity="warn" outlined class="assign-btn" @click.stop="openPin(j)" />
          <Button v-if="canAssign(j)" label="Asignar centro de trabajo" icon="pi pi-cog" size="small" severity="warn" outlined class="assign-btn" @click.stop="openAssign(j)" />
        </li>
      </ul>
    </article>
    <ResumenSecuenciador :data="data" />
    <Incidencia v-model="incidentVisible" @created="onIncidentChanged" />
    <AsignarCentro v-model="assignVisible" :workOrderId="assignId" @assigned="onAssigned" />
    <FijarMaquina v-model="pinVisible" :workOrderId="pinId" @pinned="onAssigned" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import SelectButton from "primevue/selectbutton";
import Slider from "primevue/slider";
import Tag from "primevue/tag";
import AsignarCentro from "./Dlg_AsignarCentro.vue";
import FijarMaquina from "./Dlg_FijarMaquina.vue";
import Simulador from "./Pn_Simulador.vue";
import Incidencia from "./Dlg_Incidencia.vue";
import ResumenSecuenciador from "./Pn_ResumenSecuenciador.vue";
import { closeIncident, listIncidents, type Incident, type SimResult } from "@/services/Fabricacion/simulatorApi";
import { WORK_ORDER_ACTIONS, WORK_ORDER_STATUS_LABELS, ordGet, ordMessage, type WorkOrderAction, type WorkOrderRow } from "@/services/Fabricacion/ordersApi";
import { monitorPrefs } from "@/services/Fabricacion/boardPrefs";

const emit = defineEmits<{ (e: "open-order", orderId: number): void; (e: "assigned", workOrderId: number): void; (e: "act", workOrderId: number, action: WorkOrderAction): void }>();

interface SetupShare { afterId: number; afterCode: string; savingMinutes: number; between: number; consecutive: boolean }
interface SetupShareNext { nextId: number; nextCode: string; savingMinutes: number; between: number; consecutive: boolean }
interface MonitorJob {
  pkid: number; code: string; orderId: number; orderCode: string; productCode: string; operation: string | null;
  resource: string | null; machineId: number | null; start: string | null; end: string | null; startedAt: string | null; status: string;
  operators: string[]; operatorsNeeded: number; orderFinish: string | null; lastPhaseEnd?: string | null; finalWaitMinutes?: number; targetDate: string | null; lateDays: number | null; issue: string | null;
  canPin?: boolean; noTimes?: boolean; pinnedMachineId?: number | null; crewFixed?: boolean; segments?: [string, string][];
  setupShare?: SetupShare; setupShareNext?: SetupShareNext;
}
interface MonitorMachine { id: number; label: string; maxOperators: number; operators: string[]; windows: [string, string][]; downtimes?: [string, string][]; jobs: MonitorJob[] }
interface Lane { id: string; label: string; sub: string; crew: string; jobs: MonitorJob[]; windows: [string, string][]; downs?: [string, string][] }
interface MonitorData { from: string; to: string; now: string; machines: MonitorMachine[]; unassigned: MonitorJob[] }

const days = ref(1);
/** Cada fila del monitor es una máquina o una persona. */
type Mode = "machines" | "operators";
const mode = ref<Mode>("machines");
const modeOptions = [{ label: "Máquinas", value: "machines", icon: "pi pi-cog" }, { label: "Operarios", value: "operators", icon: "pi pi-users" }];
const dayOptions = [{ label: "1 día", value: 1 }, { label: "3 días", value: 3 }, { label: "7 días", value: 7 }];
const MIN_PPH = 4;
/** Máximo acercamiento: a esta escala una fase de 30 min mide ~800 px y se leen el código, la descripción y el resto de datos. */
const MAX_PPH = 1600;
/** Escala por defecto: se leen las horas (y los cuartos de hora) sin acercar. */
const DEFAULT_PPH = 400;
const pph = ref(DEFAULT_PPH);
/** Paso de la rejilla en horas: el más pequeño que deja al menos 56 px entre marcas. */
const STEPS = [1 / 12, 1 / 6, 0.25, 0.5, 1, 2, 3, 4, 6, 12, 24];
const gridHours = computed(() => STEPS.find((step) => step * pph.value >= 56) ?? 24);
// El deslizador es logarítmico: 0 = más alejado, 100 = más cerca.
const zoomValue = computed({
  get: () => Math.round((Math.log(pph.value / MIN_PPH) / Math.log(MAX_PPH / MIN_PPH)) * 100),
  set: (value: number) => setZoom(MIN_PPH * Math.pow(MAX_PPH / MIN_PPH, value / 100)),
});
const axisHeight = 54;
const laneHeight = 76;

const live = ref<MonitorData | null>(null);
// Simulador: con un resultado se puede ver el plan actual, el del escenario o la comparación de ambos.
type ViewMode = "actual" | "scenario" | "compare";
const viewMode = ref<ViewMode>("actual");
const viewOptions = [{ label: "Actual", value: "actual" }, { label: "Escenario", value: "scenario" }, { label: "Comparar", value: "compare" }];
const simOpen = ref(false);
const sim = ref<SimResult<MonitorData> | null>(null);
const data = computed<MonitorData | null>(() => (sim.value && viewMode.value !== "actual" ? sim.value.scenario : live.value));
// Incidencias abiertas (máquina averiada, operario que se marcha): se ven aquí y se cierran cuando el recurso vuelve.
const incidents = ref<Incident[]>([]);
const incidentVisible = ref(false);
const closingId = ref<number | null>(null);
const closing = ref(false);
async function loadIncidents() {
  try { incidents.value = await listIncidents(); } catch { /* el monitor sigue funcionando sin la lista */ }
}
async function onIncidentChanged() {
  sim.value = null;
  viewMode.value = "actual";
  await Promise.all([load(true), loadIncidents()]);
  emit("assigned", 0);
}
async function closeIncidentNow(id: number) {
  closing.value = true;
  try {
    await closeIncident(id);
    closingId.value = null;
    await onIncidentChanged();
  } catch (e) {
    error.value = `No se pudo cerrar la incidencia. ${ordMessage(e)}`;
  } finally {
    closing.value = false;
  }
}
function onSimResult(result: SimResult | null) {
  sim.value = result as SimResult<MonitorData> | null;
  viewMode.value = result ? "compare" : "actual";
  picked.value = null;
}
const loading = ref(false);
const error = ref("");
const auto = ref(true);
const picked = ref<MonitorJob | null>(null);
// Acciones que el servidor permite ahora mismo sobre la OT elegida (iniciar, parte, pausar, reanudar, terminar).
const pickedActions = ref<WorkOrderAction[]>([]);
async function loadPickedActions() {
  const id = picked.value?.pkid;
  pickedActions.value = [];
  if (!id) return;
  try {
    const row = await ordGet<WorkOrderRow>(`/WebGetManufacturingWorkOrder/${id}`);
    if (picked.value?.pkid === id) pickedActions.value = row.actions ?? [];
  } catch {
    pickedActions.value = [];
  }
}
watch(() => [picked.value?.pkid, picked.value?.status], () => void loadPickedActions());
// Fases bloqueadas (no se pueden iniciar todavía): se reutiliza el mismo cálculo de «Bloqueadas» del Tablero de taller.
interface BlockInfo { reasons: string[]; canStartAt: string | null }
const blockedMap = ref<Map<number, BlockInfo>>(new Map());
async function loadBlocked() {
  try {
    const next = new Map<number, BlockInfo>();
    for (let page = 0; page < 10; page++) {
      const res = await ordGet<{ content: { pkid: number; blockReasons?: string[]; canStartAt?: string | null }[]; totalPages: number }>("/WebGetManufacturingWorkOrders", { kpi: "BLOCKED", size: 200, page });
      for (const row of res.content ?? []) next.set(row.pkid, { reasons: row.blockReasons ?? [], canStartAt: row.canStartAt ?? null });
      if (page + 1 >= (res.totalPages ?? 1)) break;
    }
    blockedMap.value = next;
  } catch {
    blockedMap.value = new Map(); // sin permiso de tablero o sin datos: el monitor sigue sin marcar bloqueos
  }
}
const isBlocked = (j: MonitorJob) => (j.status === "PENDING" || j.status === "READY") && blockedMap.value.has(j.pkid);
const blockInfo = (j: MonitorJob) => blockedMap.value.get(j.pkid) ?? null;
/** Bloqueada y ya debería haber empezado (o empieza en las próximas 2 h): es la que merece llamar la atención. */
const isUrgent = (j: MonitorJob) => {
  const start = barStart(j);
  return !!start && !!data.value && t(start) <= t(data.value.now) + 2 * 3_600_000;
};
const scroller = ref<HTMLElement>();
const hoverX = ref<number | null>(null);
let timer: number | undefined;

const t = (value: string) => new Date(value).getTime();
const origin = computed(() => (data.value ? t(data.value.from) : 0));
const minutesToPx = (ms: number) => ((ms - origin.value) / 3_600_000) * pph.value;
const width = computed(() => days.value * 24 * pph.value);
const nowX = computed(() => (data.value ? minutesToPx(t(data.value.now)) : -1));
const nowLabel = computed(() => (data.value ? data.value.now.substring(11, 16) : ""));
const hoverLabel = computed(() => {
  if (hoverX.value === null || !data.value) return "";
  const moment = new Date(origin.value + (hoverX.value / pph.value) * 3_600_000);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(moment.getDate())}/${two(moment.getMonth() + 1)} ${two(moment.getHours())}:${two(moment.getMinutes())}`;
});

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const dayCells = computed(() => {
  if (!data.value) return [];
  return Array.from({ length: days.value }, (_, i) => {
    const d = new Date(origin.value + i * 86_400_000);
    return {
      key: i, x: i * 24 * pph.value, today: i === 0, weekend: d.getDay() === 0 || d.getDay() === 6,
      label: `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
    };
  });
});
const ticks = computed(() => {
  const step = gridHours.value;
  const out: { x: number; label: string }[] = [];
  for (let n = 0; n * step < days.value * 24 - 1e-9; n++) {
    const h = n * step;
    const hour = h % 24;
    const whole = Math.floor(hour);
    const minutes = Math.round((hour - whole) * 60);
    out.push({ x: h * pph.value, label: step < 1 ? `${String(whole).padStart(2, "0")}:${String(minutes).padStart(2, "0")}` : `${String(whole).padStart(2, "0")}h` });
  }
  return out;
});

const winStyle = (w: [string, string]) => {
  const left = Math.max(0, minutesToPx(t(w[0])));
  const right = Math.min(width.value, minutesToPx(t(w[1])));
  return { left: `${left}px`, width: `${Math.max(0, right - left)}px` };
};

const barStart = (j: MonitorJob) => (j.status === "IN_PROGRESS" && j.startedAt ? j.startedAt : j.start);
const barEnd = (j: MonitorJob) => {
  if (!j.end) return null;
  return j.status === "IN_PROGRESS" && data.value && t(j.end) < t(data.value.now) ? data.value.now : j.end;
};
const barLeft = (j: MonitorJob) => {
  const start = barStart(j);
  return start ? Math.max(0, minutesToPx(t(start))) : 0;
};
const barWidth = (j: MonitorJob) => {
  const start = barStart(j);
  const end = barEnd(j);
  if (!start || !end) return 0;
  const right = Math.min(width.value, minutesToPx(t(end)));
  return Math.max(10, right - barLeft(j));
};
const barStyle = (j: MonitorJob) => ({ left: `${barLeft(j)}px`, width: `${barWidth(j)}px` });
/** Tramos de la barra fuera de turno (sin nadie trabajando): la OT se para y continúa en la siguiente jornada. Posición relativa a la barra. */
const gapsOf = (j: MonitorJob, lane: Lane) => {
  // Lo normal: los tramos exactos que calcula el plan; los huecos son lo que hay entre uno y el siguiente.
  if (j.segments?.length) {
    const exact: { abs: number; width: number }[] = [];
    for (let i = 1; i < j.segments.length; i++) {
      const a = minutesToPx(t(j.segments[i - 1][1]));
      const b = minutesToPx(t(j.segments[i][0]));
      if (b - a >= 3) exact.push({ abs: a, width: b - a });
    }
    return exact;
  }
  const start = barStart(j);
  const end = barEnd(j);
  if (!start || !end || !lane.windows.length) return [];
  const from = t(start);
  const to = Math.min(t(end), data.value ? t(data.value.to) : t(end));
  const wins = lane.windows.map((w) => [t(w[0]), t(w[1])] as const).sort((a, b) => a[0] - b[0]);
  const gaps: { abs: number; width: number }[] = [];
  const push = (a: number, b: number) => {
    const w = minutesToPx(b) - minutesToPx(a);
    if (w >= 3) gaps.push({ abs: minutesToPx(a), width: w });
  };
  // Una OT en curso ya ha trabajado hasta ahora (quizá con horas extra): sólo lo que falta es plan y se corta por turnos.
  let cursor = j.status === "IN_PROGRESS" && data.value ? Math.max(from, t(data.value.now)) : from;
  for (const [ws, we] of wins) {
    if (we <= cursor) continue;
    if (ws >= to) break;
    if (ws > cursor) push(cursor, Math.min(ws, to));
    cursor = Math.max(cursor, we);
  }
  if (cursor < to) push(cursor, to);
  return gaps;
};
/** Fila (0, 1, …) de cada barra dentro de su línea: las que coinciden en el tiempo (máquina con varios operarios) se apilan en vez de taparse. */
const rowsOf = (l: Lane) => {
  const rows = new Map<number, number>();
  const ends: number[] = [];
  // Se empaqueta en píxeles (lo que se ve), no en minutos: una fase muy corta ocupa un ancho mínimo y no debe taparse con la siguiente.
  const placed = l.jobs
    .filter((j) => barStart(j) && barEnd(j))
    .map((j) => ({ j, a: barLeft(j), b: barLeft(j) + barWidth(j) }))
    .sort((x, y) => x.a - y.a || x.b - y.b);
  for (const x of placed) {
    let row = ends.findIndex((end) => end <= x.a + 0.5);
    if (row < 0) {
      row = ends.length;
      ends.push(x.b);
    } else {
      ends[row] = x.b;
    }
    rows.set(x.j.pkid, row);
  }
  return { rows, count: Math.max(1, ends.length) };
};
const packing = computed(() => new Map(lanes.value.map((l) => [l.id, rowsOf(l)] as const)));
const laneHeightOf = (l: Lane) => laneHeight * (packing.value.get(l.id)?.count ?? 1);
/** Inicio (px) de cada tramo posterior al primero que tenga sitio para escribir el código de la OT. */
const tailsOf = (j: MonitorJob, l: Lane) => {
  const right = barLeft(j) + barWidth(j);
  return gapsOf(j, l).map((g) => g.abs + g.width + 8).filter((x) => right - x > 70);
};
const tailColor = (j: MonitorJob) => (isBlocked(j) ? "#6b3a00" : j.status === "PAUSED" ? "#3b2a07" : j.status === "PENDING" ? "#2d3b57" : "#fff");
/** Estilo de la barra: en su fila y recortada en los tramos fuera de turno (acaba al terminar el turno y sigue en el siguiente). */
const barStyleIn = (j: MonitorJob, l: Lane) => {
  const style: Record<string, string> = { left: `${barLeft(j) + 1}px`, width: `${Math.max(8, barWidth(j) - 2)}px`, top: `${11 + (packing.value.get(l.id)?.rows.get(j.pkid) ?? 0) * laneHeight}px` };
  const gaps = gapsOf(j, l);
  if (gaps.length) {
    const base = barLeft(j);
    const full = barWidth(j);
    const stops: string[] = [];
    let cursor = 0;
    for (const g of gaps) {
      const a = Math.min(full, Math.max(0, g.abs - base));
      const b = Math.min(full, Math.max(0, g.abs + g.width - base));
      if (b <= cursor) continue;
      stops.push(`#000 ${cursor}px ${a}px`, `transparent ${a}px ${b}px`);
      cursor = b;
    }
    stops.push(`#000 ${cursor}px`);
    style.maskImage = `linear-gradient(to right, ${stops.join(", ")})`;
    style.webkitMaskImage = style.maskImage;
  }
  return style;
};
/** Código corto para barras estrechas: el sufijo de la fase («OT-000034-030» → «030»). */
const shortCode = (j: MonitorJob) => j.code.substring(j.code.lastIndexOf("-") + 1);
const late = (j: MonitorJob) => (j.lateDays ?? 0) > 0;
const isWaiting = (j: MonitorJob) => j.status === "PENDING";
// Comparación con el plan actual: qué fases cambian de sitio y si su OF termina antes o después.
const indexJobs = (d?: MonitorData | null) => new Map((d ? [...d.machines.flatMap((m) => m.jobs), ...d.unassigned] : []).map((j) => [j.pkid, j] as const));
const baseIndex = computed(() => indexJobs(sim.value?.base));
const scenIndex = computed(() => indexJobs(sim.value?.scenario));
const effectByOrder = computed(() => new Map((sim.value?.orders ?? []).map((o) => [o.orderId, o.effect] as const)));
const differs = (a: MonitorJob, b?: MonitorJob) => !b || a.start !== b.start || a.end !== b.end || a.machineId !== b.machineId || (a.operators ?? []).join("|") !== (b.operators ?? []).join("|");
const isMoved = (j: MonitorJob) => viewMode.value === "compare" && differs(j, baseIndex.value.get(j.pkid));
const pickedBefore = computed(() => (picked.value && isMoved(picked.value) ? baseIndex.value.get(picked.value.pkid) ?? null : null));
const barClass = (j: MonitorJob) => ({
  moved: isMoved(j), better: isMoved(j) && effectByOrder.value.get(j.orderId) === "IMPROVED", worse: isMoved(j) && effectByOrder.value.get(j.orderId) === "WORSE",
  run: j.status === "IN_PROGRESS", pause: j.status === "PAUSED", ready: j.status === "READY", wait: isWaiting(j), late: late(j), selected: picked.value?.pkid === j.pkid,
  blocked: isBlocked(j), urgent: isBlocked(j) && isUrgent(j),
  hidden: !barStart(j) || barLeft(j) > width.value,
});

const fmt = (value?: string | null) => (value ? `${value.substring(8, 10)}/${value.substring(5, 7)} ${value.substring(11, 16)}` : "—");
/** Duración de la barra en horas y minutos (el tiempo de reloj entre inicio y fin, turnos incluidos). */
const durationLabel = (j: MonitorJob) => {
  const a = barStart(j);
  const b = barEnd(j);
  if (!a || !b) return "—";
  const minutes = Math.max(0, Math.round((t(b) - t(a)) / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
};
// Ficha flotante al pasar el ratón por una barra (sustituye al tooltip nativo, que no cabe en trabajos cortos).
type TipKind = "job" | "ghost" | "gap";
const tipOpen = ref(false);
const tipBox = ref<HTMLElement | null>(null);
const tipStyle = ref<Record<string, string>>({ left: "0px", top: "0px", visibility: "hidden" });
const tip = ref<{ kind: TipKind; job: MonitorJob } | null>(null);
const tipBefore = computed(() => (tip.value?.kind === "job" && isMoved(tip.value.job) ? baseIndex.value.get(tip.value.job.pkid) ?? null : null));
const jobsByOrder = computed(() => {
  const map = new Map<number, MonitorJob[]>();
  const d = data.value;
  for (const j of d ? [...d.machines.flatMap((m) => m.jobs), ...d.unassigned] : []) {
    const list = map.get(j.orderId);
    if (list) list.push(j); else map.set(j.orderId, [j]);
  }
  for (const list of map.values()) list.sort((a, b) => (a.start ? t(a.start) : Infinity) - (b.start ? t(b.start) : Infinity) || a.pkid - b.pkid);
  return map;
});
/** Camino de la OF de la fase señalada: las fases anteriores y posteriores (hasta 2 de cada lado) con su máquina y horas. */
const tipRoute = computed(() => {
  const empty = { steps: [] as { job: MonitorJob; rel: "before" | "current" | "after" }[], index: 0, total: 0, hiddenBefore: 0, hiddenAfter: 0 };
  const cur = tip.value?.kind === "job" ? tip.value.job : null;
  if (!cur) return empty;
  const list = jobsByOrder.value.get(cur.orderId) ?? [];
  const index = list.findIndex((j) => j.pkid === cur.pkid);
  if (index < 0 || list.length < 2) return empty;
  const from = Math.max(0, index - 2);
  const to = Math.min(list.length, index + 3);
  return {
    steps: list.slice(from, to).map((job, n) => ({ job, rel: (from + n < index ? "before" : from + n > index ? "after" : "current") as "before" | "current" | "after" })),
    index, total: list.length, hiddenBefore: from, hiddenAfter: list.length - to,
  };
});
let tipTimer: ReturnType<typeof setTimeout> | null = null;
function clearTipTimer() {
  if (tipTimer) { clearTimeout(tipTimer); tipTimer = null; }
}
/** Coloca la ficha junto a la barra, siempre dentro de la ventana (debajo si cabe; si no, encima) y sin salirse por los lados. */
function placeTip(target: HTMLElement) {
  const box = tipBox.value;
  if (!box) return;
  const margin = 8;
  const rect = target.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const bw = box.offsetWidth;
  const bh = box.offsetHeight;
  const left = Math.min(Math.max(margin, rect.left + rect.width / 2 - bw / 2), Math.max(margin, vw - bw - margin));
  let top = rect.bottom + margin;
  if (top + bh > vh - margin) top = rect.top - bh - margin;
  if (top < margin) top = Math.max(margin, vh - bh - margin);
  tipStyle.value = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, maxHeight: `${vh - 2 * margin}px`, visibility: "visible" };
}
/** La ficha sale cuando el ratón se queda quieto sobre la barra este tiempo; si ya hay una abierta, la de la barra vecina sale casi al instante. */
const TIP_DWELL_MS = 2000;
function showTip(event: Event, kind: TipKind, job: MonitorJob, delay?: number) {
  clearTipTimer();
  const target = event.currentTarget as HTMLElement;
  tipTimer = setTimeout(() => {
    tip.value = { kind, job };
    tipStyle.value = { ...tipStyle.value, visibility: "hidden" };
    tipOpen.value = true;
    void nextTick(() => placeTip(target));
  }, delay ?? (tipOpen.value ? 150 : TIP_DWELL_MS));
}
/** Cada movimiento del ratón sobre la barra reinicia la espera: solo sale si se deja quieto. */
function moveTip(event: Event, kind: TipKind, job: MonitorJob) {
  if (!tipOpen.value) showTip(event, kind, job);
}
function hideTip() {
  clearTipTimer();
  tipTimer = setTimeout(() => { tipOpen.value = false; }, 200);
}
/** Clic sobre la ficha: igual que clicar la barra (abre el detalle y las acciones). */
function onTipClick() {
  const job = tip.value?.kind === "job" ? tip.value.job : null;
  hideTipNow();
  if (job) pick(job);
}
function hideTipNow() {
  clearTipTimer();
  tipOpen.value = false;
}
onBeforeUnmount(clearTipTimer);
const statusSeverity = (status: string) => (status === "IN_PROGRESS" ? "success" : status === "PAUSED" ? "warn" : status === "READY" ? "info" : "secondary");
// Aviso «misma preparación» (sólo informa; el plan no cambia): mismo artículo, operación, ruta y máquina.
const shareNote = (j: MonitorJob): string | null => {
  const after = j.setupShare;
  if (after) {
    const gap = after.consecutive ? "Ya van seguidas en el plan." : `Hay ${after.between} trabajo(s) entre medias: solo se aprovecharía si quedan seguidas; si no, se cuenta la preparación completa.`;
    return `Puede ir seguida de ${after.afterCode} en la misma máquina y reutilizar su preparación. Ahorro estimado: ${after.savingMinutes} min. ${gap}`;
  }
  const next = j.setupShareNext;
  if (next) return `${next.nextCode} puede ir justo después en la misma máquina y reutilizar esta preparación. Ahorro estimado: ${next.savingMinutes} min. ${next.consecutive ? "Ya van seguidas en el plan." : `Hay ${next.between} trabajo(s) entre medias.`}`;
  return null;
};
const shareStats = computed(() => {
  const stats = { pairs: 0, minutes: 0, already: 0, alreadyMinutes: 0 };
  for (const j of (data.value?.machines ?? []).flatMap((m) => m.jobs)) {
    if (!j.setupShare) continue;
    stats.pairs += 1;
    stats.minutes += j.setupShare.savingMinutes;
    if (j.setupShare.consecutive) {
      stats.already += 1;
      stats.alreadyMinutes += j.setupShare.savingMinutes;
    }
  }
  return stats;
});
// Mismo resultado que la Cola de trabajo y que «Iniciar»: con un bloqueo real la OT está «Pendiente», no «Lista».
const shownStatus = (j: MonitorJob) => (isBlocked(j) ? "PENDING" : j.status);

const runningOf = (m: { jobs: MonitorJob[] }) => m.jobs.find((j) => j.status === "IN_PROGRESS") ?? null;
const nextOf = (m: { jobs: MonitorJob[] }) => [...m.jobs].filter((j) => j.start).sort((a, b) => t(a.start!) - t(b.start!))[0] ?? null;
const ledClass = (m: { jobs: MonitorJob[] }) => (runningOf(m) ? "run" : m.jobs.some((j) => j.status === "PAUSED") ? "pause" : m.jobs.length ? "ready" : "idle");

const pick = (job: MonitorJob) => { picked.value = job; };

// Asignar el centro de trabajo de una fase que todavía no ha empezado.
const assignVisible = ref(false);
const assignId = ref<number | null>(null);
const canAssign = (job: MonitorJob) => job.status === "PENDING" || job.status === "READY";
const pinVisible = ref(false);
const pinId = ref<number | null>(null);
const openPin = (job: MonitorJob) => { pinId.value = job.pkid; pinVisible.value = true; };
const openAssign = (job: MonitorJob) => { assignId.value = job.pkid; assignVisible.value = true; };
const onAssigned = async (workOrderId: number) => { await load(true); emit("assigned", workOrderId); };

function onMove(event: MouseEvent) {
  const el = scroller.value;
  if (!el) return;
  const box = el.getBoundingClientRect();
  hoverX.value = event.clientX - box.left + el.scrollLeft;
}

/** Cambia la escala y mantiene en su sitio la hora que está bajo {@code anchorPx} (por defecto, el centro visible). */
function setZoom(next: number, anchorPx?: number) {
  const el = scroller.value;
  const clamped = Math.min(MAX_PPH, Math.max(MIN_PPH, next));
  if (!el || Math.abs(clamped - pph.value) < 0.01) return;
  const anchor = anchorPx ?? el.clientWidth / 2;
  const hours = (el.scrollLeft + anchor) / pph.value;
  pph.value = clamped;
  void nextTick(() => { el.scrollLeft = Math.max(0, hours * clamped - anchor); });
}
const zoomBy = (factor: number) => setZoom(pph.value * factor);
function fit() {
  const el = scroller.value;
  if (el) setZoom((el.clientWidth - 2) / (days.value * 24));
  void nextTick(() => { if (scroller.value) scroller.value.scrollLeft = 0; });
}
function onWheel(event: WheelEvent) {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  const box = scroller.value?.getBoundingClientRect();
  setZoom(pph.value * (event.deltaY < 0 ? 1.15 : 1 / 1.15), box ? event.clientX - box.left : undefined);
}

function scrollToNow(smooth = false) {
  const el = scroller.value;
  if (!el || nowX.value < 0) return;
  el.scrollTo({ left: Math.max(0, nowX.value - 140), behavior: smooth ? "smooth" : "auto" });
}

defineExpose({ reload: () => load(true) });

async function load(manual = false) {
  if (loading.value) return;
  loading.value = true;
  try {
    live.value = await ordGet<MonitorData>("/WebGetManufacturingMonitor", { days: days.value });
    void loadIncidents();
    void loadBlocked();
    error.value = "";
    if (picked.value) {
      const all = [...(data.value?.machines.flatMap((m) => m.jobs) ?? []), ...(data.value?.unassigned ?? [])];
      picked.value = all.find((j) => j.pkid === picked.value?.pkid) ?? null;
    }
    if (manual) await nextTick();
  } catch (e) {
    error.value = `No se pudo cargar el monitor. ${ordMessage(e)}`;
  } finally {
    loading.value = false;
  }
}

function schedule() {
  window.clearInterval(timer);
  if (auto.value) timer = window.setInterval(() => { if (viewMode.value === "actual") void load(); }, 30_000);
}

watch(days, async () => { await load(); await nextTick(); scrollToNow(); });
watch(auto, schedule);

// Lo que el usuario cambia en el panel (periodo, escala y «en vivo») se recuerda y se recupera al volver.
let prefsReady = false;
let prefsTimer: number | undefined;
watch([days, pph, auto, mode], () => {
  if (!prefsReady) return;
  window.clearTimeout(prefsTimer);
  prefsTimer = window.setTimeout(() => void monitorPrefs.save({ days: days.value, zoom: Math.round(pph.value * 100) / 100, auto: auto.value, mode: mode.value }), 600);
});

const NO_OPERATOR = "__none__";
/**
 * Filas del monitor. Por máquina: una por máquina activa. Por operario: una por persona autorizada en alguna máquina, con las OT
 * que el plan le asigna (a una OT con varios operarios le salen barras en cada uno); las OT planificadas sin ningún operario
 * van a una fila aparte para que se vea que faltan personas.
 */
const buildLanes = (d: MonitorData): Lane[] => {
  if (mode.value === "machines") {
    return d.machines.map((m) => ({
      id: `m${m.id}`, label: m.label, jobs: m.jobs, windows: m.windows, downs: m.downtimes,
      sub: runningOf(m) ? `${runningOf(m)!.code} · ${runningOf(m)!.productCode}` : m.jobs.length ? `Siguiente: ${nextOf(m)?.code ?? "—"}` : "Libre",
      crew: `${m.operators.length} autorizados · máx. ${m.maxOperators}`,
    }));
  }
  const allJobs = d.machines.flatMap((m) => m.jobs);
  const names = new Set<string>();
  const where = new Map<string, Set<string>>();
  for (const m of d.machines) {
    for (const person of m.operators) {
      names.add(person);
      if (!where.has(person)) where.set(person, new Set());
      where.get(person)!.add(m.label.split(" · ")[0]);
    }
  }
  for (const j of allJobs) for (const person of j.operators ?? []) names.add(person);
  const result: Lane[] = [...names].sort((a, b) => a.localeCompare(b, "es")).map((person) => {
    const jobs = allJobs.filter((j) => (j.operators ?? []).includes(person));
    const l = { jobs };
    const running = runningOf(l);
    return {
      id: `o${person}`, label: person, jobs, windows: [],
      sub: running ? `En ${running.resource ?? "una máquina"} · ${running.code}` : jobs.length ? `Siguiente: ${nextOf(l)?.code ?? "—"}` : "Libre",
      crew: where.get(person)?.size ? `Autorizado: ${[...where.get(person)!].join(", ")}` : "Sin máquinas autorizadas",
    };
  });
  const unstaffed = allJobs.filter((j) => j.start && !(j.operators ?? []).length);
  if (unstaffed.length) result.push({ id: NO_OPERATOR, label: "Sin operario asignado", jobs: unstaffed, windows: [], sub: `${unstaffed.length} OT sin personal en el plan`, crew: "Faltan operarios autorizados o de turno" });
  return result;
};
const lanes = computed<Lane[]>(() => (data.value ? buildLanes(data.value) : []));
const baseLanes = computed<Lane[]>(() => (viewMode.value === "compare" && sim.value ? buildLanes(sim.value.base) : []));
/** Dónde estaban, en el plan actual, las fases de esta fila que el escenario ha movido o cambiado. */
const ghostsOf = (l: Lane) => (viewMode.value !== "compare" ? [] : (baseLanes.value.find((b) => b.id === l.id)?.jobs ?? []).filter((j) => j.start && differs(j, scenIndex.value.get(j.pkid)) && barWidth(j) > 0 && barLeft(j) < width.value));

// Resumen por estado de lo que hay en el periodo.
const stats = computed(() => {
  const jobs = data.value?.machines.flatMap((m) => m.jobs) ?? [];
  const count = (status: string) => jobs.filter((j) => j.status === status).length;
  return { run: count("IN_PROGRESS"), pause: count("PAUSED"), ready: count("READY"), wait: count("PENDING"), unassigned: data.value?.unassigned.length ?? 0, late: jobs.filter(late).length };
});
const laneState = (l: Lane) => {
  if (l.id === NO_OPERATOR) return "Sin dotar";
  const working = mode.value === "operators";
  return runningOf(l) ? (working ? "Trabajando" : "En curso") : l.jobs.some((j) => j.status === "PAUSED") ? "Pausada" : l.jobs.length ? "Con trabajo" : "Libre";
};
/** Franja horaria de la barra, sólo cuando cabe. */
/** Operarios que el plan asigna a la fase (todos los de la operación). */
const barWho = (j: MonitorJob) => ((j.operators ?? []).length ? j.operators.join(", ") : "Sin operario");
const barTimes = (j: MonitorJob) => `${(barStart(j) ?? "").substring(11, 16)} – ${(barEnd(j) ?? "").substring(11, 16)}`;

onMounted(async () => {
  const saved = await monitorPrefs.load();
  if (saved) {
    if (saved.days) days.value = saved.days;
    if (saved.zoom) pph.value = Math.min(MAX_PPH, Math.max(MIN_PPH, saved.zoom));
    if (saved.auto !== undefined) auto.value = saved.auto;
    if (saved.mode) mode.value = saved.mode;
  }
  await nextTick();
  prefsReady = true;
  await load();
  await nextTick();
  scrollToNow();
  schedule();
});
onBeforeUnmount(() => {
  window.clearInterval(timer);
  // Si se sale justo después de un cambio, no se pierde.
  if (prefsReady) { window.clearTimeout(prefsTimer); void monitorPrefs.save({ days: days.value, zoom: Math.round(pph.value * 100) / 100, auto: auto.value, mode: mode.value }); }
});
</script>

<style scoped>
.monitor { margin-top: 14px; display: grid; gap: 12px; }
.monitor-bar { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 12px 16px; border: 1px solid #dfe8c8; border-radius: 14px; background: #fff; }
.monitor-title { display: flex; align-items: center; gap: 12px; }
.monitor-title > i { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 10px; color: #fff; background: linear-gradient(135deg, #42b99b, #16846e); }
.monitor-title strong { display: block; }
.monitor-title small { color: #778192; }
.monitor-controls { display: flex; align-items: center; gap: 8px; }
.mode-switch :deep(.p-togglebutton-content) { display: inline-flex; align-items: center; gap: 6px; }
.zoom { display: inline-flex; align-items: center; gap: 2px; padding: 0 4px; border: 1px solid #e3e8d4; border-radius: 999px; background: #fbfdf6; }
.zoom-slider { width: 110px; margin: 0 6px; }
.auto { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; background: #eef0f3; color: #6b7585; font-size: 0.8rem; font-weight: 700; cursor: pointer; user-select: none; }
.auto.on { background: #e6f5ee; color: #16846e; }
.legend { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 0 2px; color: #566176; font-size: 0.78rem; }
.stat { display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px; border: 1px solid #e3e8d4; border-radius: 999px; background: #fff; box-shadow: 0 1px 3px rgba(31, 41, 55, 0.05); }
.stat b { font-size: 0.95rem; color: #243044; }
.stat.none { opacity: 0.5; box-shadow: none; }
.stat.unassigned { color: #b23131; border-color: #f0d6d6; background: #fff8f8; }
.stat.unassigned b { color: #b23131; }
.legend-shift { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; color: #778192; }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.dot { display: inline-block; width: 12px; height: 12px; border-radius: 4px; }
.dot.run { background: #2f9e6b; } .dot.pause { background: #e9a23b; } .dot.ready { background: #3f7fd6; }
.dot.wait { background: repeating-linear-gradient(45deg, #b9c6dd 0 4px, #dfe6f3 4px 8px); }
.dot.late { background: #fff; border: 2px solid #d64545; } .dot.shift { background: #e9f4d2; }

.sequencer { display: flex; border: 1px solid #dfe8c8; border-radius: 14px; background: #fff; overflow: hidden; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.labels { flex: 0 0 340px; border-right: 1px solid #e3e8d4; background: #fbfdf6; z-index: 3; }
.label-row { display: flex; align-items: center; gap: 10px; height: 76px; padding: 0 12px; border-bottom: 1px solid #edf1e1; }
.label-row.odd { background: #f7faef; }
.state-pill { justify-self: start; margin: 1px 0; padding: 0 8px; border-radius: 999px; background: #eef0f3; color: #6b7585; font-size: 0.66rem; font-weight: 750; letter-spacing: 0.02em; text-transform: uppercase; }
.state-pill.run { background: #d9f0e4; color: #16784f; }
.state-pill.pause { background: #fbeccd; color: #9a6a1a; }
.state-pill.ready { background: #dce8f9; color: #2c5fae; }
.label-row.busy { background: #f0f9f3; }
.label-text { display: grid; min-width: 0; line-height: 1.25; }
.label-text strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.86rem; }
.label-text small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #6b7585; font-size: 0.74rem; }
.label-text .crew { color: #93a0b3; }
.led { flex: 0 0 auto; width: 11px; height: 11px; border-radius: 50%; background: #c9d0db; box-shadow: 0 0 0 3px #eef0f3; }
.led.run { background: #2f9e6b; box-shadow: 0 0 0 3px #d4eee0, 0 0 10px #2f9e6b; animation: pulse 1.6s ease-in-out infinite; }
.led.pause { background: #e9a23b; box-shadow: 0 0 0 3px #fbeccd; }
.led.ready { background: #3f7fd6; box-shadow: 0 0 0 3px #dce8f9; }

.scroller { position: relative; flex: 1 1 auto; overflow-x: auto; overflow-y: hidden; }
.canvas { position: relative; }
.axis { position: relative; border-bottom: 1px solid #dfe5cf; background: #f6f9ee; }
.day-cell { position: absolute; top: 0; height: 26px; padding: 5px 8px; border-right: 1px solid #dfe5cf; font-size: 0.78rem; font-weight: 750; color: #3d4a5e; box-sizing: border-box; }
.day-cell.today { color: #16846e; background: #e9f6ef; }
.day-cell.weekend { color: #9a6a1a; background: #fbf3e2; }
.tick { position: absolute; bottom: 4px; transform: translateX(-50%); color: #93a0b3; font-size: 0.68rem; }
/* Ojo: «grid» es una clase global de PrimeFlex (display:flex + wrap), que colocaba las filas una al lado de otra con ancho cero y apilaba
   todas las barras en la primera. Por eso la rejilla del tiempo tiene nombre propio y fuerza display:block. */
.time-grid { display: block; position: relative; background-image: linear-gradient(90deg, #edf1e1 1px, transparent 1px); }
.lane { display: block; position: relative; width: 100%; border-bottom: 1px solid #edf1e1; background: #f3f5f0; }
.lane.odd { background: #eef1ea; }
.incidents { border: 1px solid #f3b4b4; border-radius: 14px; background: #fff6f6; padding: 10px 14px; display: grid; gap: 8px; }
.incidents header { display: flex; align-items: center; gap: 10px; color: #a12626; }
.incidents header small { color: var(--p-text-muted-color); }
.incidents ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.incidents li { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 6px 0; border-top: 1px dashed #f3c9c9; }
.inc-text { flex: 1; display: grid; min-width: 220px; }
.inc-text small { color: var(--p-text-muted-color); }
.sim-banner { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 8px 14px; border-radius: 12px; background: #fff3dc; border: 1px solid #f1c27a; color: #7c4a03; font-size: 0.88rem; }
.sim-key { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; }
.key { display: inline-block; width: 14px; height: 10px; border-radius: 3px; margin-left: 8px; }
.key.better { background: #16a34a; } .key.worse { background: #dc2626; } .key.moved { background: #f59e0b; }
.down { position: absolute; top: 0; bottom: 0; background: repeating-linear-gradient(-45deg, rgba(220, 38, 38, 0.18) 0 8px, rgba(220, 38, 38, 0.06) 8px 16px); box-shadow: inset 0 3px 0 #ef4444; pointer-events: none; z-index: 0; }
.ghost { position: absolute; top: 11px; height: 54px; border: 2px dashed #64748b; border-radius: 9px; background: rgba(148, 163, 184, 0.12); pointer-events: none; z-index: 0; }
.picked-before { margin: 10px 0 0; color: #7c4a03; font-size: 0.86rem; display: flex; gap: 6px; align-items: center; }
.shift { position: absolute; top: 0; bottom: 0; background: #fcfef7; box-shadow: inset 0 3px 0 #cfe3a0; pointer-events: none; }
.lane.odd .shift { background: #f9fcf1; }
.past { position: absolute; bottom: 0; background: rgba(36, 48, 68, 0.06); pointer-events: none; z-index: 0; }

.bar { position: absolute; top: 11px; height: 54px; display: flex; align-items: center; gap: 4px; padding: 0 8px; border: 0; border-radius: 9px; color: #fff; text-align: left; cursor: pointer; overflow: hidden; background: #3f7fd6; box-shadow: 0 3px 8px rgba(31, 41, 55, 0.18); transition: transform 0.12s, box-shadow 0.12s; z-index: 1; }
.bar:hover { transform: translateY(-2px); box-shadow: 0 7px 14px rgba(31, 41, 55, 0.25); }
.bar.selected { outline: 3px solid #1f2937; outline-offset: 1px; }
.bar.hidden { display: none; }
.bar.run { background: repeating-linear-gradient(-45deg, #2f9e6b 0 12px, #3bb07a 12px 24px); background-size: 34px 34px; animation: slide 1.4s linear infinite; }
.bar.pause { background: #e9a23b; color: #3b2a07; }
.bar.ready { background: linear-gradient(135deg, #4a8be0, #3470c4); }
.bar.wait { color: #2d3b57; background: repeating-linear-gradient(45deg, #b9c6dd 0 6px, #d5deee 6px 12px); box-shadow: 0 2px 5px rgba(31, 41, 55, 0.1); }
.bar.moved { box-shadow: 0 0 0 3px #f59e0b, 0 3px 8px rgba(245, 158, 11, 0.35); }
.bar.moved.better { box-shadow: 0 0 0 3px #16a34a, 0 3px 8px rgba(22, 163, 74, 0.35); }
.bar.moved.worse { box-shadow: 0 0 0 3px #dc2626, 0 3px 8px rgba(220, 38, 38, 0.35); }
.bar.late { box-shadow: 0 0 0 2px #d64545, 0 3px 8px rgba(214, 69, 69, 0.3); }
.bar.blocked { color: #6b3a00; background: repeating-linear-gradient(45deg, #f6c98a 0 6px, #fde7c3 6px 12px); box-shadow: 0 0 0 2px #e08a00, 0 2px 5px rgba(224, 138, 0, 0.25); }
.bar.blocked.urgent { color: #7a1f14; background: repeating-linear-gradient(45deg, #f4a79d 0 6px, #fcd9d3 6px 12px); box-shadow: 0 0 0 2px #dc3c28, 0 2px 6px rgba(220, 60, 40, 0.35); animation: blockedPulse 1.3s ease-in-out infinite; }
.bar-lock { position: absolute; top: 4px; right: 6px; font-size: 0.72rem; color: #b86e00; }
.bar.blocked.urgent .bar-lock { color: #c13838; }
@keyframes blockedPulse {
  0%, 100% { box-shadow: 0 0 0 2px #dc3c28, 0 2px 6px rgba(220, 60, 40, 0.35); }
  50% { box-shadow: 0 0 0 5px rgba(220, 60, 40, 0.45), 0 2px 14px rgba(220, 60, 40, 0.55); }
}
@media (prefers-reduced-motion: reduce) { .bar.blocked.urgent { animation: none; } }
.job-block { margin-top: 8px; padding: 8px 10px; border: 1px solid #f1c98a; border-radius: 8px; background: #fff7e8; color: #7a4a00; font-size: 0.78rem; }
.job-block-title { margin: 0 0 4px; font-weight: 800; }
.job-block-title i, .job-block-when i { margin-right: 6px; }
.job-block ul { margin: 0; padding-left: 18px; }
.job-block li { margin: 2px 0; }
.job-block-when { margin: 6px 0 0; font-weight: 700; }
.seg-label { position: absolute; z-index: 2; height: 54px; display: grid; align-content: center; line-height: 1.2; pointer-events: none; max-width: 260px; overflow: hidden; white-space: nowrap; }
.seg-label strong { font-size: 0.8rem; }
.seg-label .seg-op { font-weight: 600; opacity: 1; }
.seg-label small { font-size: 0.7rem; opacity: 0.9; }
.off-shift { position: absolute; height: 0; border-top: 2px dotted #8a9bb0; pointer-events: none; }
.bar-text { display: grid; min-width: 0; line-height: 1.2; }
.bar-text strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.8rem; }
.bar-text .bar-op { font-weight: 600; opacity: 1; }
.bar-text small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.7rem; opacity: 0.9; }
.bar-text .bar-who i { font-size: 0.62rem; margin-right: 4px; }
.bar-text .bar-time { font-variant-numeric: tabular-nums; font-weight: 650; opacity: 0.95; }
.flag { position: absolute; top: 4px; right: 5px; color: #ffe1e1; font-size: 0.7rem; }
.bar.wait .flag, .bar.pause .flag { color: #d64545; }

.now { position: absolute; top: 0; bottom: 0; width: 2px; background: #d64545; pointer-events: none; z-index: 2; box-shadow: 0 0 8px rgba(214, 69, 69, 0.55); }
.now span { position: absolute; top: 3px; left: 50%; transform: translateX(-50%); padding: 1px 7px; border-radius: 6px; background: #d64545; color: #fff; font-size: 0.7rem; font-weight: 750; }
.hover { position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(36, 48, 68, 0.35); pointer-events: none; z-index: 2; }
.hover span { position: absolute; top: 31px; left: 5px; padding: 1px 6px; border-radius: 5px; background: #243044; color: #fff; font-size: 0.68rem; white-space: nowrap; }

.monitor-error { display: flex; align-items: center; gap: 10px; padding: 11px 14px; border: 1px solid #f0d6d6; border-radius: 10px; color: #b23131; background: #fff8f8; }
.monitor-empty { padding: 30px; text-align: center; color: #778192; }
.picked { padding: 12px 16px; border: 1px solid #dfe8c8; border-radius: 14px; background: #fff; }
.picked header { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.picked header .muted { flex: 1; }
.picked-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px 16px; margin-top: 10px; }
.picked-grid small { display: block; color: #778192; font-size: 0.72rem; }
.picked-share { margin: 10px 0 0; padding: 7px 10px; border-radius: 8px; background: #eef8e6; color: #3f5a12; font-size: 0.84rem; }
.picked-share i { margin-right: 6px; color: #6c9a0e; }
.stat.share { color: #3f5a12; }
.stat.share i { color: #6c9a0e; margin-right: 4px; }
.picked-late { margin: 10px 0 0; color: #b23131; font-size: 0.84rem; }
.picked-actions { margin-top: 6px; }
.muted { color: #778192; }
.unassigned { padding: 12px 16px; border: 1px solid #f0d6d6; border-radius: 14px; background: #fff8f8; }
.unassigned header { display: flex; align-items: center; gap: 8px; color: #b23131; }
.unassigned ul { display: grid; gap: 6px; margin: 8px 0 0; padding: 0; list-style: none; }
.unassigned li { display: grid; padding: 7px 10px; border-radius: 9px; background: #fff; border: 1px solid #f3e1e1; cursor: pointer; }
.unassigned li small { color: #8a6a6a; }
.unassigned li .assign-btn { justify-self: start; margin-top: 6px; }
.picked-actions { display: flex; flex-wrap: wrap; gap: 4px; }

@keyframes slide { to { background-position: 34px 0; } }
@keyframes pulse { 50% { box-shadow: 0 0 0 5px #d4eee0, 0 0 14px #2f9e6b; } }
@media (max-width: 760px) { .labels { flex-basis: 150px; } .label-text .crew { display: none; } }
.final-wait { display: block; font-style: normal; font-size: 0.75rem; color: var(--p-text-muted-color); }
/* Ficha flotante de cada trabajo (mismo estilo que el desglose de existencias de Almacén) */
.job-popover { position: fixed; z-index: 3000; overflow: hidden; padding: 12px 14px; border: 1px solid #dfe6c8; border-radius: 10px; background: #fff; box-shadow: 0 12px 28px rgba(31, 41, 55, 0.22); }
.job-popover.clickable { cursor: pointer; }
.job-pop { min-width: 300px; max-width: 380px; }
.job-pop-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.job-pop-head strong { display: block; font-size: 1rem; }
.job-pop-head small { color: #778192; }
.job-pop-where { margin: 4px 0 10px; color: #8a93a2; font-size: 0.78rem; }
.code-pill { font-weight: 800; color: #52670b; }
.job-pop-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.job-pop-table td { padding: 6px 8px; border-top: 1px solid #edf1e1; font-size: 0.86rem; text-align: right; }
.job-pop-table td:first-child { color: #4a5568; text-align: left; white-space: nowrap; }
.job-pop-table td:first-child i { margin-right: 6px; color: #9cc10a; }
.job-pop-table td small { color: #8a93a2; }
.job-pop-table .is-strong td { font-weight: 800; }
.job-pop-table .is-warn { color: #b86e00; font-weight: 700; }
.job-pop-table .is-bad { color: #c13838; font-weight: 800; }
.job-pop-note { margin: 8px 0 0; padding: 6px 8px; border-radius: 6px; background: #f4f7ea; color: #4a5568; font-size: 0.78rem; }
.job-pop-note i { margin-right: 6px; color: #9cc10a; }
.job-pop-note.is-bad { background: #fdecec; color: #a12d2d; }
.job-pop-note.is-bad i { color: #c13838; }
.job-pop-note.is-share { background: #eef8e6; color: #3f5a12; }
.job-pop-note.is-share i { color: #6c9a0e; }
.job-pop-note.is-moved { background: #fff7e8; color: #9a5b00; }
.job-pop-note.is-moved i { color: #b86e00; }
.job-route { margin-top: 10px; padding-top: 8px; border-top: 1px solid #edf1e1; }
.job-route-title { margin: 0 0 6px; font-size: 0.74rem; font-weight: 750; color: #8a93a2; text-transform: uppercase; }
.job-route-title i { margin-right: 6px; color: #9cc10a; }
.job-route-title small { margin-left: 4px; text-transform: none; font-weight: 600; }
.job-route ol { list-style: none; margin: 0; padding: 0 0 0 4px; }
.job-route li { position: relative; display: flex; gap: 10px; padding: 0 0 9px 0; font-size: 0.8rem; }
.job-route li::before { content: ""; position: absolute; left: 5px; top: 14px; bottom: -2px; width: 2px; background: #dfe6c8; }
.job-route li.route-end::before { display: none; }
.route-dot { flex: 0 0 12px; width: 12px; height: 12px; margin-top: 3px; border-radius: 50%; background: #fff; border: 2px solid #b9c6dd; z-index: 1; }
.route-step.before .route-dot { border-color: #9cc10a; background: #eef5d9; }
.route-step.current .route-dot { border-color: #52670b; background: #9cc10a; box-shadow: 0 0 0 3px rgba(156, 193, 10, 0.25); }
.route-step.st-in_progress .route-dot { border-color: #2f9e6b; background: #3bb07a; }
.route-body { display: flex; flex-direction: column; min-width: 0; }
.route-body strong { font-size: 0.82rem; color: #4a5568; font-weight: 650; }
.route-step.current .route-body strong { color: #2f3b0a; font-weight: 800; }
.route-body strong em { margin-left: 8px; padding: 1px 6px; border-radius: 8px; background: #f0f3e6; color: #778192; font-size: 0.66rem; font-style: normal; font-weight: 700; text-transform: uppercase; }
.route-step.current .route-body strong em { background: #9cc10a; color: #fff; }
.route-body small { color: #8a93a2; font-variant-numeric: tabular-nums; }
.route-more { color: #a0a8b6; font-size: 0.72rem; padding-bottom: 6px !important; padding-left: 22px; }
.route-more::before { display: none; }
.route-end { align-items: center; padding: 0 !important; color: #4a5568; font-weight: 700; }
.route-end i { flex: 0 0 12px; color: #9cc10a; font-size: 0.8rem; margin-top: 0; }
.route-end.is-bad, .route-end.is-bad i { color: #c13838; }
.job-pop-foot { margin-top: 10px; padding-top: 8px; border-top: 1px solid #c9dc7a; color: #8a93a2; font-size: 0.72rem; text-align: right; }
.phase-tag { background: #eef5d9; color: #3f5208; border: 1px solid #c9dc7a; font-size: 0.9rem; font-weight: 800; padding: 4px 12px; }
</style>
