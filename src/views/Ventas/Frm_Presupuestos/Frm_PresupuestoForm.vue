<template>
  <Dialog
    v-model:visible="visible"
    modal
    maximizable
    :header="
      quote.pkid
        ? `${documentLabel} ${quote.code}`
        : openingExisting
          ? documentLabel
          : `Nuevo ${documentLabel.toLowerCase()}`
    "
    :style="{ width: '95vw', maxWidth: '95vw', height: '95dvh' }"
    class="kiwik-dialog"
    :class="{ 'kiwik-order-form': isOrder }"
    :aria-label="isOrder ? documentLabel : undefined"
    :closable="!loadingQuote"
    :dismissableMask="!loadingQuote"
    :pt="{ content: { class: 'overflow-y-auto overflow-x-hidden' } }"
  >
    <template v-if="isOrder" #header>
      <OrderHeader
        :title="
          quote.pkid
            ? `${documentLabel} ${quote.code}`
            : openingExisting
              ? documentLabel
              : 'Nuevo pedido de venta'
        "
        :state="
          quote.state === 'Para Aprobar / To Approved Sale'
            ? 'Borrador'
            : quote.state?.split(' / ')[0]
        "
        :locked="!isEditable"
        :loading="loadingQuote"
      />
    </template>
    <div
      :class="isOrder ? 'order-body' : 'quote-content flex flex-column gap-4'"
    >
      <div v-if="loadingQuote" class="quote-loading-overlay">
        <CorporateLoader
          :label="'Cargando ' + documentLabel.toLowerCase() + '…'"
        />
      </div>
      <Message
        v-if="!isOrder"
        severity="info"
        variant="simple"
        icon="pi pi-info-circle"
      >
        {{
          quote.pkid
            ? `Estado: ${quote.state}${quote.state === "Enviado / Sended" ? " · Al guardar cambios volverá a borrador y deberá reenviarse." : isEditable ? "" : ` · ${documentLabel} bloqueado, solo consulta.`}`
            : "Se creará como borrador."
        }}
      </Message>
      <Message
        v-else-if="quote.state === 'Enviado / Sended'"
        severity="info"
        variant="simple"
      >
        Al guardar cambios volverá a borrador y deberá reenviarse.
      </Message>
      <div
        v-if="isOrder && quote.pkid"
        class="order-progress"
        aria-label="Seguimiento operativo del pedido"
      >
        <template v-if="quote.state === 'Para Aprobar / To Approved Sale'"
          ><i class="pi pi-file-edit"></i
          ><span
            >Confirma el pedido cuando las líneas estén revisadas para iniciar
            el circuito de entrega o facturación.</span
          ></template
        >
        <template v-else>
          <div class="order-progress-title">
            <i class="pi pi-chart-bar"></i>
            <div>
              <b>Seguimiento operativo</b
              ><small>Estado real según las líneas del pedido</small>
            </div>
          </div>
          <div class="order-progress-items">
            <div class="order-progress-item delivery">
              <i class="pi pi-truck"></i>
              <div>
                <b>{{ orderProgress.deliveryLines }}</b
                ><span>Pendientes de albarán</span
                ><small
                  >{{ orderProgress.deliveryQuantity }} uds. por entregar</small
                >
              </div>
            </div>
            <div class="order-progress-item invoice">
              <i class="pi pi-receipt"></i>
              <div>
                <b>{{ orderProgress.invoiceLines }}</b
                ><span>Pendientes de facturación</span
                ><small>Según política de cada línea</small>
              </div>
            </div>
            <div class="order-progress-item complete">
              <i class="pi pi-check-circle"></i>
              <div>
                <b>{{ orderProgress.completedLines }}</b
                ><span>Líneas completadas</span
                ><small>Entrega y facturación resueltas</small>
              </div>
            </div>
          </div>
        </template>
      </div>

      <Panel :class="isOrder ? 'order-data' : 'general-data-panel'">
        <template #header="{ id }">
          <span v-if="isOrder" :id="id" class="order-section-title">
            <i class="pi pi-info-circle" aria-hidden="true"></i> Datos generales
          </span>
          <div v-else class="flex align-items-center gap-2">
            <div
              class="flex align-items-center justify-content-center bg-primary-100 border-circle panel-icon"
            >
              <i class="pi pi-info text-primary"></i>
            </div>
            <span class="font-bold">Datos Generales.</span>
          </div>
        </template>
        <div
          :class="
            isOrder ? 'order-fields order-sales-fields' : 'grid p-fluid mb-2'
          "
        >
          <div v-if="isOrder" class="order-party">
            <FloatLabel variant="on">
              <CustomerLookup
                v-if="isEditable"
                id="quote-customer"
                v-model="quote.entityId"
                :label="customerLabel"
                :disabled="pricing.busy.value"
                @selected="selectCustomer"
              />
              <InputText
                v-else
                id="quote-customer"
                :modelValue="customerLabel"
                disabled
                class="w-full"
              />
              <label for="quote-customer">Cliente</label>
            </FloatLabel>
            <InlineMessage v-if="errors.recipient" severity="error">
              {{ errors.recipient }}
            </InlineMessage>
          </div>
          <div v-else class="col-12 md:col-2">
            <FloatLabel variant="on"
              ><InputText
                id="quote-code"
                v-model="quote.code"
                disabled
                class="w-full"
              /><label for="quote-code">Código</label></FloatLabel
            >
          </div>
          <div :class="isOrder ? 'order-date' : 'col-12 md:col-2'">
            <FloatLabel variant="on"
              ><DatePicker
                id="quote-date"
                v-model="createDate"
                dateFormat="dd/mm/yy"
                showIcon
                :disabled="!isEditable || pricing.busy.value"
                class="w-full"
              /><label for="quote-date">Fecha</label></FloatLabel
            ><InlineMessage v-if="errors.createDate" severity="error">{{
              errors.createDate
            }}</InlineMessage>
          </div>
          <div :class="isOrder ? 'order-delivery' : 'col-12 md:col-2'">
            <FloatLabel variant="on"
              ><DatePicker
                id="quote-validity"
                v-model="validityDate"
                :minDate="createDate ?? undefined"
                dateFormat="dd/mm/yy"
                showIcon
                :disabled="!isEditable || pricing.busy.value"
                class="w-full"
              /><label for="quote-validity">{{
                isOrder ? "Entrega prevista" : "Válido hasta"
              }}</label></FloatLabel
            ><InlineMessage v-if="errors.validityDate" severity="error">{{
              errors.validityDate
            }}</InlineMessage>
          </div>
          <div v-if="!isOrder" class="col-12 md:col-6">
            <FloatLabel variant="on"
              ><CustomerLookup
                :disabled="pricing.busy.value"
                v-if="isEditable"
                id="quote-customer"
                v-model="quote.entityId"
                :label="customerLabel"
                @selected="selectCustomer"
              /><InputText
                v-else
                id="quote-customer"
                :modelValue="customerLabel"
                disabled
                class="w-full"
              /><label for="quote-customer">Cliente</label></FloatLabel
            ><InlineMessage v-if="errors.recipient" severity="error">{{
              errors.recipient
            }}</InlineMessage>
          </div>
          <div :class="isOrder ? 'order-rate' : 'col-12 md:col-3'">
            <FloatLabel variant="on"
              ><Select
                id="quote-rate"
                v-model="quote.salesTarifaId"
                :options="rates"
                optionLabel="description"
                optionValue="pkid"
                filter
                showClear
                :disabled="!isEditable || pricing.busy.value"
                class="w-full"
              /><label for="quote-rate">Tarifa</label></FloatLabel
            ><small class="currency-hint"
              ><i class="pi pi-dollar"></i> Moneda: {{ currencyLabel }}</small
            ><InlineMessage v-if="errors.salesTarifaId" severity="error">{{
              errors.salesTarifaId
            }}</InlineMessage>
          </div>
          <div :class="isOrder ? 'order-term' : 'col-12 md:col-3'">
            <FloatLabel variant="on"
              ><Select
                id="quote-term"
                v-model="quote.salesTermId"
                :options="terms"
                optionLabel="description"
                optionValue="pkid"
                filter
                showClear
                :disabled="!isEditable || pricing.busy.value"
                class="w-full"
              /><label for="quote-term">Forma de pago</label></FloatLabel
            ><InlineMessage v-if="errors.salesTermId" severity="error">{{
              errors.salesTermId
            }}</InlineMessage>
          </div>
          <div :class="isOrder ? 'order-fiscal' : 'col-12 md:col-3'">
            <FloatLabel variant="on"
              ><Select
                id="quote-fiscal-position"
                v-model="quote.retentionId"
                :options="fiscalPositions"
                optionLabel="description"
                optionValue="pkid"
                filter
                showClear
                :disabled="!isEditable || pricing.busy.value"
                class="w-full"
              /><label for="quote-fiscal-position"
                >Posición fiscal</label
              ></FloatLabel
            ><InlineMessage v-if="errors.retentionId" severity="error">{{
              errors.retentionId
            }}</InlineMessage>
          </div>
          <div :class="isOrder ? 'order-reference' : 'col-12 md:col-3'">
            <FloatLabel variant="on"
              ><InputText
                id="quote-reference"
                v-model="quote.reference"
                :disabled="!isEditable || pricing.busy.value"
                class="w-full"
              /><label for="quote-reference">Referencia</label></FloatLabel
            >
          </div>
          <div :class="isOrder ? 'order-contact' : 'col-12 md:col-12'">
            <FloatLabel variant="on"
              ><InputText
                id="quote-contact"
                v-model="quote.contact"
                :disabled="!isEditable || pricing.busy.value"
                class="w-full"
              /><label for="quote-contact"
                >Persona de contacto</label
              ></FloatLabel
            ><InlineMessage v-if="errors.recipient" severity="error">{{
              errors.recipient
            }}</InlineMessage>
          </div>
        </div>
      </Panel>

      <Panel v-if="!isOrder" class="follow-up-panel">
        <template #header>
          <div class="flex align-items-center gap-2">
            <div
              class="flex align-items-center justify-content-center bg-primary-100 border-circle panel-icon"
            >
              <i class="pi pi-calendar-clock text-primary"></i>
            </div>
            <div>
              <span class="font-bold">Próxima acción comercial</span
              ><small class="follow-up-subtitle"
                >Programa el siguiente contacto sin alterar la validez del
                presupuesto.</small
              >
            </div>
          </div>
        </template>
        <div class="grid p-fluid">
          <div class="col-12 md:col-3">
            <FloatLabel variant="on"
              ><DatePicker
                id="quote-next-action-date"
                v-model="nextActionDate"
                showTime
                hourFormat="24"
                dateFormat="dd/mm/yy"
                showIcon
                :disabled="!isEditable"
                class="w-full"
              /><label for="quote-next-action-date"
                >Fecha y hora</label
              ></FloatLabel
            >
          </div>
          <div class="col-12 md:col-3">
            <FloatLabel variant="on"
              ><Select
                id="quote-follow-up-user"
                v-model="quote.followUpUserId"
                :options="followUpUsers"
                optionLabel="description"
                optionValue="pkid"
                filter
                showClear
                :disabled="!isEditable"
                class="w-full"
              /><label for="quote-follow-up-user"
                >Responsable</label
              ></FloatLabel
            >
          </div>
          <div class="col-12 md:col-4">
            <FloatLabel variant="on"
              ><InputText
                id="quote-next-action"
                v-model="quote.nextAction"
                maxlength="500"
                :disabled="!isEditable"
                class="w-full"
              /><label for="quote-next-action"
                >Acción o nota de seguimiento</label
              ></FloatLabel
            >
          </div>
          <div class="col-12 md:col-2 follow-up-complete">
            <ToggleSwitch
              v-model="quote.followUpDone"
              :disabled="!isEditable"
              inputId="quote-follow-up-done"
            /><label for="quote-follow-up-done">Realizada</label>
          </div>
        </div>
      </Panel>

      <div v-if="!isOrder && isEditable">
        <div class="flex gap-2 align-items-center flex-wrap">
          <Button
            label="Aplicar tarifa"
            icon="pi pi-tags"
            text
            :disabled="pricing.busy.value"
            @click="pricing.request"
          /><small
            >La tarifa propone el precio neto. El descuento de línea es
            adicional.</small
          >
        </div>
        <Message v-if="pricing.error.value" severity="error">{{
          pricing.error.value
        }}</Message>
      </div>
      <Panel :class="isOrder ? 'order-products' : 'product-lines-panel'">
        <template #header="{ id }">
          <span v-if="isOrder" :id="id" class="order-section-title">
            <i class="pi pi-list" aria-hidden="true"></i> Líneas del pedido
          </span>
          <div v-else class="flex align-items-center gap-2">
            <div
              class="flex align-items-center justify-content-center bg-primary-100 border-circle panel-icon"
            >
              <i class="pi pi-list text-primary"></i>
            </div>
            <span class="font-bold">Líneas del {{ documentLabel }}.</span>
          </div>
        </template>
        <template #icons>
          <Button
            v-if="isOrder && isEditable"
            label="Aplicar tarifa"
            icon="pi pi-tags"
            text
            size="small"
            :disabled="pricing.busy.value"
            @click="pricing.request"
          />
          <Button
            label="Añadir línea"
            icon="pi pi-plus"
            size="small"
            :disabled="!canAddLine || !isEditable || pricing.busy.value"
            @click="addLine"
          />
        </template>
        <template v-if="isOrder && isEditable">
          <small class="order-price-hint">
            La tarifa propone el precio neto. El descuento de línea es
            adicional.
          </small>
          <Message v-if="pricing.error.value" severity="error">
            {{ pricing.error.value }}
          </Message>
        </template>
        <DataTable
          ref="quoteLinesTable"
          :value="quote.lines"
          size="small"
          scrollable
          :scrollHeight="isOrder ? 'clamp(14rem, 42dvh, 36rem)' : '300px'"
          stripedRows
          :class="isOrder ? 'order-lines' : 'quote-lines'"
          :tableStyle="{
            minWidth: isOrder ? (quote.pkid ? '1540px' : '1060px') : '955px',
          }"
        >
          <template v-if="isOrder" #empty>
            <div class="order-empty">
              {{
                isEditable
                  ? "Pulsa «Añadir línea» para seleccionar el primer producto."
                  : "Sin líneas."
              }}
            </div>
          </template>
          <Column header="Producto" style="min-width: 200px"
            ><template #body="{ data }"
              ><ProductLookup
                :disabled="pricing.busy.value"
                mode="sale"
                v-if="isEditable"
                v-model="data.productId"
                :label="data.productId ? productLabel(data.productId) : ''"
                @selected="selectProduct(data, $event)"
                @cleared="clearProduct(data)" /><InputText
                v-else
                :modelValue="productLabel(data.productId)"
                disabled
                class="w-full" /></template
          ></Column>
          <Column header="Descripción" style="min-width: 210px"
            ><template #body="{ data }"
              ><InputText
                v-model="data.nameProduct"
                :disabled="!isEditable || pricing.busy.value"
                class="w-full" /></template
          ></Column>
          <Column
            header="Cant."
            headerClass="compact-number-header"
            bodyClass="compact-number-cell"
            :style="
              isOrder
                ? { width: '102px', 'min-width': '102px' }
                : { width: '66px', 'min-width': '66px', 'max-width': '66px' }
            "
            ><template #body="{ data }"
              ><InputNumber
                v-model="data.quantity"
                @update:modelValue="pricing.quantityChanged(data, $event)"
                locale="de-DE"
                :min="0"
                :minFractionDigits="0"
                :maxFractionDigits="3"
                :disabled="!isEditable || pricing.busy.value"
                class="w-full" /></template
          ></Column>
          <Column
            v-if="isOrder && quote.pkid"
            headerClass="order-number"
            style="min-width: 70px"
            ><template #header
              ><span class="line-header delivery"
                ><i class="pi pi-truck"></i> Entregada</span
              ></template
            ><template #body="{ data }"
              ><span class="line-progress-value">{{
                formatQuantity(data.quantityDelivered)
              }}</span></template
            ></Column
          >
          <Column
            v-if="isOrder && quote.pkid"
            headerClass="order-number"
            style="min-width: 70px"
            ><template #header
              ><span class="line-header invoiced"
                ><i class="pi pi-receipt"></i> Facturada</span
              ></template
            ><template #body="{ data }"
              ><span class="line-progress-value">{{
                formatQuantity(data.quantityInvoiced)
              }}</span></template
            ></Column
          >
          <Column
            v-if="isOrder && quote.pkid"
            headerClass="order-number"
            style="min-width: 70px"
            ><template #header
              ><span class="line-header cancelled"
                ><i class="pi pi-times-circle"></i> Cancelada</span
              ></template
            ><template #body="{ data }"
              ><span class="line-progress-value">{{
                formatQuantity(data.quantityCanceled)
              }}</span></template
            ></Column
          >
          <Column
            v-if="isOrder && quote.pkid && hasLineFulfilment"
            style="min-width: 150px"
            ><template #header
              ><span class="line-header"
                ><i class="pi pi-cog"></i> Fabricación</span
              ></template
            ><template #body="{ data }"
              ><div
                v-if="data.fulfilment"
                class="line-fulfilment"
                :title="fulfilmentTitle(data.fulfilment)"
              >
                <Tag
                  v-if="Number(data.fulfilment.ready) > 0"
                  severity="success"
                  :value="`Listo ${formatQuantity(data.fulfilment.ready)}`"
                />
                <Tag
                  v-if="Number(data.fulfilment.curing) > 0"
                  severity="warn"
                  icon="pi pi-hourglass"
                  :title="data.fulfilment.curingLabel"
                  :value="`${data.fulfilment.curingLabel?.startsWith('Retenido') ? 'Retenido por certificados' : 'Pendiente de curado'} ${formatQuantity(data.fulfilment.curing)}`"
                />
                <Tag
                  v-if="Number(data.fulfilment.inProduction) > 0"
                  severity="info"
                  :value="`En fabricación ${formatQuantity(data.fulfilment.inProduction)}`"
                /></div></template
          ></Column>
          <Column
            v-if="isOrder && quote.pkid"
            header="Realizado sin cargo"
            style="width: 12rem"
          >
            <template #body="{ data }">
              <Button
                v-if="data.maintenanceQuantity"
                :label="
                  formatQuantity(data.maintenanceQuantity) + ' realizadas'
                "
                icon="pi pi-info-circle"
                size="small"
                outlined
                class="maintenance-details-button"
                :aria-label="
                  'Ver cierre sin facturación de ' + data.nameProduct
                "
                @click="maintenanceDetail = data"
              />
              <span v-else>—</span>
            </template>
          </Column>
          <Column
            v-if="isOrder && quote.pkid"
            headerClass="order-number"
            style="min-width: 74px"
            ><template #header
              ><span class="line-header pending"
                ><i class="pi pi-clock"></i> Pendiente</span
              ></template
            ><template #body="{ data }"
              ><span class="line-pending-value">{{
                formatQuantity(linePending(data))
              }}</span></template
            ></Column
          >
          <Column :header="isOrder ? 'Unidad' : 'UOM'" style="min-width: 95px"
            ><template #body="{ data }"
              ><Select
                v-if="isEditable"
                v-model="data.uomId"
                :options="compatibleUoms(data)"
                optionLabel="description"
                optionValue="pkid"
                :disabled="!data.productId || pricing.busy.value"
                class="w-full"
                @update:modelValue="selectUom(data, $event)" /><InputText
                v-else
                :modelValue="data.uomDescription"
                disabled
                class="w-full" /></template
          ></Column>
          <Column
            header="Precio"
            headerClass="compact-number-header"
            bodyClass="compact-number-cell"
            style="width: 160px; min-width: 160px"
            ><template #body="{ data }"
              ><div class="line-price">
                <InputNumber
                  :title="
                    data.pricingSource ||
                    'Precio guardado: origen no registrado'
                  "
                  v-model="data.priceUnit"
                  @input="markManualPrice(data, $event.value)"
                  mode="currency"
                  :currency="currencyCode"
                  locale="de-DE"
                  :useGrouping="true"
                  :min="0"
                  :disabled="!isEditable || pricing.busy.value"
                  class="w-full"
                /><span v-if="data.pricingPending" class="line-price-origin"
                  ><i class="pi pi-spin pi-spinner" aria-hidden="true" />
                  Calculando…</span
                ><span
                  v-else-if="data.pricingSource || data.pkid"
                  class="line-price-origin"
                  :class="{
                    'line-price-tariff':
                      data.pricingSource?.startsWith('Regla'),
                  }"
                  :title="
                    data.pricingSource || 'Origen del precio no registrado'
                  "
                  :aria-label="data.pricingSource || 'Precio guardado'"
                  ><i
                    :class="
                      data.pricingSource?.startsWith('Regla')
                        ? 'pi pi-tags'
                        : 'pi pi-info-circle'
                    "
                    aria-hidden="true"
                  />
                  {{
                    data.pricingSource?.startsWith("Regla")
                      ? "Tarifa aplicada"
                      : data.pricingSource === "Precio manual"
                        ? "Precio manual"
                        : data.pricingSource
                          ? "Precio base"
                          : "Precio guardado"
                  }}</span
                >
              </div></template
            ></Column
          >
          <Column
            header="Dto. %"
            headerClass="compact-number-header"
            bodyClass="compact-number-cell"
            :style="
              isOrder
                ? { width: '88px', 'min-width': '88px' }
                : { width: '64px', 'min-width': '64px', 'max-width': '64px' }
            "
            ><template #body="{ data }"
              ><InputNumber
                v-model="data.discountPercent"
                suffix=" %"
                :min="0"
                :max="100"
                :minFractionDigits="0"
                :maxFractionDigits="2"
                :disabled="!isEditable || pricing.busy.value"
                class="w-full" /></template
          ></Column>
          <Column
            header="IVA %"
            headerClass="compact-number-header"
            bodyClass="compact-number-cell"
            :style="
              isOrder
                ? { width: '88px', 'min-width': '88px' }
                : { width: '64px', 'min-width': '64px', 'max-width': '64px' }
            "
            ><template #body="{ data }"
              ><InputNumber
                v-model="data.tax"
                suffix=" %"
                :min="0"
                :max="100"
                :disabled="hasFiscalPosition || !isEditable"
                class="w-full" /></template
          ></Column>
          <Column
            header="Importe"
            headerClass="amount-column-header"
            bodyClass="amount-column-cell"
            style="min-width: 115px"
            ><template #body="{ data }"
              ><span class="line-amount font-semibold">{{
                formatCurrency(lineTotal(data))
              }}</span></template
            ></Column
          >
          <Column style="width: 50px"
            ><template #body="{ index }"
              ><Button
                icon="pi pi-trash"
                :aria-label="
                  isOrder ? 'Eliminar línea ' + (index + 1) : undefined
                "
                severity="danger"
                text
                rounded
                :disabled="!isEditable || pricing.busy.value"
                @click="quote.lines.splice(index, 1)" /></template
          ></Column>
        </DataTable>
        <div v-if="!isOrder" class="quote-summary mt-4">
          <div class="conditions-stack">
            <div class="conditions-card">
              <label for="quote-terms">Condiciones generales</label>
              <Textarea
                id="quote-terms"
                v-model="quote.terms"
                rows="7"
                :disabled="!isEditable || pricing.busy.value"
                style="width: 95%"
              />
            </div>
            <div class="conditions-card">
              <label for="quote-customer-terms"
                >Condiciones particulares del cliente</label
              >
              <Textarea
                id="quote-customer-terms"
                v-model="quote.customerTerms"
                rows="7"
                :disabled="!isEditable || pricing.busy.value"
                style="width: 95%"
              />
            </div>
          </div>

          <div class="totals-card">
            <div v-if="totals.discount" class="total-row discount-row">
              <span><i class="pi pi-tag"></i> Descuento</span
              ><b>- {{ formatCurrency(totals.discount) }}</b>
            </div>
            <div class="total-row">
              <span><i class="pi pi-wallet"></i> Base imponible</span
              ><b>{{ formatCurrency(totals.net) }}</b>
            </div>
            <div class="total-row">
              <span><i class="pi pi-percentage"></i> IVA</span
              ><b>{{ formatCurrency(totals.tax) }}</b>
            </div>
            <div v-if="totals.retention" class="total-row retention-row">
              <span><i class="pi pi-minus-circle"></i> Retención</span
              ><b style="color: #b1d70e"
                >- {{ formatCurrency(totals.retention) }}</b
              >
            </div>
            <div
              class="total-divider"
              style="height: 2px; background: #b1d70e; opacity: 0.65"
            ></div>
            <div class="total-row grand-total">
              <span><i class="pi pi-calculator"></i> Total</span
              ><b>{{ formatCurrency(totals.total) }}</b>
            </div>
          </div>
        </div>
      </Panel>
      <OrderSummary
        v-if="isOrder"
        :net="formatCurrency(totals.net)"
        :tax="formatCurrency(totals.tax)"
        :total="formatCurrency(totals.total)"
        :discount="
          totals.discount ? '- ' + formatCurrency(totals.discount) : undefined
        "
        :retention="
          totals.retention ? '- ' + formatCurrency(totals.retention) : undefined
        "
      >
        <OrderCondition
          label="Condiciones generales"
          :filled="!!quote.terms?.trim()"
        >
          <Textarea
            id="quote-terms"
            v-model="quote.terms"
            aria-label="Condiciones generales"
            rows="4"
            :disabled="!isEditable || pricing.busy.value"
          />
        </OrderCondition>
        <OrderCondition
          label="Condiciones particulares del cliente"
          :filled="!!quote.customerTerms?.trim()"
        >
          <Textarea
            id="quote-customer-terms"
            v-model="quote.customerTerms"
            aria-label="Condiciones particulares del cliente"
            rows="4"
            :disabled="!isEditable || pricing.busy.value"
          />
        </OrderCondition>
      </OrderSummary>
    </div>
    <template #footer>
      <OrderFooter
        v-if="isOrder"
        :count="quote.lines.length"
        :total="formatCurrency(totals.total)"
        :loading="loadingQuote"
      >
        <Button
          label="Cancelar"
          severity="secondary"
          text
          :disabled="loadingQuote || saving"
          @click="visible = false"
        />
        <Button
          label="Guardar pedido"
          icon="pi pi-save"
          :loading="saving"
          :disabled="
            loadingQuote || saving || !isEditable || pricing.invalid.value
          "
          @click="save"
        />
      </OrderFooter>
      <div v-else class="quote-footer">
        <div class="kiwik-separator quote-footer-separator"></div>
        <div class="quote-footer-actions">
          <Button
            label="Cancelar"
            severity="secondary"
            text
            :disabled="loadingQuote || saving"
            @click="visible = false"
          /><Button
            label="Guardar borrador"
            icon="pi pi-save"
            :loading="saving"
            :disabled="
              loadingQuote || saving || !isEditable || pricing.invalid.value
            "
            @click="save"
          />
        </div>
      </div>
    </template>
  </Dialog>
  <Dialog
    :visible="!!maintenanceDetail"
    modal
    header="Detalle del servicio realizado sin cargo"
    class="kiwik-dialog"
    :style="{ width: 'min(560px, 95vw)' }"
    @update:visible="maintenanceDetail = null"
  >
    <dl v-if="maintenanceDetail" class="maintenance-details">
      <dt>Servicio</dt>
      <dd>
        {{ maintenanceDetail.nameProduct || maintenanceDetail.productCode || '—' }}
      </dd>
      <dt>Cantidad realizada</dt>
      <dd>
        {{ formatQuantity(maintenanceDetail.maintenanceQuantity) }} {{ maintenanceDetail.uomDescription }}
      </dd>
      <dt>Fecha de realización</dt>
      <dd>
        {{ maintenanceDetail.maintenancePerformedAt ? new Date(maintenanceDetail.maintenancePerformedAt).toLocaleDateString('es-ES') : '—' }}
      </dd>
      <dt>Registrado por</dt>
      <dd>
        {{ maintenanceDetail.maintenanceUser || '—' }}
      </dd>
      <dt>Motivo del cierre sin facturación</dt>
      <dd>
        {{ maintenanceDetail.maintenanceReason || '—' }}
      </dd>
    </dl>
    <template #footer>
      <div class="maintenance-details-footer">
        <div class="kiwik-separator" />
        <Button label="Cerrar" @click="maintenanceDetail = null" />
      </div>
    </template>
  </Dialog>
  <Dialog
    v-model:visible="dateWarning.visible"
    modal
    header="Fabricación ya trabaja en este pedido"
    :style="{ width: 'min(34rem, 95vw)' }"
    :draggable="false"
    class="kiwik-dialog"
  >
    <p class="date-warning-text">
      Vas a cambiar la fecha de entrega y este pedido tiene
      {{ dateWarning.orders.length === 1 ? "una orden de fabricación" : dateWarning.orders.length + " órdenes de fabricación" }}
      sin terminar. Su fecha objetivo <b>no cambia sola</b>; al guardar se avisará a Fabricación.
    </p>
    <ul class="date-warning-list">
      <li v-for="o in dateWarning.orders" :key="o.code">
        <i class="pi pi-cog" aria-hidden="true"></i><b>{{ o.code }}</b>
        <span>{{ o.status === "DRAFT" ? "Borrador" : "Confirmada" }}<template v-if="o.targetDate"> · objetivo {{ o.targetDate.slice(8, 10) + "/" + o.targetDate.slice(5, 7) + "/" + o.targetDate.slice(0, 4) }}</template></span>
      </li>
    </ul>
    <template #footer>
      <div class="maintenance-details-footer">
        <div class="kiwik-separator" />
        <Button label="Volver" text severity="secondary" @click="dateWarning.visible = false" />
        <Button label="Guardar y avisar" icon="pi pi-save" @click="confirmDateChange" />
      </div>
    </template>
  </Dialog>
  <PriceRecalculationDialog
    :visible="pricing.confirmVisible.value"
    :busy="pricing.batchBusy.value"
    :canKeep="pricing.canKeep.value"
    :error="pricing.error.value"
    @cancel="pricing.cancel"
    @keep="pricing.keep"
    @recalculate="pricing.recalculate"
  />
