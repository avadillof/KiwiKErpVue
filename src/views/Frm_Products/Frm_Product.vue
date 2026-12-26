<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="
      product.pkid ? 'Editar Producto / Servicio' : 'Nuevo Producto / Servicio'
    "
    :style="{ width: '95%', height: '95%' }"
    class="kiwik-dialog"
    :dismissableMask="true"
    :pt="{
      content: {
        class: 'overflow-y-auto',
      },
    }"
  >
    <div class="pf-scroll">
      <Panel v-model:collapsed="headerCollapsed" toggleable class="pf-identity">
        <template #header>
          <div class="pf-title">
            <b>{{ headerTitle }}</b>
            <Tag v-if="!product.active" value="Inactivo" severity="danger" />
          </div>
        </template>

        <div class="pf-identity-grid">
          <div class="flex flex-column align-items-center">
            <div
              class="border-1 surface-border border-round-lg flex align-items-center justify-content-center"
              style="
                width: 132px;
                height: 132px;
                background: var(--surface-ground);
                overflow: hidden;
              "
            >
              <i
                v-if="!product.image"
                class="pi pi-image text-400"
                style="font-size: 3rem"
              ></i>

              <img
                v-else
                :src="product.image"
                alt="Imagen del producto"
                style="width: 100%; height: 100%; object-fit: contain"
              />
            </div>

            <Button
              :label="product.image ? 'Cambiar imagen' : 'Añadir imagen'"
              icon="pi pi-upload"
              severity="secondary"
              text
              size="small"
              class="mt-2"
              @click="selectImage"
            />

            <input
              ref="imageInput"
              type="file"
              accept="image/*"
              style="display: none"
              @change="handleImageSelected"
            />
          </div>

          <div class="grid">
            <div class="col-12 md:col-6 lg:col-4">
              <InputGroup>
                <FloatLabel variant="on">
                  <InputText id="code" v-model="product.code" maxlength="45" class="w-full" />
                  <label for="code">Código</label>
                </FloatLabel>
                <Button icon="pi pi-id-card" severity="secondary" title="Generar código" aria-label="Generar código" :disabled="!!product.pkid" @click="generateCode" />
              </InputGroup>
              <Message v-if="errors.code" severity="error" size="small" variant="simple">{{ errors.code }}</Message>
            </div>
            <div class="col-12 md:col-6 lg:col-3">
              <FloatLabel variant="on">
                <InputText id="barcode" v-model="product.barcode" maxlength="25" class="w-full" />
                <label for="barcode">Código de barras</label>
              </FloatLabel>
              <Message v-if="errors.barcode" severity="error" size="small" variant="simple">{{ errors.barcode }}</Message>
            </div>
            <div class="col-12 md:col-6 lg:col-3">
              <FloatLabel variant="on">
                <DatePicker inputId="dateUp" v-model="product.dateUp" class="w-full" showIcon iconDisplay="input" dateFormat="dd/mm/yy" />
                <label for="dateUp">Fecha de alta</label>
              </FloatLabel>
              <Message v-if="errors.dateUp" severity="error" size="small" variant="simple">{{ errors.dateUp }}</Message>
            </div>
            <div class="col-12 md:col-6 lg:col-2 flex align-items-center">
              <div class="flex align-items-center gap-2">
                <ToggleSwitch inputId="active" v-model="product.active" />
                <label for="active">Activo</label>
              </div>
            </div>
            <div class="col-12 lg:col-6">
              <FloatLabel variant="on">
                <InputText id="description" v-model="product.description" maxlength="145" class="w-full" />
                <label for="description">Descripción</label>
              </FloatLabel>
              <Message v-if="errors.description" severity="error" size="small" variant="simple">{{ errors.description }}</Message>
            </div>
            <div class="col-12 lg:col-6">
              <FloatLabel variant="on">
                <InputText id="descriptionEn" v-model="product.descriptionEn" maxlength="145" class="w-full" />
                <label for="descriptionEn">Descripción (otro idioma)</label>
              </FloatLabel>
              <Message v-if="errors.descriptionEn" severity="error" size="small" variant="simple">{{ errors.descriptionEn }}</Message>
            </div>
            <div class="col-12 md:col-6 lg:col-3">
              <FloatLabel variant="on">
                <Select id="productCategory" v-model="product.productCategoryId" :options="productCategories" optionLabel="description" optionValue="pkid" class="w-full" filter />
                <label for="productCategory">Tipo logístico</label>
              </FloatLabel>
              <Message v-if="errors.productCategoryId" severity="error" size="small" variant="simple">{{ errors.productCategoryId }}</Message>
            </div>
            <div class="col-12 md:col-6 lg:col-3">
              <FloatLabel variant="on">
                <Select id="category" v-model="product.categoryId" :options="filteredProductCategoryTypes" optionLabel="description" optionValue="pkid" class="w-full" filter />
                <label for="category">Tipo comercial</label>
              </FloatLabel>
              <Message v-if="errors.categoryId" severity="error" size="small" variant="simple">{{ errors.categoryId }}</Message>
            </div>
            <div class="col-12 md:col-6 lg:col-3">
              <InputGroup class="technical-class-input-group">
                <FloatLabel variant="on" class="technical-class-select">
                  <Select
                    id="technicalClass"
                    v-model="product.technicalClassId"
                    :options="productTechnicalClasses"
                    optionLabel="path"
                    optionValue="pkid"
                    class="w-full"
                    filter
                  />
                  <label for="technicalClass"> Clase de producto </label>
                </FloatLabel>
                <Button
                  v-if="securityStore.hasPermission(PERM.PROD_MASTER_EDIT)"
                  icon="pi pi-cog"
                  severity="secondary"
                  class="technical-class-action"
                  title="Mantener clases de producto"
                  aria-label="Mantener clases de producto"
                  @click="openTechnicalClassMaintenance"
                />
                <Button
                  v-if="securityStore.hasPermission(PERM.PROD_MASTER_EDIT)"
                  icon="pi pi-plus"
                  severity="secondary"
                  class="technical-class-action"
                  title="Crear clase de producto"
                  aria-label="Crear clase de producto"
                  @click="openNewTechnicalClass"
                />
              </InputGroup>
            </div>
            <div class="col-12 md:col-6 lg:col-3">
              <InputGroup>
                <FloatLabel variant="on" class="w-full">
                  <Select
                    id="family"
                    v-model="product.familyId"
                    :options="families"
                    optionLabel="description"
                    optionValue="pkid"
                    class="w-full"
                    filter
                  />

                  <label for="family"> Familia </label>
                </FloatLabel>

                <Button
                  v-if="
                    securityStore.hasPermission(PERM.FAM_EDIT) &&
                    securityStore.hasPermission(PERM.PROD_FAMILIES_NAV)
                  "
                  icon="pi pi-plus"
                  severity="secondary"
                  @click="openNewFamily"
                />
              </InputGroup>
            </div>
            <div class="col-12 md:col-6 lg:col-3">
              <FloatLabel variant="on">
                <Select id="supplyStrategy" v-model="product.supplyStrategy" :options="availableSupplyStrategies" optionLabel="label" optionValue="value" class="w-full" />
                <label for="supplyStrategy">Estrategia de suministro</label>
              </FloatLabel>
            </div>
            <div class="col-12 md:col-6 lg:col-6 flex align-items-center flex-wrap gap-5">
              <div class="flex align-items-center gap-2">
                <ToggleSwitch inputId="sale" v-model="product.sale" />
                <label for="sale">Para vender</label>
              </div>
              <div class="flex align-items-center gap-2">
                <ToggleSwitch inputId="purchase" v-model="product.purchase" />
                <label for="purchase">Para comprar</label>
              </div>
            </div>
            <div v-if="strategyTypeConflict" class="col-12">
              <Message severity="warn" :closable="false">{{ strategyTypeConflict }}</Message>
            </div>
          </div>
        </div>
      </Panel>

      <!-- ========================================= -->
      <!-- TABS                                      -->
      <!-- ========================================= -->

      <Tabs
        v-model:value="activeTab"
        class="pf-tabs"
      >
        <TabList>
          <Tab v-if="product.sale" value="0">
            <div class="flex align-items-center">
              <i
                class="pi pi-shopping-cart text-primary mr-2"
                style="font-size: 1.3rem"
              />

              <h4 class="m-0 text-primary font-semibold">
                Parámetros de Ventas
              </h4>
            </div>
          </Tab>

          <Tab v-if="product.purchase" value="1">
            <div class="flex align-items-center">
              <i
                class="pi pi-briefcase text-primary mr-2"
                style="font-size: 1.3rem"
              />

              <h4 class="m-0 text-primary font-semibold">
                Parámetros de Compras
              </h4>
            </div>
          </Tab>
          <Tab v-if="manufacturingTabsAvailable" value="2">
            <div class="flex align-items-center">
              <i
                class="pi pi-cog text-primary mr-2"
                style="font-size: 1.3rem"
              />
              <h4 class="m-0 text-primary font-semibold">
                Parámetros de Fabricación
              </h4>
            </div>
          </Tab>
          <Tab v-if="warehouseControlAvailable" value="4">
            <div class="flex align-items-center">
              <i class="pi pi-box text-primary mr-2" style="font-size: 1.3rem" />
              <h4 class="m-0 text-primary font-semibold">
                Control de almacén y trazabilidad
              </h4>
            </div>
          </Tab>
          <Tab v-if="operationsTabAvailable" value="5">
            <div class="flex align-items-center">
              <i class="pi pi-chart-bar text-primary mr-2" style="font-size: 1.3rem" />
              <h4 class="m-0 text-primary font-semibold">
                Existencias
              </h4>
            </div>
          </Tab>
          <Tab value="6">
            <div class="flex align-items-center">
              <i class="pi pi-sliders-h text-primary mr-2" style="font-size: 1.3rem" />
              <h4 class="m-0 text-primary font-semibold">
                Características técnicas
              </h4>
              <Tag v-if="technicalMissing" class="ml-2" severity="warn" icon="pi pi-exclamation-triangle" :value="technicalMissing === 1 ? 'Falta 1' : `Faltan ${technicalMissing}`" />
            </div>
          </Tab>
          <Tab v-if="docSections.length" value="7">
            <div class="flex align-items-center">
              <i class="pi pi-folder-open text-primary mr-2" style="font-size: 1.3rem" />
              <h4 class="m-0 text-primary font-semibold">
                Documentación
              </h4>
            </div>
          </Tab>
        </TabList>

        <TabPanels>
          <!-- VENTAS -->

          <TabPanel v-if="product.sale" value="0">
            <Panel>
              <div class="grid">
                <!-- UNIDAD DE MEDIDA -->
                <div class="col-12 md:col-3">
                  <FloatLabel variant="on">
                    <Select
                      id="uomSales"
                      v-model="product.uomId"
                      :options="groupedUnits"
                      optionGroupLabel="label"
                      optionGroupChildren="items"
                      optionLabel="description"
                      optionValue="pkid"
                      class="w-full"
                      filter
                    />

                    <label for="uomSales"> Unidad de medida </label>
                  </FloatLabel>

                  <InlineMessage v-if="errors.uomId" severity="error">
                    {{ errors.uomId }}
                  </InlineMessage>
                </div>

                <div class="col-12">
                  <ProductPricePreview :productId="product.pkid" />
                </div>
                <!-- PRECIO DE VENTA -->
                <div class="col-12 md:col-3">
                  <FloatLabel variant="on">
                    <InputNumber
                      id="salesPrice"
                      v-model="product.salePrice"
                      class="w-full"
                      mode="decimal"
                      :minFractionDigits="2"
                      :maxFractionDigits="6"
                      :min="0"
                    />

                    <label for="salePrice"> Precio de Venta </label>
                  </FloatLabel>
                </div>

                <!-- IMPUESTO DE VENTAS -->
                <div class="col-12 md:col-4">
                  <InputGroup>
                    <FloatLabel variant="on" class="w-full">
                      <Select
                        id="salesTax"
                        v-model="product.saleTaxId"
                        :options="salesTaxes"
                        optionLabel="description"
                        optionValue="pkid"
                        class="w-full"
                        filter
                      />

                      <label for="salesTax"> Impuesto de Ventas </label>
                    </FloatLabel>

                    <Button
                      v-if="securityStore.hasPermission(PERM.PROD_TAX)"
                      icon="pi pi-plus"
                      severity="secondary"
                      @click="openNewSalesTax"
                    />
                  </InputGroup>
                </div>

                <div class="col-12">
                  <div class="sales-flow-card">
                    <div class="sales-flow-header">
                      <span
                        ><i class="pi pi-directions-alt"></i> Flujo de
                        venta</span
                      ><small
                        >Determina si el pedido requiere albarán y cuándo puede
                        facturarse.</small
                      >
                    </div>
                    <div class="grid align-items-center mt-1">
                      <div class="col-12 md:col-4">
                        <Checkbox
                          id="customSalesFlow"
                          v-model="hasCustomSalesFlow"
                          binary
                        /><label for="customSalesFlow" class="ml-2"
                          >Personalizar para este producto</label
                        >
                      </div>
                      <template v-if="hasCustomSalesFlow">
                        <div class="col-12 md:col-3">
                          <Checkbox
                            id="requireDelivery"
                            v-model="product.requireDeliveryOverride"
                            binary
                          /><label for="requireDelivery" class="ml-2"
                            >Requiere albarán</label
                          >
                        </div>
                        <div class="col-12 md:col-4">
                          <FloatLabel variant="on"
                            ><Select
                              id="invoicingPolicy"
                              v-model="product.invoicingPolicyOverride"
                              :options="invoicingPolicies"
                              optionLabel="label"
                              optionValue="value"
                              :disabled="
                                product.requireDeliveryOverride === false
                              "
                              class="w-full"
                            /><label for="invoicingPolicy"
                              >Política de facturación</label
                            ></FloatLabel
                          >
                        </div>
                      </template>
                      <div v-else class="col-12 md:col-8">
                        <span class="sales-flow-inherited"
                          ><i class="pi pi-sitemap"></i> Heredado del tipo
                          comercial: <b>{{ effectiveDeliveryLabel }}</b> ·
                          <b>{{ effectiveInvoicingPolicyLabel }}</b></span
                        >
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Panel>
          </TabPanel>

          <!-- COMPRAS -->

          <TabPanel v-if="product.purchase" value="1">
            <Panel>
              <div class="grid">
                <!-- UNIDAD DE MEDIDA -->
                <div class="col-12 md:col-3">
                  <FloatLabel variant="on">
                    <Select
                      id="uomPurchases"
                      v-model="product.uomIdPurchases"
                      :options="groupedUnits"
                      optionGroupLabel="label"
                      optionGroupChildren="items"
                      optionLabel="description"
                      optionValue="pkid"
                      class="w-full"
                      filter
                    />

                    <label for="uomPurchases"> Unidad de medida </label>
                  </FloatLabel>

                  <InlineMessage v-if="errors.uomIdPurchases" severity="error">
                    {{ errors.uomIdPurchases }}
                  </InlineMessage>
                </div>

                <!-- PRECIO DE COMPRA -->
                <div class="col-12 md:col-3">
                  <FloatLabel variant="on">
                    <InputNumber
                      id="purchasePrice"
                      v-model="product.purchasePrice"
                      class="w-full"
                      mode="decimal"
                      :minFractionDigits="2"
                      :maxFractionDigits="6"
                      :min="0"
                    />

                    <label for="purchasePrice"> Precio de Compra </label>
                  </FloatLabel>
                </div>

                <!-- IMPUESTO DE COMPRAS -->
                <div class="col-12 md:col-4">
                  <InputGroup>
                    <FloatLabel variant="on" class="w-full">
                      <Select
                        id="purchaseTax"
                        v-model="product.purchaseTaxId"
                        :options="salesTaxes"
                        optionLabel="description"
                        optionValue="pkid"
                        class="w-full"
                        filter
                      />

                      <label for="purchaseTax"> Impuesto de Compras </label>
                    </FloatLabel>

                    <Button
                      v-if="securityStore.hasPermission(PERM.PROD_TAX)"
                      icon="pi pi-plus"
                      severity="secondary"
                      @click="openNewPurchaseTax"
                    />
                  </InputGroup>
                </div>
              </div>

              <div class="supplier-section">
                <div class="supplier-section__header">
                  <div>
                    <b><i class="pi pi-truck"></i> Proveedores del producto</b>
                    <small
                      >Proveedores homologados o alternativos a los que puede
                      solicitarse este artículo o servicio.</small
                    >
                  </div>
                  <Button
                    label="Añadir proveedor"
                    icon="pi pi-plus"
                    size="small"
                    outlined
                    @click="addPurchaseSupplier"
                  />
                </div>
                <DataTable
                  :value="product.purchaseSuppliers"
                  dataKey="rowKey"
                  class="supplier-table"
                  scrollable
                >
                  <template #empty
                    ><div class="supplier-empty">
                      Todavía no se han asociado proveedores.
                    </div></template
                  >
                  <Column header="Proveedor" style="min-width: 270px"
                    ><template #body="{ data }"
                      ><SupplierLookup
                        v-model="data.supplierId"
                        :label="supplierLabel(data)"
                        @selected="selectPurchaseSupplier(data, $event)"
                        @cleared="clearPurchaseSupplier(data)" /></template
                  ></Column>
                  <Column header="Referencia proveedor" style="min-width: 160px"
                    ><template #body="{ data }"
                      ><InputText
                        v-model="data.supplierReference"
                        maxlength="100"
                        fluid /></template
                  ></Column>
                  <Column header="Precio" style="min-width: 125px"
                    ><template #body="{ data }"
                      ><InputNumber
                        v-model="data.price"
                        mode="currency"
                        currency="EUR"
                        locale="es-ES"
                        :min="0"
                        fluid /></template
                  ></Column>
                  <Column header="Pedido mínimo" style="min-width: 120px"
                    ><template #body="{ data }"
                      ><InputNumber
                        v-model="data.minimumOrder"
                        :min="0"
                        :maxFractionDigits="3"
                        fluid /></template
                  ></Column>
                  <Column header="Plazo (días)" style="min-width: 110px"
                    ><template #body="{ data }"
                      ><InputNumber
                        v-model="data.leadTimeDays"
                        :min="0"
                        :maxFractionDigits="0"
                        fluid /></template
                  ></Column>
                  <Column header="Estado" style="min-width: 145px"
                    ><template #body="{ data }"
                      ><Select
                        v-model="data.status"
                        :options="supplierStatuses"
                        optionLabel="label"
                        optionValue="value"
                        fluid /></template
                  ></Column>
                  <Column
                    header="Preferente"
                    style="width: 95px; text-align: center"
                    ><template #body="{ data }"
                      ><Checkbox
                        v-model="data.preferred"
                        binary
                        @change="markPreferredSupplier(data)" /></template
                  ></Column>
                  <Column style="width: 55px"
                    ><template #body="{ index }"
                      ><Button
                        icon="pi pi-trash"
                        severity="danger"
                        text
                        rounded
                        aria-label="Quitar proveedor"
                        @click="removePurchaseSupplier(index)" /></template
                  ></Column>
                </DataTable>
                <div
                  v-for="supplier in product.purchaseSuppliers"
                  :key="`notes-${supplier.rowKey}`"
                  class="supplier-notes"
                >
                  <span>{{
                    supplier.supplierName ||
                    "Proveedor pendiente de seleccionar"
                  }}</span>
                  <InputText
                    v-model="supplier.supplierDescription"
                    placeholder="Descripción utilizada por el proveedor"
                    maxlength="255"
                  />
                  <Button
                    :label="supplier.notes ? 'Notas' : 'Añadir nota'"
                    :icon="supplier.notes ? 'pi pi-comment' : 'pi pi-plus'"
                    severity="secondary"
                    outlined
                    size="small"
                    @click="openSupplierNotes(supplier)"
                  />
                </div>
              </div>
            </Panel>
          </TabPanel>

          <TabPanel v-if="manufacturingTabsAvailable" value="2">
            <Pn_SeccionesFicha v-model="fabSection" :sections="fabSections">
              <template #general-actions>
                <Button
                  label="Hoja de ruta de fabricación"
                  icon="pi pi-file-pdf"
                  size="small"
                  outlined
                  :disabled="!routeSheetAvailable"
                  v-tooltip.top="routeSheetHint"
                  @click="openRouteSheet"
                />
              </template>
              <template #general>
                <div class="manufacturing-nature-row">
                  <FloatLabel variant="on">
                    <Select
                      id="manufacturingNature"
                      v-model="product.manufacturingNature"
                      :options="manufacturingNatures"
                      optionLabel="label"
                      optionValue="value"
                      class="w-full"
                    />
                    <label for="manufacturingNature"
                      >Naturaleza de fabricación</label
                    >
                  </FloatLabel>
                  <small>{{ selectedManufacturingNature?.description }}</small>
                </div>
                <InlineMessage
                  v-if="isLogicalManufacturingProduct"
                  severity="info"
                  class="w-full mb-3"
                >
                  Este conjunto sólo organiza la formación. No genera existencia,
                  número de serie, lote, certificado ni controles propios; sus
                  componentes se desplegarán en el conjunto físico superior.
                </InlineMessage>
                <ProductOperationsPanel
                  v-if="product.pkid"
                  :productId="product.pkid"
                  :storable="false"
                  :manufacturable="true"
                  :supplyStrategy="product.supplyStrategy"
                />
              </template>

              <template #proceso>
                <div
                  class="manufacturing-process-row"
                >
                  <FloatLabel variant="on">
                    <Select
                      id="manufacturingProcessRevision"
                      v-model="product.manufacturingProcessRevisionId"
                      :options="manufacturingProcesses"
                      optionLabel="displayName"
                      optionValue="revisionId"
                      filter
                      showClear
                      class="w-full"
                    >
                      <template #value="{ value, placeholder }">
                        <span v-if="selectedProcessOption" class="process-option">
                          <span>{{ selectedProcessOption.displayName }}</span>
                          <Tag
                            v-if="selectedProcessOption.status === 'OBSOLETE'"
                            value="Obsoleta"
                            severity="warn"
                            rounded
                          />
                        </span>
                        <span v-else>{{ value ? "" : placeholder }}&nbsp;</span>
                      </template>
                      <template #option="{ option }">
                        <span class="process-option">
                          <span>{{ option.displayName }}</span>
                          <Tag
                            v-if="option.status === 'OBSOLETE'"
                            value="Obsoleta"
                            severity="warn"
                            rounded
                          />
                          <Tag
                            v-else-if="option.status === 'ACTIVE'"
                            value="Vigente"
                            severity="success"
                            rounded
                          />
                        </span>
                      </template>
                    </Select>
                    <label for="manufacturingProcessRevision"
                      >Proceso de fabricación preferente</label
                    >
                  </FloatLabel>
                  <small
                    >Se aplicará a esta pieza y aparecerá en su lista de
                    materiales.</small
                  >
                </div>
                <div v-if="product.manufacturingProcessRevisionId" class="manufacturing-times-card">
                  <div class="manufacturing-times-card__header">
                    <div>
                      <b>Tiempos teóricos de esta pieza</b>
                      <small>
                        Cada fase hereda el valor de la revisión. Personaliza sólo
                        las diferencias de esta referencia.
                      </small>
                    </div>
                    <Tag
                      :value="`${manufacturingApplicableCount} de ${manufacturingTimeRows.length} fases`"
                      severity="secondary"
                    />
                  </div>
                  <DataTable
                    :value="manufacturingTimeRows"
                    :loading="manufacturingTimesLoading"
                    dataKey="operationId"
                    scrollable
                    class="manufacturing-times-table"
                  >
                    <template #empty>
                      <div class="p-4 text-center text-color-secondary">
                        La revisión seleccionada todavía no tiene fases.
                      </div>
                    </template>
                    <Column header="Fase" frozen style="min-width: 260px">
                      <template #body="{ data }">
                        <div class="manufacturing-time-phase">
                          <b>{{ data.sequence }} · {{ data.phaseCode }}</b>
                          <span>{{ data.description || data.phaseDescription }}</span>
                          <PruebasFase :tests="testsOf(routeTests, data.phaseCode)" />
                        </div>
                      </template>
                    </Column>
                    <Column header="Aplicación" style="min-width: 165px">
                      <template #body="{ data }">
                        <div class="manufacturing-application-field">
                          <Checkbox
                            :modelValue="data.enabled"
                            binary
                            :disabled="!data.optional"
                            @update:modelValue="
                              setManufacturingOperationEnabled(data, $event)
                            "
                          />
                          <Tag
                            :value="
                              data.optional
                                ? data.enabled
                                  ? 'Opcional aplicada'
                                  : 'Opcional omitida'
                                : 'Obligatoria'
                            "
                            :severity="
                              data.optional
                                ? data.enabled
                                  ? 'success'
                                  : 'secondary'
                                : 'info'
                            "
                          />
                        </div>
                      </template>
                    </Column>
                    <template v-for="column in manufacturingTimeColumns" :key="column.key">
                    <Column
                      :header="column.label"
                      style="min-width: 190px"
                    >
                      <template #body="{ data }">
                        <div class="manufacturing-time-field">
                          <InputNumber
                            :modelValue="manufacturingTimeValue(data, column.key)"
                            :min="0"
                            :maxFractionDigits="3"
                            suffix=" min"
                            fluid
                            :disabled="!data.enabled"
                            @update:modelValue="
                              setManufacturingTime(data, column.key, $event)
                            "
                          />
                          <div>
                            <Tag
                              :value="manufacturingTimeOriginLabel(data, column.key)"
                              :severity="manufacturingTimeOriginSeverity(data, column.key)"
                            />
                            <Button
                              v-if="data[column.key] !== null"
                              icon="pi pi-undo"
                              text
                              rounded
                              size="small"
                              :disabled="!data.enabled"
                              title="Restablecer valor heredado"
                              aria-label="Restablecer valor heredado"
                              @click="resetManufacturingTime(data, column.key)"
                            />
                          </div>
                        </div>
                      </template>
                    </Column>
                    <Column v-if="column.key === 'unitMinutes'" header="Ensayo, incluido en la duración" style="min-width: 210px">
                      <template #body="{ data }">
                        <div v-for="test in manufacturingTestColumns" :key="test.key" class="manufacturing-time-field manufacturing-test-field">
                          <InputNumber
                            :modelValue="manufacturingTimeValue(data, test.key)"
                            :min="0"
                            :maxFractionDigits="3"
                            :suffix="test.suffix"
                            :placeholder="test.label"
                            :aria-label="`${test.label}, fase ${data.sequence}`"
                            :invalid="!!manufacturingTestProblem(data)"
                            fluid
                            :disabled="!data.enabled"
                            @update:modelValue="setManufacturingTime(data, test.key, $event)"
                          />
                          <Button
                            v-if="data[test.key] !== null"
                            icon="pi pi-undo"
                            text
                            rounded
                            size="small"
                            :disabled="!data.enabled"
                            title="Restablecer valor heredado"
                            aria-label="Restablecer valor heredado"
                            @click="resetManufacturingTime(data, test.key)"
                          />
                        </div>
                        <Message v-if="manufacturingTestProblem(data)" severity="error" size="small" variant="simple">{{ manufacturingTestProblem(data) }}</Message>
                      </template>
                    </Column>
                    </template>
                    <template #footer>
                      <div class="manufacturing-times-summary">
                        <span><b>Totales simples para 1 unidad</b></span>
                        <span
                          v-for="column in manufacturingTimeColumns"
                          :key="`total-${column.key}`"
                        >
                          {{ column.shortLabel }}:
                          <b>{{ formatManufacturingMinutes(manufacturingTimeTotals[column.key]) }}</b>
                        </span>
                      </div>
                    </template>
                  </DataTable>
                  <EffectiveRoutePreview
                    :levels="manufacturingEffectiveLevels"
                    :omitted-count="manufacturingOmittedCount"
                    :tests="routeTests"
                  />
                  <Message
                    v-if="routeTestsMissing.length && !manufacturingTimesLoading"
                    severity="error"
                    :closable="false"
                    icon="pi pi-exclamation-circle"
                  >
                    {{ routeTestsMissing.map((t) => `«${t.name}» se hace en la fase ${t.phaseCode} ${t.phase}`).join("; ") }}, y esta ruta no la aplica.
                    Sus órdenes no se podrán confirmar.
                  </Message>
                  <Message v-if="routeTestsFailed" severity="warn" :closable="false">
                    No se han podido cargar las pruebas de este artículo. Puede llevar alguna aunque no se vea aquí.
                  </Message>
                  <InlineMessage
                    v-if="manufacturingPendingTimeCount"
                    severity="warn"
                    class="w-full"
                  >
                    Hay {{ manufacturingPendingTimeCount }} valor(es) pendiente(s)
                    de configurar.
                  </InlineMessage>
                  <small class="manufacturing-times-note">
                    Estos totales son una suma teórica para una unidad. No estiman
                    la fecha final cuando existen ramas paralelas, calendarios o
                    recursos compartidos. El ensayo ya está dentro de la preparación y
                    del tiempo por unidad: no se suma. Si varias pruebas se hacen a
                    la vez, indica el tiempo real.
                  </small>
                </div>
                <small class="manufacturing-hint"
                  ><i class="pi pi-info-circle"></i> La futura orden conservará
                  una copia de la ruta y de los tiempos efectivos; los tiempos
                  reales se registrarán por separado.</small
                >
              </template>

              <template #materiales>
                <InlineMessage
                  v-if="!product.pkid"
                  severity="info"
                  class="w-full"
                >
                  Guarda primero el producto para poder definir su lista de
                  materiales.
                </InlineMessage>
                <template v-else>
                  <div class="bom-revision-card">
                    <div class="bom-toolbar">
                      <div>
                        <span class="bom-section-icon">
                          <i class="pi pi-file-edit"></i>
                        </span>
                        <span>
                          <b>Revisión de la lista</b>
                          <small
                            >Sólo puede existir una revisión vigente por
                            producto.</small
                          >
                        </span>
                      </div>
                      <div class="bom-toolbar__actions">
                        <div class="bom-toolbar__group bom-toolbar__revision">
                          <span class="bom-toolbar__group-label">Revisión seleccionada</span>
                          <div class="bom-toolbar__revision-controls">
                            <Select
                              v-model="selectedBomId"
                              :options="productBoms"
                              optionLabel="displayLabel"
                              optionValue="pkid"
                              placeholder="Seleccionar revisión"
                              @change="selectBomRevision"
                            />
                            <Button
                              label="Nueva revisión"
                              icon="pi pi-plus"
                              outlined
                              @click="newBomRevision"
                            />
                            <Button
                              v-if="bomForm.pkid"
                              icon="pi pi-trash"
                              severity="danger"
                              text
                              rounded
                              title="Eliminar revisión"
                              aria-label="Eliminar revisión"
                              @click="confirmDeleteBom"
                            />
                          </div>
                        </div>
                        <div class="bom-toolbar__group bom-toolbar__tools">
                          <span class="bom-toolbar__group-label">Herramientas</span>
                          <Button
                            label="Acciones"
                            icon="pi pi-ellipsis-v"
                            outlined
                            aria-haspopup="true"
                            aria-controls="bom-actions-menu"
                            @click="toggleBomActions"
                          />
                          <Menu
                            id="bom-actions-menu"
                            ref="bomActionsMenu"
                            :model="bomActionItems"
                            popup
                          />
                        </div>
                      </div>
                    </div>

                    <div class="bom-header-grid">
                      <FloatLabel variant="on">
                        <InputText
                          id="bomRevision"
                          v-model="bomForm.revision"
                          maxlength="30"
                          class="w-full"
                        />
                        <label for="bomRevision">Revisión *</label>
                      </FloatLabel>
                      <FloatLabel variant="on">
                        <Select
                          id="bomStatus"
                          v-model="bomForm.status"
                          :options="bomStatuses"
                          optionLabel="label"
                          optionValue="value"
                          class="w-full"
                        />
                        <label for="bomStatus">Estado</label>
                      </FloatLabel>
                      <FloatLabel variant="on">
                        <DatePicker
                          inputId="bomValidFrom"
                          v-model="bomForm.validFrom"
                          dateFormat="dd/mm/yy"
                          showIcon
                          class="w-full"
                        />
                        <label for="bomValidFrom">Válida desde</label>
                      </FloatLabel>
                      <FloatLabel variant="on">
                        <DatePicker
                          inputId="bomValidTo"
                          v-model="bomForm.validTo"
                          dateFormat="dd/mm/yy"
                          showIcon
                          class="w-full"
                        />
                        <label for="bomValidTo">Válida hasta</label>
                      </FloatLabel>
                      <FloatLabel variant="on" class="bom-description">
                        <InputText
                          id="bomDescription"
                          v-model="bomForm.description"
                          maxlength="255"
                          class="w-full"
                        />
                        <label for="bomDescription">Descripción</label>
                      </FloatLabel>
                    </div>
                  </div>

                  <div class="bom-components-card">
                    <div class="bom-lines-header">
                      <div>
                        <span class="bom-section-icon">
                          <i class="pi pi-box"></i>
                        </span>
                        <span>
                          <b>Componentes directos</b>
                          <small>
                            {{ bomForm.lines.length }}
                            {{ bomForm.lines.length === 1 ? "línea" : "líneas" }}. Los
                            subconjuntos con lista vigente se despliegan en el
                            árbol inferior.
                          </small>
                        </span>
                      </div>
                      <Button
                        label="Añadir componente"
                        icon="pi pi-plus"
                        size="small"
                        @click="addBomLine"
                      />
                    </div>
                    <Message
                      v-if="invalidBomLineCount && bomForm.status === 'OBSOLETE'"
                      severity="info"
                      :closable="false"
                      icon="pi pi-info-circle"
                      class="mb-3"
                      >Esta revisión se retira como obsoleta con
                      {{ invalidBomLineCount }}
                      {{ invalidBomLineCount === 1 ? "línea no válida" : "líneas no válidas" }}.
                      Para volver a activarla o ponerla en borrador tendrás que
                      corregirlas.</Message
                    >
                    <Message
                      v-else-if="invalidBomLineCount"
                      severity="error"
                      :closable="false"
                      icon="pi pi-exclamation-triangle"
                      class="mb-3"
                      >Lista de materiales no válida: {{ invalidBomLineCount }}
                      {{ invalidBomLineCount === 1 ? "línea no cumple" : "líneas no cumplen" }}
                      la regla de componentes almacenables con gestión de stock.
                      Sigue visible para que la corrijas; no se podrá guardar ni
                      publicar hasta entonces (sí retirarla como obsoleta).</Message
                    >
                    <DataTable
                      :value="bomForm.lines"
                      dataKey="rowKey"
                      scrollable
                      :rowClass="(line: BomLine) => (line.bomIssue ? 'bom-line-invalid' : '')"
                      class="bom-lines-table"
                    >
                      <template #empty
                        ><div class="p-4 text-center text-color-secondary">
                          Añade el primer componente de la lista.
                        </div></template
                      >
                      <Column header="Posición" style="width: 105px"
                        ><template #body="{ data }"
                          ><InputNumber
                            v-model="data.sequence"
                            :min="1"
                            :useGrouping="false"
                            fluid /></template
                      ></Column>
                      <Column
                        header="Producto / componente"
                        style="min-width: 330px"
                        ><template #body="{ data }"
                          ><ProductLookup
                            v-model="data.componentId"
                            mode="bom"
                            :label="bomComponentLabel(data)"
                            @selected="selectBomComponent(data, $event)"
                            @cleared="clearBomComponent(data)"
                          />
                          <small v-if="data.bomIssue" class="bom-line-issue">
                            <i class="pi pi-exclamation-triangle"></i>
                            {{ data.bomIssue }}
                          </small>
                          <small
                            v-if="bomInnerText(data)"
                            class="bom-branch-label"
                          >
                            <i class="pi pi-sitemap"></i>
                            También {{ bomInnerText(data) }}. Se suman.
                          </small></template
                        ></Column
                      >
                      <Column header="Cantidad" style="width: 130px"
                        ><template #body="{ data }"
                          ><InputNumber
                            v-model="data.quantity"
                            :min="0.000001"
                            :maxFractionDigits="6"
                            fluid /></template
                      ></Column>
                      <Column header="Unidad" style="min-width: 180px"
                        ><template #body="{ data }"
                          ><Select
                            v-model="data.uomId"
                            :options="units"
                            optionLabel="description"
                            optionValue="pkid"
                            filter
                            fluid /></template
                      ></Column>
                      <Column header="Notas" style="width: 150px"
                        ><template #body="{ data }"
                          ><Button
                            :label="data.notes ? 'Ver notas' : 'Añadir nota'"
                            :icon="data.notes ? 'pi pi-comment' : 'pi pi-plus'"
                            :severity="data.notes ? 'primary' : 'secondary'"
                            :outlined="!data.notes"
                            size="small"
                            @click="openBomLineNotes(data)" /></template
                      ></Column>
                      <Column style="width: 55px"
                        ><template #body="{ index }"
                          ><Button
                            icon="pi pi-trash"
                            severity="danger"
                            text
                            rounded
                            @click="removeBomLine(index)" /></template
                      ></Column>
                    </DataTable>
                  </div>

                  <Pn_ArbolMateriales
                    v-if="bomTreeNodes.length"
                    v-model:expandedKeys="bomExpandedKeys"
                    :nodes="bomTreeNodes"
                    :editable="securityStore.hasPermission(PERM.PROD_EDIT)"
                    @tracked="applyBomTracking"
                  />

                  <div class="bom-actions">
                    <Button
                      label="Guardar lista de materiales"
                      icon="pi pi-check"
                      @click="saveBom()"
                    />
                  </div>
                </template>
              </template>

              <template #entrega>
                <Message v-if="!product.manufacturingProcessRevisionId" severity="info" :closable="false" icon="pi pi-info-circle">
                  <span class="pf-next">Elige primero el proceso de fabricación: los componentes se entregan y consumen en sus fases.<Button label="Ir a Proceso y tiempos" size="small" text @click="fabSection = 'proceso'" /></span>
                </Message>
                <div v-else class="manufacturing-material-card">
                    <div class="manufacturing-material-policy-card">
                      <div class="manufacturing-material-policy-card__copy">
                        <b>Política de disponibilidad de materiales</b>
                        <small>{{ manufacturingMaterialPolicyDescription }}</small>
                      </div>
                      <FloatLabel variant="on">
                        <Select
                          id="manufacturingMaterialAvailabilityPolicy"
                          v-model="manufacturingMaterialAvailabilityPolicy"
                          :options="manufacturingMaterialPolicies"
                          optionLabel="label"
                          optionValue="value"
                          class="manufacturing-material-policy"
                        />
                        <label for="manufacturingMaterialAvailabilityPolicy">
                          Cuándo exigir disponibilidad
                        </label>
                      </FloatLabel>
                    </div>
                    <div class="manufacturing-material-card__header">
                      <div>
                        <b>Entrega y consumo por componente</b>
                        <small>
                          Define cuándo se prepara cada componente para producción
                          y en qué fase se consume realmente.
                        </small>
                      </div>
                      <div class="manufacturing-material-card__actions">
                        <Tag
                          :value="manufacturingMaterialAssignmentLabel"
                          :severity="manufacturingMaterialAssignmentSeverity"
                        />
                      </div>
                    </div>
                    <Message v-if="!selectedBomId && !bomForm.lines.length" severity="info" :closable="false" icon="pi pi-info-circle">
                    <span class="pf-next">Añade y guarda una lista de materiales para configurar su entrega a las fases.<Button label="Ir a la lista" size="small" text @click="fabSection = 'materiales'" /></span>
                  </Message>
                    <DataTable
                      v-if="selectedBomId || bomForm.lines.length"
                      :value="manufacturingMaterialRows"
                      :loading="manufacturingMaterialsLoading"
                      dataKey="componentId"
                      scrollable
                      class="manufacturing-material-table"
                    >
                      <template #empty>
                        <div class="p-4 text-center text-color-secondary">
                          La revisión seleccionada no tiene componentes directos.
                        </div>
                      </template>
                      <Column header="Componente" frozen style="min-width: 300px">
                        <template #body="{ data }">
                          <div class="manufacturing-material-component">
                            <b>{{ data.sequence }} · {{ data.componentCode }}</b>
                            <span>{{ data.componentDescription }}</span>
                            <small>{{ formatBomQuantity(data.quantity) }} {{ data.uomDescription }}</small>
                          </div>
                        </template>
                      </Column>
                      <Column
                        header="Preparar / entregar antes de"
                        style="min-width: 310px"
                      >
                        <template #body="{ data }">
                          <Select
                            v-model="data.availableOperationId"
                            :options="manufacturingMaterialOperationOptions"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Seleccionar operación"
                            filter
                            class="w-full"
                          />
                        </template>
                      </Column>
                      <Column header="Se consume en" style="min-width: 310px">
                        <template #body="{ data }">
                          <div class="manufacturing-material-consumption">
                            <Select
                              v-model="data.consumeOperationId"
                              :options="manufacturingMaterialOperationOptions"
                              optionLabel="label"
                              optionValue="value"
                              placeholder="Seleccionar operación"
                              filter
                              class="w-full"
                            />
                            <small
                              v-if="manufacturingMaterialRowError(data)"
                              class="manufacturing-material-error"
                            >
                              <i class="pi pi-exclamation-triangle"></i>
                              {{ manufacturingMaterialRowError(data) }}
                            </small>
                          </div>
                        </template>
                      </Column>
                    </DataTable>
                    <small class="manufacturing-times-note">
                      Los conjuntos fantasma siguen siendo agrupadores lógicos:
                      en la orden se desplegarán sus componentes físicos.
                    </small>
                </div>
              </template>

              <template #calidad>
                <div class="manufacturing-options">
                  <label
                    ><Checkbox
                      v-model="product.manufacturingCertificateRequired"
                      binary
                      :disabled="isLogicalManufacturingProduct"
                    />
                    Con certificado</label
                  >
                  <label
                    ><Checkbox
                      v-model="product.manufacturingQualityControl"
                      binary
                      :disabled="isLogicalManufacturingProduct"
                    />
                    Control de calidad</label
                  >
                </div>
                <Button
                  v-if="product.manufacturingCertificateRequired && securityStore.hasPermission(PERM.CERTIFICATES_VIEW)"
                  label="Ver qué certificados se piden"
                  icon="pi pi-verified"
                  size="small"
                  text
                  class="mt-3"
                  @click="openCertificates"
                />
              </template>
            </Pn_SeccionesFicha>
          </TabPanel>
          <TabPanel v-if="warehouseControlAvailable" value="4">
            <Panel class="stock-traceability-panel">
              <template #header>
                <div class="manufacturing-panel__header">
                  <div class="manufacturing-panel__icon">
                    <i class="pi pi-box"></i>
                  </div>
                  <div>
                    <small
                      >Se aplica tanto a productos comprados como
                      fabricados.</small
                    >
                  </div>
                </div>
              </template>
              <InlineMessage
                v-if="isLogicalManufacturingProduct"
                severity="info"
                class="w-full mb-3"
              >
                Los conjuntos fantasma no tienen existencia propia y no pueden
                usar números de serie ni lotes.
              </InlineMessage>
              <InlineMessage
                v-if="!serialUnitAllowed"
                :severity="product.manufacturingSerialNumber ? 'warn' : 'info'"
                class="w-full mb-3"
              >
                {{ serialUnitMessage }}
              </InlineMessage>
              <div class="manufacturing-options">
                <label
                  ><Checkbox
                    v-model="product.manufacturingSerialNumber"
                    binary
                    :disabled="isLogicalManufacturingProduct || !serialUnitAllowed"
                  />
                  Control individual por número de serie</label
                >
                <label
                  ><Checkbox
                    v-model="product.manufacturingLotTracking"
                    binary
                    :disabled="isLogicalManufacturingProduct"
                  />
                  Control por lotes</label
                >
              </div>
              <div v-if="product.manufacturingSerialNumber" class="serial-label-option">
                <label for="serialLabelMode">Etiquetas de las series al fabricar</label>
                <Select
                  id="serialLabelMode"
                  v-model="product.serialLabelMode"
                  :options="serialLabelModes"
                  optionLabel="label"
                  optionValue="value"
                  class="w-full"
                />
                <small>{{ serialLabelModeHelp }}</small>
              </div>
            </Panel>
          </TabPanel>
          <TabPanel v-if="operationsTabAvailable" value="5">
            <ProductOperationsPanel
              :productId="product.pkid || null"
              :storable="true"
              :manufacturable="false"
              :supplyStrategy="product.supplyStrategy"
            />
          </TabPanel>

          <!-- CARACTERÍSTICAS TÉCNICAS -->
          <TabPanel value="6">
            <section class="pf-technical">
              <Message v-if="!hasTechnicalClass" severity="info" :closable="false" icon="pi pi-info-circle">
                Elige arriba, en «Clase de producto», una clase concreta para ver y rellenar sus características.
              </Message>
              <template v-else>
                <p class="pf-class">{{ selectedTechnicalClass?.path }}<small v-if="applicableTechnicalAttributes.length">{{ technicalFilled }} de {{ applicableTechnicalAttributes.length }} rellenas</small></p>
                <div
                  v-if="applicableTechnicalAttributes.length"
                  class="technical-attributes-grid"
                >
                  <div
                    v-for="attribute in applicableTechnicalAttributes"
                    :key="attribute.pkid"
                    class="technical-attribute-field"
                  >
                    <FloatLabel v-if="attribute.dataType === 'TEXT'" variant="on">
                      <InputText
                        :id="`technical-${attribute.pkid}`"
                        :modelValue="technicalValue(attribute.pkid)"
                        class="w-full"
                        @update:modelValue="
                          setTechnicalValue(attribute.pkid, $event)
                        "
                      />
                      <label :for="`technical-${attribute.pkid}`">{{
                        technicalAttributeLabel(attribute)
                      }}</label>
                    </FloatLabel>
                    <FloatLabel
                      v-else-if="attribute.dataType === 'NUMBER'"
                      variant="on"
                    >
                      <InputNumber
                        :inputId="`technical-${attribute.pkid}`"
                        :modelValue="technicalNumberValue(attribute.pkid)"
                        class="w-full"
                        :suffix="
                          attribute.unit ? ` ${attribute.unit}` : undefined
                        "
                        :maxFractionDigits="6"
                        @update:modelValue="
                          setTechnicalValue(attribute.pkid, $event)
                        "
                      />
                      <label :for="`technical-${attribute.pkid}`">{{
                        technicalAttributeLabel(attribute, false)
                      }}</label>
                    </FloatLabel>
                    <FloatLabel
                      v-else-if="attribute.dataType === 'DATE'"
                      variant="on"
                    >
                      <DatePicker
                        :inputId="`technical-${attribute.pkid}`"
                        :modelValue="technicalDateValue(attribute.pkid)"
                        dateFormat="dd/mm/yy"
                        showIcon
                        class="w-full"
                        @update:modelValue="
                          setTechnicalDateValue(attribute.pkid, $event)
                        "
                      />
                      <label :for="`technical-${attribute.pkid}`">{{
                        technicalAttributeLabel(attribute)
                      }}</label>
                    </FloatLabel>
                    <FloatLabel
                      v-else-if="attribute.dataType === 'LIST'"
                      variant="on"
                    >
                      <Select
                        :id="`technical-${attribute.pkid}`"
                        :modelValue="technicalValue(attribute.pkid) || null"
                        :options="technicalAttributeOptions(attribute)"
                        class="w-full"
                        filter
                        showClear
                        @update:modelValue="
                          setTechnicalValue(attribute.pkid, $event)
                        "
                      />
                      <label :for="`technical-${attribute.pkid}`">{{
                        technicalAttributeLabel(attribute)
                      }}</label>
                    </FloatLabel>
                    <FloatLabel v-else variant="on">
                      <Select
                        :id="`technical-${attribute.pkid}`"
                        :modelValue="technicalValue(attribute.pkid) || null"
                        :options="technicalBooleanOptions"
                        optionLabel="label"
                        optionValue="value"
                        showClear
                        class="w-full"
                        @update:modelValue="
                          setTechnicalValue(attribute.pkid, $event)
                        "
                      />
                      <label :for="`technical-${attribute.pkid}`">{{
                        technicalAttributeLabel(attribute)
                      }}</label>
                    </FloatLabel>
                  </div>
                </div>
                <div v-else class="technical-attributes-empty">
                  <i class="pi pi-info-circle"></i>
                  Esta clase todavía no tiene características técnicas
                  configuradas.
                </div>
              </template>
            </section>
          </TabPanel>

          <!-- DOCUMENTACIÓN -->
          <TabPanel v-if="docSections.length" value="7">
            <Pn_SeccionesFicha v-if="docsOpened" v-model="docSection" fixedHeight :sections="docSections">
              <template #ficha>
                <Pn_FichaTecnica :productId="product.pkid" @state="technicalSheet = $event" />
              </template>
              <template #planos-actions>
                <Button v-if="product.pkid && securityStore.hasPermission(PERM.DRAWINGS_EDIT)" label="Nuevo plano" icon="pi pi-plus" size="small" outlined @click="drawingsPanel?.create()" />
              </template>
              <template #planos>
                <Pn_PlanosProducto ref="drawingsPanel" :product="{ id: product.pkid || null, code: product.code, description: product.description }" @state="drawingsState = $event" />
              </template>
              <template #certificados>
                <Pn_CertificadosProducto v-model:flagged="product.manufacturingCertificateRequired" editFlag :productId="product.pkid || null" :phantom="isLogicalManufacturingProduct" @state="certificatesState = $event" />
              </template>
              <template #documentos-actions>
                <Button v-if="product.pkid" label="Añadir documentos" icon="pi pi-plus" size="small" outlined @click="documentsPanel?.add()" />
              </template>
              <template #documentos>
                <Pn_DocumentosProducto ref="documentsPanel" :productId="product.pkid || null" :title="`Documentos de ${product.code || product.description}`" @state="documentCount = $event" @changed="emit('documents')" :toDrawing="canConvert" @drawing="convertToDrawing" />
              </template>
            </Pn_SeccionesFicha>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" severity="secondary" text @click="visible = false" />
          <Button
            v-if="securityStore.hasPermission(PERM.PROD_DOCS)"
            label="Guardar"
            icon="pi pi-check"
            @click="save"
          />
        </div>
      </div>
    </template>
  </Dialog>

  <Frm_FamiliaProductos ref="familiaProductosRef" @saved="handleFamilySaved" />
  <ManufacturingRouteReportDialog
    v-model:visible="routeSheetVisible"
    :product="{
      pkid: product.pkid ?? null,
      code: product.code,
      description: product.description,
    }"
    :boms="productBoms"
    :initialBomId="selectedBomId"
    :processRevisionId="product.manufacturingProcessRevisionId"
    :processId="routeSheetProcessId"
    :processLabel="selectedManufacturingProcessLabel"
  />
  <Frm_SalexTaxForm ref="salesTaxFormRef" @saved="handleSalesTaxSaved" />
  <Dialog
    v-model:visible="technicalCopyDialogVisible"
    modal
    header="Copiar características técnicas"
    :style="{ width: 'min(1050px, 96vw)' }"
    class="kiwik-dialog"
  >
    <div class="technical-copy-dialog">
      <div>
        <label class="technical-copy-label">Producto de origen</label>
        <ProductLookup
          v-model="technicalCopySourceId"
          :label="technicalCopySourceLabel"
          placeholder="Seleccionar producto de origen..."
          @selected="loadTechnicalCopySource"
          @cleared="clearTechnicalCopySource"
        />
      </div>
      <div v-if="technicalCopySourceClass" class="technical-copy-summary">
        <span><b>Clase:</b> {{ technicalCopySourceClass }}</span>
        <span
          >{{ technicalCopyRows.length }} característica(s) compatible(s)</span
        >
        <span v-if="technicalCopyIncompatibleCount">
          {{ technicalCopyIncompatibleCount }} no aplicable(s) a la clase actual
        </span>
      </div>
      <label v-if="technicalCopyRows.length" class="technical-copy-overwrite">
        <Checkbox
          v-model="technicalCopyOverwrite"
          binary
          @change="refreshTechnicalCopySelection"
        />
        Sobrescribir valores existentes
      </label>
      <DataTable
        v-if="technicalCopyRows.length"
        :value="technicalCopyRows"
        dataKey="attributeId"
        scrollable
        scrollHeight="45vh"
      >
        <Column style="width: 55px">
          <template #body="{ data }"
            ><Checkbox
              v-model="data.selected"
              binary
              :disabled="
                !data.sourceValue ||
                (!!data.currentValue && !technicalCopyOverwrite)
              "
          /></template>
        </Column>
        <Column field="name" header="Característica" />
        <Column field="sourceValue" header="Valor de origen" />
        <Column field="currentValue" header="Valor actual" />
      </DataTable>
      <InlineMessage
        v-else-if="technicalCopySourceId"
        severity="info"
        class="w-full"
      >
        El producto seleccionado no tiene valores compatibles para copiar.
      </InlineMessage>
    </div>
    <template #footer>
      <div class="kiwik-separator"></div>
      <Button
        label="Cancelar"
        text
        @click="technicalCopyDialogVisible = false"
      />
      <Button
        label="Copiar seleccionadas"
        icon="pi pi-copy"
        :disabled="!technicalCopyRows.some((row) => row.selected)"
        @click="applyTechnicalCopy"
      />
    </template>
  </Dialog>
  <Dialog
    v-model:visible="supplierNotesVisible"
    modal
    header="Notas del proveedor"
    :style="{ width: 'min(620px, 94vw)' }"
    class="kiwik-dialog"
  >
    <div class="supplier-notes-dialog">
      <span>{{ supplierNotesRow?.supplierName || "Proveedor" }}</span>
      <Textarea
        v-if="supplierNotesRow"
        v-model="supplierNotesRow.notes"
        rows="7"
        maxlength="1000"
        autoResize
        fluid
        placeholder="Observaciones internas sobre este proveedor y producto"
      />
      <small>{{ supplierNotesRow?.notes?.length || 0 }} / 1000</small>
    </div>
    <template #footer>
      <div class="kiwik-separator"></div>
      <Button
        label="Cerrar"
        icon="pi pi-check"
        @click="supplierNotesVisible = false"
      />
    </template>
  </Dialog>

  <Dialog
    v-model:visible="bomLineNotesVisible"
    modal
    header="Notas del componente"
    :style="{ width: 'min(680px, 94vw)' }"
    class="kiwik-dialog"
  >
    <div class="bom-notes-dialog">
      <div class="bom-notes-dialog__component">
        <i class="pi pi-box"></i>
        <span>{{ bomLineNotesLabel }}</span>
      </div>
      <Textarea
        v-if="bomLineNotesRow"
        v-model="bomLineNotesRow.notes"
        rows="8"
        maxlength="500"
        autoResize
        fluid
        placeholder="Indicaciones, observaciones o requisitos de este componente"
      />
      <small>{{ bomLineNotesRow?.notes?.length || 0 }} / 500</small>
    </div>
    <template #footer>
      <div class="kiwik-separator"></div>
      <Button
        label="Aceptar"
        icon="pi pi-check"
        @click="bomLineNotesVisible = false"
      />
    </template>
  </Dialog>

  <Dialog
    v-model:visible="bomCopyVisible"
    modal
    header="Copiar lista de materiales"
    :style="{ width: 'min(760px, 95vw)' }"
    class="kiwik-dialog"
  >
    <div class="bom-copy-dialog">
      <Message severity="info" :closable="false">
        Se copiará la revisión {{ bomForm.revision }} de
        <b>{{ product.code }}</b>. La pieza de origen no se modificará y la
        copia se creará como borrador.
      </Message>
      <div>
        <label class="bom-dialog-label">Pieza de destino *</label>
        <ProductLookup
          v-model="bomCopyTargetId"
          :label="bomCopyTargetLabel"
          @selected="selectBomCopyTarget"
          @cleared="clearBomCopyTarget"
        />
      </div>
      <div class="bom-copy-grid">
        <FloatLabel variant="on">
          <InputText
            id="bomCopyRevision"
            v-model="bomCopyRevision"
            maxlength="30"
            fluid
          />
          <label for="bomCopyRevision">Revisión de destino *</label>
        </FloatLabel>
        <FloatLabel variant="on">
          <InputText
            id="bomCopyDescription"
            v-model="bomCopyDescription"
            maxlength="255"
            fluid
          />
          <label for="bomCopyDescription">Descripción</label>
        </FloatLabel>
      </div>
    </div>
    <template #footer>
      <div class="bom-dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button
            label="Cancelar"
            severity="secondary"
            text
            :disabled="bomCopyBusy"
            @click="bomCopyVisible = false"
          />
          <Button
            label="Copiar formación"
            icon="pi pi-copy"
            :loading="bomCopyBusy"
            :disabled="!bomCopyTargetId || !bomCopyRevision.trim()"
            @click="copyBom"
          />
        </div>
      </div>
    </template>
  </Dialog>

  <Dialog
    v-model:visible="bomWhereUsedVisible"
    modal
    header="Dónde se usa esta pieza"
    :style="{ width: 'min(1180px, 96vw)' }"
    class="kiwik-dialog"
  >
    <div class="bom-where-used-heading">
      <i class="pi pi-sitemap"></i>
      <span>
        <b>{{ product.code }} — {{ product.description }}</b>
        <small
          >Usos directos e indirectos encontrados en revisiones vigentes o en
          borrador.</small
        >
      </span>
    </div>
    <DataTable
      :value="bomWhereUsedRows"
      :loading="bomWhereUsedLoading"
      stripedRows
      scrollable
      scrollHeight="52vh"
      class="bom-where-used-table"
    >
      <template #empty>
        <div class="p-4 text-center text-color-secondary">
          Esta pieza todavía no se utiliza en ninguna lista de materiales.
        </div>
      </template>
      <Column field="productCode" header="Pieza" style="width: 150px" />
      <Column field="productDescription" header="Descripción" />
      <Column header="Relación" style="width: 110px">
        <template #body="{ data }">
          <Tag
            :value="data.direct ? 'Directa' : `Nivel ${data.depth}`"
            :severity="data.direct ? 'success' : 'info'"
          />
        </template>
      </Column>
      <Column field="revision" header="Revisión" style="width: 90px" />
      <Column field="status" header="Estado" style="width: 105px">
        <template #body="{ data }">{{ bomStatusLabel(data.status) }}</template>
      </Column>
      <Column header="Cantidad" style="width: 120px">
        <template #body="{ data }">
          {{ data.quantity }} {{ data.uomDescription }}
        </template>
      </Column>
      <Column field="path" header="Ruta de utilización" />
    </DataTable>
    <template #footer>
      <div class="bom-dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button
            label="Cerrar"
            icon="pi pi-times"
            @click="bomWhereUsedVisible = false"
          />
        </div>
      </div>
    </template>
  </Dialog>

  <Dialog
    v-model:visible="technicalClassMaintenanceVisible"
    modal
    header="Clases de producto"
    :style="{ width: 'min(1100px, 96vw)' }"
    class="kiwik-dialog"
  >
    <div class="technical-class-maintenance-header">
      <div>
        <b>Estructura de clases técnicas</b>
        <small
          >Las clases utilizadas se conservan para proteger el histórico.</small
        >
      </div>
      <Button
        label="Nueva clase"
        icon="pi pi-plus"
        size="small"
        @click="openNewTechnicalClass"
      />
    </div>
    <div class="technical-class-tree-toolbar">
      <Button
        label="Expandir todo"
        icon="pi pi-angle-double-down"
        text
        size="small"
        @click="expandAllTechnicalClasses"
      />
      <Button
        label="Contraer todo"
        icon="pi pi-angle-double-up"
        text
        size="small"
        @click="collapseAllTechnicalClasses"
      />
    </div>
    <TreeTable
      :value="technicalClassTree"
      v-model:expandedKeys="technicalClassExpandedKeys"
      stripedRows
      scrollable
      scrollHeight="55vh"
      class="technical-class-tree"
    >
      <Column field="name" header="Clase" expander style="min-width: 280px">
        <template #body="{ node }">
          <div class="technical-class-tree-name">
            <i
              :class="['pi', node.children?.length ? 'pi-folder' : 'pi-tag']"
            ></i>
            <div>
              <span>{{ node.data.name }}</span>
              <small v-if="node.data.code !== 'PRODUCT'">
                {{ node.data.code }}
              </small>
            </div>
          </div>
        </template>
      </Column>
      <Column
        field="productCount"
        header="Productos"
        style="width: 105px"
        bodyClass="text-right"
      />
      <Column
        field="attributeCount"
        header="Atributos"
        style="width: 105px"
        bodyClass="text-right"
      />
      <Column
        field="childCount"
        header="Hijas"
        style="width: 85px"
        bodyClass="text-right"
      />
      <Column header="Estado" style="width: 110px">
        <template #body="{ node }">
          <span
            :class="[
              'technical-class-status',
              node.data.active ? 'is-active' : 'is-inactive',
            ]"
          >
            {{ node.data.active ? "Activa" : "Inactiva" }}
          </span>
        </template>
      </Column>
      <Column header="Acciones" style="width: 265px">
        <template #body="{ node }">
          <div class="flex gap-1">
            <Button
              icon="pi pi-plus"
              text
              rounded
              severity="success"
              title="Añadir clase hija"
              @click="openNewTechnicalClass(node.data)"
            />
            <Button
              icon="pi pi-pencil"
              text
              rounded
              severity="secondary"
              :disabled="node.data.code === 'PRODUCT'"
              title="Editar"
              @click="openEditTechnicalClass(node.data)"
            />
            <Button
              icon="pi pi-sliders-h"
              text
              rounded
              severity="secondary"
              :disabled="node.data.code === 'PRODUCT' || !node.data.active"
              title="Editar atributos técnicos"
              @click="openTechnicalAttributesDialog(node.data)"
            />
            <Button
              icon="pi pi-copy"
              text
              rounded
              severity="secondary"
              :disabled="node.data.code === 'PRODUCT' || !node.data.active"
              title="Copiar atributos desde otra clase"
              @click="openTechnicalAttributeClassCopy(node.data)"
            />
            <Button
              :icon="node.data.active ? 'pi pi-eye-slash' : 'pi pi-eye'"
              text
              rounded
              :severity="node.data.active ? 'danger' : 'success'"
              :disabled="node.data.code === 'PRODUCT'"
              :title="node.data.active ? 'Desactivar' : 'Activar'"
              @click="toggleTechnicalClass(node.data)"
            />
            <Button
              icon="pi pi-trash"
              text
              rounded
              severity="danger"
              :disabled="node.data.code === 'PRODUCT'"
              title="Eliminar clase"
              @click="confirmDeleteTechnicalClass(node.data)"
            />
          </div>
        </template>
      </Column>
    </TreeTable>
    <template #footer>
      <div class="kiwik-separator"></div>
      <Button
        label="Cerrar"
        icon="pi pi-times"
        @click="technicalClassMaintenanceVisible = false"
      />
    </template>
  </Dialog>

  <Dialog
    v-model:visible="technicalClassDialogVisible"
    modal
    :header="
      newTechnicalClass.pkid
        ? 'Editar clase de producto'
        : 'Nueva clase de producto'
    "
    :style="{ width: 'min(620px, 94vw)' }"
    class="kiwik-dialog"
  >
    <div class="technical-class-form">
      <FloatLabel variant="on">
        <InputText
          id="technicalClassName"
          v-model="newTechnicalClass.name"
          maxlength="145"
          class="w-full"
          autofocus
        />
        <label for="technicalClassName"> Nombre *</label>
      </FloatLabel>
      <FloatLabel variant="on">
        <Select
          id="technicalClassParent"
          v-model="newTechnicalClass.parentId"
          :options="productTechnicalClasses"
          optionLabel="path"
          optionValue="pkid"
          class="w-full"
          filter
        />
        <label for="technicalClassParent"> Clase superior *</label>
      </FloatLabel>
      <small>
        Ejemplo: al crear “Válvula” bajo “Producto”, se mostrará como “Producto
        / Válvula”.
      </small>
    </div>
    <template #footer>
      <div class="technical-class-dialog-footer">
        <div class="kiwik-separator"></div>
        <div class="technical-class-dialog-actions">
          <Button
            label="Cancelar"
            text
            @click="technicalClassDialogVisible = false"
          />
          <Button
            :label="
              newTechnicalClass.pkid ? 'Guardar cambios' : 'Crear y seleccionar'
            "
            icon="pi pi-check"
            class="technical-class-dialog-save"
            @click="saveTechnicalClass"
          />
        </div>
      </div>
    </template>
  </Dialog>

  <Dialog
    v-model:visible="technicalAttributeClassCopyVisible"
    modal
    header="Copiar atributos técnicos"
    :style="{ width: 'min(620px, 94vw)' }"
    class="kiwik-dialog"
  >
    <div class="technical-attribute-class-copy">
      <InlineMessage severity="info" class="w-full">
        Se añadirán a
        <b>{{ technicalAttributesClass?.path || "la clase seleccionada" }}</b>
        los atributos que todavía no existan. Podrás revisarlos antes de
        guardar.
      </InlineMessage>
      <FloatLabel variant="on">
        <Select
          id="technicalAttributeSourceClass"
          v-model="technicalAttributeSourceClassId"
          :options="technicalAttributeSourceClasses"
          optionLabel="path"
          optionValue="pkid"
          filter
          class="w-full"
        />
        <label for="technicalAttributeSourceClass">Copiar desde *</label>
      </FloatLabel>
    </div>
    <template #footer>
      <div class="kiwik-separator"></div>
      <Button
        label="Cancelar"
        text
        @click="technicalAttributeClassCopyVisible = false"
      />
      <Button
        label="Copiar y revisar"
        icon="pi pi-copy"
        :disabled="!technicalAttributeSourceClassId"
        @click="copyTechnicalAttributesFromClass"
      />
    </template>
  </Dialog>

  <Dialog
    v-model:visible="technicalAttributesDialogVisible"
    modal
    :header="`Atributos de ${technicalAttributesClass?.path || 'la clase'}`"
    :style="{ width: 'min(1400px, 97vw)' }"
    class="kiwik-dialog"
  >
    <div class="technical-attributes-editor-intro">
      <div>
        <b>Atributos definidos directamente en esta clase</b>
        <small
          >Los atributos heredados se administran desde su clase de
          origen.</small
        >
      </div>
      <Button
        label="Añadir atributo"
        icon="pi pi-plus"
        size="small"
        @click="addTechnicalAttribute"
      />
    </div>
    <InlineMessage
      v-if="inheritedTechnicalAttributes.length"
      severity="info"
      class="w-full mb-3"
    >
      Esta clase recibe {{ inheritedTechnicalAttributes.length }} atributo(s)
      heredado(s):
      {{ inheritedTechnicalAttributes.map((item) => item.name).join(", ") }}.
    </InlineMessage>
    <DataTable
      :value="technicalAttributeDrafts"
      dataKey="rowKey"
      stripedRows
      scrollable
      scrollHeight="52vh"
      class="technical-attributes-editor"
    >
      <Column header="Código" style="min-width: 135px">
        <template #body="{ data }"
          ><InputText
            v-model="data.code"
            maxlength="50"
            class="w-full"
            placeholder="Automático"
        /></template>
      </Column>
      <Column header="Nombre *" style="min-width: 190px">
        <template #body="{ data }"
          ><InputText v-model="data.name" maxlength="145" class="w-full"
        /></template>
      </Column>
      <Column header="Tipo *" style="min-width: 145px">
        <template #body="{ data }"
          ><Select
            v-model="data.dataType"
            :options="technicalAttributeTypes"
            optionLabel="label"
            optionValue="value"
            class="w-full"
        /></template>
      </Column>
      <Column header="Unidad" style="min-width: 105px">
        <template #body="{ data }"
          ><InputText
            v-model="data.unit"
            maxlength="30"
            class="w-full"
            placeholder="mm, bar..."
        /></template>
      </Column>
      <Column header="Valores permitidos" style="min-width: 230px">
        <template #body="{ data }"
          ><InputText
            v-model="data.options"
            :disabled="data.dataType !== 'LIST'"
            class="w-full"
            placeholder="Valor 1 | Valor 2"
        /></template>
      </Column>
      <Column header="Orden" style="width: 95px">
        <template #body="{ data }"
          ><InputNumber
            v-model="data.sortOrder"
            :min="0"
            :max="9999"
            :useGrouping="false"
            class="w-full"
        /></template>
      </Column>
      <Column header="Obligatorio" style="width: 105px" bodyClass="text-center">
        <template #body="{ data }"
          ><Checkbox v-model="data.required" binary
        /></template>
      </Column>
      <Column header="Heredable" style="width: 100px" bodyClass="text-center">
        <template #body="{ data }"
          ><Checkbox v-model="data.inheritable" binary
        /></template>
      </Column>
      <Column style="width: 55px">
        <template #body="{ index }"
          ><Button
            icon="pi pi-trash"
            severity="danger"
            text
            rounded
            @click="removeTechnicalAttribute(index)"
        /></template>
      </Column>
      <template #empty
        ><div class="p-4 text-center text-color-secondary">
          Añade el primer atributo técnico de esta clase.
        </div></template
      >
    </DataTable>
    <template #footer>
      <div class="technical-attributes-dialog-footer">
        <div class="kiwik-separator"></div>
        <div class="technical-attributes-dialog-actions">
          <Button
            label="Cancelar"
            text
            @click="technicalAttributesDialogVisible = false"
          />
          <Button
            label="Guardar atributos"
            icon="pi pi-check"
            class="technical-attributes-dialog-save"
            @click="saveTechnicalAttributes"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { testTimeProblem } from "@/services/Fabricacion/phaseQuality";
