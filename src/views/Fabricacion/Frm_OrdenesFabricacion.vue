<template>
  <main class="order-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-wrench"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación</span>
          <h1>Órdenes de fabricación</h1>
          <p>Fabricación para stock: confirma la orden y se congelan la lista de materiales y la ruta vigentes.</p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button label="Fabricación" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'Fabricacion' })" />
      </div>
    </header>

    <section class="data-panel">
      <Toolbar class="maintenance-toolbar">
        <template #start>
          <div class="workspace-heading">
            <span>Órdenes de fabricación</span>
            <small>Borrador → Confirmada. Al confirmar se crean las órdenes de trabajo (una por operación); no se mueve el almacén.</small>
          </div>
        </template>
        <template #end>
          <Button class="new-document" label="Nueva orden manual" icon="pi pi-plus" size="small" @click="openNew" />
        </template>
      </Toolbar>
      <!-- Anular varias: aparece al marcar alguna y dice siempre a cuántas afecta. -->
      <div v-if="canBulkCancel && (pickedCount || fromSequencer)" class="pick-bar" role="status">
        <div>
          <strong v-if="allOfFilter">{{ allText }}</strong>
          <strong v-else-if="picked.size">{{ picked.size === 1 ? "1 orden seleccionada" : `${picked.size} órdenes seleccionadas` }}</strong>
          <strong v-else>Marca las órdenes que quieras anular</strong>
          <small v-if="allOfFilter">También las que no se ven en esta página. Antes de anular verás la lista entera.</small>
          <small v-else-if="hiddenPicks">{{ hiddenPicks === 1 ? "1 está" : `${hiddenPicks} están` }} en otra página o no {{ hiddenPicks === 1 ? "cumple" : "cumplen" }} el filtro de ahora.</small>
          <small v-else>Solo se anulan las confirmadas que no han empezado. Las demás se quedan como están.</small>
        </div>
        <div class="pick-actions">
          <Button v-if="!allOfFilter && totalRows" :label="`Seleccionar todas las del filtro (${totalRows}${isTree ? ' y sus hijas' : ''})`" text size="small" @click="pickAll" />
          <Button v-if="pickedCount" label="Quitar selección" icon="pi pi-times" text severity="secondary" size="small" @click="clearPicks" />
          <Button v-if="fromSequencer && !pickedCount" label="Volver al Secuenciador" icon="pi pi-arrow-left" text severity="secondary" size="small" @click="router.push({ name: 'FabricacionTablero', query: { tab: 'monitor' } })" />
          <Button label="Anular órdenes seleccionadas" icon="pi pi-ban" severity="danger" size="small" :disabled="!pickedCount" @click="openBulk" />
        </div>
      </div>
      <div class="table-shell">
        <GenericDataTable ref="table" endpoint="WebGetManufacturingOrders" :requestConfig="auth.portalRequestConfig" :params="tableParams"
          selectionMode="single" v-model:selection="selected" :showPaginator="true" :filterable="true" :showActions="true"
          :pageSize="10" :pageSizeOptions="[10, 25, 50]" @row-select="onRowSelect" @load-error="onLoadError" @data-loaded="onRows">
          <template #panelOptions>
            <Select v-model="statusFilter" :options="statusFilterOptions" optionLabel="label" optionValue="value" placeholder="Todos los estados" class="order-filter" />
            <Select v-model="scopeFilter" :options="scopeFilterOptions" optionLabel="label" optionValue="value" placeholder="Todas, en lista" class="order-filter" />
            <Select v-model="originFilter" :options="originFilterOptions" optionLabel="label" optionValue="value" placeholder="Cualquier origen" class="order-filter" aria-label="Origen" />
            <DatePicker v-model="dateFilter" selectionMode="range" dateFormat="dd/mm/yy" showIcon showButtonBar placeholder="Fecha objetivo" class="order-dates" aria-label="Fecha objetivo, desde y hasta" />
          </template>
          <template #headerActions>
            <Button icon="pi pi-shopping-bag" text rounded title="Cuándo pedir el material a los proveedores" @click="timingVisible = true" />
            <Button icon="pi pi-bell" text rounded title="Enviar ahora los avisos de Fabricación (retrasos y material) a los responsables" :loading="sendingMessages" @click="sendMessagesNow" />
            <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="refresh(false)" />
          </template>
          <Column v-if="canBulkCancel" style="width: 48px">
            <template #header><span @click.stop><Checkbox :modelValue="pageState === 'all'" :indeterminate="pageState === 'some'" binary :disabled="!!allOfFilter || !pageRows.length" aria-label="Seleccionar las órdenes de esta página" @update:modelValue="togglePage" /></span></template>
            <template #body="{ data }"><span @click.stop><Checkbox :modelValue="!!allOfFilter || picked.has(data.pkid)" binary :disabled="!!allOfFilter" :aria-label="`Seleccionar ${data.code}`" @update:modelValue="togglePick(data.pkid)" /></span></template>
          </Column>
          <Column field="code" header="Orden" sortable style="width: 150px"><template #body="{ data }"><span class="tree-cell" :style="{ paddingLeft: (data.depth || 0) * 22 + 'px' }"><i v-if="data.depth" class="pi pi-arrow-turn-down-right tree-branch" aria-hidden="true"></i><span class="code-pill" :class="{ 'is-child': data.depth }">{{ data.code }}</span></span></template></Column>
          <Column field="productCode" header="Artículo" sortable style="min-width: 240px">
            <template #body="{ data }"><strong>{{ data.productCode }}</strong><small v-if="data.productDescription" class="muted"> · {{ data.productDescription }}</small></template>
          </Column>
          <Column header="Origen" style="width: 210px"><template #body="{ data }"><Button class="origin-btn" size="small" outlined rounded :icon="data.parentCode ? 'pi pi-sitemap' : data.origin === 'SALES' ? 'pi pi-shopping-cart' : 'pi pi-warehouse'" :label="data.parentCode ? 'Hija de ' + data.parentCode : data.origin === 'SALES' ? 'Pedido de cliente' : 'Stock'" title="Ver de dónde viene esta orden" aria-label="Ver detalle del origen" @click.stop="originPop?.toggle($event, data)" /></template></Column>
          <Column field="quantity" header="Cantidad" sortable style="width: 120px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.quantity) }}</template></Column>
          <Column field="targetDate" header="Fecha objetivo" sortable style="width: 140px"><template #body="{ data }">{{ formatDate(data.targetDate) }}</template></Column>
          <Column field="priority" header="Prioridad" sortable style="width: 110px" bodyClass="text-right" headerClass="text-right" />
          <Column field="destination" header="Destino" style="min-width: 150px" />
          <Column header="Revisiones" style="width: 160px">
            <template #body="{ data }"><small v-if="data.bomRevision" class="muted">Lista {{ data.bomRevision }} · Ruta {{ data.processRevision }}</small><small v-else class="muted">Sin fijar</small></template>
          </Column>
          <Column field="status" header="Estado" sortable style="width: 120px">
            <template #body="{ data }"><span :class="['status-tag', orderStatusClass(data.status)]">{{ ORDER_STATUS_LABELS[data.status] ?? data.status }}</span></template>
          </Column>
          <Column header="Acciones" style="width: 85px">
            <template #body="{ data }"><div class="row-actions"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones de la orden" @click.stop="openRowMenu($event, data)" /></div></template>
          </Column>
        </GenericDataTable>
        <Menu ref="rowMenu" :model="rowMenuItems" popup />
      </div>
    </section>

    <section class="order-stats-card">
      <div class="stats-header">
        <div><h6><i class="pi pi-chart-line"></i> Resumen de órdenes de fabricación</h6><span>Volumen, cumplimiento de la fecha objetivo y OF hijas abiertas del año seleccionado</span></div>
        <div class="stats-controls"><Select v-model="selectedStatisticsYear" :options="statisticsYears" class="statistics-year" /><Button :icon="statisticsExpanded?'pi pi-chevron-up':'pi pi-chevron-down'" text rounded @click="statisticsExpanded=!statisticsExpanded" /></div>
      </div>
      <div v-if="statisticsExpanded" class="stats-body">
        <div v-if="loadingStatistics" class="stats-loading"><i class="pi pi-spin pi-spinner"></i> Cargando indicadores...</div>
        <template v-else>
          <div class="kpi-grid">
            <div class="kpi-card"><span class="kpi-icon total"><i class="pi pi-wrench"></i></span><div><small>Órdenes creadas</small><strong>{{ statistics.totalCount }}</strong><em>{{ formatQuantity(statistics.totalQuantity) }} unidades</em></div></div>
            <div class="kpi-card"><span class="kpi-icon draft"><i class="pi pi-clock"></i></span><div><small>Borradores</small><strong>{{ statistics.draftCount }}</strong><em>Pendientes de confirmar</em></div></div>
            <div class="kpi-card"><span class="kpi-icon progress"><i class="pi pi-cog"></i></span><div><small>En fabricación</small><strong>{{ statistics.confirmedCount }}</strong><em>Confirmadas, sin terminar</em></div></div>
            <div class="kpi-card"><span class="kpi-icon done"><i class="pi pi-check-circle"></i></span><div><small>Terminadas</small><strong>{{ statistics.finishedCount }}</strong><em>{{ formatQuantity(statistics.finishedQuantity) }} entregadas{{ statistics.scrappedQuantity ? `, ${formatQuantity(statistics.scrappedQuantity)} desechadas` : "" }}</em></div></div>
            <div class="kpi-card"><span class="kpi-icon child"><i class="pi pi-sitemap"></i></span><div><small>OF hijas abiertas</small><strong>{{ statistics.openChildCount }}</strong><em>{{ statistics.childCount }} hijas en total</em></div></div>
          </div>
          <div class="charts-grid">
            <div class="chart-card"><h6>Evolución mensual</h6><div class="chart-box"><Chart type="bar" :data="monthlyChartData" :options="monthlyChartOptions" /></div></div>
            <div class="chart-card"><h6>Distribución por estado</h6><div class="chart-box donut"><Chart type="doughnut" :data="stateChartData" :options="stateChartOptions" /></div></div>
          </div>
          <div class="quality-strip">
            <div><small>Cumplimiento de fecha objetivo</small><b>{{ statistics.onTimeRate }} %</b></div>
            <div><small>Plazo medio de fabricación</small><b>{{ statistics.leadTimeAvgDays }} días</b></div>
          </div>
          <div class="rankings-grid">
            <div class="ranking-card"><h6><i class="pi pi-trophy"></i> Top 5 artículos más fabricados</h6>
              <div v-if="!statistics.topProducts.length" class="empty-ranking">No hay órdenes creadas en {{ selectedStatisticsYear }}.</div>
              <div v-for="(product,index) in statistics.topProducts" :key="`${product.code}-${index}`" class="ranking-row">
                <span class="ranking-position">{{ index+1 }}</span>
                <div class="ranking-main"><b>{{ product.code }}</b><small>{{ product.description || "—" }} · {{ product.count }} orden{{ product.count===1?'':'es' }}</small></div>
                <strong>{{ formatQuantity(product.quantity) }}</strong>
              </div>
            </div>
          </div>
        </template>
      </div>
    </section>

    <Dialog v-model:visible="dialogVisible" modal :header="form.pkid ? `Orden ${form.code}` : 'Nueva orden manual'" :style="{ width: 'min(1180px, 97vw)' }" :draggable="false" class="kiwik-dialog of-order-dialog">
      <div v-if="form.pkid" class="of-summary">
        <div class="of-summary-main">
          <Tag :value="ORDER_STATUS_LABELS[form.status] ?? form.status" :severity="statusSeverity(form.status)" />
          <div class="of-summary-product"><strong>{{ form.productCode }}</strong><small class="muted">{{ form.productDescription }}</small></div>
        </div>
        <dl class="of-summary-facts">
          <div><dt>Cantidad</dt><dd>{{ formatQuantity(form.quantity) }}</dd></div>
          <div><dt>Fecha objetivo</dt><dd>{{ formatDate(form.targetDate) }}</dd></div>
          <div><dt>Prioridad</dt><dd>{{ priorityLabel(form.priority) }}</dd></div>
          <div><dt>Destino</dt><dd>{{ form.destination || "—" }}</dd></div>
        </dl>
      </div>
      <Tabs v-model:value="tab" class="of-tabs">
        <TabList>
          <Tab value="data"><i class="pi pi-file-edit"></i> Datos</Tab>
          <Tab value="materials" :disabled="!isConfirmed"><i class="pi pi-box"></i> Materiales congelados</Tab>
          <Tab value="operations" :disabled="!isConfirmed"><i class="pi pi-sitemap"></i> Operaciones y dependencias</Tab>
          <Tab value="drawings" :disabled="!isConfirmed"><i class="pi pi-compass"></i> Planos</Tab>
          <Tab value="release" :disabled="form.status !== 'CONFIRMED'"><i class="pi pi-send"></i> Reserva y liberación</Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="data">
            <Message v-if="!isConfirmed" severity="info" :closable="false" icon="pi pi-info-circle" class="of-note">Al confirmar se fijan la lista de materiales y la ruta activas y los planos vigentes, y se crean las órdenes de trabajo y las OF hijas necesarias. Después puedes asignar recursos y fechas desde el Planificador. Si falta una revisión activa, la orden sigue en borrador.</Message>
            <Message v-else-if="form.status !== 'CANCELLED'" severity="success" :closable="false" icon="pi pi-lock" class="of-note">Orden confirmada el {{ formatDateTime(form.confirmedAt) }} por {{ form.confirmedBy }}.<template v-if="form.parentCode"> Es hija de {{ form.parentCode }}.</template> Lista {{ form.bomRevision }} · Ruta {{ form.processCode }} rev. {{ form.processRevision }}. Ya no cambia aunque se publiquen revisiones nuevas.</Message>
            <Message v-if="dateSync && dateSync.differs && form.pkid && ['DRAFT', 'CONFIRMED'].includes(String(form.status))" :severity="dateSync.canSync ? 'warn' : 'secondary'" :closable="false" icon="pi pi-calendar" class="of-note">
              El pedido que atiende esta orden se entrega el {{ dayLabel(dateSync.committedDate) }} y su fecha objetivo es el {{ dayLabel(form.targetDate) }}; la fecha de la OF no cambia sola.
              <span v-if="!dateSync.canSync && dateSync.reason"> {{ dateSync.reason }}</span>
            </Message>
            <CantidadesOF v-if="form.status === 'CONFIRMED' || form.status === 'FINISHED'" :order="form" class="mb-3" />
            <Message v-if="form.outputAt" severity="success" :closable="false" icon="pi pi-box" class="of-note">Han entrado {{ formatQuantity(form.outputQuantity) }} de {{ formatQuantity(form.quantity) }} {{ form.productCode }} en {{ form.destination }}, la última vez el {{ formatDateTime(form.outputAt) }}.<template v-if="form.outputSerials"> Series: {{ form.outputSerials }}.</template><template v-if="form.concededSerials?.length"> Por concesión: {{ form.concededSerials.join(", ") }}.</template><template v-if="form.scrappedSerials?.length"> Desechadas: {{ form.scrappedSerials.join(", ") }}.</template> <Button v-if="form.outputSerials" icon="pi pi-print" label="Etiquetas" text size="small" @click="serialLabelVisible = true" /></Message>
            <Message v-if="form.status === 'CANCELLED'" severity="secondary" :closable="false" icon="pi pi-ban" class="of-note">Anulada el {{ formatDateTime(form.cancelledAt) }} por {{ form.cancelledBy }}. Motivo: {{ form.cancelReason }}<template v-if="form.cancelBatch && form.cancelBatch.orders > 1"> Se anuló junto a otras {{ form.cancelBatch.orders - 1 }}.</template></Message>
            <Fieldset legend="Qué se fabrica" class="of-fieldset">
              <div class="order-form">
                <div class="wide-field">
                  <FloatLabel variant="on"><Select id="ordProduct" v-model="form.productId" :options="productOptions" optionLabel="label" optionValue="pkid" filter showClear :loading="loadingProducts" :disabled="isConfirmed" class="w-full" @filter="onProductFilter" @show="loadProducts('')" /><label for="ordProduct">Artículo a fabricar *</label></FloatLabel>
                  <small class="muted">Sólo artículos almacenables y de fabricación interna.</small>
                </div>
                <div>
                  <FloatLabel variant="on"><InputNumber id="ordQty" v-model="form.quantity" :min="0" :minFractionDigits="0" :maxFractionDigits="6" locale="es-ES" :disabled="isConfirmed" class="w-full" :invalid="touched && !(form.quantity && form.quantity > 0)" /><label for="ordQty">Cantidad (unidad de stock) *</label></FloatLabel>
                  <small class="muted">Con números de serie sólo se admiten piezas enteras.</small>
                </div>
                <FloatLabel variant="on"><InputText id="ordOrigin" :modelValue="ORDER_ORIGIN_LABELS[form.origin ?? 'STOCK']" disabled class="w-full" /><label for="ordOrigin">Origen</label></FloatLabel>
              </div>
            </Fieldset>
            <Fieldset legend="Plazo y destino" class="of-fieldset">
              <div class="order-form three">
                <FloatLabel variant="on"><DatePicker id="ordTarget" v-model="targetDate" dateFormat="dd/mm/yy" showIcon :minDate="today" :disabled="isConfirmed" class="w-full" /><label for="ordTarget">Fecha objetivo *</label></FloatLabel>
                <FloatLabel variant="on"><Select id="ordPriority" v-model="form.priority" :options="PRIORITY_OPTIONS" optionLabel="label" optionValue="value" :disabled="isConfirmed" class="w-full" /><label for="ordPriority">Prioridad interna</label></FloatLabel>
                <FloatLabel variant="on"><Select id="ordLocation" v-model="form.locationId" :options="locationOptions" optionLabel="label" optionValue="pkid" filter :disabled="isConfirmed" class="w-full" /><label for="ordLocation">Ubicación de destino *</label></FloatLabel>
              </div>
            </Fieldset>
            <Fieldset legend="Observaciones" class="of-fieldset">
              <FloatLabel variant="on"><Textarea id="ordNotes" v-model="form.notes" rows="3" maxlength="10000" autoResize :disabled="isConfirmed" class="w-full" /><label for="ordNotes">Observaciones</label></FloatLabel>
            </Fieldset>
          </TabPanel>
          <TabPanel value="materials">
            <DataTable :value="form.materials || []" size="small" dataKey="lineId">
              <template #empty><div class="empty-note">Sin materiales.</div></template>
              <Column field="sequence" header="Sec." style="width: 70px" />
              <Column header="Componente" style="min-width: 260px"><template #body="{ data }"><strong>{{ data.componentCode }}</strong><small v-if="data.componentDescription" class="muted"> · {{ data.componentDescription }}</small><small v-if="data.via" class="muted block mt-1"><i class="pi pi-sitemap" aria-hidden="true"></i> {{ viaText(data) }}</small></template></Column>
              <Column header="Por unidad" style="width: 120px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.unitQuantity) }}</template></Column>
              <Column header="Total orden" style="width: 120px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }"><strong>{{ formatQuantity(data.totalQuantity) }}</strong></template></Column>
              <Column field="uom" header="Unidad" style="width: 100px" />
              <Column header="Suministro" style="width: 190px"><template #body="{ data }">
                <span v-if="data.childCode" v-tooltip.top="data.supplyNote" class="code-pill">OF hija {{ data.childCode }}</span>
                <Tag v-else-if="data.supply === 'SHORT'" v-tooltip.top="data.supplyNote" severity="danger" value="Falta · no fabricable" />
                <Tag v-else-if="data.supply === 'STOCK'" v-tooltip.top="data.supplyNote" severity="success" value="Stock" />
                <Tag v-else-if="data.supply === 'NONE'" v-tooltip.top="data.supplyNote" severity="secondary" value="Sin stock propio" />
                <small v-else class="muted">—</small></template></Column>
              <Column header="Disponible en op." style="width: 130px"><template #body="{ data }">{{ data.availableSequence ?? "—" }}</template></Column>
              <Column header="Consumo en op." style="width: 130px"><template #body="{ data }">{{ data.consumeSequence ?? "—" }}</template></Column>
              <Column header="Consumo real" style="width: 150px"><template #body="{ data }"><ConsumoMaterial :material="data" :when="data.consumedAt ? formatDateTime(data.consumedAt) : undefined" /></template></Column>
            </DataTable>
          </TabPanel>
          <TabPanel value="operations">
            <DataTable :value="form.operations || []" size="small" dataKey="sequence">
              <template #empty><div class="empty-note">Sin operaciones.</div></template>
              <Column field="sequence" header="Sec." style="width: 70px" />
              <Column header="Fase" style="min-width: 230px"><template #body="{ data }"><strong>{{ data.phaseCode }}</strong><small v-if="data.description || data.phase" class="muted"> · {{ data.description || data.phase }}</small></template></Column>
              <Column header="Centro" style="min-width: 130px"><template #body="{ data }">{{ data.workCenter || "Sin centro" }}</template></Column>
              <Column header="Prep." style="width: 80px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.setupMinutes) }}</template></Column>
              <Column header="Unidad" style="width: 80px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.unitMinutes) }}</template></Column>
              <Column header="Espera" style="width: 80px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.waitMinutes) }}</template></Column>
              <Column header="Subcont." style="width: 90px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.subcontractMinutes) }}</template></Column>
              <Column header="Operarios" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ data.operators ?? 1 }}</template></Column>
              <Column header="Depende de" style="width: 120px"><template #body="{ data }">{{ data.predecessors?.length ? data.predecessors.join(", ") : "—" }}</template></Column>
              <Column header="Marcas" style="width: 130px"><template #body="{ data }"><Tag v-if="data.quality" value="Calidad" severity="info" /> <Tag v-if="data.finalOperation" value="Final" severity="success" /></template></Column>
            </DataTable>
          </TabPanel>
          <TabPanel value="drawings"><PlanosOF v-if="isConfirmed && form.pkid" :orderId="form.pkid" /></TabPanel>
          <TabPanel value="release">
            <div v-if="releaseLoading" class="empty-note"><i class="pi pi-spin pi-spinner"></i> Consultando reservas…</div>
            <Message v-else-if="releaseError" severity="error" :closable="false">{{ releaseError }}</Message>
            <template v-else-if="releaseState && releaseStageMeta">
              <div class="release-head">
                <Tag :value="releaseStageMeta.label" :severity="releaseStageMeta.severity" />
                <span class="muted">{{ releaseStageMeta.hint }}</span>
              </div>
              <Message v-if="releaseState.released" severity="success" :closable="false" icon="pi pi-check-circle">Liberada el {{ formatDateTime(releaseState.releasedAt) }} por {{ releaseState.releasedBy }}.</Message>
              <Message v-if="releaseLost" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">{{ releaseLost }}</Message>
              <Message v-if="!releaseState.releaseRequired" severity="info" :closable="false" icon="pi pi-info-circle">Esta OF se confirmó sin «Exigir liberación al taller»: sus fases se pueden iniciar sin liberarla. Puedes reservar material igualmente.</Message>
              <Message v-else-if="!releaseState.released" severity="warn" :closable="false" icon="pi pi-lock">Ninguna fase de esta OF se puede iniciar hasta liberarla. Una compra prevista o una OF hija sin terminar no habilitan la ejecución.</Message>
              <DataTable :value="releaseState.components" size="small" dataKey="productId">
                <template #empty><div class="empty-note">Esta OF no tiene material almacenable pendiente de consumir.</div></template>
                <Column header="Componente"><template #body="{ data }"><strong>{{ data.code }}</strong></template></Column>
                <Column header="Necesaria" style="width: 120px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.needed) }}</template></Column>
                <Column header="Reservada para la OF" style="width: 160px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.reserved) }}</template></Column>
                <Column header="Libre ahora" style="width: 120px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.free) }}</template></Column>
                <Column header="Reservable ahora" style="width: 150px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.canReserveNow) }}</template></Column>
                <Column header="Falta" style="width: 110px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }"><strong :class="{ 'release-missing': Number(data.missing) > 0 }">{{ formatQuantity(data.missing) }}</strong></template></Column>
              </DataTable>
              <small class="muted">Cantidades en la unidad de reserva (piezas en los artículos con número de serie). «Libre ahora» es físico menos todas las reservas; lo previsto de compras no cuenta.</small>
            </template>
          </TabPanel>
        </TabPanels>
      </Tabs>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cerrar" text severity="secondary" @click="dialogVisible = false" />
            <Button v-if="dateSync && dateSync.differs && dateSync.canSync && form.pkid" label="Igualar a la fecha del pedido" icon="pi pi-calendar" severity="secondary" outlined :loading="syncing" title="Pone como fecha objetivo de la OF la de entrega del pedido. No mueve fases ni plan." @click="syncTargetDate" />
            <Button v-if="isConfirmed && form.pkid" label="Trazabilidad completa" icon="pi pi-sitemap" severity="secondary" outlined title="Fases y OT, materiales, almacén y series, historial e informe" @click="traceVisible = true" />
            <Button v-if="!isConfirmed" label="Guardar borrador" icon="pi pi-save" severity="secondary" :loading="saving" :disabled="confirming" @click="save(false)" />
            <Button v-if="!isConfirmed" label="Confirmar orden" icon="pi pi-check" :loading="confirming" :disabled="saving" @click="save(true)" />
          </div>
        </div>
      </template>
    </Dialog>
    <DlgCoberturaMateriales v-model:visible="coverageVisible" :order="coverageOrder" />
    <TrazabilidadOF v-model="traceVisible" :orderId="form.pkid ?? null" />
    <DlgCuandoPedir v-model:visible="timingVisible" />
    <DlgEtiquetasSerie v-model:visible="serialLabelVisible" :serials="outputSerialList(form.outputSerials)" />
    <PopOrigenOF ref="originPop" />
    <DlgAnularOF v-model:visible="cancelVisible" :order="cancelOrder" @cancelled="onCancelled" />
    <DlgAnularOrdenes v-model:visible="bulkVisible" :scope="bulkScope" @cancelled="onBulkCancelled" />
    <DlgProblemasConfirmar v-model="problemsVisible" :info="problems" :checking="problemsChecking" @fixed="onProblemRouteFixed" @fixed-many="onProblemRoutesFixed" />
    <DlgMotivoNoConfirmada v-model:visible="reasonVisible" :info="reason" @publish="openPublish(reasonOrderId!)" />
    <DlgPublicarRutas v-model:visible="publishVisible" :orderId="publishOrderId" @published="onRoutesPublished" />
    <DlgPlanificarRecursos v-model="resourceVisible" :orderId="resourceOrderId" />
    <DlgReservasNoCaben v-model="reservationsVisible" :info="reservations" @answer="answerReservations" />
    <DlgMaterialAntesDeConfirmar v-model="materialVisible" :preview="material" :changed="materialChanged" @answer="answerMaterial" />
    <DlgPedirMaterial v-model="purchaseVisible" :order="purchaseOrder" />
  </main>
