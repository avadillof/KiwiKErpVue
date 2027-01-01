<template>
  <Teleport to="body" :disabled="!expanded">
  <section class="monitor" :class="{ 'monitor-expanded': expanded }" aria-label="Secuenciador" @keydown.esc="onEscape">
    <div v-if="simulationActive" class="sim-banner" role="region" aria-label="Escenario de solo lectura">
      <i class="pi pi-compass" aria-hidden="true"></i>
      <div>
        <strong>Escenario simulado · Solo lectura</strong>
        <small>{{ viewMode === "compare" ? "La línea discontinua señala la posición anterior en el plan vigente." : "Horarios calculados para los cambios del escenario." }}</small>
      </div>
      <SelectButton v-model="viewMode" :options="viewOptions" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Vista del escenario" />
      <Button label="Editar escenario" icon="pi pi-pencil" size="small" text @click="simOpen = true" />
      <Button label="Volver al plan vigente" icon="pi pi-arrow-left" size="small" severity="secondary" outlined @click="exitSimulation" />
      <span v-if="viewMode === 'compare'" class="sim-key"><i class="key better"></i>termina antes <i class="key worse"></i>termina después <i class="key moved"></i>cambia de sitio</span>
    </div>
    <div class="monitor-bar">
      <div class="monitor-controls">
        <SelectButton v-model="mode" :options="modeOptions" optionLabel="label" optionValue="value" :allowEmpty="false" class="mode-switch" aria-label="Ver por">
          <template #option="{ option }"><i :class="option.icon"></i><span>{{ option.label }}</span></template>
        </SelectButton>
        <SelectButton v-model="days" aria-label="Periodo" :options="dayOptions" optionLabel="label" optionValue="value" :allowEmpty="false" />
        <DatePicker :model-value="goDate" dateFormat="dd/mm/yy" showIcon iconDisplay="button" :minDate="goMin" :maxDate="goMax" placeholder="Ir a fecha" class="go-date" inputClass="go-date-input"
          title="Ir a una fecha (hasta 30 días vista)" aria-label="Ir a una fecha" @update:modelValue="goToDate" />
        <div class="zoom" title="Escala del tiempo (también Ctrl + rueda del ratón)">
          <Button icon="pi pi-search-minus" text rounded size="small" title="Alejar" aria-label="Alejar" :disabled="pph <= MIN_PPH" @click="zoomBy(1 / 1.35)" />
          <Slider v-model="zoomValue" :min="0" :max="100" class="zoom-slider" aria-label="Escala de tiempo" />
          <Button icon="pi pi-search-plus" text rounded size="small" title="Acercar" aria-label="Acercar" :disabled="pph >= MAX_PPH" @click="zoomBy(1.35)" />
          <Button icon="pi pi-arrows-h" text rounded size="small" title="Ajustar al trabajo del día. Otra pulsación: todo el trabajo del periodo" aria-label="Ajustar la escala al trabajo" @click="fit" />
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
        <Button v-if="canManage && viewMode === 'actual'" label="Proponer agrupaciones" icon="pi pi-link" size="small" severity="success" outlined title="Simula un plan que acerca OT compatibles para ahorrar preparación; no cambia el plan vigente" @click="groupingVisible = true" />
        <Button v-if="canManage && viewMode === 'actual'" label="Replanificar taller" icon="pi pi-sitemap" size="small" severity="help" outlined title="Simula una replanificación de todo el trabajo pendiente y la compara con el plan vigente; no guarda ni aplica nada" @click="replanVisible = true" />
        <Button v-if="!simulationActive" label="Incidencia" icon="pi pi-exclamation-triangle" size="small" severity="danger" outlined @click="incidentVisible = true" />
        <Button v-if="canManage && !simulationActive" label="Simular escenario" icon="pi pi-compass" size="small" outlined severity="warn" @click="simOpen = true" />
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
      <label v-if="!simulationActive" class="done-toggle" :class="{ on: showFinished }" title="Añade las OT acabadas hoy, con su hora real de inicio y fin">
        <ToggleSwitch v-model="showFinished" inputId="showFinished" />
        <span>Mostrar terminadas hoy <b>{{ finishedCount }}</b></span>
      </label>
      <button v-if="filtering" class="clear-filters" type="button" @click="clearFilters"><i class="pi pi-times"></i> Limpiar</button>
    </div>
    <ul v-if="orderLegend.length" class="order-key" aria-label="Colores por orden de fabricación">
      <li v-for="order in orderLegend" :key="order.orderId">
        <i class="order-swatch" :style="{ backgroundColor: orderColor(order) }" aria-hidden="true"></i>
        <strong>{{ order.orderCode }}</strong>
        <span>{{ order.productCode }}</span>
      </li>
    </ul>
    <div v-if="shareStats.pairs || reuseStats.planned || reuseStats.confirmed || filtering || mode === 'machines' || hasProcessWaits || quality.items.length || hasTests || hasDocuments" class="plan-key">
      <span v-if="hasSplit" class="test-key" title="La ruta no dice en qué momento se ensaya: se dibuja al final de la OT"><i aria-hidden="true"></i> Ensayo, incluido en la duración; el resto de la barra es fabricación (posición orientativa)</span>
      <span v-if="hasTests"><i class="pi pi-list-check" aria-hidden="true"></i> Ensayos: conformes de los que lleva (TPI, externos)</span>
      <span v-if="hasDocuments"><i class="pi pi-file" aria-hidden="true"></i> Certificado o acta</span>
      <span v-if="quality.items.length" class="quality-key"><i aria-hidden="true"></i> Inspección externa, espera estimada <i class="real" aria-hidden="true"></i> Resuelta</span>
      <span v-if="filtering" aria-live="polite"><strong>{{ matches.size }} {{ matches.size === 1 ? 'OT coincidente' : 'OT coincidentes' }}</strong> · Los huecos pueden contener OT ocultas por el filtro.</span>
      <span v-if="showFinished && filter !== 'all' && finishedCount" role="status"><i class="pi pi-info-circle" aria-hidden="true"></i> Las terminadas hoy se ven en «Todas».</span>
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
      <span v-if="hasProcessWaits" class="wait-key"><i class="dot wait-pattern" aria-hidden="true"></i> Espera del proceso · sin ocupar recursos</span>
      <span v-if="mode === 'machines'" class="legend-shift"><i class="dot shift-key"></i> Turno con operarios <i class="dot off-key"></i> Fuera de turno <i class="dot reserved-key"></i> Día reservado</span>
    </div>

    <article v-if="!simulationActive && incidents.length" class="incidents">
      <header><i class="pi pi-exclamation-triangle"></i><strong>Incidencias abiertas ({{ incidents.length }})</strong><small>El plan no cuenta con estos recursos mientras estén abiertas.</small></header>
      <ul>
        <li v-for="inc in incidents" :key="inc.id">
          <i :class="inc.kind === 'MACHINE' ? 'pi pi-cog' : 'pi pi-user'"></i>
          <span class="inc-text"><strong>{{ inc.resource ?? (inc.kind === "MACHINE" ? "Máquina" : "Operario") }}</strong>
            <small>{{ inc.kind === "MACHINE" ? "parada" : "ausente" }} desde {{ fmt(inc.from) }} · {{ inc.to ? `hasta ${fmt(inc.to)}` : "sin fecha de fin conocida" }} · {{ inc.reason }}{{ inc.by ? ` (${inc.by})` : "" }}</small></span>
          <Button v-if="canManage" label="Cerrar incidencia" icon="pi pi-check-circle" size="small" outlined severity="secondary" @click="closingIncident = inc" />
        </li>
      </ul>
    </article>
    <Simulador v-model="simOpen" :days="7" @result="onSimResult" />

    <div v-if="error" class="monitor-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>

    <div v-if="data && filtering && !matches.size" class="monitor-empty" role="status">No hay OT que coincidan. <button class="clear-filters" type="button" @click="clearFilters">Limpiar filtros</button></div>
    <div v-else-if="data && (lanes.length || !filtering)" ref="scroller" class="sequencer" tabindex="0" role="region" aria-label="Cronograma de órdenes de trabajo"
      @scroll.passive="onScroll" @mousemove="onMove" @mouseleave="hoverX = null; hoverLane = null" @wheel="onWheel">
      <div ref="labels" class="labels">
        <div class="resource-head" :style="{ height: `${axisHeight}px` }">
          <div class="resource-caption">
            <span><i :class="currentMode.icon" aria-hidden="true"></i> {{ currentMode.label }} · {{ lanes.length }}</span>
            <button type="button" class="now-time" title="Ir a ahora" @click="scrollToNow(true)"><i class="pi pi-clock"></i> Ahora {{ nowLabel }}</button>
          </div>
          <small v-if="mode === 'machines'" title="Ocupación del periodo completo, sin aplicar filtros">Ocupación</small>
        </div>
        <div v-if="quality.items.length" class="label-row quality-label" :style="{ height: `${quality.height}px` }"><strong><i class="pi pi-verified" aria-hidden="true"></i> Hitos de Calidad</strong><small>No ocupan recursos</small></div>
        <div v-for="(l, i) in lanes" :key="l.id" class="label-row"
          :class="{ odd: i % 2, highlighted: activeLane === l.id }" :style="{ height: `${laneHeightOf(l)}px` }"
          @mouseenter="hoverLane = l.id" @mouseleave="hoverLane = null">
          <strong :title="l.label" class="lane-label">
            <i v-if="l.orderColor" class="order-swatch" :style="{ backgroundColor: l.orderColor }" aria-hidden="true"></i>
            {{ l.label }}
          </strong>
          <div class="label-status">
            <span class="state-pill" :class="l.state.tone">{{ l.state.label }}</span>
            <small v-if="l.jobs.length" :title="l.sub">{{ l.sub }}</small>
          </div>
          <div class="label-foot">
            <small class="crew" :title="l.crew">
              <i :class="mode === 'orders' ? 'pi pi-list-check' : mode === 'machines' ? 'pi pi-users' : 'pi pi-cog'" aria-hidden="true"></i>
              {{ l.crew }}
            </small>
            <span v-if="l.load != null" class="load-meter" :title="`Ocupación del periodo: ${l.load} %`">
              <span><i :style="{ width: l.load + '%' }"></i></span>{{ l.load }} %
            </span>
            <span v-else-if="mode === 'machines'" title="Sin turno disponible">—</span>
          </div>
        </div>
        <div v-if="!lanes.length" class="label-row empty-resource"><strong>{{ currentMode.empty }}</strong></div>
      </div>
      <div ref="canvas" class="canvas" :style="{ width: `${width}px` }">
          <div class="axis" :style="{ height: `${axisHeight}px` }">
            <div v-for="d in dayCells" :key="d.key" class="day-cell" :style="{ left: `${d.x}px`, width: `${24 * pph}px` }" :class="{ today: d.today, weekend: d.weekend }"><span>{{ d.label }}</span></div>
            <span v-for="t in ticks" :key="t.x" class="tick" :class="{ first: !t.x }" :style="{ left: `${t.x}px` }">{{ t.label }}</span>
            <i v-if="nowX >= 0 && nowX <= width" class="now-pointer" :style="{ left: `${nowX}px` }"></i>
            <span v-if="hoverX !== null" class="hover-time" :style="{ left: `${Math.min(width - 45, Math.max(45, hoverX))}px` }">{{ hoverLabel }}</span>
          </div>

          <div class="time-grid" :style="{ '--step': `${pph * gridHours}px` }">
            <CarrilCalidad v-if="quality.items.length" :items="quality.items" :height="quality.height" />
            <div v-for="(l, i) in lanes" :key="l.id" class="lane" :data-lane="l.id" :class="{ odd: i % 2, highlighted: activeLane === l.id }" :style="{ height: `${laneHeightOf(l)}px` }"
              @mouseenter="hoverLane = l.id" @mouseleave="hoverLane = null" @focusin="focusLane = l.id" @focusout="focusLane = null">
              <i v-for="(w, n) in l.windows" :key="n" class="shift" :style="winStyle(w)"></i>
              <i v-for="(w, n) in l.downs ?? []" :key="'d' + n" class="down" :style="winStyle(w)" title="Máquina parada en el escenario"></i>
              <i v-for="g in ghostsOf(l)" :key="'g' + g.pkid" class="ghost" :style="barStyle(g)" @mouseenter="showTip($event, 'ghost', g)" @mousemove="moveTip($event, 'ghost', g)" @mouseleave="hideTip"></i>
              <template v-for="j in l.visibleJobs" :key="'c' + j.pkid">
                <i v-for="(g, n) in gapsOf(j, l)" :key="'o' + n" class="off-shift" :style="{ left: `${g.abs}px`, width: `${g.width}px`, top: `${11 + 27 + (packing.get(l.id)?.rows.get(j.pkid) ?? 0) * laneHeight}px` }"
                  @mouseenter="showTip($event, 'gap', j)" @mousemove="moveTip($event, 'gap', j)" @mouseleave="hideTip"></i>
              </template>
              <button v-for="j in l.visibleDone" :key="'t' + j.pkid" class="bar done" :class="{ selected: picked?.pkid === j.pkid, 'cut-left': startsBeforeAxis(j) }" :style="barStyleIn(j, l)" type="button"
                :aria-label="jobLabel(j)" :title="`${j.code} · ${j.operation ?? ''} · Terminada: ${fmt(j.start)} – ${fmt(j.end)}`" @click="hideTipNow(); pick(j)">
                <span v-for="segment in barSegments(j, l)" :key="segment.x" class="bar-segment" :style="{ left: segment.x + 'px', width: segment.width + 'px' }">
                  <i class="bar-order-stripe" aria-hidden="true"></i>
                  <span v-if="segment.width > 30" class="bar-text">
                    <strong>{{ segment.width > 118 ? j.code : shortCode(j) }}</strong>
                    <small v-if="segment.width > 62 && j.operation" class="bar-desc">{{ j.operation }}</small>
                    <small v-if="segment.width > 116" class="bar-time">{{ barTimes(j) }}<template v-if="segment.width > 202"> · {{ mode === 'machines' ? barWho(j) : j.resource ?? j.productCode }}</template></small>
                  </span>
                  <i v-if="segment.width > 140" class="pi pi-check bar-check" aria-hidden="true"></i>
                </span>
              </button>
              <button v-for="j in l.visibleJobs" :key="j.pkid" class="bar" :class="barClass(j)" :style="barStyleIn(j, l)" type="button"
                :aria-label="jobLabel(j)"
                @click="hideTipNow(); pick(j)">
                <span v-for="(segment, index) in barSegments(j, l)" :key="segment.x" class="bar-segment" :style="{ left: segment.x + 'px', width: segment.width + 'px' }">
                  <i v-for="part in testParts(j, segment)" :key="part.x" class="bar-test" :style="{ left: part.x + 'px', width: part.width + 'px' }" aria-hidden="true"></i>
                  <i class="bar-order-stripe" aria-hidden="true"></i>
                  <i v-if="index === 0 && startsBeforeAxis(j)" class="pi pi-angle-double-left bar-cut" :title="`Empezó antes de lo que se ve (${fmt(barStart(j))})`"></i>
                  <span v-if="segment.width > 28" class="bar-text">
                    <strong>{{ segment.width > 118 ? j.code : shortCode(j) }}<span v-if="index === 0 && segment.width > 250" class="bar-of" :title="`Orden de fabricación ${j.orderCode}`"> · {{ j.orderCode }}</span></strong>
                    <small v-if="segment.width > 60 && j.operation" class="bar-desc">{{ j.operation }}</small>
                    <small v-if="segment.width > 114" class="bar-time">{{ barTimes(j) }}<template v-if="segment.width > 200"> · {{ mode === 'machines' ? barWho(j) : j.resource ?? j.productCode }}</template></small>
                  </span>
                  <DistintivosFase v-if="segment.width > 44 && (segment.width > 60 || !barMarks(j, segment.width).length)" :phase="j" :mini="segment.width < 260" class="bar-quality" />
                  <span v-if="segment.width > 18 && barMarks(j, segment.width).length" class="bar-marks">
                    <i v-for="m in barMarks(j, segment.width)" :key="m.icon" :class="[m.icon, m.cls]" :title="m.title"></i>
                  </span>
                </span>
              </button>
              <div v-for="wait in processWaits.get(l.id)?.waits" :key="wait.key" class="process-wait wait-pattern"
                :style="processWaitStyle(wait, l)" role="img" :aria-label="processWaitTitle(wait)" :title="processWaitTitle(wait)">
                {{ processWaitLabel(wait) }}
              </div>
            </div>
          </div>

          <div v-if="nowX > 0" class="past" :style="{ width: `${Math.min(nowX, width)}px`, top: `${axisHeight}px` }"></div>
          <div v-if="nowX >= 0 && nowX <= width" class="now" :style="{ left: `${nowX}px` }"></div>
          <div v-if="hoverX !== null" class="hover" :style="{ left: `${hoverX}px` }"></div>
      </div>
    </div>

    <div v-else-if="!data && loading" class="monitor-empty"><i class="pi pi-spin pi-spinner"></i> Cargando el monitor…</div>

    <Teleport to="body">
    <div v-if="tip && tipOpen" ref="tipBox" class="job-popover" :style="tipStyle" @mouseenter="clearTipTimer" @mouseleave="hideTip">
      <div class="job-pop">
        <template v-if="tip.kind === 'ghost'">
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

    <DetalleOT :job="picked" :before="pickedBefore" :actions="pickedActions" :resume-block-reason="pickedResumeBlockReason" :read-only="simulationActive"
      :blocked="picked && isBlocked(picked) ? blockInfo(picked) : null" :share="picked && (reuseNote(picked) ?? shareNote(picked))"
      :duration="picked ? durationLabel(picked) : ''" :dependencies="picked ? dependencies.get(picked.pkid) : undefined"
      :can-assign="!!picked && canAssign(picked)" :can-pin="!!picked && canPin(picked)" :can-release="canManage" :action-block-reason="pickedActionBlockReason" :fmt="fmt" :bar-start="barStart" :status-severity="statusSeverity"
      @close="picked = null" @act="onDrawerAction" @pin="openPin" @assign="openAssign" @open-order="openOrder" @release="openRelease" />
    <LiberarOF v-model="releaseVisible" :orderId="releaseOrderId" @done="onReleased" />

    <article v-if="unassigned.length" class="unassigned">
      <header><i class="pi pi-exclamation-circle"></i><strong>No se pueden planificar ({{ unassigned.length }})</strong><span class="unassigned-count">{{ unassignedOwn }} con problema propio · {{ unassigned.length - unassignedOwn }} esperan a otra fase</span></header>
      <ul>
        <li v-for="j in unassigned" :key="j.pkid">
          <button type="button" class="unassigned-detail" aria-haspopup="dialog" @click="pick(j)"><strong>{{ j.code }}</strong> <span class="muted">{{ j.orderCode }} · {{ j.productCode }}</span>
          <small>{{ j.issue ?? (j.noTimes ? "Sin tiempos (preparación y tiempo por unidad): el plan no puede darle duración." : "Sin máquina.") }}</small></button>
          <Tag v-if="blockingMilestone(j.pkid, planMilestones)" value="Sin previsión" severity="warn" />
          <Button v-if="blockingMilestone(j.pkid, planMilestones)" label="Ver inspección" icon="pi pi-verified" size="small" outlined class="assign-btn" @click.stop="openInspection(blockingMilestone(j.pkid, planMilestones)!.orderId, blockingMilestone(j.pkid, planMilestones)!.id)" />
          <Button v-if="canPin(j) && !simulationActive" label="Fijar máquina y operarios" icon="pi pi-wrench" size="small" severity="warn" outlined class="assign-btn" @click.stop="openPin(j)" />
          <Button v-if="canAssign(j)" label="Asignar centro de trabajo" icon="pi pi-cog" size="small" severity="warn" outlined class="assign-btn" @click.stop="openAssign(j)" />
        </li>
      </ul>
    </article>
    <ResumenSecuenciador :data="data" />
    <Incidencia v-model="incidentVisible" @created="onIncidentChanged" />
    <CerrarIncidencia v-model="closingIncident" @closed="onIncidentChanged" />
    <PropuestaAgrupacion v-model="groupingVisible" :machineNames="machineNames" />
    <ReplanificarTaller v-model="replanVisible" @applied="onReplanApplied" />
    <AsignarCentro v-model="assignVisible" :workOrderId="assignId" @assigned="onAssigned" />
    <FijarMaquina v-model="pinVisible" :workOrderId="pinId" @pinned="onAssigned" />
  </section>
  </Teleport>
