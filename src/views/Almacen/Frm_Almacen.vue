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

    <section class="kpi-row">
      <article v-for="item in kpis" :key="item.label" class="kpi-card">
        <span class="kpi-icon" :class="item.css"
          ><i :class="item.icon"></i></span
        ><span
          ><strong>{{ fmt(item.value) }}</strong
          ><b>{{ item.label }}</b
          ><small>{{ item.detail }}</small></span
        >
      </article>
    </section>

    <Tabs v-model:value="activeTab" class="warehouse-tabs">
      <TabList>
        <Tab value="stock"><i class="pi pi-box"></i> Existencias</Tab>
        <Tab value="serials"><i class="pi pi-qrcode"></i> Números de serie</Tab>
        <Tab value="movements"
          ><i class="pi pi-arrow-right-arrow-left"></i> Movimientos</Tab
        >
        <Tab value="reservations"><i class="pi pi-lock"></i> Reservas</Tab>
        <Tab value="master"
          ><i class="pi pi-map-marker"></i> Almacenes y ubicaciones</Tab
        >
      </TabList>
      <TabPanels>
        <TabPanel value="stock">
          <section class="panel-intro">
            <div>
              <h2>Existencias por ubicación</h2>
              <p>
                La cantidad disponible descuenta las reservas activas de la
                existencia física.
              </p>
            </div>
            <Select
              v-model="warehouseFilter"
              :options="warehouseFilterOptions"
              optionLabel="label"
              optionValue="value"
              @change="stockTable?.refresh(false)"
            />
          </section>
          <GenericDataTable
            ref="stockTable"
            class="warehouse-data-table"
            endpoint="WebGetWarehouseStock"
            dataKey="stockKey"
            :requestConfig="auth.portalRequestConfig"
            :params="{ warehouseId: warehouseFilter || undefined }"
            :showPaginator="true"
            :filterable="true"
            :showActions="false"
            :pageSize="25"
            :pageSizeOptions="[25, 50, 100]"
            @load-error="loadError('existencias', $event)"
          >
            <Column
              field="productCode"
              header="Producto"
              sortable
              style="width: 150px"
              ><template #body="{ data }"
                ><strong>{{ data.productCode }}</strong></template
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
              field="physical"
              header="Físico"
              bodyClass="number-cell"
              style="width: 110px"
              ><template #body="{ data }">{{
                qty(data.physical)
              }}</template></Column
            >
            <Column
              field="reserved"
              header="Reservado"
              bodyClass="number-cell"
              style="width: 110px"
              ><template #body="{ data }">{{
                qty(data.reserved)
              }}</template></Column
            >
            <Column
              field="available"
              header="Disponible"
              bodyClass="number-cell"
              style="width: 115px"
              ><template #body="{ data }"
                ><span
                  :class="[
                    'stock-pill',
                    Number(data.available) <= 0 ? 'empty' : 'ok',
                  ]"
                  >{{ qty(data.available) }}</span
                ></template
              ></Column
            >
          </GenericDataTable>
        </TabPanel>

        <TabPanel value="serials">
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
            ref="serialTable"
            class="warehouse-data-table"
            endpoint="WebGetWarehouseSerials"
            dataKey="pkid"
            :requestConfig="auth.portalRequestConfig"
            :showPaginator="true"
            :filterable="true"
            :showActions="false"
            :pageSize="25"
            :pageSizeOptions="[25, 50, 100]"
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
            </template>
            <Column field="serialCode" header="Número de serie" sortable style="width: 180px">
              <template #body="{ data }"><strong>{{ data.serialCode }}</strong></template>
            </Column>
            <Column field="productCode" header="Producto" sortable style="width: 145px">
              <template #body="{ data }"><span class="code-pill">{{ data.productCode }}</span></template>
            </Column>
            <Column field="productDescription" header="Descripción" sortable style="min-width: 260px" />
            <Column field="lotCode" header="Lote" style="width: 130px">
              <template #body="{ data }">{{ data.lotCode || "—" }}</template>
            </Column>
            <Column field="locations" header="Ubicación actual" style="min-width: 180px">
              <template #body="{ data }">{{ data.locations || "—" }}</template>
            </Column>
            <Column field="physical" header="Físico" bodyClass="number-cell" style="width: 95px">
              <template #body="{ data }">{{ qty(data.physical) }}</template>
            </Column>
            <Column field="reserved" header="Reservado" bodyClass="number-cell" style="width: 105px">
              <template #body="{ data }">{{ qty(data.reserved) }}</template>
            </Column>
            <Column field="availabilityStatus" header="Situación" style="width: 135px">
              <template #body="{ data }">
                <span :class="['serial-status', serialStatusClass(data.availabilityStatus)]">
                  {{ serialStatusLabel(data.availabilityStatus) }}
                </span>
              </template>
            </Column>
          </GenericDataTable>
        </TabPanel>

        <TabPanel value="movements">
          <section class="panel-intro">
            <div>
              <h2>Libro de movimientos</h2>
              <p>
                Cada entrada, salida o traslado conserva producto, ubicación,
                lote, serie y documento de origen.
              </p>
            </div>
            <Button
              label="Nuevo movimiento"
              icon="pi pi-plus"
              @click="openMovement"
            />
          </section>
          <GenericDataTable
            ref="movementTable"
            class="warehouse-data-table"
            endpoint="WebGetWarehouseMovements"
            dataKey="pkid"
            :requestConfig="auth.portalRequestConfig"
            :showPaginator="true"
            :filterable="true"
            :showActions="false"
            :pageSize="25"
            :pageSizeOptions="[25, 50, 100]"
            @load-error="loadError('movimientos', $event)"
          >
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
            <Column field="productCode" header="Producto" style="width: 135px"
              ><template #body="{ data }"
                ><strong>{{ data.productCode }}</strong></template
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
          </GenericDataTable>
        </TabPanel>

        <TabPanel value="reservations">
          <section class="panel-intro">
            <div>
              <h2>Reservas de existencias</h2>
              <p>
                Una reserva compromete material, pero no lo mueve de su
                ubicación.
              </p>
            </div>
            <Button
              label="Nueva reserva"
              icon="pi pi-plus"
              @click="openReservation"
            />
          </section>
          <GenericDataTable
            ref="reservationTable"
            class="warehouse-data-table"
            endpoint="WebGetWarehouseReservations"
            dataKey="pkid"
            :requestConfig="auth.portalRequestConfig"
            :showPaginator="true"
            :filterable="true"
            :showActions="false"
            :pageSize="25"
            @load-error="loadError('reservas', $event)"
          >
            <Column field="createdAt" header="Fecha" style="width: 160px"
              ><template #body="{ data }">{{
                dateTime(data.createdAt)
              }}</template></Column
            >
            <Column field="productCode" header="Producto" style="width: 135px"
              ><template #body="{ data }"
                ><strong>{{ data.productCode }}</strong></template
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
            <Column field="status" header="Estado" style="width: 110px"
              ><template #body="{ data }"
                ><span
                  :class="[
                    'status-tag',
                    data.status === 'ACTIVE' ? 'active' : 'released',
                  ]"
                  >{{ data.status === "ACTIVE" ? "Activa" : "Liberada" }}</span
                ></template
              ></Column
            >
            <Column header="Acciones" style="width: 85px"
              ><template #body="{ data }"
                ><Button
                  v-if="data.status === 'ACTIVE'"
                  icon="pi pi-unlock"
                  text
                  rounded
                  title="Liberar reserva"
                  @click="releaseReservation(data)" /></template
            ></Column>
          </GenericDataTable>
        </TabPanel>

        <TabPanel value="master">
          <Tabs v-model:value="activeMasterTab" class="warehouse-master-tabs">
            <TabList>
              <Tab value="warehouses"
                ><i class="pi pi-warehouse"></i> Almacenes</Tab
              >
              <Tab value="locations"
                ><i class="pi pi-map-marker"></i> Ubicaciones</Tab
              >
              <Tab value="serial-settings"
                ><i class="pi pi-hashtag"></i> Numeración de series</Tab
              >
            </TabList>
            <TabPanels>
              <TabPanel value="warehouses">
                <section class="panel-intro">
                  <div>
                    <h2>Almacenes</h2>
                    <p>
                      Centros físicos desde los que se recibe, almacena,
                      fabrica y expide.
                    </p>
                  </div>
                  <Button
                    label="Nuevo almacén"
                    icon="pi pi-plus"
                    @click="openWarehouse()"
                  />
                </section>
                <GenericDataTable
                  ref="warehouseTable"
                  class="warehouse-master-table"
                  endpoint="WebGetWarehouses"
                  dataKey="pkid"
                  :requestConfig="auth.portalRequestConfig"
                  :showPaginator="true"
                  :filterable="true"
                  :showActions="false"
                  :pageSize="10"
                  @load-error="loadError('almacenes', $event)"
                >
            <Column field="code" header="Código" sortable style="width: 140px"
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
                  :class="['status-tag', data.active ? 'active' : 'released']"
                  >{{ data.active ? "Activo" : "Inactivo" }}</span
                ></template
              ></Column
            >
            <Column header="Acciones" style="width: 120px"
              ><template #body="{ data }"
                ><Button
                  icon="pi pi-pencil"
                  text
                  rounded
                  title="Editar"
                  @click="openWarehouse(data)" /><Button
                  :icon="data.active ? 'pi pi-eye-slash' : 'pi pi-eye'"
                  text
                  rounded
                  :disabled="data.defaultWarehouse"
                  :title="data.active ? 'Desactivar' : 'Activar'"
                  @click="toggleWarehouse(data)" /></template
            ></Column>
                </GenericDataTable>
              </TabPanel>
              <TabPanel value="locations">
                <section class="panel-intro">
                  <div>
                    <h2>Ubicaciones</h2>
                    <p>
                      Zonas jerárquicas de recepción, almacenamiento,
                      producción, calidad y expedición.
                    </p>
                  </div>
                  <Button
                    label="Nueva ubicación"
                    icon="pi pi-plus"
                    @click="openLocation()"
                  />
                </section>
                <GenericDataTable
                  ref="locationTable"
                  class="warehouse-master-table"
                  endpoint="WebGetWarehouseLocations"
                  dataKey="pkid"
                  :requestConfig="auth.portalRequestConfig"
                  :showPaginator="true"
                  :filterable="true"
                  :showActions="false"
                  :pageSize="15"
                  @load-error="loadError('ubicaciones', $event)"
                >
            <Column
              field="warehouseName"
              header="Almacén"
              sortable
              style="min-width: 170px"
            />
            <Column field="code" header="Código" sortable style="width: 135px"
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
                  :class="['status-tag', data.active ? 'active' : 'released']"
                  >{{ data.active ? "Activa" : "Inactiva" }}</span
                ></template
              ></Column
            >
            <Column header="Acciones" style="width: 120px"
              ><template #body="{ data }"
                ><Button
                  icon="pi pi-pencil"
                  text
                  rounded
                  title="Editar"
                  @click="openLocation(data)" /><Button
                  :icon="data.active ? 'pi pi-eye-slash' : 'pi pi-eye'"
                  text
                  rounded
                  :title="data.active ? 'Desactivar' : 'Activar'"
                  @click="toggleLocation(data)" /></template
            ></Column>
                </GenericDataTable>
              </TabPanel>
              <TabPanel value="serial-settings">
                <section class="panel-intro">
                  <div>
                    <h2>Numeración corporativa de series</h2>
                    <p>
                      Esta secuencia es independiente de compras, movimientos
                      y órdenes de fabricación. Todos ellos conservan su
                      documento como origen de la serie.
                    </p>
                  </div>
                  <Button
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
                      <Checkbox
                        v-model="serialSettings.includeYear"
                        binary
                      />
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
            :options="movementTypes"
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
        ><div v-if="isManualIssue" class="issue-source">
          <FloatLabel v-if="movementUsesSerial" variant="on"
            ><InputText
              id="issueSerialSource"
              :modelValue="issueSerialSourceLabel"
              readonly
              class="w-full"
            /><label for="issueSerialSource"
              >Ubicación de origen *</label
            ></FloatLabel
          ><FloatLabel v-else variant="on"
            ><Select
              id="issueStockSource"
              v-model="movementForm.sourceLocationId"
              :options="issueStockOptions"
              optionLabel="label"
              optionValue="id"
              optionDisabled="disabled"
              :loading="issueLoading"
              showClear
              class="w-full"
            /><label for="issueStockSource"
              >Ubicación de origen *</label
            ></FloatLabel
          >
          <small :class="{ 'serial-entry-error': !!issueSourceProblem }">{{
            issueSourceProblem || issueSourceHelp
          }}</small>
          <Button
            v-if="movementForm.product?.id && !movementUsesSerial"
            label="Actualizar disponibilidad"
            icon="pi pi-refresh"
            text
            size="small"
            :loading="issueLoading"
            @click="loadIssueAvailability"
          />
        </div>
        <FloatLabel v-else-if="movementNeedsSource" variant="on"
          ><Select
            id="movementSource"
            v-model="movementForm.sourceLocationId"
            :options="options.locations"
            optionLabel="label"
            optionValue="id"
            showClear
            class="w-full"
          /><label for="movementSource">Ubicación de origen *</label></FloatLabel
        ><FloatLabel v-if="movementNeedsDestination" variant="on"
          ><Select
            id="movementDestination"
            v-model="movementForm.destinationLocationId"
            :options="options.locations"
            optionLabel="label"
            optionValue="id"
            showClear
            class="w-full"
          /><label for="movementDestination"
            >Ubicación de destino *</label
          ></FloatLabel
        ><FloatLabel variant="on"
          ><InputNumber
            id="movementQuantity"
            v-model="movementForm.quantity"
            :min="movementUsesSerial ? 1 : 0.000001"
            :maxFractionDigits="movementUsesSerial ? 0 : 6"
            :useGrouping="false"
            class="w-full"
          /><label for="movementQuantity">Cantidad *</label></FloatLabel
        ><FloatLabel
          v-if="movementUsesLot && !(isManualIssue && movementUsesSerial)"
          variant="on"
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
        ><section
          v-if="movementUsesSerial"
          class="serial-entry-panel span-three"
        >
          <div class="serial-entry-heading">
            <span><i class="pi pi-hashtag"></i></span>
            <div>
              <strong>Números de serie</strong>
              <small
                >Cada serie representa una única unidad y debe coincidir con
                la cantidad del movimiento.</small
              >
            </div>
            <b>{{ movementSerialCount }} unidades</b>
          </div>
          <div v-if="isManualIssue" class="issue-serials">
            <Button
              label="Seleccionar series"
              icon="pi pi-list-check"
              outlined
              :disabled="!movementForm.product?.id || !movementSerialCount"
              @click="openSerialPicker"
            />
            <ul v-if="issueSelection.length">
              <li v-for="serial in issueSelection" :key="serial.serialCode">
                <b>{{ serial.serialCode }}</b>
                <span
                  >{{ serial.warehouseName }} · {{ serial.locationLabel
                  }}<template v-if="serial.lotCode">
                    · Lote {{ serial.lotCode }}</template
                  ></span
                >
                <Button
                  icon="pi pi-times"
                  text
                  rounded
                  size="small"
                  :aria-label="`Quitar la serie ${serial.serialCode}`"
                  @click="removeIssueSerial(serial.serialCode)"
                />
              </li>
            </ul>
            <small
              :class="{
                'serial-entry-error':
                  issueSelection.length !== movementSerialCount,
              }"
              >{{ issueSelection.length }} de {{ movementSerialCount }} series
              seleccionadas.</small
            >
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
              Se generarán {{ movementSerialCount }} número(s) con la secuencia
              <strong>{{ serialSettingsPreview }}</strong> al registrar el
              movimiento.
            </span>
          </div>
          <div
            v-else-if="movementSerialCount && !isManualIssue"
            class="serial-entry-grid"
          >
            <FloatLabel
              v-for="(_, index) in movementForm.serialCodes"
              :key="index"
              variant="on"
            >
              <InputText
                :id="`movementSerial-${index}`"
                v-model="movementForm.serialCodes[index]"
                class="w-full"
              />
              <label :for="`movementSerial-${index}`"
                >{{ movementNeedsSource ? "Serie existente" : "Serie unidad" }}
                {{ Number(index) + 1 }} *</label
              >
            </FloatLabel>
          </div>
          <small v-else-if="!movementSerialCount" class="serial-entry-error"
            >La cantidad debe ser un número entero mayor que cero.</small
          >
          <div
            v-if="movementNeedsDestination && movementForm.destinationLocationId"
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
          @cancel="movementDialog = false"
          @save="saveMovement"
      /></template>
    </Dialog>

    <Dialog
      v-model:visible="serialPickerDialog"
      modal
      header="Seleccionar series"
      :style="{ width: 'min(820px,97vw)' }"
      class="kiwik-dialog"
    >
      <div class="serial-picker-toolbar">
        <InputText
          v-model="serialSearch"
          placeholder="Buscar por serie, almacén, ubicación o lote"
          aria-label="Buscar series"
          class="w-full"
        />
        <Button
          label="Actualizar"
          icon="pi pi-refresh"
          text
          :loading="issueLoading"
          @click="loadIssueAvailability"
        />
      </div>
      <div class="dialog-note">
        <i class="pi pi-info-circle"></i><span>{{ serialPickerHelp }}</span>
      </div>
      <div class="serial-picker-list">
        <label
          v-for="serial in filteredIssueSerials"
          :key="serialKey(serial)"
          :class="{ disabled: isSerialDisabled(serial) }"
        >
          <Checkbox
            v-model="pickerKeys"
            :value="serialKey(serial)"
            :disabled="isSerialDisabled(serial)"
          />
          <b>{{ serial.serialCode }}</b>
          <span
            >{{ serial.warehouseName }} · {{ serial.locationLabel
            }}<template v-if="serial.lotCode">
              · Lote {{ serial.lotCode }}</template
            ></span
          >
        </label>
        <p v-if="!filteredIssueSerials.length">
          {{
            issueLoading
              ? "Cargando series…"
              : serialSearch
                ? "Ninguna serie coincide con la búsqueda."
                : "Este producto no tiene series disponibles para salida."
          }}
        </p>
      </div>
      <template #footer>
        <span
          >{{ pickerKeys.length }} de {{ movementSerialCount }}
          seleccionadas</span
        >
        <Button label="Cancelar" text @click="serialPickerDialog = false" />
        <Button
          label="Confirmar selección"
          icon="pi pi-check"
          :disabled="issueLoading || pickerKeys.length !== movementSerialCount"
          @click="confirmSerialPicker"
        />
      </template>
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
            :min="0.000001"
            :maxFractionDigits="6"
            class="w-full"
          /><label for="reservationQuantity">Cantidad *</label></FloatLabel
        ><FloatLabel variant="on" class="span-two"
          ><Select
            id="reservationLocation"
            v-model="reservationForm.locationId"
            :options="options.locations"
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
import {
  computed,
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
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Textarea from "primevue/textarea";
import Toast from "primevue/toast";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";

const DialogFooter = defineComponent({
  props: { saving: Boolean, saveLabel: { type: String, default: "Guardar" } },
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
            onClick: () => emit("save"),
          }),
        ]),
      ]);
  },
});
const router = useRouter(),
  auth = useAuthStore(),
  toast = useToast();