</template>

<script setup lang="ts">
import { viaText } from "@/services/Fabricacion/bomBranches";
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import { useConfirm } from "primevue/useconfirm";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Fieldset from "primevue/fieldset";
import Checkbox from "primevue/checkbox";
import Message from "primevue/message";
import Chart from "primevue/chart";
import Select from "primevue/select";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import PopOrigenOF from "./Pop_OrigenOF.vue";
import DlgAnularOF from "./Dlg_AnularOF.vue";
import DlgAnularOrdenes from "./Dlg_AnularOrdenes.vue";
import { count, type CancelScope, type OrderFilter } from "@/services/Fabricacion/bulkCancel";
import DlgMotivoNoConfirmada from "./Dlg_MotivoNoConfirmada.vue";
import DlgProblemasConfirmar from "./Dlg_ProblemasConfirmar.vue";
import DlgPublicarRutas from "./Dlg_PublicarRutas.vue";
import type { OrderDraftRoutes } from "@/services/Fabricacion/routePublish";
import type { ConfirmProblems } from "@/services/Fabricacion/confirmProblems";
import type { RouteFixResult } from "@/services/Fabricacion/promiseApi";
import type { BulkResult } from "@/services/Fabricacion/routeBulkFix";
import DlgPlanificarRecursos from "./Dlg_PlanificarRecursos.vue";
import DlgReservasNoCaben, { type ReservationCheck } from "./Dlg_ReservasNoCaben.vue";
import DlgMaterialAntesDeConfirmar from "./Dlg_MaterialAntesDeConfirmar.vue";
import DlgPedirMaterial from "./Dlg_PedirMaterial.vue";
import { changedPreview, needsDecision, type MaterialChoice, type MaterialPreview } from "@/services/Fabricacion/confirmMaterial";
import { HrApiError } from "@/services/RecursosHumanos/hrApi";
import DlgCoberturaMateriales from "./Dlg_CoberturaMateriales.vue";
import TrazabilidadOF from "./Dlg_TrazabilidadOF.vue";
import PlanosOF from "./Pn_PlanosOF.vue";
import CantidadesOF from "./CantidadesOF.vue";
import ConsumoMaterial from "./ConsumoMaterial.vue";
import DlgCuandoPedir from "./Dlg_CuandoPedir.vue";
import DlgEtiquetasSerie from "../Frm_Products/Frm_Etiquetas/Dlg_EtiquetasSerie.vue";
import Textarea from "primevue/textarea";
import Toolbar from "primevue/toolbar";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { RELEASE_STAGE_META, lostReservation, releaseStage, type ReleaseState } from "@/services/Fabricacion/releaseStage";
import {
  ORDER_ORIGIN_LABELS, ORDER_STATUS_LABELS, PRIORITY_OPTIONS, formatQuantity, fromIsoDate, newRequestKey, orderFormError, ordGet, ordMessage, ordPost, toIsoDate,
  type ManufacturingOrder, type OrderCancelImpact,
} from "@/services/Fabricacion/ordersApi";