import { innerBranches, innerBranchText, repeatedComponents } from "@/services/Fabricacion/bomBranches";
import { backendUrl } from "@/services/backendUrl";
import ManufacturingRouteReportDialog from "@/components/dialogs/ManufacturingRouteReportDialog.vue";
import ProductPricePreview from "@/components/shared/ProductPricePreview.vue";

import { ref, watch, computed } from "vue";
import axios from "axios";
import ProductOperationsPanel from "./Pn_ProductoOperaciones.vue";
import PruebasFase from "../Calidad/Pn_PruebasFase.vue";
import { homeless, phaseTests, testsOf, type PhaseTest } from "@/services/Calidad/phaseTests";
import EffectiveRoutePreview from "./Pn_RutaEfectiva.vue";
import Pn_SeccionesFicha from "./Pn_SeccionesFicha.vue";
import Pn_DocumentosProducto from "./Pn_DocumentosProducto.vue";
import Pn_CertificadosProducto from "../Calidad/Pn_CertificadosProducto.vue";
import Pn_PlanosProducto from "./Planos/Pn_PlanosProducto.vue";
import Pn_FichaTecnica from "@/views/Fabricacion/Pn_FichaTecnica.vue";
import { documentSections, manufacturingSections } from "@/services/Productos/fichaSections";
import ToggleSwitch from "primevue/toggleswitch";
import FileUpload from "primevue/fileupload";

