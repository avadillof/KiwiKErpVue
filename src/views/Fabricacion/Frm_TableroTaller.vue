<template>
  <main class="board-page" :class="{ 'board-monitor': view !== 'planning' || operatorAgenda }">
    <Toast />
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i :class="mainTab === 'monitor' ? 'pi pi-chart-bar' : 'pi pi-th-large'"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación</span>
          <h1>{{ mainTab === "monitor" ? "Secuenciador" : "Planificación" }}</h1>
          <p v-if="view === 'monitor'">Qué se fabrica en cada máquina y con qué operarios, hora a hora, y qué fases están bloqueadas.</p>
          <p v-else-if="operatorAgenda && planningMode === 'timeline'">Plan en línea de tiempo. Mira la carga de la semana y el día de cada operario, y asigna las propuestas.</p>
          <p v-else-if="operatorAgenda && planningMode === 'machines'">Agenda por máquina. Mira la carga de cada día y planifica máquina, operarios y día de cada fase.</p>
          <p v-else-if="operatorAgenda">Agenda por operario. Revisa las fases y asigna la máquina y el equipo antes de empezar.</p>
          <p v-else-if="view === 'planning'">Plan por fase: orden, máquina, operarios y fechas de cada una.</p>
          <p v-else>Lista de órdenes de trabajo, también las terminadas: qué puede empezar, qué no y por qué.</p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button label="Fabricación" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'Fabricacion' })" />
      </div>
    </header>

    <Toolbar class="action-toolbar">
      <template #start>
        <Button label="Genealogía de serie" icon="pi pi-sitemap" outlined size="small" @click="genSerial = null; genVisible = true" />
        <Button label="Plan del día" icon="pi pi-print" outlined size="small" @click="dayReportVisible = true" />
        <Button v-if="canManage" label="¿Cuándo puedo entregar?" icon="pi pi-calendar-clock" outlined size="small" @click="promiseVisible = true" />
      </template>
      <template v-if="canManage" #end>
        <Button class="new-document" label="Nueva orden manual" icon="pi pi-plus" size="small" @click="router.push({ name: 'FabricacionOrdenes', query: { nueva: '1' } })" />
      </template>
    </Toolbar>

    <Message v-if="workshopOperator?.notice" severity="warn" icon="pi pi-user" :closable="false" class="mt-2">{{ workshopOperator.notice }} Mientras tanto, en los centros con máquinas solo puedes consultar.</Message>
    <Message v-else-if="workshopOperator && !workshopOperator.manages && workshopOperator.centerNames.length" severity="info" icon="pi pi-user" :closable="false" class="mt-2">Puedes trabajar en <b>{{ workshopOperator.centerNames.join(", ") }}</b>. Lo de otros centros con máquinas es de consulta.</Message>

    <section class="kpi-row">
      <button v-for="card in kpiCards" :key="card.kpi" type="button" class="kpi" :class="`kpi-${card.tone}`" :title="`Ver cuáles son: ${card.label.toLowerCase()}`" @click="openKpi(card.kpi)">
        <span class="kpi-icon"><i :class="card.icon"></i></span>
        <span class="kpi-text"><strong>{{ summary[card.field] }}</strong><span class="kpi-label">{{ card.label }}</span><small>{{ card.hint }}</small></span>
        <i class="pi pi-arrow-right kpi-go"></i>
      </button>
    </section>

    <div class="board-nav">
      <Tabs v-model:value="mainTab" class="board-tabs">
        <TabList>
          <Tab value="planning">Planificación</Tab>
          <Tab value="monitor">Secuenciador</Tab>
        </TabList>
      </Tabs>
      <SelectButton v-if="mainTab === 'monitor'" v-model="view" :options="sequencerViews" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Vista del Secuenciador">
        <template #option="{ option }"><i :class="option.icon" aria-hidden="true"></i><span>{{ option.label }}</span></template>
      </SelectButton>
    </div>

    <Dialog v-model:visible="reuseVisible" modal header="Preparación de la máquina" :style="{ width: '34rem' }" :closable="false">
      <p v-if="reuseCandidate" class="reuse-ask">
        ¿La máquina sigue preparada desde la OT <b>{{ reuseCandidate.fromCode }}</b>?
      </p>
      <p v-if="reuseCandidate" class="reuse-hint">
        {{ reuseCandidate.machine }} · misma pieza, operación y revisión de ruta<span v-if="reuseCandidate.fromFinishedAt"> · terminó {{ reuseCandidate.fromFinishedAt.replace("T", " ") }}</span>.
        Si responde Sí se registra la reutilización y se descuentan {{ reuseCandidate.savingMinutes }} min de preparación en la previsión. Si responde No, cuenta la preparación completa.
      </p>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <Button label="Cancelar" severity="secondary" text @click="cancelSetupReuse" />
          <Button label="No, preparar de nuevo" icon="pi pi-times" severity="secondary" outlined @click="answerSetupReuse(false)" />
          <Button label="Sí, sigue preparada" icon="pi pi-check" @click="answerSetupReuse(true)" />
        </div>
      </template>
    </Dialog>
    <FijarMaquina v-model="startPinVisible" :workOrderId="startPinId" startMode :marginNotes="startPinNotes" :conflictError="startPinError" :starting="startingWorkOrder" @confirmed="onStartConfirmed" />
    <MonitorFabrica v-if="view === 'monitor'" ref="monitorRef" @open-order="openTrace" @assigned="onAssigned" @act="onMonitorAct" @loaded="loadSummary" />

    <section v-if="view === 'planning'" ref="planningPanel" class="data-panel plan-panel" :class="{ 'plan-agenda': operatorAgenda }">
      <div v-if="!operatorAgenda" class="plan-intro">
        <i class="pi pi-calendar"></i>
        <p>Plan calculado con las máquinas activas, los operarios autorizados de alta, sus turnos, los calendarios con festivos y las ausencias de los próximos 60 días. Orden de colocación: primero la prioridad (la de la OF o la que fijes a mano desde «…» en las fases sin empezar, nunca saltándose a sus predecesoras); entre iguales, la que menos holgura tiene frente a su fecha objetivo (contando el trabajo que le queda detrás). Es una propuesta de lectura: no cambia órdenes ni estados.</p>
      </div>
      <div class="plan-mode">
        <SelectButton v-model="planningMode" :options="planningModeOptions" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Vista de planificación" />
        <span v-if="planningMode === 'operators'" class="agenda-hint">
          <i class="pi pi-info-circle" aria-hidden="true"></i>
          Pulsa «Asignar» en una fase o marca varias para revisarlas juntas. Publicar fija la máquina y el equipo. Las horas son estimadas.
        </span>
      </div>
      <PlanLineaTiempo v-if="planningMode === 'timeline'" v-model:day="planningDay" :workshop-focus="workshopFocus" @open-order="openTrace" @changed="workshopRevision++" />
      <AgendaOperarios v-else-if="planningMode === 'operators'" v-model:day="planningDay" :orderId="planningOrderId" />
      <AgendaMaquinas v-else-if="planningMode === 'machines'" v-model:day="planningDay" />
      <template v-else>
      <div class="table-shell">
        <GenericDataTable ref="planTable" endpoint="WebGetManufacturingPlan" :requestConfig="auth.portalRequestConfig" :showPaginator="true" :filterable="true"
          :showActions="false" :pageSize="10" :pageSizeOptions="[10, 25, 50]" @load-error="onLoadError">
          <template #headerActions><Button icon="pi pi-refresh" text rounded title="Recalcular" @click="planTable?.refresh(false)" /></template>
          <Column field="rank" header="Orden" sortable style="width: 110px">
            <template #body="{ data }"><Chip :class="['rank-chip', isManual(data) ? 'is-manual' : 'is-auto', { 'is-empty': !data.rank }]" :label="`#${data.rank || '–'}`" :icon="isManual(data) ? 'pi pi-user-edit' : 'pi pi-bolt'"
                v-tooltip.top="isManual(data) ? `Prioridad MANUAL ${data.priorityLabel} (${data.manualBy}): ${data.manualReason}` : `Prioridad calculada por el sistema (${data.priorityAutoLabel}). Posición ${data.rank || 'sin calcular'} en el plan.`" />
            </template>
          </Column>
          <Column field="code" header="OT / OF" sortable style="min-width: 160px">
            <template #body="{ data }"><strong>{{ data.code }}</strong><br /><small class="muted">{{ data.orderCode }} · {{ data.productCode }}</small><DistintivosFase :phase="data" class="row-quality" @detail="openWorkshopPhase(data.pkid)" /></template>
          </Column>
          <Column field="route" header="Ruta" sortable style="min-width: 150px">
            <template #body="{ data }">
              <strong v-if="data.route">{{ data.route }}</strong><span v-else class="muted">Sin ruta</span>
              <br v-if="data.routeRevision" /><small v-if="data.routeRevision" class="muted">Rev. {{ data.routeRevision }}</small>
            </template>
          </Column>
          <Column field="priority" header="Prioridad" sortable style="width: 130px">
            <template #body="{ data }"><span :class="['priority', 'priority-' + data.priority]">{{ data.priorityLabel }}</span><br /><small v-if="data.manualPriority !== null && data.manualPriority !== undefined" class="muted">Manual (auto: {{ data.priorityAutoLabel }})</small></template>
          </Column>
          <Column field="resource" header="Máquina" sortable style="min-width: 180px"><template #body="{ data }">{{ data.resource ?? "—" }}</template></Column>
          <Column field="operators" header="Operarios" style="min-width: 190px">
            <template #body="{ data }">
              <span v-if="data.operators && data.operators.length">{{ data.operators.join(", ") }}</span>
              <span v-else class="muted">—</span>
              <br /><small class="muted">Necesarios: {{ data.operatorsNeeded ?? 1 }}</small>
            </template>
          </Column>
          <Column field="workMinutes" header="Duración" sortable style="width: 110px"><template #body="{ data }">{{ formatMinutes(data.workMinutes) }}<small v-if="breakdown(data)" class="muted split-note">{{ breakdown(data)!.make }} min + {{ breakdown(data)!.test }} de ensayo</small></template></Column>
          <Column field="start" header="Inicio" sortable style="width: 150px"><template #body="{ data }">{{ data.start ? formatDateTime(data.start) : "—" }}</template></Column>
          <Column field="end" header="Fin" sortable style="width: 150px"><template #body="{ data }">{{ data.end ? formatDateTime(data.end) : "—" }}</template></Column>
          <Column field="orderFinish" header="Fin de la OF" sortable style="width: 150px"><template #body="{ data }"><Tag v-if="data.certificateHold" severity="warn" icon="pi pi-lock" value="Sin previsión" v-tooltip.left="data.certificateHold" /><Tag v-else-if="data.deliveryHold" severity="warn" icon="pi pi-verified" value="Sin previsión" v-tooltip.left="data.deliveryHold" /><template v-else>{{ data.orderFinish ? formatDateTime(data.orderFinish) : "—" }}</template><small v-if="!data.certificateHold && data.orderFinish && Number(data.finalWaitMinutes) > 0" class="final-wait" title="La OF acaba cuando termina la última fase más su espera.">Espera final: {{ formatMinutes(data.finalWaitMinutes) }}</small><small v-if="data.deliveryCondition && !data.deliveryHold" class="final-wait" v-tooltip.left="`Condicionada a Calidad: ${data.deliveryCondition}`">Entrega {{ formatDate(data.deliveryFinish) }}, si Calidad aprueba</small></template></Column>
          <Column field="targetDate" header="Objetivo" sortable style="width: 120px"><template #body="{ data }">{{ data.targetDate ? formatDate(data.targetDate) : "—" }}</template></Column>
          <Column field="lateDays" header="Situación" sortable style="min-width: 190px">
            <template #body="{ data }">
              <Tag v-if="data.lateDays === null || data.lateDays === undefined" severity="secondary" value="Sin fecha calculada" />
              <Tag v-else-if="data.noTimes" severity="warn" value="Sin tiempos en la ruta" />
              <Tag v-else-if="data.deliveryHold" severity="warn" value="Espera a Calidad" />
              <Tag v-else-if="!(data.lateDays > 0) && (data.deliveryLateDays ?? 0) > 0" severity="danger" :value="`Entrega ${data.deliveryLateDays} d tarde`" />
              <Tag v-else-if="data.lateDays > 0" severity="danger" :value="`Retraso de ${data.lateDays} d`" />
              <Tag v-else severity="success" value="A tiempo" />
              <br /><small v-if="data.issue" class="muted">{{ data.issue }}</small>
              <small v-else-if="data.noTimes" class="muted">La duración es 0: rellena los tiempos en la ruta para obtener una fecha fiable.</small>
            </template>
          </Column>
        <Column header="Acciones" style="width: 85px">
            <template #body="{ data }"><div class="row-actions"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones de la fase" @click.stop="openPlanMenu($event, data)" /></div></template>
          </Column>
          </GenericDataTable>
        <Menu ref="planMenu" :model="planMenuItems" popup />
      </div>
      <p class="foot-note">Un trabajo sin máquina o sin tiempos no puede dar una fecha fiable. Asigna centro con máquinas y tiempos en la ruta del proceso.</p>
      </template>
    </section>

    <div v-show="view === 'queue'" class="board-grid">
      <section class="data-panel">
        <div class="table-shell">
          <GenericDataTable ref="table" endpoint="WebGetManufacturingWorkOrders" :requestConfig="auth.portalRequestConfig" :params="tableParams"
            selectionMode="single" v-model:selection="selected" :showPaginator="true" :filterable="true" :showActions="true"
            :pageSize="10" :pageSizeOptions="[10, 25, 50]" @row-select="onRowSelect" @data-loaded="onLoaded" @load-error="onLoadError">
            <template #panelOptions>
              <Select v-model="centerFilter" :options="centerFilterOptions" optionLabel="label" optionValue="value" placeholder="Centro: Todos" class="board-filter" />
              <button v-if="blockerFilter" type="button" class="blocker-filter" title="Quitar el filtro" @click="blockerFilter = ''">
                <i class="pi pi-filter-fill"></i><span>{{ blockerFilter }}</span><i class="pi pi-times"></i>
              </button>
              <Select v-model="statusFilter" :options="statusFilterOptions" optionLabel="label" optionValue="value" placeholder="Estado: Todos" class="board-filter" />
            </template>
            <template #headerActions>
              <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="refresh(false)" />
            </template>
            <Column field="code" header="OT / OF" sortable style="min-width: 170px">
              <template #body="{ data }"><strong>{{ data.code }}</strong><br /><small class="muted">{{ data.orderCode }} · {{ data.originLabel }}</small></template>
            </Column>
            <Column field="productCode" header="Pieza" sortable style="min-width: 210px">
              <template #body="{ data }"><strong>{{ data.productCode }}</strong> <small class="muted">× {{ formatQuantity(data.quantity) }}</small><br /><small class="muted">{{ data.productDescription }}</small></template>
            </Column>
            <Column field="workCenter" header="Operación" sortable style="min-width: 170px">
              <template #body="{ data }">
                <strong>{{ data.operation }}</strong><br /><small class="muted">{{ data.workCenter ?? "Sin centro" }}</small>
                <br /><small v-if="Number(data.reportedQuantity) > 0" class="progress-note"><i class="pi pi-chart-bar"></i> {{ formatQuantity(data.reportedQuantity) }} de {{ formatQuantity(data.plannedQuantity) }} registradas</small>
                <DistintivosFase :phase="data" class="row-quality" @detail="openWorkshopPhase(data.pkid)" />
              </template>
            </Column>
            <Column field="status" header="Estado / alerta" sortable style="min-width: 190px">
              <template #body="{ data }">
                <Tag :value="WORK_ORDER_STATUS_LABELS[data.status] ?? data.status" :severity="workOrderSeverity(data.status)" />
                <Tag v-if="data.atRisk" value="En riesgo" severity="danger" class="risk-tag" />
                <div v-if="data.alert" class="alert-chips">
                  <button v-for="reason in alertReasons(data.alert)" :key="reason" type="button" class="alert-chip" :class="{ 'is-active': blockerFilter === reason }"
                    :title="blockerFilter === reason ? 'Quitar el filtro' : 'Filtrar la lista por este motivo'" @click.stop="toggleBlocker(reason)">
                    <i class="pi pi-filter"></i><span>{{ reason }}</span>
                  </button>
                </div>
              </template>
            </Column>
            <Column field="priority" header="Prioridad" sortable style="width: 120px">
              <template #body="{ data }"><span :class="['priority', 'priority-' + data.priority]">{{ data.priorityLabel }}</span></template>
            </Column>
            <Column field="targetDate" header="Fecha objetivo" sortable style="width: 140px"><template #body="{ data }">{{ formatDate(data.targetDate) }}</template></Column>
            <Column header="Acciones" style="width: 85px">
              <template #body="{ data }"><div class="row-actions"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones de la OT" @click.stop="openRowMenu($event, data)" /></div></template>
            </Column>
          </GenericDataTable>
          <Menu ref="rowMenu" :model="rowMenuItems" popup />
        </div>
        <p class="foot-note">Las cifras de arriba son de todo el taller, sin contar los filtros de la lista. Una alerta no cambia el estado de ejecución.</p>
      </section>

      <Drawer v-model:visible="detailVisible" position="right" :style="{ width: 'min(440px, 96vw)' }">
        <template #header><strong class="detail-code">{{ current?.code }}</strong></template>
        <div v-if="current" class="detail-body">
          <h2>{{ current.operation }}</h2>
          <p class="muted">{{ current.orderCode }} · {{ current.productCode }}<template v-if="current.productDescription"> · {{ current.productDescription }}</template></p>
          <Tag :value="WORK_ORDER_STATUS_LABELS[current.status] ?? current.status" :severity="workOrderSeverity(current.status)" />
          <Tag v-if="current.atRisk" value="En riesgo" severity="danger" class="risk-tag" />
          <div v-if="current.releaseBlocked" class="detail-block release-block">
            <strong><i class="pi pi-lock"></i> Sin liberar al taller</strong>
            <MotivosBloqueo :reasons="current.releaseBlockReason ? [current.releaseBlockReason] : []" />
            <small class="muted">No se puede iniciar hasta que Planificación reserve el material y libere la OF. Una compra prevista no habilita el inicio.</small>
          </div>
          <CalidadFase :phase="{ ...current, ...detailTimes }" class="detail-block" />
          <EsperaCalidad :workOrderId="current.pkid" class="detail-block" />
          <ControlesTaller v-if="current.qualityControls" :orderId="current.orderId" :workOrderId="current.pkid" class="detail-block" />
          <PlanosTaller :orderId="current.orderId" class="detail-block" />
          <div class="detail-block">
            <strong>{{ current.releaseBlocked ? "También espera a:" : "Bloqueos:" }}</strong>
            <MotivosBloqueo v-if="otherBlockReasons(current.blockReasons, current.releaseBlockReason).length" :reasons="otherBlockReasons(current.blockReasons, current.releaseBlockReason).map(capitalize)" class="detail-reasons" />
            <span v-else> {{ current.releaseBlocked ? "nada más" : "ninguno" }}.</span>
            <p v-if="current.canStartAt" class="earliest-start"><i class="pi pi-clock" aria-hidden="true"></i><span><b>Inicio mínimo: {{ formatDateTime(current.canStartAt) }}</b>. Se cuenta desde el fin real de lo anterior, no desde la hora planificada.</span></p>
          </div>
          <div v-if="current.marginNotes?.length" class="detail-block">
            <strong>Esperas no obligatorias:</strong>
            <ul><li v-for="note in current.marginNotes" :key="note">{{ note }}</li></ul>
          </div>
          <div class="detail-block">
            <template v-if="current.status !== 'DONE' && current.status !== 'CANCELLED'"><strong>Horario previsto:</strong> {{ detailPlanText }}<br /></template>
            <strong>Recursos:</strong> {{ current.workCenter ?? "Sin centro" }}<br />
            <strong>Fecha objetivo de la OF:</strong> {{ formatDate(current.targetDate) }} · {{ current.priorityLabel }}<br />
            <strong>Cantidad de la OF:</strong> {{ formatQuantity(current.quantity) }}
          </div>
          <div v-if="current.status === 'IN_PROGRESS' || current.status === 'PAUSED' || Number(current.reportedQuantity) > 0" class="detail-block">
            <strong>Avance:</strong>
            <div class="progress-summary">
              <span class="progress-chip is-plan"><b>{{ formatQuantity(current.plannedQuantity) }}</b> planificadas</span>
              <span class="progress-chip is-done"><b>{{ formatQuantity(current.reportedQuantity) }}</b> registradas</span>
              <span v-if="Number(current.scrappedQuantity)" class="progress-chip is-scrap"><b>{{ formatQuantity(current.scrappedQuantity) }}</b> {{ Number(current.scrappedQuantity) === 1 ? "desechada" : "desechadas" }}</span>
              <span class="progress-chip is-pending"><b>{{ formatQuantity(current.pendingQuantity) }}</b> pendientes</span>
            </div>
            <ProgressBar :value="progressPercent(current)" :showValue="false" class="progress-bar" />
            <ul v-if="current.reports?.length" class="report-list">
              <li v-for="(report, index) in current.reports" :key="index">
                <strong>+{{ formatQuantity(report.quantity) }}</strong> · {{ formatDateTime(report.at) }} · {{ report.user }}
                <small v-if="report.serials" class="muted"><br />Series: {{ report.serials }}</small>
              </li>
            </ul>
          </div>
          <div v-if="current.startedAt || current.events?.length" class="detail-block">
            <strong>Historial:</strong>
            <ul v-if="current.events?.length">
              <li v-for="(event, index) in current.events" :key="index">
                {{ WORK_ORDER_ACTION_LABELS[event.action] ?? event.action }} · {{ formatDateTime(event.at) }} · {{ event.user }}<template v-if="event.reason"> — {{ event.reason }}</template>
              </li>
            </ul>
            <span v-else> iniciada {{ formatDateTime(current.startedAt) }} por {{ current.startedBy }}.</span>
          </div>
          <Message v-if="current.status === 'PAUSED' && current.resumeBlockReason" severity="warn" :closable="false" class="resume-block-note">
            {{ current.resumeBlockReason }}
          </Message>
          <Message v-if="current.actionBlockReason" severity="warn" icon="pi pi-user" :closable="false" class="resume-block-note">{{ current.actionBlockReason }}</Message>
        </div>
        <template #footer>
          <div v-if="current" class="detail-actions">
            <Button label="Ver OF y trazabilidad" icon="pi pi-sitemap" text @click="openTrace(current.orderId)" />
            <Button v-if="canAssign(current)" :label="current.workCenter ? 'Cambiar centro de trabajo' : 'Asignar centro de trabajo'" icon="pi pi-cog" :severity="current.workCenter ? 'secondary' : 'warn'"
              :outlined="!!current.workCenter" class="w-full" @click="openAssign(current.pkid)" />
            <Button v-for="action in current.actions" :key="action" :label="WORK_ORDER_ACTIONS[action].label" :icon="WORK_ORDER_ACTIONS[action].icon"
              :severity="action === 'PAUSE' ? 'secondary' : action === 'REPORT' ? 'success' : undefined" :outlined="action === 'FINISH' && Number(current.reportedQuantity) > 0"
              :loading="acting" class="w-full" @click="runAction(current, action)" />
            <Button v-if="!current.actions.length" :label="idleLabel(current)" icon="pi pi-lock" severity="secondary" disabled class="w-full" />
          </div>
        </template>
      </Drawer>
    </div>
    <HitosCalidad />
    <ControlesOF ref="qualityDialog" />
    <ExpedientesFase ref="records" @tests="(phase) => qualityDialog?.show(phase.orderId, { workOrderId: phase.pkid })" @control="(orderId, controlId, unitId) => qualityDialog?.show(orderId, { controlId, unitId })" @changed="qualityChanged()" />
    <TrazabilidadOF v-model="traceVisible" :orderId="traceOrderId" />
    <ResumenTablero v-model="kpiVisible" :kpi="kpiOpen" @trace="openTrace" @assign="openAssign" />
    <ResumenTaller v-if="view !== 'monitor'" v-model:day="planningDay" :revision="workshopRevision"
      @plan="openWorkshopPlan" @detail="openWorkshopPhase" @order="openTrace" />

    <InformeDia v-model="dayReportVisible" :initialDay="operatorAgenda ? planningDay : undefined" />
    <DlgEtiquetasSerie v-model:visible="serialLabelVisible" :serials="serialLabelSerials" :autoPrint="serialLabelAuto" />
    <GenealogiaSerie v-model="genVisible" :serial="genSerial" />
    <FechaRealista v-model="promiseVisible" />
    <PrioridadPlan v-model="prioVisible" :row="prioRow" @changed="onAssigned" />
    <AsignarCentro v-model="assignVisible" :workOrderId="assignId" @assigned="onAssigned" />
    <Dialog v-model:visible="reportVisible" modal header="Registrar parte" :style="{ width: 'min(520px, 96vw)' }" :draggable="false" class="kiwik-dialog">
      <template v-if="reportTarget">
        <p class="report-title"><strong>{{ reportTarget.code }}</strong> · {{ reportTarget.operation }}<br /><small class="muted">{{ reportTarget.orderCode }} · {{ reportTarget.productCode }}</small></p>
        <div class="progress-summary">
          <span class="progress-chip is-plan"><b>{{ formatQuantity(reportTarget.plannedQuantity) }}</b> planificadas</span>
          <span class="progress-chip is-done"><b>{{ formatQuantity(reportTarget.reportedQuantity) }}</b> registradas</span>
          <span v-if="Number(reportTarget.scrappedQuantity)" class="progress-chip is-scrap"><b>{{ formatQuantity(reportTarget.scrappedQuantity) }}</b> {{ Number(reportTarget.scrappedQuantity) === 1 ? "desechada" : "desechadas" }}</span>
          <span class="progress-chip is-pending"><b>{{ formatQuantity(reportTarget.pendingQuantity) }}</b> pendientes</span>
        </div>
        <FloatLabel variant="on" class="pause-field"><InputText id="reportQty" v-model="reportQuantity" inputmode="decimal" autocomplete="off" autofocus class="w-full" :invalid="showReportError" @keydown.enter.prevent="confirmReport" /><label for="reportQty">Cantidad buena a registrar *</label></FloatLabel>
        <small v-if="showReportError" class="report-error"><i class="pi pi-exclamation-circle"></i> {{ reportCheck.error }}</small>
        <small v-else-if="reportCheck.ok" class="report-after">Quedarían {{ formatQuantity(pendingAfterReport) }} pendientes.</small>
        <Message v-if="reportTarget.qualityControls && reportTarget.qualityConforming != null" severity="info" :closable="false" icon="pi pi-list-check" class="my-2">{{ formatQuantity(reportTarget.qualityConforming) }} de {{ formatQuantity(reportTarget.plannedQuantity) }} han superado los controles hasta esta fase.</Message>
        <FloatLabel v-if="reportUnits.length" variant="on" class="pause-field"><MultiSelect v-model="reportUnitIds" inputId="reportUnits" :options="reportUnits" optionLabel="label" optionValue="id" filter fluid :maxSelectedLabels="4" selectedItemsLabel="{0} unidades" /><label for="reportUnits">Qué unidades se entregan *</label></FloatLabel>
        <SeriesParte :workOrderId="reportTarget.pkid" :quantity="reportCheck.ok ? reportCheck.value : null" @update="onSeriesChosen" />
        <LotesConsumo :workOrderId="reportTarget.pkid" :quantity="reportCheck.ok ? reportCheck.value : null" mode="report" :disabled="acting" @update="onLotsChosen" />
        <div class="dialog-intro report-hint"><i class="pi pi-info-circle"></i><p>
          Se descuentan del almacén los materiales de esta operación proporcionales a la cantidad registrada.
          <template v-if="reportTarget.deliversOutput"> Esta operación entrega el producto terminado: se darán de alta en almacén las unidades registradas{{ reportSerialText }}.</template>
          La orden de trabajo sigue en curso hasta que pulses «Terminar».
        </p></div>
      </template>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cancelar" text severity="secondary" :disabled="acting" @click="reportVisible = false" />
            <Button label="Registrar parte" icon="pi pi-check" :loading="acting" :disabled="acting || !reportCheck.ok || !seriesValid || !lotsValid" @click="confirmReport" />
          </div>
        </div>
      </template>
    </Dialog>
    <LotesCierre v-model="finishLotsVisible" :row="finishLotsRow" :acting="acting" @confirm="onFinishLotsConfirm" />
    <Dialog v-model:visible="pauseVisible" modal header="Pausar orden de trabajo" :style="{ width: 'min(520px, 96vw)' }" :draggable="false" class="kiwik-dialog">
      <FloatLabel variant="on" class="pause-field"><InputText id="pauseReason" v-model="pauseReason" maxlength="200" autofocus class="w-full" @keyup.enter="confirmPause" /><label for="pauseReason">Motivo de la pausa *</label></FloatLabel>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cancelar" text severity="secondary" @click="pauseVisible = false" />
            <Button label="Pausar" icon="pi pi-pause" :loading="acting" @click="confirmPause" />
          </div>
        </div>
      </template>
    </Dialog>
  </main>
