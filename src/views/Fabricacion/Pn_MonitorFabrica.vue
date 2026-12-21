<template>
  <Teleport to="body" :disabled="!expanded">
  <section class="monitor" :class="{ 'monitor-expanded': expanded }" aria-label="Secuenciador" @keydown.esc="onEscape">
    <div class="monitor-bar">
      <div class="monitor-controls">
        <SelectButton v-if="sim" v-model="viewMode" :options="viewOptions" optionLabel="label" optionValue="value" :allowEmpty="false" class="view-switch" aria-label="Plan que se muestra" />
        <SelectButton v-model="mode" :options="modeOptions" optionLabel="label" optionValue="value" :allowEmpty="false" class="mode-switch" aria-label="Ver por">
          <template #option="{ option }"><i :class="option.icon"></i><span>{{ option.label }}</span></template>
        </SelectButton>
        <SelectButton v-model="days" aria-label="Periodo" :options="dayOptions" optionLabel="label" optionValue="value" :allowEmpty="false" />
        <DatePicker v-model="goDate" dateFormat="dd/mm/yy" showIcon iconDisplay="button" :minDate="goMin" :maxDate="goMax" placeholder="Ir a fecha" class="go-date" inputClass="go-date-input"
          title="Ir a una fecha (hasta 30 días vista)" aria-label="Ir a una fecha" @update:modelValue="goToDate" />
        <div class="zoom" title="Escala del tiempo (también Ctrl + rueda del ratón)">
          <Button icon="pi pi-search-minus" text rounded size="small" title="Alejar" aria-label="Alejar" :disabled="pph <= MIN_PPH" @click="zoomBy(1 / 1.35)" />
          <Slider v-model="zoomValue" :min="0" :max="100" class="zoom-slider" aria-label="Escala de tiempo" />
          <Button icon="pi pi-search-plus" text rounded size="small" title="Acercar" aria-label="Acercar" :disabled="pph >= MAX_PPH" @click="zoomBy(1.35)" />
          <Button icon="pi pi-arrows-h" text rounded size="small" title="Ajustar todo el periodo al ancho" aria-label="Ajustar todo el periodo al ancho" @click="fit" />
        </div>
        <div class="live-tools">
          <Button icon="pi pi-bullseye" text rounded title="Ir a la primera OT planificada" aria-label="Ir a la primera OT planificada" @click="scrollToFirstJob(true)" />
          <button v-if="viewMode === 'actual'" type="button" class="auto" :class="{ on: auto }" title="Actualizar cada 30 segundos" :aria-pressed="auto" @click="auto = !auto">
            <i class="pi" :class="auto ? 'pi-sync' : 'pi-pause'"></i>{{ auto ? "En vivo" : "Pausado" }}
          </button>
          <Button v-if="viewMode === 'actual'" icon="pi pi-refresh" text rounded title="Actualizar" aria-label="Actualizar" :loading="loading" @click="load(true)" />
        </div>
      </div>
      <div class="monitor-controls">
        <Button v-if="viewMode === 'actual'" label="Proponer agrupaciones" icon="pi pi-link" size="small" severity="success" outlined title="Simula un plan que acerca OT compatibles para ahorrar preparación; no cambia el plan vigente" @click="groupingVisible = true" />
        <Button v-if="viewMode === 'actual'" label="Replanificar taller" icon="pi pi-sitemap" size="small" severity="help" outlined title="Simula una replanificación de todo el trabajo pendiente y la compara con el plan vigente; no guarda ni aplica nada" @click="replanVisible = true" />
        <Button label="Incidencia" icon="pi pi-exclamation-triangle" size="small" severity="danger" outlined @click="incidentVisible = true" />
        <Button :label="simOpen ? 'Ocultar simulador' : 'Simulador'" icon="pi pi-compass" size="small" :outlined="!simOpen" severity="warn" @click="simOpen = !simOpen" />
        <button ref="expandButton" type="button" class="expand-button" :title="expandLabel" :aria-label="expandLabel" :aria-pressed="expanded" @click="toggleExpanded">
          <i class="pi" :class="expanded ? 'pi-window-minimize' : 'pi-window-maximize'"></i>
        </button>
      </div>
    </div>

    <div class="legend" role="group" aria-label="Filtrar órdenes de trabajo">
      <IconField class="job-search">
        <InputIcon class="pi pi-search" />
        <InputText v-model="query" type="search" placeholder="OT, OF, producto, máquina u operario" aria-label="Buscar por OT, OF, producto, máquina u operario" />
      </IconField>
      <button v-for="item in filters" :key="item.id" type="button" class="stat"
        :class="[item.id, { none: !item.count }]" :aria-pressed="filter === item.id"
        :title="item.title" @click="filter = filter === item.id ? 'all' : item.id">
        <i v-if="item.icon" :class="item.icon" aria-hidden="true"></i>
        <i v-else-if="item.id !== 'all'" class="dot" :class="item.id"></i>
        {{ item.label }} <b>{{ item.count }}</b>
      </button>
      <button v-if="filtering" class="clear-filters" type="button" @click="clearFilters"><i class="pi pi-times"></i> Limpiar</button>
    </div>
    <div v-if="shareStats.pairs || reuseStats.planned || reuseStats.confirmed || filtering || mode === 'machines'" class="plan-key">
      <span v-if="filtering" aria-live="polite"><strong>{{ matches.size }} {{ matches.size === 1 ? 'OT coincidente' : 'OT coincidentes' }}</strong> · Los huecos pueden contener OT ocultas por el filtro.</span>
      <span v-if="filtering && beyondHorizon.length" class="beyond" role="status">
        <i class="pi pi-calendar"></i> {{ beyondHorizon.length === 1 ? 'Una OT empieza' : `${beyondHorizon.length} OT empiezan` }} el {{ beyondFirst }}, fuera de lo que se ve ahora.
        <button v-if="beyondDate" type="button" class="beyond-link" @click="goToDate(beyondDate)">Ir a esa fecha</button>
        <template v-else> Está a más de 30 días: se verá cuando se acerque.</template>
      </span>
      <span v-if="shareStats.pairs && !filtering" class="share" tabindex="0" role="button" aria-haspopup="dialog"
        @mouseenter="showShare" @mouseleave="hideShareSoon" @focus="showShare" @click="toggleShare" @keydown.enter.prevent="toggleShare" @keydown.esc="shareOp?.hide()">
        <i class="pi pi-link"></i> {{ shareStats.pairs }} {{ shareStats.pairs === 1 ? 'pareja' : 'parejas' }} que pueden compartir preparación · ahorro estimado {{ shareStats.minutes }} min<template v-if="shareStats.already"> ({{ shareStats.alreadyMinutes }} min en OT ya consecutivas)</template>
      </span>
      <span v-if="reuseStats.planned && !filtering" class="reuse-chip planned"><i class="pi pi-replay"></i> {{ reuseStats.planned }} {{ reuseStats.planned === 1 ? 'OT reutiliza' : 'OT reutilizan' }} preparación (prevista) · −{{ reuseStats.plannedMinutes }} min en el plan</span>
      <span v-if="reuseStats.confirmed && !filtering" class="reuse-chip confirmed"><i class="pi pi-check-circle"></i> {{ reuseStats.confirmed }} confirmada{{ reuseStats.confirmed === 1 ? '' : 's' }} en taller · −{{ reuseStats.confirmedMinutes }} min</span>
      <Popover ref="shareOp" class="share-pop" :style="{ width: 'min(460px, 94vw)' }">
        <div class="share-sum" @mouseenter="cancelShareClose" @mouseleave="hideShareSoon">
          <header>
            <strong><i class="pi pi-link"></i> Ahorro posible por compartir preparación</strong>
            <small>Es un aviso: el plan no cambia. Dos OT de la misma máquina, artículo, operación y ruta pueden reutilizar la preparación, pero solo si van seguidas.</small>
          </header>
          <ul>
            <li v-for="p in sharePairList" :key="p.key" class="share-row" tabindex="0" role="button" :aria-label="`Abrir ${p.next.code}`" @click="openSharePair(p)" @keydown.enter="openSharePair(p)">
              <div class="share-row-top">
                <span class="share-machine"><i class="pi pi-cog"></i> {{ p.machine }}</span>
                <Tag :severity="p.consecutive ? 'success' : 'warn'" :value="p.consecutive ? 'Ya van seguidas' : `${p.between} trabajo(s) entre medias`" />
              </div>
              <div class="share-row-main">
                <strong>{{ p.first?.code ?? "—" }}</strong><i class="pi pi-arrow-right"></i><strong>{{ p.next.code }}</strong>
                <em class="share-save">−{{ p.savingMinutes }} min</em>
              </div>
              <small class="share-ctx"><i class="pi pi-briefcase"></i> {{ jobContextText(p.next) }}</small>
              <small>{{ p.next.productCode }}<template v-if="p.next.operation"> · {{ p.next.operation }}</template> · {{ fmt(p.first?.start) }} → {{ fmt(p.next.start) }}</small>
            </li>
          </ul>
          <footer>
            <span><b>{{ shareStats.minutes }} min</b> posibles en total</span>
            <span v-if="shareStats.already">{{ shareStats.alreadyMinutes }} min en OT que ya van seguidas</span>
            <span v-if="shareStats.minutes - shareStats.alreadyMinutes > 0">{{ shareStats.minutes - shareStats.alreadyMinutes }} min solo si se reordenan</span>
          </footer>
        </div>
      </Popover>
      <span v-if="mode === 'machines'" class="legend-shift"><i class="dot shift-key"></i> Turno con operarios <i class="dot off-key"></i> Fuera de turno <i class="dot reserved-key"></i> Día reservado</span>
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

    <div v-if="data && filtering && !matches.size" class="monitor-empty" role="status">No hay OT que coincidan. <button class="clear-filters" type="button" @click="clearFilters">Limpiar filtros</button></div>
    <div v-else-if="data && (lanes.length || !filtering)" ref="scroller" class="sequencer" tabindex="0" role="region" aria-label="Cronograma de órdenes de trabajo"
      @scroll.passive="onScroll" @mousemove="onMove" @mouseleave="hoverX = null; hoverLane = null" @wheel="onWheel">
      <div ref="labels" class="labels">
        <div class="resource-head" :style="{ height: `${axisHeight}px` }">
          <div class="resource-caption">
            <span><i :class="mode === 'machines' ? 'pi pi-cog' : 'pi pi-users'"></i> {{ mode === 'machines' ? 'Máquinas' : 'Operarios' }} · {{ lanes.length }}</span>
            <button type="button" class="now-time" title="Ir a ahora" @click="scrollToNow(true)"><i class="pi pi-clock"></i> Ahora {{ nowLabel }}</button>
          </div>
          <small v-if="mode === 'machines'" title="Ocupación del periodo completo, sin aplicar filtros">Ocupación</small>
        </div>
        <div v-for="(l, i) in lanes" :key="l.id" class="label-row"
          :class="{ odd: i % 2, highlighted: activeLane === l.id }" :style="{ height: `${laneHeightOf(l)}px` }"
          @mouseenter="hoverLane = l.id" @mouseleave="hoverLane = null">
          <strong :title="l.label">{{ l.label }}</strong>
          <div class="label-status">
            <span class="state-pill" :class="l.state.tone">{{ l.state.label }}</span>
            <small v-if="l.jobs.length" :title="l.sub">{{ l.sub }}</small>
          </div>
          <div class="label-foot">
            <small class="crew" :title="l.crew"><i :class="mode === 'machines' ? 'pi pi-users' : 'pi pi-cog'"></i> {{ l.crew }}</small>
            <span v-if="l.load != null" class="load-meter" :title="`Ocupación del periodo: ${l.load} %`">
              <span><i :style="{ width: l.load + '%' }"></i></span>{{ l.load }} %
            </span>
            <span v-else-if="mode === 'machines'" title="Sin turno disponible">—</span>
          </div>
        </div>
        <div v-if="!lanes.length" class="label-row empty-resource"><strong>{{ mode === "machines" ? "Sin máquinas activas" : "Sin operarios autorizados" }}</strong></div>
      </div>
      <div ref="canvas" class="canvas" :style="{ width: `${width}px` }">
          <div class="axis" :style="{ height: `${axisHeight}px` }">
            <div v-for="d in dayCells" :key="d.key" class="day-cell" :style="{ left: `${d.x}px`, width: `${24 * pph}px` }" :class="{ today: d.today, weekend: d.weekend }"><span>{{ d.label }}</span></div>
            <span v-for="t in ticks" :key="t.x" class="tick" :class="{ first: !t.x }" :style="{ left: `${t.x}px` }">{{ t.label }}</span>
            <i v-if="nowX >= 0 && nowX <= width" class="now-pointer" :style="{ left: `${nowX}px` }"></i>
            <span v-if="hoverX !== null" class="hover-time" :style="{ left: `${Math.min(width - 45, Math.max(45, hoverX))}px` }">{{ hoverLabel }}</span>
          </div>

          <div class="time-grid" :style="{ '--step': `${pph * gridHours}px` }">
            <div v-for="(l, i) in lanes" :key="l.id" class="lane" :data-lane="l.id" :class="{ odd: i % 2, highlighted: activeLane === l.id }" :style="{ height: `${laneHeightOf(l)}px` }"
              @mouseenter="hoverLane = l.id" @mouseleave="hoverLane = null" @focusin="focusLane = l.id" @focusout="focusLane = null">
              <i v-for="(w, n) in l.windows" :key="n" class="shift" :style="winStyle(w)"></i>
              <i v-for="(w, n) in l.downs ?? []" :key="'d' + n" class="down" :style="winStyle(w)" title="Máquina parada en el escenario"></i>
              <i v-for="g in ghostsOf(l)" :key="'g' + g.pkid" class="ghost" :style="barStyle(g)" @mouseenter="showTip($event, 'ghost', g)" @mousemove="moveTip($event, 'ghost', g)" @mouseleave="hideTip"></i>
              <template v-for="j in l.visibleJobs" :key="'c' + j.pkid">
                <i v-for="(g, n) in gapsOf(j, l)" :key="'o' + n" class="off-shift" :style="{ left: `${g.abs}px`, width: `${g.width}px`, top: `${11 + 27 + (packing.get(l.id)?.rows.get(j.pkid) ?? 0) * laneHeight}px` }"
                  @mouseenter="showTip($event, 'gap', j)" @mousemove="moveTip($event, 'gap', j)" @mouseleave="hideTip"></i>
              </template>
              <button v-for="j in l.visibleJobs" :key="j.pkid" class="bar" :class="barClass(j)" :style="barStyleIn(j, l)" type="button"
                :aria-label="jobLabel(j)"
                @click="hideTipNow(); pick(j)">
                <span v-for="(segment, index) in barSegments(j, l)" :key="segment.x" class="bar-segment" :style="{ left: segment.x + 'px', width: segment.width + 'px' }">
                  <i v-if="index === 0 && startsBeforeAxis(j)" class="pi pi-angle-double-left bar-cut" :title="`Empezó antes de lo que se ve (${fmt(barStart(j))})`"></i>
                  <span v-if="index === 0 && segment.width > 44" class="bar-info" role="button" tabindex="0" aria-haspopup="dialog" :aria-label="`Información de ${j.code}`" title="Información de la fase"
                    @click.stop="toggleInfo($event, j)" @keydown.enter.stop.prevent="toggleInfo($event, j)" @keydown.space.stop.prevent="toggleInfo($event, j)"><i class="pi pi-info-circle"></i></span>
                  <span v-if="segment.width > 28" class="bar-text">
                    <strong>{{ segment.width > 118 ? j.code : shortCode(j) }}<span v-if="index === 0 && segment.width > 250" class="bar-of" :title="`Orden de fabricación ${j.orderCode}`"> · {{ j.orderCode }}</span></strong>
                    <small v-if="segment.width > 60 && j.operation" class="bar-desc">{{ j.operation }}</small>
                    <small v-if="segment.width > 114" class="bar-time">{{ barTimes(j) }}<template v-if="segment.width > 200"> · {{ mode === 'machines' ? barWho(j) : j.resource ?? j.productCode }}</template></small>
                  </span>
                  <span v-if="segment.width > 18 && barMarks(j, segment.width).length" class="bar-marks" :class="{ 'has-info': index === 0 && segment.width > 44 }">
                    <i v-for="m in barMarks(j, segment.width)" :key="m.icon" :class="[m.icon, m.cls]" :title="m.title"></i>
                  </span>
                </span>
              </button>
            </div>
          </div>

          <div v-if="nowX > 0" class="past" :style="{ width: `${Math.min(nowX, width)}px`, top: `${axisHeight}px` }"></div>
          <div v-if="nowX >= 0 && nowX <= width" class="now" :style="{ left: `${nowX}px` }"></div>
          <div v-if="hoverX !== null" class="hover" :style="{ left: `${hoverX}px` }"></div>
      </div>
    </div>

    <div v-else-if="!data && loading" class="monitor-empty"><i class="pi pi-spin pi-spinner"></i> Cargando el monitor…</div>

    <Teleport to="body">
    <div v-if="tip && tipOpen" ref="tipBox" class="job-popover" :class="{ clickable: tip.kind === 'job' }" :style="tipStyle" @mouseenter="clearTipTimer" @mouseleave="tip?.kind !== 'job' && hideTip()" @click="onTipClick">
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
              <tr v-if="tip.job.childFloor"><td><i class="pi pi-sitemap"></i>Cerca de su padre</td><td>No antes del {{ dayText(tip.job.childFloor) }}</td></tr>
              <tr v-if="tip.job.delaysParent"><td><i class="pi pi-exclamation-triangle"></i>Aviso</td><td class="is-bad">Acaba después de que empiece su padre {{ tip.job.delaysParent }}</td></tr>
              <tr v-if="tip.job.reservedDay"><td><i class="pi pi-calendar-clock"></i>Planificada</td><td :class="{ 'is-bad': delayOf(tip.job) > 0 }">{{ dayText(tip.job.reservedDay) }}<template v-if="delayOf(tip.job) > 0"> · colocada {{ delayOf(tip.job) }} {{ delayOf(tip.job) === 1 ? "día" : "días" }} después</template></td></tr>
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
                  <small v-if="step.gap" class="route-gap" :title="step.gap.hint"><i class="pi pi-clock"></i> {{ step.gap.text }}</small>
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
          <p v-if="appliedNote(tip.job)" class="job-pop-note"><i class="pi pi-verified"></i> {{ appliedNote(tip.job) }}</p>
          <p v-if="reuseNote(tip.job)" class="job-pop-note is-reuse" :class="{ 'is-confirmed': tip.job.setupReuse?.state === 'CONFIRMED' }"><i class="pi pi-replay"></i> {{ reuseNote(tip.job) }}</p>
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

    <DetalleOT :job="picked" :before="pickedBefore" :actions="pickedActions" :resume-block-reason="pickedResumeBlockReason"
      :blocked="picked && isBlocked(picked) ? blockInfo(picked) : null" :share="picked && (reuseNote(picked) ?? shareNote(picked))"
      :duration="picked ? durationLabel(picked) : ''" :phases="picked ? jobsByOrder.get(picked.orderId) : undefined"
      :can-assign="!!picked && canAssign(picked)" :fmt="fmt" :bar-start="barStart" :bar-end="barEnd" :status-severity="statusSeverity"
      @close="picked = null" @act="onDrawerAction" @pin="openPin" @assign="openAssign" @open-order="openOrder" @release="openRelease" />
    <LiberarOF v-model="releaseVisible" :orderId="releaseOrderId" @done="onReleased" />

    <article v-if="unassigned.length" class="unassigned">
      <header><i class="pi pi-exclamation-circle"></i><strong>No se pueden planificar ({{ unassigned.length }})</strong><span class="unassigned-count">{{ unassignedOwn }} con problema propio · {{ unassigned.length - unassignedOwn }} esperan a otra fase</span></header>
      <ul>
        <li v-for="j in unassigned" :key="j.pkid">
          <button type="button" class="unassigned-detail" aria-haspopup="dialog" @click="pick(j)"><strong>{{ j.code }}</strong> <span class="muted">{{ j.orderCode }} · {{ j.productCode }}</span>
          <small>{{ j.issue ?? (j.noTimes ? "Sin tiempos (preparación y tiempo por unidad): el plan no puede darle duración." : "Sin máquina.") }}</small></button>
          <Button v-if="j.canPin" label="Fijar máquina y operarios" icon="pi pi-wrench" size="small" severity="warn" outlined class="assign-btn" @click.stop="openPin(j)" />
          <Button v-if="canAssign(j)" label="Asignar centro de trabajo" icon="pi pi-cog" size="small" severity="warn" outlined class="assign-btn" @click.stop="openAssign(j)" />
        </li>
      </ul>
    </article>
    <ResumenSecuenciador :data="data" />
    <Incidencia v-model="incidentVisible" @created="onIncidentChanged" />
    <PropuestaAgrupacion v-model="groupingVisible" :machineNames="machineNames" />
    <ReplanificarTaller v-model="replanVisible" @applied="load(true)" />
    <AsignarCentro v-model="assignVisible" :workOrderId="assignId" @assigned="onAssigned" />
    <FijarMaquina v-model="pinVisible" :workOrderId="pinId" @pinned="onAssigned" />
  </section>
  </Teleport>