const activeTab = ref("stock"),
  activeMasterTab = ref("warehouses"),
  saving = ref(false),
  warehouseFilter = ref<number | null>(null),
  productSuggestions = ref<any[]>([]);
const stockTable = ref<any>(),
  serialTable = ref<any>(),
  movementTable = ref<any>(),
  reservationTable = ref<any>(),
  warehouseTable = ref<any>(),
  locationTable = ref<any>();
const warehouseDialog = ref(false),
  locationDialog = ref(false),
  movementDialog = ref(false),
  reservationDialog = ref(false);
const stats = reactive({
  warehouses: 0,
  locations: 0,
  productsWithStock: 0,
  activeReservations: 0,
});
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
const movementTypes = [
  { value: "OPENING", label: "Existencia inicial" },
  { value: "PURCHASE_RECEIPT", label: "Recepción de compra" },
  { value: "PRODUCTION_OUTPUT", label: "Entrada de fabricación" },
  { value: "RETURN", label: "Devolución recibida" },
  { value: "TRANSFER", label: "Transferencia" },
  { value: "ISSUE", label: "Salida manual" },
  { value: "PRODUCTION_CONSUMPTION", label: "Consumo de fabricación" },
  { value: "SALES_DELIVERY", label: "Salida de venta" },
  { value: "ADJUSTMENT_IN", label: "Ajuste positivo" },
  { value: "ADJUSTMENT_OUT", label: "Ajuste negativo" },
];
const sourceMovementTypes = [
  "TRANSFER",
  "ISSUE",
  "PRODUCTION_CONSUMPTION",
  "SALES_DELIVERY",
  "ADJUSTMENT_OUT",
];
const destinationMovementTypes = [
  "OPENING",
  "PURCHASE_RECEIPT",
  "PRODUCTION_OUTPUT",
  "RETURN",
  "TRANSFER",
  "ADJUSTMENT_IN",
];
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
const movementSerialCount = computed(() => {
  const quantity = Number(movementForm.quantity);
  return Number.isInteger(quantity) && quantity > 0 ? quantity : 0;
});
const movementAutoGeneratesSerials = computed(
  () =>
    movementUsesSerial.value &&
    !movementNeedsSource.value &&
    movementForm.serialMode === "AUTO",
);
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
const dateTime = (v: any) =>
  v
    ? new Intl.DateTimeFormat("es-ES", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(String(v).replace(" ", "T")))
    : "—";