</template>

<script setup lang="ts">
import { workFrames } from "@/services/Fabricacion/monitorFit";
import { reservationDelayDays } from "@/services/Fabricacion/reservationDelay";
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import SelectButton from "primevue/selectbutton";
import Popover from "primevue/popover";
import Slider from "primevue/slider";
import ToggleSwitch from "primevue/toggleswitch";
import Tag from "primevue/tag";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import { blockingMilestone, OPEN_INSPECTION, setMilestones, stackMarks, type Milestone } from "@/services/Fabricacion/qualityMilestones";
import CarrilCalidad from "./Pn_CarrilCalidad.vue";
import DetalleOT from "./Dlg_DetalleOT.vue";
import DistintivosFase from "./Pn_DistintivosFase.vue";
import { breakdown, breakdownText, documentsTitle, testSpans, testsTitle } from "@/services/Fabricacion/phaseQuality";
import LiberarOF from "./Dlg_LiberarOF.vue";
import { planDependencies } from "@/services/Fabricacion/planDependencies";
import { finishedToday, matchingJobIds, type SequencerFilter } from "@/services/Fabricacion/sequencerFilters";
import { sequencerSummary } from "@/services/Fabricacion/sequencerSummary";
import type { MonitorJob } from "@/services/Fabricacion/monitorTypes";
import { orderColor, sequencerWaits } from "@/services/Fabricacion/planTimeline";
import { phaseCount } from "@/services/Fabricacion/operatorAgenda";
import { sharePairs, type SharePair } from "@/services/Fabricacion/setupSharePairs";
import { jobContextText } from "@/services/Fabricacion/groupingTypes";
import AsignarCentro from "./Dlg_AsignarCentro.vue";
import FijarMaquina from "./Dlg_FijarMaquina.vue";
import Simulador from "./Pn_Simulador.vue";
import CerrarIncidencia from "./Dlg_CerrarIncidencia.vue";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { ownCenter } from "@/services/Fabricacion/workshopRole";
import Incidencia from "./Dlg_Incidencia.vue";
import PropuestaAgrupacion from "./Dlg_PropuestaAgrupacion.vue";
import ReplanificarTaller from "./Dlg_ReplanificarTaller.vue";
import ResumenSecuenciador from "./Pn_ResumenSecuenciador.vue";
import { listIncidents, type Incident, type SimResult } from "@/services/Fabricacion/simulatorApi";
import { WORK_ORDER_STATUS_LABELS, ordGet, ordMessage, type WorkOrderAction, type WorkOrderRow } from "@/services/Fabricacion/ordersApi";
import { monitorPrefs } from "@/services/Fabricacion/boardPrefs";
import { ancestorsOf, packRows } from "@/services/Fabricacion/laneRows";