</template>

<script setup lang="ts">
import { reservationDelayDays } from "@/services/Fabricacion/reservationDelay";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import SelectButton from "primevue/selectbutton";
import Popover from "primevue/popover";
import Slider from "primevue/slider";
import Tag from "primevue/tag";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import DetalleOT from "./Drawer_DetalleOT.vue";
import LiberarOF from "./Dlg_LiberarOF.vue";
import { matchingJobIds, type SequencerFilter } from "@/services/Fabricacion/sequencerFilters";
import { sequencerSummary } from "@/services/Fabricacion/sequencerSummary";
import type { MonitorJob } from "@/services/Fabricacion/monitorTypes";
import { sharePairs, type SharePair } from "@/services/Fabricacion/setupSharePairs";
import { jobContextText } from "@/services/Fabricacion/groupingTypes";
import AsignarCentro from "./Dlg_AsignarCentro.vue";
import FijarMaquina from "./Dlg_FijarMaquina.vue";
import Simulador from "./Pn_Simulador.vue";
import Incidencia from "./Dlg_Incidencia.vue";
import PropuestaAgrupacion from "./Dlg_PropuestaAgrupacion.vue";
import ReplanificarTaller from "./Dlg_ReplanificarTaller.vue";
import ResumenSecuenciador from "./Pn_ResumenSecuenciador.vue";
import { closeIncident, listIncidents, type Incident, type SimResult } from "@/services/Fabricacion/simulatorApi";
import { WORK_ORDER_STATUS_LABELS, ordGet, ordMessage, type WorkOrderAction, type WorkOrderRow } from "@/services/Fabricacion/ordersApi";
import { monitorPrefs } from "@/services/Fabricacion/boardPrefs";
import { ancestorsOf, packRows } from "@/services/Fabricacion/laneRows";