</template>

<script setup lang="ts">
import { qualityChanged, useQualityLive } from "@/services/Calidad/qualityLive";
import { breakdown, PHASE_QUALITY, type PhaseQuality } from "@/services/Fabricacion/phaseQuality";
import CalidadFase from "./Pn_CalidadFase.vue";
import DistintivosFase from "./Pn_DistintivosFase.vue";
import ExpedientesFase from "./Pn_ExpedientesFase.vue";
import { OPEN_INSPECTION } from "@/services/Fabricacion/qualityMilestones";
import EsperaCalidad from "./Pn_EsperaCalidad.vue";
import HitosCalidad from "./Pn_HitosCalidad.vue";
import MotivosBloqueo from "./Pn_MotivosBloqueo.vue";
import ControlesTaller from "@/views/Calidad/Pn_ControlesTaller.vue";
import ControlesOF from "@/views/Calidad/Dlg_ControlesOF.vue";
import { deliverable, qualityApi, unitName } from "@/services/Calidad/qualityControlsApi";
import MultiSelect from "primevue/multiselect";
import { collapseLabel } from "@/services/Fabricacion/planTimeline";
import { otherBlockReasons } from "@/services/Fabricacion/releaseStage";
import { computed, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import SelectButton from "primevue/selectbutton";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Message from "primevue/message";
import Toolbar from "primevue/toolbar";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import ProgressBar from "primevue/progressbar";
import { useConfirm } from "primevue/useconfirm";
import Menu from "primevue/menu";
import Chip from "primevue/chip";
import Select from "primevue/select";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import Toast from "primevue/toast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import MonitorFabrica from "./Pn_MonitorFabrica.vue";
import { toIsoDate } from "@/services/Fabricacion/simulatorApi";
import AgendaOperarios from "./Pn_AgendaOperarios.vue";
import PlanLineaTiempo from "./Pn_PlanLineaTiempo.vue";
import AgendaMaquinas from "./Pn_AgendaMaquinas.vue";
import FijarMaquina from "./Dlg_FijarMaquina.vue";
import TrazabilidadOF from "./Dlg_TrazabilidadOF.vue";
import PlanosTaller from "./Pn_PlanosTaller.vue";
import AsignarCentro from "./Dlg_AsignarCentro.vue";
import PrioridadPlan from "./Dlg_PrioridadPlan.vue";
import InformeDia from "./Dlg_InformeDia.vue";
import DlgEtiquetasSerie from "../Frm_Products/Frm_Etiquetas/Dlg_EtiquetasSerie.vue";
import GenealogiaSerie from "./Dlg_GenealogiaSerie.vue";
import FechaRealista from "./Dlg_FechaRealista.vue";
import ResumenTaller from "./Pn_ResumenTaller.vue";
import type { PlanningFocus } from "@/services/Fabricacion/workshopWidgets";
import SeriesParte from "./Pn_SeriesParte.vue";
import LotesConsumo from "./Pn_LotesConsumo.vue";
import LotesCierre from "./Dlg_LotesCierre.vue";
import type { LotPickPayload } from "@/services/Fabricacion/lotPicks";
import ResumenTablero, { type SummaryKpi } from "./Dlg_ResumenTablero.vue";
import { boardPrefs, type BoardPrefs } from "@/services/Fabricacion/boardPrefs";
import Drawer from "primevue/drawer";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { workshopOperator } from "@/services/Fabricacion/workshopRole";
import { useCompanyStore } from "@/stores/companyStore";
import {
  WORK_ORDER_ACTIONS, WORK_ORDER_ACTION_LABELS, checkReportQuantity, WORK_ORDER_STATUS_LABELS, formatQuantity, ordGet, ordMessage, ordPost, workOrderSeverity,
  type PlanRow, type WorkOrderAction, type WorkOrderRow, type WorkOrderSummary,
} from "@/services/Fabricacion/ordersApi";
import { generateAndStoreTraceReport } from "@/services/Informes/manufacturingTraceReport";

const router = useRouter();
const route = useRoute();
// PLAN-01: «Por fase» es la tabla de lectura de siempre; «Por operario» es la agenda nueva. Llegar desde «Planificar
// fases» (ficha de la OF) abre directamente la agenda filtrada por esa orden.
const planningMode = ref<"phase" | "timeline" | "operators" | "machines">("timeline");
const planningOrderId = ref<number | null>(null);
const planningDay = ref(toIsoDate(new Date()));
const planningPanel = ref<HTMLElement>();
const workshopFocus = ref<PlanningFocus>();
const workshopRevision = ref(0);
async function openWorkshopPlan(focus: PlanningFocus) {
  if (focus.day) planningDay.value = focus.day;
  planningMode.value = "timeline";
  workshopFocus.value = focus;
  view.value = "planning";
  await nextTick();
  planningPanel.value?.scrollIntoView({ block: "start" });
}
const planningModeOptions = [{ label: "Línea de tiempo", value: "timeline" }, { label: "Por fase", value: "phase" }, { label: "Por operario", value: "operators" }, { label: "Por máquina", value: "machines" }];
const toast = useToast();
const confirmService = useConfirm();
const auth = useAuthStore();
const securityStore = useSecurityStore();
/** Gestionar órdenes: crear, prioridades, centros y promesas. Quien solo ejecuta trabaja en las OT de sus centros. */
const canManage = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));
workshopOperator.value = null;
const companyStore = useCompanyStore();
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });

const table = ref<InstanceType<typeof GenericDataTable>>();
const planTable = ref<InstanceType<typeof GenericDataTable>>();
const rowMenu = ref();
const selected = ref<any>(null);
const current = ref<WorkOrderRow | null>(null);
const menuRow = ref<WorkOrderRow | null>(null);

const centers = ref<any[]>([]);
const centerFilter = ref<number | "">("");
const statusFilter = ref<"" | "PENDING" | "READY" | "IN_PROGRESS" | "PAUSED" | "DONE" | "CANCELLED">("PENDING");
const centerFilterOptions = computed(() => [{ value: "", label: "Centro: Todos" }, ...centers.value.map((c) => ({ value: c.pkid, label: c.name }))]);
const statusFilterOptions = [
  { value: "", label: "Estado: Todos" },
  ...Object.entries(WORK_ORDER_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];
/** Lo que se ve: el cronograma del Secuenciador, su lista de OT (la antigua «Cola de trabajo») o Planificación. */
const view = ref("monitor");
const sequencerViews = [{ label: "Cronograma", value: "monitor", icon: "pi pi-chart-bar" }, { label: "Lista", value: "queue", icon: "pi pi-list" }];
let lastSequencerView = "monitor";
watch(view, (value) => { if (value !== "planning") lastSequencerView = value; });
/** Pestaña principal: al volver al Secuenciador se recupera la vista en la que se estaba. */
const mainTab = computed({
  get: () => (view.value === "planning" ? "planning" : "monitor"),
  set: (tab: string) => { view.value = tab === "planning" ? "planning" : lastSequencerView; },
});
const operatorAgenda = computed(() => view.value === "planning" && planningMode.value !== "phase");

// Lo que el usuario deja a su gusto (pestaña, centro y estado) se recuerda y se recupera al volver.
let prefsReady = false;
let prefsTimer: ReturnType<typeof setTimeout> | undefined;
watch([view, centerFilter, statusFilter], () => {
  if (!prefsReady) return;
  clearTimeout(prefsTimer);
  prefsTimer = setTimeout(() => void boardPrefs.save({ view: view.value as BoardPrefs["view"], centerId: centerFilter.value, status: statusFilter.value }), 500);
});

const blockerFilter = ref("");
/** Una alerta compuesta («Espera A · Falta B») se reparte en un botón por motivo. */
const alertReasons = (alert: string) => alert.split(" · ").map((r) => r.trim()).filter(Boolean);
const toggleBlocker = (reason: string) => { blockerFilter.value = blockerFilter.value === reason ? "" : reason; };
const filterParams = computed(() => ({ centerId: centerFilter.value || undefined, status: statusFilter.value || undefined, blocker: blockerFilter.value || undefined }));
const tableParams = computed(() => filterParams.value);
const summary = reactive<WorkOrderSummary>({ ready: 0, inProgress: 0, blocked: 0, atRisk: 0, total: 0 });

/** Los contadores son de todo el taller: no cambian con los filtros de la lista, que en Cronograma y Planificación ni siquiera se ven. */
let summaryTurn = 0;
async function loadSummary() {
  const turn = ++summaryTurn;
  try {
    const fresh = await ordGet<WorkOrderSummary>("/WebGetManufacturingWorkOrderSummary");
    // Si se han pedido varios seguidos, vale el último: una respuesta lenta no pisa la nueva.
    if (turn !== summaryTurn) return;
    Object.assign(summary, fresh);
    workshopOperator.value = fresh.operator ?? null;
  } catch (error) {
    if (turn === summaryTurn) notify("error", "No se pudo calcular el resumen", ordMessage(error));
  }
}
// El resumen se recalcula cada vez que la lista o el cronograma cargan datos.
const refresh = (silent = true) => void table.value?.refresh(silent);
watch([centerFilter, statusFilter, blockerFilter], async () => {
  await nextTick();
  current.value = null;
  selected.value = null;
  void table.value?.refreshFromStart(false);
});
// Cuando acaba la primera espera de la página, la cola se vuelve a pedir sola: la fase pasa a lista (si el Back lo confirma) sin pulsar «Actualizar».
let waitTimer: ReturnType<typeof setTimeout> | undefined;
function refreshWhenWaitEnds(rows: WorkOrderRow[]) {
  clearTimeout(waitTimer);
  const left = rows.flatMap((r) => (r.canStartAt ? [new Date(r.canStartAt).getTime() - Date.now()] : [])).filter((ms) => ms > 0 && ms < 86_400_000);
  if (left.length) waitTimer = setTimeout(() => refresh(), Math.min(...left) + 1000);
}
onBeforeUnmount(() => clearTimeout(waitTimer));
const onLoaded = (rows: WorkOrderRow[]) => {
  void loadSummary();
  refreshWhenWaitEnds(rows ?? []);
  // Tras recargar, el panel conserva la OT elegida con sus datos nuevos si sigue en la página.
  if (current.value && rows?.length) {
    const fresh = rows.find((r) => r.pkid === current.value?.pkid);
    if (fresh) current.value = fresh;
  }
};
const onLoadError = (error: unknown) => notify("error", "No se pudo cargar la lista de órdenes de trabajo", ordMessage(error));

const formatDate = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "");
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Minutos de trabajo como «2 h 30 min». */
const formatMinutes = (minutes?: number | null) => {
  if (!minutes) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} h${rest ? ` ${rest} min` : ""}` : `${rest} min`;
};
const formatDateTime = (value?: string | null) => (value ? `${formatDate(value)} ${value.substring(11, 16)}` : "");
const idleLabel = (row: WorkOrderRow) => (row.actionBlockReason ? "Solo consulta" : row.status === "DONE" ? "Terminada" : row.releaseBlocked ? "Iniciar · sin liberar al taller" : row.status === "PENDING" ? "Iniciar · bloqueada"
  : row.status === "PAUSED" && row.resumeBlockReason ? "Reanudar · faltan recursos" : "Sin acciones");

/** Carga la ficha completa (con historial) de la OT elegida. */
async function selectRow(row: WorkOrderRow) {
  current.value = row;
  try {
    current.value = await ordGet<WorkOrderRow>(`/WebGetManufacturingWorkOrder/${row.pkid}`);
  } catch (error) {
    notify("error", "No se pudo abrir la orden de trabajo", ordMessage(error));
  }
}
const onRowSelect = (event: any) => void selectRow(event.data as WorkOrderRow);

// ------------------------------------------------------------------------------------------- ejecución
const acting = ref(false);
const pauseVisible = ref(false);
const pauseReason = ref("");
let pauseTarget: WorkOrderRow | null = null;

// ------------------------------------------------------------------------------------------- parte parcial
const reportVisible = ref(false);
const reportTarget = ref<WorkOrderRow | null>(null);
/** Texto tal y como lo escribe el operario: no se recorta ni se formatea; se valida con {@link checkReportQuantity}. */
const reportQuantity = ref("");
const reportCheck = computed(() => checkReportQuantity(reportQuantity.value, reportTarget.value?.pendingQuantity, !!reportTarget.value?.serialized));
const pendingAfterReport = computed(() => {
  const check = reportCheck.value;
  return check.ok ? Math.max(0, Number(reportTarget.value?.pendingQuantity ?? 0) - check.value) : 0;
});
const showReportError = computed(() => !reportCheck.value.ok && (reportTouched.value || reportQuantity.value.trim() !== ""));
const reportTouched = ref(false);
/** Identificador del parte: se crea al abrir el diálogo y se reutiliza en los reintentos, para que el servidor no repita movimientos. */
let reportKey = "";
/** Series de componentes elegidas a mano para este parte (si no se elige nada, el servidor consume las más antiguas). */
let chosenSerials: Record<number, string[]> | undefined;
const seriesValid = ref(true);
const onSeriesChosen = (v: { chosen: Record<number, string[]> | undefined; valid: boolean }) => { chosenSerials = v.chosen; seriesValid.value = v.valid; };
/** Lote y ubicación elegidos para el material con lote de este parte (el servidor lo vuelve a validar al confirmar). */
let chosenLots: Record<number, LotPickPayload[]> | undefined;
const lotsValid = ref(true);
const onLotsChosen = (v: { chosen: Record<number, LotPickPayload[]> | undefined; valid: boolean }) => { chosenLots = v.chosen; lotsValid.value = v.valid; };
// Terminar una OT cuyo material pendiente lleva lote: se pide de qué lote y ubicación sale antes de cerrarla.
const finishLotsVisible = ref(false);
const finishLotsRow = ref<WorkOrderRow | null>(null);
async function needsLotChoice(row: WorkOrderRow) {
  try {
    const choices = await ordGet<unknown[]>(`/WebGetManufacturingWorkOrderLotChoices/${row.pkid}`);
    return choices.length > 0;
  } catch {
    return false; // si no se puede consultar, el servidor valida igualmente al terminar y explica el motivo
  }
}
const onFinishLotsConfirm = (chosen: Record<number, LotPickPayload[]> | undefined) => {
  const row = finishLotsRow.value;
  if (row) void runAction(row, "FINISH", { confirmed: true, lots: chosen ?? {} });
};
const newReportKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
const progressPercent = (row: WorkOrderRow) => {
  const planned = Number(row.plannedQuantity ?? 0) - Number(row.scrappedQuantity ?? 0);
  return planned > 0 ? Math.min(100, Math.round((Number(row.reportedQuantity ?? 0) / planned) * 100)) : 0;
};

async function openReport(row: WorkOrderRow) {
  reportTarget.value = row;
  reportTouched.value = false;
  reportKey = newReportKey();
  chosenSerials = undefined;
  seriesValid.value = true;
  chosenLots = undefined;
  lotsValid.value = true;
  const pending = Number(row.pendingQuantity ?? 0);
  reportQuantity.value = pending > 0 ? String(pending) : "";
  reportUnits.value = [];
  reportUnitIds.value = [];
  ownSerials.value = false;
  if (row.qualityControls) {
    // Solo se puede dar parte de lo conforme; en la última fase, diciendo cuáles son.
    const ready = Math.max(0, Number(row.qualityConforming ?? 0) - Number(row.reportedQuantity ?? 0));
    reportQuantity.value = Math.min(pending, ready) > 0 ? String(Math.min(pending, ready)) : "";
    if (row.deliversOutput) void loadReportUnits(row);
  }
  reportVisible.value = true;
}
const qualityDialog = ref<InstanceType<typeof ControlesOF>>();
const records = ref<InstanceType<typeof ExpedientesFase>>();
provide(PHASE_QUALITY, {
  canTests: () => !!records.value?.canTests(), canOpen: (d) => !!records.value?.canOpen(d),
  tests: (phase) => records.value?.tests(phase), matrix: (phase) => records.value?.matrix(phase), document: (phase, d) => records.value?.document(phase, d),
});
provide(OPEN_INSPECTION, (orderId, controlId) => void qualityDialog.value?.show(orderId, { controlId }));
/** Calidad ha registrado, validado o rechazado algo, aquí o en otro puesto: el plan, los bloqueos y la ficha abierta se vuelven a pedir. */
async function onQualityChanged() {
  workshopRevision.value++;
  refresh();
  void planTable.value?.refresh(true);
  if (!detailVisible.value || !current.value) return;
  try {
    const id = current.value.pkid, row = await ordGet<WorkOrderRow>(`/WebGetManufacturingWorkOrder/${id}`);
    if (current.value?.pkid !== id) return;
    current.value = row;
    void loadDetailPlan(row);
  } catch { /* la ficha conserva lo último que se leyó */ }
}
useQualityLive(() => void onQualityChanged(), { stamp: async () => (await ordGet<{ stamp: string }>("/WebGetManufacturingQualityStamp")).stamp });
const reportUnits = ref<{ id: number; label: string }[]>([]);
const reportUnitIds = ref<number[]>([]);
/** Las unidades ya tienen su serie desde que empezó su control: el parte la reutiliza. */
const ownSerials = ref(false);
const reportSerialText = computed(() => (!reportTarget.value?.serialized ? "" : ownSerials.value ? ", cada una con la serie que ya tiene desde su control de calidad" : ", con una serie nueva por unidad"));
// La cantidad es la de las unidades marcadas: así el parte y las series no se descuadran.
watch(reportUnitIds, (ids) => { if (reportUnits.value.length) reportQuantity.value = ids.length ? String(ids.length) : ""; });
async function loadReportUnits(row: WorkOrderRow) {
  try {
    const order = await qualityApi.order(row.orderId), units = deliverable(order);
    if (reportTarget.value?.pkid !== row.pkid) return;
    ownSerials.value = order.units.some((u) => !!u.serial);
    reportUnits.value = units.map((u) => ({ id: u.id, label: unitName(u) }));
    reportUnitIds.value = units.map((u) => u.id);
  } catch {
    // Sin la lista, el servidor explica qué falta por elegir.
  }
}

// Series creadas al dar entrada al producto terminado: según el artículo se ofrece imprimir su etiqueta (NO / ASK / ALWAYS).
const serialLabelVisible = ref(false);
const serialLabelSerials = ref<string[]>([]);
const serialLabelAuto = ref(false);
function offerSerialLabels(result: { newSerials?: string[]; serialLabelMode?: string } | null | undefined) {
  const serials = result?.newSerials ?? [];
  const mode = result?.serialLabelMode ?? "NO";
  if (!serials.length || (mode !== "ASK" && mode !== "ALWAYS")) return;
  serialLabelSerials.value = serials;
  serialLabelAuto.value = mode === "ALWAYS";
  serialLabelVisible.value = true;
}

async function confirmReport() {
  const row = reportTarget.value;
  reportTouched.value = true;
  if (!row || acting.value) return;
  const check = reportCheck.value;
  if (!check.ok || !seriesValid.value || !lotsValid.value) return; // el motivo ya está bajo el campo: no se envía nada
  acting.value = true;
  try {
    const updated = await ordPost<WorkOrderRow & { newSerials?: string[]; serialLabelMode?: string }>(`/${WORK_ORDER_ACTIONS.REPORT.path}/${row.pkid}`, { quantity: check.value, reportKey, ...(reportUnitIds.value.length ? { unitIds: reportUnitIds.value } : {}), ...(chosenSerials ? { chosenSerials } : {}), ...(chosenLots ? { chosenLots } : {}) });
    notify("success", "Parte registrado", `${row.code}: ${formatQuantity(updated.reportedQuantity)} registradas, ${formatQuantity(updated.pendingQuantity)} pendientes.`);
    reportVisible.value = false;
    offerSerialLabels(updated);
    await selectRow(row);
  } catch (error) {
    notify("error", "No se pudo registrar el parte; no se ha guardado nada", ordMessage(error));
  } finally {
    acting.value = false;
    refresh();
    void monitorRef.value?.reload();
  }
}

// Al cerrarse la OF se guarda su informe de trazabilidad como anexo. Si falla, la OF ya está cerrada: solo se avisa y se puede generar a mano.
async function storeClosedOrderReport(orderId: number) {
  try {
    const { fileName } = await generateAndStoreTraceReport(orderId, {
      name: companyStore.companyInfo.nameCompany,
      slogan: companyStore.companyInfo.sloganCompany,
      logoUrl: companyStore.companyInfo.urlLogo,
    });
    notify("info", "Informe de trazabilidad guardado", `Anexo de la OF: ${fileName}`);
  } catch {
    notify("warn", "La OF se ha cerrado, pero no se pudo guardar su informe de trazabilidad", "Puedes generarlo desde «Ver OF y trazabilidad».");
  }
}

function askFinish(row: WorkOrderRow) {
  confirmService.require({
    header: "Terminar con cantidad pendiente",
    message: `${row.code} tiene ${formatQuantity(row.reportedQuantity)} de ${formatQuantity(row.plannedQuantity)} registradas${Number(row.scrappedQuantity) ? ` y ${formatQuantity(row.scrappedQuantity)} desechadas` : ""}. Al terminar se cierra la orden de trabajo con esa cantidad: las ${formatQuantity(row.pendingQuantity)} pendientes no se fabrican ni se mueve nada más en el almacén. ¿Terminar?`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Terminar",
    rejectLabel: "Cancelar",
    accept: () => void runAction(row, "FINISH", { confirmed: true }),
  });
}

const startPinVisible = ref(false);
const startPinId = ref<number | null>(null);
const startPinError = ref<string | null>(null);
const startPinNotes = ref<string[]>([]);
const startingWorkOrder = ref(false);
let startPinRow: WorkOrderRow | null = null;
interface StartAssignment { machineId: number | null; employeeIds: number[] }
// La OT objetivo se conserva mientras el diálogo siga abierto, no solo en el primer intento: si el arranque se rechaza
// (REC-02/03/04) o se cancela el aviso de «misma preparación», el usuario corrige la selección en el mismo diálogo y vuelve a
// pulsar «Iniciar» tantas veces como haga falta, sin que se cierre y reabra. Solo se olvida al cerrarse del todo (ver watch).
const onStartConfirmed = (_workOrderId: number, machineId: number | null, employeeIds: number[]) => {
  startPinError.value = null;
  if (startPinRow) void askSetupReuse(startPinRow, { machineId, employeeIds });
};
watch(startPinVisible, (visible) => {
  if (!visible) {
    startPinRow = null;
    startPinError.value = null;
  }
});
// «Misma preparación»: si la última OT de esa máquina terminó y era de la misma preparación, se pregunta antes de iniciar. Sin respuesta no se da nada por hecho.
interface SetupReuseCandidate { fromId: number; fromCode: string; fromFinishedAt: string | null; machine: string | null; savingMinutes: number }
const reuseVisible = ref(false);
const reuseCandidate = ref<SetupReuseCandidate | null>(null);
let reuseRow: WorkOrderRow | null = null;
let reuseAssignment: StartAssignment | null = null;
async function askSetupReuse(row: WorkOrderRow, assignment: StartAssignment) {
  startingWorkOrder.value = true;
  try {
    const found = await ordGet<{ candidate: SetupReuseCandidate | null }>(`/WebGetManufacturingWorkOrderSetupReuse/${row.pkid}`);
    if (found.candidate) {
      reuseRow = row;
      reuseAssignment = assignment;
      reuseCandidate.value = found.candidate;
      reuseVisible.value = true;
      startingWorkOrder.value = false;
      return;
    }
  } catch (error) {
    // Si no se puede consultar, se inicia con la preparación completa (no se da por hecho ningún ahorro), pero se avisa.
    notify("warn", "No se pudo comprobar la preparación de la máquina", `${ordMessage(error)} Se inicia con la preparación completa.`);
  }
  void runAction(row, "START", { pinned: true, assignment });
}
// Cancelar: no se inicia la OT ni se guarda ninguna elección; el diálogo de máquina y operarios sigue abierto para corregirla.
const cancelSetupReuse = () => {
  reuseVisible.value = false;
  reuseRow = null;
  reuseAssignment = null;
  startingWorkOrder.value = false;
};
const answerSetupReuse = (reused: boolean) => {
  const row = reuseRow;
  const candidate = reuseCandidate.value;
  const assignment = reuseAssignment;
  reuseVisible.value = false;
  reuseRow = null;
  reuseAssignment = null;
  if (row && candidate && assignment) {
    startingWorkOrder.value = true;
    void runAction(row, "START", { pinned: true, assignment, setupReuse: { fromId: candidate.fromId, reused } });
  }
};
async function runAction(row: WorkOrderRow, action: WorkOrderAction, body: Record<string, unknown> = {}) {
  if (action === "REPORT") return openReport(row);
  if (action === "START" && !body.pinned) {
    // Al iniciar se indica dónde y quién la hace de verdad (opcional): el plan lo respeta y deja de proponer a esos operarios para otras fases.
    startPinRow = row;
    startPinNotes.value = row.marginNotes ?? [];
    startPinId.value = row.pkid;
    startPinError.value = null;
    startPinVisible.value = true;
    return;
  }
  if (action === "FINISH" && !body.confirmed && Number(row.reportedQuantity ?? 0) > 0 && Number(row.pendingQuantity ?? 0) > 0) return askFinish(row);
  if (action === "FINISH" && !body.lots && (await needsLotChoice(row))) {
    finishLotsRow.value = row;
    finishLotsVisible.value = true;
    return;
  }
  if (action === "PAUSE" && !body.reason) {
    pauseTarget = row;
    pauseReason.value = "";
    pauseVisible.value = true;
    return;
  }
  if (acting.value) return;
  acting.value = true;
  try {
    const done = await ordPost<{ newSerials?: string[]; serialLabelMode?: string; closedOrderId?: number }>(`/${WORK_ORDER_ACTIONS[action].path}/${row.pkid}`, action === "PAUSE" ? body
      : action === "FINISH" && body.lots && Object.keys(body.lots as object).length ? { chosenLots: body.lots }
      : action === "START" ? { ...(body.setupReuse ? { setupReuse: body.setupReuse } : {}), ...(body.assignment ? { assignment: body.assignment } : {}) }
      : {});
    notify("success", `Orden de trabajo ${WORK_ORDER_ACTIONS[action].done}`, row.code);
    pauseVisible.value = false;
    finishLotsVisible.value = false;
    if (action === "START" && body.pinned) startPinVisible.value = false;
    offerSerialLabels(done);
    if (done?.closedOrderId) void storeClosedOrderReport(done.closedOrderId);
    workshopRevision.value++;
    await selectRow(row);
  } catch (error) {
    if (action === "START" && body.pinned) {
      // El operario de la fase ya está en curso en otra OT: se reabre el mismo diálogo con el motivo, sin perder la máquina ni los operarios elegidos
      // (no se había guardado nada: el Back solo escribe si el arranque se confirma).
      startPinId.value = row.pkid;
      startPinError.value = ordMessage(error);
      startPinVisible.value = true;
    } else {
      notify("error", `No se pudo ${WORK_ORDER_ACTIONS[action].label.toLowerCase()}`, ordMessage(error));
    }
  } finally {
    acting.value = false;
    if (action === "START" && body.pinned) startingWorkOrder.value = false;
    refresh();
    void monitorRef.value?.reload();
  }
}
// Acciones desde la ficha del Monitor: se abre la OT y se ejecuta igual que desde la cola (pausa pide motivo, parte abre su diálogo).
const monitorRef = ref<{ reload: () => Promise<void> } | null>(null);
async function onMonitorAct(workOrderId: number, action: WorkOrderAction) {
  try {
    const row = await ordGet<WorkOrderRow>(`/WebGetManufacturingWorkOrder/${workOrderId}`);
    await runAction(row, action);
  } catch (error) {
    notify("error", "No se pudo abrir la orden de trabajo", ordMessage(error));
  }
}
const confirmPause = () => {
  const reason = pauseReason.value.trim();
  if (!reason) return notify("warn", "Indica el motivo", "La pausa necesita un motivo.");
  if (pauseTarget) void runAction(pauseTarget, "PAUSE", { reason });
};
const traceVisible = ref(false);
const traceOrderId = ref<number | null>(null);
/** Abre, sin salir del tablero, la trazabilidad completa de una OF. */
const openTrace = (orderId: number | null | undefined) => {
  if (orderId == null) return;
  detailVisible.value = false;
  traceOrderId.value = orderId;
  traceVisible.value = true;
};

// Cifras del resumen: al pulsarlas se abre la lista de las OT que cuentan.
const kpiCards = [
  { kpi: "READY" as SummaryKpi, field: "ready" as const, label: "Listas", hint: "Pueden empezar ya", icon: "pi pi-play-circle", tone: "ready" },
  { kpi: "IN_PROGRESS" as SummaryKpi, field: "inProgress" as const, label: "En curso", hint: "Se fabrican ahora", icon: "pi pi-spinner", tone: "running" },
  { kpi: "BLOCKED" as SummaryKpi, field: "blocked" as const, label: "Bloqueadas", hint: "Esperan algo", icon: "pi pi-lock", tone: "blocked" },
  { kpi: "AT_RISK" as SummaryKpi, field: "atRisk" as const, label: "En riesgo", hint: "Pueden llegar tarde", icon: "pi pi-exclamation-triangle", tone: "risk" },
];
const kpiVisible = ref(false);
const kpiOpen = ref<SummaryKpi | null>(null);
const openKpi = (kpi: SummaryKpi) => { kpiOpen.value = kpi; kpiVisible.value = true; };

// Asignar el centro de trabajo de una fase todavía no iniciada (desde la cola, la planificación o el monitor).
const assignVisible = ref(false);
const assignId = ref<number | null>(null);
const canAssign = (row: WorkOrderRow) => canManage.value && (row.status === "PENDING" || row.status === "READY");
const openAssign = (workOrderId: number) => {
  detailVisible.value = false;
  assignId.value = workOrderId;
  assignVisible.value = true;
};
// Menú «…» de la tabla de planificación: prioridad manual, centro y trazabilidad.
const isManual = (row: any) => row.manualPriority !== null && row.manualPriority !== undefined;
const dayReportVisible = ref(false);
const genVisible = ref(false);
const promiseVisible = ref(false);
const genSerial = ref<string | null>(null);
const planMenu = ref();
const planMenuRow = ref<any>(null);
const prioVisible = ref(false);
const prioRow = ref<any>(null);
const openPlanMenu = (event: Event, row: any) => { planMenuRow.value = row; planMenu.value?.toggle(event); };
const planMenuItems = computed(() => {
  const row = planMenuRow.value;
  if (!row) return [];
  return [
    ...(canManage.value && row.canPrioritize ? [{ label: row.manualPriority !== null && row.manualPriority !== undefined ? "Cambiar o quitar prioridad manual" : "Cambiar prioridad", icon: "pi pi-sort-amount-up", command: () => { prioRow.value = row; prioVisible.value = true; } }] : []),
    ...(canManage.value && row.canPrioritize ? [{ label: "Asignar centro de trabajo", icon: "pi pi-cog", command: () => openAssign(row.pkid) }] : []),
    { label: "Ver OF y trazabilidad", icon: "pi pi-sitemap", command: () => openTrace(row.orderId) },
    { label: "Etiquetas de series", icon: "pi pi-print", command: () => openOrderSerialLabels(row.orderId) },
  ];
});
const onAssigned = async () => {
  workshopRevision.value++;
  void table.value?.refresh(false);
  void planTable.value?.refresh(false);
  void loadSummary();
  if (current.value) await selectRow(current.value);
};

// Ficha lateral: se abre desde «Ver detalle» en el menú «…» de la fila.
const detailVisible = ref(false);
// Hora y máquina que le da el plan a la fase de la ficha; se pide al abrirla.
const detailPlanText = ref("");
/** Duración que le da el plan a la fase de la ficha; una terminada ya trae la prevista. */
const detailTimes = ref<PhaseQuality>({});
let timesOf = 0;
async function openWorkshopPhase(id: number) {
  try {
    const row = await ordGet<WorkOrderRow>(`/WebGetManufacturingWorkOrder/${id}`);
    current.value = row;
    detailVisible.value = true;
    void loadDetailPlan(row);
  } catch (error) {
    notify("error", "No se pudo abrir la orden de trabajo", ordMessage(error));
  }
}
async function loadDetailPlan(row: WorkOrderRow) {
  detailPlanText.value = "calculando…";
  if (timesOf !== row.pkid || row.status === "DONE") detailTimes.value = {}; // al releer la misma ficha no parpadea
  timesOf = row.pkid;
  let times: PhaseQuality = {};
  let text = "no disponible";
  try {
    const page = await ordGet<{ content: PlanRow[] }>("/WebGetManufacturingPlan", { page: 0, size: 5, query: row.code });
    const found = page.content.find((item) => item.pkid === row.pkid);
    if (found) times = { workMinutes: found.workMinutes, testMinutes: found.testMinutes };
    const at = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)} ${value.slice(11, 16)}`;
    text = found?.start && found.end ? `${at(found.start)} – ${found.end.slice(0, 10) === found.start.slice(0, 10) ? found.end.slice(11, 16) : at(found.end)}${found.resource ? ` · ${collapseLabel(found.resource)}` : ""}` : found?.issue || "sin hueco en el plan";
  } catch { /* La ficha sirve igual sin el horario. */ }
  if (current.value?.pkid !== row.pkid) return;
  detailPlanText.value = text;
  detailTimes.value = times;
}
const openRowMenu = (event: Event, row: WorkOrderRow) => {
  menuRow.value = row;
  rowMenu.value?.toggle(event);
};
const rowMenuItems = computed(() => {
  const row = menuRow.value;
  if (!row) return [];
  return [
    { label: "Ver detalle", icon: "pi pi-eye", command: async () => { await selectRow(row); void loadDetailPlan(row); detailVisible.value = true; } },
    ...row.actions.map((action) => ({ label: WORK_ORDER_ACTIONS[action].label, icon: WORK_ORDER_ACTIONS[action].icon, command: () => runAction(row, action) })),
    ...(canAssign(row) ? [{ label: row.workCenter ? "Cambiar centro de trabajo" : "Asignar centro de trabajo", icon: "pi pi-cog", command: () => openAssign(row.pkid) }] : []),
    ...(row.qualityControls ? [{ label: "Controles de calidad", icon: "pi pi-list-check", command: () => qualityDialog.value?.show(row.orderId, { workOrderId: row.pkid }) }] : []),
    ...(row.tests && records.value?.canTests() ? [{ label: "Matriz de ensayos por serie", icon: "pi pi-table", command: () => records.value?.matrix(row) }] : []),
    ...(row.documents ?? []).filter((d) => records.value?.canOpen(d)).slice(0, 3).map((d) => ({ label: d.kind === "REPORT" ? `Acta: ${d.name}` : `Certificado: ${d.name}`, icon: "pi pi-file", command: () => records.value?.document(row, d) })),
    { label: "Ver OF y trazabilidad", icon: "pi pi-sitemap", command: () => openTrace(row.orderId) },
    { label: "Etiquetas de series", icon: "pi pi-print", command: () => openOrderSerialLabels(row.orderId) },
  ];
});