/** «Mostrar terminadas hoy»: lo comparten el Cronograma y la Lista. */
const showFinished = defineModel<boolean>("showFinished", { default: false });
const emit = defineEmits<{ (e: "open-order", orderId: number): void; (e: "assigned", workOrderId: number): void; (e: "act", workOrderId: number, action: WorkOrderAction): void; (e: "loaded"): void }>();

interface MonitorMachine { id: number; label: string; maxOperators: number; operators: string[]; windows: [string, string][]; downtimes?: [string, string][]; jobs: MonitorJob[] }
interface Lane { id: string; load?: number | null; label: string; sub: string; crew: string; jobs: MonitorJob[]; /** Terminadas hoy: solo se dibujan, no cuentan como trabajo ni ocupación. */ done: MonitorJob[]; windows: [string, string][]; downs?: [string, string][]; orderColor?: string }
interface MonitorData { from: string; to: string; now: string; machines: MonitorMachine[]; unassigned: MonitorJob[]; completed?: MonitorJob[]; milestones?: Milestone[] }

const days = ref(1);
/** Cada fila del monitor es una máquina, una persona o una OF. */
type Mode = "machines" | "operators" | "orders";
const mode = ref<Mode>("machines");
const modeOptions: { label: string; value: Mode; icon: string; empty: string }[] = [
  { label: "Máquinas", value: "machines", icon: "pi pi-cog", empty: "Sin máquinas activas" },
  { label: "Operarios", value: "operators", icon: "pi pi-users", empty: "Sin operarios autorizados" },
  { label: "Órdenes", value: "orders", icon: "pi pi-sitemap", empty: "Sin órdenes con horario" },
];
const currentMode = computed(() => modeOptions.find((option) => option.value === mode.value)!);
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
const waitHeight = 22;