const emit = defineEmits<{ (e: "open-order", orderId: number): void; (e: "assigned", workOrderId: number): void; (e: "act", workOrderId: number, action: WorkOrderAction): void }>();

interface MonitorMachine { id: number; label: string; maxOperators: number; operators: string[]; windows: [string, string][]; downtimes?: [string, string][]; jobs: MonitorJob[] }
interface Lane { id: string; load?: number | null; label: string; sub: string; crew: string; jobs: MonitorJob[]; windows: [string, string][]; downs?: [string, string][] }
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
const groupingVisible = ref(false);
const replanVisible = ref(false);
const machineNames = computed<Record<number, string>>(() => Object.fromEntries((data.value?.machines ?? []).map((m) => [m.id, m.label])));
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
// Si «Reanudar» no está entre las acciones por falta de recursos vigentes, el motivo concreto a mostrar en el detalle.
const pickedResumeBlockReason = ref<string | null>(null);
async function loadPickedActions() {
  const id = picked.value?.pkid;
  pickedActions.value = [];
  pickedResumeBlockReason.value = null;
  if (!id) return;
  try {
    const row = await ordGet<WorkOrderRow>(`/WebGetManufacturingWorkOrder/${id}`);
    if (picked.value?.pkid === id) {
      pickedActions.value = row.actions ?? [];
      pickedResumeBlockReason.value = row.resumeBlockReason ?? null;
    }
  } catch {
    pickedActions.value = [];
    pickedResumeBlockReason.value = null;
  }
}
watch(() => [picked.value?.pkid, picked.value?.status], () => void loadPickedActions());
// Fases bloqueadas (no se pueden iniciar todavía): se reutiliza el mismo cálculo de «Bloqueadas» del Tablero de taller.
const releaseVisible = ref(false);
const releaseOrderId = ref<number | null>(null);
function openRelease(orderId: number) { releaseOrderId.value = orderId; releaseVisible.value = true; }
/** Tras reservar o liberar, el bloqueo puede haber desaparecido: se recarga el plan y el aviso de bloqueos. */
function onReleased() { void load(true); emit("assigned", 0); }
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
const labels = ref<HTMLElement>();
const canvas = ref<HTMLElement>();
const hoverLane = ref<string | null>(null);
const focusLane = ref<string | null>(null);
const activeLane = computed(() => hoverLane.value ?? focusLane.value);
const expanded = ref(false);
const expandButton = ref<HTMLButtonElement>();
const expandLabel = computed(() => expanded.value ? "Salir de pantalla completa" : "Pantalla completa");

// La vista se amplía dentro de la ventana para que los diálogos de PrimeVue sigan disponibles.
watch(expanded, (isExpanded, _, onCleanup) => {
  const app = document.getElementById("app");
  if (!app || !isExpanded) return;
  const previous = app.inert;
  app.inert = true;
  onCleanup(() => { app.inert = previous; });
}, { flush: "post" });