const router = useRouter();
const route = useRoute();
const toast = useToast();
const confirmService = useConfirm();
const auth = useAuthStore();
const companyStore = useCompanyStore();
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });

const table = ref<InstanceType<typeof GenericDataTable>>();
const rowMenu = ref();
const selected = ref<any>(null);
const menuOrder = ref<any>(null);
const today = new Date();

const statusFilter = ref<"" | "DRAFT" | "CONFIRMED" | "FINISHED" | "CANCELLED">("CONFIRMED");
const statusFilterOptions = [
  { value: "", label: "Todos los estados" },
  { value: "DRAFT", label: "Borrador" },
  { value: "CONFIRMED", label: "Confirmada" },
  { value: "FINISHED", label: "Terminada" },
  { value: "CANCELLED", label: "Anulada" },
];
const scopeFilter = ref<"" | "TREE" | "FINAL" | "CHILD">("TREE");
const scopeFilterOptions = [
  { value: "TREE", label: "En árbol (cada orden con sus hijas)" },
  { value: "", label: "Todas, en lista" },
  { value: "FINAL", label: "Solo producto final" },
  { value: "CHILD", label: "Solo OF hijas (componentes)" },
];
const originFilter = ref<"" | "STOCK" | "SALES" | "COMPONENT">("");
const originFilterOptions = [
  { value: "", label: "Cualquier origen" },
  { value: "SALES", label: "Pedido de cliente" },
  { value: "STOCK", label: "Para stock" },
  { value: "COMPONENT", label: "Componente de otra OF" },
];
const dateFilter = ref<(Date | null)[] | null>(null);
const tableParams = computed(() => ({
  status: statusFilter.value || undefined, scope: scopeFilter.value && scopeFilter.value !== "TREE" ? scopeFilter.value : undefined, tree: scopeFilter.value === "TREE" ? "true" : undefined,
  origin: originFilter.value || undefined, from: toIsoDate(dateFilter.value?.[0]) ?? undefined, to: toIsoDate(dateFilter.value?.[1] ?? dateFilter.value?.[0]) ?? undefined,
}));
const sendingMessages = ref(false);
// Lanza ahora los avisos que el sistema genera cada día a las 8:00: campana, móvil y resumen por correo. Solo informa; no cambia órdenes ni plan.
const sendMessagesNow = async () => {
  if (sendingMessages.value) return;
  sendingMessages.value = true;
  try {
    const r = await ordPost<{ late: number; material: number; recipients: number; emails: number }>("/WebSendManufacturingMessages", {});
    if (!r.late && !r.material) notify("info", "Sin avisos", "Ninguna OF va con retraso ni tiene material pendiente.");
    else notify("success", "Avisos enviados", `${r.late} con retraso y ${r.material} con material pendiente · ${r.recipients} responsables · ${r.emails} correos.`);
  } catch (error) {
    notify("error", "No se pudieron enviar los avisos", ordMessage(error));
  } finally {
    sendingMessages.value = false;
  }
};
const refresh = (silent = true) => { table.value?.refresh(silent); void loadStatistics(); };
watch([statusFilter, scopeFilter, originFilter, dateFilter], async () => {
  await nextTick();
  void table.value?.refreshFromStart(false);
});
const onLoadError = (error: unknown) => notify("error", "No se pudieron cargar las órdenes", ordMessage(error));