// Reimpresión: busca las series que dio la OF y abre el diálogo de etiquetas (no depende de la opción del artículo).
async function openOrderSerialLabels(orderId: number) {
  try {
    const trace = await ordGet<{ outputSerials?: string | null }>(`/WebGetManufacturingOrderTrace/${orderId}`);
    const serials = (trace.outputSerials ?? "").split(",").map((c) => c.trim()).filter(Boolean);
    if (!serials.length) {
      notify("info", "Sin series", "Esta orden no ha generado números de serie.");
      return;
    }
    serialLabelSerials.value = serials;
    serialLabelAuto.value = false;
    serialLabelVisible.value = true;
  } catch (e) {
    notify("error", "No se pudieron cargar las series", ordMessage(e));
  }
}

onMounted(async () => {
  const saved = await boardPrefs.load();
  if (saved) {
    // Al abrir, el Secuenciador sale siempre en cronograma aunque la última vez se dejara en lista.
    if (saved.view) view.value = saved.view === "queue" ? "monitor" : saved.view;
    if (saved.centerId !== undefined) centerFilter.value = saved.centerId;
    if (saved.status !== undefined) statusFilter.value = saved.status as typeof statusFilter.value;
  }
  await nextTick();
  prefsReady = true;
  // El acceso desde una OF abre su agenda de operarios en Planificación.
  const orderIdParam = Number(route.query.orderId);
  if (route.query.tab === "planning" && orderIdParam > 0) {
    view.value = "planning";
    planningMode.value = "operators";
    planningOrderId.value = orderIdParam;
  }
  try {
    const data = await ordGet<any>("/WebGetManufacturingWorkCenters", { page: 0, size: 200 });
    centers.value = data.content ?? [];
  } catch (error) {
    notify("error", "No se pudieron cargar los centros de trabajo", ordMessage(error));
  }
});
</script>