import Dialog from "primevue/dialog";
import Panel from "primevue/panel";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Checkbox from "primevue/checkbox";
import Select from "primevue/select";
import FloatLabel from "primevue/floatlabel";
import DataTable from "primevue/datatable";
import TreeTable from "primevue/treetable";
import Pn_ArbolMateriales from "@/views/Frm_Products/Pn_ArbolMateriales.vue";
import { allKeys, processStatusText, trackingOf, trackingText, type BomTreeNode, type ProductTracking } from "@/services/Fabricacion/bomTree";
import Column from "primevue/column";
import InputNumber from "primevue/inputnumber";
import Textarea from "primevue/textarea";
import Message from "primevue/message";
import Tag from "primevue/tag";
import Menu from "primevue/menu";
import SupplierLookup from "@/components/shared/SupplierLookup.vue";
import ProductLookup from "@/components/shared/ProductLookup.vue";
import {
  buildReportPdf,
  type ReportRow,
  type ReportVisual,
} from "@/services/Informes/reportEngine";

import Tabs from "primevue/tabs";
import TabList from "primevue/tablist";
import Tab from "primevue/tab";
import TabPanels from "primevue/tabpanels";
import TabPanel from "primevue/tabpanel";
import { useFormValidator } from "../../libs/HelperView";
import { useToast } from "primevue/usetoast";
import { useConfirm } from "primevue/useconfirm";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import Frm_FamiliaProductos from "../Frm_Products/Frm_FamiliasProductos/Frm_FamiliaProductos.vue";
import Frm_SalexTaxForm from "../Frm_SalexTax/Frm_SalesTaxForm.vue";

import type { ProductsDTO } from "../../models/ProductsDTO";

const CATEGORY_TYPE_FAMILY = 4;
const toast = useToast();
const confirm = useConfirm();
const companyStore = useCompanyStore();
const securityStore = useSecurityStore();
const salesTaxes = ref<any[]>([]);
const familiaProductosRef = ref();
const visible = ref(false);
const salesTaxFormRef = ref();
const activeTab = ref("0");
/** Sección abierta dentro de «Parámetros de Fabricación». */
const fabSection = ref("general");
/** Sección abierta dentro de «Documentación». No se pide nada al servidor hasta entrar en la pestaña. */
const docSection = ref("ficha");
const docsOpened = ref(false);
const documentsPanel = ref<InstanceType<typeof Pn_DocumentosProducto>>();
const documentCount = ref<number | null>(null);
const drawingsPanel = ref<InstanceType<typeof Pn_PlanosProducto>>();
const drawingsState = ref({ status: "", warn: false });
const certificatesState = ref({ status: "", warn: false });
const canConvert = computed(
  () =>
    securityStore.hasPermission(PERM.DRAWINGS_VIEW) &&
    securityStore.hasPermission(PERM.DRAWINGS_EDIT),
);
function convertToDrawing(file: File) {
  docSection.value = "planos";
  void drawingsPanel.value?.create(file);
}
watch(activeTab, (tab) => { if (tab === "7") docsOpened.value = true; });
const headerCollapsed = ref(false);
const imageInput = ref<HTMLInputElement | null>(null);
const { setRef, scrollToError } = useFormValidator();
const categories = ref<any[]>([]);
const families = ref<any[]>([]);
const units = ref<any[]>([]);
const productCategories = ref<any[]>([]);
const productCategoryTypes = ref<any[]>([]);
const productTechnicalClasses = ref<any[]>([]);
const productTechnicalAttributes = ref<TechnicalAttribute[]>([]);
const manufacturingProcesses = ref<any[]>([]);
const selectedProcessOption = computed(
  () =>
    manufacturingProcesses.value.find(
      (item) =>
        item.revisionId === product.value.manufacturingProcessRevisionId,
    ) ?? null,
);
const bomActionsMenu = ref();
type ManufacturingTimeKey =
  | "setupMinutes"
  | "unitMinutes"
  | "waitMinutes"
  | "subcontractMinutes"
  | "testFixedMinutes"
  | "testUnitMinutes";
type ManufacturingOperationTime = {
  operationId: number;
  sequence: number;
  phaseCode: string;
  phaseDescription: string;
  description: string;
  optional: boolean;
  enabled: boolean;
  predecessorSequences: number[];
  setupMinutes: number | null;
  unitMinutes: number | null;
  waitMinutes: number | null;
  subcontractMinutes: number | null;
  testFixedMinutes: number | null;
  testUnitMinutes: number | null;
  defaultTestFixedMinutes: number | null;
  defaultTestUnitMinutes: number | null;
  defaultSetupMinutes: number | null;
  defaultUnitMinutes: number | null;
  defaultWaitMinutes: number | null;
  defaultSubcontractMinutes: number | null;
};
type ManufacturingMaterialOperation = {
  componentId: number;
  componentCode: string;
  componentDescription: string;
  quantity: number;
  uomDescription: string;
  sequence: number;
  manufacturingNature: string;
  availableOperationId: number | null;
  consumeOperationId: number | null;
};
const manufacturingTimeColumns: Array<{
  key: ManufacturingTimeKey;
  defaultKey:
    | "defaultSetupMinutes"
    | "defaultUnitMinutes"
    | "defaultWaitMinutes"
    | "defaultSubcontractMinutes";
  label: string;
  shortLabel: string;
}> = [
  {
    key: "setupMinutes",
    defaultKey: "defaultSetupMinutes",
    label: "Preparación / lote",
    shortLabel: "Preparación",
  },
  {
    key: "unitMinutes",
    defaultKey: "defaultUnitMinutes",
    label: "Por unidad",
    shortLabel: "Por unidad",
  },
  {
    key: "waitMinutes",
    defaultKey: "defaultWaitMinutes",
    label: "Espera tecnológica",
    shortLabel: "Espera",
  },
  {
    key: "subcontractMinutes",
    defaultKey: "defaultSubcontractMinutes",
    label: "Subcontratación",
    shortLabel: "Subcontratación",
  },
];
/** Parte de esa duración que es ensayo. No es otro tiempo: ni suma en los totales ni cuenta como pendiente. */
const manufacturingTestColumns = [
  { key: "testFixedMinutes", defaultKey: "defaultTestFixedMinutes", label: "Fijo", suffix: " min fijo" },
  { key: "testUnitMinutes", defaultKey: "defaultTestUnitMinutes", label: "Por unidad", suffix: " min / ud." },
] as const;
const manufacturingTestProblem = (row: ManufacturingOperationTime) =>
  row.enabled
    ? testTimeProblem(
        manufacturingTimeValue(row, "setupMinutes"),
        manufacturingTimeValue(row, "unitMinutes"),
        manufacturingTimeValue(row, "testFixedMinutes"),
        manufacturingTimeValue(row, "testUnitMinutes"),
      )
    : "";