async function toggleExpanded() {
  hideTipNow();
  const left = scroller.value?.scrollLeft ?? 0;
  const top = scroller.value?.scrollTop ?? 0;
  expanded.value = !expanded.value;
  await nextTick();
  scroller.value?.scrollTo({ left, top });
  expandButton.value?.focus({ preventScroll: true });
}
function onEscape(event: KeyboardEvent) {
  if (tipOpen.value) hideTipNow();
  else if (expanded.value && !(event.target instanceof HTMLInputElement && query.value)) void toggleExpanded();
}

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
  const own = gapsOfPlan(j, lane);
  // Una OT iniciada fuera de turno (p. ej. un sábado) no trabaja entre ahora y el siguiente turno: ese tramo también es hueco, aunque el plan lo dé seguido.
  if (j.status !== "IN_PROGRESS" || !lane.windows.length || !data.value) return own;
  const merged = [...own, ...gapsFromWindows(j, lane)].sort((a, b) => a.abs - b.abs);
  const out: { abs: number; width: number }[] = [];
  for (const g of merged) {
    const last = out[out.length - 1];
    if (last && g.abs <= last.abs + last.width) last.width = Math.max(last.width, g.abs + g.width - last.abs);
    else out.push({ abs: g.abs, width: g.width });
  }
  return out;
};
const gapsOfPlan = (j: MonitorJob, lane: Lane) => {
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
  return gapsFromWindows(j, lane);
};
const gapsFromWindows = (j: MonitorJob, lane: Lane) => {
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
const rowsOf = (jobs: MonitorJob[]) => {
  // Se empaqueta en píxeles (lo que se ve), no en minutos: una fase muy corta ocupa un ancho mínimo y no debe taparse con la siguiente.
  // Las ramas paralelas de una misma OF no comparten fila aunque no se solapen (ver laneRows.ts).
  const items = jobs.filter((j) => barStart(j) && barEnd(j)).map((j) => ({ id: j.pkid, orderId: j.predecessors ? j.orderId : -j.pkid, a: barLeft(j), b: barLeft(j) + barWidth(j) }));
  return packRows(items, ancestors.value);
};
const ancestors = computed(() => {
  const direct = new Map<number, number[]>();
  for (const j of data.value?.machines.flatMap((m) => m.jobs) ?? []) direct.set(j.pkid, j.predecessors ?? []);
  return ancestorsOf(direct);
});
const packing = computed(() => new Map(lanes.value.map((l) => [l.id, rowsOf(l.visibleJobs)] as const)));
const laneHeightOf = (l: Lane) => laneHeight * (packing.value.get(l.id)?.count ?? 1);
/** Los textos caben dentro de cada tramo trabajado, sin invadir el hueco entre turnos. */
const barSegments = (job: MonitorJob, lane: Lane) => {
  const segments: { x: number; width: number }[] = [];
  const left = barLeft(job);
  const end = Math.max(8, barWidth(job) - 2);
  let x = 0;
  for (const gap of gapsOf(job, lane)) {
    const stop = Math.min(end, gap.abs - left);
    if (stop > x) segments.push({ x, width: stop - x });
    x = Math.max(x, gap.abs + gap.width - left);
  }
  if (x < end) segments.push({ x, width: end - x });
  return segments;
};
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
/** Días de desvío entre el día planificado a mano y donde el plan ha colocado la OT (0 si cae ese día). */
const delayOf = (j: MonitorJob) => reservationDelayDays(j.reservedDay, barStart(j));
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
/** La fase empezó antes del inicio de lo que se ve (p. ej. una OT iniciada fuera de turno): la barra se recorta en el borde izquierdo. */
/** Marcas de la barra (bloqueo, día reservado, retraso, preparación compartida). En un tramo estrecho solo cabe la más importante, para que no se amontonen. */
const barMarks = (j: MonitorJob, width: number) => {
  const all: { icon: string; cls: string; title: string }[] = [];
  if (isBlocked(j)) all.push({ icon: "pi pi-lock", cls: "", title: "Bloqueada" });
  if (late(j)) all.push({ icon: "pi pi-flag-fill", cls: "flag", title: "La OF acabaría después del objetivo" });
  if (j.reservedDay && delayOf(j) > 0) all.push({ icon: "pi pi-calendar-clock", cls: "flag", title: `Planificada para el ${dayText(j.reservedDay)} pero colocada ${delayOf(j)} ${delayOf(j) === 1 ? "día" : "días"} después: máquina u operarios ocupados, sin turno ese día o fase previa sin terminar` });
  else if (j.reservedDay) all.push({ icon: "pi pi-calendar", cls: "", title: `Reservada para el ${dayText(j.reservedDay)}` });
  if (j.setupShare || j.setupShareNext) all.push({ icon: "pi pi-link", cls: "", title: "Puede compartir preparación" });
  return width > 60 ? all : all.slice(0, 1);
};
const startsBeforeAxis = (j: MonitorJob) => {
  const start = barStart(j);
  return !!start && minutesToPx(t(start)) < -1;
};
const barClass = (j: MonitorJob) => ({
  moved: isMoved(j), better: isMoved(j) && effectByOrder.value.get(j.orderId) === "IMPROVED", worse: isMoved(j) && effectByOrder.value.get(j.orderId) === "WORSE",
  run: j.status === "IN_PROGRESS", pause: j.status === "PAUSED", ready: j.status === "READY", wait: isWaiting(j), late: late(j), selected: picked.value?.pkid === j.pkid,
  blocked: isBlocked(j), urgent: isBlocked(j) && isUrgent(j),
  reserved: !!j.reservedDay, cutLeft: startsBeforeAxis(j), matched: !!query.value.trim(), hidden: !barStart(j) || barLeft(j) > width.value,
});

/** «2027-01-01» → «01/01/2027». */
const dayText = (value: string) => `${value.substring(8, 10)}/${value.substring(5, 7)}/${value.substring(0, 4)}`;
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
/** Hueco entre el fin de la fase anterior y el inicio de ésta: la espera propia de la fase anterior (secado, reposo…) y, si sobra, el resto. */
function routeGap(prev: MonitorJob | null, job: MonitorJob): { text: string; hint: string } | null {
  const prevEnd = prev ? barEnd(prev) : null;
  const start = barStart(job);
  if (!prev || !prevEnd || !start) return null;
  const gap = Math.round((t(start) - t(prevEnd)) / 60000);
  if (gap < 1) return null;
  const wait = Math.round(prev.waitMinutes ?? 0);
  const rest = gap - wait;
  if (wait > 0 && rest < 1) return { text: `${gap} min de espera tras «${prev.operation ?? prev.code}»`, hint: "Es el tiempo de espera definido en la ruta para la fase anterior." };
  if (wait > 0) return { text: `${gap} min hasta empezar: ${wait} de espera de la fase anterior y ${rest} más`, hint: "Esos minutos de más son porque la máquina o los operarios estaban ocupados, o porque otra fase de la que depende acaba después." };
  return { text: `${gap} min hasta empezar`, hint: "La fase anterior no tiene espera: es porque la máquina o los operarios estaban ocupados, o porque otra fase de la que depende acaba después." };
}
const tipRoute = computed(() => {
  const empty = { steps: [] as { job: MonitorJob; rel: "before" | "current" | "after"; gap: { text: string; hint: string } | null }[], index: 0, total: 0, hiddenBefore: 0, hiddenAfter: 0 };
  const cur = tip.value?.kind === "job" ? tip.value.job : null;
  if (!cur) return empty;
  const list = jobsByOrder.value.get(cur.orderId) ?? [];
  const index = list.findIndex((j) => j.pkid === cur.pkid);
  if (index < 0 || list.length < 2) return empty;
  const from = Math.max(0, index - 2);
  const to = Math.min(list.length, index + 3);
  return {
    steps: list.slice(from, to).map((job, n) => ({
      job, rel: (from + n < index ? "before" : from + n > index ? "after" : "current") as "before" | "current" | "after",
      gap: routeGap(from + n > 0 ? list[from + n - 1] : null, job),
    })),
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
  if (picked.value || pinVisible.value || assignVisible.value) return;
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
/** La ficha de una fase sale con el botón de información de la barra (no al dejar el ratón quieto); se cierra al pulsarlo otra vez, con Esc o al hacer clic fuera. */
function toggleInfo(event: Event, job: MonitorJob) {
  const bar = (event.currentTarget as HTMLElement).closest(".bar") as HTMLElement | null;
  if (!bar) return;
  if (tipOpen.value && tip.value?.kind === "job" && tip.value.job.pkid === job.pkid) { hideTipNow(); return; }
  clearTipTimer();
  tip.value = { kind: "job", job };
  tipStyle.value = { ...tipStyle.value, visibility: "hidden" };
  tipOpen.value = true;
  void nextTick(() => placeTip(bar));
}
function closeTipOutside(event: Event) {
  if (!tipOpen.value || tip.value?.kind !== "job") return;
  const target = event.target as HTMLElement | null;
  if (target?.closest(".job-popover, .bar-info")) return;
  hideTipNow();
}
function closeTipOnEsc(event: KeyboardEvent) {
  if (event.key === "Escape" && tipOpen.value) hideTipNow();
}
onMounted(() => { document.addEventListener("click", closeTipOutside, true); document.addEventListener("keydown", closeTipOnEsc); });
onBeforeUnmount(() => { clearTipTimer(); document.removeEventListener("click", closeTipOutside, true); document.removeEventListener("keydown", closeTipOnEsc); });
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
// Preparación reutilizada: «prevista» = el plan la descuenta porque ya van seguidas; «confirmada» = el operario respondió Sí al iniciar; «declinada» = respondió No.
const reuseNote = (j: MonitorJob): string | null => {
  const r = j.setupReuse;
  if (!r) return null;
  const from = r.fromCode ?? "la OT anterior";
  if (r.state === "PLANNED") return `Preparación reutilizada (prevista): sale justo después de ${from} en la misma máquina, con la misma pieza, operación y ruta. Se descuentan ${r.minutes} min en el plan. Se confirma en taller al iniciar.`;
  if (r.state === "CONFIRMED") return `Preparación reutilizada (confirmada en taller): el operario indicó que la máquina seguía preparada desde ${from}. Se descontaron ${r.minutes} min.`;
  return `Preparación completa: en taller se indicó que la máquina no seguía preparada${r.fromCode ? ` desde ${r.fromCode}` : ""}.`;
};
// Plan aplicado desde «Replanificar taller»: la secuencia y la máquina de esta OT vienen de un plan aprobado.
const appliedNote = (j: MonitorJob): string | null => (j.appliedPlan ? `Plan aplicado por ${j.appliedPlan.by ?? "—"}${j.appliedPlan.at ? ` el ${j.appliedPlan.at.replace("T", " ")}` : ""}. Los horarios se recalculan con el reloj del taller; la secuencia y la máquina son las aprobadas.` : null);
const reuseStats = computed(() => {
  const stats = { planned: 0, plannedMinutes: 0, confirmed: 0, confirmedMinutes: 0 };
  for (const j of (data.value?.machines ?? []).flatMap((m) => m.jobs)) {
    if (j.setupReuse?.state === "PLANNED") {
      stats.planned += 1;
      stats.plannedMinutes += j.setupReuse.minutes;
    } else if (j.setupReuse?.state === "CONFIRMED") {
      stats.confirmed += 1;
      stats.confirmedMinutes += j.setupReuse.minutes;
    }
  }
  return stats;
});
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
// Resumen al pasar por encima del aviso: una fila por pareja (máquina, OT, ahorro y si ya van seguidas).
const shareOp = ref<InstanceType<typeof Popover> | null>(null);
const sharePairList = computed(() => sharePairs((data.value?.machines ?? []).flatMap((m) => m.jobs)));
let shareCloseTimer: number | undefined;
function cancelShareClose() {
  if (shareCloseTimer !== undefined) window.clearTimeout(shareCloseTimer);
  shareCloseTimer = undefined;
}
function showShare(event: Event) {
  cancelShareClose();
  shareOp.value?.show(event);
}
function toggleShare(event: Event) {
  cancelShareClose();
  shareOp.value?.toggle(event);
}
function hideShareSoon() {
  cancelShareClose();
  shareCloseTimer = window.setTimeout(() => shareOp.value?.hide(), 250);
}
function openSharePair(pair: SharePair) {
  cancelShareClose();
  shareOp.value?.hide();
  pick(pair.next);
}
onBeforeUnmount(cancelShareClose);
// Mismo resultado que la Cola de trabajo y que «Iniciar»: con un bloqueo real la OT está «Pendiente», no «Lista».
const shownStatus = (j: MonitorJob) => (isBlocked(j) ? "PENDING" : j.status);

const runningOf = (m: { jobs: MonitorJob[] }) => m.jobs.find((j) => j.status === "IN_PROGRESS") ?? null;
const nextOf = (m: { jobs: MonitorJob[] }) => [...m.jobs].filter((j) => j.start).sort((a, b) => t(a.start!) - t(b.start!))[0] ?? null;
function laneStatus(l: Lane) {
  if (l.id === NO_OPERATOR) return { tone: "idle", label: "Sin dotar" };
  if (runningOf(l)) return { tone: "run", label: mode.value === "operators" ? "Trabajando" : "En curso" };
  if (l.jobs.some((j) => j.status === "PAUSED")) return { tone: "pause", label: "Pausada" };
  if (!l.jobs.length) return { tone: "idle", label: "Libre" };
  if (l.jobs.every(isBlocked)) return { tone: "blocked", label: "Con bloqueo" };
  return { tone: "ready", label: "Con trabajo" };
}

const pick = (job: MonitorJob) => { picked.value = job; };
function onDrawerAction(id: number, action: WorkOrderAction) {
  picked.value = null;
  emit("act", id, action);
}
function openOrder(id: number) {
  picked.value = null;
  emit("open-order", id);
}
watch(viewMode, () => { picked.value = null; hideTipNow(); });


// Asignar el centro de trabajo de una fase que todavía no ha empezado.
const assignVisible = ref(false);
const assignId = ref<number | null>(null);
const canAssign = (job: MonitorJob) => job.status === "PENDING" || job.status === "READY";
const pinVisible = ref(false);
const pinId = ref<number | null>(null);
const openPin = (job: MonitorJob) => { picked.value = null; pinId.value = job.pkid; pinVisible.value = true; };
const openAssign = (job: MonitorJob) => { picked.value = null; assignId.value = job.pkid; assignVisible.value = true; };
const onAssigned = async (workOrderId: number) => { await load(true); emit("assigned", workOrderId); };

function onScroll() {
  hideTipNow();
  hoverX.value = null;
}
function onMove(event: MouseEvent) {
  if (!canvas.value || !labels.value) return;
  const x = event.clientX - canvas.value.getBoundingClientRect().left;
  hoverX.value = event.clientX > labels.value.getBoundingClientRect().right && x <= width.value ? x : null;
}

// La columna fija no forma parte del eje temporal.
const timelineWidth = () => (scroller.value?.clientWidth ?? 0) - (labels.value?.offsetWidth ?? 0);

/** Cambia la escala y mantiene en su sitio la hora que está bajo {@code anchorPx} (por defecto, el centro visible). */
function setZoom(next: number, anchorPx?: number) {
  const el = scroller.value;
  const clamped = Math.min(MAX_PPH, Math.max(MIN_PPH, next));
  if (!el || Math.abs(clamped - pph.value) < 0.01) return;
  const anchor = anchorPx ?? timelineWidth() / 2;
  const hours = (el.scrollLeft + anchor) / pph.value;
  pph.value = clamped;
  void nextTick(() => { el.scrollLeft = Math.max(0, hours * clamped - anchor); });
}
const zoomBy = (factor: number) => setZoom(pph.value * factor);
function fit() {
  const el = scroller.value;
  if (el) setZoom((timelineWidth() - 2) / (days.value * 24));
  void nextTick(() => { if (scroller.value) scroller.value.scrollLeft = 0; });
}
function onWheel(event: WheelEvent) {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  const box = labels.value?.getBoundingClientRect();
  setZoom(pph.value * (event.deltaY < 0 ? 1.15 : 1 / 1.15), box && event.clientX > box.right ? event.clientX - box.right : undefined);
}

function scrollToNow(smooth = false) {
  const el = scroller.value;
  if (!el || nowX.value < 0) return;
  el.scrollTo({ left: Math.max(0, nowX.value - 140), behavior: smooth ? "smooth" : "auto" });
}

/** Posición por defecto: la primera fase planificada que sigue abierta; sin ninguna, el momento actual. */
function scrollToFirstJob(smooth = false) {
  const el = scroller.value;
  if (!el) return;
  const jobs = [...(data.value?.machines.flatMap((m) => m.jobs) ?? []), ...(data.value?.unassigned ?? [])]
    .filter((j) => barStart(j) && j.status !== "DONE" && j.status !== "CANCELLED");
  if (!jobs.length) return scrollToNow(smooth);
  const first = Math.min(...jobs.map(barLeft));
  if (smooth && first > width.value && days.value < 30) {
    // Pulsado a mano: la primera fase cae más allá del periodo que se ve (p. ej. por su día reservado); se amplía hasta incluirla y se va a ella.
    const index = Math.floor(first / (24 * pph.value));
    pendingDay = index;
    days.value = Math.min(30, Math.max(days.value, index + 1));
    return;
  }
  el.scrollTo({ left: Math.max(0, first - 140), behavior: smooth ? "smooth" : "auto" });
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

watch(days, async () => {
  await load();
  await nextTick();
  if (pendingDay !== null) {
    const day = pendingDay;
    pendingDay = null;
    scrollToDay(day);
  } else scrollToFirstJob();
});

// Calendario para situarse en una fecha: amplía el periodo si hace falta (máx. 30 días, lo que calcula el Back) y desplaza hasta ese día.
const goDate = ref<Date | null>(null);
let pendingDay: number | null = null;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const goMin = computed(() => startOfDay(data.value ? new Date(origin.value) : new Date()));
const goMax = computed(() => new Date(goMin.value.getTime() + 29 * 86_400_000));
/** Se sitúa en la primera fase abierta de ese día; si ese día no hay ninguna, a las 07:00 de ese día (no salta a un día posterior). */
function scrollToDay(index: number) {
  const dayStart = index * 24 * pph.value;
  const dayEnd = dayStart + 24 * pph.value;
  const jobs = [...(data.value?.machines.flatMap((m) => m.jobs) ?? []), ...(data.value?.unassigned ?? [])]
    .filter((j) => barStart(j) && j.status !== "DONE" && j.status !== "CANCELLED")
    .map(barLeft)
    .filter((x) => x >= dayStart - 1 && x < dayEnd);
  const target = (jobs.length ? Math.min(...jobs) : dayStart + 7 * pph.value) - 140;
  scroller.value?.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
}
function goToDate(value: Date | Date[] | (Date | null)[] | null | undefined) {
  const date = Array.isArray(value) ? value[0] : value;
  if (!date) return;
  const index = Math.max(0, Math.round((startOfDay(date).getTime() - goMin.value.getTime()) / 86_400_000));
  goDate.value = null;
  const needed = Math.min(30, Math.max(days.value, index + 1));
  if (needed !== days.value) {
    pendingDay = index;
    days.value = needed;
  } else scrollToDay(index);
}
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
const machineLoads = computed(() => new Map(data.value
  ? sequencerSummary(data.value).loads.map((item) => [item.id, item.percent] as const) : []));
const buildLanes = (d: MonitorData): Lane[] => {
  if (mode.value === "machines") {
    return d.machines.map((m) => {
      const current = runningOf(m);
      return {
        id: `m${m.id}`, label: m.label, load: machineLoads.value.get(m.id), jobs: m.jobs, windows: m.windows, downs: m.downtimes,
        sub: current ? `${current.code} · ${current.productCode}` : m.jobs.length ? `Siguiente: ${nextOf(m)?.code ?? "—"}` : "Libre",
        crew: current ? barWho(current) : `${m.operators.length} autorizados · máx. ${m.maxOperators}`,
      };
    });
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
// Los filtros solo cambian la vista. Carga, rutas y alertas se calculan con el plan completo.
const query = ref("");
const filter = ref<SequencerFilter>("all");
const filtering = computed(() => !!query.value.trim() || filter.value !== "all");
const clearFilters = () => { query.value = ""; filter.value = "all"; };
const filterOptions: { id: SequencerFilter; label: string; icon?: string; title?: string }[] = [
  { id: "all", label: "Todas" }, { id: "run", label: "En curso" }, { id: "pause", label: "Pausadas" },
  { id: "ready", label: "Listas" }, { id: "wait", label: "En espera", title: "Esperan a otras fases" },
  { id: "blocked", label: "Bloqueadas", icon: "pi pi-lock" },
  { id: "late", label: "Con retraso", icon: "pi pi-flag-fill", title: "OT cuya OF terminaría fuera de plazo" },
  { id: "unassigned", label: "Sin máquina", icon: "pi pi-exclamation-circle" },
];
const filters = computed(() => {
  const plan = data.value;
  const jobs = [...indexJobs(plan).values()];
  const context = {
    isBlocked, isWaiting, late,
    unassignedIds: new Set(plan?.unassigned.map((j) => j.pkid)),
    machineLabels: new Map(plan?.machines.map((m) => [m.id, m.label] as const)),
  };
  const found = matchingJobIds(jobs, query.value, "all", context);
  const results = jobs.filter((job) => found.has(job.pkid));
  return filterOptions.map((option) => {
    const ids = option.id === "all" ? found : matchingJobIds(results, "", option.id, context);
    return { ...option, ids, count: ids.size };
  });
});
const matches = computed(() => filters.value.find((option) => option.id === filter.value)!.ids);
const visibleJob = (job: MonitorJob) => !filtering.value || matches.value.has(job.pkid);
// Primero las fases con problema propio (la causa); después las que solo esperan a otra.
const unassigned = computed(() => [...(data.value?.unassigned.filter(visibleJob) ?? [])].sort((a, b) => Number(!!a.issueInherited) - Number(!!b.issueInherited)));
const unassignedOwn = computed(() => unassigned.value.filter((j) => !j.issueInherited).length);
const allLanes = computed(() => data.value ? buildLanes(data.value) : []);
const baseLanes = computed(() => viewMode.value === "compare" && sim.value ? buildLanes(sim.value.base) : []);
/** En comparación permanece visible la fila de origen de cada OT desplazada. */
const ghostsOf = (l: Lane) => (viewMode.value !== "compare" ? [] : (baseLanes.value.find((b) => b.id === l.id)?.jobs ?? [])
  .filter((j) => visibleJob(j) && j.start && differs(j, scenIndex.value.get(j.pkid)) && barWidth(j) > 0 && barLeft(j) < width.value));
// La actividad y la dotación reales de una fila no dependen de la OT buscada.
const lanes = computed(() => allLanes.value
  .map((l) => ({ ...l, state: laneStatus(l), visibleJobs: filtering.value ? l.jobs.filter(visibleJob) : l.jobs }))
  .filter((l) => !filtering.value || l.visibleJobs.length || ghostsOf(l).length));
/** OT que coinciden con el filtro pero empiezan después del horizonte elegido: no se pueden pintar, y sin aviso parece que no existen. */
const beyondHorizon = computed(() => lanes.value.flatMap((lane) => lane.visibleJobs).filter((j) => !!barStart(j) && barLeft(j) > width.value));
const beyondFirst = computed(() => {
  const starts = beyondHorizon.value.map((j) => barStart(j)!).sort();
  return starts.length ? `${starts[0].substring(8, 10)}/${starts[0].substring(5, 7)} ${starts[0].substring(11, 16)}` : "";
});
/** Fecha de la más cercana de esas OT si se puede mostrar (hasta 30 días vista); si no, null. */
const beyondDate = computed<Date | null>(() => {
  const first = beyondHorizon.value.map((j) => barStart(j)!).sort()[0];
  if (!first) return null;
  const day = new Date(Number(first.substring(0, 4)), Number(first.substring(5, 7)) - 1, Number(first.substring(8, 10)));
  return day >= goMin.value && day <= goMax.value ? day : null;
});
watch([query, filter, mode], async () => {
  hideTipNow();
  await nextTick();
  const el = scroller.value;
  if (!el) return;
  el.scrollTop = 0;
  if (!filtering.value) return scrollToFirstJob();
  const starts = lanes.value.flatMap((lane) => lane.visibleJobs.map(barLeft));
  const inView = starts.filter((x) => x <= width.value);
  if (inView.length) el.scrollLeft = Math.max(0, Math.min(...inView) - 40);
  // Si todas las OT del filtro empiezan después de lo que se pinta, se va directamente a la fecha de la primera (hasta 30 días vista).
  else if (beyondDate.value) goToDate(beyondDate.value);
  else if (starts.length) el.scrollLeft = Math.max(0, Math.min(...starts) - 40);
});
/** Operarios que el plan asigna a la fase (todos los de la operación). */
const barWho = (j: MonitorJob) => ((j.operators ?? []).length ? j.operators.join(", ") : "Sin operario");
const jobLabel = (j: MonitorJob) => [
  j.code, j.operation, j.orderCode, j.productCode, j.resource, barWho(j),
  isBlocked(j) ? "Bloqueada" : WORK_ORDER_STATUS_LABELS[j.status] ?? j.status,
  fmt(barStart(j)) + " – " + fmt(barEnd(j)), late(j) && "OF con retraso",
  (j.setupShare || j.setupShareNext) && "Puede compartir preparación",
].filter(Boolean).join(" · ");
const barTimes = (j: MonitorJob) => `${(barStart(j) ?? "").substring(11, 16)} – ${(barEnd(j) ?? "").substring(11, 16)}`;

onMounted(async () => {
  const saved = await monitorPrefs.load();
  if (saved) {
    if (saved.days && dayOptions.some((o) => o.value === saved.days)) days.value = saved.days;
    if (saved.zoom) pph.value = Math.min(MAX_PPH, Math.max(MIN_PPH, saved.zoom));
    if (saved.auto !== undefined) auto.value = saved.auto;
    if (saved.mode) mode.value = saved.mode;
  }
  await nextTick();
  prefsReady = true;
  await load();
  await nextTick();
  scrollToFirstJob();
  schedule();
});
onBeforeUnmount(() => {
  window.clearInterval(timer);
  // Si se sale justo después de un cambio, no se pierde.
  if (prefsReady) { window.clearTimeout(prefsTimer); void monitorPrefs.save({ days: days.value, zoom: Math.round(pph.value * 100) / 100, auto: auto.value, mode: mode.value }); }
});
</script>

<style scoped>
.monitor { display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; align-content: start; gap: 9px; margin-top: 9px; color: #243044; }
.monitor-expanded { position: fixed; inset: 0; z-index: 1000; margin: 0; padding: 12px; overflow: auto; overscroll-behavior: contain; background: #f7faf1; }
:global(body:has(.monitor-expanded)) { overflow: hidden; }
.monitor-bar, .monitor-controls, .legend, .plan-key, .live-tools {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
}
.monitor-bar { justify-content: space-between; padding: 7px 10px; border: 1px solid #dfe8c8; border-radius: 12px; background: #fff; }
.monitor-controls { min-width: 0; }
.mode-switch :deep(.p-togglebutton-content) { display: inline-flex; align-items: center; gap: 6px; }
.monitor-controls :deep(.p-togglebutton) { font-size: .92rem; }
.monitor-controls :deep(.p-togglebutton:not(.p-togglebutton-checked)) { color: #536174; }
.monitor-controls :deep(.p-togglebutton-checked) { color: #405600; }
.zoom { display: inline-flex; align-items: center; gap: 2px; padding: 0 4px; border: 1px solid #e3e8d4; border-radius: 999px; background: #fbfdf6; }
.zoom-slider { width: clamp(68px, 7vw, 110px); margin: 0 6px; }
.live-tools { gap: 2px; }
.auto, .expand-button, .stat, .clear-filters, .unassigned-detail {
  display: inline-flex; align-items: center; gap: 6px; min-height: 32px; border: 0; color: inherit; background: none; font: inherit; cursor: pointer;
}
.auto, .expand-button { padding: 6px 10px; border-radius: 8px; background: #eef0f3; color: #495569; font-size: .88rem; font-weight: 650; }
.auto.on { background: #e6f5ee; color: #106451; }
.expand-button { color: #42590a; background: #eff5dd; }
.monitor button:focus-visible, .sequencer:focus-visible { outline: 2px solid #526c10; outline-offset: 2px; }
.job-search { flex: 1 1 265px; min-width: 0; max-width: 380px; }
.job-search :deep(input) { width: 100%; font-size: .92rem; }
.job-search :deep(input::placeholder) { color: #626e7f; }
.legend, .plan-key { gap: 6px; font-size: .88rem; color: #455369; }
.stat { padding: 4px 9px; border: 1px solid #dfe5dc; border-radius: 8px; background: #fff; font-weight: 600; }
.stat b { font-size: .95rem; color: #243044; font-variant-numeric: tabular-nums; }
.stat.none { color: #677182; background: #f7f8f9; }
.stat:hover, .expand-button:hover, .auto:hover { box-shadow: inset 0 0 0 1px #98ae57; }
.stat[aria-pressed="true"] { border-color: #839f22; color: #354a08; background: #eef5d9; box-shadow: inset 0 -2px #8eac20; }
.stat:is(.blocked, .late, .unassigned) i { color: #b52e31; font-size: .88rem; }
.clear-filters { color: #4a6012; font-weight: 650; text-decoration: underline; }
.plan-key { padding-inline: 3px; gap: 5px 16px; }
.share { color: #465e16; }
.legend-shift { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
.dot { display: inline-block; width: 11px; height: 11px; border-radius: 3px; }
.dot.run { background: #147452; }
.dot.pause { background: #f6bd51; }
.dot.ready { background: #2863ab; }
.dot.wait { background: #c9d4e4; }
.dot.shift-key { background: #fff; border: 1px solid #b2c18f; border-top: 3px solid #94b955; }
.dot.off-key { margin-left: 6px; background: #e3e8ec; border: 1px solid #b6c0cd; }
.dot.reserved-key { margin-left: 6px; background: #fff; border: 2px dashed #3f6bb0; }

/* Un único desplazamiento en ambos ejes mantiene sincronizadas las filas y las cabeceras. */
.sequencer {
  --resource-width: clamp(260px, 23vw, 335px);
  display: flex; align-items: flex-start; position: relative; isolation: isolate; overflow: auto; max-height: 70dvh;
  scroll-padding: 58px 8px 8px var(--resource-width); background: #fff;
  border: 1px solid #d6dfc7; border-radius: 12px; box-shadow: 0 5px 14px #1f293709;
}
.monitor-expanded .sequencer { max-height: max(280px, calc(100dvh - 165px)); }
.labels { position: sticky; left: 0; z-index: 5; flex: 0 0 var(--resource-width); min-width: 0; background: #fff; border-right: 1px solid #ccd7c0; box-shadow: 3px 0 7px #283f1910; }
.resource-head, .axis { position: sticky; top: 0; z-index: 4; background: #f5f8ed; border-bottom: 1px solid #cdd9bb; }
.resource-head, .label-foot, .label-status { display: flex; justify-content: space-between; align-items: center; gap: 7px; }
.resource-head { padding: 0 12px; font-size: .96rem; font-weight: 750; color: #3e501d; }
.resource-head i { margin-right: 4px; }
.resource-head small { font-size: .82rem; font-weight: 600; }
.label-row { display: grid; align-content: center; gap: 3px; grid-template-columns: minmax(0, 1fr); padding: 0 12px; border-bottom: 1px solid #dee5dd; }
.label-row.empty-resource { min-height: 76px; }
.label-row.empty-resource strong { white-space: normal; }
.label-row.odd { background: #f8faf6; }
.label-row.highlighted { background: #eef5d9; box-shadow: inset 4px 0 #91b020; }
.label-row strong, .label-row small, .bar-text > * { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.label-row strong { font-size: .96rem; }
.label-status { justify-content: start; }
.label-row small { font-size: .85rem; color: #526074; }
.crew i { font-size: .82rem; margin-right: 3px; }
.load-meter { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex: none; font-size: .85rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.load-meter span { width: 46px; height: 6px; border-radius: 6px; overflow: hidden; background: #e2e8d9; }
.load-meter i { display: block; height: 100%; background: #789817; }
.state-pill { flex: none; padding: 2px 6px; border-radius: 5px; background: #e9edf0; color: #505b6b; font-size: .8rem; font-weight: 700; }
.state-pill.blocked { background: #ffe2dc; color: #822821; }
.state-pill.run { background: #d9f0e4; color: #126142; }
.state-pill.pause { background: #ffedc5; color: #764905; }
.state-pill.ready { background: #e1ecfd; color: #254f90; }
.canvas { position: relative; flex: none; }
.day-cell { position: absolute; top: 0; height: 26px; padding: 5px 8px; border-right: 1px solid #ced8bf; font-size: .9rem; font-weight: 750; color: #3d4a5e; white-space: nowrap; }
.day-cell span { position: sticky; left: calc(var(--resource-width) + 10px); }
.day-cell.today { color: #135c47; background: #e5f3e8; }
.day-cell.weekend { color: #7a4e0c; background: #fbf3e2; }
.tick { position: absolute; bottom: 5px; transform: translateX(-50%); color: #445369; font-size: .85rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.tick.first { transform: translateX(4px); }
.time-grid { position: relative; }
.lane { position: relative; width: 100%; border-bottom: 1px solid #dce3db; background: #edf0f3; }
.lane.odd { background: #e7ebef; }
.lane::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(90deg, #64748b26 1px, transparent 1px) 0 0 / var(--step) 100%; }
.lane.highlighted::after { background-color: #a4c61917; box-shadow: inset 0 1px #a5bb5d, inset 0 -1px #a5bb5d; }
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
.shift { position: absolute; inset-block: 0; background: #fff; box-shadow: inset 0 3px #bed792; pointer-events: none; }
.lane.odd .shift { background: #fbfcf9; }
.past { position: absolute; bottom: 0; background: #27364d12; pointer-events: none; }
.bar {
  position: absolute; height: 54px; padding: 0; border: 0; border-radius: 7px; color: #fff; font: inherit;
  text-align: left; cursor: pointer; overflow: clip; background: #2863ab; box-shadow: 0 2px 4px #1f29371c; z-index: 1;
}
.bar:hover, .bar.selected, .monitor .bar:focus-visible { outline: 2px solid #253549; outline-offset: 1px; z-index: 2; }
.bar.hidden { display: none; }
.bar.run { background: #147452; }
.bar.pause { background: #ffcb68; color: #503407; }
.bar.wait { color: #263a57; background: #d7e1ef; }
.bar.blocked { color: #822821; background: #ffe2dc; }
.bar.blocked.urgent { background: #ffccc4; color: #721f18; }
.bar.late::after, .bar.blocked.urgent::before { content: ""; position: absolute; inset: auto 0 0; height: 3px; background: #bc2638; }
.bar.blocked.urgent::before { inset: 0 auto 0 0; height: auto; width: 3px; }
.beyond { color: #7a4a00; }
.go-date { width: 9.5rem; }
.go-date :deep(.go-date-input) { font-size: .85rem; }
.beyond-link { border: 0; background: none; padding: 0 0 0 .35rem; color: #5c7a00; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
.bar.reserved { border: 2px dashed #3f6bb0; }
.bar.matched { outline: 2px solid #739504; outline-offset: 1px; }
.bar.moved { box-shadow: 0 0 0 3px #f59e0b; }
.bar.moved.better { box-shadow: 0 0 0 3px #16a34a; }
.bar.moved.worse { box-shadow: 0 0 0 3px #dc2626; }
.bar-segment { position: absolute; inset-block: 0; overflow: clip; display: flex; align-items: center; padding-inline: min(7px, 5%); }
.bar-text { position: sticky; left: calc(var(--resource-width) + 8px); display: grid; min-width: 0; line-height: 1.24; }
.bar-text strong { font-size: .94rem; font-weight: 750; }
.bar-text small { font-size: .85rem; }
.bar-time { font-variant-numeric: tabular-nums; }
.bar.cut-left { border-top-left-radius: 0; border-bottom-left-radius: 0; border-left-width: 0; margin-left: 2px; }
.bar-cut { position: absolute; left: 3px; top: 3px; font-size: .8rem; opacity: .75; pointer-events: none; }
.bar.cut-left .bar-text { padding-left: 14px; }
.bar-info { position: absolute; right: 4px; bottom: 3px; z-index: 2; display: grid; width: 18px; height: 18px; place-items: center; border-radius: 50%; font-size: .78rem; color: inherit; background: rgba(255, 255, 255, .55); opacity: .55; cursor: pointer; transition: opacity .12s, background .12s; }
.bar:hover .bar-info, .bar-info:focus-visible { opacity: 1; background: rgba(255, 255, 255, .9); }
.bar-info:hover { background: #fff; box-shadow: 0 1px 4px rgba(31, 41, 55, .3); }
.bar-info:focus-visible { outline: 2px solid #5e7c00; outline-offset: 1px; }
.bar-of { font-weight: 600; opacity: .8; }
.bar-text small.bar-desc { font-size: .92rem; font-weight: 650; }
.bar-marks { display: grid; flex: none; gap: 2px; margin-left: auto; padding-left: 3px; }
.bar-marks i { font-size: .83rem; }
.bar-marks.has-info { margin-right: 26px; }
.bar-marks .flag { color: #b62032; background: #fff; border-radius: 4px; padding: 2px; }
.job-block { margin-top: 8px; padding: 8px 10px; border: 1px solid #f1c98a; border-radius: 8px; background: #fff7e8; color: #7a4a00; font-size: 0.78rem; }
.job-block-title { margin: 0 0 4px; font-weight: 800; }
.job-block-title i, .job-block-when i { margin-right: 6px; }
.job-block ul { margin: 0; padding-left: 18px; }
.job-block li { margin: 2px 0; }
.job-block-when { margin: 6px 0 0; font-weight: 700; }
.off-shift { position: absolute; height: 0; border-top: 2px dotted #8a9bb0; pointer-events: none; }
.now, .hover { position: absolute; inset-block: 0; width: 2px; background: #bf2638; pointer-events: none; z-index: 3; }
.hover { width: 1px; background: #26364f80; }
.resource-caption { display: grid; justify-items: start; gap: 3px; }
.now-time { padding: 0; border: 0; cursor: pointer; color: #a71f33; background: none; font-size: .85rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.now-time i { font-size: .8rem; }
.now-pointer { position: absolute; bottom: 0; transform: translateX(-50%); border: 5px solid transparent; border-bottom: 0; border-top: 6px solid #bf2638; }
.hover-time { position: absolute; top: 29px; transform: translateX(-50%); padding: 2px 7px; border-radius: 5px; background: #26364f; color: #fff; font-size: .85rem; font-weight: 700; white-space: nowrap; pointer-events: none; }
.monitor-error { display: flex; align-items: center; gap: 10px; padding: 11px 14px; border: 1px solid #f0d6d6; border-radius: 10px; color: #b23131; background: #fff8f8; }
.monitor-empty { padding: 30px; text-align: center; color: #778192; }
.muted { color: #536276; }
.incidents header, .sim-key { flex-wrap: wrap; }
article.unassigned { padding: 12px 16px; border: 1px solid #f0d6d6; border-radius: 14px; background: #fff8f8; }
.unassigned header { display: flex; align-items: center; gap: 8px; color: #b23131; flex-wrap: wrap; }
.unassigned-count { color: #735050; font-size: .85rem; }
.unassigned ul { display: grid; gap: 6px; margin: 8px 0 0; padding: 0; list-style: none; }
.unassigned li { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 7px 10px; border-radius: 9px; background: #fff; border: 1px solid #f3e1e1; }
.unassigned-detail { flex: 1 1 340px; flex-wrap: wrap; text-align: left; }
.unassigned-detail small { flex-basis: 100%; color: #735050; }
.unassigned-detail:hover strong { text-decoration: underline; }
@media (max-width: 900px) {
  .sequencer { --resource-width: 220px; }
  .load-meter span, .resource-head small { display: none; }
  .monitor-expanded .sequencer { max-height: 65dvh; }
}
@media (max-width: 580px) {
  .sequencer { --resource-width: 144px; }
  .resource-head, .label-row { padding-inline: 7px; }
  .label-status small { display: none; }
  .label-row strong { font-size: .87rem; }
  .job-search { flex-basis: 100%; max-width: none; }
  .monitor-controls { gap: 4px; }
  .legend-shift { margin-left: 0; flex-wrap: wrap; }
}

.job-popover { position: fixed; z-index: 3000; max-width: calc(100vw - 16px); overflow: auto; padding: 12px 14px; border: 1px solid #dfe6c8; border-radius: 10px; background: #fff; box-shadow: 0 12px 28px rgba(31, 41, 55, 0.22); }
.job-popover.clickable { cursor: pointer; }
.job-pop { width: min(380px, calc(100vw - 48px)); overflow-wrap: anywhere; }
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
.job-pop-note.is-reuse { background: #eaf3ff; color: #1f4f8f; }
.job-pop-note.is-reuse i { color: #2f6fc0; }
.job-pop-note.is-reuse.is-confirmed { background: #e3f6e8; color: #1d5c32; }
.job-pop-note.is-reuse.is-confirmed i { color: #23924b; }
.reuse-chip { margin-left: 10px; padding: 2px 8px; border-radius: 10px; font-size: 0.78rem; }
.reuse-chip.planned { background: #eaf3ff; color: #1f4f8f; }
.reuse-chip.confirmed { background: #e3f6e8; color: #1d5c32; }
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
.route-gap { color: #9a6a12 !important; font-weight: 650; }
.route-gap i { font-size: 0.68rem; margin-right: 2px; }
.route-more { color: #a0a8b6; font-size: 0.72rem; padding-bottom: 6px !important; padding-left: 22px; }
.route-more::before { display: none; }
.route-end { align-items: center; padding: 0 !important; color: #4a5568; font-weight: 700; }
.route-end i { flex: 0 0 12px; color: #9cc10a; font-size: 0.8rem; margin-top: 0; }
.route-end.is-bad, .route-end.is-bad i { color: #c13838; }
.job-pop-foot { margin-top: 10px; padding-top: 8px; border-top: 1px solid #c9dc7a; color: #8a93a2; font-size: 0.72rem; text-align: right; }
.share-pop .share-sum header { display: flex; flex-direction: column; gap: 3px; margin-bottom: 8px; }
.share-pop .share-sum header strong { color: #3f5a12; }
.share-pop .share-sum header strong i { margin-right: 6px; color: #6c9a0e; }
.share-pop .share-sum header small { color: #5b6472; line-height: 1.35; }
.share-pop .share-sum ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; max-height: min(50vh, 360px); overflow: auto; }
.share-row { padding: 8px 10px; border: 1px solid #e3e8d4; border-radius: 8px; background: #fbfdf6; cursor: pointer; display: flex; flex-direction: column; gap: 3px; }
.share-row:hover, .share-row:focus-visible { border-color: #9cc10a; background: #f4f9e6; outline: none; }
.share-row-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.share-machine { font-size: 0.8rem; color: #4a5568; font-weight: 600; }
.share-machine i { margin-right: 4px; color: #6c9a0e; }
.share-ctx { display: block; color: #3d4b5a; font-size: 0.78rem; margin: 2px 0; }
.share-ctx i { font-size: 0.7rem; margin-right: 3px; }
.share-row-main { display: flex; align-items: center; gap: 8px; font-size: 0.9rem; }
.share-row-main i { color: #8a94a6; font-size: 0.75rem; }
.share-save { margin-left: auto; font-style: normal; font-weight: 700; color: #3f6f00; background: #e6f3cf; border-radius: 999px; padding: 1px 9px; }
.share-row small { color: #6b7280; }
.share-pop .share-sum footer { margin-top: 8px; padding-top: 8px; border-top: 1px solid #e3e8d4; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 0.8rem; color: #4a5568; }
.plan-key .share { cursor: help; }
</style>