const live = ref<MonitorData | null>(null);
// Simulador: con un resultado se puede ver el plan actual, el del escenario o la comparación de ambos.
type ViewMode = "actual" | "scenario" | "compare";
const viewMode = ref<ViewMode>("actual");
const viewOptions = [{ label: "Solo escenario", value: "scenario" }, { label: "Comparar con el vigente", value: "compare" }];
const simOpen = ref(false);
const sim = ref<SimResult<MonitorData> | null>(null);
const simulationActive = computed(() => !!sim.value && viewMode.value !== "actual");
let livePosition: { days: number; left: number; top: number } | null = null;
let restoringLive = false;
const data = computed<MonitorData | null>(() => (sim.value && viewMode.value !== "actual" ? sim.value.scenario : live.value));
const machineWindows = computed(() => new Map(data.value?.machines.map((machine) => [machine.id, machine.windows])));
// Incidencias abiertas (máquina averiada, operario que se marcha): se ven aquí y se cierran cuando el recurso vuelve.
const incidents = ref<Incident[]>([]);
const incidentVisible = ref(false);
const groupingVisible = ref(false);
const replanVisible = ref(false);
const machineNames = computed<Record<number, string>>(() => Object.fromEntries((data.value?.machines ?? []).map((m) => [m.id, m.label])));
const closingIncident = ref<Incident | null>(null);
/** Cerrar una incidencia es de quien gestiona órdenes; registrarla, de cualquiera del taller. El Back lo comprueba igual. */
const canManage = computed(() => useSecurityStore().hasPermission(PERM.MANUFACTURING_ORDERS));
async function loadIncidents() {
  try { incidents.value = await listIncidents(); } catch { /* el monitor sigue funcionando sin la lista */ }
}
async function onIncidentChanged() {
  sim.value = null;
  viewMode.value = "actual";
  await Promise.all([load(true), loadIncidents()]);
  emit("assigned", 0);
}
function onSimResult(result: SimResult) {
  if (!livePosition) livePosition = { days: days.value, left: scroller.value?.scrollLeft ?? 0, top: scroller.value?.scrollTop ?? 0 };
  sim.value = result as SimResult<MonitorData>;
  viewMode.value = "compare";
  pendingDay = null;
  days.value = 7;
  picked.value = null;
}
async function exitSimulation() {
  const previous = livePosition;
  livePosition = null;
  sim.value = null;
  viewMode.value = "actual";
  restoringLive = true;
  if (previous) days.value = previous.days;
  await nextTick();
  restoringLive = false;
  await load(true);
  if (previous) scroller.value?.scrollTo({ left: previous.left, top: previous.top });
}
async function onReplanApplied() {
  await load(true);
  emit("assigned", 0);
}
const loading = ref(false);
const error = ref("");
const auto = ref(true);
const picked = ref<MonitorJob | null>(null);
// Acciones que el servidor permite ahora mismo sobre la OT elegida (iniciar, parte, pausar, reanudar, terminar).
const pickedActions = ref<WorkOrderAction[]>([]);
// Si «Reanudar» no está entre las acciones por falta de recursos vigentes, el motivo concreto a mostrar en el detalle.
const pickedResumeBlockReason = ref<string | null>(null);
const pickedActionBlockReason = ref<string | null>(null);
let actionsOf: number | undefined;
async function loadPickedActions() {
  const id = picked.value?.pkid;
  // Al releer la misma ficha sus botones no parpadean: se cambian cuando llega la respuesta.
  if (id !== actionsOf) { pickedActions.value = []; pickedResumeBlockReason.value = null; pickedActionBlockReason.value = null; }
  actionsOf = id;
  if (!id || simulationActive.value) return;
  try {
    const row = await ordGet<WorkOrderRow>(`/WebGetManufacturingWorkOrder/${id}`);
    if (picked.value?.pkid === id && !simulationActive.value) {
      pickedActions.value = row.actions ?? [];
      pickedResumeBlockReason.value = row.resumeBlockReason ?? null;
      pickedActionBlockReason.value = row.actionBlockReason ?? null;
    }
  } catch {
    if (picked.value?.pkid !== id) return;
    pickedActions.value = [];
    pickedResumeBlockReason.value = null;
  }
}
watch(() => [picked.value?.pkid, picked.value?.status], () => void loadPickedActions());
// Fases bloqueadas (no se pueden iniciar todavía): se reutiliza el mismo cálculo de «Bloqueadas» del Tablero de taller.
const releaseVisible = ref(false);
const releaseOrderId = ref<number | null>(null);
function openRelease(orderId: number) {
  if (simulationActive.value) return;
  releaseOrderId.value = orderId;
  releaseVisible.value = true;
}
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
/** Hitos de Calidad del plan que se está viendo, también en un escenario. */
const planMilestones = computed(() => data.value?.milestones ?? []);
const quality = computed(() => stackMarks(planMilestones.value.filter((m) => m.at).map((m) => ({ m, x: minutesToPx(t(m.at!)) })).filter((mark) => mark.x >= 0 && mark.x <= width.value)
  .map((mark) => ({ ...mark, x: Math.max(12, Math.min(width.value - 12, mark.x)) })), width.value));