</template>

<script setup lang="ts">
import { HelperDates, parseCalendarDate } from "@/libs/HelperDates";
import { backendUrl } from "@/services/backendUrl";
import { computed, nextTick, reactive, ref, watch } from "vue";
import axios from "axios";
import Tag from "primevue/tag";
import OrderHeader from "@/components/shared/orders/OrderHeader.vue";
import OrderFooter from "@/components/shared/orders/OrderFooter.vue";
import OrderCondition from "@/components/shared/orders/OrderCondition.vue";
import OrderSummary from "@/components/shared/orders/OrderSummary.vue";
import { focusLastOrderLine } from "@/components/shared/orders/focusLastOrderLine";
import "@/components/shared/orders/orderForm.css";
import PriceRecalculationDialog from "@/components/shared/PriceRecalculationDialog.vue";
import { useSalesPricing } from "@/services/salesPricing";

import Button from "primevue/button";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InlineMessage from "primevue/inlinemessage";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Panel from "primevue/panel";
import CorporateLoader from "@/components/shared/CorporateLoader.vue";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { useToast } from "primevue/usetoast";
import { useCompanyStore } from "@/stores/companyStore";
import { useAuthStore } from "@/stores/authStore";
import ProductLookup from "@/components/shared/ProductLookup.vue";
import CustomerLookup from "@/components/shared/CustomerLookup.vue";
import type { SalesQuoteDTO, SalesQuoteLineDTO } from "@/models/SalesQuoteDTO";