const manufacturingTimeRows = ref<ManufacturingOperationTime[]>([]);
const manufacturingTimesLoading = ref(false);
/** Pruebas que lleva el artículo en cada fase. Se configuran en Calidad; aquí solo se señalan. */
const routeTests = ref<PhaseTest[]>([]);
const routeTestsFailed = ref(false);
const routeTestsMissing = computed(() =>
  manufacturingTimeRows.value.length
    ? homeless(routeTests.value, manufacturingTimeRows.value.filter((row) => row.enabled).map((row) => row.phaseCode))
    : [],
);
let routeTestsRequest = 0;
const loadRouteTests = async (revisionId: number | null) => {
  const request = ++routeTestsRequest;
  routeTests.value = [];
  routeTestsFailed.value = false;
  if (!revisionId || !product.value.pkid) return;
  try {
    const found = await phaseTests(product.value.pkid);
    if (request === routeTestsRequest) routeTests.value = found;
  } catch {
    if (request === routeTestsRequest) routeTestsFailed.value = true;
  }
};
const manufacturingTimesRevisionId = ref<number | null>(null);
const manufacturingMaterialAvailabilityPolicy = ref("COMPLETE");
const manufacturingMaterialPolicies = [
  { label: "Disponibilidad completa", value: "COMPLETE" },
  { label: "Por operación", value: "BY_OPERATION" },
];
const manufacturingMaterialPolicyDescription = computed(() =>
  manufacturingMaterialAvailabilityPolicy.value === "COMPLETE"
    ? "Todos los componentes se comprueban y reservan antes de iniciar la orden. Las fases inferiores sólo organizan su entrega y consumo."
    : "Cada componente se comprueba y reserva cuando la orden alcanza la fase indicada para prepararlo o entregarlo.",
);
const manufacturingMaterialRows = ref<ManufacturingMaterialOperation[]>([]);
const manufacturingMaterialsLoading = ref(false);
let manufacturingMaterialsRequest = 0;
let manufacturingTimesRequest = 0;
const productBoms = ref<ProductBom[]>([]);
const selectedBomId = ref<number | null>(null);
const bomForm = ref<ProductBom>(createEmptyBom());
const bomExpandedKeys = ref<Record<string, boolean>>({});
const bomLineNotesVisible = ref(false);
const bomLineNotesRow = ref<BomLine | null>(null);
const bomCopyVisible = ref(false);
const bomCopyTargetId = ref<number | null>(null);
const bomCopyTargetLabel = ref("");
const bomCopyRevision = ref("01");
const bomCopyDescription = ref("");
const bomCopyBusy = ref(false);
const bomWhereUsedVisible = ref(false);
const bomWhereUsedLoading = ref(false);
const bomWhereUsedRows = ref<BomWhereUsed[]>([]);
const salesTaxFormMode = ref<"sale" | "purchase" | null>(null);
const technicalClassDialogVisible = ref(false);
const technicalClassMaintenanceVisible = ref(false);
const technicalClassMaintenance = ref<any[]>([]);
const technicalClassTree = ref<any[]>([]);
const technicalClassExpandedKeys = ref<Record<string, boolean>>({});
const newTechnicalClass = ref<{
  pkid: number | null;
  name: string;
  parentId: number | null;
}>({
  pkid: null,
  name: "",
  parentId: null,
});
const technicalAttributesDialogVisible = ref(false);
const technicalAttributesClassId = ref<number | null>(null);
const technicalAttributeClassCopyVisible = ref(false);
const technicalAttributeSourceClassId = ref<number | null>(null);
const technicalCopyDialogVisible = ref(false);
const technicalCopySourceId = ref<number | null>(null);
const technicalCopySourceLabel = ref("");
const technicalCopySourceClass = ref("");
const technicalCopyOverwrite = ref(false);
const technicalCopyIncompatibleCount = ref(0);
const technicalCopyRows = ref<
  Array<{
    attributeId: number;
    name: string;
    sourceValue: string;
    currentValue: string;
    selected: boolean;
  }>
>([]);
const technicalAttributeDrafts = ref<TechnicalAttributeDraft[]>([]);

type TechnicalAttribute = {
  pkid: number;
  classId: number;
  code: string;
  name: string;
  dataType: "TEXT" | "NUMBER" | "BOOLEAN" | "DATE" | "LIST";
  unit: string | null;
  required: boolean;
  inheritable: boolean;
  options: string | null;
  sortOrder: number;
};

type TechnicalAttributeDraft = Omit<TechnicalAttribute, "pkid"> & {
  pkid: number | null;
  rowKey: string;
};

type TechnicalAttributeValue = {
  attributeId: number;
  value: string;
};

type BomLine = {
  rowKey: string;
  pkid: number | null;
  componentId: number | null;
  componentCode: string;
  componentDescription: string;
  quantity: number;
  uomId: number | null;
  uomDescription: string;
  sequence: number;
  notes: string;
  manufacturingNature: string;
  manufacturingProcess: string;
  manufacturingProcessStatus?: string | null;
  manufacturingProcessId: number | null;
  manufacturingProcessRevisionId: number | null;
  materialAvailabilityPolicy: string;
  componentBomId: number | null;
  /** Motivo por el que el componente no es válido en una lista (consumible, servicio, sin tipo...). Solo informa: la línea sigue visible. */
  bomIssue?: string | null;
  stockPhysical: number;
  stockReserved: number;
  stockAvailable: number;
  /** Control de almacén del artículo (serie, lote o ninguno). */
  control?: ProductTracking | null;
  children?: BomLine[];
};

type ProductBom = {
  pkid: number | null;
  revision: string;
  description: string;
  status: "DRAFT" | "ACTIVE" | "OBSOLETE";
  validFrom: Date | null;
  validTo: Date | null;
  lines: BomLine[];
  displayLabel?: string;
};

type BomWhereUsed = {
  productId: number;
  productCode: string;
  productDescription: string;
  revision: string;
  status: string;
  direct: boolean;
  depth: number;
  quantity: number;
  uomDescription: string;
  path: string;
};

function createEmptyBom(): ProductBom {
  return {
    pkid: null,
    revision: "01",
    description: "",
    status: "DRAFT",
    validFrom: null,
    validTo: null,
    lines: [],
  };
}

type Product = {
  pkid: number | null;

  code: string;

  barcode: string;

  description: string;

  descriptionEn: string;

  categoryId: number | null;

  familyId: number | null;

  uomId: number | null;

  uomIdPurchases: number | null;

  sale: boolean;

  purchase: boolean;

  active: boolean;

  image: string | null;

  salesDescription: string;

  purchasesDescription: string;

  dateUp: Date | null;

  salePrice: number | null;

  saleTaxId: number | null;

  purchasePrice: number | null;

  purchaseTaxId: number | null;

  productCategoryId: number | null;

  technicalClassId: number | null;

  technicalAttributeValues: TechnicalAttributeValue[];

  requireDeliveryOverride: boolean | null;

  invoicingPolicyOverride: string | null;

  purchaseSuppliers: PurchaseSupplier[];
  supplyStrategy: "STANDARD" | "BUY" | "MAKE" | "SUBCONTRACT" | "MAKE_OR_BUY";
  manufacturingNature: "PHYSICAL" | "ASSEMBLY" | "PHANTOM" | "MATERIAL";
  manufacturingSerialNumber: boolean;
  serialLabelMode: "NO" | "ASK" | "ALWAYS";
  manufacturingLotTracking: boolean;
  manufacturingCertificateRequired: boolean;
  manufacturingQualityControl: boolean;
  manufacturingMaterialTraceability: boolean;
  manufacturingProcessRevisionId: number | null;
  manufacturingProcessLabel: string;
  /** Estado de la revisión asignada al guardar; lo envía el Back. */
  manufacturingProcessStatus?: string | null;
};

type PurchaseSupplier = {
  rowKey: string;
  id: number | null;
  supplierId: number | null;
  supplierCode: string;
  supplierName: string;
  supplierReference: string;
  supplierDescription: string;
  price: number;
  minimumOrder: number | null;
  leadTimeDays: number | null;
  status: "APPROVED" | "PROVISIONAL" | "BLOCKED";
  preferred: boolean;
  notes: string;
};

const serialLabelModes = [
  { value: "NO", label: "No imprimir" },
  { value: "ASK", label: "Preguntar al registrar el parte" },
  { value: "ALWAYS", label: "Imprimir siempre" },
];
const serialLabelModeHelp = computed(
  () =>
    ({
      NO: "No se ofrece imprimir al crear las series; siempre se puede reimprimir desde la serie o la OF.",
      ASK: "Al registrar un parte que crea series se ofrece imprimir sus etiquetas.",
      ALWAYS: "Al crear las series se abre la impresión directamente.",
    })[product.value.serialLabelMode] ?? "",
);

const createProduct = (): Product => ({
  pkid: null,
  image: null,

  code: "",

  barcode: "",

  description: "",

  descriptionEn: "",

  categoryId: null,

  familyId: null,

  uomId: 1,

  uomIdPurchases: 1,

  sale: true,

  purchase: false,

  active: true,

  salesDescription: "",

  purchasesDescription: "",

  dateUp: new Date(),

  salePrice: 0,
  saleTaxId: null,

  purchasePrice: 0,

  purchaseTaxId: null,

  productCategoryId: null,

  technicalClassId: null,

  technicalAttributeValues: [],

  requireDeliveryOverride: null,

  invoicingPolicyOverride: null,

  purchaseSuppliers: [],
  supplyStrategy: "STANDARD",
  manufacturingNature: "PHYSICAL",
  manufacturingSerialNumber: false,
  serialLabelMode: "NO",
  manufacturingLotTracking: false,
  manufacturingCertificateRequired: false,
  manufacturingQualityControl: false,
  manufacturingMaterialTraceability: false,
  manufacturingProcessRevisionId: null,
  manufacturingProcessLabel: "",
});

const product = ref<Product>(createProduct());
const supplierNotesVisible = ref(false);
const supplierNotesRow = ref<PurchaseSupplier | null>(null);
const supplierStatuses = [
  { label: "Homologado", value: "APPROVED" },
  { label: "Provisional", value: "PROVISIONAL" },
  { label: "Bloqueado", value: "BLOCKED" },
];
const supplyStrategies = [
  { label: "Producto estándar", value: "STANDARD" },
  { label: "Compra directa", value: "BUY" },
  { label: "Fabricación interna", value: "MAKE" },
  { label: "Fabricación externa", value: "SUBCONTRACT" },
  { label: "Fabricación o compra", value: "MAKE_OR_BUY" },
];
const manufacturingStrategyValues = ["MAKE", "SUBCONTRACT", "MAKE_OR_BUY"];
const manufacturingNatures = [
  {
    label: "Producto físico",
    value: "PHYSICAL",
    description: "Producto final físico, vendible o entregable.",
  },
  {
    label: "Conjunto fabricado o montado",
    value: "ASSEMBLY",
    description: "Conjunto físico que puede tener una orden propia.",
  },
  {
    label: "Conjunto lógico (fantasma)",
    value: "PHANTOM",
    description: "Agrupador sin existencia ni orden independiente.",
  },
  {
    label: "Componente o materia prima",
    value: "MATERIAL",
    description: "Elemento físico consumido por otro producto o conjunto.",
  },
];
const bomStatuses = [
  { label: "Borrador", value: "DRAFT" },
  { label: "Vigente", value: "ACTIVE" },
  { label: "Obsoleta", value: "OBSOLETE" },
];
const manufacturingNatureLabels: Record<string, string> = {
  PHYSICAL: "Producto físico",
  ASSEMBLY: "Conjunto fabricado",
  PHANTOM: "Fantasma",
  MATERIAL: "Componente / materia prima",
};
const isManufacturingStrategy = computed(() =>
  manufacturingStrategyValues.includes(product.value.supplyStrategy),
);
/**
 * El tipo logístico gobierna la fabricación: sólo un artículo almacenable (su tipo gestiona almacén) puede
 * fabricarse y tener parámetros de fabricación y lista de materiales propios. Un consumible o un servicio no,
 * aunque puede figurar como línea en la lista de otro artículo.
 */
const manufacturingTypeAllowed = computed(
  () =>
    productCategories.value.find(
      (item) => item.pkid === product.value.productCategoryId,
    )?.manageWarehouse === true,
);
const manufacturingTabsAvailable = computed(
  () => isManufacturingStrategy.value && manufacturingTypeAllowed.value,
);
/** Explica por qué la estrategia elegida no es válida para el tipo; no la cambia, pide elegir otra. */
const strategyTypeConflict = computed(() => {
  if (!isManufacturingStrategy.value || manufacturingTypeAllowed.value) return "";
  const label =
    supplyStrategies.find((item) => item.value === product.value.supplyStrategy)
      ?.label ?? product.value.supplyStrategy;
  return `La estrategia «${label}» implica fabricar y no es válida para este tipo de artículo: un consumible o un servicio no gestiona stock ni tiene ruta ni lista de materiales propias. Elige otra estrategia (Producto estándar o Compra directa) o cambia el tipo de producto.`;
});
const isLogicalManufacturingProduct = computed(
  () => product.value.manufacturingNature === "PHANTOM",
);
const selectedProductCategory = computed(
  () =>
    productCategories.value.find(
      (category) => category.pkid === product.value.productCategoryId,
    ) ?? null,
);
const isWarehouseManagedProduct = computed(
  () => selectedProductCategory.value?.manageWarehouse === true,
);
/** Código estable de la categoría de unidad de medida «Unidad» (conteo por piezas). */
const UNIT_CATEGORY_CODE = "UNIT";
/**
 * El panel «Control de almacén y trazabilidad» sólo aplica si la unidad de stock es de la categoría Unidad
 * y el tipo logístico es almacenable (no consumible ni servicio). Si se desconoce la unidad, su categoría
 * o el tipo, no se ofrece. Ocultarlo no borra la configuración de series ni de lotes ya guardada.
 */
/**
 * Las series sólo se admiten si la unidad de stock es la unidad individual (la regla la decide el Back y llega
 * en `serialCapable`). Un artículo en docenas, o en cualquier múltiplo, puede gestionar stock pero no series.
 */
const serialUnitAllowed = computed(
  () =>
    units.value.find((item) => item.pkid === product.value.uomId)
      ?.serialCapable === true,
);
const serialUnitMessage = computed(() =>
  product.value.manufacturingSerialNumber
    ? "El control por número de serie está activado, pero la unidad de medida de stock no es la unidad individual (por ejemplo, docenas). Desmárcalo o elige la unidad individual; mientras tanto no se podrá guardar."
    : "Las series sólo se admiten cuando la unidad de medida de stock es la unidad individual. Un artículo en docenas puede gestionar stock y lotes, pero no series.",
);
const warehouseControlAvailable = computed(() => {
  const unit = units.value.find((item) => item.pkid === product.value.uomId);
  const type = productCategories.value.find(
    (item) => item.pkid === product.value.productCategoryId,
  );
  // Si el artículo conserva el control por serie con una unidad incompatible, el panel sigue visible para que
  // el usuario pueda corregirlo; si no, se oculta sin borrar la configuración guardada.
  return (
    type?.manageWarehouse === true &&
    (unit?.categoryCode === UNIT_CATEGORY_CODE ||
      product.value.manufacturingSerialNumber === true)
  );
});
/** Pestaña de consulta de existencias. La fabricación en curso se ve en «Parámetros de Fabricación», sección General. */
const operationsTabAvailable = computed(
  () => !!product.value.pkid && warehouseControlAvailable.value,
);
const selectedManufacturingNature = computed(() =>
  manufacturingNatures.find(
    (item) => item.value === product.value.manufacturingNature,
  ),
);
const selectedManufacturingProcessLabel = computed(
  () =>
    manufacturingProcesses.value.find(
      (item) =>
        item.revisionId === product.value.manufacturingProcessRevisionId,
    )?.displayName || product.value.manufacturingProcessLabel || "Sin asignar",
);
const manufacturingTimeDefaultKey = (key: ManufacturingTimeKey) =>
  [...manufacturingTimeColumns, ...manufacturingTestColumns].find((column) => column.key === key)!.defaultKey;
const manufacturingTimeValue = (
  row: ManufacturingOperationTime,
  key: ManufacturingTimeKey,
) => row[key] ?? row[manufacturingTimeDefaultKey(key)];
const manufacturingTimeOriginLabel = (
  row: ManufacturingOperationTime,
  key: ManufacturingTimeKey,
) => {
  if (row[key] !== null) return "Personalizado";
  return row[manufacturingTimeDefaultKey(key)] !== null
    ? "Heredado"
    : "Pendiente";
};
const manufacturingTimeOriginSeverity = (
  row: ManufacturingOperationTime,
  key: ManufacturingTimeKey,
): "success" | "secondary" | "warn" => {
  if (row[key] !== null) return "success";
  return row[manufacturingTimeDefaultKey(key)] !== null ? "secondary" : "warn";
};
const setManufacturingTime = (
  row: ManufacturingOperationTime,
  key: ManufacturingTimeKey,
  value: number | null,
) => {
  row[key] = value == null ? null : Number(value);
};
const resetManufacturingTime = (
  row: ManufacturingOperationTime,
  key: ManufacturingTimeKey,
) => {
  row[key] = null;
};
const setManufacturingOperationEnabled = (
  row: ManufacturingOperationTime,
  value: boolean | undefined,
) => {
  row.enabled = row.optional ? value !== false : true;
};
const manufacturingApplicableCount = computed(
  () => manufacturingTimeRows.value.filter((row) => row.enabled).length,
);
const manufacturingOmittedCount = computed(
  () => manufacturingTimeRows.value.length - manufacturingApplicableCount.value,
);
const manufacturingEffectiveLevels = computed(() => {
  type EffectiveOperation = ManufacturingOperationTime & {
    effectivePredecessorSequences: number[];
  };
  const rowsBySequence = new Map(
    manufacturingTimeRows.value.map((row) => [row.sequence, row]),
  );
  const effectiveMemo = new Map<number, number[]>();
  const resolvePredecessors = (sequence: number, visiting = new Set<number>()): number[] => {
    if (effectiveMemo.has(sequence)) return effectiveMemo.get(sequence)!;
    if (visiting.has(sequence)) return [];
    visiting.add(sequence);
    const operation = rowsBySequence.get(sequence);
    const result = new Set<number>();
    (operation?.predecessorSequences || []).forEach((predecessorSequence) => {
      const predecessor = rowsBySequence.get(predecessorSequence);
      if (!predecessor) return;
      if (predecessor.enabled) result.add(predecessorSequence);
      else
        resolvePredecessors(predecessorSequence, visiting).forEach((item) =>
          result.add(item),
        );
    });
    visiting.delete(sequence);
    const resolved = [...result].sort((left, right) => left - right);
    effectiveMemo.set(sequence, resolved);
    return resolved;
  };
  const remaining = manufacturingTimeRows.value
    .filter((row) => row.enabled)
    .map<EffectiveOperation>((row) => ({
      ...row,
      effectivePredecessorSequences: resolvePredecessors(row.sequence),
    }));
  const levels: EffectiveOperation[][] = [];
  const placed = new Set<number>();
  while (remaining.length) {
    const level = remaining.filter((row) =>
      row.effectivePredecessorSequences.every((sequence) => placed.has(sequence)),
    );
    if (!level.length) {
      levels.push(remaining.splice(0));
      break;
    }
    level.sort((left, right) => left.sequence - right.sequence);
    levels.push(level);
    level.forEach((row) => {
      placed.add(row.sequence);
      remaining.splice(remaining.indexOf(row), 1);
    });
  }
  return levels;
});
const manufacturingTimeTotals = computed<Record<ManufacturingTimeKey, number>>(
  () => {
    const totals = {
      setupMinutes: 0,
      unitMinutes: 0,
      waitMinutes: 0,
      subcontractMinutes: 0,
      testFixedMinutes: 0,
      testUnitMinutes: 0,
    };
    manufacturingTimeRows.value.forEach((row) => {
      if (!row.enabled) return;
      manufacturingTimeColumns.forEach((column) => {
        totals[column.key] += manufacturingTimeValue(row, column.key) ?? 0;
      });
    });
    return totals;
  },
);
const manufacturingPendingTimeCount = computed(() =>
  manufacturingTimeRows.value.reduce(
    (total, row) =>
      total +
      (row.enabled
        ?
      manufacturingTimeColumns.filter(
        (column) => manufacturingTimeValue(row, column.key) === null,
      ).length
        : 0),
    0,
  ),
);
const formatManufacturingMinutes = (value: number) =>
  `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 3 }).format(value)} min`;
const normalizeManufacturingTime = (value: unknown) =>
  value == null || value === "" ? null : Number(value);