// ------------------------------------------------------------------------------------------ indicadores (bajo la tabla)
const statisticsYears = Array.from({ length: 5 }, (_, index) => new Date().getFullYear() - index);
const selectedStatisticsYear = ref(new Date().getFullYear());
const statisticsExpanded = ref(true);
const loadingStatistics = ref(false);
const statistics = ref({
  totalCount: 0, totalQuantity: 0, draftCount: 0, confirmedCount: 0, finishedCount: 0, finishedQuantity: 0, scrappedQuantity: 0,
  childCount: 0, openChildCount: 0, onTimeRate: 0, leadTimeAvgDays: 0,
  months: [] as string[], monthlyCreated: [] as number[], monthlyConfirmed: [] as number[], monthlyFinished: [] as number[],
  stateCounts: {} as Record<string, number>, topProducts: [] as any[],
});
const monthlyChartData = computed(() => ({
  labels: statistics.value.months,
  datasets: [
    { label: "Creadas", data: statistics.value.monthlyCreated, backgroundColor: "#f2c078", borderColor: "#c96a1e", borderWidth: 1, borderRadius: 4 },
    { label: "Confirmadas", data: statistics.value.monthlyConfirmed, backgroundColor: "#a8d16a", borderColor: "#6f9c1f", borderWidth: 1, borderRadius: 4 },
    { label: "Terminadas", data: statistics.value.monthlyFinished, backgroundColor: "#70b7a3", borderColor: "#16846e", borderWidth: 1, borderRadius: 4 },
  ],
}));
const monthlyChartOptions = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "top" as const, labels: { boxWidth: 11, usePointStyle: true } } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } };
const stateChartData = computed(() => ({
  labels: Object.keys(statistics.value.stateCounts),
  datasets: [{ data: Object.values(statistics.value.stateCounts), backgroundColor: ["#fdd98b", "#a8d16a", "#70b7a3"], borderColor: ["#c79419", "#6f9c1f", "#16846e"], borderWidth: 2 }],
}));
const stateChartOptions = { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom" as const, labels: { boxWidth: 11, padding: 14 } } } };
const loadStatistics = async () => {
  loadingStatistics.value = true;
  try {
    const data = await ordGet<typeof statistics.value>("WebGetManufacturingOrdersStatistics", { year: selectedStatisticsYear.value });
    statistics.value = { ...statistics.value, ...data };
  } catch (error) {
    notify("error", "No se pudieron cargar los indicadores", ordMessage(error));
  } finally {
    loadingStatistics.value = false;
  }
};
watch(selectedStatisticsYear, loadStatistics);

const statusSeverity = (status: string) => (status === "DRAFT" ? "warn" : status === "CONFIRMED" ? "success" : status === "FINISHED" ? "info" : "secondary");
const priorityLabel = (value?: number | null) => PRIORITY_OPTIONS.find((o) => o.value === value)?.label ?? String(value ?? "—");
const orderStatusClass = (status: string) => (status === "DRAFT" ? "is-draft" : status === "CANCELLED" ? "is-cancelled" : status === "FINISHED" ? "is-finished" : "is-confirmed");
const formatDate = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "");
const formatDateTime = (value?: string | null) => (value ? `${formatDate(value)} ${value.substring(11, 16)}` : "");

// ------------------------------------------------------------------------------------------------ ficha
const dialogVisible = ref(false);
const tab = ref("data");
const saving = ref(false);
const confirming = ref(false);
const touched = ref(false);
const emptyOrder = (): ManufacturingOrder => ({ pkid: null, status: "DRAFT", productId: null, quantity: null, targetDate: null, priority: 3, locationId: null, notes: "" });
const form = reactive<ManufacturingOrder>(emptyOrder());
const targetDate = computed<Date | null>({ get: () => fromIsoDate(form.targetDate), set: (value) => (form.targetDate = toIsoDate(value)) });
const isConfirmed = computed(() => form.status !== "DRAFT");
// Una clave por intento de alta: si se pulsa dos veces o se reintenta, el Back devuelve el mismo borrador.
let requestKey = newRequestKey();

