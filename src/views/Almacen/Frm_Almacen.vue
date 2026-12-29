<template>
  <main class="warehouse-page">
    <Toast />
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-warehouse"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Almacén</span>
          <h1>Gestión de almacén</h1>
          <p>
            Existencias, ubicaciones, reservas y trazabilidad desde un único
            libro de movimientos.
          </p>
        </div>
      </div>
      <Button
        label="Inicio"
        icon="pi pi-home"
        text
        severity="secondary"
        @click="router.push({ name: 'Dashboard' })"
      />
    </header>

    <section v-if="canConsult" class="kpi-row">
      <article v-for="item in kpis" :key="item.label" class="kpi-card">
        <span class="kpi-icon" :class="item.css"
          ><i :class="item.icon"></i></span
        ><span
          ><strong>{{ item.value == null ? "—" : fmt(item.value) }}</strong
          ><b>{{ item.label }}</b
          ><small>{{ item.detail }}</small></span
        >
      </article>
    </section>

    <PnSinConsulta v-if="ready && !canConsult && !tabs.length" what="existencias, movimientos ni reservas" />
    <Tabs v-if="tabs.length" v-model:value="activeTab" class="warehouse-tabs">
      <TabList>
        <Tab v-for="tab in tabs" :key="tab.value" :value="tab.value"><i :class="tab.icon"></i> {{ tab.label }}</Tab>
      </TabList>
      <TabPanels>
        <TabPanel v-if="shows('stock')" value="stock">
          <section class="panel-intro">
            <div>
              <h2>Existencias por ubicación</h2>
              <p>
                La barra muestra lo disponible (verde) y lo reservado (ámbar) de
                cada ubicación; pulsa una cantidad para ver el desglose con el
                total de la pieza. En productos con serie, «por conciliar» es la
                existencia histórica sin número de serie; no se ofrece como
                serie seleccionable hasta regularizarla.
              </p>
            </div>
            <Button
              v-if="canReconcile"
              label="Conciliación de stock y series"
              icon="pi pi-check-square"
              outlined
              @click="openReconciliation()"
            />
          </section>
          <GenericDataTable
            v-if="canConsult"
            ref="stockTable"
            class="warehouse-data-table warehouse-stock-table"
            endpoint="WebGetWarehouseStock"
            dataKey="stockKey"
            :requestConfig="auth.portalRequestConfig"
            :params="{ warehouseId: warehouseFilter || undefined }"
            :showPaginator="true"
            :filterable="true"
            :showActions="true"
            :pageSize="25"
            :pageSizeOptions="[25, 50, 100]"
            @load-error="loadError('existencias', $event)"
          >
            <template #panelOptions>
              <Select
                v-model="warehouseFilter"
                :options="warehouseFilterOptions"
                optionLabel="label"
                optionValue="value"
                placeholder="Todos los almacenes"
                class="warehouse-filter"
                @change="stockTable?.refresh(false)"
              />
            </template>
            <template #headerActions>
              <Button
                icon="pi pi-refresh"
                text
                rounded
                title="Refrescar"
                @click="stockTable?.refresh(false)"
              />
              <Button
                icon="pi pi-ellipsis-v"
                text
                rounded
                title="Más acciones"
                @click="openTableMenu($event, stockTable)"
              />
            </template>
            <Column
              field="productCode"
              header="Producto"
              sortable
              style="width: 190px; min-width: 190px"
              ><template #body="{ data }"
                ><strong class="prod-code">{{ data.productCode }}</strong
                ><i
                  v-if="data.reviewIssue"
                  class="pi pi-exclamation-triangle review-flag"
                  :title="`Revisar: ${data.reviewIssue} Hay datos históricos que no se han modificado.`"
                ></i></template
              ></Column
            >
            <Column
              field="productDescription"
              header="Descripción"
              sortable
              style="min-width: 260px"
            />
            <Column
              field="warehouseName"
              header="Almacén"
              style="min-width: 150px"
            />
            <Column field="locationCode" header="Ubicación" style="width: 135px"
              ><template #body="{ data }"
                ><span class="code-pill">{{
                  data.locationCode
                }}</span></template
              ></Column
            >
            <Column field="lotCode" header="Lote" style="width: 130px"
              ><template #body="{ data }">{{
                data.lotCode || "—"
              }}</template></Column
            >
            <Column
              field="available"
              header="Existencias"
              style="min-width: 290px"
              ><template #body="{ data }"
                ><button
                  type="button"
                  class="stock-meter"
                  :title="'Ver desglose de ' + data.productCode"
                  @click="toggleStockPopover($event, data)"
                >
                  <span class="stock-meter-head">
                    <strong
                      class="stock-available"
                      :class="data.laboratory ? '' : stockLevelClass(data)"
                      >{{ qty(data.laboratory ? data.physical : usable(data)) }}</strong
                    >
                    <span class="stock-meter-text"
                      >{{ data.laboratory ? "fuera del almacén" : `disponibles de ${qty(data.physical)}` }}</span
                    >
                    <Tag
                      v-if="data.laboratory"
                      class="stock-reserved-tag"
                      severity="info"
                      rounded
                      icon="pi pi-truck"
                      value="En laboratorio"
                    />
                    <Tag
                      v-if="Number(data.reserved) > 0"
                      class="stock-reserved-tag"
                      severity="warn"
                      rounded
                      :value="`${qty(data.reserved)} reservado`"
                    />
                    <Tag
                      v-if="Number(data.retained) > 0"
                      class="stock-reserved-tag"
                      severity="danger"
                      rounded
                      icon="pi pi-lock"
                      :value="`${qty(data.retained)} retenido`"
                    />
                    <Tag
                      v-if="Number(data.physical) <= 0"
                      severity="danger"
                      rounded
                      value="Sin stock"
                    />
                    <i class="pi pi-chevron-down stock-meter-more"></i>
                  </span>
                  <span class="stock-bar">
                    <span
                      class="stock-bar-available"
                      :style="{ width: stockPercent(data).available + '%' }"
                    ></span
                    ><span
                      class="stock-bar-reserved"
                      :style="{ width: stockPercent(data).reserved + '%' }"
                    ></span>
                  </span> </button></template
            ></Column>
            <Column header="Total de la pieza" style="width: 175px"
              ><template #body="{ data }"
                ><button
                  v-if="data.totalPhysical != null"
                  type="button"
                  class="stock-total"
                  title="Total de la pieza en todas las ubicaciones"
                  @click="toggleStockPopover($event, data)"
                >
                  <strong>{{ qty(data.totalPhysical) }}</strong>
                  <small
                    >{{ qty(Math.max(0, Number(data.totalAvailable) - Number(data.retainedTotal || 0))) }} disp.
                    <template v-if="Number(data.totalReserved) > 0"
                      >· {{ qty(data.totalReserved) }} res.</template
                    >
                    <template v-if="Number(data.laboratoryTotal) > 0"
                      >· {{ qty(data.laboratoryTotal) }} en lab.</template
                    ></small
                  >
                </button>
                <span v-else>—</span></template
              ></Column
            >
            <Column header="Series" style="width: 190px"
              ><template #body="{ data }"
                ><div v-if="data.serialTracking" class="stock-serials">
                  <Tag
                    :severity="
                      Number(data.serializedPhysical) > 0 ? 'info' : 'secondary'
                    "
                    rounded
                    icon="pi pi-qrcode"
                    :value="`${qty(data.serializedPhysical)} con serie`"
                    title="Números de serie identificados en esta ubicación"
                  />
                  <Button
                    v-if="data.pendingReconciliation && canReconcile"
                    class="reconciliation-link"
                    :label="`${qty(data.pendingPhysical)} por conciliar`"
                    icon="pi pi-exclamation-triangle"
                    severity="warn"
                    size="small"
                    text
                    :title="`Existencia sin número de serie en esta ubicación: ${qty(
                      data.pendingPhysical,
                    )}. Abrir conciliación.`"
                    @click="openReconciliation(data)"
                  />
                  <Tag
                    v-else-if="data.pendingReconciliation"
                    severity="warn"
                    rounded
                    :value="`${qty(data.pendingPhysical)} por conciliar`"
                  />
                </div>
                <span v-else class="muted-dash">—</span></template
              ></Column
            >
          </GenericDataTable>
          <PnSinConsulta v-else what="existencias" />
          <Popover ref="stockPopover" class="stock-popover">
            <div v-if="stockPopoverRow" class="stock-pop">
              <header class="stock-pop-head">
                <div>
                  <strong>{{ stockPopoverRow.productCode }}</strong>
                  <small>{{ stockPopoverRow.productDescription }}</small>
                </div>
                <span class="code-pill">{{ stockPopoverRow.locationCode }}</span>
              </header>
              <p v-if="stockPopoverRow.laboratory" class="stock-pop-lab"><i class="pi pi-truck" aria-hidden="true"></i><span><b>En laboratorio{{ stockPopoverRow.laboratoryName ? `: ${stockPopoverRow.laboratoryName}` : "" }}</b> No se puede reservar, consumir ni entregar hasta que Calidad registre su vuelta.</span></p>
              <p class="stock-pop-where">
                {{ stockPopoverRow.warehouseName }}
                <template v-if="stockPopoverRow.lotCode">
                  · Lote {{ stockPopoverRow.lotCode }}</template
                >
              </p>
              <table class="stock-pop-table">
                <thead>
                  <tr>
                    <th></th>
                    <th>Esta ubicación</th>
                    <th>Total pieza</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><i class="pi pi-box"></i> Físico</td>
                    <td>{{ qty(stockPopoverRow.physical) }}</td>
                    <td>{{ popTotal(stockPopoverRow.totalPhysical) }}</td>
                  </tr>
                  <tr>
                    <td><i class="pi pi-lock"></i> Reservado</td>
                    <td :class="{ 'is-warn': Number(stockPopoverRow.reserved) > 0 }">
                      {{ qty(stockPopoverRow.reserved) }}
                    </td>
                    <td>{{ popTotal(stockPopoverRow.totalReserved) }}</td>
                  </tr>
                  <tr v-if="Number(stockPopoverRow.reserved) > 0" class="stock-pop-reservations">
                    <td colspan="3">
                      <div v-if="stockReservationsLoading" class="res-loading"><i class="pi pi-spin pi-spinner"></i> Buscando a qué está reservado…</div>
                      <ul v-else-if="groupedReservations.length" class="res-list">
                        <li v-for="g in groupedReservations" :key="g.key">
                          <span class="res-qty">{{ qty(g.quantity) }}</span>
                          <span class="res-body">
                            <strong>{{ g.title }}</strong>
                            <small v-if="g.customer">{{ g.customer }}</small>
                            <span v-if="g.serials.length" class="res-series" :title="g.serials.join(', ')">
                              <em v-for="s in g.serials.slice(0, 3)" :key="s">{{ s }}</em>
                              <em v-if="g.serials.length > 3" class="res-more">+{{ g.serials.length - 3 }} más</em>
                            </span>
                          </span>
                        </li>
                      </ul>
                      <div v-else class="res-loading">Reserva sin pedido asociado.</div>
                    </td>
                  </tr>
                  <tr v-if="Number(stockPopoverRow.laboratoryTotal) > 0">
                    <td><i class="pi pi-truck"></i> En laboratorio</td>
                    <td>{{ qty(stockPopoverRow.laboratory ? stockPopoverRow.physical : 0) }}</td>
                    <td>{{ popTotal(stockPopoverRow.laboratoryTotal) }}</td>
                  </tr>
                  <tr v-if="Number(stockPopoverRow.retainedTotal) > 0">
                    <td><i class="pi pi-verified"></i> Retenido por Calidad</td>
                    <td :class="{ 'is-warn': Number(stockPopoverRow.retained) > 0 }">
                      {{ qty(stockPopoverRow.retained || 0) }}
                    </td>
                    <td>{{ popTotal(stockPopoverRow.retainedTotal) }}</td>
                  </tr>
                  <tr v-if="Number(stockPopoverRow.retained) > 0" class="stock-pop-reservations">
                    <td colspan="3">
                      <div class="res-loading">{{ sentence(stockPopoverRow.retainedReason) }}. {{ retainedStep(stockPopoverRow.retainedFrom) }}</div>
                    </td>
                  </tr>
                  <tr class="is-strong">
                    <td><i class="pi pi-check-circle"></i> Disponible</td>
                    <td :class="stockLevelClass(stockPopoverRow)">
                      {{ qty(usable(stockPopoverRow)) }}
                    </td>
                    <td>{{ popTotal(stockPopoverRow.totalAvailable == null ? null : Math.max(0, Number(stockPopoverRow.totalAvailable) - Number(stockPopoverRow.retainedTotal || 0))) }}</td>
                  </tr>
                  <template v-if="stockPopoverRow.serialTracking">
                    <tr>
                      <td><i class="pi pi-qrcode"></i> Con número de serie</td>
                      <td>{{ qty(stockPopoverRow.serializedPhysical) }}</td>
                      <td>{{ popTotal(stockPopoverRow.totalSerializedPhysical) }}</td>
                    </tr>
                    <tr :class="{ 'is-warn-row': stockPopoverRow.pendingReconciliation }">
                      <td><i class="pi pi-exclamation-triangle"></i> Pendiente de conciliar</td>
                      <td>{{ qty(stockPopoverRow.pendingPhysical) }}</td>
                      <td>{{ popTotal(stockPopoverRow.totalPendingPhysical) }}</td>
                    </tr>
                  </template>
                </tbody>
              </table>
              <footer v-if="stockPopoverRow.pendingReconciliation && canReconcile" class="stock-pop-foot">
                <Button
                  label="Abrir conciliación"
                  icon="pi pi-check-square"
                  size="small"
                  outlined
                  @click="openReconciliation(stockPopoverRow); stockPopover?.hide()"
                />
              </footer>
            </div>
          </Popover>
        </TabPanel>

        <TabPanel v-if="shows('serials')" value="serials">
          <section class="panel-intro">
            <div>
              <h2>Gestión de números de serie generados</h2>
              <p>
                El estado se calcula para cada serie según sus movimientos y
                reservas activas, nunca por el saldo total del artículo.
              </p>
            </div>
          </section>
          <GenericDataTable
            v-if="canConsult"
            ref="serialTable"
            class="warehouse-data-table"
            endpoint="WebGetWarehouseSerials"
            dataKey="pkid"
            selectionMode="multiple"
            v-model:selection="serialSelection"
            :requestConfig="auth.portalRequestConfig"
            :showPaginator="true"
            :filterable="true"
            :showActions="true"
            :pageSize="25"
            :pageSizeOptions="[25, 50, 100]"
            @data-loaded="onSerials"
            @load-error="loadError('los números de serie', $event)"
          >
            <template #headerActions>
              <Button
                icon="pi pi-refresh"
                text
                rounded
                title="Refrescar estados"
                @click="serialTable?.refresh(false)"
              />
              <Button
                icon="pi pi-ellipsis-v"
                text
                rounded
                title="Más acciones"
                @click="openTableMenu($event, serialTable)"
              />
            </template>
            <Column selectionMode="multiple" headerStyle="width: 3rem" />
            <Column
              field="serialCode"
              header="Número de serie"
              sortable
              style="width: 180px"
            >
              <template #body="{ data }"
                ><button
                  type="button"
                  class="serial-link"
                  title="Ver trazabilidad de la serie"
                  @click.stop="serialTrace?.toggle($event, data.pkid)"
                >
                  <strong>{{ data.serialCode }}</strong>
                  <i class="pi pi-sitemap"></i></button
              ></template>
            </Column>
            <Column
              field="productCode"
              header="Producto"
              sortable
              style="width: 190px; min-width: 190px"
            >
              <template #body="{ data }"
                ><span class="code-pill prod-code">{{ data.productCode }}</span></template
              >
            </Column>
            <Column
              field="productDescription"
              header="Descripción"
              sortable
              style="min-width: 260px"
            />
            <Column field="lotCode" header="Lote" style="width: 130px">
              <template #body="{ data }">{{ data.lotCode || "—" }}</template>
            </Column>
            <Column
              field="locations"
              header="Ubicación actual"
              style="min-width: 180px"
            >
              <template #body="{ data }"><span v-if="data.laboratory" class="serial-lab"><b>{{ data.laboratory.laboratory }}</b><small v-if="data.laboratory.origin">Salió de {{ data.laboratory.origin }}</small><small v-else-if="data.laboratory.unmoved">Almacén aún la sitúa en {{ data.locations || "su ubicación" }}</small></span><template v-else>{{ data.locations || "—" }}</template></template>
            </Column>
            <Column
              field="physical"
              header="Físico"
              bodyClass="number-cell"
              style="width: 95px"
            >
              <template #body="{ data }">{{ qty(data.physical) }}</template>
            </Column>
            <Column
              field="reserved"
              header="Reservado"
              bodyClass="number-cell"
              style="width: 105px"
            >
              <template #body="{ data }">{{ qty(data.reserved) }}</template>
            </Column>
            <Column v-if="withCertificates" header="Certificado" style="width: 190px; min-width: 190px">
              <template #body="{ data }">
                <button v-if="data.certificates?.length" type="button" class="serial-cert" :aria-label="`Certificados de ${data.serialCode}`" @click.stop="serialCertificates?.toggle($event, data)">
                  <Tag :value="SERIAL_CERTIFICATE[worst(data.certificates)!.status].label" :icon="SERIAL_CERTIFICATE[worst(data.certificates)!.status].icon" :severity="SERIAL_CERTIFICATE[worst(data.certificates)!.status].severity" />
                  <small>{{ summary(data.certificates) }}</small>
                </button>
                <span v-else v-tooltip.left="'No se le exige ninguno y no consta en ningún certificado ni acta.'" class="serial-nocert" tabindex="0">No necesita</span>
              </template>
            </Column>
            <Column
              field="availabilityStatus"
              header="Situación"
              style="width: 135px"
            >
              <template #body="{ data }">
                <span v-if="data.retainedReason && !data.laboratory" v-tooltip.left="sentence(data.retainedReason)" class="serial-status blocked" tabindex="0">Retenida</span>
                <span
                  v-else
                  :class="[
                    'serial-status',
                    serialStatusClass(data.availabilityStatus),
                  ]"
                >
                  {{ serialStatusLabel(data.availabilityStatus) }}
                </span>
              </template>
            </Column>
          </GenericDataTable>
          <PopTrazaSerie ref="serialTrace" />
          <PopCertificadosSerie ref="serialCertificates" @changed="serialTable?.refresh(true)" />
          <DlgEtiquetasSerie
            v-model:visible="serialLabelVisible"
            :serials="serialLabelCodes"
          />
        </TabPanel>

        <TabPanel v-if="shows('movements')" value="movements">
          <Toolbar class="warehouse-toolbar">
            <template #start>
              <div class="workspace-heading">
                <span>Libro de movimientos</span>
                <small>
                  Cada entrada, salida o traslado conserva producto, ubicación,
                  lote, serie y documento de origen.
                </small>
              </div>
            </template>
            <template #end>
              <Button
                v-if="allowedMovementTypes.length"
                label="Nuevo movimiento"
                icon="pi pi-plus"
                size="small"
                @click="openMovement"
              />
            </template>
          </Toolbar>
          <GenericDataTable
            v-if="canConsult"
            ref="movementTable"
            class="warehouse-data-table"
            endpoint="WebGetWarehouseMovements"
            dataKey="pkid"
            :requestConfig="auth.portalRequestConfig"
            :showPaginator="true"
            :filterable="true"
            :showActions="true"
            :pageSize="25"
            :pageSizeOptions="[25, 50, 100]"
            @load-error="loadError('movimientos', $event)"
          >
            <template #headerActions>
              <Button
                icon="pi pi-refresh"
                text
                rounded
                title="Refrescar"
                @click="movementTable?.refresh(false)"
              />
              <Button
                icon="pi pi-ellipsis-v"
                text
                rounded
                title="Más acciones"
                @click="openTableMenu($event, movementTable)"
              />
            </template>
            <Column
              field="createdAt"
              header="Fecha"
              sortable
              style="width: 165px"
              ><template #body="{ data }">{{
                dateTime(data.createdAt)
              }}</template></Column
            >
            <Column field="type" header="Movimiento" style="width: 175px"
              ><template #body="{ data }"
                ><span class="movement-tag">{{
                  movementLabel(data.type)
                }}</span></template
              ></Column
            >
            <Column field="productCode" header="Producto" style="width: 190px; min-width: 190px"
              ><template #body="{ data }"
                ><strong class="prod-code">{{ data.productCode }}</strong></template
              ></Column
            >
            <Column
              field="productDescription"
              header="Descripción"
              style="min-width: 220px"
            />
            <Column
              field="sourceLocation"
              header="Origen"
              style="min-width: 145px"
              ><template #body="{ data }">{{
                data.sourceLocation || "—"
              }}</template></Column
            >
            <Column
              field="destinationLocation"
              header="Destino"
              style="min-width: 145px"
              ><template #body="{ data }">{{
                data.destinationLocation || "—"
              }}</template></Column
            >
            <Column field="lotCode" header="Lote / serie" style="width: 165px"
              ><template #body="{ data }"
                ><span>{{ data.lotCode || "—" }}</span
                ><small v-if="data.serialCode" class="cell-sub">{{
                  data.serialCode
                }}</small></template
              ></Column
            >
            <Column
              field="quantity"
              header="Cantidad"
              bodyClass="number-cell"
              style="width: 110px"
              ><template #body="{ data }">{{
                qty(data.quantity)
              }}</template></Column
            >
            <Column
              field="referenceCode"
              header="Documento"
              style="width: 150px"
              ><template #body="{ data }">{{
                data.referenceCode || "—"
              }}</template></Column
            >
            <Column
              field="userName"
              header="Registrado por"
              style="width: 150px"
              ><template #body="{ data }">{{
                data.userName || "—"
              }}</template></Column
            >
          </GenericDataTable>
          <PnSinConsulta v-else what="los movimientos" />
        </TabPanel>

        <TabPanel v-if="shows('reservations')" value="reservations">
          <Toolbar class="warehouse-toolbar">
            <template #start>
              <div class="workspace-heading">
                <span>Reservas de existencias</span>
                <small>
                  Una reserva compromete material, pero no lo mueve de su
                  ubicación.
                </small>
              </div>
            </template>
            <template #end>
              <Button
                v-if="canReserve"
                label="Nueva reserva"
                icon="pi pi-plus"
                size="small"
                @click="openReservation"
              />
            </template>
          </Toolbar>
          <Message
            v-if="staleTotal > 0"
            severity="warn"
            :closable="false"
            class="stale-reservations-note"
          >
            <div class="stale-note-body">
              <span>
                Hay <strong>{{ staleTotal }}</strong>
                {{ staleTotal === 1 ? "reserva activa" : "reservas activas" }}
                que ya no parecen hacer falta (pedido cancelado o entregado,
                línea ya servida u OF anulada o terminada). Siguen restando
                disponible.
              </span>
              <Button
                label="Revisar"
                icon="pi pi-search"
                size="small"
                severity="warn"
                outlined
                @click="openStaleReservations"
              />
            </div>
          </Message>
          <GenericDataTable
            v-if="canConsult"
            ref="reservationTable"
            class="warehouse-data-table"
            endpoint="WebGetWarehouseReservations"
            dataKey="pkid"
            :requestConfig="auth.portalRequestConfig"
            :params="{ status: reservationStatus || undefined }"
            :showPaginator="true"
            :filterable="true"
            :showActions="true"
            :pageSize="25"
            @load-error="loadError('reservas', $event)"
          >
            <template #panelOptions>
              <Select
                v-model="reservationStatus"
                :options="reservationStatusOptions"
                optionLabel="label"
                optionValue="value"
                placeholder="Todas las reservas"
                class="warehouse-filter"
                @change="reservationTable?.refresh(false)"
              />
            </template>
            <template #headerActions>
              <Button
                icon="pi pi-refresh"
                text
                rounded
                title="Refrescar"
                @click="reservationTable?.refresh(false)"
              />
              <Button
                icon="pi pi-ellipsis-v"
                text
                rounded
                title="Más acciones"
                @click="openTableMenu($event, reservationTable)"
              />
            </template>
            <Column field="createdAt" header="Fecha" style="width: 160px"
              ><template #body="{ data }">{{
                dateTime(data.createdAt)
              }}</template></Column
            >
            <Column field="productCode" header="Producto" style="width: 190px; min-width: 190px"
              ><template #body="{ data }"
                ><strong class="prod-code">{{ data.productCode }}</strong></template
              ></Column
            >
            <Column
              field="productDescription"
              header="Descripción"
              style="min-width: 220px"
            />
            <Column
              field="warehouseName"
              header="Almacén"
              style="min-width: 140px"
            />
            <Column
              field="locationName"
              header="Ubicación"
              style="min-width: 140px"
            />
            <Column
              field="quantity"
              header="Cantidad"
              bodyClass="number-cell"
              style="width: 105px"
              ><template #body="{ data }">{{
                qty(data.quantity)
              }}</template></Column
            >
            <Column field="sourceType" header="Origen" style="width: 135px" />
            <Column field="sourceCode" header="Documento" style="width: 150px"
              ><template #body="{ data }">{{
                data.sourceCode || "—"
              }}</template></Column
            >
            <Column field="status" header="Estado" style="width: 190px"
              ><template #body="{ data }"
                ><span
                  :class="[
                    'status-tag',
                    data.status === 'ACTIVE' ? 'active' : 'released',
                  ]"
                  >{{ data.status === "ACTIVE" ? "Activa" : "Liberada" }}</span
                ><small v-if="data.curing" class="reservation-curing"
                  ><i class="pi pi-hourglass" aria-hidden="true"></i>
                  {{ data.curing.label }}</small
                ><small v-if="data.retained" class="reservation-curing"
                  ><i class="pi pi-lock" aria-hidden="true"></i>
                  {{ qty(data.retained) }}: {{ data.retainedReason }}</small
                ></template
              ></Column
            >
            <Column header="Acciones" style="width: 85px">
              <template #body="{ data }">
                <Button
                  v-if="canReserve && data.status === 'ACTIVE'"
                  icon="pi pi-ellipsis-v"
                  text
                  rounded
                  title="Acciones de la reserva"
                  @click="openRowMenu($event, 'reservation', data)"
                />
                <span v-else>—</span>
              </template>
            </Column>
          </GenericDataTable>
          <PnSinConsulta v-else what="las reservas" />
        </TabPanel>

        <TabPanel v-if="shows('map')" value="map">
          <PnPlanoAlmacen
            v-if="mapOpened"
            :warehouses="options.warehouses"
            :initialId="warehouseFilter"
            @locations="openLocationMaster"
          />
        </TabPanel>

        <TabPanel v-if="shows('master')" value="master">
          <Tabs v-model:value="activeMasterTab" class="warehouse-master-tabs">
            <TabList>
              <Tab value="warehouses"
                ><i class="pi pi-warehouse"></i> Almacenes</Tab
              >
              <Tab value="locations"
                ><i class="pi pi-map-marker"></i> Ubicaciones</Tab
              >
              <Tab v-if="canConsult" value="serial-settings"
                ><i class="pi pi-hashtag"></i> Numeración de series</Tab
              >
            </TabList>
            <TabPanels>
              <TabPanel value="warehouses">
                <Toolbar class="warehouse-toolbar">
                  <template #start>
                    <div class="workspace-heading">
                      <span>Almacenes</span>
                      <small>
                        Centros físicos desde los que se recibe, almacena,
                        fabrica y expide.
                      </small>
                    </div>
                  </template>
                  <template #end>
                    <Button
                      v-if="canMaster"
                      label="Nuevo almacén"
                      icon="pi pi-plus"
                      size="small"
                      @click="openWarehouse()"
                    />
                  </template>
                </Toolbar>
                <GenericDataTable
                  v-if="canConsult"
                  ref="warehouseTable"
                  class="warehouse-master-table"
                  endpoint="WebGetWarehouses"
                  dataKey="pkid"
                  :requestConfig="auth.portalRequestConfig"
                  :showPaginator="true"
                  :filterable="true"
                  :showActions="true"
                  :pageSize="10"
                  @load-error="loadError('almacenes', $event)"
                >
                  <template #headerActions>
                    <Button
                      icon="pi pi-refresh"
                      text
                      rounded
                      title="Refrescar"
                      @click="warehouseTable?.refresh(false)"
                    />
                    <Button
                      icon="pi pi-ellipsis-v"
                      text
                      rounded
                      title="Más acciones"
                      @click="openTableMenu($event, warehouseTable)"
                    />
                  </template>
                  <Column
                    field="code"
                    header="Código"
                    sortable
                    style="width: 140px"
                    ><template #body="{ data }"
                      ><span class="code-pill">{{ data.code }}</span></template
                    ></Column
                  >
                  <Column
                    field="name"
                    header="Almacén"
                    sortable
                    style="min-width: 260px"
                    ><template #body="{ data }"
                      ><strong>{{ data.name }}</strong
                      ><small v-if="data.description" class="cell-sub">{{
                        data.description
                      }}</small></template
                    ></Column
                  >
                  <Column
                    field="locationCount"
                    header="Ubicaciones"
                    bodyClass="number-cell"
                    style="width: 115px"
                  />
                  <Column
                    field="defaultWarehouse"
                    header="Principal"
                    style="width: 100px"
                    ><template #body="{ data }"
                      ><i
                        v-if="data.defaultWarehouse"
                        class="pi pi-check-circle default-icon"
                      ></i
                      ><span v-else>—</span></template
                    ></Column
                  >
                  <Column field="active" header="Estado" style="width: 105px"
                    ><template #body="{ data }"
                      ><span
                        :class="[
                          'status-tag',
                          data.active ? 'active' : 'released',
                        ]"
                        >{{ data.active ? "Activo" : "Inactivo" }}</span
                      ></template
                    ></Column
                  >
                  <Column header="Acciones" style="width: 85px">
                    <template #body="{ data }">
                      <Button
                        v-if="canMaster"
                        icon="pi pi-ellipsis-v"
                        text
                        rounded
                        title="Acciones del almacén"
                        @click="openRowMenu($event, 'warehouse', data)"
                      />
                    </template>
                  </Column>
                </GenericDataTable>
                <PnSinConsulta v-else what="los almacenes" />
              </TabPanel>
              <TabPanel value="locations">
                <Toolbar class="warehouse-toolbar">
                  <template #start>
                    <div class="workspace-heading">
                      <span>Ubicaciones</span>
                      <small>
                        Zonas jerárquicas de recepción, almacenamiento,
                        producción, calidad y expedición.
                      </small>
                    </div>
                  </template>
                  <template #end>
                    <Button
                      v-if="canMaster"
                      label="Nueva ubicación"
                      icon="pi pi-plus"
                      size="small"
                      @click="openLocation()"
                    />
                  </template>
                </Toolbar>
                <GenericDataTable
                  v-if="canConsult"
                  ref="locationTable"
                  class="warehouse-master-table"
                  endpoint="WebGetWarehouseLocations"
                  dataKey="pkid"
                  :requestConfig="auth.portalRequestConfig"
                  :showPaginator="true"
                  :filterable="true"
                  :showActions="true"
                  :pageSize="15"
                  @load-error="loadError('ubicaciones', $event)"
                >
                  <template #headerActions>
                    <Button
                      icon="pi pi-refresh"
                      text
                      rounded
                      title="Refrescar"
                      @click="locationTable?.refresh(false)"
                    />
                    <Button
                      icon="pi pi-ellipsis-v"
                      text
                      rounded
                      title="Más acciones"
                      @click="openTableMenu($event, locationTable)"
                    />
                  </template>
                  <Column
                    field="warehouseName"
                    header="Almacén"
                    sortable
                    style="min-width: 170px"
                  />
                  <Column
                    field="code"
                    header="Código"
                    sortable
                    style="width: 135px"
                    ><template #body="{ data }"
                      ><span class="code-pill">{{ data.code }}</span></template
                    ></Column
                  >
                  <Column
                    field="name"
                    header="Ubicación"
                    sortable
                    style="min-width: 230px"
                    ><template #body="{ data }"
                      ><strong>{{ data.name }}</strong></template
                    ></Column
                  >
                  <Column
                    field="parentName"
                    header="Ubicación superior"
                    style="min-width: 170px"
                    ><template #body="{ data }">{{
                      data.parentName || "—"
                    }}</template></Column
                  >
                  <Column field="type" header="Tipo" style="width: 145px"
                    ><template #body="{ data }">{{
                      locationTypeLabel(data.type)
                    }}</template></Column
                  >
                  <Column field="active" header="Estado" style="width: 105px"
                    ><template #body="{ data }"
                      ><span
                        :class="[
                          'status-tag',
                          data.active ? 'active' : 'released',
                        ]"
                        >{{ data.active ? "Activa" : "Inactiva" }}</span
                      ></template
                    ></Column
                  >
                  <Column header="Acciones" style="width: 85px">
                    <template #body="{ data }">
                      <Button
                        v-if="canMaster"
                        icon="pi pi-ellipsis-v"
                        text
                        rounded
                        title="Acciones de la ubicación"
                        @click="openRowMenu($event, 'location', data)"
                      />
                    </template>
                  </Column>
                </GenericDataTable>
                <PnSinConsulta v-else what="las ubicaciones" />
              </TabPanel>
              <TabPanel v-if="canConsult" value="serial-settings">
                <section class="panel-intro">
                  <div>
                    <h2>Numeración corporativa de series</h2>
                    <p>
                      Esta secuencia es independiente de compras, movimientos y
                      órdenes de fabricación. Todos ellos conservan su documento
                      como origen de la serie.
                    </p>
                  </div>
                  <Button
                    v-if="canMaster"
                    label="Guardar numeración"
                    icon="pi pi-save"
                    :loading="saving"
                    @click="saveSerialSettings"
                  />
                </section>
                <section class="serial-settings-card">
                  <div class="serial-settings-grid">
                    <FloatLabel variant="on">
                      <InputText
                        id="serialPrefix"
                        v-model="serialSettings.prefix"
                        maxlength="30"
                        class="w-full"
                      />
                      <label for="serialPrefix">Prefijo *</label>
                    </FloatLabel>
                    <FloatLabel variant="on">
                      <InputText
                        id="serialSeparator"
                        v-model="serialSettings.separator"
                        maxlength="3"
                        class="w-full"
                      />
                      <label for="serialSeparator">Separador</label>
                    </FloatLabel>
                    <FloatLabel variant="on">
                      <InputNumber
                        id="serialPadding"
                        v-model="serialSettings.padding"
                        :min="4"
                        :max="12"
                        :useGrouping="false"
                        class="w-full"
                      />
                      <label for="serialPadding">Dígitos del contador *</label>
                    </FloatLabel>
                  </div>
                  <div class="serial-settings-options">
                    <label class="check-card">
                      <Checkbox v-model="serialSettings.includeYear" binary />
                      <span>
                        <strong>Incluir el año</strong>
                        <small>Ejemplo: SER-2026-00000001.</small>
                      </span>
                    </label>
                    <label class="check-card">
                      <Checkbox
                        v-model="serialSettings.resetAnnually"
                        binary
                        :disabled="!serialSettings.includeYear"
                      />
                      <span>
                        <strong>Reiniciar cada año</strong>
                        <small>El contador comenzará de nuevo en 1.</small>
                      </span>
                    </label>
                  </div>
                  <div class="serial-preview">
                    <span>Próximo número previsto</span>
                    <strong>{{ serialSettingsPreview }}</strong>
                    <small>
                      La numeración definitiva se reserva en el servidor al
                      contabilizar el movimiento.
                    </small>
                  </div>
                </section>
              </TabPanel>
            </TabPanels>
          </Tabs>
        </TabPanel>
      </TabPanels>
    </Tabs>

    <PnResumenAlmacen v-if="canConsult" />

    <Menu ref="tableMenu" :model="tableMenuItems" popup />
    <Menu ref="rowMenu" :model="rowMenuItems" popup />

    <Dialog
      v-model:visible="reconciliationDialog"
      modal
      header="Conciliación de stock y series"
      :style="{ width: 'min(1560px, 97vw)', height: '90vh' }"
      class="kiwik-dialog reconciliation-dialog"
    >
      <div class="reconciliation-layout">
        <div class="dialog-note">
          <i class="pi pi-info-circle"></i>
          <span
            >Diagnóstico de solo lectura. El saldo físico procede del libro de
            movimientos; las series identifican unidades existentes sin crear
            entradas nuevas.</span
          >
        </div>
        <section class="reconciliation-filters">
          <div class="filter-row">
            <FloatLabel variant="on" class="filter-product">
              <AutoComplete
                id="reconciliationProduct"
                v-model="reconciliationProduct"
                :suggestions="reconciliationProductSuggestions"
                optionLabel="label"
                dropdown
                forceSelection
                class="w-full"
                @complete="searchReconciliationProducts"
                @item-select="onReconciliationProductSelected"
                @clear="clearReconciliationProduct"
              />
              <label for="reconciliationProduct">Producto</label>
            </FloatLabel>
            <FloatLabel variant="on" class="filter-warehouse">
              <Select
                id="reconciliationWarehouse"
                v-model="reconciliationFilters.warehouseId"
                :options="warehouseFilterOptions"
                optionLabel="label"
                optionValue="value"
                class="w-full"
                @change="reconciliationFilterChanged"
              />
              <label for="reconciliationWarehouse">Almacén</label>
            </FloatLabel>
            <div class="filter-switches">
              <label
                ><Checkbox
                  v-model="reconciliationFilters.onlyMismatches"
                  binary
                  @change="reconciliationFilterChanged"
                />
                Solo descuadres</label
              >
              <Button
                :label="
                  reconciliationAdvanced ? 'Menos opciones' : 'Más opciones'
                "
                :icon="
                  reconciliationAdvanced ? 'pi pi-chevron-up' : 'pi pi-sliders-h'
                "
                text
                size="small"
                @click="reconciliationAdvanced = !reconciliationAdvanced"
              />
            </div>
          </div>
          <div v-if="reconciliationAdvanced" class="filter-row filter-row--advanced">
            <FloatLabel variant="on" class="filter-location">
              <Select
                id="reconciliationLocation"
                v-model="reconciliationFilters.locationId"
                :options="reconciliationLocationOptions"
                optionLabel="label"
                optionValue="id"
                showClear
                class="w-full"
                @change="reconciliationFilterChanged"
              />
              <label for="reconciliationLocation">Ubicación</label>
            </FloatLabel>
            <small class="filter-hint">
              <i class="pi pi-info-circle"></i>
              Las ubicaciones se limitan al almacén seleccionado.
            </small>
          </div>
          <div class="filter-summary">
            <span class="filter-caption"><i class="pi pi-filter"></i> Ámbito:</span>
            <span v-if="!hasReconciliationFilters" class="scope-chip scope-chip--muted"
              >Todos los almacenes</span
            >
            <span v-if="reconciliationProduct" class="scope-chip">
              Producto: {{ reconciliationProduct.code || reconciliationProduct.label }}
              <button
                type="button"
                title="Quitar producto"
                @click="clearReconciliationProduct"
              >
                <i class="pi pi-times"></i>
              </button>
            </span>
            <span
              v-if="
                reconciliationFilters.warehouseId != null &&
                reconciliationWarehouseLabel
              "
              class="scope-chip"
            >
              Almacén: {{ reconciliationWarehouseLabel }}
              <button
                type="button"
                title="Quitar almacén"
                @click="clearReconciliationWarehouse"
              >
                <i class="pi pi-times"></i>
              </button>
            </span>
            <span
              v-if="reconciliationFilters.locationId != null"
              class="scope-chip"
            >
              Ubicación: {{ reconciliationLocationLabel }}
              <button
                type="button"
                title="Quitar ubicación"
                @click="clearReconciliationLocation"
              >
                <i class="pi pi-times"></i>
              </button>
            </span>
            <span v-if="reconciliationFilters.onlyMismatches" class="scope-chip">
              Solo descuadres
            </span>
            <Button
              v-if="hasReconciliationFilters"
              label="Limpiar filtros"
              icon="pi pi-filter-slash"
              text
              size="small"
              @click="clearReconciliationScope"
            />
          </div>
        </section>
        <div class="reconciliation-table-shell">
          <GenericDataTable
            ref="reconciliationTable"
            endpoint="WebGetWarehouseStockReconciliation"
            dataKey="stockKey"
            :requestConfig="auth.portalRequestConfig"
            :params="reconciliationFilters"
            :showPaginator="true"
            :filterable="true"
            :pageSize="25"
            :pageSizeOptions="[25, 50, 100]"
          >
        <Column field="productCode" header="Producto" style="width: 185px"
          ><template #body="{ data }"
            ><strong>{{ data.productCode }}</strong
            ><small class="cell-subtitle">{{
              data.productDescription
            }}</small></template
          ></Column
        >
        <Column field="warehouseName" header="Almacén" style="width: 115px" />
        <Column field="locationCode" header="Ubicación" style="width: 165px"
          ><template #body="{ data }"
            ><span class="cell-subtitle cell-subtitle--inline"
              >{{ data.locationCode }} · {{ data.locationName }}</span
            ></template
          ></Column
        >
        <Column field="lotCode" header="Lote" style="width: 85px"
          ><template #body="{ data }">{{
            data.lotCode || "—"
          }}</template></Column
        >
        <Column field="physical" header="Físico" style="width: 75px"
          ><template #body="{ data }">{{
            qty(data.physical)
          }}</template></Column
        >
        <Column field="identified" header="Identificadas" style="width: 105px"
          ><template #body="{ data }">{{
            qty(data.identified)
          }}</template></Column
        >
        <Column field="reserved" header="Reservadas" style="width: 95px"
          ><template #body="{ data }">{{
            qty(data.reserved)
          }}</template></Column
        >
        <Column field="blocked" header="Bloqueadas" style="width: 95px"
          ><template #body="{ data }">{{ qty(data.blocked) }}</template></Column
        >
        <Column field="pending" header="Pendientes" style="width: 92px"
          ><template #body="{ data }">{{ qty(data.pending) }}</template></Column
        >
        <Column field="availableForIssue" header="Disp. salida"
          style="width: 95px"
          ><template #body="{ data }"
            ><Tag
              :value="qty(data.availableForIssue)"
              :severity="
                Number(data.availableForIssue) > 0 ? 'success' : 'secondary'
              " /></template
        ></Column>
        <Column field="status" header="Resultado" style="width: 135px"
          ><template #body="{ data }"
            ><Tag
              :value="data.status === 'OK' ? 'Cuadra' : 'Requiere revisión'"
              :severity="data.status === 'OK' ? 'success' : 'warn'"
              :title="data.serialPolicyIssue || undefined" /></template
        ></Column>
        <Column header="Acciones" style="width: 225px"
          ><template #body="{ data }"
            ><div class="row-actions">
              <Button
                label="Historial"
                icon="pi pi-history"
                size="small"
                outlined
                severity="secondary"
                @click="loadReconciliationHistory(data)"
              /><Button
                v-if="
                  canReconcile &&
                  Number(data.pending) > 0 &&
                  !data.serialPolicyIssue
                "
                label="Regularizar"
                icon="pi pi-hashtag"
                size="small"
                outlined
                @click="openSerialRegularization(data)"
              /></div></template
        ></Column>
          </GenericDataTable>
        </div>
      </div>
    </Dialog>

    <Dialog
      v-model:visible="reconciliationHistoryDialog"
      modal
      :header="reconciliationHistoryTitle"
      :style="{ width: 'min(1000px, 96vw)' }"
      class="kiwik-dialog"
    >
      <div class="reconciliation-history">
        <p class="history-hint">
          Movimientos y conciliaciones de
          <b>{{ reconciliationHistoryScope.productCode || "producto" }}</b> en
          <b>{{ reconciliationHistoryScope.locationCode || "la ubicación" }}</b
          >, del más reciente al más antiguo.
        </p>
        <DataTable
          :value="reconciliationHistory"
          scrollable
          scrollHeight="50vh"
          class="reconciliation-history-table"
        >
          <Column field="createdAt" header="Fecha" style="width: 170px">
            <template #body="{ data }">{{ dateTime(data.createdAt) }}</template>
          </Column>
          <Column field="type" header="Tipo" style="width: 170px" />
          <Column field="serialCode" header="Serie">
            <template #body="{ data }">{{
              data.serialCode || "Sin serie"
            }}</template>
          </Column>
          <Column field="quantity" header="Cantidad" style="width: 110px">
            <template #body="{ data }">{{ qty(data.quantity) }}</template>
          </Column>
          <Column field="direction" header="Sentido" style="width: 130px">
            <template #body="{ data }">
              <Tag
                :value="data.direction"
                :severity="
                  data.direction === 'ENTRADA' ? 'success' : 'secondary'
                "
              />
            </template>
          </Column>
          <template #empty>
            <div class="p-4 text-center text-gray-500">
              Sin movimientos ni conciliaciones para este ámbito.
            </div>
          </template>
        </DataTable>
      </div>
      <template #footer>
        <Button label="Cerrar" text @click="reconciliationHistoryDialog = false" />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="staleDialog"
      modal
      header="Reservas que ya no parecen hacer falta"
      :style="{ width: 'min(960px,97vw)' }"
      class="kiwik-dialog"
    >
      <div class="dialog-note warning">
        <i class="pi pi-info-circle"></i
        ><span
          >Solo es un aviso: no se libera nada solo. Revisa cada reserva y,
          si ya no hace falta, libérala desde el menú «...». El material
          vuelve a estar disponible.</span
        >
      </div>
      <DataTable
        :value="staleItems"
        dataKey="pkid"
        size="small"
        scrollable
        scrollHeight="min(52vh, 440px)"
        :loading="staleLoading"
      >
        <template #empty>No quedan reservas por revisar.</template>
        <Column header="Producto" style="min-width: 200px"
          ><template #body="{ data }"
            ><strong>{{ data.productCode }}</strong
            ><br /><small>{{ data.productDescription }}</small></template
          ></Column
        >
        <Column header="Serie / cantidad" style="width: 150px"
          ><template #body="{ data }">{{
            data.serialCode || qty(data.quantity)
          }}</template></Column
        >
        <Column header="Origen" style="width: 150px"
          ><template #body="{ data }">{{
            data.manufacturingCode
              ? `OF ${data.manufacturingCode}`
              : data.sourceCode || "—"
          }}</template></Column
        >
        <Column header="Motivo" style="min-width: 220px"
          ><template #body="{ data }"
            ><Tag severity="warn" :value="data.reasonText" /></template
        ></Column>
        <Column style="width: 56px"
          ><template #body="{ data }"
            ><Button
              v-if="canReserve"
              icon="pi pi-ellipsis-v"
              text
              rounded
              title="Acciones"
              @click="openRowMenu($event, 'stale', data)" /></template
        ></Column>
      </DataTable>
      <template #footer
        ><div class="dialog-footer warehouse-dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cerrar" text @click="staleDialog = false" />
          </div></div
      ></template>
    </Dialog>

    <Dialog
      v-model:visible="regularizationDialog"
      modal
      header="Regularizar series"
      :style="{ width: 'min(900px,97vw)' }"
      class="kiwik-dialog"
    >
      <div class="dialog-note warning">
        <i class="pi pi-exclamation-triangle"></i
        ><span
          >Esta acción identifica stock existente. No crea una entrada ni
          modifica el saldo físico o los movimientos anteriores.</span
        >
      </div>
      <div class="regularization-summary">
        <strong
          >{{ regularizationScope.productCode }} ·
          {{ regularizationScope.locationCode }}</strong
        ><span
          >Físico: {{ qty(regularizationScope.physical) }} · Identificado:
          {{ qty(regularizationScope.identified) }} · Pendiente:
          {{ qty(regularizationScope.pending) }}</span
        >
      </div>
      <div class="form-grid two">
        <FloatLabel variant="on"
          ><InputNumber
            id="reconciliationCounted"
            v-model="regularizationForm.counted"
            :minFractionDigits="0"
            :maxFractionDigits="6"
            class="w-full"
          /><label for="reconciliationCounted"
            >Recuento físico confirmado *</label
          ></FloatLabel
        >
        <FloatLabel variant="on"
          ><InputText
            id="reconciliationReason"
            v-model="regularizationForm.reason"
            class="w-full"
          /><label for="reconciliationReason">Motivo *</label></FloatLabel
        >
        <section class="span-two">
          <Select
            v-model="regularizationForm.serialMode"
            :options="serialEntryModes"
            optionLabel="label"
            optionValue="value"
            class="serial-mode-select"
          />
          <div v-if="regularizationAutoGenerates" class="serial-auto-note">
            <i class="pi pi-sparkles"></i>
            <span>
              Se generarán {{ regularizationUnits }} número(s) con la secuencia
              <strong>{{ serialSettingsPreview }}</strong> al confirmar. Al
              terminar podrás copiarlos o imprimirlos para etiquetar las
              unidades.
            </span>
          </div>
          <div v-else class="serial-entry-grid">
            <FloatLabel
              v-for="(_, index) in regularizationForm.serialCodes"
              :key="index"
              variant="on"
              ><InputText
                :id="`reconciliationSerial-${index}`"
                v-model="regularizationForm.serialCodes[index]"
                class="w-full"
              /><label :for="`reconciliationSerial-${index}`"
                >Serie unidad {{ Number(index) + 1 }} *</label
              ></FloatLabel
            >
          </div>
        </section>
      </div>
      <div v-if="regularizationPreview" class="preview-card">
        <i class="pi pi-check-circle"></i
        ><span
          >Vista previa validada. Se
          {{ regularizationAutoGenerates ? "generarán y vincularán" : "vincularán" }}
          {{ regularizationUnits }} series sin alterar las
          {{ qty(regularizationPreview.physical) }} unidades físicas.</span
        >
      </div>
      <template #footer
        ><div class="dialog-footer warehouse-dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button
              label="Cancelar"
              text
              @click="regularizationDialog = false"
            /><Button
              v-if="!regularizationPreview"
              label="Revisar vista previa"
              icon="pi pi-eye"
              :loading="saving"
              @click="previewRegularization"
            /><Button
              v-else
              label="Confirmar regularización"
              icon="pi pi-check"
              :loading="saving"
              @click="confirmRegularization"
            />
          </div></div
      ></template>
    </Dialog>

    <Dialog
      v-model:visible="generatedSerialsDialog"
      modal
      header="Series generadas"
      :style="{ width: 'min(880px, 97vw)' }"
      class="kiwik-dialog"
    >
      <div class="dialog-note">
        <i class="pi pi-tag"></i
        ><span
          >Etiqueta cada unidad de {{ generatedSerials.productCode }} en
          {{ generatedSerials.locationCode }} con una de estas series. Ya están
          vinculadas al stock existente.</span
        >
      </div>
      <div class="serial-list-head">
        <span class="serial-count">
          <i class="pi pi-tags"></i>
          <strong>{{ generatedSerials.codes.length }}</strong>
          {{
            generatedSerials.codes.length === 1
              ? "serie generada"
              : "series generadas"
          }}
          <template v-if="generatedSerialsFilter.trim()">
            · {{ filteredGeneratedSerials.length }}
            {{
              filteredGeneratedSerials.length === 1 ? "mostrada" : "mostradas"
            }}
          </template>
        </span>
        <InputText
          v-if="generatedSerials.codes.length > 6"
          v-model="generatedSerialsFilter"
          placeholder="Filtrar series…"
          class="serial-filter"
        />
      </div>
      <div
        v-if="filteredGeneratedSerials.length"
        class="generated-serials-grid"
        role="list"
      >
        <span
          v-for="item in filteredGeneratedSerials"
          :key="item.code"
          class="serial-code"
          role="listitem"
        >
          <span class="serial-code__index">{{ item.position }}</span>
          <span class="serial-code__value" :title="item.code">{{
            item.code
          }}</span>
        </span>
      </div>
      <div v-else class="serial-empty">
        <i class="pi pi-search"></i>
        <span>Ninguna serie coincide con «{{ generatedSerialsFilter }}».</span>
      </div>
      <template #footer
        ><div class="dialog-footer warehouse-dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button
              label="Copiar"
              icon="pi pi-copy"
              text
              @click="copyGeneratedSerials"
            /><Button
              label="Imprimir"
              icon="pi pi-print"
              text
              @click="printGeneratedSerials"
            /><Button
              label="Cerrar"
              icon="pi pi-check"
              @click="generatedSerialsDialog = false"
            />
          </div></div
      ></template>
    </Dialog>

    <Dialog
      v-model:visible="warehouseDialog"
      modal
      :header="warehouseForm.pkid ? 'Editar almacén' : 'Nuevo almacén'"
      :style="{ width: 'min(720px,96vw)' }"
      class="kiwik-dialog"
    >
      <div class="form-grid two">
        <FloatLabel variant="on"
          ><InputText
            id="warehouseCode"
            v-model="warehouseForm.code"
            :disabled="!!warehouseForm.pkid"
            class="w-full"
          /><label for="warehouseCode">Código *</label></FloatLabel
        ><FloatLabel variant="on"
          ><InputText
            id="warehouseName"
            v-model="warehouseForm.name"
            class="w-full"
          /><label for="warehouseName">Nombre *</label></FloatLabel
        ><FloatLabel variant="on" class="span-two"
          ><Textarea
            id="warehouseDescription"
            v-model="warehouseForm.description"
            rows="4"
            autoResize
            class="w-full"
          /><label for="warehouseDescription">Descripción</label></FloatLabel
        ><label class="check-card span-two"
          ><Checkbox v-model="warehouseForm.defaultWarehouse" binary /><span
            ><strong>Almacén principal</strong
            ><small
              >Será el propuesto por defecto en entradas, salidas y
              fabricación.</small
            ></span
          ></label
        >
      </div>
      <template #footer
        ><DialogFooter
          :saving="saving"
          save-label="Guardar almacén"
          @cancel="warehouseDialog = false"
          @save="saveWarehouse"
      /></template>
    </Dialog>

    <Dialog
      v-model:visible="locationDialog"
      modal
      :header="locationForm.pkid ? 'Editar ubicación' : 'Nueva ubicación'"
      :style="{ width: 'min(780px,96vw)' }"
      class="kiwik-dialog"
    >
      <div class="form-grid two">
        <FloatLabel variant="on"
          ><Select
            id="locationWarehouse"
            v-model="locationForm.warehouseId"
            :options="options.warehouses"
            optionLabel="label"
            optionValue="id"
            class="w-full"
            @change="locationForm.parentId = null"
          /><label for="locationWarehouse">Almacén *</label></FloatLabel
        ><FloatLabel variant="on"
          ><Select
            id="locationParent"
            v-model="locationForm.parentId"
            :options="locationParentOptions"
            optionLabel="label"
            optionValue="id"
            showClear
            class="w-full"
          /><label for="locationParent">Ubicación superior</label></FloatLabel
        ><FloatLabel variant="on"
          ><InputText
            id="locationCode"
            v-model="locationForm.code"
            :disabled="!!locationForm.pkid"
            class="w-full"
          /><label for="locationCode">Código *</label></FloatLabel
        ><FloatLabel variant="on"
          ><InputText
            id="locationName"
            v-model="locationForm.name"
            class="w-full"
          /><label for="locationName">Nombre *</label></FloatLabel
        ><FloatLabel variant="on" class="span-two"
          ><Select
            id="locationType"
            v-model="locationForm.type"
            :options="locationTypes"
            optionLabel="label"
            optionValue="value"
            class="w-full"
          /><label for="locationType">Tipo *</label></FloatLabel
        >
      </div>
      <template #footer
        ><DialogFooter
          :saving="saving"
          save-label="Guardar ubicación"
          @cancel="locationDialog = false"
          @save="saveLocation"
      /></template>
    </Dialog>

    <Dialog
      v-model:visible="movementDialog"
      modal
      header="Nuevo movimiento de almacén"
      :style="{ width: 'min(940px,97vw)' }"
      class="kiwik-dialog"
    >
      <div class="dialog-note">
        <i class="pi pi-info-circle"></i
        ><span
          >Las cantidades siempre son positivas. El tipo de movimiento determina
          si entran, salen o se trasladan.</span
        >
      </div>
      <div class="form-grid three">
        <FloatLabel variant="on"
          ><Select
            id="movementType"
            v-model="movementForm.type"
            :options="allowedMovementTypes"
            optionLabel="label"
            optionValue="value"
            class="w-full"
          /><label for="movementType">Tipo *</label></FloatLabel
        ><FloatLabel variant="on" class="span-two"
          ><AutoComplete
            id="movementProduct"
            v-model="movementForm.product"
            :suggestions="productSuggestions"
            optionLabel="label"
            dropdown
            forceSelection
            class="w-full"
            @complete="searchProducts"
          /><label for="movementProduct">Producto *</label></FloatLabel
        ><FloatLabel v-if="movementNeedsSource" variant="on"
          ><Select
            id="movementSource"
            v-model="movementForm.sourceLocationId"
            :options="movableLocations"
            optionLabel="label"
            optionValue="id"
            showClear
            class="w-full"
          /><label for="movementSource"
            >{{
              movementUsesSerial && canConsult
                ? "Ubicación de origen (según la serie)"
                : "Ubicación de origen *"
            }}</label
          ></FloatLabel
        ><FloatLabel v-if="movementNeedsDestination" variant="on"
          ><Select
            id="movementDestination"
            v-model="movementForm.destinationLocationId"
            :options="movableLocations"
            optionLabel="label"
            optionValue="id"
            showClear
            class="w-full"
          /><label for="movementDestination"
            >Ubicación de destino *</label
          ></FloatLabel
        ><FloatLabel variant="on"
          ><InputText
            id="movementQuantity"
            v-model="movementForm.quantity"
            inputmode="decimal"
            autocomplete="off"
            :invalid="!!movementQuantityError"
            class="w-full"
          /><label for="movementQuantity">Cantidad *</label
          ><small v-if="movementQuantityError" class="serial-entry-error">{{
            movementQuantityError
          }}</small
          ><small v-else-if="movementQuantityHint" class="quantity-hint">{{
            movementQuantityHint
          }}</small></FloatLabel
        ><FloatLabel v-if="movementUsesLot" variant="on"
          ><InputText
            id="movementLot"
            v-model="movementForm.lotCode"
            class="w-full"
          /><label for="movementLot">Lote *</label></FloatLabel
        ><FloatLabel variant="on"
          ><InputText
            id="movementReference"
            v-model="movementForm.referenceCode"
            class="w-full"
          /><label for="movementReference"
            >Documento / referencia</label
          ></FloatLabel
        >
        <section
          v-if="movementUsesSerial"
          class="serial-entry-panel span-three"
        >
          <div class="serial-entry-heading">
            <span><i class="pi pi-hashtag"></i></span>
            <div>
              <strong>Números de serie</strong>
              <small
                >Cada serie representa una única unidad y debe coincidir con la
                cantidad del movimiento.</small
              >
            </div>
            <b>{{ movementSerialCount }} unidades</b>
          </div>
          <Select
            v-if="!movementNeedsSource"
            v-model="movementForm.serialMode"
            :options="serialEntryModes"
            optionLabel="label"
            optionValue="value"
            class="serial-mode-select"
          />
          <div v-if="movementAutoGeneratesSerials" class="serial-auto-note">
            <i class="pi pi-sparkles"></i>
            <span>
              Se generarán {{ movementSerialCount }} número(s)
              <template v-if="canConsult">con la secuencia
              <strong>{{ serialSettingsPreview }}</strong></template> al registrar el
              movimiento.
            </span>
          </div>
          <div v-else-if="movementSerialCount" class="serial-entry-grid">
            <FloatLabel
              v-for="(_, index) in movementForm.serialCodes"
              :key="index"
              variant="on"
            >
              <Select
                v-if="movementNeedsSource && canConsult"
                :id="`movementSerial-${index}`"
                v-model="movementForm.serialCodes[index]"
                :options="serialOptionsFor(Number(index))"
                optionLabel="label"
                optionValue="serialCode"
                filter
                showClear
                :loading="loadingAvailableSerials"
                class="w-full"
              />
              <InputText
                v-else
                :id="`movementSerial-${index}`"
                v-model="movementForm.serialCodes[index]"
                class="w-full"
              />
              <label :for="`movementSerial-${index}`"
                >{{ movementNeedsSource && canConsult ? "Serie disponible" : "Serie unidad" }}
                {{ Number(index) + 1 }} *</label
              >
            </FloatLabel>
          </div>
          <small v-else class="serial-entry-error"
            >La cantidad debe ser un número entero mayor que cero.</small
          >
          <small
            v-if="
              canConsult &&
              movementNeedsSource &&
              movementUsesSerial &&
              movementForm.product?.id &&
              !loadingAvailableSerials &&
              !availableSerialOptions.length
            "
            class="serial-entry-error"
            >No hay series disponibles para este producto y lote. La existencia histórica sin serie queda pendiente
            de conciliación y no se ofrece como serie seleccionable.</small
          >
          <div
            v-if="
              movementNeedsDestination && movementForm.destinationLocationId
            "
            class="serial-destination-note"
          >
            <i class="pi pi-info-circle"></i>
            <span>{{ movementSerialDestinationHelp }}</span>
          </div>
        </section>
        <FloatLabel variant="on" class="span-three"
          ><Textarea
            id="movementNotes"
            v-model="movementForm.notes"
            rows="3"
            autoResize
            class="w-full"
          /><label for="movementNotes">Notas</label></FloatLabel
        >
      </div>
      <template #footer
        ><DialogFooter
          :saving="saving"
          save-label="Registrar movimiento"
          :save-disabled="!!movementQuantityError"
          @cancel="movementDialog = false"
          @save="saveMovement"
      /></template>
    </Dialog>

    <Dialog
      v-model:visible="reservationDialog"
      modal
      header="Nueva reserva"
      :style="{ width: 'min(860px,97vw)' }"
      class="kiwik-dialog"
    >
      <div class="form-grid three">
        <FloatLabel variant="on" class="span-two"
          ><AutoComplete
            id="reservationProduct"
            v-model="reservationForm.product"
            :suggestions="productSuggestions"
            optionLabel="label"
            dropdown
            forceSelection
            class="w-full"
            @complete="searchProducts"
          /><label for="reservationProduct">Producto *</label></FloatLabel
        ><FloatLabel variant="on"
          ><InputNumber
            id="reservationQuantity"
            v-model="reservationForm.quantity"
            :maxFractionDigits="6"
            :invalid="!(Number(reservationForm.quantity) > 0)"
            class="w-full"
          /><label for="reservationQuantity">Cantidad *</label></FloatLabel
        ><FloatLabel variant="on" class="span-two"
          ><Select
            id="reservationLocation"
            v-model="reservationForm.locationId"
            :options="movableLocations"
            optionLabel="label"
            optionValue="id"
            class="w-full"
          /><label for="reservationLocation">Ubicación *</label></FloatLabel
        ><FloatLabel variant="on"
          ><Select
            id="reservationSource"
            v-model="reservationForm.sourceType"
            :options="reservationSources"
            optionLabel="label"
            optionValue="value"
            class="w-full"
          /><label for="reservationSource">Origen *</label></FloatLabel
        ><FloatLabel variant="on"
          ><InputText
            id="reservationLot"
            v-model="reservationForm.lotCode"
            class="w-full"
          /><label for="reservationLot">Lote</label></FloatLabel
        ><FloatLabel variant="on"
          ><InputText
            id="reservationSerial"
            v-model="reservationForm.serialCode"
            class="w-full"
          /><label for="reservationSerial">Número de serie</label></FloatLabel
        ><FloatLabel variant="on"
          ><InputText
            id="reservationReference"
            v-model="reservationForm.sourceCode"
            class="w-full"
          /><label for="reservationReference"
            >Documento / referencia</label
          ></FloatLabel
        >
      </div>
      <template #footer
        ><DialogFooter
          :saving="saving"
          save-label="Crear reserva"
          @cancel="reservationDialog = false"
          @save="saveReservation"
      /></template>
    </Dialog>
  </main>
</template>

<script setup lang="ts">
import { plantShort as dateTime } from "@/libs/plantTime";
import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { useRouter } from "vue-router";
import axios from "axios";
import AutoComplete from "primevue/autocomplete";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Message from "primevue/message";
import Popover from "primevue/popover";
import Select from "primevue/select";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import Toast from "primevue/toast";
import Toolbar from "primevue/toolbar";
import { useToast } from "primevue/usetoast";
import { useConfirm } from "primevue/useconfirm";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import PopTrazaSerie from "./Pop_TrazaSerie.vue";
import PopCertificadosSerie from "./Pop_CertificadosSerie.vue";
import { SERIAL_CERTIFICATE, summary, worst, type SerialCertificate } from "@/services/Calidad/serialCertificates";
import DlgEtiquetasSerie from "../Frm_Products/Frm_Etiquetas/Dlg_EtiquetasSerie.vue";
import PnResumenAlmacen from "./Pn_ResumenAlmacen.vue";
import PnSinConsulta from "./Pn_SinConsulta.vue";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import { MOVEMENT_TYPES, manualMovementTypes } from "@/services/Almacen/manualMovements";
import { PERM } from "@/services/Frm_Main/permissions";
import { checkMovementQuantity, ruleOfProduct } from "@/services/Almacen/movementQuantity";

const DialogFooter = defineComponent({
  props: { saving: Boolean, saveDisabled: Boolean, saveLabel: { type: String, default: "Guardar" } },
  emits: ["cancel", "save"],
  setup(props, { emit }) {
    return () =>
      h("div", { class: "dialog-footer warehouse-dialog-footer" }, [
        h("div", { class: "kiwik-separator" }),
        h("div", [
          h(Button, {
            label: "Cancelar",
            text: true,
            onClick: () => emit("cancel"),
          }),
          h(Button, {
            label: props.saveLabel,
            icon: "pi pi-check",
            loading: props.saving,
            disabled: props.saveDisabled,
            onClick: () => emit("save"),
          }),
        ]),
      ]);
  },
});
const router = useRouter(),
  auth = useAuthStore(),
  security = useSecurityStore(),
  toast = useToast();
/**
 * Existencias, movimientos, reservas, maestros, numeración, plano y resumen son consultas: sin su permiso no se piden ni se enseñan cifras. Se guarda la última respuesta
 * porque los permisos se vacían un momento al recargarse, y la pantalla no debe desmontarse y volver a pedirlo todo.
 */
const ready = ref(false),
  canConsult = ref(false);
watch(
  () => [security.loaded, security.hasPermission(PERM.WAREHOUSE_VIEW)],
  ([loaded, allowed]) => {
    if (!loaded) return;
    canConsult.value = !!allowed;
    ready.value = true;
  },
  { immediate: true },
);
const canReconcile = computed(() =>
  security.hasPermission(PERM.WAREHOUSE_RECONCILE),
);
const canReserve = computed(() => security.hasPermission(PERM.WAREHOUSE_RESERVATIONS));
const canMaster = computed(() => security.hasPermission(PERM.WAREHOUSE_MASTER));
/** Los movimientos que puede registrar: el permiso general y, dentro, el de cada clase. */
const allowedMovementTypes = computed(() =>
  manualMovementTypes((code) => security.hasPermission(code)),
);
/** Sin consultar, solo quedan las pestañas donde puede hacer algo de lo que tiene concedido. */
const tabs = computed(() => {
  if (!ready.value) return [];
  return [
    { value: "stock", label: "Existencias", icon: "pi pi-box", visible: canConsult.value || canReconcile.value },
    { value: "map", label: "Plano 3D", icon: "pi pi-map", visible: canConsult.value },
    { value: "serials", label: "Números de serie", icon: "pi pi-qrcode", visible: canConsult.value },
    { value: "movements", label: "Movimientos", icon: "pi pi-arrow-right-arrow-left", visible: canConsult.value || allowedMovementTypes.value.length > 0 },
    { value: "reservations", label: "Reservas", icon: "pi pi-lock", visible: canConsult.value || canReserve.value },
    { value: "master", label: "Almacenes y ubicaciones", icon: "pi pi-map-marker", visible: canConsult.value || canMaster.value },
  ].filter((tab) => tab.visible);
});
const shows = (tab: string) => tabs.value.some((one) => one.value === tab);
const activeTab = ref("stock"),
  activeMasterTab = ref("warehouses"),
  mapOpened = ref(false),
  saving = ref(false),
  warehouseFilter = ref<number | null>(null),
  productSuggestions = ref<any[]>([]),
  availableSerialOptions = ref<any[]>([]),
  loadingAvailableSerials = ref(false);
/** El plano trae la librería 3D: no se descarga hasta abrir su pestaña. */
const PnPlanoAlmacen = defineAsyncComponent(
  () => import("./Pn_PlanoAlmacen.vue"),
);
watch(
  () => activeTab.value,
  (tab) => {
    if (tab === "map") mapOpened.value = true;
  },
);
watch(
  tabs,
  (list) => {
    if (list.length && !shows(activeTab.value)) activeTab.value = list[0].value;
  },
  { immediate: true },
);
function openLocationMaster() {
  activeTab.value = "master";
  activeMasterTab.value = "locations";
}
let availableSerialRequest = 0;
const stockTable = ref<any>(),
  reconciliationTable = ref<any>(),
  serialTable = ref<any>(),
  movementTable = ref<any>(),
  reservationTable = ref<any>(),
  reservationStatus = ref<string>(""),
  warehouseTable = ref<any>(),
  locationTable = ref<any>();
const serialSelection = ref<any[]>([]),
  serialLabelVisible = ref(false),
  serialLabelCodes = ref<string[]>([]);
const MAX_SERIAL_LABELS = 200;
const printSelectedSerialLabels = () => {
  const codes = (serialSelection.value || [])
    .map((row: any) => String(row.serialCode || ""))
    .filter(Boolean);
  if (!codes.length) {
    toast.add({
      severity: "info",
      summary: "Selecciona series",
      detail: "Marca con la casilla las series cuya etiqueta quieres imprimir.",
      life: 3000,
    });
    return;
  }
  if (codes.length > MAX_SERIAL_LABELS) {
    toast.add({
      severity: "warn",
      summary: "Demasiadas series",
      detail: `Se pueden imprimir hasta ${MAX_SERIAL_LABELS} etiquetas de una vez.`,
      life: 4000,
    });
    return;
  }
  serialLabelCodes.value = codes;
  serialLabelVisible.value = true;
};
const tableMenu = ref<any>(),
  rowMenu = ref<any>(),
  menuTable = ref<any>(null),
  rowTarget = ref<any>(null),
  rowKind = ref<"reservation" | "warehouse" | "location" | "stale" | null>(null);
const warehouseDialog = ref(false),
  locationDialog = ref(false),
  movementDialog = ref(false),
  reservationDialog = ref(false),
  reconciliationDialog = ref(false),
  regularizationDialog = ref(false);
const reconciliationFilters = reactive<any>({
  warehouseId: null,
  productId: null,
  locationId: null,
  onlyMismatches: true,
});
const reconciliationAdvanced = ref(false);
const reconciliationProduct = ref<any>(null);
const reconciliationProductSuggestions = ref<any[]>([]);
const reconciliationHistoryDialog = ref(false);
const reconciliationHistoryScope = reactive<any>({});
const reconciliationHistory = ref<any[]>([]);
const regularizationScope = reactive<any>({});
const regularizationForm = reactive<any>({
  counted: null,
  reason: "",
  serialMode: "AUTO",
  serialCodes: [],
});
const regularizationPreview = ref<any>(null);
const generatedSerialsDialog = ref(false);
const generatedSerialsFilter = ref("");
const generatedSerials = reactive<{
  productCode: string;
  locationCode: string;
  codes: string[];
}>({ productCode: "", locationCode: "", codes: [] });
const filteredGeneratedSerials = computed(() => {
  const query = generatedSerialsFilter.value.trim().toLowerCase();
  return generatedSerials.codes
    .map((code, index) => ({ code, position: index + 1 }))
    .filter((item) => !query || item.code.toLowerCase().includes(query));
});
/** `null` hasta que llegan: un cero solo se enseña si lo dice el servidor. */
const stats = reactive<Record<"warehouses" | "locations" | "productsWithStock" | "activeReservations", number | null>>({
  warehouses: null,
  locations: null,
  productsWithStock: null,
  activeReservations: null,
});
/** De la ubicación de laboratorio solo mete y saca Calidad: no se ofrece para movimientos ni reservas. */
const movableLocations = computed(() => options.locations.filter((l) => !l.laboratory));
const options = reactive<{ warehouses: any[]; locations: any[] }>({
  warehouses: [],
  locations: [],
});
const warehouseForm = reactive<any>({}),
  locationForm = reactive<any>({}),
  movementForm = reactive<any>({}),
  reservationForm = reactive<any>({});
const serialSettings = reactive({
  prefix: "SER",
  separator: "-",
  includeYear: true,
  resetAnnually: true,
  padding: 8,
  nextNumber: 1,
});
const locationTypes = [
  { value: "RECEIVING", label: "Recepción" },
  { value: "STORAGE", label: "Almacenamiento" },
  { value: "PRODUCTION", label: "Producción / curso" },
  { value: "QUALITY", label: "Control de calidad" },
  { value: "SHIPPING", label: "Expediciones" },
  { value: "QUARANTINE", label: "Cuarentena / bloqueado" },
  { value: "EXTERNAL", label: "Ubicación externa" },
];
const sourceMovementTypes = ["TRANSFER", "ISSUE", "ADJUSTMENT_OUT"];
const destinationMovementTypes = ["OPENING", "RETURN", "TRANSFER", "ADJUSTMENT_IN"];
const serialEntryModes = [
  { value: "AUTO", label: "Generar automáticamente" },
  { value: "MANUAL", label: "Introducir o escanear las series" },
];
const movementNeedsSource = computed(() =>
  sourceMovementTypes.includes(movementForm.type),
);
const movementNeedsDestination = computed(() =>
  destinationMovementTypes.includes(movementForm.type),
);
const movementUsesSerial = computed(
  () => !!movementForm.product?.serialTracking,
);
const movementUsesLot = computed(() => !!movementForm.product?.lotTracking);
/**
 * La cantidad se valida tal y como se ha escrito, con la regla de la unidad del producto elegido (Unidad: entera; kg, m…: hasta 6 decimales).
 * Se revalida al cambiar de producto sin tocar el texto: nunca se corrige en silencio, se muestra el error y se bloquea el registro.
 */
const movementQuantityCheck = computed(() =>
  checkMovementQuantity(movementForm.quantity, ruleOfProduct(movementForm.product)),
);
const movementQuantityError = computed(() => {
  const check = movementQuantityCheck.value;
  if (!check.ok) return check.error;
  if (movementUsesSerial.value && !/^\d+$/.test(check.value))
    return "Un artículo con serie sólo admite cantidades enteras.";
  return "";
});
/** Cómo se leerá lo escrito cuando no coincide con el texto (p. ej. «0.5» → «0,5»): así no hay lecturas ocultas. */
const movementQuantityHint = computed(() => {
  const check = movementQuantityCheck.value;
  if (!check.ok) return "";
  return check.display !== String(movementForm.quantity ?? "").trim() ? `Se registrará ${check.display}.` : "";
});
const movementSerialCount = computed(() => {
  const check = movementQuantityCheck.value;
  return check.ok && /^\d+$/.test(check.value) ? Number(check.value) : 0;
});
const movementAutoGeneratesSerials = computed(
  () =>
    movementUsesSerial.value &&
    !movementNeedsSource.value &&
    movementForm.serialMode === "AUTO",
);
const regularizationAutoGenerates = computed(
  () => regularizationForm.serialMode === "AUTO",
);
const regularizationUnits = computed(() => {
  const pending = Number(regularizationScope.pending);
  return Number.isInteger(pending) && pending > 0 ? pending : 0;
});
const movementDestinationType = computed(
  () =>
    options.locations.find(
      (location: any) => location.id === movementForm.destinationLocationId,
    )?.type || "",
);
const movementSerialDestinationHelp = computed(() => {
  switch (movementDestinationType.value) {
    case "STORAGE":
    case "SHIPPING":
      return "Las series quedarán disponibles al registrar el movimiento.";
    case "RECEIVING":
      return "Las series quedarán en recepción hasta trasladarlas a una ubicación utilizable.";
    case "PRODUCTION":
      return "Las series quedarán en producción y todavía no estarán disponibles para reserva o salida.";
    case "QUALITY":
    case "QUARANTINE":
      return "Las series quedarán bloqueadas hasta trasladarlas a una ubicación utilizable.";
    case "EXTERNAL":
      return "Las series quedarán en ubicación externa y no se considerarán disponibles.";
    default:
      return "El estado de las series se calculará según la ubicación de destino.";
  }
});
const serialSettingsPreview = computed(() => {
  const separator = serialSettings.separator || "";
  const year = serialSettings.includeYear
    ? `${new Date().getFullYear()}${separator}`
    : "";
  return `${String(serialSettings.prefix || "SER").toUpperCase()}${separator}${year}${String(serialSettings.nextNumber || 1).padStart(serialSettings.padding || 8, "0")}`;
});
const reservationSources = [
  { value: "MANUAL", label: "Manual" },
  { value: "SALES_ORDER", label: "Pedido de venta" },
  { value: "MANUFACTURING_ORDER", label: "Orden de fabricación" },
  { value: "TRANSFER", label: "Transferencia" },
];
const kpis = computed(() => [
  {
    label: "Almacenes activos",
    value: stats.warehouses,
    detail: "Centros disponibles",
    icon: "pi pi-warehouse",
    css: "green",
  },
  {
    label: "Ubicaciones activas",
    value: stats.locations,
    detail: "Zonas y posiciones",
    icon: "pi pi-map-marker",
    css: "blue",
  },
  {
    label: "Productos con movimientos",
    value: stats.productsWithStock,
    detail: "Con historial de almacén",
    icon: "pi pi-box",
    css: "purple",
  },
  {
    label: "Reservas activas",
    value: stats.activeReservations,
    detail: "Cantidad comprometida",
    icon: "pi pi-lock",
    css: "orange",
  },
]);
const warehouseFilterOptions = computed(() => [
  { value: null, label: "Todos los almacenes" },
  ...options.warehouses.map((w) => ({ value: w.id, label: w.label })),
]);
const reconciliationLocationOptions = computed(() =>
  options.locations.filter(
    (l) =>
      reconciliationFilters.warehouseId == null ||
      l.warehouseId === reconciliationFilters.warehouseId,
  ),
);
const reconciliationWarehouseLabel = computed(
  () =>
    warehouseFilterOptions.value.find(
      (w) => w.value === reconciliationFilters.warehouseId,
    )?.label ?? "",
);
const reconciliationLocationLabel = computed(
  () =>
    reconciliationLocationOptions.value.find(
      (l) => l.id === reconciliationFilters.locationId,
    )?.label ?? "",
);
const hasReconciliationFilters = computed(
  () =>
    reconciliationFilters.warehouseId != null ||
    reconciliationFilters.productId != null ||
    reconciliationFilters.locationId != null,
);
const reconciliationHistoryTitle = computed(() =>
  reconciliationHistoryScope.productCode
    ? `Historial · ${reconciliationHistoryScope.productCode} · ${
        reconciliationHistoryScope.locationCode || ""
      }`
    : "Historial del ámbito",
);
const locationParentOptions = computed(() =>
  options.locations.filter(
    (l) =>
      l.warehouseId === locationForm.warehouseId && l.id !== locationForm.pkid,
  ),
);
const fmt = (v: any) => Number(v || 0).toLocaleString("es-ES");
const qty = (v: any) =>
  Number(v || 0).toLocaleString("es-ES", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  });
// ---- Existencias: barra de disponibilidad y desglose en Popover ----
const serialTrace = ref<InstanceType<typeof PopTrazaSerie>>();
const serialCertificates = ref<InstanceType<typeof PopCertificadosSerie>>();
/** La columna de certificados solo existe si la instalación los usa: el Back no los manda si no. */
const withCertificates = ref(false);
const onSerials = (rows: { certificates?: SerialCertificate[] | null }[]) => { if (rows?.some((row) => row.certificates)) withCertificates.value = true; };
const stockPopover = ref<InstanceType<typeof Popover>>();
const stockPopoverRow = ref<any>(null);
function toggleStockPopover(event: Event, row: any) {
  if (stockPopoverRow.value?.stockKey === row.stockKey && (stockPopover.value as any)?.visible) {
    stockPopover.value?.hide();
    return;
  }
  stockPopoverRow.value = row;
  stockPopover.value?.show(event);
  void loadStockReservations(row);
}
const confirm = useConfirm();
const staleTotal = ref(0);
const staleItems = ref<any[]>([]);
const staleLoading = ref(false);
const staleDialog = ref(false);
async function loadStale() {
  if (!canConsult.value) return;
  try {
    const { data } = await axios.get(
      backendUrl("/WebGetWarehouseStaleReservations"),
      auth.portalRequestConfig(),
    );
    staleTotal.value = Number(data?.total || 0);
    staleItems.value = data?.items || [];
  } catch {
    /* El aviso es opcional: sin él, Reservas sigue funcionando igual. */
  }
}
async function openStaleReservations() {
  staleDialog.value = true;
  staleLoading.value = true;
  await loadStale();
  staleLoading.value = false;
}
function confirmReleaseStale(row: any) {
  confirm.require({
    header: "Liberar reserva",
    message: `Se liberará la reserva de ${row.productCode}${row.serialCode ? ` (serie ${row.serialCode})` : ""}. ${row.reasonText}`,
    icon: "pi pi-unlock",
    acceptLabel: "Liberar",
    rejectLabel: "Cancelar",
    accept: async () => {
      await releaseReservation(row);
      if (!staleItems.value.length) staleDialog.value = false;
    },
  });
}
const stockReservations = ref<any[]>([]);
const reservationStatusOptions = [
  { label: "Todas las reservas", value: "" },
  { label: "Activas", value: "ACTIVE" },
  { label: "Liberadas", value: "RELEASED" },
];
const stockReservationsLoading = ref(false);
/** Las reservas del mismo pedido/OF se agrupan en una sola línea con sus series, para que la lista no crezca una línea por serie. */
const groupedReservations = computed(() => {
  const groups = new Map<string, { key: string; title: string; customer: string; quantity: number; serials: string[] }>();
  for (const r of stockReservations.value) {
    const title = r.orderCode ? `Pedido ${r.orderCode}` : r.manufacturingCode ? `OF ${r.manufacturingCode}` : r.sourceCode || "Reserva manual";
    const key = `${title}|${r.customer ?? ""}`;
    let g = groups.get(key);
    if (!g) { g = { key, title, customer: r.customer ?? "", quantity: 0, serials: [] }; groups.set(key, g); }
    g.quantity += Number(r.quantity) || 0;
    if (r.serialCode) g.serials.push(String(r.serialCode));
  }
  return [...groups.values()];
});
/** A qué pedido/cliente (o OF) está reservado lo que se ve como «Reservado» en la ubicación. */
async function loadStockReservations(row: any) {
  stockReservations.value = [];
  if (!(Number(row.reserved) > 0)) return;
  stockReservationsLoading.value = true;
  try {
    const { data } = await axios.get(backendUrl("/WebGetWarehouseStockReservations"), {
      params: { productId: row.productId, locationId: row.locationId, lotId: row.lotId ?? undefined },
      ...(auth.portalRequestConfig as any),
    });
    if (stockPopoverRow.value?.stockKey === row.stockKey) stockReservations.value = data?.reservations ?? [];
  } catch {
    stockReservations.value = [];
  } finally {
    stockReservationsLoading.value = false;
  }
}
/** Lo que se puede usar: lo retenido por certificados está en la ubicación, pero todavía no cuenta como disponible. */
const usable = (row: any) => { const free = Number(row.available || 0), held = Number(row.retained || 0); return held > 0 ? Math.max(0, free - held) : free; };
const sentence = (t: any) => (t ? String(t).charAt(0).toUpperCase() + String(t).slice(1) : "");
const retainedStep = (step: string) => (({ RESERVE: "No se puede reservar ni usar.", RELEASE: "Se puede reservar, pero no llevar al taller.", CONSUME: "Se puede reservar, pero no consumir ni entregar.", SHIP: "Se puede usar en fabricación, pero no entregar." }) as Record<string, string>)[step] ?? "";
const popTotal = (value: any) => (value == null ? "—" : qty(value));
/** Porcentajes de la barra: disponible (verde) y reservado (ámbar) sobre el físico de la ubicación. */
function stockPercent(row: any) {
  const physical = Number(row.physical || 0);
  if (physical <= 0) return { available: 0, reserved: 0 };
  const reserved = Math.min(physical, Math.max(0, Number(row.reserved || 0)));
  const available = Math.min(physical - reserved, Math.max(0, usable(row)));
  return { available: (available / physical) * 100, reserved: (reserved / physical) * 100 };
}
const stockLevelClass = (row: any) =>
  usable(row) <= 0 ? "is-empty" : Number(row.reserved) > 0 || Number(row.retained) > 0 ? "is-partial" : "is-ok";
const movementLabel = (v: string) =>
  MOVEMENT_TYPES.find((x) => x.value === v)?.label || v;
const locationTypeLabel = (v: string) =>
  locationTypes.find((x) => x.value === v)?.label || v;
const serialStatusLabels: Record<string, string> = {
  AVAILABLE: "Disponible",
  RESERVED: "Reservado",
  GENERATED: "Generado",
  RECEIVING: "En recepción",
  IN_PRODUCTION: "En producción",
  EXTERNAL: "En ubicación externa",
  LABORATORY: "En laboratorio",
  BLOCKED: "Bloqueado",
  CONSUMED: "Consumido",
  UNVERIFIED: "Sin verificar",
};
const serialStatusLabel = (value: string) =>
  serialStatusLabels[value] || "Sin verificar";
const serialStatusClass = (value: string) =>
  String(value || "UNVERIFIED").toLowerCase();
const message = (e: any, fallback: string) =>
  typeof e?.response?.data === "string" ? e.response.data : fallback;
const notify = (severity: string, summary: string, detail: string) =>
  toast.add({ severity, summary, detail, life: 5000 });
const loadError = (what: string, e: any) =>
  notify(
    "error",
    `No se pudieron cargar ${what}`,
    message(e, "Revisa la conexión con el servidor."),
  );
function refreshReconciliation() {
  reconciliationTable.value?.refreshFromStart?.(false);
}
function reconciliationFilterChanged() {
  // Si la ubicación deja de pertenecer al almacén elegido, se descarta.
  if (
    reconciliationFilters.locationId &&
    !reconciliationLocationOptions.value.some(
      (l) => l.id === reconciliationFilters.locationId,
    )
  ) {
    reconciliationFilters.locationId = null;
  }
  refreshReconciliation();
}
async function searchReconciliationProducts(event: any) {
  try {
    reconciliationProductSuggestions.value =
      (
        await axios.get(backendUrl("/WebSearchWarehouseProducts"), {
          ...auth.portalRequestConfig(),
          params: { query: event.query || "" },
        })
      ).data || [];
  } catch {
    reconciliationProductSuggestions.value = [];
  }
}
function onReconciliationProductSelected() {
  reconciliationFilters.productId = reconciliationProduct.value?.id ?? null;
  refreshReconciliation();
}
function clearReconciliationProduct() {
  reconciliationProduct.value = null;
  reconciliationFilters.productId = null;
  refreshReconciliation();
}
function clearReconciliationWarehouse() {
  reconciliationFilters.warehouseId = null;
  reconciliationFilterChanged();
}
function clearReconciliationLocation() {
  reconciliationFilters.locationId = null;
  refreshReconciliation();
}
function openReconciliation(scope?: any) {
  reconciliationFilters.warehouseId =
    scope?.warehouseId ?? warehouseFilter.value ?? null;
  reconciliationFilters.productId = scope?.productId ?? null;
  reconciliationFilters.locationId = scope?.locationId ?? null;
  reconciliationFilters.onlyMismatches = true;
  reconciliationProduct.value = scope?.productId
    ? {
        id: scope.productId,
        code: scope.productCode,
        description: scope.productDescription,
        label: `${scope.productCode} — ${scope.productDescription}`,
      }
    : null;
  reconciliationAdvanced.value = Boolean(scope?.locationId);
  reconciliationHistory.value = [];
  reconciliationHistoryDialog.value = false;
  reconciliationDialog.value = true;
  setTimeout(() => reconciliationTable.value?.refreshFromStart?.(false));
}
function clearReconciliationScope() {
  reconciliationFilters.warehouseId = null;
  reconciliationFilters.productId = null;
  reconciliationFilters.locationId = null;
  reconciliationProduct.value = null;
  refreshReconciliation();
}
async function loadReconciliationHistory(scope: any) {
  Object.assign(reconciliationHistoryScope, scope);
  reconciliationHistory.value = [];
  reconciliationHistoryDialog.value = true;
  try {
    const { data } = await axios.get(
      backendUrl("/WebGetWarehouseStockReconciliationHistory"),
      {
        ...auth.portalRequestConfig(),
        params: {
          productId: scope.productId,
          locationId: scope.locationId,
          lotId: scope.lotId || undefined,
        },
      },
    );
    reconciliationHistory.value = data || [];
  } catch (e) {
    loadError("el historial de conciliación", e);
  }
}
function openSerialRegularization(scope: any) {
  Object.assign(regularizationScope, scope);
  Object.assign(regularizationForm, {
    counted: Number(scope.physical),
    reason: "",
    serialMode: "AUTO",
    serialCodes: Array.from({ length: Number(scope.pending) }, () => ""),
  });
  regularizationPreview.value = null;
  regularizationDialog.value = true;
}
function regularizationPayload() {
  const auto = regularizationAutoGenerates.value;
  return {
    productId: regularizationScope.productId,
    locationId: regularizationScope.locationId,
    lotId: regularizationScope.lotId || null,
    counted: regularizationForm.counted,
    reason: regularizationForm.reason,
    autoGenerateSerials: auto,
    serialCodes: auto ? [] : regularizationForm.serialCodes,
  };
}
function copyGeneratedSerials() {
  const text = generatedSerials.codes.join("\n");
  navigator.clipboard
    .writeText(text)
    .then(() =>
      notify(
        "success",
        "Series copiadas",
        `${generatedSerials.codes.length} serie(s) copiada(s) al portapapeles.`,
      ),
    )
    .catch(() =>
      notify(
        "warn",
        "No se pudo copiar",
        "Selecciona las series y cópialas manualmente.",
      ),
    );
}
function printGeneratedSerials() {
  const win = window.open("", "_blank", "width=720,height=900");
  if (!win) {
    notify(
      "warn",
      "No se pudo abrir la impresión",
      "Permite las ventanas emergentes para imprimir las series.",
    );
    return;
  }
  const doc = win.document;
  doc.title = "Series generadas";
  const style = doc.createElement("style");
  style.textContent =
    "body{font-family:Arial,sans-serif;margin:24px}h1{font-size:16px}" +
    ".s{display:inline-block;margin:6px;padding:10px 14px;border:1px solid #333;" +
    "border-radius:4px;font:600 15px monospace}";
  doc.head.appendChild(style);
  const title = doc.createElement("h1");
  title.textContent = `${generatedSerials.productCode} · ${generatedSerials.locationCode}`;
  doc.body.appendChild(title);
  for (const code of generatedSerials.codes) {
    const item = doc.createElement("div");
    item.className = "s";
    item.textContent = code;
    doc.body.appendChild(item);
  }
  win.focus();
  win.print();
}
async function previewRegularization() {
  saving.value = true;
  try {
    const { data } = await axios.post(
      backendUrl("/WebPreviewWarehouseSerialReconciliation"),
      regularizationPayload(),
      auth.portalRequestConfig(),
    );
    regularizationPreview.value = data;
  } catch (e) {
    notify(
      "error",
      "No se puede preparar la regularización",
      message(e, "Revisa el recuento, las reservas y las series."),
    );
  } finally {
    saving.value = false;
  }
}
async function confirmRegularization() {
  saving.value = true;
  try {
    const auto = regularizationAutoGenerates.value;
    const { data } = await axios.post(
      backendUrl("/WebConfirmWarehouseSerialReconciliation"),
      {
        ...regularizationPayload(),
        snapshot: regularizationPreview.value?.snapshot,
      },
      auth.portalRequestConfig(),
    );
    notify(
      "success",
      "Series regularizadas",
      "Las series se vincularon al stock existente sin crear movimientos.",
    );
    const codes: string[] = data?.serialCodes || [];
    if (auto && codes.length) {
      Object.assign(generatedSerials, {
        productCode: regularizationScope.productCode,
        locationCode: regularizationScope.locationCode,
        codes,
      });
      serialSettings.nextNumber += codes.length;
      generatedSerialsFilter.value = "";
      generatedSerialsDialog.value = true;
    }
    regularizationDialog.value = false;
    regularizationPreview.value = null;
    reconciliationTable.value?.refresh(false);
    stockTable.value?.refresh(false);
    serialTable.value?.refresh(false);
  } catch (e) {
    regularizationPreview.value = null;
    notify(
      "error",
      "No se pudo regularizar",
      message(e, "El stock pudo cambiar. Genera una nueva vista previa."),
    );
  } finally {
    saving.value = false;
  }
}
async function loadOptions() {
  const { data } = await axios.get(
    backendUrl("/WebGetWarehouseOptions"),
    auth.portalRequestConfig(),
  );
  options.warehouses = data?.warehouses || [];
  options.locations = data?.locations || [];
}
async function loadSerialSettings() {
  if (!canConsult.value) return;
  const { data } = await axios.get(
    backendUrl("/WebGetWarehouseSerialSettings"),
    auth.portalRequestConfig(),
  );
  Object.assign(serialSettings, {
    prefix: data?.prefix || "SER",
    separator: data?.separator ?? "-",
    includeYear: data?.includeYear !== false,
    resetAnnually: data?.resetAnnually !== false,
    padding: Number(data?.padding || 8),
    nextNumber: Number(data?.nextNumber || 1),
  });
}
async function saveSerialSettings() {
  saving.value = true;
  try {
    const { data } = await axios.post(
      backendUrl("/WebSaveWarehouseSerialSettings"),
      serialSettings,
      auth.portalRequestConfig(),
    );
    Object.assign(serialSettings, data || {});
    notify(
      "success",
      "Numeración guardada",
      `Las nuevas series utilizarán el prefijo ${serialSettings.prefix}.`,
    );
  } catch (e) {
    notify(
      "error",
      "No se pudo guardar la numeración",
      message(e, "Revisa el prefijo y el formato indicado."),
    );
  } finally {
    saving.value = false;
  }
}
async function loadStats() {
  if (!canConsult.value) return;
  try {
    Object.assign(
      stats,
      (
        await axios.get(
          backendUrl("/WebGetWarehouseStatistics"),
          auth.portalRequestConfig(),
        )
      ).data || {},
    );
  } catch {
    /* El módulo sigue disponible sin indicadores. */
  }
}
async function searchProducts(event: any) {
  try {
    productSuggestions.value =
      (
        await axios.get(backendUrl("/WebSearchWarehouseProducts"), {
          ...auth.portalRequestConfig(),
          params: { query: event.query || "" },
        })
      ).data || [];
  } catch {
    productSuggestions.value = [];
  }
}
/** Series elegibles para la fila `index`: las disponibles que no estén ya elegidas en otra fila. */
function serialOptionsFor(index: number) {
  const taken = new Set(
    (movementForm.serialCodes || [])
      .filter((_: any, i: number) => i !== index)
      .map((code: any) => String(code || "")),
  );
  return availableSerialOptions.value.filter(
    (option: any) => !taken.has(String(option.serialCode)),
  );
}
/** Quita las series elegidas que ya no figuran entre las disponibles (p. ej. al cambiar el origen). */
function pruneUnavailableSerials() {
  const known = new Set(availableSerialOptions.value.map((o: any) => o.serialCode));
  movementForm.serialCodes = (movementForm.serialCodes || []).map((code: any) =>
    code && known.has(code) ? code : "",
  );
}
async function loadAvailableSerials() {
  const productId = movementForm.product?.id;
  const locationId = movementForm.sourceLocationId;
  if (!canConsult.value || !movementNeedsSource.value || !movementUsesSerial.value || !productId) {
    availableSerialOptions.value = [];
    return;
  }
  const request = ++availableSerialRequest;
  loadingAvailableSerials.value = true;
  try {
    const { data } = await axios.get(
      backendUrl("/WebGetWarehouseAvailableSerials"),
      {
        ...auth.portalRequestConfig(),
        params: {
          productId,
          locationId: locationId || undefined,
          lotCode: movementForm.lotCode || undefined,
          movementType: movementForm.type || undefined,
          size: Math.max(500, movementSerialCount.value || 0),
        },
      },
    );
    if (request === availableSerialRequest) {
      availableSerialOptions.value = (data?.content || [])
        .filter((row: any) => Number(row.available) > 0)
        .map((row: any) => ({
          ...row,
          label: `${row.serialCode} — ${row.warehouseCode} / ${row.locationCode}`,
        }));
      pruneUnavailableSerials();
    }
  } catch {
    if (request === availableSerialRequest) availableSerialOptions.value = [];
  } finally {
    if (request === availableSerialRequest) {
      loadingAvailableSerials.value = false;
    }
  }
}
function openWarehouse(data?: any) {
  Object.assign(warehouseForm, {
    pkid: data?.pkid || null,
    code: data?.code || "",
    name: data?.name || "",
    description: data?.description || "",
    defaultWarehouse: !!data?.defaultWarehouse,
  });
  warehouseDialog.value = true;
}
function openLocation(data?: any) {
  Object.assign(locationForm, {
    pkid: data?.pkid || null,
    warehouseId: data?.warehouseId || options.warehouses[0]?.id || null,
    parentId: data?.parentId || null,
    code: data?.code || "",
    name: data?.name || "",
    type: data?.type || "STORAGE",
  });
  locationDialog.value = true;
}
function openMovement() {
  Object.assign(movementForm, {
    type: allowedMovementTypes.value[0]?.value ?? "",
    product: null,
    sourceLocationId: null,
    destinationLocationId: null,
    quantity: "1",
    lotCode: "",
    serialMode: "AUTO",
    serialCodes: [],
    referenceCode: "",
    notes: "",
  });
  availableSerialOptions.value = [];
  movementDialog.value = true;
}
function syncMovementSerials() {
  if (
    !movementUsesSerial.value ||
    !movementSerialCount.value ||
    movementAutoGeneratesSerials.value
  ) {
    movementForm.serialCodes = [];
    return;
  }
  const current = Array.isArray(movementForm.serialCodes)
    ? movementForm.serialCodes
    : [];
  movementForm.serialCodes = Array.from(
    { length: movementSerialCount.value },
    (_, index) => current[index] || "",
  );
}
watch(
  () => [
    movementForm.product?.id,
    movementForm.product?.serialTracking,
    movementForm.quantity,
    movementForm.serialMode,
    movementForm.type,
  ],
  syncMovementSerials,
);
watch(
  () => movementForm.type,
  () => {
    if (!movementNeedsSource.value) movementForm.sourceLocationId = null;
    if (!movementNeedsDestination.value)
      movementForm.destinationLocationId = null;
    if (movementNeedsSource.value) movementForm.serialMode = "MANUAL";
  },
);
watch(
  () => [movementForm.product?.id, movementForm.lotCode, movementForm.type],
  () => {
    movementForm.serialCodes = [];
    availableSerialOptions.value = [];
    // Los campos de serie deben existir desde el principio, sin tocar la cantidad.
    syncMovementSerials();
    loadAvailableSerials();
  },
);
watch(
  () => movementForm.sourceLocationId,
  () => loadAvailableSerials(),
);
// Al elegir la primera serie se infiere el origen; las demás quedan limitadas a esa misma ubicación.
watch(
  () => [...(movementForm.serialCodes || [])],
  (codes) => {
    if (!movementNeedsSource.value || movementForm.sourceLocationId) return;
    const first = codes.find((code: any) => !!code);
    const match = availableSerialOptions.value.find(
      (option: any) => option.serialCode === first,
    );
    if (match) movementForm.sourceLocationId = match.locationId;
  },
);
watch(
  () => serialSettings.includeYear,
  (includeYear) => {
    if (!includeYear) serialSettings.resetAnnually = false;
  },
);
watch(
  () => regularizationForm.serialMode,
  () => {
    regularizationPreview.value = null;
  },
);
function openReservation() {
  Object.assign(reservationForm, {
    product: null,
    locationId: null,
    quantity: 1,
    lotCode: "",
    serialCode: "",
    sourceType: "MANUAL",
    sourceCode: "",
  });
  reservationDialog.value = true;
}
async function perform(
  action: () => Promise<any>,
  success: string,
  after: (response?: any) => void,
) {
  saving.value = true;
  try {
    const response = await action();
    notify("success", success, "Los datos se han actualizado correctamente.");
    after(response);
    await Promise.all([loadOptions(), loadStats()]);
  } catch (e) {
    notify(
      "error",
      "No se pudo completar la operación",
      message(e, "Revisa los datos indicados."),
    );
  } finally {
    saving.value = false;
  }
}
const saveWarehouse = () =>
  perform(
    () =>
      axios.post(
        backendUrl("/WebSaveWarehouse"),
        warehouseForm,
        auth.portalRequestConfig(),
      ),
    "Almacén guardado",
    () => {
      warehouseDialog.value = false;
      warehouseTable.value?.refresh(false);
    },
  );
const saveLocation = () =>
  perform(
    () =>
      axios.post(
        backendUrl("/WebSaveWarehouseLocation"),
        locationForm,
        auth.portalRequestConfig(),
      ),
    "Ubicación guardada",
    () => {
      locationDialog.value = false;
      locationTable.value?.refresh(false);
    },
  );
const saveMovement = () => {
  if (movementQuantityError.value) {
    notify("warn", "Cantidad no válida", movementQuantityError.value);
    return;
  }
  if (
    movementNeedsSource.value &&
    !movementForm.sourceLocationId &&
    !(canConsult.value && movementUsesSerial.value && (movementForm.serialCodes || []).some((c: any) => !!c))
  ) {
    notify("warn", "Falta el origen", "Selecciona la ubicación de origen o la serie que sale.");
    return;
  }
  if (
    movementNeedsSource.value &&
    movementNeedsDestination.value &&
    movementForm.sourceLocationId === movementForm.destinationLocationId
  ) {
    notify(
      "warn",
      "Ubicaciones incorrectas",
      "El origen y el destino deben ser distintos.",
    );
    return;
  }
  if (movementUsesSerial.value && !movementAutoGeneratesSerials.value) {
    const serials = (movementForm.serialCodes || []).map((value: any) =>
      String(value || "").trim(),
    );
    if (
      serials.length !== movementSerialCount.value ||
      serials.some((value: string) => !value)
    ) {
      notify(
        "warn",
        "Faltan números de serie",
        "Introduce una serie diferente para cada unidad.",
      );
      return;
    }
    if (
      new Set(serials.map((value: string) => value.toUpperCase())).size !==
      serials.length
    ) {
      notify(
        "warn",
        "Series repetidas",
        "Cada unidad debe tener un número de serie diferente.",
      );
      return;
    }
  }
  const checked = movementQuantityCheck.value;
  if (!checked.ok) return;
  perform(
    () =>
      axios.post(
        backendUrl("/WebSaveWarehouseMovement"),
        {
          ...movementForm,
          // El número exacto que se ha validado (punto decimal); el servidor lo vuelve a validar con la unidad guardada del producto.
          quantity: checked.value,
          productId: movementForm.product?.id,
          referenceType: "MANUAL",
          autoGenerateSerials: movementAutoGeneratesSerials.value,
        },
        auth.portalRequestConfig(),
      ),
    "Movimiento registrado",
    (response: any) => {
      movementDialog.value = false;
      movementTable.value?.refresh(false);
      stockTable.value?.refresh(false);
      serialTable.value?.refresh(false);
      const generated = response?.data?.serialCodes || [];
      if (movementAutoGeneratesSerials.value && generated.length) {
        notify(
          "success",
          `${generated.length} serie(s) generada(s)`,
          generated.join(", "),
        );
        serialSettings.nextNumber += generated.length;
      }
    },
  );
};
const saveReservation = () => {
  if (!(Number(reservationForm.quantity) > 0)) {
    notify("warn", "Cantidad no válida", "La cantidad debe ser mayor que cero.");
    return;
  }
  return saveReservationRequest();
};
const saveReservationRequest = () =>
  perform(
    () =>
      axios.post(
        backendUrl("/WebSaveWarehouseReservation"),
        { ...reservationForm, productId: reservationForm.product?.id },
        auth.portalRequestConfig(),
      ),
    "Reserva creada",
    () => {
      reservationDialog.value = false;
      reservationTable.value?.refresh(false);
      stockTable.value?.refresh(false);
      serialTable.value?.refresh(false);
    },
  );
async function toggleWarehouse(data: any) {
  try {
    await axios.post(
      backendUrl(`/WebToggleWarehouse/${data.pkid}`),
      {},
      auth.portalRequestConfig(),
    );
    warehouseTable.value?.refresh(false);
    await loadOptions();
  } catch (e) {
    notify(
      "warn",
      "No se pudo cambiar el almacén",
      message(e, "Revisa sus dependencias."),
    );
  }
}
async function toggleLocation(data: any) {
  try {
    await axios.post(
      backendUrl(`/WebToggleWarehouseLocation/${data.pkid}`),
      {},
      auth.portalRequestConfig(),
    );
    locationTable.value?.refresh(false);
    await loadOptions();
  } catch (e) {
    notify(
      "warn",
      "No se pudo cambiar la ubicación",
      message(e, "Revisa sus ubicaciones hijas."),
    );
  }
}
async function releaseReservation(data: any) {
  try {
    await axios.post(
      backendUrl(`/WebReleaseWarehouseReservation/${data.pkid}`),
      {},
      auth.portalRequestConfig(),
    );
    reservationTable.value?.refresh(false);
    stockTable.value?.refresh(false);
    serialTable.value?.refresh(false);
    await loadStats();
    await loadStale();
    notify(
      "success",
      "Reserva liberada",
      "La cantidad vuelve a estar disponible.",
    );
  } catch (e) {
    notify(
      "error",
      "No se pudo liberar",
      message(e, "La reserva ya no está activa."),
    );
  }
}
const tableMenuItems = computed(() => [
  ...(menuTable.value === serialTable.value && serialTable.value
    ? [
        {
          label: serialSelection.value.length
            ? `Imprimir etiquetas (${serialSelection.value.length})`
            : "Imprimir etiquetas de las series seleccionadas",
          icon: "pi pi-print",
          command: printSelectedSerialLabels,
        },
        { separator: true },
      ]
    : []),
  {
    label: "Refrescar",
    icon: "pi pi-refresh",
    command: () => menuTable.value?.refresh(false),
  },
  {
    label: "Exportar Excel",
    icon: "pi pi-file-excel",
    command: () => menuTable.value?.exportToExcel?.(),
  },
]);
const openTableMenu = (event: Event, table: any) => {
  menuTable.value = table;
  tableMenu.value?.toggle(event);
};
const rowMenuItems = computed(() => {
  const row = rowTarget.value;
  if (!row) return [];
  if (rowKind.value === "stale") {
    return [
      {
        label: "Liberar reserva",
        icon: "pi pi-unlock",
        command: () => confirmReleaseStale(row),
      },
    ];
  }
  if (rowKind.value === "reservation") {
    return [
      {
        label: "Liberar reserva",
        icon: "pi pi-unlock",
        command: () => releaseReservation(row),
      },
    ];
  }
  if (rowKind.value === "warehouse") {
    return [
      {
        label: "Editar almacén",
        icon: "pi pi-pencil",
        command: () => openWarehouse(row),
      },
      {
        label: row.active ? "Desactivar almacén" : "Activar almacén",
        icon: row.active ? "pi pi-eye-slash" : "pi pi-eye",
        disabled: !!row.defaultWarehouse,
        command: () => toggleWarehouse(row),
      },
    ];
  }
  return [
    {
      label: "Editar ubicación",
      icon: "pi pi-pencil",
      command: () => openLocation(row),
    },
    {
      label: row.active ? "Desactivar ubicación" : "Activar ubicación",
      icon: row.active ? "pi pi-eye-slash" : "pi pi-eye",
      command: () => toggleLocation(row),
    },
  ];
});
function openRowMenu(
  event: Event,
  kind: "reservation" | "warehouse" | "location" | "stale",
  row: any,
) {
  rowKind.value = kind;
  rowTarget.value = row;
  rowMenu.value?.toggle(event);
}
/** Solo hacen falta para elegir ubicación, y las pide quien puede entrar en Almacén. */
onMounted(() => loadOptions().catch((e) => loadError("la configuración de almacén", e)));
watch(
  canConsult,
  (allowed) => {
    if (!allowed) return;
    void loadStats();
    void loadStale();
    loadSerialSettings().catch((e) => loadError("la numeración de series", e));
  },
  { immediate: true },
);
</script>

<style scoped>
.reservation-curing {
  display: block;
  margin-top: 0.25rem;
  color: #764300;
  white-space: normal;
}
.warehouse-page {
  width: 100%;
  padding: 18px 16px 94px;
  color: #243044;
  background: linear-gradient(180deg, #f4fbf8 0%, #fff 30%);
}
.reconciliation-link {
  padding: 0.2rem 0.45rem;
}
.reconciliation-layout {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  height: 100%;
  min-height: 0;
}
.reconciliation-filters {
  padding: 0.85rem 0.95rem;
  border: 1px solid #e3e8d2;
  border-radius: 12px;
  background: #fbfdf6;
}
.filter-row {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 0.9rem;
}
.filter-row--advanced {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px dashed #e3e8d2;
}
.filter-product {
  width: min(360px, 100%);
}
.filter-warehouse {
  width: 230px;
}
.filter-location {
  width: 300px;
}
.filter-switches {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  margin-left: auto;
}
.filter-switches > label {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  white-space: nowrap;
}
.filter-hint {
  padding-bottom: 0.55rem;
  color: #7d8797;
}
.filter-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: 0.7rem;
  padding-top: 0.7rem;
  border-top: 1px dashed #e3e8d2;
}
.filter-caption {
  color: #667085;
  font-size: 0.78rem;
  font-weight: 700;
}
.scope-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.18rem 0.55rem;
  border: 1px solid #dbe8b0;
  border-radius: 999px;
  background: #eef5d9;
  color: #4f6a0a;
  font-size: 0.74rem;
  font-weight: 700;
  white-space: nowrap;
}
.scope-chip--muted {
  border-color: #e3e8d2;
  background: #f3f5ee;
  color: #7d8797;
  font-weight: 600;
}
.scope-chip button {
  display: inline-flex;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 0.62rem;
}
.reconciliation-table-shell {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
}
.reconciliation-table-shell :deep(.table-container) {
  flex: 1 1 auto;
  min-height: 0;
}
.reconciliation-history {
  height: 100%;
}
.history-hint {
  margin: 0 0 0.65rem;
  color: #667085;
  font-size: 0.82rem;
}
.cell-subtitle {
  display: block;
  margin-top: 0.2rem;
  color: #667085;
  font-weight: 400;
}
.cell-subtitle--inline {
  margin-top: 0;
  font-size: 0.8rem;
}
.row-actions {
  display: flex;
  gap: 0.2rem;
}
.regularization-summary {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin: 1rem 0;
  padding: 1rem;
  border: 1px solid #dfe9c5;
  border-radius: 10px;
  background: #fbfdf6;
}
.preview-card {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin-top: 1rem;
  padding: 0.85rem 1rem;
  color: #245b28;
  background: #eef9ef;
  border-radius: 9px;
}
.dialog-note.warning {
  background: #fff8e6;
  color: #7a5411;
}
.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 15px 20px;
  border: 1px solid #d6ebe4;
  border-radius: 15px;
  background: #fff;
  box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055);
}
.toolbar-title {
  display: flex;
  align-items: center;
  gap: 14px;
}
.toolbar-icon {
  display: grid;
  width: 48px;
  height: 48px;
  place-items: center;
  border-radius: 12px;
  color: #fff;
  background: linear-gradient(135deg, #42b99b, #16846e);
  box-shadow: 0 7px 16px rgba(22, 132, 110, 0.22);
}
.breadcrumb {
  color: #8a93a2;
  font-size: 0.82rem;
  font-weight: 650;
}
.toolbar-title h1 {
  margin: 3px 0 0;
  font-size: 1.45rem;
}
.toolbar-title p {
  margin: 3px 0 0;
  color: #7d8797;
  font-size: 0.8rem;
}
.kpi-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin: 16px 0;
}
.kpi-card {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 14px 16px;
  border: 1px solid #e0e9e5;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 4px 14px rgba(31, 41, 55, 0.05);
}
.kpi-icon {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 11px;
  color: #fff;
}
.kpi-icon.green {
  background: linear-gradient(135deg, #42b99b, #16846e);
}
.kpi-icon.blue {
  background: linear-gradient(135deg, #38a4d8, #2875b6);
}
.kpi-icon.purple {
  background: linear-gradient(135deg, #8d78dc, #6250ad);
}
.kpi-icon.orange {
  background: linear-gradient(135deg, #e8a25c, #c96a1e);
}
.kpi-card > span:last-child {
  display: flex;
  min-width: 0;
  flex-direction: column;
}
.kpi-card strong {
  font-size: 1.25rem;
}
.kpi-card b {
  font-size: 0.8rem;
}
.kpi-card small {
  color: #87909e;
  font-size: 0.7rem;
}
.warehouse-tabs {
  border: 1px solid #dfe7e3;
  border-radius: 14px;
  background: #fff;
  overflow: hidden;
}
.warehouse-data-table {
  height: clamp(390px, calc(100vh - 390px), 650px);
}
.warehouse-master-table {
  height: clamp(390px, calc(100vh - 455px), 650px);
}
.warehouse-master-tabs {
  border: 1px solid #e1e9e5;
  border-radius: 12px;
  overflow: hidden;
}
.panel-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 12px;
}
.panel-intro h2 {
  margin: 0;
  font-size: 1rem;
}
.panel-intro p {
  margin: 3px 0 0;
  color: #7d8797;
  font-size: 0.78rem;
}
.warehouse-toolbar {
  margin-bottom: 12px;
  padding: 12px 16px;
  border: 1px solid #d6ebe4;
  border-radius: 12px;
  background: #fff;
}
.workspace-heading {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.workspace-heading span {
  color: #344054;
  font-size: 1rem;
  font-weight: 800;
}
.workspace-heading small {
  color: #8a93a2;
  font-size: 0.82rem;
}
.review-flag {
  margin-left: 8px;
  color: var(--p-orange-500, #f59e0b);
  cursor: help;
}
.code-pill {
  font-weight: 800;
  color: #52670b;
}
.cell-sub {
  display: block;
  margin-top: 3px;
  color: #87909e;
  font-size: 0.7rem;
}
.stock-meter {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  padding: 4px 6px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s;
}
.stock-meter:hover,
.stock-total:hover {
  background: #f1f7e2;
}
.stock-meter-head {
  display: flex;
  align-items: baseline;
  gap: 7px;
  flex-wrap: wrap;
}
.stock-available {
  font-size: 1.2rem;
  font-variant-numeric: tabular-nums;
}
.stock-available.is-ok {
  color: #1d7a4a;
}
.stock-available.is-partial {
  color: #b86e00;
}
.stock-available.is-empty {
  color: #c13838;
}
.stock-meter-text {
  color: #778192;
  font-size: 0.78rem;
}
.stock-meter-more {
  margin-left: auto;
  color: #a2abb8;
  font-size: 0.7rem;
}
.stock-bar {
  display: flex;
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: #e8ecf0;
}
.stock-bar-available {
  background: linear-gradient(90deg, #42b99b, #2f9e6b);
}
.stock-bar-reserved {
  background: repeating-linear-gradient(-45deg, #e9a23b 0 5px, #f2bb68 5px 10px);
}
.stock-total {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 4px 8px;
  border: 1px solid #dbe8b0;
  border-radius: 10px;
  background: #f6faea;
  color: #4f6a0a;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
}
.stock-total strong {
  font-size: 1rem;
}
.stock-total small {
  color: #6d7f3a;
  font-size: 0.72rem;
}
.stock-serials {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}
.muted-dash {
  color: #a2abb8;
}
.serial-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
}
.serial-link i {
  color: #9cc10a;
  font-size: 0.8rem;
}
.serial-link:hover strong {
  text-decoration: underline;
}
.stock-pop {
  min-width: 330px;
  max-width: 420px;
  max-height: calc(100vh - 96px);
  overflow-y: auto;
}
.stock-pop-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.stock-pop-head strong {
  display: block;
  font-size: 1rem;
}
.stock-pop-head small {
  color: #778192;
}
.stock-pop-where {
  margin: 4px 0 10px;
  color: #8a93a2;
  font-size: 0.78rem;
}
.stock-pop-table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
.stock-pop-table th {
  padding: 4px 8px;
  color: #8a93a2;
  font-size: 0.7rem;
  font-weight: 750;
  text-align: right;
  text-transform: uppercase;
}
.stock-pop-table td {
  padding: 7px 8px;
  border-top: 1px solid #edf1e1;
  text-align: right;
  font-size: 0.86rem;
}
.stock-pop-table td:first-child {
  color: #4a5568;
  text-align: left;
}
.stock-pop-table td:first-child i {
  margin-right: 6px;
  color: #9cc10a;
}
.stock-pop-table .is-strong td {
  font-weight: 800;
}
.stock-pop-table .is-warn {
  color: #b86e00;
  font-weight: 700;
}
.stock-pop-table .is-ok {
  color: #1d7a4a;
}
.stock-pop-table .is-partial {
  color: #b86e00;
}
.stock-pop-table .is-empty {
  color: #c13838;
}
.stock-pop-table .is-warn-row td {
  background: #fff7e8;
  color: #9a5b00;
}
.stock-pop-foot {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid #c9dc7a;
  text-align: right;
}
.number-cell {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.stock-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}
.stock-tag--total {
  background: #eef5d9 !important;
  color: #4f6a0a !important;
  border: 1px solid #dbe8b0;
  font-size: 0.72rem;
  font-weight: 700;
  white-space: nowrap;
}
.stock-tag {
  min-width: 64px;
  justify-content: center;
  font-variant-numeric: tabular-nums;
}
.movement-tag,
.status-tag {
  display: inline-flex;
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 800;
}
.movement-tag {
  color: #365d73;
  background: #e7f2f8;
}
.status-tag.active {
  color: #14705d;
  background: #dcf7ed;
}
.status-tag.released {
  color: #6e7480;
  background: #eef0f2;
}
.serial-status {
  display: inline-flex;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 800;
}
.serial-status.available {
  color: #14705d;
  background: #dcf7ed;
}
.serial-status.reserved {
  color: #99540e;
  background: #fff0d9;
}
.serial-status.generated,
.serial-status.unverified {
  color: #6e7480;
  background: #eef0f2;
}
.serial-status.receiving,
.serial-status.in_production {
  color: #155e75;
  background: #e0f2fe;
}
.serial-status.laboratory {
  color: #1d4f8c;
  background: #e3eefb;
}
.serial-cert { display: grid; justify-items: start; gap: 2px; max-width: 100%; padding: 0; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
.serial-cert small { overflow: hidden; max-width: 170px; color: var(--p-text-muted-color); text-overflow: ellipsis; white-space: nowrap; }
.serial-cert:hover small { text-decoration: underline; }
.serial-nocert { color: var(--p-text-muted-color); }
.serial-lab {
  display: grid;
}
.serial-lab small {
  color: var(--p-text-muted-color);
}
.stock-pop-lab {
  display: flex;
  gap: 0.6rem;
  margin: 0.6rem 0;
  padding: 0.6rem 0.75rem;
  border-radius: 8px;
  color: #1d4f8c;
  background: #e3eefb;
  font-size: 0.86rem;
  line-height: 1.45;
}
.stock-pop-lab b {
  display: block;
}
.stock-pop-lab i {
  margin-top: 0.15rem;
}
.serial-status.external {
  color: #5b5568;
  background: #eeeaf4;
}
.serial-status.blocked {
  color: #a13d36;
  background: #fde7e5;
}
.serial-status.consumed {
  color: #68479b;
  background: #f0eafa;
}
.default-icon {
  color: #86a906;
}
.form-grid {
  display: grid;
  gap: 16px;
  padding-top: 10px;
}
.form-grid.two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.form-grid.three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.span-two {
  grid-column: span 2;
}
.span-three {
  grid-column: span 3;
}
.check-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 13px;
  border: 1px solid #e1e8d0;
  border-radius: 10px;
  background: #fafcf6;
}
.check-card span {
  display: flex;
  flex-direction: column;
}
.check-card small {
  margin-top: 2px;
  color: #7d8797;
}
.dialog-note {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 12px;
  padding: 11px 13px;
  border-radius: 9px;
  color: #27617c;
  background: #eef8fc;
  font-size: 0.8rem;
}
.serial-entry-panel {
  padding: 14px;
  border: 1px solid #dfe8c8;
  border-radius: 10px;
  background: #f8fbed;
}
.serial-entry-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 15px;
}
.serial-entry-heading > span {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 9px;
  color: #607d09;
  background: #e8f2c9;
}
.serial-entry-heading div {
  display: flex;
  flex: 1;
  flex-direction: column;
}
.serial-entry-heading small,
.quantity-hint {
  display: block;
  margin-top: 2px;
  color: #778192;
  font-size: 0.74rem;
}
.serial-entry-error {
  color: #768292;
  font-size: 0.72rem;
}
.serial-entry-heading b {
  padding: 5px 9px;
  border-radius: 999px;
  color: #47620a;
  background: #e2f4d0;
  font-size: 0.72rem;
}
.serial-entry-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.serial-mode-select {
  width: min(390px, 100%);
  margin-bottom: 14px;
}
.serial-list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin: 14px 0 10px;
}
.serial-count {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #596554;
  font-size: 0.86rem;
}
.serial-count i {
  color: #7a9a0c;
}
.serial-count strong {
  color: #3f5108;
  font-size: 1rem;
}
.serial-filter {
  width: min(240px, 100%);
}
.generated-serials-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px;
  max-height: min(46vh, 380px);
  overflow-y: auto;
  padding: 12px;
  border: 1px solid #e0e8cd;
  border-radius: 10px;
  background: #fbfdf6;
}
.serial-code {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 7px 10px;
  border: 1px solid #dde7c4;
  border-radius: 7px;
  background: #fff;
  color: #33420a;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.8rem;
  font-weight: 700;
}
.serial-code:hover {
  border-color: #bfd77a;
  background: #f7fbe9;
}
.serial-code__index {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 999px;
  background: #eef5d9;
  color: #6b840c;
  font-family: inherit;
  font-size: 0.68rem;
  font-weight: 700;
}
.serial-code__value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.serial-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 28px;
  border: 1px dashed #dde7c4;
  border-radius: 10px;
  background: #fbfdf6;
  color: #87909e;
}
.serial-auto-note {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid #cae28c;
  border-radius: 9px;
  color: #40530d;
  background: #f3f8e8;
  font-size: 0.8rem;
}
.serial-auto-note span {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.serial-settings-card {
  padding: 22px;
  border: 1px solid #dfe8c8;
  border-radius: 12px;
  background: #fff;
}
.serial-settings-grid {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr;
  gap: 16px;
}
.serial-settings-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: 18px;
}
.serial-preview {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-top: 18px;
  padding: 16px;
  border-left: 4px solid #9cc10a;
  border-radius: 8px;
  background: #f6f9ee;
}
.serial-preview span {
  font-size: 0.78rem;
  font-weight: 700;
}
.serial-preview strong {
  color: #47620a;
  font-size: 1.15rem;
  letter-spacing: 0.04em;
}
.serial-preview small {
  margin-left: auto;
  color: #768292;
}
.serial-destination-note {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  color: #52616f;
  font-size: 0.82rem;
}
.serial-destination-note i {
  margin-top: 0.12rem;
  color: #789600;
}
@media (max-width: 1050px) {
  .kpi-row {
    grid-template-columns: repeat(2, 1fr);
  }
  .form-grid.three {
    grid-template-columns: repeat(2, 1fr);
  }
  .serial-entry-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .serial-settings-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .span-three {
    grid-column: span 2;
  }
}
@media (max-width: 680px) {
  .warehouse-page {
    padding: 10px 8px 80px;
  }
  .page-toolbar,
  .panel-intro,
  .warehouse-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }
  .kpi-row,
  .form-grid.two,
  .form-grid.three,
  .serial-entry-grid {
    grid-template-columns: 1fr;
  }
  .serial-settings-grid,
  .serial-settings-options {
    grid-template-columns: 1fr;
  }
  .serial-preview {
    align-items: flex-start;
    flex-direction: column;
  }
  .serial-preview small {
    margin-left: 0;
  }
  .span-two,
  .span-three {
    grid-column: span 1;
  }
}
/* Tabla de existencias: solo desbordamiento y alineación numérica. */
.warehouse-page,
.warehouse-tabs,
.warehouse-stock-table {
  min-width: 0;
  max-width: 100%;
}
.warehouse-stock-table :deep(.datatable-wrapper),
.warehouse-stock-table :deep(.p-datatable) {
  min-width: 0;
  max-width: 100%;
}
.warehouse-stock-table :deep(.p-datatable-table-container) {
  overflow-x: auto;
  max-width: 100%;
}
.warehouse-stock-table
  :deep(.number-header .p-datatable-column-header-content) {
  justify-content: flex-end;
}
.warehouse-stock-table :deep(.number-header),
.warehouse-stock-table :deep(.number-cell) {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.warehouse-filter {
  min-width: 220px;
}
.prod-code {
  white-space: nowrap;
}
.stock-pop-table .stock-pop-reservations td { padding: 0 8px 8px; border-top: 0; text-align: left; }
.res-list { margin: 0; padding: 0 2px 0 0; list-style: none; display: grid; gap: 5px; max-height: min(36vh, 320px); overflow-y: auto; }
.res-series { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 2px; }
.res-series em { font-style: normal; font-size: .7rem; padding: 0 6px; border-radius: 999px; background: #fff; border: 1px solid #f0d9a2; color: #7a6a45; }
.res-series .res-more { background: #f6e0b0; border-color: #f0d9a2; color: #4a3a12; font-weight: 700; }
.res-list li { display: flex; align-items: center; gap: 9px; padding: 6px 9px; border-radius: 8px; background: #fff7e6; border: 1px solid #f6e0b0; }
.res-qty { flex: 0 0 auto; min-width: 1.8rem; text-align: center; font-weight: 800; color: #b86e00; }
.res-body { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.res-body strong { font-size: .82rem; color: #4a3a12; }
.res-body small { color: #7a6a45; font-size: .74rem; overflow-wrap: anywhere; }
.res-loading { padding: 4px 2px; color: #8a93a2; font-size: .78rem; }
.stale-reservations-note {
  margin: 0 0 12px;
}
.stale-note-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
</style>