const loadManufacturingTimes = async (revisionId: number | null) => {
  void loadRouteTests(revisionId);
  const request = ++manufacturingTimesRequest;
  manufacturingTimeRows.value = [];
  manufacturingTimesRevisionId.value = null;
  manufacturingMaterialAvailabilityPolicy.value = "COMPLETE";
  if (!revisionId) return;
  manufacturingTimesLoading.value = true;
  try {
    const { data } = await axios.get(
      backendUrl(`/WebGetProductManufacturingProcessTimes/${revisionId}`),
      { params: product.value.pkid ? { productId: product.value.pkid } : {} },
    );
    if (request !== manufacturingTimesRequest) return;
    manufacturingTimeRows.value = (data.operations || []).map((item: any) => ({
      operationId: Number(item.operationId),
      sequence: Number(item.sequence),
      phaseCode: item.phaseCode || "Fase",
      phaseDescription: item.phaseDescription || "",
      description: item.description || "",
      optional: Boolean(item.optional),
      enabled: item.optional ? item.enabled !== false : true,
      predecessorSequences: (item.predecessorSequences || []).map(Number),
      setupMinutes: normalizeManufacturingTime(item.setupMinutes),
      unitMinutes: normalizeManufacturingTime(item.unitMinutes),
      waitMinutes: normalizeManufacturingTime(item.waitMinutes),
      subcontractMinutes: normalizeManufacturingTime(item.subcontractMinutes),
      testFixedMinutes: normalizeManufacturingTime(item.testFixedMinutes),
      testUnitMinutes: normalizeManufacturingTime(item.testUnitMinutes),
      defaultTestFixedMinutes: normalizeManufacturingTime(item.defaultTestFixedMinutes),
      defaultTestUnitMinutes: normalizeManufacturingTime(item.defaultTestUnitMinutes),
      defaultSetupMinutes: normalizeManufacturingTime(item.defaultSetupMinutes),
      defaultUnitMinutes: normalizeManufacturingTime(item.defaultUnitMinutes),
      defaultWaitMinutes: normalizeManufacturingTime(item.defaultWaitMinutes),
      defaultSubcontractMinutes: normalizeManufacturingTime(
        item.defaultSubcontractMinutes,
      ),
    }));
    manufacturingMaterialAvailabilityPolicy.value =
      data.materialAvailabilityPolicy || "COMPLETE";
    manufacturingTimesRevisionId.value = revisionId;
  } catch (error: any) {
    if (request !== manufacturingTimesRequest) return;
    toast.add({
      severity: "error",
      summary: "No se pudieron cargar los tiempos",
      detail: error.response?.data ?? "Revisa la revisión seleccionada.",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  } finally {
    if (request === manufacturingTimesRequest)
      manufacturingTimesLoading.value = false;
  }
};
const bomComponentKey = (componentId: number | string | null | undefined) =>
  componentId == null ? "" : String(componentId);
const formatBomQuantity = (value: number) =>
  new Intl.NumberFormat("es-ES", { maximumFractionDigits: 3 }).format(value);
const syncManufacturingMaterialRows = () => {
  const current = new Map(
    manufacturingMaterialRows.value.map((row) => [row.componentId, row]),
  );
  manufacturingMaterialRows.value = bomForm.value.lines
    .filter((line) => line.componentId != null)
    .map((line) => {
      const saved = current.get(Number(line.componentId));
      return {
        componentId: Number(line.componentId),
        componentCode: line.componentCode,
        componentDescription: line.componentDescription,
        quantity: Number(line.quantity),
        uomDescription: line.uomDescription,
        sequence: Number(line.sequence),
        manufacturingNature: line.manufacturingNature,
        availableOperationId: saved?.availableOperationId ?? null,
        consumeOperationId: saved?.consumeOperationId ?? null,
      };
    });
};
const manufacturingMaterialOperationOptions = computed(() =>
  manufacturingTimeRows.value
    .filter((row) => row.enabled)
    .map((row) => ({
      value: row.operationId,
      label: `${row.sequence} · ${row.phaseCode} — ${row.description || row.phaseDescription}`,
    })),
);
const manufacturingMaterialAncestors = (operationId: number) => {
  const bySequence = new Map(
    manufacturingTimeRows.value.map((row) => [row.sequence, row]),
  );
  const operation = manufacturingTimeRows.value.find(
    (row) => row.operationId === operationId,
  );
  const result = new Set<number>();
  const visit = (sequence: number, visiting: Set<number>) => {
    if (visiting.has(sequence)) return;
    const predecessor = bySequence.get(sequence);
    if (!predecessor) return;
    const next = new Set(visiting).add(sequence);
    if (predecessor.enabled) result.add(predecessor.operationId);
    predecessor.predecessorSequences.forEach((item) => visit(item, next));
  };
  operation?.predecessorSequences.forEach((sequence) =>
    visit(sequence, new Set<number>()),
  );
  return result;
};
const manufacturingMaterialRowValid = (
  row: ManufacturingMaterialOperation,
) => {
  if (!row.availableOperationId || !row.consumeOperationId) return false;
  const enabledOperationIds = new Set(
    manufacturingTimeRows.value
      .filter((operation) => operation.enabled)
      .map((operation) => operation.operationId),
  );
  if (
    !enabledOperationIds.has(row.availableOperationId) ||
    !enabledOperationIds.has(row.consumeOperationId)
  ) {
    return false;
  }
  if (row.availableOperationId === row.consumeOperationId) return true;
  return manufacturingMaterialAncestors(row.consumeOperationId).has(
    row.availableOperationId,
  );
};
const manufacturingMaterialRowError = (
  row: ManufacturingMaterialOperation,
) => {
  if (
    manufacturingMaterialAvailabilityPolicy.value === "COMPLETE" &&
    !manufacturingMaterialMappingStarted.value
  ) {
    return "";
  }
  if (!row.availableOperationId || !row.consumeOperationId) {
    return "Selecciona las dos fases.";
  }
  if (!manufacturingMaterialRowValid(row)) {
    return "La entrega debe producirse en la misma fase o antes del consumo.";
  }
  return "";
};
const manufacturingMaterialAssignedCount = computed(
  () =>
    manufacturingMaterialRows.value.filter(manufacturingMaterialRowValid)
      .length,
);
const manufacturingMaterialMappingStarted = computed(() =>
  manufacturingMaterialRows.value.some(
    (row) => row.availableOperationId || row.consumeOperationId,
  ),
);
const manufacturingMaterialConfigurationComplete = computed(
  () =>
    (manufacturingMaterialAvailabilityPolicy.value === "COMPLETE" &&
      !manufacturingMaterialMappingStarted.value) ||
    (manufacturingMaterialRows.value.length > 0 &&
      manufacturingMaterialAssignedCount.value ===
        manufacturingMaterialRows.value.length),
);
const manufacturingMaterialAssignmentLabel = computed(() =>
  manufacturingMaterialAvailabilityPolicy.value === "COMPLETE" &&
  !manufacturingMaterialMappingStarted.value
    ? "Asignación opcional"
    : `${manufacturingMaterialAssignedCount.value} de ${manufacturingMaterialRows.value.length} asignados`,
);
const manufacturingMaterialAssignmentSeverity = computed(() =>
  manufacturingMaterialAvailabilityPolicy.value === "COMPLETE" &&
  !manufacturingMaterialMappingStarted.value
    ? "secondary"
    : manufacturingMaterialConfigurationComplete.value
      ? "success"
      : "warn",
);
const loadManufacturingMaterialOperations = async () => {
  const request = ++manufacturingMaterialsRequest;
  syncManufacturingMaterialRows();
  const productId = product.value.pkid;
  const revisionId = product.value.manufacturingProcessRevisionId;
  const bomId = selectedBomId.value;
  if (!productId || !revisionId || !bomId) return;
  manufacturingMaterialsLoading.value = true;
  try {
    const { data } = await axios.get(
      backendUrl(
        `/WebGetProductManufacturingMaterialOperations/${productId}/${revisionId}`,
      ),
      { params: { bomId } },
    );
    if (request !== manufacturingMaterialsRequest) return;
    manufacturingMaterialAvailabilityPolicy.value =
      data.materialAvailabilityPolicy || "COMPLETE";
    manufacturingMaterialRows.value = (data.materials || []).map(
      (item: any) => ({
        componentId: Number(item.componentId),
        componentCode: item.componentCode || "",
        componentDescription: item.componentDescription || "",
        quantity: Number(item.quantity ?? 1),
        uomDescription: item.uomDescription || "",
        sequence: Number(item.sequence ?? 10),
        manufacturingNature: item.manufacturingNature || "PHYSICAL",
        availableOperationId:
          item.availableOperationId == null
            ? null
            : Number(item.availableOperationId),
        consumeOperationId:
          item.consumeOperationId == null
            ? null
            : Number(item.consumeOperationId),
      }),
    );
  } catch (error: any) {
    if (request !== manufacturingMaterialsRequest) return;
    toast.add({
      severity: "error",
      summary: "No se cargó la asignación de materiales",
      detail: error.response?.data || "Revisa la lista y el proceso seleccionados.",
      life: 4000,
    });
  } finally {
    if (request === manufacturingMaterialsRequest)
      manufacturingMaterialsLoading.value = false;
  }
};
const bomTreeNodes = computed(() =>
  bomForm.value.lines.map((line) => toBomTreeNode(line)),
);
const bomInnerBranches = computed(() => innerBranches(bomForm.value.lines));
const bomInnerText = (line: BomLine) =>
  line.componentId == null
    ? ""
    : innerBranchText(
        bomInnerBranches.value.get(bomComponentKey(line.componentId)),
      );
const newPurchaseSupplier = (): PurchaseSupplier => ({
  rowKey: crypto.randomUUID(),
  id: null,
  supplierId: null,
  supplierCode: "",
  supplierName: "",
  supplierReference: "",
  supplierDescription: "",
  price: 0,
  minimumOrder: null,
  leadTimeDays: null,
  status: "APPROVED",
  preferred: false,
  notes: "",
});
const normalizePurchaseSuppliers = (items: any[] = []): PurchaseSupplier[] =>
  items.map((item) => ({
    ...newPurchaseSupplier(),
    ...item,
    rowKey: `supplier-${item.id ?? crypto.randomUUID()}`,
    supplierReference: item.supplierReference ?? "",
    supplierDescription: item.supplierDescription ?? "",
    notes: item.notes ?? "",
    status: item.status ?? "PROVISIONAL",
  }));
const addPurchaseSupplier = () =>
  product.value.purchaseSuppliers.push(newPurchaseSupplier());
const removePurchaseSupplier = (index: number) =>
  product.value.purchaseSuppliers.splice(index, 1);
const openSupplierNotes = (supplier: PurchaseSupplier) => {
  supplierNotesRow.value = supplier;
  supplierNotesVisible.value = true;
};
const supplierLabel = (supplier: PurchaseSupplier) =>
  supplier.supplierId ? supplier.supplierName : "";
const selectPurchaseSupplier = (row: PurchaseSupplier, supplier: any) => {
  const duplicate = product.value.purchaseSuppliers.some(
    (item) => item !== row && item.supplierId === supplier.pkid,
  );
  if (duplicate) {
    toast.add({
      severity: "warn",
      summary: "Proveedor ya asociado",
      detail: "Ese proveedor ya figura en el producto.",
      life: 3500,
    });
    clearPurchaseSupplier(row);
    return;
  }
  row.supplierId = supplier.pkid;
  row.supplierCode = supplier.code || "";
  row.supplierName = supplier.name || "";
};
const clearPurchaseSupplier = (row: PurchaseSupplier) => {
  row.supplierId = null;
  row.supplierCode = "";
  row.supplierName = "";
};
const markPreferredSupplier = (row: PurchaseSupplier) => {
  if (row.preferred)
    product.value.purchaseSuppliers.forEach((item) => {
      if (item !== row) item.preferred = false;
    });
};
const groupedUnits = computed(() => {
  const groups = new Map<number | null, { label: string; items: any[] }>();
  units.value.forEach((unit) => {
    const key = unit.categoryId ?? null;
    if (!groups.has(key)) {
      groups.set(key, {
        label: unit.categoryDescription || "Sin categoría",
        items: [],
      });
    }
    groups.get(key)!.items.push(unit);
  });
  return [...groups.values()].sort((a, b) =>
    a.label.localeCompare(b.label, "es"),
  );
});

type ErrorKey =
  | "code"
  | "description"
  | "descriptionEn"
  | "dateUp"
  | "barcode"
  | "salePrice"
  | "saleTaxId"
  | "purchasePrice"
  | "purchaseTaxId"
  | "productCategoryId"
  | "categoryId"
  | "uomId"
  | "uomIdPurchases";

type FormErrors = Record<ErrorKey, string>;

const errors = ref<FormErrors>({
  code: "",
  description: "",
  descriptionEn: "",
  dateUp: "",
  barcode: "",
  salePrice: "",
  saleTaxId: "",
  purchasePrice: "",
  purchaseTaxId: "",
  productCategoryId: "",
  categoryId: "",
  uomId: "",
  uomIdPurchases: "",
});

const clearErrors = () => {
  errors.value = {
    code: "",
    description: "",
    descriptionEn: "",
    dateUp: "",
    barcode: "",
    salePrice: "",
    saleTaxId: "",
    purchasePrice: "",
    purchaseTaxId: "",
    productCategoryId: "",
    categoryId: "",
    uomId: "",
    uomIdPurchases: "",
  };
};

const validate = async (): Promise<boolean> => {
  clearErrors();

  let valid = true;
  let firstError: ErrorKey | "" = "";
  const setError = (field: ErrorKey, msg: string) => {
    errors.value[field] = msg;
    if (!firstError) firstError = field;
    valid = false;
  };

  if (!product.value.code?.trim()) {
    setError("code", "Obligatorio");
  }

  if (!product.value.description?.trim()) {
    setError("description", "Obligatorio");
  }

  if (!product.value.descriptionEn?.trim()) {
    setError("descriptionEn", "Obligatorio");
  }

  if (!product.value.dateUp) {
    setError("dateUp", "Obligatorio");
  }

  if (!product.value.productCategoryId) {
    setError("productCategoryId", "Obligatorio");
  }

  if (!product.value.categoryId) {
    setError("categoryId", "Obligatorio");
  }

  if (!product.value.uomId && product.value.sale) {
    setError("uomId", "Obligatorio");
  }

  if (!product.value.uomIdPurchases && product.value.purchase) {
    setError("uomIdPurchases", "Obligatorio");
  }

  const failed = firstError as ErrorKey | "";
  if (failed === "uomId") goTo("0");
  else if (failed === "uomIdPurchases") goTo("1");
  else if (failed) headerCollapsed.value = false;
  await scrollToError(firstError);
  return valid;
};

const open = async (pkid?: number, initial?: Partial<Product>) => {
  clearErrors();

  product.value = createProduct();
  productBoms.value = [];
  selectedBomId.value = null;
  bomForm.value = createEmptyBom();

  activeTab.value = "0";
  fabSection.value = "general";
  docSection.value = "ficha";
  docsOpened.value = false;
  documentCount.value = null;
  headerCollapsed.value = false;

  visible.value = true;

  await loadCatalogs();
  if (pkid) {
    await loadProduct(pkid);
  } else if (initial) {
    product.value = {
      ...product.value,
      ...initial,
      pkid: null,
      dateUp: new Date(),
    };
  }
};

const loadProduct = async (pkid: number) => {
  try {
    const response = await axios.get(backendUrl(`/WebGetProduct/${pkid}`));

    const data = response.data;

    product.value = {
      ...createProduct(),

      ...data,

      categoryId: data.categoryId ?? data.category?.pkid ?? null,

      familyId: data.familyId ?? data.family?.pkid ?? null,

      uomId: data.uomId ?? data.unitOfMeasure?.pkid ?? null,

      purchaseSuppliers: normalizePurchaseSuppliers(data.purchaseSuppliers),
    };
    if (
      data.manufacturingProcessRevisionId &&
      !manufacturingProcesses.value.some(
        (item) => item.revisionId === data.manufacturingProcessRevisionId,
      )
    ) {
      manufacturingProcesses.value.push({
        revisionId: data.manufacturingProcessRevisionId,
        processId: data.manufacturingProcessId ?? null,
        displayName:
          data.manufacturingProcessLabel || "Proceso asignado (histórico)",
      });
    }
    await loadProductBoms(pkid);
  } catch (error) {
    console.error(error);

    toast.add({
      severity: "error",

      summary: "Error",

      detail: "No se pudo cargar el Producto/Servicio",

      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  }
};

const normalizeBomLine = (line: any): BomLine => ({
  rowKey: line.rowKey || `bom-line-${line.pkid || crypto.randomUUID()}`,
  pkid: line.pkid ?? null,
  componentId: line.componentId ?? null,
  componentCode: line.componentCode || "",
  componentDescription: line.componentDescription || "",
  quantity: Number(line.quantity ?? 1),
  uomId: line.uomId ?? null,
  uomDescription: line.uomDescription || "",
  sequence: Number(line.sequence ?? 10),
  notes: line.notes || "",
  manufacturingNature: line.manufacturingNature || "PHYSICAL",
  manufacturingProcess: line.manufacturingProcess || "",
  manufacturingProcessStatus: line.manufacturingProcessStatus ?? null,
  manufacturingProcessId: line.manufacturingProcessId ?? null,
  manufacturingProcessRevisionId:
    line.manufacturingProcessRevisionId ?? null,
  materialAvailabilityPolicy: line.materialAvailabilityPolicy || "COMPLETE",
  componentBomId: line.componentBomId ?? null,
  bomIssue: line.bomIssue || null,
  control: line.control ?? trackingOf(line),
  stockPhysical: Number(line.stockPhysical ?? 0),
  stockReserved: Number(line.stockReserved ?? 0),
  stockAvailable: Number(line.stockAvailable ?? 0),
  children: (line.children || []).map(normalizeBomLine),
});

const normalizeBom = (bom: any): ProductBom => ({
  pkid: bom.pkid ?? null,
  revision: bom.revision || "01",
  description: bom.description || "",
  status: bom.status || "DRAFT",
  validFrom: parseBomDate(bom.validFrom),
  validTo: parseBomDate(bom.validTo),
  lines: (bom.lines || []).map(normalizeBomLine),
  displayLabel: `${bom.revision || "01"} · ${bomStatusLabel(bom.status)}${bom.description ? ` · ${bom.description}` : ""}`,
});

const loadProductBoms = async (productId: number) => {
  try {
    const { data } = await axios.get(
      backendUrl(`/WebGetProductBoms/${productId}`),
    );
    productBoms.value = (data || []).map(normalizeBom);
    const preferred =
      productBoms.value.find((item) => item.status === "ACTIVE") ||
      productBoms.value[0];
    if (preferred) {
      selectedBomId.value = preferred.pkid;
      bomForm.value = normalizeBom(preferred);
      expandBomTree();
    } else {
      newBomRevision();
    }
  } catch (error) {
    console.error(error);
    toast.add({
      severity: "error",
      summary: "No se pudo cargar la lista de materiales",
      life: 3500,
    });
  }
};

const selectBomRevision = () => {
  const selected = productBoms.value.find(
    (item) => item.pkid === selectedBomId.value,
  );
  if (selected) {
    bomForm.value = normalizeBom(selected);
    expandBomTree();
  }
};

const newBomRevision = () => {
  const next = String(productBoms.value.length + 1).padStart(2, "0");
  selectedBomId.value = null;
  bomForm.value = { ...createEmptyBom(), revision: next };
  bomExpandedKeys.value = {};
};

const addBomLine = () => {
  bomForm.value.lines.push({
    rowKey: crypto.randomUUID(),
    pkid: null,
    componentId: null,
    componentCode: "",
    componentDescription: "",
    quantity: 1,
    uomId: product.value.uomId,
    uomDescription: "",
    sequence: (bomForm.value.lines.length + 1) * 10,
    notes: "",
    manufacturingNature: "PHYSICAL",
    manufacturingProcess: "",
    manufacturingProcessId: null,
    manufacturingProcessRevisionId: null,
    materialAvailabilityPolicy: "COMPLETE",
    componentBomId: null,
    stockPhysical: 0,
    stockReserved: 0,
    stockAvailable: 0,
    children: [],
  });
};

const removeBomLine = (index: number) => {
  bomForm.value.lines.splice(index, 1);
};
const invalidBomLineCount = computed(
  () => bomForm.value.lines.filter((line) => Boolean(line.bomIssue)).length,
);
const bomComponentLabel = (line: BomLine) =>
  [line.componentCode, line.componentDescription].filter(Boolean).join(" — ");
const bomLineNotesLabel = computed(
  () => bomLineNotesRow.value && bomComponentLabel(bomLineNotesRow.value),
);
const openBomLineNotes = (line: BomLine) => {
  bomLineNotesRow.value = line;
  bomLineNotesVisible.value = true;
};
const selectBomComponent = async (line: BomLine, selected: any) => {
  const repeated = bomForm.value.lines.some(
    (other) =>
      other !== line &&
      bomComponentKey(other.componentId) === bomComponentKey(selected.pkid),
  );
  if (repeated) {
    clearBomComponent(line);
    toast.add({
      severity: "warn",
      summary: "Componente repetido",
      detail: `${selected.code || selected.description} ya está en esta lista. Cambia la cantidad de su línea.`,
      life: 5000,
    });
    return;
  }
  line.componentId = selected.pkid;
  line.componentCode = selected.code || "";
  line.componentDescription = selected.description || "";
  line.uomId = selected.uomId ?? selected.unitOfMeasure?.pkid ?? line.uomId;
  line.manufacturingNature = selected.manufacturingNature || "PHYSICAL";
  line.control = null;
  line.children = [];
  try {
    const { data } = await axios.get(
      backendUrl(`/WebGetProductBoms/${selected.pkid}`),
    );
    const childBoms = (data || []).map(normalizeBom);
    const preferredChildBom =
      childBoms.find((item: ProductBom) => item.status === "ACTIVE") ||
      childBoms[0];
    line.children = preferredChildBom?.lines || [];
    line.control = trackingOf(
      (await axios.get(backendUrl(`/WebGetProductTracking/${selected.pkid}`)))
        .data,
    );
  } catch (error) {
    console.error(error);
  }
};
const clearBomComponent = (line: BomLine) => {
  line.componentId = null;
  line.componentCode = "";
  line.componentDescription = "";
  line.children = [];
};

const saveBom = async (showSuccess = true): Promise<boolean> => {
  if (!product.value.pkid || !bomForm.value.revision.trim()) return false;
  const directLines = bomForm.value.lines;
  const repeated = repeatedComponents(directLines);
  if (repeated.length) {
    toast.add({
      severity: "warn",
      summary: "Componentes repetidos",
      detail: `Deja una sola línea con la cantidad total de ${repeated.join(", ")}.`,
      life: 6000,
    });
    return false;
  }
  if (
    directLines.some(
      (line) => !line.componentId || !line.uomId || line.quantity <= 0,
    )
  ) {
    toast.add({
      severity: "warn",
      summary: "Lista incompleta",
      detail: "Completa producto, cantidad y unidad de todas las líneas.",
      life: 4000,
    });
    return false;
  }
  try {
    const payload = {
      ...bomForm.value,
      lines: directLines,
      validFrom: formatBomDate(bomForm.value.validFrom),
      validTo: formatBomDate(bomForm.value.validTo),
    };
    const { data } = await axios.post(
      backendUrl(`/WebSaveProductBom/${product.value.pkid}`),
      payload,
    );
    await loadProductBoms(product.value.pkid);
    selectedBomId.value = data.pkid;
    selectBomRevision();
    if (showSuccess) {
      toast.add({
        severity: "success",
        summary: "Lista de materiales guardada",
        life: 3000,
      });
    }
    return true;
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "No se pudo guardar la lista",
      detail: error.response?.data || "Revisa las líneas e inténtalo de nuevo.",
      life: 12000,
    });
    return false;
  }
};

const validateManufacturingMaterialOperations = () => {
  if (!manufacturingMaterialRows.value.length) {
    return true;
  }
  if (
    manufacturingMaterialAvailabilityPolicy.value === "COMPLETE" &&
    !manufacturingMaterialMappingStarted.value
  ) {
    return true;
  }
  const invalid = manufacturingMaterialRows.value.find(
    (row) => !manufacturingMaterialRowValid(row),
  );
  if (!invalid) return true;
  toast.add({
    severity: "warn",
    summary: "Materiales por operación incompletos",
    detail: invalid.availableOperationId && invalid.consumeOperationId
      ? `${invalid.componentCode}: la disponibilidad debe estar en la misma fase o antes del consumo.`
      : `${invalid.componentCode}: selecciona la operación de disponibilidad y la de consumo.`,
    life: 5000,
  });
  return false;
};

const saveManufacturingMaterialOperations = async (
  productId: number,
  revisionId: number,
  bomId: number,
  rows: ManufacturingMaterialOperation[],
  policy: string,
) => {
  const mappingsStarted = rows.some(
    (row) => row.availableOperationId || row.consumeOperationId,
  );
  await axios.post(
    backendUrl(
      `/WebSaveProductManufacturingMaterialOperations/${productId}/${revisionId}/${bomId}`,
    ),
    {
      materialAvailabilityPolicy: policy,
      assignments: mappingsStarted
        ? rows.map((row) => ({
            componentId: row.componentId,
            availableOperationId: row.availableOperationId,
            consumeOperationId: row.consumeOperationId,
          }))
        : [],
    },
  );
};

const bomReportRows = (): ReportRow[] => {
  const rows: ReportRow[] = [];
  const quantityFormatter = (value: unknown) => {
    const quantity = Number(value);
    if (!Number.isFinite(quantity)) return String(value ?? "");
    return new Intl.NumberFormat("es-ES", {
      minimumFractionDigits: Number.isInteger(quantity) ? 0 : 2,
      maximumFractionDigits: 3,
    }).format(quantity);
  };
  const unitLabel = (value: unknown) => {
    const unit = String(value ?? "").trim();
    if (["unit(s)", "units", "unidad(es)"].includes(unit.toLowerCase())) {
      return "Ud.";
    }
    return unit;
  };
  const availabilityLabel = (line: BomLine) => {
    if (line.manufacturingNature === "PHANTOM") return "No aplica · Fantasma";
    if (!line.manufacturingProcessId) return "Desde almacén";
    return line.materialAvailabilityPolicy === "BY_OPERATION"
      ? "Por operación"
      : "Completa";
  };
  const visit = (
    lines: BomLine[],
    level: number,
    ancestorContinuation: string[] = [],
  ) => {
    const directLines = lines;
    directLines.forEach((line, index) => {
      const hasChildren = (line.children || []).length > 0;
      const isLast = index === directLines.length - 1;
      rows.push({
        position: line.sequence,
        level,
        code: line.componentCode,
        description: line.componentDescription,
        quantity: quantityFormatter(line.quantity),
        unit: unitLabel(line.uomDescription),
        nature:
          manufacturingNatureLabels[line.manufacturingNature] ||
          "Producto físico",
        manufacturingProcess:
          line.manufacturingProcess ||
          (line.manufacturingNature === "PHANTOM" ? "No aplica" : "Sin proceso"),
        processStatus: line.manufacturingProcess
          ? processStatusText(line.manufacturingProcessStatus) || "—"
          : "—",
        tracking: trackingText(line.manufacturingNature, line.control),
        availabilityPolicy: availabilityLabel(line),
        stockPhysical: quantityFormatter(line.stockPhysical),
        stockReserved: quantityFormatter(line.stockReserved),
        stockAvailable: quantityFormatter(line.stockAvailable),
        _hasChildren: hasChildren,
        _continuation: ancestorContinuation.join(","),
        _isLast: isLast,
      });
      visit(line.children || [], level + 1, [
        ...ancestorContinuation,
        isLast ? "0" : "1",
      ]);
    });
  };
  visit(bomForm.value.lines, 1);
  return rows;
};

type BomRouteNode = {
  code: string;
  description: string;
  productId: number | null;
  bomId: number | null;
  level: number;
  parentIndex: number | null;
  nature: string;
  processId: number | null;
  processRevisionId: number | null;
  processLabel: string;
  materialAvailabilityPolicy: string;
  materialCount: number;
  materialWaits: Array<{ operation: string; components: string[] }>;
  stockPhysical: number | null;
  stockReserved: number | null;
  stockAvailable: number | null;
};

const splitCanvasText = (
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  words.forEach((word) => {
    const candidate = current ? `${current} ${word}` : word;
    if (context.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  });
  if (current) lines.push(current);
  return lines.length ? lines : [""];
};

const processRouteSummary = (process: any, revisionId: number | null) => {
  const revision = (process?.revisions || []).find(
    (item: any) => Number(item.pkid) === Number(revisionId),
  );
  const operations = [...(revision?.operations || [])].sort(
    (left: any, right: any) => Number(left.sequence) - Number(right.sequence),
  );
  if (!operations.length) return "Sin fases configuradas";
  const bySequence = new Map<number, any>(
    operations.map((operation: any) => [Number(operation.sequence), operation]),
  );
  const memo = new Map<number, number>();
  const stageOf = (sequence: number, visiting = new Set<number>()): number => {
    if (memo.has(sequence)) return memo.get(sequence)!;
    if (visiting.has(sequence)) return 0;
    visiting.add(sequence);
    const operation = bySequence.get(sequence);
    const predecessors = (operation?.predecessorSequences || []).map(Number);
    const stage = predecessors.length
      ? Math.max(...predecessors.map((item: number) => stageOf(item, visiting))) +
        1
      : 0;
    visiting.delete(sequence);
    memo.set(sequence, stage);
    return stage;
  };
  const stages = new Map<number, string[]>();
  operations.forEach((operation: any) => {
    const stage = stageOf(Number(operation.sequence));
    const phase = `${operation.sequence} ${operation.phaseCode || ""} ${operation.phaseDescription || operation.description || "Fase"}`
      .replace(/\s+/g, " ")
      .trim();
    stages.set(stage, [...(stages.get(stage) || []), phase]);
  });
  return [...stages.entries()]
    .sort(([left], [right]) => left - right)
    .map(
      ([stage, phases]) =>
        `Etapa ${stage + 1}: ${phases.join("  +  ")}`,
    )
    .join("  →  ");
};

const buildBomRouteAppendix = async (): Promise<ReportVisual[]> => {
  const nodes: BomRouteNode[] = [];
  const rootProcess = manufacturingProcesses.value.find(
    (item: any) =>
      Number(item.revisionId) ===
      Number(product.value.manufacturingProcessRevisionId),
  );
  nodes.push({
    code: product.value.code || "Producto",
    description: product.value.description || "",
    productId: product.value.pkid,
    bomId: selectedBomId.value,
    level: 0,
    parentIndex: null,
    nature: product.value.manufacturingNature || "PHYSICAL",
    processId: rootProcess?.processId ?? null,
    processRevisionId: product.value.manufacturingProcessRevisionId,
    processLabel: selectedManufacturingProcessLabel.value,
    materialAvailabilityPolicy:
      manufacturingMaterialAvailabilityPolicy.value || "COMPLETE",
    materialCount: bomForm.value.lines.length,
    materialWaits: [],
    stockPhysical: null,
    stockReserved: null,
    stockAvailable: null,
  });
  const visit = (lines: BomLine[], level: number, parentIndex: number) => {
    lines.forEach((line) => {
      const currentIndex = nodes.length;
      nodes.push({
        code: line.componentCode,
        description: line.componentDescription,
        productId: line.componentId,
        bomId: line.componentBomId,
        level,
        parentIndex,
        nature: line.manufacturingNature,
        processId: line.manufacturingProcessId,
        processRevisionId: line.manufacturingProcessRevisionId,
        processLabel: line.manufacturingProcess || "Sin proceso asignado",
        materialAvailabilityPolicy:
          line.materialAvailabilityPolicy || "COMPLETE",
        materialCount: (line.children || []).length,
        materialWaits: [],
        stockPhysical: line.stockPhysical,
        stockReserved: line.stockReserved,
        stockAvailable: line.stockAvailable,
      });
      visit(line.children || [], level + 1, currentIndex);
    });
  };
  visit(bomForm.value.lines, 1, 0);

  const processIds = [
    ...new Set(
      nodes
        .map((node) => node.processId)
        .filter((value): value is number => value != null),
    ),
  ];
  const processDetails = new Map<number, any>();
  await Promise.all(
    processIds.map(async (processId) => {
      try {
        const response = await axios.get(
          backendUrl(`/WebGetManufacturingProcess/${processId}`),
        );
        processDetails.set(processId, response.data);
      } catch (error) {
        console.warn("No se pudo cargar el detalle del proceso", processId, error);
      }
    }),
  );

  const materialDetails = new Map<string, any>();
  const materialConfigurations = new Map<string, BomRouteNode>();
  nodes.forEach((node) => {
    if (node.productId && node.processRevisionId && node.bomId) {
      materialConfigurations.set(
        `${node.productId}/${node.processRevisionId}/${node.bomId}`,
        node,
      );
    }
  });
  await Promise.all(
    [...materialConfigurations.entries()].map(async ([key, node]) => {
      try {
        const response = await axios.get(
          backendUrl(
            `/WebGetProductManufacturingMaterialOperations/${node.productId}/${node.processRevisionId}`,
          ),
          { params: { bomId: node.bomId } },
        );
        materialDetails.set(key, response.data);
      } catch (error) {
        console.warn(
          "No se pudo cargar la disponibilidad de materiales",
          node.code,
          error,
        );
      }
    }),
  );
  nodes.forEach((node) => {
    if (!node.productId || !node.processRevisionId || !node.bomId) return;
    const materialDetail = materialDetails.get(
      `${node.productId}/${node.processRevisionId}/${node.bomId}`,
    );
    if (!materialDetail) return;
    node.materialAvailabilityPolicy =
      materialDetail.materialAvailabilityPolicy || "COMPLETE";
    node.materialCount = (materialDetail.materials || []).length;
    if (node.materialAvailabilityPolicy !== "BY_OPERATION") return;
    const process = node.processId ? processDetails.get(node.processId) : null;
    const revision = (process?.revisions || []).find(
      (item: any) => Number(item.pkid) === Number(node.processRevisionId),
    );
    const operationsById = new Map<number, any>(
      (revision?.operations || []).map((operation: any) => [
        Number(operation.pkid),
        operation,
      ]),
    );
    const waits = new Map<string, string[]>();
    (materialDetail.materials || []).forEach((material: any) => {
      const operation = operationsById.get(Number(material.consumeOperationId));
      if (!operation) return;
      const operationLabel = `${operation.sequence} ${operation.phaseCode || operation.phaseDescription || "Fase"}`;
      waits.set(operationLabel, [
        ...(waits.get(operationLabel) || []),
        material.componentCode || material.componentDescription || "Material",
      ]);
    });
    node.materialWaits = [...waits.entries()].map(([operation, components]) => ({
      operation,
      components,
    }));
  });

  // Pruebas de cada artículo que se fabrica: una consulta por artículo aunque salga en varias ramas.
  const testsByProduct = new Map<number, PhaseTest[] | null>();
  await Promise.all(
    [...new Set(nodes.filter((node) => node.productId && node.processId).map((node) => node.productId as number))].map(
      async (productId) => {
        try {
          testsByProduct.set(productId, await phaseTests(productId));
        } catch (error) {
          console.warn("No se pudieron cargar las pruebas", productId, error);
          testsByProduct.set(productId, null);
        }
      },
    ),
  );
  const testsText = (node: BomRouteNode) => {
    if (!node.productId || !node.processId) return "";
    const tests = testsByProduct.get(node.productId);
    if (tests === null) return "Pruebas: no se han podido cargar";
    if (!tests?.length) return "";
    const revision = (processDetails.get(node.processId)?.revisions || []).find(
      (item: any) => Number(item.pkid) === Number(node.processRevisionId),
    );
    const parts = tests.map((test) => {
      const phases = (revision?.operations || [])
        .filter((operation: any) => operation.phaseCode === test.phaseCode)
        .map((operation: any) => `${operation.sequence} ${operation.phaseCode}`);
      const where = phases.length ? `en ${phases.join(" y ")}` : revision ? `en ${test.phaseCode}, que no está en la ruta` : `en ${test.phaseCode}`;
      return `${test.name}${test.external ? " (inspección externa)" : ""} ${where}`;
    });
    return `${parts.length === 1 ? "Prueba" : `${parts.length} pruebas`}: ${parts.join("  ·  ")}`;
  };

  const formatStock = (value: number | null) =>
    value == null
      ? ""
      : new Intl.NumberFormat("es-ES", { maximumFractionDigits: 3 }).format(
          value,
        );
  const chunks: BomRouteNode[][] = [];
  const nodesPerPage = 6;
  for (let index = 0; index < nodes.length; index += nodesPerPage) {
    chunks.push(nodes.slice(index, index + nodesPerPage));
  }
  return chunks.map((chunk, chunkIndex) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    const context = canvas.getContext("2d")!;
    // Un conjunto con pruebas es más alto: lleva una banda con todas.
    const boxX = (node: BomRouteNode) => 170 + node.level * 100;
    context.font = "700 16px Arial";
    const testLines = chunk.map((node) => {
      const text = testsText(node);
      return text ? splitCanvasText(context, text, canvas.width - boxX(node) - 80 - 80) : [];
    });
    const boxHeights = testLines.map((lines) => 152 + (lines.length ? 14 + lines.length * 21 : 0));
    canvas.height = 205 + boxHeights.reduce((sum, height) => sum + height + 23, 0);
    context.fillStyle = "#fbfcf8";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#253000";
    context.font = "700 34px Arial";
    context.fillText("Ruta global de fabricación", 55, 60);
    context.font = "22px Arial";
    context.fillStyle = "#68724f";
    context.fillText(
      "Cada conjunto fabricado muestra su proceso y la secuencia de fases. Los componentes sin proceso se abastecen desde almacén.",
      55,
      100,
    );
    context.font = "700 17px Arial";
    context.fillStyle = "#33430b";
    context.fillText("● Disponibilidad completa: bloqueo antes de iniciar", 55, 132);
    context.fillStyle = "#a35b00";
    context.fillText("● Por operación: espera en la fase indicada", 510, 132);
    context.fillStyle = "#25607f";
    context.fillText("● Pruebas e inspecciones, con la fase en la que se hacen", 890, 132);
    const positions = new Map<number, { x: number; y: number }>();
    let nextY = 160;
    chunk.forEach((node, localIndex) => {
      const boxHeight = boxHeights[localIndex];
      const globalIndex = chunkIndex * nodesPerPage + localIndex;
      // Se reserva un canal a la izquierda de cada nivel. Los conectores
      // recorren ese margen y sólo tocan las cajas en su borde.
      const x = boxX(node);
      const y = nextY;
      nextY += boxHeight + 23;
      positions.set(globalIndex, { x, y });
      const parent =
        node.parentIndex == null ? null : positions.get(node.parentIndex);
      context.strokeStyle = "#9cc10a";
      context.lineWidth = 4;
      if (parent) {
        const parentY = parent.y + 76;
        const childY = y + 76;
        const gutterX = Math.max(35, Math.min(parent.x, x) - 48);
        context.beginPath();
        context.moveTo(parent.x, parentY);
        context.lineTo(gutterX, parentY);
        context.lineTo(gutterX, childY);
        context.lineTo(x, childY);
        context.stroke();
        context.fillStyle = "#9cc10a";
        context.beginPath();
        context.arc(parent.x, parentY, 7, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.arc(x, childY, 7, 0, Math.PI * 2);
        context.fill();
      } else if (node.parentIndex != null) {
        const childY = y + 76;
        const gutterX = Math.max(35, x - 48);
        context.setLineDash([12, 9]);
        context.beginPath();
        context.moveTo(gutterX, 126);
        context.lineTo(gutterX, childY);
        context.lineTo(x, childY);
        context.stroke();
        context.setLineDash([]);
        context.fillStyle = "#9cc10a";
        context.beginPath();
        context.arc(x, childY, 7, 0, Math.PI * 2);
        context.fill();
      }

      const width = canvas.width - x - 80;
      context.fillStyle =
        node.nature === "PHANTOM" ? "#f4f1ff" : "#ffffff";
      context.strokeStyle = node.processId ? "#9cc10a" : "#cfd7bf";
      context.lineWidth = node.processId ? 5 : 2;
      context.beginPath();
      context.roundRect(x, y, width, boxHeight, 14);
      context.fill();
      context.stroke();

      context.fillStyle = "#253000";
      context.font = "700 25px Arial";
      const reservesRightColumn = node.processId || node.stockPhysical != null;
      const titleLines = splitCanvasText(
        context,
        `${node.code} — ${node.description}`,
        width - (reservesRightColumn ? 440 : 48),
      );
      context.fillText(titleLines[0], x + 24, y + 34);
      context.font = "20px Arial";
      context.fillStyle = "#59604d";
      const processText = node.processId
        ? `${node.processLabel}. ${processRouteSummary(processDetails.get(node.processId), node.processRevisionId)}`
        : node.nature === "PHANTOM"
          ? "Conjunto fantasma: despliega sus componentes físicos, sin stock ni orden propia."
          : "Sin proceso: componente suministrado desde almacén.";
      const processLines = splitCanvasText(context, processText, width - 440);
      processLines.slice(0, 2).forEach((line, lineIndex) => {
        context.fillText(line, x + 24, y + 67 + lineIndex * 23);
      });

      if (node.processId && node.materialCount > 0) {
        const byOperation =
          node.materialAvailabilityPolicy === "BY_OPERATION";
        const policyLabel = byOperation
          ? "Disponibilidad por operación"
          : "Disponibilidad completa";
        context.font = "700 17px Arial";
        context.fillStyle = byOperation ? "#fff0d6" : "#edf5dc";
        context.beginPath();
        context.roundRect(x + width - 345, y + 16, 320, 36, 9);
        context.fill();
        context.fillStyle = byOperation ? "#8b4d00" : "#33430b";
        context.fillText(policyLabel, x + width - 328, y + 40);

        let waitText =
          "Bloqueo inicial · espera todos los materiales antes de comenzar";
        if (byOperation && node.materialWaits.length) {
          const firstWait = node.materialWaits[0];
          const additionalWaits = node.materialWaits.length - 1;
          waitText = `Espera antes de ${firstWait.operation} · ${firstWait.components.join(", ")}${additionalWaits ? ` · +${additionalWaits} espera${additionalWaits > 1 ? "s" : ""}` : ""}`;
        } else if (byOperation) {
          waitText =
            "Por operación · puntos de entrega y consumo pendientes de configurar";
        }
        context.fillStyle = byOperation ? "#fff7e8" : "#f3f8e8";
        context.beginPath();
        context.roundRect(x + 24, y + 111, width - 48, 28, 8);
        context.fill();
        context.fillStyle = byOperation ? "#8b4d00" : "#40530d";
        context.font = "700 16px Arial";
        const waitLines = splitCanvasText(context, waitText, width - 80);
        context.fillText(waitLines[0], x + 40, y + 131);
      }
      const lines = testLines[localIndex];
      if (lines.length) {
        context.fillStyle = "#e6f1f8";
        context.beginPath();
        context.roundRect(x + 24, y + 145, width - 48, 8 + lines.length * 21, 8);
        context.fill();
        context.fillStyle = "#25607f";
        context.font = "700 16px Arial";
        lines.forEach((line, index) => context.fillText(line, x + 40, y + 165 + index * 21));
      }
      if (node.stockPhysical != null) {
        context.fillStyle = "#edf5dc";
        context.beginPath();
        context.roundRect(x + width - 345, y + 60, 320, 40, 10);
        context.fill();
        context.fillStyle = "#33430b";
        context.font = "700 16px Arial";
        context.fillText(
          `Físico ${formatStock(node.stockPhysical)}  ·  Reservado ${formatStock(node.stockReserved)}  ·  Disponible ${formatStock(node.stockAvailable)}`,
          x + width - 328,
          y + 86,
        );
      }
    });
    return {
      title: `Anexo · Ruta global de fabricación${chunks.length > 1 ? ` (${chunkIndex + 1}/${chunks.length})` : ""}`,
      caption:
        "La jerarquía une la formación de materiales con el proceso preferente de cada conjunto. Las marcas verdes exigen disponibilidad completa; las naranjas señalan la fase que espera materiales, y las azules, las pruebas.",
      // JPEG: el PDF lo incrusta tal cual; en PNG hay que descodificar cada página y tarda mucho más.
      imageData: canvas.toDataURL("image/jpeg", 0.92),
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
    };
  });
};

/** Proceso del producto final, destacado en la cabecera del reporte. */
const bomReportProcess = () => {
  const label = "Proceso de fabricación del producto final";
  if (product.value.manufacturingNature === "PHANTOM")
    return { label, value: "No aplica: es un conjunto fantasma" };
  const revisionId = product.value.manufacturingProcessRevisionId;
  if (!revisionId)
    return { label, value: "Sin proceso asignado", status: "Pendiente", tone: "warn" as const };
  const status =
    manufacturingProcesses.value.find((item) => item.revisionId === revisionId)
      ?.status ?? product.value.manufacturingProcessStatus;
  return {
    label,
    value: selectedManufacturingProcessLabel.value,
    status: processStatusText(status) || undefined,
    tone: status === "ACTIVE" ? ("ok" as const) : status === "DRAFT" ? ("warn" as const) : ("muted" as const),
  };
};
const bomPdfBusy = ref(false);
const generateBomPdf = async () => {
  const rows = bomReportRows();
  if (!rows.length) {
    toast.add({
      severity: "warn",
      summary: "Lista sin materiales",
      detail: "Añade al menos un componente antes de generar el PDF.",
      life: 3500,
    });
    return;
  }
  if (bomPdfBusy.value) return;
  bomPdfBusy.value = true;
  toast.add({
    severity: "info",
    summary: "Generando el reporte de materiales",
    detail: "Se descargará al terminar.",
    life: 3500,
  });
  try {
    const routeAppendix = await buildBomRouteAppendix();
    const materialPolicyLabel =
      manufacturingMaterialAvailabilityPolicy.value === "BY_OPERATION"
        ? "Por operación"
        : "Completa";
    const validity = [
      bomForm.value.validFrom
        ? `Desde ${bomForm.value.validFrom.toLocaleDateString("es-ES")}`
        : "",
      bomForm.value.validTo
        ? `Hasta ${bomForm.value.validTo.toLocaleDateString("es-ES")}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const pdfUrl = await buildReportPdf({
      code: "RPT-FAB-001",
      title: "Lista de materiales",
      subtitle: `${product.value.code} — ${product.value.description}`,
      filtersText: `Lista de materiales: Rev. ${bomForm.value.revision} · ${bomStatusLabel(bomForm.value.status)} · Trazabilidad: ${product.value.manufacturingNature === "PHANTOM" ? "No aplica" : product.value.manufacturingSerialNumber ? "Por serie" : product.value.manufacturingLotTracking ? "Por lote" : "Ninguno"} · Disponibilidad: ${materialPolicyLabel}${validity ? ` · ${validity}` : ""}${bomForm.value.description ? ` · ${bomForm.value.description}` : ""}`,
      highlight: bomReportProcess(),
      columns: [
        { key: "position", header: "Pos.", align: "right" },
        { key: "level", header: "Nivel", align: "center" },
        { key: "code", header: "Código" },
        { key: "description", header: "Descripción" },
        { key: "quantity", header: "Cantidad", align: "right" },
        { key: "unit", header: "Unidad" },
        { key: "nature", header: "Naturaleza" },
        { key: "manufacturingProcess", header: "Proceso de fabricación" },
        { key: "processStatus", header: "Estado proceso" },
        { key: "tracking", header: "Trazabilidad" },
        { key: "availabilityPolicy", header: "Tipo disponibilidad" },
        { key: "stockPhysical", header: "Stock físico", align: "right" },
        { key: "stockReserved", header: "Reservado", align: "right" },
        { key: "stockAvailable", header: "Disponible", align: "right" },
      ],
      rows,
      dottedRows: true,
      hierarchy: {
        levelKey: "level",
        descriptionKey: "description",
        hasChildrenKey: "_hasChildren",
        continuationKey: "_continuation",
        lastKey: "_isLast",
      },
      appendixVisual: routeAppendix,
      company: {
        name: companyStore.companyInfo.nameCompany,
        slogan: companyStore.companyInfo.sloganCompany,
        logoUrl: companyStore.companyInfo.urlLogo,
      },
    });
    const safeCode = (product.value.code || "producto").replace(
      /[^a-zA-Z0-9_-]+/g,
      "_",
    );
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = `RPT-FAB-001_${safeCode}_REV-${bomForm.value.revision}.pdf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 30000);
  } catch (error) {
    console.error(error);
    toast.add({
      severity: "error",
      summary: "No se pudo generar el PDF",
      detail: "Revisa la lista de materiales e inténtalo de nuevo.",
      life: 4500,
    });
  } finally {
    bomPdfBusy.value = false;
  }
};

const openBomCopy = () => {
  if (!bomForm.value.pkid) return;
  bomCopyTargetId.value = null;
  bomCopyTargetLabel.value = "";
  bomCopyRevision.value = bomForm.value.revision || "01";
  bomCopyDescription.value = `Copia de ${product.value.code} · revisión ${bomForm.value.revision}`;
  bomCopyVisible.value = true;
};

const selectBomCopyTarget = (selected: any) => {
  if (selected.pkid === product.value.pkid) {
    clearBomCopyTarget();
    toast.add({
      severity: "warn",
      summary: "Selecciona otra pieza",
      detail: "La formación debe copiarse a una pieza distinta del origen.",
      life: 3500,
    });
    return;
  }
  bomCopyTargetId.value = selected.pkid;
  bomCopyTargetLabel.value = [selected.code, selected.description]
    .filter(Boolean)
    .join(" — ");
};

const clearBomCopyTarget = () => {
  bomCopyTargetId.value = null;
  bomCopyTargetLabel.value = "";
};

const copyBom = async () => {
  if (
    !bomForm.value.pkid ||
    !bomCopyTargetId.value ||
    !bomCopyRevision.value.trim()
  )
    return;
  bomCopyBusy.value = true;
  try {
    await axios.post(
      backendUrl(
        `/WebCopyProductBom/${bomForm.value.pkid}/to/${bomCopyTargetId.value}`,
      ),
      {
        revision: bomCopyRevision.value.trim(),
        description: bomCopyDescription.value.trim(),
      },
    );
    bomCopyVisible.value = false;
    toast.add({
      severity: "success",
      summary: "Formación copiada",
      detail: `La revisión ${bomCopyRevision.value.trim()} se ha creado como borrador en ${bomCopyTargetLabel.value}.`,
      life: 4500,
    });
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "No se pudo copiar la formación",
      detail:
        error.response?.data ||
        "Revisa la pieza y la revisión de destino e inténtalo de nuevo.",
      life: 5000,
    });
  } finally {
    bomCopyBusy.value = false;
  }
};

const openBomWhereUsed = async () => {
  if (!product.value.pkid) return;
  bomWhereUsedRows.value = [];
  bomWhereUsedVisible.value = true;
  bomWhereUsedLoading.value = true;
  try {
    const { data } = await axios.get(
      backendUrl(`/WebGetProductBomWhereUsed/${product.value.pkid}`),
    );
    bomWhereUsedRows.value = data || [];
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "No se pudieron consultar los usos",
      detail: error.response?.data || "Inténtalo de nuevo.",
      life: 4500,
    });
  } finally {
    bomWhereUsedLoading.value = false;
  }
};