const props = withDefaults(
  defineProps<{ documentType?: "quote" | "order" }>(),
  { documentType: "quote" },
);
const maintenanceDetail = ref<SalesQuoteLineDTO | null>(null);
const isOrder = computed(() => props.documentType === "order");
const securityStore = useSecurityStore();
const canEditDoc = computed(() =>
  isOrder.value
    ? securityStore.hasPermission(PERM.ORDER_EDIT)
    : securityStore.hasPermission(PERM.QUOTE_EDIT),
);
const documentLabel = computed(() =>
  isOrder.value ? "Pedido de venta" : "Presupuesto",
);
const detailEndpoint = computed(() =>
  isOrder.value ? "WebGetSalesOrder" : "WebGetSalesQuote",
);
const saveEndpoint = computed(() =>
  isOrder.value ? "WebSaveSalesOrder" : "WebSaveSalesQuote",
);

const visible = ref(false);
const saving = ref(false);
const loadingQuote = ref(false);
// Se está abriendo uno que ya existe: si no carga, se cierra; nunca se queda como si fuera nuevo.
const openingExisting = ref(false);
const toast = useToast();
const companyStore = useCompanyStore();
const authStore = useAuthStore();
const quoteLinesTable = ref<any>();
const customers = ref<any[]>([]);
const products = ref<any[]>([]);
const rates = ref<any[]>([]);
const terms = ref<any[]>([]);
const fiscalPositions = ref<any[]>([]);
const uoms = ref<any[]>([]);
const followUpUsers = ref<any[]>([]);
const createQuote = (): SalesQuoteDTO => ({
  pkid: null,
  type: isOrder.value ? "S" : "P",
  code: "",
  state: isOrder.value
    ? "Para Aprobar / To Approved Sale"
    : "Para Aprobar / To Approved Estimation",
  createDate: new Date().toISOString(),
  validityDate: null,
  entityId: null,
  salesTermId: null,
  salesTarifaId: null,
  shippingAddressId: null,
  billingAddressId: null,
  retentionId: null,
  reference: "",
  contact: "",
  terms: "",
  customerTerms: "",
  notes: "",
  nextActionDate: null,
  nextAction: "",
  followUpUserId: null,
  followUpDone: false,
  lines: [],
});
const quote = ref<SalesQuoteDTO>(createQuote());
const stateEditable = computed(() =>
  isOrder.value
    ? !quote.value.pkid ||
      (!quote.value.locked &&
        ![
          "Completado / Completed",
          "Cancelado / Canceled",
          "Realizado / Done",
        ].includes(quote.value.state))
    : !quote.value.pkid ||
      ["Para Aprobar / To Approved Estimation", "Enviado / Sended"].includes(
        quote.value.state,
      ),
);
const isEditable = computed(() => stateEditable.value && canEditDoc.value);
const pricing = useSalesPricing({
  lines: () => quote.value.lines,
  tarifa: computed({
    get: () => quote.value.salesTarifaId,
    set: (v) => {
      quote.value.salesTarifaId = v;
    },
  }),
  enabled: () =>
    visible.value && !loadingQuote.value && !saving.value && isEditable.value,
  currency: (id) => rates.value.find((r) => r.pkid === id)?.currencyCode,
});
const errors = ref({
  createDate: "",
  validityDate: "",
  recipient: "",
  salesTarifaId: "",
  salesTermId: "",
  retentionId: "",
  lines: "",
});
const canAddLine = computed(() => {
  const lastLine = quote.value.lines[quote.value.lines.length - 1];
  return (
    !lastLine ||
    Boolean(
      lastLine.productId && lastLine.nameProduct?.trim() && lastLine.uomId,
    )
  );
});
const toPickerDate = (value: string | null): Date | null => {
  if (!value) return null;
  const calendar = parseCalendarDate(value);
  if (calendar) return calendar;
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return parsed;

  const european =
    /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/.exec(value);
  if (european) {
    return new Date(
      Number(european[3]),
      Number(european[2]) - 1,
      Number(european[1]),
      Number(european[4] ?? 0),
      Number(european[5] ?? 0),
      Number(european[6] ?? 0),
    );
  }
  const sql = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/.exec(
    value,
  );
  if (sql) {
    return new Date(
      Number(sql[1]),
      Number(sql[2]) - 1,
      Number(sql[3]),
      Number(sql[4] ?? 0),
      Number(sql[5] ?? 0),
      Number(sql[6] ?? 0),
    );
  }
  const localized = value
    .replace(/\u00a0/g, " ")
    .match(
      /^([a-záéíóú]+)\.?\s+(\d{1,2}),\s+(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s+([ap])\.\s*m\.$/i,
    );
  if (!localized) return null;
  const months: Record<string, number> = {
    ene: 0,
    feb: 1,
    mar: 2,
    abr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    ago: 7,
    sept: 8,
    oct: 9,
    nov: 10,
    dic: 11,
  };
  const month = months[localized[1].toLowerCase()];
  if (month === undefined) return null;
  let hour = Number(localized[4]);
  if (localized[7].toLowerCase() === "p" && hour < 12) hour += 12;
  if (localized[7].toLowerCase() === "a" && hour === 12) hour = 0;
  return new Date(
    Number(localized[3]),
    month,
    Number(localized[2]),
    hour,
    Number(localized[5]),
    Number(localized[6]),
  );
};
const createDate = ref<Date | null>(new Date());
const validityDate = ref<Date | null>(null);
const nextActionDate = ref<Date | null>(null);
const addLine = async () => {
  quote.value.lines.push({
    pkid: null,
    productId: null,
    nameProduct: "",
    uomId: null,
    uomDescription: "",
    uomFactor: 1,
    basePriceUnit: 0,
    quantity: 1,
    priceUnit: 0,
    tax: 0,
    productTax: 0,
    discountPercent: 0,
    incrementPercent: 0,
  });
  if (isOrder.value) return focusLastOrderLine(quoteLinesTable.value?.$el);
  await nextTick();
  requestAnimationFrame(() => {
    const containers = quoteLinesTable.value?.$el?.querySelectorAll(
      ".p-datatable-table-container, .p-datatable-wrapper, .p-datatable-scrollable-body",
    ) as NodeListOf<HTMLElement> | undefined;
    containers?.forEach((container) => {
      container.scrollTop = container.scrollHeight;
    });
  });
};
const clearProduct = (line: SalesQuoteLineDTO) => {
  pricing.clear(line);
  line.nameProduct = "";
  line.uomId = null;
  line.uomDescription = "";
  line.uomFactor = 1;
  line.basePriceUnit = 0;
  line.priceUnit = 0;
  line.productTax = 0;
  line.tax = 0;
};
const customerLabel = computed(() => {
  const customer = customers.value.find(
    (item) => item.pkid === quote.value.entityId,
  );
  return customer
    ? `${customer.code ? `${customer.code} — ` : ""}${customer.name}`
    : "";
});
const selectCustomer = (customer: any) => {
  if (!customer) return;
  const index = customers.value.findIndex(
    (item) => item.pkid === customer.pkid,
  );
  if (index < 0) customers.value.push(customer);
  else customers.value[index] = customer;
  quote.value.salesTermId = customer.salesTermId ?? null;
  quote.value.salesTarifaId =
    customer.salesTarifaId ?? quote.value.salesTarifaId;
  quote.value.retentionId = customer.retentionId ?? null;
  quote.value.customerTerms = customer.customerTerms ?? "";
  applyFiscalPosition();
};
const compatibleUoms = (line: SalesQuoteLineDTO) => {
  const product = products.value.find((item) => item.pkid === line.productId);
  return product?.uomCategoryId == null
    ? uoms.value
    : uoms.value.filter((uom) => uom.categoryId === product.uomCategoryId);
};
function markManualPrice(
  line: SalesQuoteLineDTO,
  value: string | number | undefined,
) {
  const price = Number(value);
  if (
    loadingQuote.value ||
    saving.value ||
    pricing.busy.value ||
    !Number.isFinite(price) ||
    price === Number(line.priceUnit)
  )
    return;
  line.basePriceUnit = price * (line.uomFactor || 1);
  line.pricingSource = "Precio manual";
}
const selectUom = (line: SalesQuoteLineDTO, uomId: number) => {
  const uom = uoms.value.find((item) => item.pkid === uomId);
  if (!uom) return;
  line.uomDescription = uom.description;
  line.uomFactor = Number(uom.factor ?? 1);
  line.priceUnit = roundMoney(
    Number(line.basePriceUnit ?? 0) / (line.uomFactor || 1),
  );
  if (pricing.isManaged(line) && line.pricingSource !== "Precio manual")
    void pricing.apply(line, false);
};
const selectProduct = (line: SalesQuoteLineDTO, product: any) => {
  if (!product) return;
  const index = products.value.findIndex((item) => item.pkid === product.pkid);
  if (index < 0) products.value.push(product);
  else products.value[index] = product;
  line.nameProduct = product.description || "";
  line.uomId = product.uomId ?? null;
  line.uomDescription = product.uomDescription ?? "";
  line.uomFactor = Number(product.uomFactor ?? 1);
  line.basePriceUnit = Number(product.salePrice ?? 0) * (line.uomFactor || 1);
  line.priceUnit = line.basePriceUnit / (line.uomFactor || 1);
  line.productTax = Number(product.taxValue ?? 0);
  line.tax = line.productTax;
  line.discountPercent = 0;
  applyFiscalPosition();
  void pricing.apply(line);
};
const productLabel = (productId: number | null) => {
  const product = products.value.find((item) => item.pkid === productId);
  return product?.code ?? "";
};
// Criterio contable: se redondean base e impuesto de cada línea antes de
// acumular la cabecera. Debe coincidir con el cálculo persistido en el API.
const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;
const lineNet = (line: SalesQuoteLineDTO) =>
  roundMoney(
    Number(line.quantity || 0) *
      Number(line.priceUnit || 0) *
      (1 - Number(line.discountPercent || 0) / 100) *
      (1 + Number(line.incrementPercent || 0) / 100),
  );
const lineTax = (line: SalesQuoteLineDTO) =>
  roundMoney((lineNet(line) * Number(line.tax || 0)) / 100);
const lineTotal = (line: SalesQuoteLineDTO) => lineNet(line) + lineTax(line);
const linePending = (line: SalesQuoteLineDTO) =>
  Math.max(
    0,
    Number(line.quantity ?? 0) -
      Number(line.quantityCanceled ?? 0) -
      Number(line.maintenanceQuantity ?? 0) -
      (line.requireDelivery
        ? Number(line.quantityDelivered ?? 0)
        : Number(line.quantityInvoiced ?? 0)),
  );
/** Fabricación: sólo las líneas vinculadas a una OF traen información; si ninguna la trae, la columna no se muestra. */
const hasLineFulfilment = computed(() =>
  quote.value.lines.some((line: any) => !!line.fulfilment),
);
const fulfilmentTitle = (f: any) =>
  (f.orders ?? []).map((o: any) => `${o.code} (${o.status})`).join(", ");
const formatQuantity = (value?: number | null) =>
  new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 }).format(
    Number(value) || 0,
  );