const openInspection = inject(OPEN_INSPECTION, () => {});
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
    const d = calendarDay(i);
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
const inTimeline = (job: MonitorJob) => {
  const start = barStart(job);
  const end = barEnd(job);
  return !!start && !!end && t(end) > origin.value && barLeft(job) < width.value;
};
/** Tramos de la barra fuera de turno (sin nadie trabajando): la OT se para y continúa en la siguiente jornada. Posición relativa a la barra. */
const gapsOf = (j: MonitorJob, lane: Lane) => {
  const windows = mode.value === "orders" && j.machineId !== null ? machineWindows.value.get(j.machineId) ?? [] : lane.windows;
  // Manda el plan: si una OT se inicia fuera de turno, ese rato cuenta como trabajado (24/12/2026) y se dibuja seguido.
  return gapsOfPlan(j, windows);
};
const gapsOfPlan = (j: MonitorJob, windows: Lane["windows"]) => {
  // Lo normal: los tramos exactos que calcula el plan; los huecos son lo que hay entre uno y el siguiente.
  if (j.segments?.length) {
    const exact: { abs: number; width: number }[] = [];
    // Iniciada ahora mismo y sin sitio hoy: entre el inicio y el primer tramo del plan no se trabaja.
    // El plan coloca desde el minuto siguiente: esa diferencia de redondeo (hasta 2 min, como en el Back) no es una parada.
    const start = barStart(j), first = minutesToPx(t(j.segments[0][0]));
    if (j.status === "IN_PROGRESS" && start && t(j.segments[0][0]) - t(start) > 120_000 && first - barLeft(j) >= 3) exact.push({ abs: barLeft(j), width: first - barLeft(j) });
    for (let i = 1; i < j.segments.length; i++) {
      const a = minutesToPx(t(j.segments[i - 1][1]));
      const b = minutesToPx(t(j.segments[i][0]));
      if (b - a >= 3) exact.push({ abs: a, width: b - a });
    }
    return exact;
  }
  return gapsFromWindows(j, windows);
};
const gapsFromWindows = (j: MonitorJob, windows: Lane["windows"]) => {
  const start = barStart(j);
  const end = barEnd(j);
  if (!start || !end || !windows.length) return [];
  const from = t(start);
  const to = Math.min(t(end), data.value ? t(data.value.to) : t(end));
  const wins = windows.map((w) => [t(w[0]), t(w[1])] as const).sort((a, b) => a[0] - b[0]);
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
/** Empaqueta el ancho dibujado, incluido el ancho mínimo de una fase corta. */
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
const packing = computed(() => new Map(lanes.value.map((l) => [l.id, rowsOf([...l.visibleDone, ...l.visibleJobs])] as const)));
const workHeight = (l: Lane) => laneHeight * (packing.value.get(l.id)?.count ?? 1);
const processWaits = computed(() => {
  const end = origin.value + days.value * 24 * 3_600_000;
  return new Map(lanes.value.map((lane) => [lane.id, sequencerWaits(lane.visibleJobs, origin.value, end, t)] as const));
});
const hasProcessWaits = computed(() => [...processWaits.value.values()].some(({ levels }) => levels > 0));
const laneHeightOf = (l: Lane) => workHeight(l) + waitHeight * (processWaits.value.get(l.id)?.levels ?? 0);

type ProcessWait = ReturnType<typeof sequencerWaits>["waits"][number];
function processWaitStyle(wait: ProcessWait, lane: Lane) {
  const left = minutesToPx(wait.from);
  return {
    left: `${left}px`,
    width: `${minutesToPx(wait.to) - left}px`,
    top: `${workHeight(lane) + wait.level * waitHeight - 3}px`,
  };
}
function processWaitLabel(wait: ProcessWait) {
  const readyAt = wait.row.readyAt;
  const limit = wait.row.end?.slice(0, 10) === readyAt?.slice(0, 10)
    ? `las ${readyAt?.slice(11, 16)}` : `el ${fmt(readyAt)}`;
  return `Espera ${wait.minutes} min · hasta ${limit}`;
}
function processWaitTitle(wait: ProcessWait) {
  return `${wait.row.code}${wait.row.operation ? " · " + wait.row.operation : ""} · Espera ${wait.minutes} min · Hasta el ${fmt(wait.row.readyAt)}`;
}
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
/** Parte de un tramo que es ensayo, en píxeles desde su comienzo. */
const testParts = (job: MonitorJob, segment: { x: number; width: number }) => testSpans(job).flatMap(([from, to]) => {
  const base = barLeft(job) + segment.x;
  const x = Math.max(0, minutesToPx(t(from)) - base), end = Math.min(segment.width, minutesToPx(t(to)) - base);
  return end > x ? [{ x, width: end - x }] : [];
});
const drawnJobs = computed(() => lanes.value.flatMap((lane) => lane.visibleJobs));
const hasSplit = computed(() => drawnJobs.value.some((job) => breakdown(job)));
const hasTests = computed(() => drawnJobs.value.some((job) => job.tests));
const hasDocuments = computed(() => drawnJobs.value.some((job) => job.documents?.length));
/** Estilo de la barra: en su fila y recortada en los tramos fuera de turno (acaba al terminar el turno y sigue en el siguiente). */
const barStyleIn = (j: MonitorJob, l: Lane) => {
  const style: Record<string, string> = { left: `${barLeft(j) + 1}px`, width: `${Math.max(8, barWidth(j) - 2)}px`, top: `${11 + (packing.value.get(l.id)?.rows.get(j.pkid) ?? 0) * laneHeight}px` };
  style["--order-color"] = orderColor(j);
  const gaps = gapsOf(j, l);
  if (gaps.length) {
    const base = barLeft(j);
    const full = barWidth(j);
    const stops: string[] = [];
    let cursor = 0;
    // Recién iniciada y con lo demás en otro turno, lo trabajado aún mide cero: se deja un tramo mínimo a la vista desde que se pulsa «Iniciar».
    const least = j.status === "IN_PROGRESS" ? 14 : 0;
    for (const g of gaps) {
      const a = Math.min(full, Math.max(least, g.abs - base));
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
const late = (j: MonitorJob) => (j.lateDays ?? 0) > 0 || (j.deliveryLateDays ?? 0) > 0;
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
// Avisos de los tramos fuera de turno y de la posición anterior en la simulación.
type TipKind = "ghost" | "gap";
const tipOpen = ref(false);
const tipBox = ref<HTMLElement | null>(null);
const tipStyle = ref<Record<string, string>>({ left: "0px", top: "0px", visibility: "hidden" });
const tip = ref<{ kind: TipKind; job: MonitorJob } | null>(null);
const dependencies = computed(() => {
  const plan = data.value;
  return planDependencies(plan ? [...plan.machines.flatMap((machine) => machine.jobs), ...plan.unassigned] : []);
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
// Mismo resultado que la vista Lista y que «Iniciar»: con un bloqueo real la OT está «Pendiente», no «Lista».
const shownStatus = (j: MonitorJob) => (isBlocked(j) ? "PENDING" : j.status);

const runningOf = (m: { jobs: MonitorJob[] }) => m.jobs.find((j) => j.status === "IN_PROGRESS") ?? null;
const nextOf = (m: { jobs: MonitorJob[] }) => [...m.jobs].filter((j) => j.start).sort((a, b) => t(a.start!) - t(b.start!))[0] ?? null;
function laneStatus(l: Lane) {
  if (l.id === NO_MACHINE || (!l.jobs.length && l.done.length && (mode.value === "orders" || l.id === NO_OPERATOR))) return { tone: "idle", label: "Fases terminadas" };
  if (l.id === NO_OPERATOR) return { tone: "idle", label: "Sin dotar" };
  if (runningOf(l)) return { tone: "run", label: mode.value === "operators" ? "Trabajando" : "En curso" };
  if (l.jobs.some((j) => j.status === "PAUSED")) return { tone: "pause", label: "Pausada" };
  if (!l.jobs.length) return { tone: "idle", label: "Libre" };
  if (l.jobs.every(isBlocked)) return { tone: "blocked", label: "Con bloqueo" };
  return { tone: "ready", label: "Con trabajo" };
}

const pick = (job: MonitorJob) => { picked.value = job; };
function onDrawerAction(id: number, action: WorkOrderAction) {
  if (simulationActive.value) return;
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
const canPin = (job: MonitorJob) => !!job.canPin && ownCenter(job.centerId);
const canAssign = (job: MonitorJob) => canManage.value && !simulationActive.value && (job.status === "PENDING" || job.status === "READY");
const pinVisible = ref(false);
const pinId = ref<number | null>(null);
const openPin = (job: MonitorJob) => { if (!simulationActive.value) { picked.value = null; pinId.value = job.pkid; pinVisible.value = true; } };
const openAssign = (job: MonitorJob) => { if (canAssign(job)) { picked.value = null; assignId.value = job.pkid; assignVisible.value = true; } };
const onAssigned = async (workOrderId: number) => { await load(true); emit("assigned", workOrderId); };

function onScroll() {
  hideTipNow();
  hoverX.value = null;
  updateVisibleDay();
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
/** Último encuadre del día: si sigue tal cual, la siguiente pulsación encuadra todo el trabajo del periodo. */
let dayFrame: { pph: number; left: number } | null = null;
let pendingFit = false;
/** Encuadra las horas con fases abiertas de lo que se ve (respeta el filtro). Sin trabajo en ningún día, el periodo completo. */
async function fit() {
  const el = scroller.value;
  if (!el) return;
  const drawn = lanes.value.flatMap((lane) => [...lane.visibleDone, ...lane.visibleJobs]).filter((j) => barStart(j) && barEnd(j));
  const open = drawn.filter((j) => j.status !== "DONE" && j.status !== "CANCELLED");
  const spans = (open.length ? open : drawn).map((j) => ({ from: barLeft(j) / pph.value, to: (t(barEnd(j)!) - origin.value) / 3_600_000 }));
  const hours = days.value * 24;
  const view = { from: el.scrollLeft / pph.value, to: (el.scrollLeft + timelineWidth()) / pph.value };
  const frames = workFrames(spans, view, hours);
  const next = spans.length ? Math.floor(Math.min(...spans.map((s) => s.from)) / 24) : 0;
  if (!frames && next >= days.value && next < 30) {
    // El primer trabajo cae después del periodo: se amplía hasta incluirlo y se encuadra al cargar.
    pendingFit = true;
    days.value = next + 1;
    return;
  }
  const again = !!dayFrame && Math.abs(dayFrame.pph - pph.value) < 0.01 && Math.abs(dayFrame.left - el.scrollLeft) < 3;
  const target = frames ? (again ? frames.all : frames.day) : { from: 0, to: hours };
  pph.value = Math.min(MAX_PPH, Math.max(MIN_PPH, (timelineWidth() - 2) / (target.to - target.from)));
  await nextTick();
  el.scrollLeft = target.from * pph.value;
  dayFrame = frames && !again ? { pph: pph.value, left: el.scrollLeft } : null;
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
  const maxDays = simulationActive.value ? 7 : 30;
  if (smooth && first > width.value && days.value < maxDays) {
    // Pulsado a mano: la primera fase cae más allá del periodo que se ve (p. ej. por su día reservado); se amplía hasta incluirla y se va a ella.
    const index = Math.floor(first / (24 * pph.value));
    pendingDay = index;
    days.value = Math.min(maxDays, Math.max(days.value, index + 1));
    return;
  }
  const dayStart = Math.floor(first / (24 * pph.value)) * 24 * pph.value;
  el.scrollTo({ left: Math.max(dayStart, first - 140), behavior: smooth ? "smooth" : "auto" });
}

defineExpose({ reload: () => load(true) });
useQualityLive(() => void load(), { busy: () => loading.value });

/** Alguien ha pedido recargar mientras se cargaba: esa carga pudo empezar antes del cambio, así que se repite al acabar. */
let again = false;
async function load(manual = false) {
  if (loading.value) { again ||= manual; return; }
  loading.value = true;
  try {
    live.value = await ordGet<MonitorData>("/WebGetManufacturingMonitor", { days: days.value });
    setMilestones(live.value.milestones);
    emit("loaded");
    void loadIncidents();
    void loadBlocked();
    error.value = "";
    if (picked.value) {
      const all = [...(data.value?.machines.flatMap((m) => m.jobs) ?? []), ...(data.value?.unassigned ?? []), ...(data.value?.completed ?? [])];
      picked.value = all.find((j) => j.pkid === picked.value?.pkid) ?? null;
      void loadPickedActions(); // liberar o validar cambia lo que se puede hacer, aunque el estado sea el mismo
    }
    if (manual) await nextTick();
  } catch (e) {
    error.value = `No se pudo cargar el monitor. ${ordMessage(e)}`;
  } finally {
    loading.value = false;
    if (again) { again = false; await load(true); }
  }
}

function schedule() {
  window.clearInterval(timer);
  if (auto.value) timer = window.setInterval(() => { if (viewMode.value === "actual") void load(); }, 30_000);
}

watch(days, async () => {
  if (restoringLive) return;
  if (!simulationActive.value) await load();
  await nextTick();
  if (pendingFit) {
    pendingFit = false;
    void fit();
  } else if (pendingDay !== null) {
    const day = pendingDay;
    pendingDay = null;
    scrollToDay(day);
  } else scrollToFirstJob();
});

// Calendario para situarse en una fecha: amplía el periodo si hace falta (máx. 30 días, lo que calcula el Back) y desplaza hasta ese día.
const visibleDayIndex = ref(0);
let pendingDay: number | null = null;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const goMin = computed(() => startOfDay(data.value ? new Date(origin.value) : new Date()));
function calendarDay(index: number) {
  const day = new Date(goMin.value);
  day.setDate(day.getDate() + index);
  return day;
}
const goMax = computed(() => calendarDay(simulationActive.value ? 6 : 29));
const goDate = computed(() => calendarDay(visibleDayIndex.value));
function updateVisibleDay() {
  const left = scroller.value?.scrollLeft ?? 0;
  visibleDayIndex.value = Math.max(0, Math.min(days.value - 1, Math.floor((left + 0.5) / (24 * pph.value))));
}
watch([() => data.value?.from, days, pph], updateVisibleDay, { flush: "post" });
/** Se sitúa en la primera fase abierta de ese día; si ese día no hay ninguna, a las 07:00 de ese día (no salta a un día posterior). */
function scrollToDay(index: number) {
  const dayStart = index * 24 * pph.value;
  const dayEnd = dayStart + 24 * pph.value;
  const jobs = [...(data.value?.machines.flatMap((m) => m.jobs) ?? []), ...(data.value?.unassigned ?? [])]
    .filter((j) => barStart(j) && j.status !== "DONE" && j.status !== "CANCELLED")
    .map(barLeft)
    .filter((x) => x >= dayStart - 1 && x < dayEnd);
  const target = (jobs.length ? Math.min(...jobs) : dayStart + 7 * pph.value) - 140;
  scroller.value?.scrollTo({ left: Math.max(dayStart, target), behavior: "smooth" });
}
function goToDate(value: Date | Date[] | (Date | null)[] | null | undefined) {
  const date = Array.isArray(value) ? value[0] : value;
  if (!date) return;
  const calendarTime = (day: Date) => Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
  const maxIndex = simulationActive.value ? 6 : 29;
  const index = Math.max(0, Math.min(maxIndex, (calendarTime(date) - calendarTime(goMin.value)) / 86_400_000));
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
  if (!prefsReady || simulationActive.value) return;
  window.clearTimeout(prefsTimer);
  prefsTimer = window.setTimeout(() => void monitorPrefs.save({ days: days.value, zoom: Math.round(pph.value * 100) / 100, auto: auto.value, mode: mode.value }), 600);
});

const NO_OPERATOR = "__none__";
const NO_MACHINE = "__nomachine__";
/**
 * Filas del monitor. Por máquina: una por máquina activa. Por operario: una por persona autorizada en alguna máquina, con las OT
 * que el plan le asigna (a una OT con varios operarios le salen barras en cada uno); las OT planificadas sin ningún operario
 * van a una fila aparte para que se vea que faltan personas.
 */
const machineLoads = computed(() => new Map(data.value
  ? sequencerSummary(data.value).loads.map((item) => [item.id, item.percent] as const) : []));
const buildLanes = (d: MonitorData): Lane[] => {
  const finished = showFinished.value ? finishedOf(d) : [];
  if (mode.value === "machines") {
    const known = new Set(d.machines.map((m) => m.id));
    const elsewhere = finished.filter((j) => j.machineId === null || !known.has(j.machineId));
    const rows: Lane[] = d.machines.map((m) => {
      const current = runningOf(m);
      return {
        id: `m${m.id}`, label: m.label, load: machineLoads.value.get(m.id), jobs: m.jobs, done: finished.filter((j) => j.machineId === m.id), windows: m.windows, downs: m.downtimes,
        sub: current ? `${current.code} · ${current.productCode}` : m.jobs.length ? `Siguiente: ${nextOf(m)?.code ?? "—"}` : "Libre",
        crew: current ? barWho(current) : `${m.operators.length} autorizados · máx. ${m.maxOperators}`,
      };
    });
    if (elsewhere.length) rows.push({ id: NO_MACHINE, label: "Sin máquina activa", jobs: [], done: elsewhere, windows: [], sub: "", crew: "Terminadas sin máquina o en una dada de baja" });
    return rows;
  }
  const allJobs = d.machines.flatMap((m) => m.jobs);
  if (mode.value === "orders") {
    const orders = new Map<number, Lane>();
    for (const job of [...allJobs, ...finished]) {
      if (!barStart(job) || !barEnd(job)) continue;
      const lane = orders.get(job.orderId) ?? {
        id: `of${job.orderId}`, label: job.orderCode, sub: job.productCode, crew: "",
        jobs: [], done: [], windows: [], orderColor: orderColor(job),
      };
      (job.status === "DONE" ? lane.done : lane.jobs).push(job);
      orders.set(job.orderId, lane);
    }
    return [...orders.values()].map((lane) => ({ ...lane, crew: [lane.jobs.length ? phaseCount(lane.jobs.length) : "", lane.done.length ? `${lane.done.length} ${lane.done.length === 1 ? "terminada" : "terminadas"} hoy` : ""].filter(Boolean).join(" · ") }))
      .sort((a, b) => a.label.localeCompare(b.label, "es", { numeric: true }));
  }
  const names = new Set<string>();
  const where = new Map<string, Set<string>>();
  for (const m of d.machines) {
    for (const person of m.operators) {
      names.add(person);
      if (!where.has(person)) where.set(person, new Set());
      where.get(person)!.add(m.label.split(" · ")[0]);
    }
  }
  for (const j of [...allJobs, ...finished]) for (const person of j.operators ?? []) names.add(person);
  const result: Lane[] = [...names].sort((a, b) => a.localeCompare(b, "es")).map((person) => {
    const jobs = allJobs.filter((j) => (j.operators ?? []).includes(person));
    const l = { jobs };
    const running = runningOf(l);
    return {
      id: `o${person}`, label: person, jobs, done: finished.filter((j) => j.operators.includes(person)), windows: [],
      sub: running ? `En ${running.resource ?? "una máquina"} · ${running.code}` : jobs.length ? `Siguiente: ${nextOf(l)?.code ?? "—"}` : "Libre",
      crew: where.get(person)?.size ? `Autorizado: ${[...where.get(person)!].join(", ")}` : "Sin máquinas autorizadas",
    };
  });
  const unstaffed = allJobs.filter((j) => j.start && !(j.operators ?? []).length);
  const anonymous = finished.filter((j) => !j.operators.length);
  if (unstaffed.length || anonymous.length) {
    result.push({
      id: NO_OPERATOR, label: "Sin operario asignado", jobs: unstaffed, done: anonymous, windows: [], sub: unstaffed.length ? `${unstaffed.length} OT sin personal en el plan` : "",
      crew: unstaffed.length ? "Faltan operarios autorizados o de turno" : "Terminadas sin operario registrado",
    });
  }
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
const finishedOf = (plan: MonitorData | null) => finishedToday(plan?.completed, plan?.now, indexJobs(plan));
const filterSource = computed(() => {
  const plan = data.value;
  const jobs = [...indexJobs(plan).values(), ...finishedOf(plan)];
  const context = {
    isBlocked, isWaiting, late,
    unassignedIds: new Set(plan?.unassigned.map((j) => j.pkid)),
    machineLabels: new Map(plan?.machines.map((m) => [m.id, m.label] as const)),
  };
  return { jobs, context };
});
/** Cuántas hay terminadas hoy que encajen en la búsqueda, se estén viendo o no. */
const finishedCount = computed(() => {
  const { jobs, context } = filterSource.value;
  return matchingJobIds(jobs.filter((job) => job.status === "DONE"), query.value, "all", { ...context, showFinished: true }).size;
});
const filters = computed(() => {
  const { jobs, context: base } = filterSource.value;
  const context = { ...base, showFinished: showFinished.value };
  const found = matchingJobIds(jobs, query.value, "all", context);
  const results = jobs.filter((job) => found.has(job.pkid));
  return filterOptions.map((option) => {
    const ids = option.id === "all" ? found : matchingJobIds(results, "", option.id, context);
    return { ...option, ids, count: ids.size };
  });
});
const matches = computed(() => filters.value.find((option) => option.id === filter.value)!.ids);
const visibleJob = (job: MonitorJob) => matches.value.has(job.pkid);
// Primero las fases con problema propio (la causa); después las que solo esperan a otra.
const unassigned = computed(() => [...(data.value?.unassigned.filter(visibleJob) ?? [])].sort((a, b) => Number(!!a.issueInherited) - Number(!!b.issueInherited)));
const unassignedOwn = computed(() => unassigned.value.filter((j) => !j.issueInherited).length);
const allLanes = computed(() => data.value ? buildLanes(data.value) : []);
const baseLanes = computed(() => viewMode.value === "compare" && sim.value ? buildLanes(sim.value.base) : []);
/** En comparación permanece visible la fila de origen de cada OT desplazada. */
const ghostsOf = (l: Lane) => (viewMode.value !== "compare" ? [] : (baseLanes.value.find((b) => b.id === l.id)?.jobs ?? [])
  .filter((j) => visibleJob(j) && j.start && differs(j, scenIndex.value.get(j.pkid)) && barWidth(j) > 0 && barLeft(j) < width.value));
// La actividad y la dotación reales de una fila no dependen de la OT buscada.
const lanes = computed(() => {
  const current = allLanes.value;
  const rows = mode.value === "orders" && baseLanes.value.length
    ? [...current, ...baseLanes.value.filter((base) => !current.some((lane) => lane.id === base.id))
      .map((base) => ({ ...base, jobs: [], done: [], crew: phaseCount(0) }))]
    : current;
  return rows.map((lane) => ({
    ...lane, state: laneStatus(lane), visibleJobs: lane.jobs.filter(visibleJob), visibleDone: lane.done.filter(visibleJob),
  })).filter((lane) => filtering.value
    ? lane.visibleJobs.length || lane.visibleDone.length || ghostsOf(lane).length
    : mode.value !== "orders" || lane.visibleJobs.some(inTimeline) || lane.visibleDone.length || ghostsOf(lane).length);
});
const orderLegend = computed(() => {
  const orders = new Map<number, MonitorJob>();
  for (const lane of lanes.value) {
    for (const job of [...lane.visibleDone, ...lane.visibleJobs]) {
      if (inTimeline(job)) orders.set(job.orderId, job);
    }
  }
  return [...orders.values()].sort((a, b) => a.orderId - b.orderId);
});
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
  const starts = lanes.value.flatMap((lane) => [...lane.visibleDone, ...lane.visibleJobs].map(barLeft));
  const inView = starts.filter((x) => x <= width.value);
  if (inView.length) el.scrollLeft = Math.max(0, Math.min(...inView) - 40);
  // Si todas las OT del filtro empiezan después de lo que se pinta, se va directamente a la fecha de la primera (hasta 30 días vista).
  else if (beyondDate.value) goToDate(beyondDate.value);
  else if (starts.length) el.scrollLeft = Math.max(0, Math.min(...starts) - 40);
});
// Mostrarlas no mueve lo que se está mirando, salvo que no haya nada más que ver: entonces se va a la primera.
watch(showFinished, async (shown) => {
  hideTipNow();
  if (!shown && picked.value?.status === "DONE") picked.value = null;
  await nextTick();
  const done = lanes.value.flatMap((lane) => lane.visibleDone);
  if (!shown || !done.length || lanes.value.some((lane) => lane.visibleJobs.some(inTimeline)) || !scroller.value) return;
  scroller.value.scrollLeft = Math.max(0, Math.min(...done.map(barLeft)) - 40);
});
/** Operarios que el plan asigna a la fase (todos los de la operación). */
const barWho = (j: MonitorJob) => ((j.operators ?? []).length ? j.operators.join(", ") : "Sin operario");
const jobLabel = (j: MonitorJob) => [
  j.code, j.operation, j.orderCode, j.productCode, j.resource, barWho(j),
  isBlocked(j) ? "Bloqueada" : WORK_ORDER_STATUS_LABELS[j.status] ?? j.status,
  fmt(barStart(j)) + " – " + fmt(barEnd(j)), late(j) && "OF con retraso",
  (j.setupShare || j.setupShareNext) && "Puede compartir preparación",
  breakdownText(j), j.tests && testsTitle(j.tests), j.documents?.length && documentsTitle(j.documents),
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
  if (prefsReady) {
    window.clearTimeout(prefsTimer);
    void monitorPrefs.save({ days: livePosition?.days ?? days.value, zoom: Math.round(pph.value * 100) / 100, auto: auto.value, mode: mode.value });
  }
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
.order-key { display: flex; gap: .45rem; min-width: 0; overflow-x: auto; margin: 0; padding: 0 0 .25rem; list-style: none; }
.order-key li { display: flex; flex: none; align-items: center; gap: .35rem; padding: .2rem .5rem; border: 1px solid #dfe7d7; border-radius: .4rem; background: #fff; color: #455369; font-size: .8rem; }
.order-key strong { color: #22334a; }
.order-swatch { display: inline-block; flex: 0 0 .38rem; width: .38rem; height: 1rem; border-radius: .25rem; vertical-align: middle; }
.lane-label .order-swatch { margin-inline-end: .25rem; }
.stat { padding: 4px 9px; border: 1px solid #dfe5dc; border-radius: 8px; background: #fff; font-weight: 600; }
.stat b { font-size: .95rem; color: #243044; font-variant-numeric: tabular-nums; }
.done-toggle { display: inline-flex; align-items: center; gap: 8px; padding: 3px 6px; color: #4b5768; font-weight: 600; cursor: pointer; }
.done-toggle b { color: #243044; font-variant-numeric: tabular-nums; }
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
.wait-key { display: inline-flex; align-items: center; gap: 6px; }
.wait-pattern {
  border: 1px solid #c9d4e4;
  border-left: 3px solid #d97706;
  background: repeating-linear-gradient(-45deg, #fff 0 4px, #e8edf4 4px 8px);
}
.process-wait {
  position: absolute;
  z-index: 1;
  box-sizing: border-box;
  height: 18px;
  border-radius: 4px;
  overflow: hidden;
  padding-inline: 5px;
  color: #233346;
  font-size: .73rem;
  line-height: 16px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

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
.label-row.quality-label { background: #faf8ff; }
.quality-label i { color: #6941b8; }
.quality-key { display: inline-flex; align-items: center; gap: 8px; }
.quality-key i { width: 11px; height: 11px; margin-inline-start: 6px; box-sizing: border-box; border: 2px solid #6941b8; border-radius: 2px; transform: rotate(45deg); }
.quality-key i.real { border-style: solid; border-color: #22774a; background: #22774a; }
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
.sim-banner > div:first-of-type { flex: 1 1 17rem; }
.sim-banner small { display: block; margin-top: 2px; }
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
.bar.done { color: #3f4a5a; background: #eceff3; box-shadow: inset 0 0 0 1px #8f9bab; }
.bar-check { margin-left: auto; padding-left: 5px; font-size: .85rem; }
.dot.done { background: #a9b3c0; }
.bar.reserved { border: 2px dashed #3f6bb0; }
.bar.matched { outline: 2px solid #739504; outline-offset: 1px; }
.bar.moved { box-shadow: 0 0 0 3px #f59e0b; }
.bar.moved.better { box-shadow: 0 0 0 3px #16a34a; }
.bar.moved.worse { box-shadow: 0 0 0 3px #dc2626; }
.bar-segment { position: absolute; inset-block: 0; overflow: clip; display: flex; align-items: center; padding-inline: 9px min(7px, 5%); }
.bar-order-stripe { position: absolute; inset: 0 auto 0 0; width: min(5px, 46%); background: var(--order-color); border-right: 1px solid #ffffffb3; box-sizing: border-box; }
.bar.blocked.urgent .bar-order-stripe { left: 3px; }
.bar-text { position: sticky; left: calc(var(--resource-width) + 8px); display: grid; min-width: 0; line-height: 1.24; }
.bar-text strong { font-size: .94rem; font-weight: 750; }
.bar-text small { font-size: .85rem; }
.bar-time { font-variant-numeric: tabular-nums; }
.bar.cut-left { border-top-left-radius: 0; border-bottom-left-radius: 0; border-left-width: 0; margin-left: 2px; }
.bar-cut { position: absolute; left: 8px; top: 3px; font-size: .8rem; opacity: .75; pointer-events: none; }
.bar.cut-left .bar-text { padding-left: 14px; }
.bar-of { font-weight: 600; opacity: .8; }
.bar-test { position: absolute; inset-block: 0; background: #6941b8; border-left: 2px solid #fff; }
.bar:is(.wait, .blocked, .pause) .bar-test { background: #dccff5; border-left-color: #6941b8; }
.bar-quality { position: relative; margin-left: auto; padding-left: 5px; }
.bar-quality.mini { flex-direction: column; }
.test-key { display: inline-flex; align-items: center; gap: 6px; }
.test-key i { width: 14px; height: 11px; border-radius: 3px; background: #6941b8; }
.bar-text small.bar-desc { font-size: .92rem; font-weight: 650; }
.bar-quality + .bar-marks { margin-left: 0; }
.bar-marks { position: relative; display: grid; flex: none; gap: 2px; margin-left: auto; padding-left: 3px; }
.bar-marks i { font-size: .83rem; }
.bar-marks .flag { color: #b62032; background: #fff; border-radius: 4px; padding: 2px; }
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
.job-pop { width: min(380px, calc(100vw - 48px)); overflow-wrap: anywhere; }
.job-pop-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.job-pop-head strong { display: block; font-size: 1rem; }
.job-pop-head small { color: #778192; }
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
.reuse-chip { margin-left: 10px; padding: 2px 8px; border-radius: 10px; font-size: 0.78rem; }
.reuse-chip.planned { background: #eaf3ff; color: #1f4f8f; }
.reuse-chip.confirmed { background: #e3f6e8; color: #1d5c32; }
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