/**
 * Hoja de ruta de fabricación: sólo para un producto fabricable (estrategia y tipo que lo permiten), físico (no
 * fantasma) y con proceso asignado. Funciona sin lista de materiales y usa la configuración guardada.
 */
const routeSheetVisible = ref(false);
const routeSheetAvailable = computed(
  () =>
    !!product.value.pkid &&
    manufacturingTabsAvailable.value &&
    !isLogicalManufacturingProduct.value &&
    !!product.value.manufacturingProcessRevisionId,
);
const routeSheetHint = computed(() => {
  if (routeSheetAvailable.value) return "Diagrama de fabricación, evolución de almacén y trazabilidad.";
  if (!product.value.pkid) return "Guarda el producto para generar la hoja de ruta.";
  if (isLogicalManufacturingProduct.value) return "Un conjunto fantasma no tiene ruta propia.";
  return "Asigna un proceso de fabricación al producto.";
});
const routeSheetProcessId = computed(
  () =>
    manufacturingProcesses.value.find(
      (item) => item.revisionId === product.value.manufacturingProcessRevisionId,
    )?.processId ?? null,
);
const openRouteSheet = () => {
  if (!routeSheetAvailable.value) return;
  routeSheetVisible.value = true;
};

const bomActionItems = computed(() => [
  {
    label: "Reporte Materiales",
    icon: "pi pi-file-pdf",
    disabled: !bomForm.value.lines.length || bomPdfBusy.value,
    command: generateBomPdf,
  },
  {
    label: "Hoja de ruta de fabricación",
    icon: "pi pi-sitemap",
    disabled: !routeSheetAvailable.value,
    command: openRouteSheet,
  },
  {
    label: "Copiar formación",
    icon: "pi pi-copy",
    disabled: !bomForm.value.pkid,
    command: openBomCopy,
  },
  {
    label: "Dónde se usa",
    icon: "pi pi-search",
    command: openBomWhereUsed,
  },
]);

const toggleBomActions = (event: Event) => {
  bomActionsMenu.value?.toggle(event);
};

const confirmDeleteBom = () => {
  if (!bomForm.value.pkid) return;
  confirm.require({
    header: "Eliminar revisión",
    message: `Se eliminará la revisión ${bomForm.value.revision} de la lista de materiales.`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Eliminar revisión",
    rejectLabel: "Cancelar",
    acceptClass: "p-button-danger",
    accept: async () => {
      try {
        await axios.delete(
          backendUrl(`/WebDeleteProductBom/${bomForm.value.pkid}`),
        );
        await loadProductBoms(product.value.pkid!);
        toast.add({
          severity: "success",
          summary: "Revisión eliminada",
          life: 3000,
        });
      } catch (error: any) {
        toast.add({
          severity: "error",
          summary: "No se pudo eliminar",
          detail: error.response?.data,
          life: 4000,
        });
      }
    },
  });
};

function toBomTreeNode(line: BomLine, level = 0): BomTreeNode {
  return {
    key: line.rowKey,
    data: {
      level: level,
      code: line.componentCode,
      description: line.componentDescription,
      quantity: line.quantity,
      unit: line.uomDescription,
      nature: line.manufacturingNature,
      natureLabel:
        manufacturingNatureLabels[line.manufacturingNature] ||
        "Producto físico",
      process: line.manufacturingProcess,
      productId: line.componentId,
      control: line.control ?? null,
    },
    children: (line.children || []).map((child) =>
      toBomTreeNode(child, level + 1),
    ),
  };
}
/** El control es del artículo: se refleja en todas las ramas y revisiones cargadas donde aparece. */
const applyBomTracking = (productId: number, control: ProductTracking) => {
  const visit = (lines: BomLine[]) =>
    lines.forEach((line) => {
      if (line.componentId === productId) line.control = control;
      visit(line.children || []);
    });
  visit(bomForm.value.lines);
  productBoms.value.forEach((bom) => visit(bom.lines));
};
const expandBomTree = () => {
  bomExpandedKeys.value = allKeys(bomTreeNodes.value);
};
const bomStatusLabel = (status: string) =>
  bomStatuses.find((item) => item.value === status)?.label || "Borrador";