const fiscalPosition = computed(
  () =>
    fiscalPositions.value.find(
      (position) => position.pkid === quote.value.retentionId,
    ) ?? null,
);
const selectedRate = computed(
  () =>
    rates.value.find((rate) => rate.pkid === quote.value.salesTarifaId) ?? null,
);
const currencyCode = computed(
  () => selectedRate.value?.currencyCode || quote.value.currencyCode || "EUR",
);
const currencyLabel = computed(() => {
  const symbol =
    selectedRate.value?.currencySymbol || quote.value.currencySymbol || "€";
  const code = currencyCode.value;
  const description =
    selectedRate.value?.currencyDescription ||
    quote.value.currencyDescription ||
    "Euro";
  return `${symbol} · ${code} — ${description}`;
});
const hasFiscalPosition = computed(() => fiscalPosition.value !== null);
const fiscalMode = computed(() => {
  const id = fiscalPosition.value?.pkid;
  if ([1, 2, 3].includes(id)) return "retention";
  if (id === 4) return "no-tax";
  if ([6, 7, 8].includes(id)) return "fixed-tax";
  return "national";
});
const applyFiscalPosition = () => {
  quote.value.lines.forEach((line) => {
    if (fiscalMode.value === "no-tax") line.tax = 0;
    else if (fiscalMode.value === "fixed-tax")
      line.tax = Number(fiscalPosition.value?.value ?? 0);
    else line.tax = Number(line.productTax ?? line.tax ?? 0);
  });
};
const totals = computed(() => {
  const net = quote.value.lines.reduce((sum, line) => sum + lineNet(line), 0);
  const discount = quote.value.lines.reduce(
    (sum, line) =>
      sum +
      (Number(line.quantity || 0) *
        Number(line.priceUnit || 0) *
        Number(line.discountPercent || 0)) /
        100,
    0,
  );
  const tax = quote.value.lines.reduce((sum, line) => sum + lineTax(line), 0);
  const totalWithTax = net + tax;
  const retention =
    fiscalMode.value === "retention"
      ? roundMoney((net * Number(fiscalPosition.value?.value ?? 0)) / 100)
      : 0;
  return { net, discount, tax, retention, total: totalWithTax - retention };
});
const orderProgress = computed(() => {
  let deliveryLines = 0;
  let invoiceLines = 0;
  let completedLines = 0;
  let deliveryQuantity = 0;
  quote.value.lines.forEach((line) => {
    const quantity = Number(line.quantity ?? 0);
    const canceled = Number(line.quantityCanceled ?? 0);
    const delivered = Number(line.quantityDelivered ?? 0);
    const invoiced = Number(line.quantityInvoiced ?? 0);
    const requiresDelivery = Boolean(line.requireDelivery);
    const pendingDelivery = requiresDelivery
      ? Math.max(0, quantity - canceled - delivered)
      : 0;
    const pendingInvoice = Math.max(0, quantity - canceled - invoiced - Number(line.maintenanceQuantity ?? 0));
    if (pendingDelivery <= 0.0001 && pendingInvoice <= 0.0001) {
      completedLines++;
      return;
    }
    if (pendingDelivery > 0.0001) {
      deliveryLines++;
      deliveryQuantity += pendingDelivery;
    }
    if (pendingInvoice > 0.0001) invoiceLines++;
  });
  return {
    deliveryLines,
    invoiceLines,
    completedLines,
    deliveryQuantity:
      Math.round((deliveryQuantity + Number.EPSILON) * 1000) / 1000,
  };
});
watch(() => quote.value.retentionId, applyFiscalPosition);
// El formato es español (punto de miles y coma decimal). Intl con es-ES no
// agrupa importes de cuatro cifras (p. ej. 1200,00 €), por ello se fuerza
// el patrón de agrupación que se muestra en el resto de la aplicación.
const formatCurrency = (value: number) =>
  new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: currencyCode.value,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