const productOptions = ref<any[]>([]);
const locationOptions = ref<any[]>([]);
const loadingProducts = ref(false);
let filterTimer: number | undefined;

async function loadProducts(query: string) {
  loadingProducts.value = true;
  try {
    const found = await ordGet<any[]>("/WebGetManufacturingOrderProducts", { query: encodeURIComponent(query.trim()) });
    // El artículo ya elegido se conserva en la lista aunque la búsqueda actual no lo devuelva.
    const current = form.productId && form.productCode ? [{ pkid: form.productId, label: `${form.productCode} · ${form.productDescription ?? ""}` }] : [];
    productOptions.value = [...found, ...current.filter((c) => !found.some((f) => f.pkid === c.pkid))];
  } catch (error) {
    productOptions.value = [];
    notify("error", "No se pudo cargar la lista de artículos", ordMessage(error));
  } finally {
    loadingProducts.value = false;
  }
}
const onProductFilter = (event: { value: string }) => {
  window.clearTimeout(filterTimer);
  filterTimer = window.setTimeout(() => void loadProducts(event.value ?? ""), 300);
};
async function loadLocations() {
  try {
    locationOptions.value = await ordGet<any[]>("/WebGetManufacturingOrderLocations");
  } catch (error) {
    locationOptions.value = [];
    notify("error", "No se pudieron cargar las ubicaciones", ordMessage(error));
  }
}

function apply(data: ManufacturingOrder) {
  Object.assign(form, emptyOrder(), data);
}

async function openNew() {
  apply(emptyOrder());
  requestKey = newRequestKey();
  touched.value = false;
  tab.value = "data";
  productOptions.value = [];
  await loadLocations();
  dialogVisible.value = true;
}

interface DateSync { committedDate: string | null; differs: boolean; canSync: boolean; reason: string | null }
const dateSync = ref<DateSync | null>(null);
const syncing = ref(false);
const dayLabel = (iso: string | null | undefined) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "—");
/** Fecha de entrega del pedido frente a la fecha objetivo de la OF (solo se consulta; el cambio lo hace una persona con el botón). */
async function loadDateSync(id: number) {
  dateSync.value = null;
  try {
    dateSync.value = (await ordGet<{ targetSync?: DateSync }>(`/WebGetManufacturingOrderOrigin/${id}`)).targetSync ?? null;
  } catch {
    dateSync.value = null;
  }
}
async function syncTargetDate() {
  if (!form.pkid || syncing.value) return;
  syncing.value = true;
  try {
    await ordPost(`/WebSyncManufacturingOrderTargetDate/${form.pkid}`, {});
    notify("success", "Fecha objetivo actualizada", "La OF tiene ahora la fecha de entrega del pedido.");
    dialogVisible.value = false;
    void refresh();
  } catch (error) {
    notify("error", "No se pudo igualar la fecha", ordMessage(error));
  } finally {
    syncing.value = false;
  }
}

async function openEdit(id: number) {
  try {
    const data = await ordGet<ManufacturingOrder>(`/WebGetManufacturingOrder/${id}`);
    apply(data);
    touched.value = false;
    tab.value = "data";
    releaseState.value = null;
    releaseError.value = "";
    if (data.status === "CONFIRMED" && data.pkid) void loadRelease(data.pkid);
    if (data.pkid && (data.status === "DRAFT" || data.status === "CONFIRMED")) void loadDateSync(data.pkid);
    else dateSync.value = null;
    productOptions.value = [{ pkid: data.productId, label: `${data.productCode} · ${data.productDescription ?? ""}` }];
    await loadLocations();
    // El destino de una orden confirmada puede haber dejado de ser elegible: se muestra igualmente.
    if (data.locationId && !locationOptions.value.some((l) => l.pkid === data.locationId)) {
      locationOptions.value = [{ pkid: data.locationId, label: data.destination ?? "Destino" }, ...locationOptions.value];
    }
    dialogVisible.value = true;
  } catch (error) {
    notify("error", "No se pudo abrir la orden", ordMessage(error));
  }
}

/** Guarda el borrador y, si se pide, lo confirma. Se cierra el diálogo al terminar. */
async function save(andConfirm: boolean) {
  touched.value = true;
  const problem = orderFormError(form);
  if (problem) return notify("warn", "Revisa los datos", problem);
  if (saving.value || confirming.value) return;
  saving.value = !andConfirm;
  confirming.value = andConfirm;
  let draftId: number | null = form.pkid;
  try {
    const saved = await ordPost<ManufacturingOrder>("/WebSaveManufacturingOrder", {
      pkid: form.pkid, productId: form.productId, quantity: form.quantity === null ? null : String(form.quantity), targetDate: form.targetDate,
      priority: form.priority, locationId: form.locationId, notes: form.notes, requestKey: form.pkid ? undefined : requestKey,
    });
    draftId = saved.pkid;
    if (andConfirm && !(await reservationsOk(Number(saved.pkid)))) {
      notify("info", "Borrador guardado", `${saved.code}: sigue sin confirmar.`);
      dialogVisible.value = false;
      void refresh();
      return;
    }
    if (andConfirm) {
      const done = await confirmWithMaterial(Number(saved.pkid));
      if (!done) {
        // Vuelve a la ficha, que ya es la del borrador guardado: seguir editando no crea otro.
        form.pkid = saved.pkid;
        form.code = saved.code;
        notify("info", "Sigue en borrador", `${saved.code} está guardada y sin confirmar.`);
        void refresh();
        return;
      }
      const confirmed = done.order;
      notify("success", `Orden ${confirmed.code} confirmada`, `Lista ${confirmed.bomRevision} · Ruta ${confirmed.processCode} rev. ${confirmed.processRevision}`);
      if (done.review) {
        purchaseOrder.value = { pkid: Number(confirmed.pkid), code: String(confirmed.code) };
        purchaseVisible.value = true;
      }
    } else {
      notify("success", "Borrador guardado", saved.code);
    }
    dialogVisible.value = false;
    void refresh();
  } catch (error) {
    if (andConfirm && draftId) {
      // El borrador ya está guardado: se explica qué falta y la orden queda en la lista como borrador.
      dialogVisible.value = false;
      await explainConfirmFailure(draftId, error);
      void refresh();
    } else {
      notify("error", "No se pudo guardar la orden", ordMessage(error));
    }
  } finally {
    saving.value = false;
    confirming.value = false;
  }
}

// Antes de confirmar se mira si hay material. Con todo disponible no se pregunta nada; si falta algo decide la persona. El Back lo vuelve a mirar al confirmar y,
// si ha cambiado, no confirma y devuelve la situación nueva para decidir otra vez.
const materialVisible = ref(false);
const material = ref<MaterialPreview | null>(null);
const materialChanged = ref(false);
let materialResolver: ((choice: MaterialChoice) => void) | null = null;
const purchaseVisible = ref(false);
const purchaseOrder = ref<{ pkid: number; code: string } | null>(null);
function askMaterial(preview: MaterialPreview, changed: boolean): Promise<MaterialChoice> {
  material.value = preview;
  materialChanged.value = changed;
  materialVisible.value = true;
  return new Promise((resolve) => { materialResolver = resolve; });
}
function answerMaterial(choice: MaterialChoice) {
  materialVisible.value = false;
  const resolve = materialResolver;
  materialResolver = null;
  resolve?.(choice);
}
async function confirmWithMaterial(orderId: number): Promise<{ order: ManufacturingOrder; review: boolean } | null> {
  let preview: MaterialPreview | null = null;
  try {
    preview = await ordGet<MaterialPreview>(`/WebGetManufacturingOrderMaterialPreview/${orderId}`);
  } catch (error) {
    if (!(error instanceof HrApiError && error.status === 404)) throw error; // 404: el servidor aún no tiene esta comprobación
  }
  for (let changed = false; ; changed = true) {
    const choice = preview && needsDecision(preview) ? await askMaterial(preview, changed) : "confirm";
    if (choice === "back") return null;
    try {
      const order = await ordPost<ManufacturingOrder>(`/WebConfirmManufacturingOrder/${orderId}${preview ? `?materialToken=${preview.token}` : ""}`);
      return { order, review: choice === "review" };
    } catch (error) {
      const fresh = error instanceof HrApiError ? changedPreview(error.status, error.message) : null;
      if (!fresh) throw error;
      preview = fresh;
    }
  }
}

// Desde el tablero de taller: ?abrir=<id> abre la OF y ?nueva=1 el alta manual.
onMounted(() => {
  const open = Number(route.query.abrir);
  if (open > 0) void openEdit(open);
  else if (route.query.nueva) void openNew();
  void loadStatistics();
});

// ------------------------------------------------------------------------------------- menú de la tabla
// «Anular OF» solo se ofrece si el Back dice que ahora mismo se puede anular: se consulta al abrir el menú de una OF
// confirmada (una sola petición; mientras llega, la opción sale deshabilitada). El Back vuelve a comprobarlo al anular.
const cancelCheck = ref<{ pkid: number; state: "loading" | "ok" | "blocked" } | null>(null);
const openRowMenu = (event: Event, order: any) => {
  menuOrder.value = order;
  rowMenu.value?.toggle(event);
  if (order.status !== "CONFIRMED") { cancelCheck.value = null; return; }
  const pkid = order.pkid as number;
  cancelCheck.value = { pkid, state: "loading" };
  ordGet<OrderCancelImpact>(`WebGetManufacturingOrderCancelImpact/${pkid}`)
    .then((impact) => { if (cancelCheck.value?.pkid === pkid) cancelCheck.value = { pkid, state: impact.eligible ? "ok" : "blocked" }; })
    .catch(() => { if (cancelCheck.value?.pkid === pkid) cancelCheck.value = { pkid, state: "ok" }; }); // si falla la consulta, decide el Back al anular
};
const onRowSelect = (event: any) => {
  void openEdit(event.data.pkid);
  selected.value = null;
};