const movementLabel = (v: string) =>
  movementTypes.find((x) => x.value === v)?.label || v;
const locationTypeLabel = (v: string) =>
  locationTypes.find((x) => x.value === v)?.label || v;
const serialStatusLabels: Record<string, string> = {
  AVAILABLE: "Disponible",
  RESERVED: "Reservado",
  GENERATED: "Generado",
  RECEIVING: "En recepción",
  IN_PRODUCTION: "En producción",
  EXTERNAL: "En ubicación externa",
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
async function loadOptions() {
  const { data } = await axios.get(
    backendUrl("/WebGetWarehouseOptions"),
    auth.portalRequestConfig(),
  );
  options.warehouses = data?.warehouses || [];
  options.locations = data?.locations || [];
}
async function loadSerialSettings() {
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
const isManualIssue = computed(() => movementForm.type === "ISSUE");
const issueData = reactive<{ serials: any[]; stock: any[] }>({
  serials: [],
  stock: [],
});
const issueLoading = ref(false),
  issueLoaded = ref(false),
  issueError = ref(""),
  issueSelection = ref<any[]>([]),
  serialPickerDialog = ref(false),
  serialSearch = ref(""),
  pickerKeys = ref<string[]>([]);
let issueRequest = 0;

const serialKey = (serial: any) =>
  `${serial.serialCode}|${serial.locationId}|${serial.lotCode || ""}`;
const matchesLotTracking = (row: any) =>
  movementUsesLot.value ? !!row.lotCode : !row.lotCode;
const issueSerials = computed(() => issueData.serials.filter(matchesLotTracking));
const pickerAnchor = computed(() =>
  issueSerials.value.find((s) => serialKey(s) === pickerKeys.value[0]),
);
const filteredIssueSerials = computed(() => {
  const search = serialSearch.value.trim().toLowerCase();
  return issueSerials.value.filter((s) =>
    `${s.serialCode} ${s.warehouseName} ${s.locationLabel} ${s.lotCode || ""}`
      .toLowerCase()
      .includes(search),
  );
});
const isSerialDisabled = (serial: any) => {
  if (pickerKeys.value.includes(serialKey(serial))) return false;
  if (pickerKeys.value.length >= movementSerialCount.value) return true;
  const anchor = pickerAnchor.value;
  return (
    !!anchor &&
    (anchor.locationId !== serial.locationId ||
      (anchor.lotCode || "") !== (serial.lotCode || ""))
  );
};
const serialPickerHelp = computed(() => {
  const anchor = pickerAnchor.value;
  if (!anchor)
    return "Una salida tiene un único origen: al elegir la primera serie, el resto debe estar en la misma ubicación (y lote). Para sacar unidades de dos ubicaciones, registra dos salidas.";
  return `Sólo se pueden añadir series de ${anchor.warehouseName} · ${anchor.locationLabel}${anchor.lotCode ? ` y del lote ${anchor.lotCode}` : ""}, porque la salida admite un único origen. Para otras ubicaciones, registra otra salida.`;
});
const issueSerialSourceLabel = computed(() => {
  const first = issueSelection.value[0];
  return first ? `${first.warehouseName} · ${first.locationLabel}` : "";
});
const issueStockRows = computed(() => {
  const lot = String(movementForm.lotCode || "").trim().toLowerCase();
  return issueData.stock.filter(
    (row) =>
      matchesLotTracking(row) &&
      (!movementUsesLot.value || String(row.lotCode).toLowerCase() === lot),
  );
});
const issueQuantity = computed(() => Number(movementForm.quantity || 0));
const issueStockOptions = computed(() =>
  issueStockRows.value.map((row) => ({
    id: row.locationId,
    available: Number(row.available),
    disabled: Number(row.available) < issueQuantity.value,
    label: `${row.warehouseName} · ${row.locationLabel} (${qty(row.available)} disponibles)`,
  })),
);
const issueCoveringOptions = computed(() =>
  issueQuantity.value > 0
    ? issueStockOptions.value.filter((o) => !o.disabled)
    : [],
);
const issueSourceProblem = computed(() => {
  if (!movementForm.product?.id) return "";
  if (issueError.value) return issueError.value;
  if (!issueLoaded.value) return "";
  if (movementUsesSerial.value)
    return issueSerials.value.length
      ? ""
      : "No hay series disponibles para salida: no se ofrecen las reservadas, bloqueadas, consumidas, expedidas o sin entrada.";
  if (movementUsesLot.value && !String(movementForm.lotCode || "").trim())
    return "Indica el lote para determinar el origen.";
  if (!issueStockRows.value.length)
    return "No hay existencias utilizables (almacenamiento o expediciones, sin reservar).";
  if (issueQuantity.value > 0 && !issueCoveringOptions.value.length) {
    const max = Math.max(...issueStockOptions.value.map((o) => o.available));
    return `Ninguna ubicación cubre la cantidad por sí sola (máximo ${qty(max)}). Reduce la cantidad o registra varias salidas.`;
  }
  return "";
});
const issueSourceHelp = computed(() => {
  if (!movementForm.product?.id) return "Elige primero el producto.";
  if (issueLoading.value) return "Consultando existencias…";
  if (movementUsesSerial.value)
    return "Se rellena a partir de las series seleccionadas.";
  return issueCoveringOptions.value.length === 1
    ? "Única ubicación que cubre la cantidad."
    : "Elige una ubicación con existencia suficiente.";
});

async function loadIssueAvailability() {
  const productId = movementForm.product?.id;
  const request = ++issueRequest;
  issueError.value = "";
  if (!isManualIssue.value || !productId) return;
  issueLoading.value = true;
  try {
    const { data } = await axios.get(
      backendUrl(`/WebGetWarehouseIssueAvailability?productId=${productId}`),
      auth.portalRequestConfig(),
    );
    if (request !== issueRequest) return;
    issueData.serials = data?.serials || [];
    issueData.stock = data?.stock || [];
    issueLoaded.value = true;
    // Descarta lo que haya dejado de estar disponible en el mismo origen.
    const keys = new Set(issueData.serials.map(serialKey));
    pickerKeys.value = pickerKeys.value.filter((key) => keys.has(key));
    issueSelection.value = issueSelection.value.filter((s) =>
      keys.has(serialKey(s)),
    );
    applyIssueSource();
  } catch (e) {
    if (request !== issueRequest) return;
    issueData.serials = [];
    issueData.stock = [];
    issueSelection.value = [];
    pickerKeys.value = [];
    issueLoaded.value = false;
    issueError.value = message(e, "No se pudo consultar la disponibilidad.");
    applyIssueSource();
  } finally {
    if (request === issueRequest) issueLoading.value = false;
  }
}
function applyIssueSource() {
  if (!isManualIssue.value) return;
  if (movementUsesSerial.value) {
    const first = issueSelection.value[0];
    movementForm.sourceLocationId = first?.locationId ?? null;
    movementForm.lotCode = first?.lotCode || "";
    return;
  }
  const covering = issueCoveringOptions.value;
  if (covering.length === 1) movementForm.sourceLocationId = covering[0]!.id;
  else if (!covering.some((o) => o.id === movementForm.sourceLocationId))
    movementForm.sourceLocationId = null;
}
function resetIssue() {
  issueRequest++;
  issueData.serials = [];
  issueData.stock = [];
  issueSelection.value = [];
  pickerKeys.value = [];
  issueLoading.value = false;
  issueLoaded.value = false;
  issueError.value = "";
  serialPickerDialog.value = false;
}
function openSerialPicker() {
  serialSearch.value = "";
  pickerKeys.value = issueSelection.value
    .slice(0, movementSerialCount.value)
    .map(serialKey);
  serialPickerDialog.value = true;
  loadIssueAvailability();
}
function confirmSerialPicker() {
  issueSelection.value = issueSerials.value.filter((s) =>
    pickerKeys.value.includes(serialKey(s)),
  );
  applyIssueSource();
  serialPickerDialog.value = false;
}
function removeIssueSerial(code: string) {
  issueSelection.value = issueSelection.value.filter(
    (s) => s.serialCode !== code,
  );
  applyIssueSource();
}
watch(
  [() => movementForm.type, () => movementForm.product?.id],
  ([type], [previousType]) => {
    resetIssue();
    if (type === "ISSUE" || previousType === "ISSUE") {
      movementForm.sourceLocationId = null;
      movementForm.lotCode = "";
    }
    loadIssueAvailability();
  },
);
watch(
  () => [movementForm.quantity, movementForm.lotCode],
  () => {
    if (!movementUsesSerial.value) applyIssueSource();
  },
);

function openMovement() {
  resetIssue();
  Object.assign(movementForm, {
    type: "OPENING",
    product: null,
    sourceLocationId: null,
    destinationLocationId: null,
    quantity: 1,
    lotCode: "",
    serialMode: "AUTO",
    serialCodes: [],
    referenceCode: "",
    notes: "",
  });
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
  () => serialSettings.includeYear,
  (includeYear) => {
    if (!includeYear) serialSettings.resetAnnually = false;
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
  failed?: () => void,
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
    failed?.();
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
  if (isManualIssue.value) {
    if (
      movementUsesSerial.value &&
      (!movementSerialCount.value ||
        issueSelection.value.length !== movementSerialCount.value)
    ) {
      notify(
        "warn",
        "Revisa las series",
        "Selecciona tantas series distintas como indica la cantidad.",
      );
      return;
    }
    if (
      !movementForm.sourceLocationId ||
      (!movementUsesSerial.value && issueSourceProblem.value)
    ) {
      notify(
        "warn",
        "Sin origen válido",
        issueSourceProblem.value || "Selecciona la ubicación de origen.",
      );
      return;
    }
  }
  if (
    !isManualIssue.value &&
    movementUsesSerial.value &&
    !movementAutoGeneratesSerials.value
  ) {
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
  perform(
    () =>
      axios.post(
        backendUrl("/WebSaveWarehouseMovement"),
        {
          ...movementForm,
          productId: movementForm.product?.id,
          referenceType: "MANUAL",
          autoGenerateSerials: movementAutoGeneratesSerials.value,
          ...(isManualIssue.value
            ? {
                serialCodes: issueSelection.value.map((s) => s.serialCode),
                lotCode: movementUsesLot.value ? movementForm.lotCode : "",
              }
            : {}),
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
    () => {
      if (isManualIssue.value) loadIssueAvailability();
    },
  );
};
const saveReservation = () =>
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
onMounted(async () => {
  try {
    await Promise.all([loadOptions(), loadStats(), loadSerialSettings()]);
  } catch (e) {
    loadError("la configuración de almacén", e);
  }
});
</script>

<style scoped>
.issue-source,
.issue-serials {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}
.issue-source > .p-floatlabel {
  width: 100%;
}
.issue-source .serial-entry-error,
.issue-serials .serial-entry-error {
  color: #b42318;
}
.issue-serials ul {
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}
.issue-serials li,
.serial-picker-list label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid #e5e9f0;
}
.serial-picker-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
.serial-picker-list {
  max-height: 45vh;
  overflow-y: auto;
}
.serial-picker-list label {
  cursor: pointer;
}
.serial-picker-list label.disabled {
  cursor: default;
  opacity: 0.5;
}
.warehouse-page {
  width: 100%;
  padding: 18px 16px 94px;
  color: #243044;
  background: linear-gradient(180deg, #f4fbf8 0%, #fff 30%);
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
  min-height: clamp(390px, calc(100vh - 390px), 650px);
}
.warehouse-master-table {
  min-height: clamp(390px, calc(100vh - 455px), 650px);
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
.number-cell {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.stock-pill {
  display: inline-flex;
  min-width: 70px;
  justify-content: flex-end;
  padding: 4px 8px;
  border-radius: 7px;
  font-weight: 800;
}
.stock-pill.ok {
  color: #14705d;
  background: #dcf7ed;
}
.stock-pill.empty {
  color: #9e3f36;
  background: #fde7e5;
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
:deep(.warehouse-dialog-footer) {
  display: flex;
  flex: 1 1 100%;
  flex-wrap: wrap;
  width: 100%;
  min-width: 0;
}
:deep(.warehouse-dialog-footer > .kiwik-separator) {
  display: block;
  flex: 0 0 100%;
  width: 100%;
  min-width: 100%;
  height: 1px;
  margin: 2px 0 12px;
  background: linear-gradient(90deg, #9cc10a 0 72%, transparent 72%);
}
:deep(.warehouse-dialog-footer > div:last-child) {
  display: flex;
  flex: 1 1 100%;
  justify-content: flex-end;
  gap: 8px;
  width: 100%;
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
  .panel-intro {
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
</style>