const loadCatalogs = async () => {
  const { data } = await axios.get(backendUrl(`/WebLoadSalesQuoteCatalog`));
  rates.value = data.rates ?? [];
  terms.value = data.terms ?? [];
  fiscalPositions.value = [...(data.fiscalPositions ?? [])].sort(
    (left, right) =>
      String(left.description ?? "").localeCompare(
        String(right.description ?? ""),
        "es",
        { sensitivity: "base" },
      ),
  );
  uoms.value = data.uoms ?? [];
  followUpUsers.value = data.followUpUsers ?? [];
  return data;
};
const openFailed = (error?: any) => {
  const name = documentLabel.value.toLowerCase();
  toast.add({
    severity: "error",
    summary: openingExisting.value || !error ? `No se pudo abrir el ${name}` : `No se pudo preparar el ${name}`,
    detail:
      error?.response?.status === 403
        ? "No tienes permiso para consultar alguno de sus datos. Pide a un administrador que revise tus permisos."
        : typeof error?.response?.data === "string" && error.response.data
          ? error.response.data
          : "Inténtalo de nuevo.",
    life: 6000,
  });
};
/** `null` crea uno nuevo; cualquier otro valor tiene que ser un documento existente. */
const open = async (pkid: number | null) => {
  if (pkid !== null && !(Number(pkid) > 0)) {
    openFailed();
    return;
  }
  pricing.cancel();
  openingExisting.value = pkid !== null;
  quote.value = createQuote();
  createDate.value = new Date();
  validityDate.value = null;
  nextActionDate.value = null;
  loadingQuote.value = true;
  visible.value = true;
  try {
    const catalog = await loadCatalogs();
    if (pkid) {
      const { data } = await axios.get(
        backendUrl(`/${detailEndpoint.value}/${pkid}`),
      );
      if (!data?.pkid) throw new Error("Respuesta sin documento.");
      quote.value = {
        ...createQuote(),
        ...data,
        type: isOrder.value ? "S" : "P",
        lines: (data.lines ?? []).map((line: SalesQuoteLineDTO) => {
          const uom = uoms.value.find((item) => item.pkid === line.uomId);
          return {
            ...line,
            productTax: line.productTax ?? line.tax,
            uomDescription: line.uomDescription ?? uom?.description ?? "",
            uomFactor: Number(uom?.factor ?? 1),
            basePriceUnit:
              Number(line.priceUnit ?? 0) * Number(uom?.factor ?? 1),
          };
        }),
      };
      if (
        data.entityId &&
        data.entityName &&
        !customers.value.some((item) => item.pkid === data.entityId)
      )
        customers.value.push({ pkid: data.entityId, name: data.entityName });
      quote.value.lines.forEach((line) => {
        if (
          line.productId &&
          line.productCode &&
          !products.value.some((item) => item.pkid === line.productId)
        )
          products.value.push({ pkid: line.productId, code: line.productCode });
      });
      await nextTick();
      createDate.value = toPickerDate(data.createDate);
      validityDate.value = toPickerDate(data.validityDate);
      originalValidityDay.value = dayKey(validityDate.value);
      nextActionDate.value = toPickerDate(data.nextActionDate);
      applyFiscalPosition();
    } else {
      quote.value.terms = catalog.defaultTerms ?? "";
      quote.value.salesTarifaId = catalog.defaultTarifaId ?? null;
      quote.value.followUpUserId = authStore.user?.pkid ?? null;
    }
  } catch (error) {
    console.error(error);
    visible.value = false;
    openFailed(error);
  } finally {
    loadingQuote.value = false;
  }
};
const emit = defineEmits<{ saved: [] }>();
const validate = () => {
  errors.value = {
    createDate: "",
    validityDate: "",
    recipient: "",
    salesTarifaId: "",
    salesTermId: "",
    retentionId: "",
    lines: "",
  };
  if (!createDate.value) errors.value.createDate = "Obligatorio";
  if (!isOrder.value && !validityDate.value)
    errors.value.validityDate = "Obligatorio";
  if (!quote.value.entityId && !quote.value.contact?.trim())
    errors.value.recipient = "Indica un cliente o una persona de contacto.";
  if (!quote.value.salesTarifaId) errors.value.salesTarifaId = "Obligatorio";
  if (!quote.value.salesTermId) errors.value.salesTermId = "Obligatorio";
  if (!quote.value.retentionId) errors.value.retentionId = "Obligatorio";
  if (
    !quote.value.lines.length ||
    quote.value.lines.some(
      (line) =>
        !line.productId ||
        !line.nameProduct?.trim() ||
        !line.uomId ||
        Number(line.quantity) <= 0,
    )
  )
    errors.value.lines = "Añade al menos una línea completa.";
  if (errors.value.lines)
    toast.add({
      severity: "warn",
      summary: `Líneas del ${documentLabel.value.toLowerCase()}`,
      detail: errors.value.lines,
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  return !Object.values(errors.value).some(Boolean);
};
// Fecha de entrega de un pedido confirmado: si Fabricación ya tiene OF sin terminar, se avisa antes de guardar (y el Back no deja cambiarla si alguna está en curso).
const dayKey = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "");
const originalValidityDay = ref("");
const dateWarning = reactive<{ visible: boolean; orders: { code: string; status: string; targetDate: string | null }[] }>({ visible: false, orders: [] });
const save = async () => {
  if (saving.value || pricing.invalid.value || !validate()) return;
  const confirmedOrder = isOrder.value && !!quote.value.pkid && !String(quote.value.state ?? "").startsWith("Para Aprobar");
  if (confirmedOrder && dayKey(validityDate.value) !== originalValidityDay.value) {
    saving.value = true;
    try {
      const info = (await axios.get(backendUrl(`/WebGetSalesOrderManufacturingDates/${quote.value.pkid}`))).data as { orders: typeof dateWarning.orders; blockReason: string | null };
      if (info.blockReason) {
        toast.add({ severity: "warn", summary: "No se puede cambiar la fecha de entrega", detail: info.blockReason, life: 9000 });
        return;
      }
      if (info.orders?.length) {
        dateWarning.orders = info.orders;
        dateWarning.visible = true;
        return;
      }
    } catch {
      // Si no se puede consultar, se sigue: el Back vuelve a comprobarlo al guardar.
    } finally {
      saving.value = false;
    }
  }
  await persist();
};
const confirmDateChange = async () => {
  dateWarning.visible = false;
  await persist();
};
const persist = async () => {
  if (saving.value) return;
  saving.value = true;
  try {
    await axios.post(backendUrl(`/${saveEndpoint.value}`), {
      ...quote.value,
      createDate: createDate.value?.toISOString() ?? null,
      // La validez del presupuesto es un día, sin conversión a UTC.
      validityDate: isOrder.value
        ? (validityDate.value?.toISOString() ?? null)
        : HelperDates.formatDateObjectNoTime(validityDate.value),
      nextActionDate: isOrder.value
        ? null
        : (nextActionDate.value?.toISOString() ?? null),
      userId: authStore.user?.pkid ?? null,
    });
    toast.add({
      severity: "success",
      summary: "Guardado correctamente",
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
    visible.value = false;
    emit("saved");
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "Error",
      detail:
        error.response?.data ??
        `No se pudo guardar el ${documentLabel.value.toLowerCase()}.`,
      life: companyStore.companyInfo.toastDuration ?? 3000,
    });
  } finally {
    saving.value = false;
  }
};
defineExpose({ open });
</script>

<style scoped>
.line-price {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 0;
}
.line-price-origin {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.3rem;
  font-size: 0.78rem;
  line-height: 1.3;
  color: #707b8c;
  white-space: nowrap;
}
.line-price-tariff {
  color: #648506;
  font-weight: 600;
}
.line-price-origin i {
  font-size: 0.8rem;
}
.quote-lines :deep(.p-inputnumber),
.quote-lines :deep(.p-select) {
  min-width: 100%;
}
.quote-lines :deep(.p-datatable-thead > tr > th),
.quote-lines :deep(.p-datatable-tbody > tr > td) {
  padding-inline: 0.55rem;
}
.quote-lines :deep(.p-datatable-tbody > tr > td) {
  vertical-align: top;
}
.quote-lines :deep(.p-inputtext),
.quote-lines :deep(.p-select-label) {
  padding-inline: 0.55rem;
}
.quote-lines :deep(.compact-number-header),
.quote-lines :deep(.compact-number-cell) {
  padding-inline: 0.25rem;
  text-align: center;
}
.quote-lines :deep(.compact-number-header .p-datatable-column-header-content) {
  justify-content: center;
}
.quote-lines :deep(.compact-number-cell .p-inputnumber) {
  width: 100%;
  min-width: 0;
  max-width: 100%;
}
.quote-lines :deep(.compact-number-cell .p-inputnumber-input) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  padding-inline: 0.3rem;
  text-align: right;
}
.quote-lines :deep(.amount-column-header .p-datatable-column-header-content) {
  justify-content: flex-end;
}
.quote-lines :deep(.amount-column-cell) {
  text-align: right;
}
.line-amount {
  display: block;
  width: 100%;
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.quote-content {
  position: relative;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  height: calc(95dvh - 155px);
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}
.quote-content > * {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
}
.quote-content :deep(.p-panel),
.quote-content :deep(.p-panel-header),
.quote-content :deep(.p-panel-content) {
  box-sizing: border-box;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
}
.quote-content :deep(.p-panel-content) {
  overflow: hidden;
}
.general-data-panel :deep(.p-panel-content) {
  overflow: visible;
}
.general-data-panel :deep(.p-floatlabel) {
  display: block;
  padding-top: 0.35rem;
  overflow: visible;
}
.general-data-panel :deep(.p-datepicker) {
  width: 100%;
}
.general-data-panel :deep(.p-floatlabel > label) {
  z-index: 2;
  max-width: calc(100% - 1rem);
  padding: 0 0.3rem;
  line-height: 1.25;
  white-space: nowrap;
  background: var(--surface-0);
}
.follow-up-panel :deep(.p-panel-content) {
  overflow: visible;
}
.follow-up-subtitle {
  display: block;
  margin-top: 0.15rem;
  color: var(--text-color-secondary);
  font-weight: 400;
}
.follow-up-complete {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding-top: 0.6rem;
}
.follow-up-complete label {
  font-weight: 600;
  color: var(--text-color-secondary);
}
.quote-loading-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  background: rgba(255, 255, 255, 0.88);
  color: var(--p-primary-700);
  font-weight: 600;
}
.panel-icon {
  width: 32px;
  height: 32px;
}
.totals-card {
  padding: 1rem 1.25rem;
  border: 1px solid var(--primary-200);
  border-radius: 12px;
  background: linear-gradient(135deg, var(--surface-0), var(--primary-50));
  box-shadow: 0 5px 14px rgba(0, 0, 0, 0.06);
}
.quote-summary {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(180px, calc(17% - 0.5rem)) minmax(
      0,
      calc(83% - 0.5rem)
    );
  align-items: start;
  gap: 1rem;
}
.conditions-stack {
  order: 2;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  width: 100%;
  min-width: 0;
}
.conditions-card,
.totals-card {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}
.totals-card {
  order: 1;
}
.conditions-card {
  padding: 1rem 1.25rem;
  border: 1px solid var(--surface-200);
  border-radius: 12px;
  background: var(--surface-0);
  box-shadow: 0 5px 14px rgba(0, 0, 0, 0.05);
}
.conditions-card label {
  display: block;
  margin-bottom: 0.55rem;
  color: var(--text-color-secondary);
  font-size: 0.9rem;
  font-weight: 600;
}
.quote-footer {
  box-sizing: border-box;
  width: 100%;
}
.quote-footer-separator {
  width: 100%;
  min-height: 1px;
  margin: 0 0 0.75rem;
}
.quote-footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
.product-lines-panel {
  flex: 0 0 auto;
  align-self: stretch;
  box-sizing: border-box;
  width: 100% !important;
  min-width: 0;
  max-width: 100% !important;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.product-lines-panel :deep(.p-panel-content) {
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.quote-lines {
  width: 100% !important;
  min-width: 0;
  min-height: 300px;
  max-height: 300px;
  overflow: hidden;
}
.quote-lines :deep(.p-datatable-table-container),
.quote-lines :deep(.p-datatable-wrapper),
.quote-lines :deep(.p-datatable-scrollable-body) {
  width: 100% !important;
  max-width: 100% !important;
  height: 300px !important;
  min-height: 300px;
  max-height: 300px;
  overflow: auto !important;
}
@media (max-width: 900px) {
  .quote-content {
    height: auto;
    overflow-y: auto;
  }
  .product-lines-panel {
    min-height: 760px;
  }
  .quote-summary {
    grid-template-columns: 1fr;
  }
}
.total-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  font-size: 1rem;
  line-height: 1.75;
}
.total-row span {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}
.total-row i {
  color: var(--primary-color);
  font-size: 0.9rem;
}
.total-row span {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-color-secondary);
}
.total-row b {
  flex: 0 0 auto;
  white-space: nowrap;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.retention-row b {
  color: var(--p-primary-700) !important;
}
.total-divider {
  height: 0;
  margin: 0.6rem 0;
  border-top: 2px solid var(--primary-color);
  opacity: 0.45;
}
.discount-row b {
  color: var(--p-primary-700);
}
.grand-total {
  color: var(--p-primary-700);
  font-size: 1.25rem;
  font-weight: 700;
}
.grand-total span {
  color: var(--p-primary-700);
  font-weight: 700;
}
.grand-total b {
  font-size: 1.45rem;
}
.quote-content :deep(.p-inputtext:disabled),
.quote-content :deep(.p-inputnumber-input:disabled),
.quote-content :deep(textarea:disabled) {
  opacity: 1 !important;
  color: #4b5563 !important;
  background: #f8fafc !important;
  border-color: #e5e7eb !important;
  -webkit-text-fill-color: #4b5563;
}
.quote-content :deep(.p-select.p-disabled),
.quote-content :deep(.p-datepicker.p-disabled) {
  opacity: 1 !important;
  background: #f8fafc !important;
  border-color: #e5e7eb !important;
}
.quote-content :deep(.p-select.p-disabled .p-select-label),
.quote-content :deep(.p-select.p-disabled .p-select-dropdown),
.quote-content :deep(.p-datepicker.p-disabled input) {
  opacity: 1 !important;
  color: #4b5563 !important;
}
.currency-hint {
  display: block;
  margin-top: 0.35rem;
  color: var(--p-primary-700);
  font-size: 0.76rem;
  font-weight: 600;
}
.line-progress-value {
  box-sizing: border-box;
  display: inline-flex;
  width: 100%;
  min-width: 0;
  justify-content: flex-end;
  padding: 0.48rem 0.45rem;
  border-radius: 6px;
  background: #f8fafc;
  color: #6b7280;
  border: 1px solid #e5e7eb;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.line-pending-value {
  box-sizing: border-box;
  display: inline-flex;
  width: 100%;
  min-width: 0;
  justify-content: flex-end;
  padding: 0.48rem 0.45rem;
  border-radius: 6px;
  background: #eef6da;
  color: #5f810e;
  border: 1px solid #dceab9;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.line-header {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  white-space: nowrap;
}
.line-header.delivery i {
  color: #2875b6;
}
.line-header.invoiced i {
  color: #9253b5;
}
.line-header.cancelled i {
  color: #d13d3d;
}
.line-header.pending i {
  color: #65920e;
}
.currency-hint i {
  margin-right: 0.25rem;
}
.maintenance-details-button {
  white-space: nowrap;
}
.maintenance-details {
  margin: 0;
}
.maintenance-details dt {
  font-weight: 600;
  margin-top: 1rem;
}
.maintenance-details dt:first-child {
  margin-top: 0;
}
.maintenance-details dd {
  margin: .35rem 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.maintenance-details-footer {
  width: 100%;
  text-align: right;
}
.maintenance-details-footer .kiwik-separator {
  margin-bottom: 1rem;
}
.line-fulfilment { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.date-warning-text { margin: 0 0 .8rem; line-height: 1.5; color: #4a5568; }
.date-warning-list { margin: 0; padding: 0; list-style: none; display: grid; gap: .4rem; }
.date-warning-list li { display: flex; align-items: center; gap: .55rem; padding: .5rem .75rem; border: 1px solid #e3ecc4; border-radius: 9px; background: #f8fbee; }
.date-warning-list li i { color: #7d9e0b; }
.date-warning-list li span { margin-left: auto; color: #6b7686; font-size: .85rem; }
</style>