<style scoped>
.reuse-ask { font-size: 1.05rem; margin: 0 0 .5rem; }
.reuse-hint { color: var(--p-text-muted-color, #64748b); margin: 0 0 .5rem; font-size: .9rem; }
.board-page { width: 100%; padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg, #f7faf1 0%, #fff 32%); }
.page-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dfe8c8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.toolbar-title { display: flex; align-items: center; gap: 15px; }
.toolbar-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #42b99b, #16846e); box-shadow: 0 7px 16px rgba(22, 132, 110, 0.22); }
.breadcrumb { color: #7d9e0b; font-size: 0.76rem; font-weight: 750; }
.toolbar-title h1 { margin: 2px 0 0; font-size: 1.45rem; }
.toolbar-title p { margin: 3px 0 0; color: #778192; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 7px; }
.action-toolbar { margin-top: 10px; padding: 10px 14px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.action-toolbar :deep(.p-toolbar-start) { display: flex; align-items: center; gap: 7px; }
.action-toolbar :deep(.new-document) { border-color: #9cc10a; background: #9cc10a; color: #253000; }
.toolbar-actions :deep(.new-document) { border-color: #9cc10a; background: #9cc10a; color: #253000; }
.kpi-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
.kpi { position: relative; display: flex; align-items: center; gap: 14px; padding: 14px 18px; border: 1px solid transparent; border-radius: 14px; text-align: left; font: inherit; cursor: pointer; box-shadow: 0 2px 8px rgba(31, 41, 55, 0.05); transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s; }
.kpi:hover { transform: translateY(-2px); box-shadow: 0 10px 22px rgba(31, 41, 55, 0.12); border-color: currentColor; }
.kpi:focus-visible { outline: 3px solid #243044; outline-offset: 2px; }
.kpi-icon { display: grid; width: 46px; height: 46px; flex: none; place-items: center; border-radius: 13px; background: rgba(255, 255, 255, 0.75); font-size: 1.25rem; }
.kpi-text { display: grid; line-height: 1.15; }
.kpi-text strong { font-size: 1.9rem; }
.kpi-label { font-size: 0.92rem; font-weight: 750; }
.kpi-text small { margin-top: 2px; opacity: 0.8; font-size: 0.74rem; }
.kpi-go { margin-left: auto; opacity: 0; transform: translateX(-6px); transition: opacity 0.15s, transform 0.15s; }
.kpi:hover .kpi-go { opacity: 0.7; transform: none; }
.kpi-ready { color: #2f5a1c; background: #eaf4df; }
.kpi-running { color: #234e8a; background: #e5eefb; }
.kpi-blocked { color: #8a5a14; background: #fdf0d9; }
.kpi-risk { color: #8a2f2a; background: #fbe6e4; }
.board-nav { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; margin: 6px 0 14px; }
.board-tabs { flex: 1 1 auto; }
/* Cabecera compacta compartida por el Gantt y la agenda. */
.board-monitor { min-width: 0; padding-top: 10px; }
.board-monitor .page-toolbar { padding: 9px 14px; gap: 8px; flex-wrap: wrap; }
.board-monitor .toolbar-icon { width: 40px; height: 40px; }
.board-monitor .toolbar-title p { color: #536276; }
.board-monitor .action-toolbar { margin-top: 6px; padding: 6px 10px; gap: 6px; }
.board-monitor .action-toolbar :deep(.p-toolbar-start) { flex-wrap: wrap; }
.board-monitor .kpi-row { margin-top: 8px; gap: 8px; }
.board-monitor .kpi { padding: 8px 12px; gap: 9px; }
.board-monitor .kpi-icon { width: 32px; height: 32px; border-radius: 9px; }
.board-monitor .kpi-text { grid-template-columns: auto 1fr; align-items: center; column-gap: 9px; }
.board-monitor .kpi-text strong { grid-row: 1 / 3; font-size: 1.5rem; }
.board-monitor .kpi-text small { font-size: .83rem; opacity: 1; }
.board-monitor .board-tabs :deep(.p-tab) { padding-block: 10px; }
@media (max-width: 600px) {
  .board-monitor { padding-inline: 8px; }
  .board-monitor .kpi { padding: 8px; }
  .board-monitor .kpi-icon, .board-monitor .kpi-go { display: none; }
  .board-monitor .board-tabs :deep(.p-tab) { padding-inline: 6px; font-size: .87rem; }
}
.board-grid { margin-top: 8px; }
.data-panel { overflow: hidden; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.table-shell { height: 620px; }
.board-filter { width: 170px; }
.rank-chip { font-weight: 800; font-size: 0.8rem; }
.rank-chip.is-auto { background: #e6f4f0; color: #16846e; }
.rank-chip.is-manual { background: #fff3dc; color: #b45309; box-shadow: inset 0 0 0 1px #f1c27a; }
.rank-chip.is-empty { background: #e2e8f0; color: #475569; }
.manual-pin { color: #d97706; margin-left: 6px; font-size: 0.85rem; }
.rank-badge.is-empty { background: #cbd5e1; color: #475569; }
.rank-badge { display: inline-grid; min-width: 28px; height: 28px; place-items: center; border-radius: 50%; color: #fff; background: #16846e; font-size: 0.8rem; font-weight: 800; }
.plan-intro { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; padding: 11px 14px; border: 1px solid #c9e8d4; border-radius: 10px; color: #22774a; background: #effaf3; }
.plan-intro p { margin: 0; font-size: 0.84rem; }
.plan-mode { margin: 0 0 14px; }
.plan-agenda { overflow: clip; }
.plan-agenda :deep(.p-togglebutton) { color: #48596d; }
.plan-agenda :deep(.p-togglebutton[aria-pressed="true"]) { color: #2e4908; font-weight: 700; }
.plan-agenda :deep(.p-togglebutton[aria-pressed="true"] .p-togglebutton-content) {
  background: #f3f9e3;
  box-shadow: inset 0 0 0 1px #98b94a;
}
.plan-agenda .plan-mode {
  display: flex;
  flex-wrap: wrap;
  gap: .6rem 1.2rem;
  align-items: center;
  margin: 0;
  padding: .8rem 1rem;
  border-bottom: 1px solid #e3e9dc;
}
.agenda-hint {
  display: flex;
  align-items: baseline;
  gap: .5rem;
  flex: 1 1 32rem;
  color: #48596d;
  font-size: .94rem;
  line-height: 1.45;
}
.agenda-hint i { color: #527211; }
.foot-note { margin: 0; padding: 8px 14px; color: #8a93a2; font-size: 0.8rem; border-top: 1px solid #e8ecf0; }
.detail-code { font-size: 1.1rem; }
.detail-body { overflow-wrap: anywhere; }
.detail-reasons { margin-top: 6px; }
.detail-body h2 { margin: 0 0 4px; font-size: 1.05rem; }
.detail-block { margin-top: 14px; font-size: 0.9rem; line-height: 1.5; }
.earliest-start { display: flex; align-items: baseline; gap: 0.5rem; margin: 0.5rem 0 0; padding: 0.6rem 0.75rem; border-radius: 0.6rem; color: #764300; background: #fff3da; }
.detail-block ul { margin: 4px 0 0; padding-left: 18px; }
.detail-actions { display: flex; flex-direction: column; gap: 8px; width: 100%; padding-top: 12px; border-top: 2px solid #9cc10a; }
.resume-block-note { margin-top: 14px; }
.empty-note { padding: 2rem 1rem; color: #8a93a2; text-align: center; }
.risk-tag { margin-left: 6px; }
.pause-field { margin-top: 0.6rem; }
.report-title { margin: 0 0 10px; }
.alert-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.alert-chip, .blocker-filter { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border: 1px solid #f0c9a8; border-radius: 999px; background: #fff7ef; color: #b45309; font-size: 0.76rem; font-weight: 650; cursor: pointer; transition: background 0.15s, box-shadow 0.15s, transform 0.15s; }
.alert-chip i { font-size: 0.68rem; opacity: 0.75; }
.alert-chip:hover { background: #ffedd9; box-shadow: 0 2px 8px rgba(180, 83, 9, 0.18); transform: translateY(-1px); }
.alert-chip.is-active, .blocker-filter { background: #b45309; border-color: #b45309; color: #fff; }
.blocker-filter { padding: 6px 12px; font-size: 0.82rem; }
.blocker-filter:hover { background: #92400e; }
.report-error { display: flex; gap: 6px; align-items: center; margin-top: 6px; color: #c0392b; font-weight: 600; }
.report-after { display: block; margin-top: 6px; color: #778192; }
.report-hint { margin-top: 14px; }
.progress-summary { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 8px; }
.progress-chip { padding: 4px 10px; border-radius: 999px; font-size: 0.78rem; }
.progress-chip b { font-size: 0.95rem; }
.progress-chip.is-plan { color: #3b4a63; background: #eef1f6; }
.progress-chip.is-done { color: #22774a; background: #e6f5ee; }
.progress-chip.is-scrap { color: var(--p-red-800); background: var(--p-red-50); }
.progress-chip.is-pending { color: #9a5b00; background: #fff3dc; }
.progress-bar { height: 8px; }
.progress-note { color: #22774a; font-weight: 700; }
.report-list { margin: 8px 0 0; padding-left: 18px; font-size: 0.84rem; }
.alert-text { color: #8a5a14; font-size: 0.78rem; }
.priority { font-weight: 700; }
.priority-1 { color: #9b2c27; }
.priority-2 { color: #8a5a14; }
.row-actions { display: flex; gap: 2px; }
.release-block { background: #fdf0d9; border-left: 3px solid #c96a1e; padding: 8px 10px; border-radius: 4px; }
.release-block p { margin: 4px 0; }
.muted { color: #8a93a2; }
.split-note { display: block; }
.row-quality { margin-top: 0.3rem; }
@media (max-width: 1100px) { .kpi-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 680px) { .page-toolbar { align-items: flex-start; flex-direction: column; } .board-filter { width: 100%; } }
.final-wait { display: block; font-size: 0.74rem; color: var(--p-text-muted-color); }
</style>