async function confirmFromList(order: any) {
  if (!(await reservationsOk(order.pkid))) return;
  try {
    const confirmed = await ordPost<ManufacturingOrder>(`/WebConfirmManufacturingOrder/${order.pkid}`);
    notify("success", `Orden ${confirmed.code} confirmada`, `Lista ${confirmed.bomRevision} · Ruta ${confirmed.processCode} rev. ${confirmed.processRevision}`);
  } catch (error) {
    await explainConfirmFailure(order.pkid, error);
  } finally {
    void refresh();
  }
}

// Permite revisar reservas anteriores si la comprobación al confirmar detecta incompatibilidades.
const resourceVisible = ref(false);
const resourceOrderId = ref<number | null>(null);
function openResourcePlan(orderId: number) {
  resourceOrderId.value = orderId;
  resourceVisible.value = true;
}
// Antes de confirmar se comprueba que las reservas del borrador sigan siendo válidas. Si alguna ya no cabe se avisa y la persona elige:
// confirmar igualmente (esa parte no se aplica), revisar las reservas o cancelar. Sin reservas, o si la consulta falla, no se interpone.
const reservationsVisible = ref(false);
const reservations = ref<ReservationCheck | null>(null);
let reservationsResolver: ((choice: "confirm" | "review" | "cancel") => void) | null = null;
async function reservationsOk(orderId: number): Promise<boolean> {
  let check: ReservationCheck;
  try {
    check = await ordGet<ReservationCheck>(`/WebGetManufacturingOrderResourcePlanCheck/${orderId}`);
  } catch {
    return true;
  }
  if (!check.failing) return true;
  reservations.value = check;
  reservationsVisible.value = true;
  const choice = await new Promise<"confirm" | "review" | "cancel">((resolve) => { reservationsResolver = resolve; });
  if (choice === "review") openResourcePlan(orderId);
  return choice === "confirm";
}
function answerReservations(choice: "confirm" | "review" | "cancel") {
  reservationsVisible.value = false;
  const resolve = reservationsResolver;
  reservationsResolver = null;
  resolve?.(choice);
}

// Si el rechazo se debe a los centros de trabajo de la ruta, se explica en un diálogo con enlace al formulario donde corregirlo.
const problemsVisible = ref(false);
const problems = ref<ConfirmProblems | null>(null);
const problemsChecking = ref(false);
let problemsOrderId: number | null = null;
// Cualquier otro motivo se queda en un diálogo hasta que se cierra, aunque haya además rutas por publicar.
const reasonVisible = ref(false);
const reason = ref<{ code: string; reason: string; drafts: number } | null>(null);
const reasonOrderId = ref<number | null>(null);
async function explainConfirmFailure(orderId: number, error: unknown) {
  const found = { code: "", reason: ordMessage(error), drafts: 0 };
  try {
    const info = await ordGet<ConfirmProblems>(`/WebGetManufacturingOrderConfirmProblems/${orderId}`);
    if (info.groups?.length) {
      problems.value = info;
      problemsOrderId = orderId;
      problemsVisible.value = true;
      return;
    }
    found.code = info.orderCode;
    // Sin fases que corregir, puede que lo que falte sea publicar alguna ruta: se ofrece revisarlas.
    found.drafts = (await ordGet<OrderDraftRoutes>(`/WebGetManufacturingOrderDraftRoutes/${orderId}`)).routes.length;
  } catch {
    /* sin detalle: se muestra el mensaje del servidor */
  }
  reason.value = found;
  reasonOrderId.value = orderId;
  reasonVisible.value = true;
}

const publishVisible = ref(false);
const publishOrderId = ref<number | null>(null);
function openPublish(orderId: number) {
  publishOrderId.value = orderId;
  publishVisible.value = true;
}
const onRoutesPublished = (count: number) => notify("success", count === 1 ? "1 ruta publicada" : `${count} rutas publicadas`, "Ya son las vigentes de sus procesos. La orden sigue en borrador hasta que la confirmes.");

/** Tras corregir una ruta se vuelve a preguntar qué queda. Si no queda nada se avisa: confirmar lo decide la persona. */
async function onProblemRouteFixed(result: RouteFixResult) {
  notify("success", `Proceso ${result.processCode} corregido`, result.status === "DRAFT" ? `El borrador ${result.revision} sigue sin publicar.` : `Revisión ${result.revision} publicada; la ${result.previousRevision} queda obsoleta.`);
  await recheckProblems(result.status === "DRAFT" ? 1 : 0);
}
async function onProblemRoutesFixed(result: BulkResult) {
  const drafts = result.routes.filter((r) => r.status === "DRAFT").length;
  notify("success", result.routes.length === 1 ? "1 proceso corregido" : `${result.routes.length} procesos corregidos`, drafts ? `${drafts} en borrador, sin publicar.` : "Revisiones nuevas publicadas.");
  await recheckProblems(drafts);
}
async function recheckProblems(drafts: number) {
  if (problemsOrderId == null) return;
  problemsChecking.value = true;
  try {
    const info = await ordGet<ConfirmProblems>(`/WebGetManufacturingOrderConfirmProblems/${problemsOrderId}`);
    problems.value = info;
    if (!info.groups?.length) {
      problemsVisible.value = false;
      notify("success", `${info.orderCode} ya no tiene fases sin centro`, drafts ? "Antes de confirmarla, publica las rutas en borrador desde su menú «…»." : "Puedes volver a confirmarla.");
    }
  } catch (error) {
    notify("error", "La corrección está guardada, pero no se pudo actualizar la lista", ordMessage(error));
  } finally {
    problemsChecking.value = false;
  }
}

const refreshing = ref(false);

/** Vuelve a congelar la OF con la ruta y la lista vigentes ahora; el servidor la rechaza si ya hay trabajo hecho o hijas. */
function askRefresh(order: { pkid: number; code: string }, closeDialog = false) {
  confirmService.require({
    header: "Actualizar a la revisión vigente",
    message: `Se volverán a copiar a ${order.code} la ruta y la lista de materiales vigentes ahora (con sus tiempos). Solo es posible si ninguna fase ha empezado y no hay OF hijas. ¿Continuar?`,
    icon: "pi pi-refresh",
    acceptLabel: "Actualizar",
    rejectLabel: "Cancelar",
    accept: async () => {
      refreshing.value = true;
      try {
        const updated = await ordPost<ManufacturingOrder>(`/WebRefreshManufacturingOrder/${order.pkid}`);
        notify("success", `Orden ${updated.code} actualizada`, `Lista ${updated.bomRevision} · Ruta ${updated.processCode} rev. ${updated.processRevision}`);
        if (closeDialog) dialogVisible.value = false;
      } catch (error) {
        notify("error", "No se pudo actualizar la orden", ordMessage(error));
      } finally {
        refreshing.value = false;
        void refresh();
      }
    },
  });
}

const duplicating = ref(false);

/** Crea un borrador nuevo con los datos de la OF y lo abre, para confirmarlo con la ruta y la lista vigentes. */
function askDuplicate(order: { pkid: number; code: string }, closeDialog = false) {
  confirmService.require({
    header: "Duplicar con la ruta vigente",
    message: `Se creará un borrador nuevo con el mismo artículo, cantidad, destino y prioridad que ${order.code}. Al confirmarlo congelará la ruta y la lista vigentes. ¿Continuar?`,
    icon: "pi pi-copy",
    acceptLabel: "Duplicar",
    rejectLabel: "Cancelar",
    accept: async () => {
      duplicating.value = true;
      try {
        const copy = await ordPost<ManufacturingOrder>(`/WebDuplicateManufacturingOrder/${order.pkid}`, { requestKey: newRequestKey() });
        notify("success", `Borrador ${copy.code} creado`, `Duplicado de ${order.code}`);
        if (closeDialog) dialogVisible.value = false;
        void refresh();
        if (copy.pkid) await openEdit(copy.pkid);
      } catch (error) {
        notify("error", "No se pudo duplicar la orden", ordMessage(error));
      } finally {
        duplicating.value = false;
      }
    },
  });
}

function askDelete(order: any) {
  confirmService.require({
    header: "Borrar borrador",
    message: `¿Borrar el borrador ${order.code}? No se puede deshacer.`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Borrar",
    rejectLabel: "Cancelar",
    accept: async () => {
      try {
        await ordPost(`/WebDeleteManufacturingOrder/${order.pkid}`);
        notify("success", "Borrador borrado", order.code);
      } catch (error) {
        notify("error", "No se pudo borrar", ordMessage(error));
      } finally {
        void refresh();
      }
    },
  });
}