const parseBomDate = (value: any) => {
  if (!value) return null;
  const date = new Date(`${String(value).substring(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};
const formatBomDate = (value: Date | null) =>
  value
    ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
    : null;

const loadCatalogs = async () => {
  try {
    const [response, processResponse] = await Promise.all([
      axios.get(backendUrl(`/WebLoadProductCatalog`)),
      axios.get(backendUrl(`/WebGetManufacturingProcesses`), {
        params: { page: 0, size: 500, activeOnly: true },
      }),
    ]);

    const data = response.data || {};

    categories.value = data.categories || [];
    families.value = categories.value
      .filter((category) => category.categoryTypeId === CATEGORY_TYPE_FAMILY)
      .map((category) => ({
        pkid: category.pkid,
        description: category.description,
        defaultTechnicalClassId: category.defaultTechnicalClassId ?? null,
        defaultTechnicalClassPath: category.defaultTechnicalClassPath ?? null,
      }));

    units.value = data.units || [];
    salesTaxes.value = data.salesTaxes || [];
    productCategories.value = data.productCategories || [];
    productCategoryTypes.value = data.productCategoryTypes || [];
    productTechnicalClasses.value = data.productTechnicalClasses || [];
    productTechnicalAttributes.value = data.productTechnicalAttributes || [];
    manufacturingProcesses.value = (processResponse.data?.content || [])
      .filter((item: any) => item.active && item.currentRevisionId)
      .map((item: any) => ({
        processId: item.pkid,
        revisionId: item.currentRevisionId,
        status: "ACTIVE",
        displayName: `${item.code} — ${item.description} · Rev. ${item.currentRevision || "-"}`,
      }));
    // Vigentes y obsoletas (para poder fabricar con una versión antigua). Si falla, se mantiene la lista de vigentes.
    try {
      const optionsResponse = await axios.get(
        backendUrl(`/WebGetManufacturingRevisionOptions`),
      );
      if (Array.isArray(optionsResponse.data) && optionsResponse.data.length) {
        manufacturingProcesses.value = optionsResponse.data.map((item: any) => ({
          processId: item.processId,
          revisionId: item.revisionId,
          status: item.status,
          displayName: `${item.code} — ${item.description} · Rev. ${item.revision}`,
        }));
      }
    } catch (optionsError) {
      console.error(optionsError);
    }
    if (!product.value.technicalClassId) {
      product.value.technicalClassId =
        productTechnicalClasses.value.find((item) => item.code === "PRODUCT")
          ?.pkid ?? null;
    }
  } catch (error) {
    console.error(error);

    toast.add({
      severity: "error",
      summary: "Error",
      detail: "No se pudieron cargar los datos auxiliares del producto.",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  }
};

const save = async () => {
  // Un tipo logístico no almacenable nunca guarda control de serie ni lotes.
  if (!isWarehouseManagedProduct.value) {
    product.value.manufacturingSerialNumber = false;
    product.value.manufacturingLotTracking = false;
  }
  if (product.value.manufacturingSerialNumber && !serialUnitAllowed.value && !isLogicalManufacturingProduct.value && isWarehouseManagedProduct.value) {
    goTo("4");
    toast.add({
      severity: "warn",
      summary: "Control por número de serie no válido",
      detail: serialUnitMessage.value,
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
    return;
  }
  if (strategyTypeConflict.value) {
    headerCollapsed.value = false;
    toast.add({
      severity: "warn",
      summary: "Estrategia de suministro no válida",
      detail: strategyTypeConflict.value,
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
    return;
  }
  if (!(await validate())) return;
  if (!validateManufacturingMaterialOperations()) {
    goTo("2", "entrega");
    return;
  }

  const missingTechnical = isManufacturingStrategy.value
    ? applicableTechnicalAttributes.value.find(
        (attribute) =>
          attribute.required && !technicalValue(attribute.pkid).trim(),
      )
    : null;
  if (missingTechnical) {
    goTo("6");
    toast.add({
      severity: "warn",
      summary: "Característica obligatoria",
      detail: `Indica un valor para ${missingTechnical.name}.`,
      life: 4000,
    });
    return;
  }

  if (product.value.purchaseSuppliers.some((item) => !item.supplierId)) {
    if (product.value.purchase) goTo("1");
    toast.add({
      severity: "warn",
      summary: "Proveedor pendiente",
      detail: "Selecciona un proveedor o elimina la fila incompleta.",
      life: 4000,
    });
    return;
  }

  try {
    const materialAvailabilityPolicy =
      manufacturingMaterialAvailabilityPolicy.value;
    const materialAssignments = manufacturingMaterialRows.value.map((row) => ({
      ...row,
    }));
    const applicableIds = new Set(
      applicableTechnicalAttributes.value.map((item) => item.pkid),
    );
    const productResponse = await axios.post(backendUrl(`/WebSaveProduct`), {
      ...product.value,
      technicalAttributeValues: product.value.technicalAttributeValues.filter(
        (item) => applicableIds.has(item.attributeId),
      ),
    });
    const savedProductId = Number(
      productResponse.data?.pkid ?? product.value.pkid,
    );
    if (savedProductId) product.value.pkid = savedProductId;

    const selectedRevisionId = product.value.manufacturingProcessRevisionId;
    const hasManufacturingTimesToSave = Boolean(
      savedProductId &&
        selectedRevisionId &&
        manufacturingTimesRevisionId.value === selectedRevisionId,
    );
    if (hasManufacturingTimesToSave) {
      await axios.post(
        backendUrl(
          `/WebSaveProductManufacturingProcessTimes/${savedProductId}/${selectedRevisionId}`,
        ),
        {
          operations: manufacturingTimeRows.value.map((row) => ({
            operationId: row.operationId,
            enabled: row.enabled,
            setupMinutes: row.setupMinutes,
            unitMinutes: row.unitMinutes,
            waitMinutes: row.waitMinutes,
            subcontractMinutes: row.subcontractMinutes,
            testFixedMinutes: row.testFixedMinutes,
            testUnitMinutes: row.testUnitMinutes,
          })),
        },
      );
    }

    const hasBomToSave = Boolean(
      savedProductId && (bomForm.value.pkid || bomForm.value.lines.length > 0),
    );
    if (hasBomToSave && !(await saveBom(false))) {
      if (manufacturingTabsAvailable.value) goTo("2", "materiales");
      return;
    }

    const savedBomId = selectedBomId.value;
    const hasMaterialOperationsToSave = Boolean(
      savedProductId &&
        selectedRevisionId &&
        savedBomId,
    );
    if (hasMaterialOperationsToSave) {
      await saveManufacturingMaterialOperations(
        savedProductId,
        selectedRevisionId!,
        savedBomId!,
        materialAssignments,
        materialAvailabilityPolicy,
      );
    }

    toast.add({
      severity: "success",
      summary: hasMaterialOperationsToSave
        ? "Producto, materiales y operaciones guardados"
        : hasBomToSave
          ? "Producto y lista de materiales guardados"
        : hasManufacturingTimesToSave
          ? "Producto y tiempos de fabricación guardados"
          : "Guardado correctamente",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });

    visible.value = false;

    emit("saved");
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "Error",
      detail: error.response?.data ?? "Error inesperado",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  }
};

const generateCode = async () => {
  try {
    const res = await axios.get(backendUrl(`/WebGenerateProductCode`));
    // Asignamos el código generado al modelo
    product.value.code = res.data;
  } catch (error) {
    toast.add({
      severity: "error",
      summary: "Error",
      detail: "No se pudo generar el código automático.",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  }
};

watch(
  () => product.value.manufacturingProcessRevisionId,
  (revisionId) => loadManufacturingTimes(revisionId),
);

watch(
  () => [
    product.value.pkid,
    product.value.manufacturingProcessRevisionId,
    selectedBomId.value,
  ],
  () => loadManufacturingMaterialOperations(),
);

watch(
  () =>
    bomForm.value.lines
      .map(
        (line) =>
          `${line.componentId ?? ""}:${line.sequence}:${line.quantity}:${line.uomId ?? ""}`,
      )
      .join("|"),
  () => syncManufacturingMaterialRows(),
);

watch(
  () => [
    product.value.sale,
    product.value.purchase,
    product.value.supplyStrategy,
    manufacturingTypeAllowed.value,
  ],

  ([sale, purchase, supplyStrategy, typeAllowed]) => {
    if (sale) {
      activeTab.value = "0";
    } else if (purchase) {
      activeTab.value = "1";
    } else if (
      typeAllowed &&
      manufacturingStrategyValues.includes(String(supplyStrategy))
    ) {
      activeTab.value = "2";
    } else {
      activeTab.value = warehouseControlAvailable.value ? "4" : "6";
    }
  },

  {
    immediate: true,
  },
);

watch(
  () => product.value.supplyStrategy,
  (strategy) => {
    if (["SUBCONTRACT", "MAKE_OR_BUY"].includes(strategy))
      product.value.purchase = true;
    if (!manufacturingStrategyValues.includes(strategy)) {
      product.value.manufacturingNature = "PHYSICAL";
      resetManufacturingConfiguration();
    }
  },
);
watch(
  () => product.value.manufacturingNature,
  (nature) => {
    if (nature === "PHANTOM") {
      resetManufacturingConfiguration();
      product.value.manufacturingSerialNumber = false;
      product.value.manufacturingLotTracking = false;
    }
  },
);
watch(
  () => product.value.manufacturingSerialNumber,
  (enabled) => {
    if (enabled) product.value.manufacturingLotTracking = false;
  },
);
watch(
  () => product.value.manufacturingLotTracking,
  (enabled) => {
    if (enabled) product.value.manufacturingSerialNumber = false;
  },
);
watch(
  () => warehouseControlAvailable.value,
  (available) => {
    // Ocultar el panel por la unidad no borra la configuración guardada; sólo se sale de la pestaña.
    if (!available && activeTab.value === "4") {
      activeTab.value = product.value.sale
        ? "0"
        : product.value.purchase
          ? "1"
          : manufacturingTabsAvailable.value
            ? "2"
            : "6";
    }
  },
);
watch(
  () => isWarehouseManagedProduct.value,
  (managed) => {
    if (managed) {
      return;
    }
    // Un producto no almacenable no puede llevar control de serie ni de lotes.
    product.value.manufacturingSerialNumber = false;
    product.value.manufacturingLotTracking = false;
    if (activeTab.value === "4") {
      activeTab.value = product.value.sale
        ? "0"
        : product.value.purchase
          ? "1"
          : manufacturingTabsAvailable.value
            ? "2"
            : "6";
    }
  },
);

const emit = defineEmits<{
  saved: [];
  /** Se han añadido o quitado documentos adjuntos: no depende de guardar el producto. */
  documents: [];
}>();

const filteredProductCategoryTypes = computed(() => {
  if (!product.value.productCategoryId) {
    return [];
  }

  return productCategoryTypes.value.filter(
    (type) => type.categoryId === product.value.productCategoryId,
  );
});

const selectedTechnicalClass = computed(
  () =>
    productTechnicalClasses.value.find(
      (item) => item.pkid === product.value.technicalClassId,
    ) ?? null,
);

const hasSpecializedTechnicalClass = computed(
  () =>
    !!selectedTechnicalClass.value &&
    selectedTechnicalClass.value.code !== "PRODUCT",
);

const availableSupplyStrategies = computed(() =>
  hasSpecializedTechnicalClass.value && manufacturingTypeAllowed.value
    ? supplyStrategies
    : supplyStrategies.filter((item) =>
        ["STANDARD", "BUY"].includes(item.value),
      ),
);

const resetManufacturingConfiguration = () => {
  // «Con certificado» se conserva: un artículo que no se fabrica también puede necesitar el de su proveedor.
  product.value.manufacturingQualityControl = false;
  product.value.manufacturingMaterialTraceability = false;
  product.value.manufacturingProcessRevisionId = null;
  product.value.manufacturingProcessLabel = "";
};

watch(
  () => product.value.technicalClassId,
  () => {
    if (
      !hasSpecializedTechnicalClass.value &&
      manufacturingStrategyValues.includes(product.value.supplyStrategy)
    ) {
      product.value.supplyStrategy = "STANDARD";
      resetManufacturingConfiguration();
      toast.add({
        severity: "info",
        summary: "Estrategia ajustada",
        detail:
          "Selecciona una clase técnica especializada para fabricar el producto.",
        life: companyStore.companyInfo.toastDuration ?? 3000,
      });
    }
  },
);

const technicalClassAncestorIds = computed(() => {
  const ids: number[] = [];
  let current = selectedTechnicalClass.value;
  while (current && ids.length < 20) {
    ids.push(current.pkid);
    current = productTechnicalClasses.value.find(
      (item) => item.pkid === current.parentId,
    );
  }
  return ids;
});

const applicableTechnicalAttributes = computed(() => {
  const selectedId = product.value.technicalClassId;
  const ancestorIds = technicalClassAncestorIds.value;
  return productTechnicalAttributes.value
    .filter(
      (attribute) =>
        attribute.classId === selectedId ||
        (ancestorIds.includes(attribute.classId) && attribute.inheritable),
    )
    .sort(
      (a, b) =>
        (a.sortOrder || 0) - (b.sortOrder || 0) ||
        a.name.localeCompare(b.name, "es"),
    );
});

const inheritedTechnicalAttributes = computed(() =>
  productTechnicalAttributes.value
    .filter(
      (attribute) =>
        technicalAttributeClassAncestorIds.value.includes(attribute.classId) &&
        attribute.classId !== technicalAttributesClassId.value &&
        attribute.inheritable,
    )
    .sort(
      (a, b) =>
        (a.sortOrder || 0) - (b.sortOrder || 0) ||
        a.name.localeCompare(b.name, "es"),
    ),
);

const technicalAttributesClass = computed(
  () =>
    productTechnicalClasses.value.find(
      (item) => item.pkid === technicalAttributesClassId.value,
    ) ?? null,
);

const technicalAttributeClassAncestorIds = computed(() => {
  const ids: number[] = [];
  let current = technicalAttributesClass.value;
  while (current?.parentId && ids.length < 20) {
    ids.push(current.parentId);
    current = productTechnicalClasses.value.find(
      (item) => item.pkid === current.parentId,
    );
  }
  return ids;
});

const technicalAttributeSourceClasses = computed(() =>
  productTechnicalClasses.value.filter(
    (item) =>
      item.active !== false &&
      item.code !== "PRODUCT" &&
      item.pkid !== technicalAttributesClassId.value &&
      productTechnicalAttributes.value.some(
        (attribute) => attribute.classId === item.pkid,
      ),
  ),
);

const technicalAttributeTypes = [
  { label: "Texto", value: "TEXT" },
  { label: "Número", value: "NUMBER" },
  { label: "Sí / No", value: "BOOLEAN" },
  { label: "Fecha", value: "DATE" },
  { label: "Lista", value: "LIST" },
];
const technicalBooleanOptions = [
  { label: "Sí", value: "true" },
  { label: "No", value: "false" },
];

const technicalValue = (attributeId: number) =>
  product.value.technicalAttributeValues.find(
    (item) => item.attributeId === attributeId,
  )?.value ?? "";

const setTechnicalValue = (attributeId: number, value: unknown) => {
  const normalized = value === null || value === undefined ? "" : String(value);
  const existing = product.value.technicalAttributeValues.find(
    (item) => item.attributeId === attributeId,
  );
  if (existing) existing.value = normalized;
  else
    product.value.technicalAttributeValues.push({
      attributeId,
      value: normalized,
    });
};

const openTechnicalCopyDialog = () => {
  clearTechnicalCopySource();
  technicalCopyOverwrite.value = false;
  technicalCopyDialogVisible.value = true;
};

const clearTechnicalCopySource = () => {
  technicalCopySourceId.value = null;
  technicalCopySourceLabel.value = "";
  technicalCopySourceClass.value = "";
  technicalCopyRows.value = [];
  technicalCopyIncompatibleCount.value = 0;
};

const refreshTechnicalCopySelection = () => {
  technicalCopyRows.value.forEach((row) => {
    row.selected =
      !!row.sourceValue && (!row.currentValue || technicalCopyOverwrite.value);
  });
};

const loadTechnicalCopySource = async (source: any) => {
  technicalCopySourceId.value = source.pkid;
  technicalCopySourceLabel.value =
    source.description || source.code || "Producto seleccionado";
  try {
    const { data } = await axios.get(
      backendUrl(`/WebGetProduct/${source.pkid}`),
    );
    technicalCopySourceClass.value = data.technicalClassPath || "Producto";
    const currentAttributes = new Map(
      applicableTechnicalAttributes.value.map((attribute) => [
        attribute.pkid,
        attribute,
      ]),
    );
    const sourceValues = (data.technicalAttributeValues || []).filter(
      (item: TechnicalAttributeValue) => item.value !== "",
    );
    technicalCopyIncompatibleCount.value = sourceValues.filter(
      (item: TechnicalAttributeValue) =>
        !currentAttributes.has(item.attributeId),
    ).length;
    technicalCopyRows.value = sourceValues
      .filter((item: TechnicalAttributeValue) =>
        currentAttributes.has(item.attributeId),
      )
      .map((item: TechnicalAttributeValue) => {
        const attribute = currentAttributes.get(item.attributeId)!;
        const currentValue = technicalValue(item.attributeId);
        return {
          attributeId: item.attributeId,
          name: technicalAttributeLabel(attribute, false),
          sourceValue: item.value,
          currentValue,
          selected: !currentValue,
        };
      });
  } catch (error) {
    console.error(error);
    technicalCopyRows.value = [];
    toast.add({
      severity: "error",
      summary: "No se pudieron cargar las características",
      detail: "Revisa el producto de origen e inténtalo de nuevo.",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  }
};

const applyTechnicalCopy = () => {
  technicalCopyRows.value
    .filter((row) => row.selected)
    .forEach((row) => {
      setTechnicalValue(row.attributeId, row.sourceValue);
    });
  technicalCopyDialogVisible.value = false;
  toast.add({
    severity: "success",
    summary: "Características copiadas",
    detail: "Los valores quedan pendientes de guardar con el producto.",
    life: companyStore.companyInfo.toastDuration ?? 3000,
  });
};

const technicalNumberValue = (attributeId: number) => {
  const value = technicalValue(attributeId);
  return value === "" ? null : Number(value);
};

const technicalDateValue = (attributeId: number) => {
  const value = technicalValue(attributeId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const setTechnicalDateValue = (attributeId: number, value: unknown) => {
  if (!(value instanceof Date)) return setTechnicalValue(attributeId, "");
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  setTechnicalValue(attributeId, `${year}-${month}-${day}`);
};

const technicalAttributeOptions = (attribute: TechnicalAttribute) =>
  (attribute.options || "")
    .split(/[\n|]/)
    .map((item) => item.trim())
    .filter(Boolean);

const technicalAttributeLabel = (
  attribute: TechnicalAttribute,
  includeUnit = true,
) =>
  `${attribute.name}${includeUnit && attribute.unit ? ` (${attribute.unit})` : ""}${
    attribute.required && isManufacturingStrategy.value ? " *" : ""
  }`;

const invoicingPolicies = [
  { label: "Por cantidades pedidas", value: "ORDERED" },
  { label: "Por cantidades entregadas", value: "DELIVERED" },
];

const selectedProductCategoryType = computed(
  () =>
    productCategoryTypes.value.find(
      (type) => type.pkid === product.value.categoryId,
    ) ?? null,
);
const inheritedRequireDelivery = computed(() =>
  Boolean(selectedProductCategoryType.value?.requireDelivery),
);
const inheritedInvoicingPolicy = computed(
  () => selectedProductCategoryType.value?.invoicingPolicy ?? "ORDERED",
);
const effectiveRequireDelivery = computed(
  () => product.value.requireDeliveryOverride ?? inheritedRequireDelivery.value,
);
const effectiveInvoicingPolicy = computed(
  () => product.value.invoicingPolicyOverride ?? inheritedInvoicingPolicy.value,
);
const effectiveDeliveryLabel = computed(() =>
  effectiveRequireDelivery.value
    ? "Requiere albarán"
    : "Facturación directa sin albarán",
);
const effectiveInvoicingPolicyLabel = computed(() =>
  effectiveInvoicingPolicy.value === "DELIVERED"
    ? "Factura por cantidades entregadas"
    : "Factura al confirmar el pedido",
);
const hasCustomSalesFlow = computed({
  get: () =>
    product.value.requireDeliveryOverride !== null ||
    product.value.invoicingPolicyOverride !== null,
  set: (enabled: boolean) => {
    if (enabled) {
      product.value.requireDeliveryOverride = inheritedRequireDelivery.value;
      product.value.invoicingPolicyOverride = inheritedInvoicingPolicy.value;
    } else {
      product.value.requireDeliveryOverride = null;
      product.value.invoicingPolicyOverride = null;
    }
  },
});

watch(
  () => product.value.productCategoryId,
  () => {
    if (
      product.value.categoryId &&
      !filteredProductCategoryTypes.value.some(
        (type) => type.pkid === product.value.categoryId,
      )
    ) {
      product.value.categoryId = null;
    }
  },
);

watch(
  () => product.value.familyId,
  (familyId) => {
    const family = families.value.find((item) => item.pkid === familyId);
    if (!family?.defaultTechnicalClassId) return;
    const currentClass = productTechnicalClasses.value.find(
      (item) => item.pkid === product.value.technicalClassId,
    );
    if (!currentClass || currentClass.code === "PRODUCT") {
      product.value.technicalClassId = family.defaultTechnicalClassId;
    }
  },
);

watch(
  () => product.value.requireDeliveryOverride,
  (requiresDelivery) => {
    if (requiresDelivery === false)
      product.value.invoicingPolicyOverride = "ORDERED";
  },
);

const headerTitle = computed(
  () =>
    [product.value.code, product.value.description].filter(Boolean).join(" — ") ||
    "Datos generales",
);
const hasTechnicalClass = computed(
  () =>
    !!selectedTechnicalClass.value &&
    selectedTechnicalClass.value.code !== "PRODUCT",
);
const technicalSheet = ref({ status: "", warn: false });
const technicalFilled = computed(
  () =>
    applicableTechnicalAttributes.value.filter((item) =>
      technicalValue(item.pkid).trim(),
    ).length,
);
/** Las obligatorias solo se exigen si el producto se fabrica, igual que al guardar. */
const technicalMissing = computed(() =>
  hasTechnicalClass.value && isManufacturingStrategy.value
    ? applicableTechnicalAttributes.value.filter(
        (item) => item.required && !technicalValue(item.pkid).trim(),
      ).length
    : 0,
);
const docSections = computed(() =>
  documentSections({
    sheet:
      securityStore.isApplicationModuleEnabled("MANUFACTURING") &&
      securityStore.hasPermission(PERM.TECHNICAL_SHEETS_VIEW)
        ? technicalSheet.value
        : undefined,
    drawings: securityStore.hasPermission(PERM.DRAWINGS_VIEW)
      ? drawingsState.value
      : undefined,
    certificates: securityStore.hasPermission(PERM.CERTIFICATES_VIEW)
      ? certificatesState.value
      : undefined,
    files: securityStore.hasPermission(PERM.PROD_DOCS)
      ? { count: documentCount.value }
      : undefined,
  }),
);
watch(
  [docSections, docSection],
  ([sections]) => {
    if (sections.length && !sections.some((item) => item.key === docSection.value))
      docSection.value = sections[0].key;
  },
  { immediate: true },
);
const fabSections = computed(() =>
  manufacturingSections({
    phantom: isLogicalManufacturingProduct.value,
    natureLabel: selectedManufacturingNature.value?.label ?? "",
    process: !!product.value.manufacturingProcessRevisionId,
    phases: manufacturingTimeRows.value.length,
    applicablePhases: manufacturingApplicableCount.value,
    pendingTimes: manufacturingPendingTimeCount.value,
    bomRevision: bomForm.value.pkid ? bomForm.value.revision : null,
    bomLines: bomForm.value.lines.length,
    bomInvalid: invalidBomLineCount.value,
    deliveryLabel: manufacturingMaterialAssignmentLabel.value,
    deliveryWarn: manufacturingMaterialAssignmentSeverity.value === "warn",
    certificate: !!product.value.manufacturingCertificateRequired,
    quality: !!product.value.manufacturingQualityControl,
  }),
);
/** Si la sección abierta deja de existir (p. ej. al pasar a conjunto fantasma), se vuelve a General. */
watch(fabSections, (sections) => {
  if (!sections.some((item) => item.key === fabSection.value))
    fabSection.value = "general";
});
/** Al rechazar el guardado, lleva a la pestaña o sección donde está lo que hay que corregir. */
const goTo = (tab: string, section?: string) => {
  activeTab.value = tab;
  if (section) fabSection.value = section;
};

/** De la casilla a lo que se pide de verdad. */
const openCertificates = () => {
  docSection.value = "certificados";
  goTo("7");
};

defineExpose({
  open,
});

const openNewFamily = () => {
  familiaProductosRef.value?.open(null);
};

const handleFamilySaved = (family: {
  pkid: number;
  description: string;
  defaultTechnicalClassId: number | null;
  defaultTechnicalClassPath: string | null;
}) => {
  families.value.push({
    pkid: family.pkid,
    description: family.description,
    defaultTechnicalClassId: family.defaultTechnicalClassId,
    defaultTechnicalClassPath: family.defaultTechnicalClassPath,
  });

  product.value.familyId = family.pkid;
};

const openNewTechnicalClass = (parentClass?: any) => {
  newTechnicalClass.value = {
    pkid: null,
    name: "",
    parentId:
      parentClass?.pkid ??
      product.value.technicalClassId ??
      productTechnicalClasses.value.find((item) => item.code === "PRODUCT")
        ?.pkid ??
      null,
  };
  technicalClassDialogVisible.value = true;
};

const loadTechnicalClassMaintenance = async () => {
  const { data } = await axios.get(
    backendUrl("/WebGetProductTechnicalClassMaintenance"),
  );
  technicalClassMaintenance.value = data || [];
  technicalClassTree.value = buildTechnicalClassTree(
    technicalClassMaintenance.value,
  );
  expandAllTechnicalClasses();
};

const buildTechnicalClassTree = (rows: any[]) => {
  const nodes = new Map<number, any>();
  rows.forEach((row) => {
    nodes.set(row.pkid, {
      key: String(row.pkid),
      data: row,
      children: [],
    });
  });

  const roots: any[] = [];
  rows.forEach((row) => {
    const node = nodes.get(row.pkid);
    const parent = row.parentId ? nodes.get(row.parentId) : null;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  return roots;
};

const expandAllTechnicalClasses = () => {
  const expanded: Record<string, boolean> = {};
  const visit = (nodes: any[]) => {
    nodes.forEach((node) => {
      if (node.children?.length) {
        expanded[node.key] = true;
        visit(node.children);
      }
    });
  };
  visit(technicalClassTree.value);
  technicalClassExpandedKeys.value = expanded;
};

const collapseAllTechnicalClasses = () => {
  technicalClassExpandedKeys.value = {};
};

const openTechnicalClassMaintenance = async () => {
  try {
    await loadTechnicalClassMaintenance();
    technicalClassMaintenanceVisible.value = true;
  } catch (error) {
    toast.add({
      severity: "error",
      summary: "Error",
      detail: "No se pudieron cargar las clases de producto.",
      life: 3500,
    });
  }
};

const openEditTechnicalClass = (technicalClass: any) => {
  newTechnicalClass.value = {
    pkid: technicalClass.pkid,
    name: technicalClass.name,
    parentId: technicalClass.parentId,
  };
  technicalClassDialogVisible.value = true;
};

const toggleTechnicalClass = async (technicalClass: any) => {
  try {
    await axios.post(
      backendUrl(`/WebToggleProductTechnicalClass/${technicalClass.pkid}`),
    );
    if (
      technicalClass.active &&
      product.value.technicalClassId === technicalClass.pkid
    ) {
      product.value.technicalClassId =
        productTechnicalClasses.value.find((item) => item.code === "PRODUCT")
          ?.pkid ?? null;
    }
    await loadCatalogs();
    await loadTechnicalClassMaintenance();
    toast.add({
      severity: "success",
      summary: technicalClass.active ? "Clase desactivada" : "Clase activada",
      life: 3000,
    });
  } catch (error: any) {
    toast.add({
      severity: "warn",
      summary: "No se pudo cambiar el estado",
      detail: error.response?.data || "La clase tiene dependencias.",
      life: 4500,
    });
  }
};

const confirmDeleteTechnicalClass = (technicalClass: any) => {
  const consequences = [
    technicalClass.productCount
      ? `${technicalClass.productCount} producto(s) pasarán a la clase Producto y a estrategia estándar.`
      : null,
    technicalClass.childCount
      ? `${technicalClass.childCount} clase(s) hija(s) subirán al nivel superior.`
      : null,
    technicalClass.attributeCount
      ? `${technicalClass.attributeCount} atributo(s) y sus valores dejarán de existir.`
      : null,
  ].filter(Boolean);
  confirm.require({
    header: "Eliminar clase de producto",
    message: `Se eliminará “${technicalClass.path || technicalClass.name}”. ${consequences.join(" ")} Esta operación no se puede deshacer.`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Eliminar clase",
    rejectLabel: "Cancelar",
    acceptClass: "p-button-danger",
    accept: async () => {
      try {
        const { data } = await axios.delete(
          backendUrl(`/WebDeleteProductTechnicalClass/${technicalClass.pkid}`),
        );
        if (product.value.technicalClassId === technicalClass.pkid) {
          product.value.technicalClassId =
            productTechnicalClasses.value.find(
              (item) => item.code === "PRODUCT",
            )?.pkid ?? null;
          product.value.supplyStrategy = "STANDARD";
          product.value.manufacturingNature = "PHYSICAL";
          resetManufacturingConfiguration();
          product.value.technicalAttributeValues = [];
        }
        await loadCatalogs();
        await loadTechnicalClassMaintenance();
        technicalClassMaintenanceVisible.value = false;
        toast.add({
          severity: "success",
          summary: "Clase eliminada",
          detail: `${data.productsReset || 0} producto(s) reasignados a Producto.`,
          life: 4000,
        });
      } catch (error: any) {
        toast.add({
          severity: "error",
          summary: "No se pudo eliminar la clase",
          detail:
            error.response?.data ||
            "Revisa las dependencias e inténtalo de nuevo.",
          life: 4500,
        });
      }
    },
  });
};

const saveTechnicalClass = async () => {
  if (
    !newTechnicalClass.value.name.trim() ||
    !newTechnicalClass.value.parentId
  ) {
    toast.add({
      severity: "warn",
      summary: "Datos incompletos",
      detail: "Indica el nombre y la clase superior.",
      life: 3500,
    });
    return;
  }
  try {
    const { data } = await axios.post(
      backendUrl("/WebSaveProductTechnicalClass"),
      newTechnicalClass.value,
    );
    await loadCatalogs();
    if (!newTechnicalClass.value.pkid)
      product.value.technicalClassId = data.pkid;
    if (technicalClassMaintenanceVisible.value)
      await loadTechnicalClassMaintenance();
    technicalClassDialogVisible.value = false;
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "No se pudo crear la clase",
      detail: error?.response?.data || "Revisa los datos e inténtalo de nuevo.",
      life: 4500,
    });
  }
};

const prepareTechnicalAttributeDrafts = (classId: number) => {
  technicalAttributesClassId.value = classId;
  technicalAttributeDrafts.value = productTechnicalAttributes.value
    .filter((item) => item.classId === classId)
    .map((item) => ({
      ...item,
      rowKey: `attribute-${item.pkid}`,
      unit: item.unit || "",
      options: item.options || "",
    }));
};

const openTechnicalAttributesDialog = (technicalClass?: any) => {
  const classId = technicalClass?.pkid ?? product.value.technicalClassId;
  if (!classId) return;
  prepareTechnicalAttributeDrafts(classId);
  technicalAttributesDialogVisible.value = true;
};

const openTechnicalAttributeClassCopy = (technicalClass: any) => {
  prepareTechnicalAttributeDrafts(technicalClass.pkid);
  technicalAttributeSourceClassId.value = null;
  technicalAttributeClassCopyVisible.value = true;
};

const copyTechnicalAttributesFromClass = () => {
  const sourceClassId = technicalAttributeSourceClassId.value;
  const targetClassId = technicalAttributesClassId.value;
  if (!sourceClassId || !targetClassId) return;

  const existingCodes = new Set(
    [
      ...technicalAttributeDrafts.value,
      ...inheritedTechnicalAttributes.value,
    ].map((item) => item.code.toUpperCase()),
  );
  const sourceAttributes = productTechnicalAttributes.value.filter(
    (item) => item.classId === sourceClassId,
  );
  const copied = sourceAttributes
    .filter((item) => !existingCodes.has(item.code.toUpperCase()))
    .map((item, index) => ({
      ...item,
      pkid: null,
      classId: targetClassId,
      rowKey: crypto.randomUUID(),
      unit: item.unit || "",
      options: item.options || "",
      sortOrder: (technicalAttributeDrafts.value.length + index + 1) * 10,
    }));

  technicalAttributeDrafts.value.push(...copied);
  technicalAttributeClassCopyVisible.value = false;
  technicalAttributesDialogVisible.value = true;
  toast.add({
    severity: copied.length ? "success" : "info",
    summary: copied.length
      ? `${copied.length} atributo(s) preparados`
      : "No hay atributos nuevos",
    detail: copied.length
      ? "Revisa la configuración y pulsa Guardar atributos."
      : "La clase de destino ya contiene todos los atributos de origen.",
    life: 3500,
  });
};

const addTechnicalAttribute = () => {
  technicalAttributeDrafts.value.push({
    rowKey: crypto.randomUUID(),
    pkid: null,
    classId: technicalAttributesClassId.value!,
    code: "",
    name: "",
    dataType: "TEXT",
    unit: "",
    required: false,
    inheritable: true,
    options: "",
    sortOrder: (technicalAttributeDrafts.value.length + 1) * 10,
  });
};

const removeTechnicalAttribute = (index: number) =>
  technicalAttributeDrafts.value.splice(index, 1);

const saveTechnicalAttributes = async () => {
  const invalid = technicalAttributeDrafts.value.find(
    (item) =>
      !item.name.trim() ||
      !item.dataType ||
      (item.dataType === "LIST" && !item.options?.trim()),
  );
  if (invalid) {
    toast.add({
      severity: "warn",
      summary: "Atributo incompleto",
      detail:
        invalid.dataType === "LIST" && !invalid.options?.trim()
          ? `Define los valores permitidos de ${invalid.name || "la lista"}.`
          : "Todos los atributos necesitan nombre y tipo.",
      life: 4000,
    });
    return;
  }
  try {
    const classId = technicalAttributesClassId.value!;
    const { data } = await axios.post(
      backendUrl(`/WebSaveProductTechnicalAttributes/${classId}`),
      technicalAttributeDrafts.value,
    );
    productTechnicalAttributes.value = [
      ...productTechnicalAttributes.value.filter(
        (item) => item.classId !== classId,
      ),
      ...data,
    ];
    const applicableIds = new Set(
      applicableTechnicalAttributes.value.map((item) => item.pkid),
    );
    product.value.technicalAttributeValues =
      product.value.technicalAttributeValues.filter((item) =>
        applicableIds.has(item.attributeId),
      );
    if (technicalClassMaintenanceVisible.value)
      await loadTechnicalClassMaintenance();
    technicalAttributesDialogVisible.value = false;
    toast.add({
      severity: "success",
      summary: "Atributos actualizados",
      life: 3000,
    });
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "No se pudieron guardar los atributos",
      detail: error?.response?.data || "Revisa la configuración.",
      life: 4500,
    });
  }
};

const openNewSalesTax = () => {
  salesTaxFormMode.value = "sale";

  salesTaxFormRef.value?.open(null);
};

const openNewPurchaseTax = () => {
  salesTaxFormMode.value = "purchase";

  salesTaxFormRef.value?.open(null);
};

const handleSalesTaxSaved = (tax: {
  pkid: number;
  description: string;
  value?: number;
}) => {
  salesTaxes.value.push({
    ...tax,
  });

  if (salesTaxFormMode.value === "sale") {
    product.value.saleTaxId = tax.pkid;
  } else if (salesTaxFormMode.value === "purchase") {
    product.value.purchaseTaxId = tax.pkid;
  }

  salesTaxFormMode.value = null;
};

const selectImage = () => {
  imageInput.value?.click();
};

const handleImageSelected = (event: Event) => {
  const input = event.target as HTMLInputElement;

  if (!input.files || input.files.length === 0) {
    return;
  }

  const file = input.files[0];

  // Comprobar que sea una imagen
  if (!file.type.startsWith("image/")) {
    toast.add({
      severity: "error",
      summary: "Imagen no válida",
      detail: "El archivo seleccionado no es una imagen.",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });

    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    product.value.image = reader.result as string;
  };

  reader.onerror = () => {
    toast.add({
      severity: "error",
      summary: "Error",
      detail: "No se pudo cargar la imagen.",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  };

  reader.readAsDataURL(file);
};
</script>

<style scoped>
/* El contenido de los diálogos corporativos no desplaza por sí mismo (global.css): lo hace este bloque. */
.pf-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding-right: 0.5rem;
}
.pf-identity {
  margin-bottom: 1rem;
}
.pf-title {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.pf-title b {
  font-size: 1.05rem;
}
.pf-identity-grid {
  display: grid;
  grid-template-columns: 132px minmax(0, 1fr);
  gap: 1.5rem;
}
.pf-tabs {
  min-height: 400px;
}
.pf-tabs :deep(.p-tab) {
  font-family: inherit;
}
.pf-tabs > :deep(.p-tabpanels) {
  padding: 1.25rem 0 0;
}
.pf-identity-grid :deep(.p-button-text .p-button-label) {
  white-space: nowrap;
}
.pf-technical {
  padding: 1.1rem 1.25rem 1.25rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
}
.pf-class {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.3rem 0.9rem;
  margin: 0 0 1rem;
  font-weight: 600;
}
.pf-class small {
  color: var(--p-text-muted-color);
  font-weight: 400;
}
.pf-next {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.serial-label-option {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 12px;
  max-width: 420px;
}
.serial-label-option small {
  color: #6b7280;
}
.sales-flow-card {
  border: 1px solid var(--primary-200);
  border-left: 4px solid var(--primary-color);
  border-radius: 10px;
  padding: 0.9rem 1rem;
  background: linear-gradient(135deg, var(--surface-0), var(--primary-50));
}
.sales-flow-header {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  color: var(--text-color-secondary);
  font-size: 0.82rem;
}
.sales-flow-header span {
  color: var(--p-primary-700);
  font-size: 0.95rem;
  font-weight: 700;
}
.sales-flow-header i {
  margin-right: 0.4rem;
}
.sales-flow-inherited {
  color: var(--text-color-secondary);
  font-size: 0.9rem;
}
.sales-flow-inherited i {
  color: var(--primary-color);
  margin-right: 0.4rem;
}
.sales-flow-inherited b {
  color: var(--text-color);
}
.supplier-section {
  margin-top: 1.25rem;
  border: 1px solid var(--surface-border);
  border-radius: 10px;
  overflow: hidden;
}
.supplier-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.85rem 1rem;
  background: var(--surface-50);
  border-bottom: 1px solid var(--surface-border);
}
.supplier-section__header b {
  display: block;
  color: var(--text-color);
}
.supplier-section__header b i {
  color: var(--primary-color);
  margin-right: 0.4rem;
}
.supplier-section__header small {
  display: block;
  margin-top: 0.2rem;
  color: var(--text-color-secondary);
}
.supplier-table {
  font-size: 0.88rem;
}
.supplier-empty {
  padding: 1rem;
  color: var(--text-color-secondary);
  text-align: center;
}
.supplier-notes {
  display: grid;
  grid-template-columns: minmax(150px, 0.45fr) minmax(360px, 1.55fr) auto;
  gap: 0.65rem;
  align-items: center;
  padding: 0.55rem 1rem;
  border-top: 1px dotted var(--surface-border);
  background: var(--surface-0);
}
.supplier-notes span {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text-color-secondary);
}
.supplier-notes-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.supplier-notes-dialog > span {
  font-weight: 700;
  color: var(--text-color);
}
.supplier-notes-dialog > small {
  align-self: flex-end;
  color: var(--text-color-secondary);
}
.technical-class-form {
  display: grid;
  gap: 1.1rem;
  padding-top: 0.35rem;
}
.technical-class-input-group {
  display: flex;
  width: 100%;
  min-width: 0;
}
.technical-class-select {
  flex: 1 1 auto;
  width: auto;
  min-width: 0;
}
.technical-class-select :deep(.p-select),
.technical-class-select :deep(.p-select-label) {
  min-width: 0;
}
.technical-class-select :deep(.p-select-label) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.technical-class-action {
  flex: 0 0 42px;
  width: 42px;
}
.technical-class-maintenance-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
}
.technical-class-maintenance-header b,
.technical-class-maintenance-header small {
  display: block;
}
.technical-class-maintenance-header small {
  margin-top: 0.2rem;
  color: var(--text-color-secondary);
}
.technical-class-tree-toolbar {
  display: flex;
  justify-content: flex-end;
  gap: 0.25rem;
  margin: -0.5rem 0 0.45rem;
}
.technical-class-tree-name {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
}
.technical-class-tree-name > i {
  color: #7d9900;
  font-size: 0.95rem;
}
.technical-class-tree-name > div {
  display: flex;
  min-width: 0;
  flex-direction: column;
}
.technical-class-tree-name span {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.technical-class-tree-name small {
  margin-top: 0.1rem;
  color: var(--text-color-secondary);
  font-size: 0.72rem;
}
.technical-class-tree :deep(.p-treetable-tbody > tr > td) {
  border-bottom: 1px dotted #d7d7d7;
}
.technical-class-tree :deep(.p-treetable-node-toggle-button) {
  color: #6f8700;
}
.technical-class-status {
  display: inline-flex;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
}
.technical-class-status.is-active {
  color: #166534;
  background: #dcfce7;
}
.technical-class-status.is-inactive {
  color: #991b1b;
  background: #fee2e2;
}
.technical-class-form small {
  color: var(--text-color-secondary);
  line-height: 1.45;
}
.technical-class-dialog-footer {
  width: 100%;
}
.technical-class-dialog-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem;
  padding-top: 0.75rem;
}
.technical-class-dialog-save {
  white-space: nowrap;
}
.technical-attribute-class-copy {
  display: grid;
  gap: 1.25rem;
  padding-top: 0.35rem;
}
.technical-attributes-dialog-footer {
  width: 100%;
}
.technical-attributes-dialog-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem;
  padding-top: 0.75rem;
}
.technical-attributes-dialog-save {
  white-space: nowrap;
}
.technical-copy-dialog {
  display: grid;
  gap: 1rem;
}
.technical-copy-label {
  display: block;
  margin-bottom: 0.35rem;
  font-weight: 600;
}
.technical-copy-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem 1.5rem;
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--surface-border);
  border-radius: 8px;
  background: var(--surface-50);
  color: var(--text-color-secondary);
}
.technical-copy-overwrite {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}
.technical-attributes-header,
.technical-attributes-editor-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
}
.technical-attributes-editor-intro {
  margin-bottom: 1rem;
}
.technical-attributes-actions {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.15rem;
  padding: 0.2rem 0.3rem;
  border: 1px solid var(--surface-border);
  border-radius: 9px;
  background: var(--surface-0);
  box-shadow: 0 1px 2px rgb(15 23 42 / 5%);
}
.technical-attributes-actions__divider {
  width: 1px;
  height: 22px;
  background: var(--surface-border);
}
.technical-attributes-editor-intro b,
.technical-attributes-editor-intro small {
  display: block;
}
.technical-attributes-editor-intro small {
  margin-top: 0.2rem;
  color: var(--text-color-secondary);
}
.technical-attributes-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(220px, 1fr));
  gap: 1.15rem;
  padding-top: 0.25rem;
}
.technical-attribute-field {
  min-width: 0;
}
.technical-attributes-empty {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  color: var(--text-color-secondary);
}
.technical-attributes-empty i {
  color: #2e69d1;
}
.technical-attributes-editor {
  font-size: 0.86rem;
}
.stock-traceability-panel {
  margin-top: 1rem;
  border-left: 4px solid var(--primary-color);
}
.manufacturing-panel__header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
}
.manufacturing-panel__header b,
.manufacturing-panel__header small {
  display: block;
}
.manufacturing-panel__header small {
  margin-top: 0.15rem;
  color: var(--text-color-secondary);
  font-weight: 400;
}
.manufacturing-panel__icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: var(--primary-color);
  background: var(--primary-100);
}
.manufacturing-nature-row {
  display: grid;
  grid-template-columns: minmax(260px, 420px) minmax(220px, 1fr);
  align-items: center;
  gap: 1rem;
  margin-bottom: 1rem;
}
.manufacturing-process-row :deep(.p-select) {
  min-height: 2.75rem;
}
.manufacturing-process-row :deep(.p-select-label) {
  display: flex;
  align-items: center;
  min-height: 1.5rem;
}
.process-option {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.manufacturing-process-row {
  display: grid;
  grid-template-columns: minmax(340px, 680px) minmax(240px, 1fr);
  align-items: center;
  gap: 1rem;
  margin: 0 0 1.25rem;
  padding: 1rem;
  border: 1px solid #dfe8c8;
  border-left: 4px solid var(--primary-color);
  border-radius: 10px;
  background: #fbfcf7;
}
.manufacturing-process-row > small {
  color: var(--text-color-secondary);
  line-height: 1.4;
}
.manufacturing-times-card {
  margin: 0 0 1.25rem;
  padding: 1rem;
  overflow: hidden;
  border: 1px solid #dfe8c8;
  border-radius: 12px;
  background: var(--surface-card);
}
.manufacturing-times-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}
.manufacturing-times-card__header b,
.manufacturing-times-card__header small {
  display: block;
}
.manufacturing-times-card__header small,
.manufacturing-times-note {
  margin-top: 0.2rem;
  color: var(--text-color-secondary);
}
.manufacturing-time-phase {
  display: grid;
  gap: 0.2rem;
}
.manufacturing-time-phase span {
  color: var(--text-color-secondary);
  font-size: 0.82rem;
}
.manufacturing-application-field {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}
.manufacturing-time-field.manufacturing-test-field { display: flex; align-items: center; margin-bottom: 0.4rem; }
.manufacturing-time-field {
  display: grid;
  gap: 0.35rem;
}
.manufacturing-time-field > div {
  display: flex;
  align-items: center;
  min-height: 28px;
}
.manufacturing-time-field .p-tag {
  font-size: 0.72rem;
}
.manufacturing-times-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem 1.5rem;
  justify-content: flex-end;
}
.manufacturing-times-note {
  display: block;
  line-height: 1.4;
  margin-top: 0.75rem;
}
.manufacturing-times-card .p-inline-message {
  margin-top: 0.75rem;
}
.manufacturing-material-card {
  display: grid;
  gap: 0.75rem;
  margin-top: 1rem;
  padding: 0.9rem;
  border: 1px solid #dfe8c8;
  border-radius: 10px;
  background: #fff;
}
.manufacturing-material-policy-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.85rem 1rem;
  border: 1px solid #dfe8c8;
  border-left: 4px solid var(--primary-color);
  border-radius: 10px;
  background: #fbfcf7;
}
.manufacturing-material-policy-card__copy b,
.manufacturing-material-policy-card__copy small {
  display: block;
}
.manufacturing-material-policy-card__copy small {
  max-width: 920px;
  margin-top: 0.2rem;
  color: var(--text-color-secondary);
  line-height: 1.4;
}
.manufacturing-material-card__header,
.manufacturing-material-card__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.manufacturing-material-card__header b,
.manufacturing-material-card__header small,
.manufacturing-material-component b,
.manufacturing-material-component span,
.manufacturing-material-component small {
  display: block;
}
.manufacturing-material-card__header small,
.manufacturing-material-component span,
.manufacturing-material-component small {
  margin-top: 0.15rem;
  color: var(--text-color-secondary);
}
.manufacturing-material-policy {
  min-width: 230px;
}
.manufacturing-material-consumption {
  display: grid;
  gap: 0.3rem;
}
.manufacturing-material-error {
  color: var(--red-600, #b42318);
  font-size: 0.75rem;
  line-height: 1.25;
}
.manufacturing-material-error i {
  margin-right: 0.25rem;
}
.manufacturing-material-component {
  min-width: 0;
}
.manufacturing-material-component span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.manufacturing-material-component small {
  font-size: 0.75rem;
}
.manufacturing-nature-row > small {
  color: var(--text-color-secondary);
  line-height: 1.4;
}
.manufacturing-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(220px, 1fr));
  gap: 1.1rem 1.5rem;
  align-items: center;
}
.manufacturing-options > label {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}
.manufacturing-hint {
  display: block;
  margin-top: 1rem;
  color: var(--text-color-secondary);
}
.manufacturing-hint i {
  margin-right: 0.35rem;
  color: var(--primary-color);
}
.bom-revision-card,
.bom-components-card {
  border: 1px solid var(--p-content-border-color);
  border-radius: 12px;
  background: var(--p-content-background);
}
.bom-revision-card {
  padding: 1.1rem 1.15rem 0.1rem;
  border-left: 4px solid var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 4%, var(--p-content-background));
}
.bom-components-card {
  margin-top: 1rem;
  padding: 0 1rem;
}
.bom-toolbar,
.bom-lines-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.bom-toolbar > div:first-child,
.bom-lines-header > div:first-child {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}
.bom-toolbar > div:first-child > span:last-child,
.bom-lines-header > div:first-child > span:last-child {
  display: grid;
  gap: 0.2rem;
}
.bom-section-icon {
  display: grid;
  width: 2.35rem;
  height: 2.35rem;
  flex: 0 0 2.35rem;
  place-items: center;
  border-radius: 10px;
  color: var(--p-primary-contrast-color);
  background: var(--p-primary-color);
}
.bom-toolbar small,
.bom-lines-header small {
  color: var(--p-text-muted-color);
}
.bom-toolbar__actions {
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 0.8rem;
}
.bom-toolbar__group {
  display: grid;
  gap: 0.35rem;
}
.bom-toolbar__group-label {
  color: var(--p-text-muted-color);
  font-size: 0.68rem;
  font-weight: 750;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.bom-toolbar__revision-controls {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}
.bom-toolbar__revision .p-select {
  min-width: 360px;
}
.bom-toolbar__tools {
  padding-left: 0.8rem;
  border-left: 1px solid var(--p-content-border-color);
}
.bom-header-grid {
  display: grid;
  grid-template-columns: 150px 180px 180px 180px;
  gap: 1rem;
  margin: 1.25rem 0;
}
.bom-description {
  grid-column: 1 / -1;
}
.bom-lines-header {
  margin: 1rem 0 0.75rem;
}
.bom-lines-table {
  margin-bottom: 1rem;
}
.bom-line-issue {
  display: block;
  margin-top: 0.35rem;
  color: var(--p-red-600, #dc2626);
  font-weight: 600;
}
.bom-line-issue .pi {
  margin-right: 0.35rem;
}
:deep(.bom-lines-table tr.bom-line-invalid > td) {
  background: color-mix(in srgb, var(--p-red-500, #ef4444) 8%, transparent);
}
.bom-branch-label {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-top: 0.35rem;
  color: var(--p-orange-700);
  font-weight: 600;
}
.bom-branch-label i {
  font-size: 0.8rem;
}
.bom-notes-dialog {
  display: grid;
  gap: 0.8rem;
}
.bom-notes-dialog__component {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.75rem 0.9rem;
  border-radius: 8px;
  font-weight: 600;
  color: var(--p-text-color);
  background: var(--p-surface-50);
}
.bom-notes-dialog__component i {
  color: var(--p-primary-color);
}
.bom-notes-dialog > small {
  justify-self: end;
  color: var(--p-text-muted-color);
}
.bom-copy-dialog {
  display: grid;
  gap: 1.25rem;
}
.bom-dialog-label {
  display: block;
  margin-bottom: 0.45rem;
  font-weight: 600;
}
.bom-copy-grid {
  display: grid;
  grid-template-columns: 180px 1fr;
  gap: 1rem;
}
.bom-dialog-footer {
  width: 100%;
  min-width: 0;
}
.bom-dialog-footer .kiwik-separator {
  width: 100%;
}
.bom-dialog-footer > div:last-child {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  margin-top: 0.8rem;
}
.bom-where-used-heading {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.85rem 1rem;
  margin-bottom: 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  background: var(--p-surface-50);
}
.bom-where-used-heading > i {
  color: var(--p-primary-color);
  font-size: 1.35rem;
}
.bom-where-used-heading span {
  display: grid;
  gap: 0.2rem;
}
.bom-where-used-heading small {
  color: var(--p-text-muted-color);
}
.bom-where-used-table {
  min-height: 260px;
}
.bom-actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 1rem;
  margin-top: 1rem;
  border-top: 1px solid var(--p-primary-color);
}
@media (max-width: 900px) {
  .pf-identity-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .supplier-section__header {
    align-items: flex-start;
    flex-direction: column;
  }
  .supplier-notes {
    grid-template-columns: 1fr;
  }
  .manufacturing-nature-row {
    grid-template-columns: 1fr;
  }
  .manufacturing-process-row {
    grid-template-columns: 1fr;
  }
  .manufacturing-material-policy-card,
  .manufacturing-material-card__header {
    align-items: stretch;
    flex-direction: column;
  }
  .manufacturing-material-policy {
    width: 100%;
  }
  .bom-toolbar,
  .bom-lines-header,
  .bom-toolbar__actions {
    align-items: stretch;
    flex-direction: column;
  }
  .bom-toolbar__revision-controls {
    align-items: stretch;
    flex-direction: column;
  }
  .bom-toolbar__revision .p-select {
    min-width: 0;
    width: 100%;
  }
  .bom-toolbar__tools {
    padding-top: 0.75rem;
    padding-left: 0;
    border-top: 1px solid var(--p-content-border-color);
    border-left: 0;
  }
  .bom-header-grid {
    grid-template-columns: 1fr;
  }
  .bom-copy-grid {
    grid-template-columns: 1fr;
  }
  .bom-description {
    grid-column: auto;
  }
  .manufacturing-options {
    grid-template-columns: 1fr;
  }
  .technical-attributes-grid {
    grid-template-columns: 1fr;
  }
  .technical-attributes-header,
  .technical-attributes-editor-intro {
    align-items: flex-start;
    flex-direction: column;
  }
  .technical-attributes-actions {
    align-self: stretch;
    justify-content: flex-end;
  }
}
</style>