const rowMenuItems = computed(() => {
  const order = menuOrder.value;
  if (!order) return [];
  const draft = order.status === "DRAFT";
  const confirmed = order.status === "CONFIRMED";
  const busy = !!releaseActing.value;
  return [
    { label: draft ? "Editar borrador" : "Ver orden", icon: draft ? "pi pi-pencil" : "pi pi-eye", command: () => openEdit(order.pkid) },
    { label: "Confirmar orden", icon: "pi pi-check", disabled: !draft, command: () => confirmFromList(order) },
    { label: "Publicar rutas en borrador", icon: "pi pi-sitemap", disabled: !draft, command: () => openPublish(order.pkid) },
    { label: "Borrar borrador", icon: "pi pi-trash", disabled: !draft, command: () => askDelete(order) },
    { separator: true },
    { label: "Reservar lo disponible", icon: "pi pi-bookmark", disabled: !confirmed || !canManageRelease.value || busy, command: () => runRelease("reserve", order.pkid) },
    { label: "Liberar al taller", icon: "pi pi-send", disabled: !confirmed || !canManageRelease.value || busy, command: () => runRelease("release", order.pkid) },
    ...(confirmed ? [{ label: "Abrir en el Planificador", icon: "pi pi-calendar", command: () => openPlanner(order.pkid) }] : []),
    { label: "Ver cobertura de materiales", icon: "pi pi-chart-bar", disabled: !confirmed, command: () => openCoverage(order.pkid, order.code) },
    { label: "Actualizar a la revisión vigente", icon: "pi pi-refresh", disabled: !confirmed, command: () => askRefresh(order) },
    { separator: true },
    { label: "Duplicar con la ruta vigente", icon: "pi pi-copy", disabled: draft || order.origin === "COMPONENT", command: () => askDuplicate(order) },
    { label: cancelCheck.value?.pkid === order.pkid && cancelCheck.value?.state === "blocked" ? "Anular OF (no disponible)" : "Anular OF", icon: "pi pi-ban", disabled: !confirmed || (cancelCheck.value?.pkid === order.pkid && cancelCheck.value?.state !== "ok"), command: () => openCancel({ pkid: order.pkid, code: order.code }) },
  ];
});

const securityStore = useSecurityStore();
const canManageRelease = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));
const releaseState = ref<ReleaseState | null>(null);
const releaseLoading = ref(false);
const releaseError = ref("");
const releaseActing = ref<"" | "reserve" | "release">("");
const releaseStageMeta = computed(() => (releaseState.value ? RELEASE_STAGE_META[releaseStage(releaseState.value)] : null));
const releaseLost = computed(() => (releaseState.value ? lostReservation(releaseState.value) : null));

async function loadRelease(orderId: number) {
  releaseLoading.value = true;
  releaseError.value = "";
  try {
    releaseState.value = await ordGet<ReleaseState>(`/WebGetManufacturingOrderRelease/${orderId}`);
  } catch (error) {
    releaseState.value = null;
    releaseError.value = ordMessage(error, "No se pudo consultar la reserva de material.");
  } finally {
    releaseLoading.value = false;
  }
}

/** Reservar lo disponible o liberar al taller. El Back decide y devuelve qué falta si no alcanza; aquí solo se muestra. */
async function runRelease(kind: "reserve" | "release", orderId: number) {
  if (releaseActing.value) return;
  releaseActing.value = kind;
  const isOpen = dialogVisible.value && form.pkid === orderId;
  try {
    const path = kind === "reserve" ? "WebReserveManufacturingOrder" : "WebReleaseManufacturingOrder";
    const result = await ordPost<ReleaseState & { message?: string }>(`/${path}/${orderId}`);
    if (isOpen) { releaseState.value = result; releaseError.value = ""; }
    toast.add({ severity: "success", summary: kind === "reserve" ? "Material reservado" : "OF liberada", detail: result.message, life: companyStore.companyInfo.toastDuration ?? 3000 });
  } catch (error) {
    toast.add({ severity: "warn", summary: kind === "reserve" ? "No se pudo reservar" : "No se puede liberar", detail: ordMessage(error), life: 15000 });
    if (isOpen) await loadRelease(orderId);
  } finally {
    releaseActing.value = "";
    void refresh();
  }
}

const serialLabelVisible = ref(false);
const coverageVisible = ref(false);
const traceVisible = ref(false);
const timingVisible = ref(false);
// Desde el calendario: ?cuandoPedir=1 abre directamente «Cuándo pedir el material».
if (route.query.cuandoPedir) timingVisible.value = true;
const coverageOrder = ref<{ pkid: number; code: string } | null>(null);
function openCoverage(pkid: number, code: string) {
  coverageOrder.value = { pkid, code };
  coverageVisible.value = true;
}

// Anulación de OF (Entrega 1): la vista previa de impacto y el motivo los pide Dlg_AnularOF; aquí solo se abre y se
// refresca la lista/ficha cuando confirma.
// Anular varias. Lo marcado se conserva al cambiar de página o de filtro; «todas las del filtro» vale solo mientras el filtro no cambie.
const canBulkCancel = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS) && securityStore.hasPermission(PERM.MANUFACTURING_BULK_CANCEL));
const fromSequencer = !!route.query.anular;
const picked = ref(new Set<number>());
const allOfFilter = ref<OrderFilter | null>(null);
const pageRows = ref<number[]>([]);
const totalRows = ref(0);
const currentFilter = (): OrderFilter => JSON.parse(JSON.stringify({ ...tableParams.value, query: table.value?.searchQuery?.trim() || undefined }));
// Al buscar un texto, el Back enseña una lista y no el árbol.
const isTree = ref(true);
const pickedCount = computed(() => (allOfFilter.value ? totalRows.value : picked.value.size));
const hiddenPicks = computed(() => [...picked.value].filter((id) => !pageRows.value.includes(id)).length);
const pageState = computed(() => {
  const marked = pageRows.value.filter((id) => picked.value.has(id)).length;
  return allOfFilter.value || (marked && marked === pageRows.value.length) ? "all" : marked ? "some" : "none";
});
const allText = computed(() => (isTree.value ? `Todas las del filtro: ${count(totalRows.value, "orden principal", "órdenes principales")} y sus hijas` : `Todas las del filtro: ${count(totalRows.value, "orden", "órdenes")}`));
function onRows(rows: any[], total: number) {
  pageRows.value = (rows ?? []).map((r) => r.pkid);
  totalRows.value = total ?? 0;
  const filter = currentFilter();
  isTree.value = filter.tree === "true" && !filter.query;
  if (allOfFilter.value && JSON.stringify(allOfFilter.value) !== JSON.stringify(filter)) {
    allOfFilter.value = null;
    notify("info", "Selección quitada", "Has cambiado el filtro. Vuelve a seleccionar todas si las quieres.");
  }
}
function togglePick(id: number) {
  if (!picked.value.delete(id)) picked.value.add(id);
}
function togglePage() {
  const all = pageState.value === "all";
  pageRows.value.forEach((id) => (all ? picked.value.delete(id) : picked.value.add(id)));
}
function pickAll() {
  picked.value = new Set();
  allOfFilter.value = currentFilter();
}
function clearPicks() {
  picked.value = new Set();
  allOfFilter.value = null;
}
const bulkVisible = ref(false);
const bulkScope = ref<CancelScope | null>(null);
function openBulk() {
  bulkScope.value = allOfFilter.value
    ? { filter: allOfFilter.value, text: isTree.value ? `todas las del filtro: ${count(totalRows.value, "orden principal", "órdenes principales")} y sus hijas` : `todas las del filtro (${totalRows.value})` }
    : { ids: [...picked.value], text: count(picked.value.size, "orden", "órdenes") };
  bulkVisible.value = true;
}
function onBulkCancelled() {
  clearPicks();
  void refresh();
}
const originPop = ref<InstanceType<typeof PopOrigenOF> | null>(null);
const cancelVisible = ref(false);
const cancelOrder = ref<{ pkid: number; code: string } | null>(null);
function openCancel(order: { pkid: number; code: string }) {
  cancelOrder.value = order;
  cancelVisible.value = true;
}
function onCancelled(cancelled: ManufacturingOrder) {
  if (form.pkid === cancelled.pkid) {
    form.status = cancelled.status;
    form.cancelledAt = cancelled.cancelledAt;
    form.cancelledBy = cancelled.cancelledBy;
    form.cancelReason = cancelled.cancelReason;
  }
  void refresh();
}
function openPlanner(pkid: number) {
  router.push({ name: "FabricacionTablero", query: { tab: "planning", orderId: String(pkid) } });
}
const outputSerialList = (value?: string | null): string[] =>
  (value ?? "").split(",").map((c) => c.trim()).filter(Boolean);
</script>

<style scoped>
.release-head { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; margin-bottom: .75rem; }
.release-missing { color: var(--p-red-600, #dc2626); }
.order-page { width: 100%; padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg, #f7faf1 0%, #fff 32%); }
.page-toolbar { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dfe8c8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.toolbar-title { display: flex; align-items: center; gap: 15px; }
.toolbar-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #e8a25c, #c96a1e); box-shadow: 0 7px 16px rgba(201, 106, 30, 0.22); }
.breadcrumb { color: #7d9e0b; font-size: 0.76rem; font-weight: 750; }
.toolbar-title h1 { margin: 2px 0 0; font-size: 1.45rem; }
.toolbar-title p { margin: 3px 0 0; color: #778192; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 7px; }
.data-panel { overflow: hidden; margin-top: 16px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.maintenance-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; background: #fff; }
.workspace-heading { display: flex; flex-direction: column; gap: 3px; }
.workspace-heading span { color: #344054; font-size: 1rem; font-weight: 800; }
.workspace-heading small { color: #8a93a2; font-size: 0.82rem; }
.maintenance-toolbar :deep(.new-document) { border-color: #9cc10a; background: #9cc10a; color: #253000; }
.table-shell { height: 650px; }
.order-filter { width: 180px; }
.order-dates { width: 215px; }
.pick-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem 1.5rem; padding: 0.7rem 1.05rem; border-bottom: 1px solid var(--p-content-border-color); background: var(--p-primary-50); }
.pick-bar small { display: block; margin-top: 0.1rem; color: var(--p-text-muted-color); }
.pick-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 0.35rem; }
.tree-cell { display: inline-flex; align-items: center; gap: 6px; }
.tree-branch { color: #9cc10a; font-size: 0.85rem; }
.code-pill.is-child { color: #4b5563; background: #eef2f6; }
.code-pill { display: inline-flex; padding: 4px 8px; border-radius: 6px; color: #315f7d; background: #e8f5fb; font-size: 0.78rem; font-weight: 800; }
.status-tag { display: inline-flex; padding: 4px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 750; }
.is-confirmed { color: #22774a; background: #dcf7e7; }
.is-draft { color: #8a5a14; background: #fdf0d9; }
.is-finished { color: #2758a5; background: #e6effc; }
.is-cancelled { color: #8a93a2; background: #eef0f3; text-decoration: line-through; }
.row-actions { display: flex; gap: 2px; }
.muted { color: #8a93a2; }
.order-stats-card { margin-top: 16px; background: #fff; border: 1px solid #dde4d1; border-radius: 14px; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); overflow: hidden; }
.stats-header { display: flex; align-items: center; justify-content: space-between; padding: 13px 17px; border-bottom: 1px solid #e8ecf0; }
.stats-header h6 { margin: 0 0 0.2rem; color: #344054; font-size: 0.98rem; }
.stats-header h6 i { margin-right: 0.45rem; color: #c96a1e; }
.stats-header span { color: #8a93a2; font-size: 0.82rem; }
.stats-controls { display: flex; align-items: center; gap: 0.4rem; }
.statistics-year { width: 105px; }
.stats-body { padding: 14px 17px 18px; }
.stats-loading { min-height: 160px; display: flex; align-items: center; justify-content: center; gap: 0.55rem; color: #687386; }
.kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.7rem; }
.kpi-card { display: flex; align-items: center; gap: 0.7rem; min-width: 0; padding: 0.8rem; border: 1px solid #dde4d1; border-radius: 9px; background: #fbfdf7; }
.kpi-icon { display: grid; place-items: center; width: 35px; height: 35px; flex: 0 0 35px; border-radius: 9px; }
.kpi-icon.total { background: #fdf0e3; color: #c96a1e; }
.kpi-icon.draft { background: #fdf0d9; color: #8a5a14; }
.kpi-icon.progress { background: #f0f6ff; color: #2758a5; }
.kpi-icon.done { background: #dcf7e7; color: #22774a; }
.kpi-icon.child { background: #f1f6e0; color: #6f9c1f; }
.origin-btn { border-color: #9cc10a; color: #4d6600; background: #f6faea; font-weight: 650; box-shadow: 0 1px 3px rgba(100, 133, 6, 0.18); }
.origin-btn:hover { border-color: #7d9e0b; color: #253000; background: #eaf3cc; }
.origin-btn :deep(.p-button-icon) { color: #7d9e0b; }
.kpi-card small, .kpi-card strong, .kpi-card em { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kpi-card small { color: #8a93a2; font-size: 0.72rem; }
.kpi-card strong { margin: 0.12rem 0; color: #26312a; font-size: 1.15rem; }
.kpi-card em { color: #8a93a2; font-size: 0.68rem; font-style: normal; }
.charts-grid { display: grid; grid-template-columns: 1.7fr 1fr; gap: 0.8rem; margin-top: 0.8rem; }
.chart-card, .ranking-card { padding: 0.9rem; border: 1px solid #dde4d1; border-radius: 9px; background: #fff; }
.chart-card h6, .ranking-card h6 { margin: 0 0 0.65rem; color: #465143; }
.chart-box, .chart-box.donut { height: 240px; }
.quality-strip { display: grid; grid-template-columns: repeat(2, 1fr); margin-top: 0.8rem; border: 1px solid #cbdafd; border-left: 4px solid #2758a5; border-radius: 8px; background: #f0f6ff; }
.quality-strip div { padding: 0.75rem 0.85rem; border-right: 1px solid #dbe6fb; }
.quality-strip div:last-child { border-right: 0; }
.quality-strip small, .quality-strip b { display: block; }
.quality-strip small { color: #5b6b86; font-size: 0.74rem; }
.quality-strip b { margin-top: 0.1rem; color: #2758a5; font-size: 1.1rem; }
.rankings-grid { display: grid; grid-template-columns: 1fr; gap: 0.8rem; margin-top: 0.8rem; }
.empty-ranking { padding: 1rem; color: #8a93a2; text-align: center; }
.ranking-row { display: flex; align-items: center; gap: 0.6rem; padding: 0.5rem 0; border-top: 1px solid #eef1ea; }
.ranking-row:first-of-type { border-top: 0; }
.ranking-position { display: grid; place-items: center; width: 24px; height: 24px; flex: 0 0 24px; border-radius: 999px; background: #f1f6e0; color: #6f9c1f; font-size: 0.75rem; font-weight: 800; }
.ranking-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.ranking-main b { color: #26312a; font-size: 0.86rem; }
.ranking-main small { color: #8a93a2; font-size: 0.75rem; }
@media (max-width: 680px) { .page-toolbar { align-items: flex-start; flex-direction: column; } .order-filter { width: 100%; } .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .charts-grid { grid-template-columns: 1fr; } }
</style>

<!-- Estilos del diálogo: va fuera de la tabla (teleport), así que no puede ser "scoped". -->
<style>
.kiwik-dialog .dialog-intro { display: flex; align-items: flex-start; gap: 10px; margin: 6px 0 18px; padding: 11px 13px; border: 1px solid #cbdafd; border-radius: 9px; color: #2758a5; background: #f0f6ff; }
.kiwik-dialog .dialog-intro.is-ok { border-color: #c9e8d4; color: #22774a; background: #effaf3; }
.kiwik-dialog .dialog-intro.is-cancelled-intro { border-color: #d6d9de; color: #5a6472; background: #f3f4f6; }
.kiwik-dialog .dialog-intro p { margin: 0; font-size: 0.82rem; }
.kiwik-dialog .order-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem 1rem; padding-top: 0.4rem; }
.kiwik-dialog .order-form.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.kiwik-dialog .of-summary { display: flex; align-items: center; justify-content: space-between; gap: 1.5rem; flex-wrap: wrap; margin-bottom: 0.9rem; padding: 0.8rem 1rem; border: 1px solid #e3e8d3; border-left: 4px solid #9cc10a; border-radius: 10px; background: #f8fbee; }
.kiwik-dialog .of-summary-main { display: flex; align-items: center; gap: 0.8rem; min-width: 0; }
.kiwik-dialog .of-summary-product { display: flex; flex-direction: column; min-width: 0; }
.kiwik-dialog .of-summary-product strong { font-size: 1.05rem; }
.kiwik-dialog .of-summary-facts { display: flex; gap: 2rem; margin: 0; flex-wrap: wrap; }
.kiwik-dialog .of-summary-facts dt { font-size: 0.72rem; color: #8a93a2; }
.kiwik-dialog .of-summary-facts dd { margin: 0; font-weight: 600; }
.kiwik-dialog .of-tabs { display: flex; flex-direction: column; }
.of-order-dialog.kiwik-dialog .p-dialog-content { display: block !important; height: auto !important; min-height: 0 !important; overflow-y: auto !important; flex: 1 1 auto !important; }
.of-order-dialog.kiwik-dialog { max-height: 92vh; }
.kiwik-dialog .of-tabs :deep(.p-tabpanels) { padding: 1rem 0.25rem 0.5rem; overflow: visible; }
.kiwik-dialog .of-tabs :deep(.p-tab) { gap: 0.45rem; }
.kiwik-dialog .of-tabs :deep(th.text-right .p-datatable-column-header-content) { justify-content: flex-end; text-align: right; }
.kiwik-dialog .of-note { margin-bottom: 0.9rem; }
.kiwik-dialog .of-fieldset { margin-bottom: 0.9rem; }
.kiwik-dialog .of-fieldset :deep(.p-fieldset-legend) { font-size: 0.85rem; font-weight: 600; }
.kiwik-dialog .order-form .wide-field { grid-column: 1 / -1; }
.kiwik-dialog .muted { color: #8a93a2; font-size: 0.8rem; }
.kiwik-dialog .empty-note { padding: 1rem; color: #8a93a2; text-align: center; }
.kiwik-dialog .dialog-footer { width: 100%; }
.kiwik-dialog .dialog-footer > div:last-child { display: flex; justify-content: flex-end; gap: 8px; }
.kiwik-dialog .kiwik-separator { height: 1.5px; margin: 4px 0 12px; background: #9cc10a; }
@media (max-width: 700px) { .kiwik-dialog .order-form, .kiwik-dialog .order-form.three { grid-template-columns: 1fr; } }
</style>
