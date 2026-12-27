<template>
  <div class="delivery-page">
    <header class="page-header">
      <div class="page-heading">
        <div class="page-icon"><i class="pi pi-shopping-cart"></i></div>
        <div><span class="breadcrumb">Compras / Operaciones</span><h1>Pedidos a proveedor</h1><p>Lo que pides al proveedor antes de que llegue el albarán. No mueve almacén.</p></div>
      </div>
      <nav class="header-actions"><Button type="button" label="Compras" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'Compras' })" /><Button type="button" label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Dashboard' })" /></nav>
    </header>

    <section class="list-card">
      <Toolbar class="list-toolbar">
        <template #start><div class="workspace-heading"><span>Listado de pedidos</span><small>Un pedido confirmado queda bloqueado. Solo se puede anular si no tiene recepciones.</small></div></template>
        <template #end><div class="toolbar-actions"><Button label="Seguimiento" icon="pi pi-truck" size="small" outlined severity="secondary" title="Qué has pedido, qué ha llegado y qué falta por llegar" @click="router.push({ name: 'SeguimientoCompras' })" /><Button v-if="securityStore.isApplicationModuleEnabled('MANUFACTURING')" label="Cuándo pedir" icon="pi pi-calendar-clock" size="small" outlined severity="secondary" title="Material que hay que pedir a proveedores según los pedidos aceptados y las OF" @click="timingVisible = true" /><Button v-if="canEdit" label="Nuevo pedido" icon="pi pi-plus" size="small" @click="openNew" /></div></template>
      </Toolbar>
      <Message v-if="tableLoadError" severity="error" :closable="false" class="table-error">No se pudo cargar el listado de pedidos. Comprueba que el backend esté reiniciado y la migración aplicada.</Message>
      <GenericDataTable ref="tableRef" class="delivery-table" dataKey="pkid" selectionMode="single" v-model:selection="selected" endpoint="WebGetPurchasesOrders" :params="{ state: selectedState || undefined }" :showPaginator="true" :filterable="true" :showActions="true" :requestConfig="portalConfig" @data-loaded="tableLoadError=false" @load-error="tableLoadError=true">
        <template #panelOptions><div class="delivery-filters"><Select v-model="selectedState" :options="states" optionLabel="label" optionValue="value" showClear placeholder="Estado: Todos" class="state-filter" /></div></template>
        <template #headerActions><Button icon="pi pi-refresh" text rounded title="Refrescar" @click="refresh" /></template>
        <Column field="code" sortField="code" header="Código" sortable style="width:15%"><template #body="{ data }"><span class="delivery-code"><span class="order-code" :class="{'draft-code':isDraft(data.state)}" :title="isDraft(data.state) ? 'Borrador: pendiente de confirmar' : data.code"><i v-if="isDraft(data.state)" class="pi pi-pencil"></i>{{ String(data.code || '').replace(/^DRAFT_/, '') }}</span><span v-if="data.attachmentCount" class="attachment-count" :title="`${data.attachmentCount} documento(s)`"><i class="pi pi-paperclip"></i>{{ data.attachmentCount }}</span></span></template></Column>
        <Column field="createDate" sortField="createDate" header="Fecha" sortable style="width:13%"><template #body="{ data }">{{ formatDate(data.createDate) }}</template></Column>
        <Column field="entityName" sortField="entityName" header="Proveedor" sortable style="width:17%" />
        <Column field="reference" sortField="reference" header="Referencia" sortable style="width:22%"><template #body="{ data }"><PurchaseReferenceCell :reference="data.reference" /></template></Column>
        <Column field="deliveryDate" sortField="deliveryDate" header="Entrega prevista" sortable style="width:12%"><template #body="{ data }">{{ formatDay(data.deliveryDate) }}</template></Column>
        <Column field="dateSend" sortField="dateSend" header="Enviado el" sortable style="width:9%"><template #body="{ data }"><span v-if="data.dateSend" class="order-sent" :title="`Último envío por correo al proveedor: ${formatDate(data.dateSend)}`"><i class="pi pi-envelope" aria-hidden="true"></i>{{ formatDate(data.dateSend) }}</span><span v-else>—</span></template></Column>
        <Column field="state" sortField="state" header="Estado" sortable style="width:10%"><template #body="{ data }"><Tag :value="stateLabel(data.state)" :severity="stateSeverity(data.state)" rounded /></template></Column>
        <Column header="Recepción" style="width:9%"><template #body="{ data }"><Tag v-if="data.state === ORDER_CONFIRMED" :value="receiptStateLabel(data.receiptProgress)" :severity="receiptStateSeverity(data.receiptProgress)" rounded /><span v-else>-</span></template></Column>
        <Column field="totalTotal" sortField="totalTotal" header="Total" sortable style="width:10%;text-align:right" bodyStyle="text-align:right"><template #body="{ data }">{{ currency(data.totalTotal) }}</template></Column>
        <Column header="" style="width:4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded @click="openMenu($event, data)" /></template></Column>
      </GenericDataTable>
      <Menu ref="rowMenu" :model="menuItems" popup />
      <DocumentEmailDialog ref="orderEmailRef" title="Enviar pedido al proveedor" partyLabel="el proveedor" contactsPath="/WebGetPurchasesOrderEmailContacts" sendPath="/WebSendPurchasesOrder" :requestConfig="portalConfig" emptyMessage="Este proveedor no tiene contactos activos con una dirección de correo válida." @sent="refresh()" />
    </section>

    <PurchaseOrderStatistics v-if="access.read" ref="statsRef" />
    <PurchaseOrderReceiptDialog ref="receiptRef" @generated="onDeliveryGenerated" />
    <SalesTraceabilityDialog ref="traceabilityRef" mode="purchases" />
    <CertificadosDocumento ref="certificatesRef" />
    <DlgCuandoPedir v-model:visible="timingVisible" @created="refresh" />

    <Dialog
      v-model:visible="dialogVisible"
      modal
      maximizable
      :aria-label="dialogTitle"
      :style="{ width: '95vw', maxWidth: '95vw', height: '95dvh' }"
      class="kiwik-dialog kiwik-order-form"
      :closable="!saving && !dialogLoading"
      :dismissableMask="!saving && !dialogLoading"
    >
      <template #header>
        <OrderHeader
          :title="dialogLoading ? 'Pedido a proveedor' : dialogTitle"
          :state="stateLabel(form.state)"
          :locked="!editable"
          :loading="dialogLoading"
        />
      </template>

      <div class="order-body">
        <div v-if="dialogLoading" class="loading">
          <i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Cargando pedido…
        </div>
        <template v-else>
          <div
            v-if="showReceived"
            class="order-progress"
            aria-label="Seguimiento de la recepción del pedido"
          >
            <div class="order-progress-title">
              <i class="pi pi-chart-bar" aria-hidden="true"></i>
              <div>
                <b>Seguimiento de la recepción</b>
                <small>Estado real según las líneas del pedido</small>
              </div>
            </div>
            <div class="order-progress-items">
              <div class="order-progress-item delivery">
                <i class="pi pi-truck" aria-hidden="true"></i>
                <div>
                  <b>{{ progress.pendingLines }}</b>
                  <span>Pendientes de recibir</span>
                  <small>{{ quantity(progress.pendingUnits) }} uds. por recibir</small>
                </div>
              </div>
              <div class="order-progress-item invoice">
                <i class="pi pi-inbox" aria-hidden="true"></i>
                <div>
                  <b>{{ quantity(progress.receivedUnits) }}</b>
                  <span>Unidades recibidas</span>
                  <small>de {{ quantity(progress.orderedUnits) }} pedidas</small>
                </div>
              </div>
              <div class="order-progress-item complete">
                <i class="pi pi-check-circle" aria-hidden="true"></i>
                <div>
                  <b>{{ progress.completedLines }}</b>
                  <span>Líneas completadas</span>
                  <small>Recepción resuelta</small>
                </div>
              </div>
            </div>
          </div>
          <div v-else-if="form.pkid" class="order-progress">
            <i class="pi pi-file-edit" aria-hidden="true"></i>
            <span>
              <strong v-if="!editable">No tienes permiso para editar este pedido.</strong>
              <template v-else>Revisa las líneas antes de confirmar.</template>
              Confirmar no genera movimientos de almacén.
            </span>
          </div>

          <Panel class="order-data">
            <template #header="{ id }">
              <span :id="id" class="order-section-title">
                <i class="pi pi-info-circle" aria-hidden="true"></i> Datos generales
              </span>
            </template>
            <div class="order-fields">
              <div class="order-party">
                <FloatLabel variant="on">
                  <SupplierLookup
                    v-if="editable"
                    id="po-supplier"
                    v-model="form.entityId"
                    :label="supplierLabel"
                    @selected="selectSupplier"
                    @cleared="form.entityId = null"
                  />
                  <InputText v-else id="po-supplier" :modelValue="supplierLabel" disabled class="w-full" />
                  <label for="po-supplier">Proveedor</label>
                </FloatLabel>
              </div>
              <div class="order-date">
                <FloatLabel variant="on">
                  <DatePicker
                    inputId="po-date"
                    v-model="form.date"
                    dateFormat="dd/mm/yy"
                    showIcon
                    :disabled="!editable"
                    class="w-full"
                  />
                  <label for="po-date">Fecha</label>
                </FloatLabel>
              </div>
              <div class="order-delivery">
                <FloatLabel variant="on">
                  <DatePicker
                    inputId="po-delivery"
                    :modelValue="form.deliveryDate"
                    @update:modelValue="onDeliveryDateChange"
                    :minDate="form.date ?? undefined"
                    dateFormat="dd/mm/yy"
                    showIcon
                    showButtonBar
                    :disabled="!editable"
                    class="w-full"
                  />
                  <label for="po-delivery">Entrega prevista</label>
                </FloatLabel>
                <small v-if="leadHint && editable" class="currency-hint">
                  <i class="pi pi-clock" aria-hidden="true"></i> {{ leadHint }}
                </small>
              </div>
              <div class="order-rate">
                <FloatLabel variant="on">
                  <Select
                    inputId="po-rate"
                    v-model="form.salesTarifaId"
                    :options="rates"
                    optionLabel="description"
                    optionValue="pkid"
                    filter
                    :disabled="!editable"
                    class="w-full"
                  />
                  <label for="po-rate">Tarifa</label>
                </FloatLabel>
              </div>
              <div class="order-term">
                <FloatLabel variant="on">
                  <Select
                    inputId="po-term"
                    v-model="form.termId"
                    :options="terms"
                    optionLabel="description"
                    optionValue="pkid"
                    filter
                    showClear
                    :disabled="!editable"
                    class="w-full"
                  />
                  <label for="po-term">Forma de pago</label>
                </FloatLabel>
              </div>
              <div class="order-reference">
                <FloatLabel variant="on">
                  <InputText
                    id="po-reference"
                    v-model="form.reference"
                    maxlength="145"
                    :disabled="!editable"
                    class="w-full"
                  />
                  <label for="po-reference">Referencia</label>
                </FloatLabel>
              </div>
            </div>
          </Panel>

          <Panel class="order-products">
            <template #header="{ id }">
              <span :id="id" class="order-section-title">
                <i class="pi pi-list" aria-hidden="true"></i> Líneas del pedido
              </span>
            </template>
            <template #icons>
              <Button
                label="Añadir línea"
                icon="pi pi-plus"
                size="small"
                :disabled="!editable"
                @click="addLine"
              />
            </template>
            <DataTable
              ref="orderLinesTable"
              :value="form.lines"
              size="small"
              scrollable
              scrollHeight="clamp(14rem, 42dvh, 36rem)"
              stripedRows
              class="order-lines"
              :tableStyle="{ minWidth: showReceived ? '1200px' : '1100px' }"
            >
              <Column header="Producto" style="min-width: 220px">
                <template #body="{ data }">
                  <PurchaseOrderProductLookup
                    v-if="editable"
                    v-model="data.productId"
                    :label="data.productLabel"
                    :supplierId="form.entityId"
                    @selected="selectProduct(data, $event)"
                    @cleared="clearProduct(data)"
                  />
                  <InputText v-else :modelValue="data.productLabel" disabled class="w-full" />
                  <small v-if="supplierIssueOf(data)" class="line-error">{{ supplierIssueOf(data) }}</small>
                  <small v-for="warning in warningsOf(data)" :key="warning" class="line-warning">
                    <i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ warning }}
                  </small>
                </template>
              </Column>
              <Column header="Ref. proveedor" style="min-width: 116px">
                <template #body="{ data }">
                  <span class="supplier-reference">{{ data.supplierInfo?.supplierReference || '—' }}</span>
                </template>
              </Column>
              <Column header="Descripción" style="min-width: 185px">
                <template #body="{ data }">
                  <InputText v-model="data.description" maxlength="165" :disabled="!editable" class="w-full" />
                </template>
              </Column>
              <Column
                header="Cant."
                headerClass="order-number"
                bodyClass="order-number"
                style="width: 102px; min-width: 102px"
              >
                <template #body="{ data }">
                  <InputNumber
                    v-model="data.quantity"
                    :maxFractionDigits="3"
                    locale="de-DE"
                    :disabled="!editable"
                    class="w-full"
                    :invalid="!!quantityIssue(data)"
                  />
                  <small v-if="quantityIssue(data)" class="line-error">{{ quantityIssue(data) }}</small>
                </template>
              </Column>
              <Column
                v-if="showReceived"
                header="Recibida"
                headerClass="order-number"
                bodyClass="order-number"
                style="min-width: 90px"
              >
                <template #body="{ data }">{{ quantity(data.received) }}</template>
              </Column>
              <Column
                header="Coste"
                headerClass="order-number"
                bodyClass="order-number"
                style="min-width: 130px"
              >
                <template #body="{ data }">
                  <InputNumber
                    v-model="data.priceUnit"
                    :min="0"
                    :minFractionDigits="2"
                    :maxFractionDigits="4"
                    mode="currency"
                    currency="EUR"
                    locale="de-DE"
                    :disabled="!editable"
                    class="w-full"
                  />
                </template>
              </Column>
              <Column
                header="Dto. %"
                headerClass="order-number"
                bodyClass="order-number"
                style="width: 88px; min-width: 88px"
              >
                <template #body="{ data }">
                  <InputNumber
                    v-model="data.discount"
                    suffix=" %"
                    :maxFractionDigits="2"
                    locale="de-DE"
                    :disabled="!editable"
                    class="w-full"
                    :invalid="!!discountIssue(data)"
                  />
                  <small v-if="discountIssue(data)" class="line-error">{{ discountIssue(data) }}</small>
                </template>
              </Column>
              <Column
                header="IVA %"
                headerClass="order-number"
                bodyClass="order-number"
                style="width: 88px; min-width: 88px"
              >
                <template #body="{ data }">
                  <InputNumber
                    v-model="data.tax"
                    suffix=" %"
                    :min="0"
                    :max="100"
                    :maxFractionDigits="2"
                    locale="de-DE"
                    :disabled="!editable"
                    class="w-full"
                  />
                </template>
              </Column>
              <Column
                header="Importe"
                headerClass="order-number order-amount"
                bodyClass="order-number order-amount"
                style="min-width: 112px"
              >
                <template #body="{ data }">{{ currency(lineNet(data)) }}</template>
              </Column>
              <Column style="width: 50px">
                <template #body="{ index }">
                  <Button
                    icon="pi pi-trash"
                    severity="danger"
                    text
                    rounded
                    :disabled="!editable"
                    title="Eliminar línea"
                    :aria-label="'Eliminar línea ' + (index + 1)"
                    @click="removeLine(index)"
                  />
                </template>
              </Column>
              <template #empty>
                <div class="loading">Añade al menos una línea al pedido.</div>
              </template>
            </DataTable>
            <small v-if="lineProblem" class="line-error">{{ lineProblem }}</small>

            <div v-if="form.deliveries?.length" class="order-deliveries">
              <h6><i class="pi pi-truck" aria-hidden="true"></i> Albaranes del pedido</h6>
              <DataTable :value="form.deliveries" size="small" dataKey="pkid">
                <Column field="code" header="Albarán" style="min-width: 150px" />
                <Column field="supplierCode" header="Nº proveedor" style="min-width: 130px" />
                <Column header="Fecha" style="min-width: 120px">
                  <template #body="{ data }">{{ formatDate(data.date) }}</template>
                </Column>
                <Column header="Estado" style="min-width: 120px">
                  <template #body="{ data }">
                    <Tag
                      :value="String(data.state).split(' / ')[0]"
                      :severity="data.state === ORDER_CONFIRMED ? 'success' : String(data.state).startsWith('Anulado') ? 'danger' : 'secondary'"
                      rounded
                    />
                  </template>
                </Column>
                <Column header="Total" headerClass="order-number" bodyClass="order-number" style="min-width: 110px">
                  <template #body="{ data }">{{ currency(data.total) }}</template>
                </Column>
              </DataTable>
            </div>
          </Panel>

          <OrderSummary
            :net="currency(totals.net)"
            :tax="currency(totals.tax)"
            :total="currency(totals.total)"
            :discount="totals.discount ? '- ' + currency(totals.discount) : undefined"
          >
            <OrderCondition label="Condiciones del pedido" :filled="!!form.terms?.trim()">
              <Textarea
                id="po-terms"
                aria-label="Condiciones del pedido"
                v-model="form.terms"
                rows="4"
                maxlength="400"
                :disabled="!editable"
                class="w-full"
              />
            </OrderCondition>
            <OrderCondition v-if="access.notes" label="Observaciones" :filled="!!form.notes?.trim()">
              <Textarea
                id="po-notes"
                aria-label="Observaciones"
                v-model="form.notes"
                rows="4"
                maxlength="500"
                :disabled="!editable"
                class="w-full"
              />
            </OrderCondition>
          </OrderSummary>
        </template>
      </div>

      <template #footer>
        <OrderFooter :count="form.lines.length" :total="currency(totals.total)" :loading="dialogLoading">
          <Button
            :label="editable ? 'Cancelar' : 'Cerrar'"
            severity="secondary"
            text
            :disabled="saving"
            @click="dialogVisible = false"
          />
          <Button
            v-if="editable"
            label="Guardar borrador"
            icon="pi pi-save"
            :outlined="canChangeState"
            :loading="saving"
            @click="saveOrder(false)"
          />
          <Button
            v-if="editable && canChangeState"
            label="Guardar y confirmar"
            icon="pi pi-check-circle"
            severity="success"
            :loading="saving"
            @click="confirmFromDialog"
          />
        </OrderFooter>
      </template>
    </Dialog>

    <AttachmentsDialog v-model:visible="showAttachments" moduleFolder="ATTACHEMENTS_PURCHASESORDERS_DOCUMENTS" :title="`Documentos del pedido ${selected?.code ?? ''}`" :entityId="selected?.pkid || 0" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" :maxFileSize="15728640" @update:visible="onAttachmentsVisible" />
    <DialogNotes v-model:visible="showNotes" :request="noteRequest" :readonly="notesReadonly" @saved="refresh" />

    <Dialog v-model:visible="localConfirmVisible" modal :header="localConfirm.header || 'Confirmación'" :style="{ width: 'min(480px,94vw)' }" class="kiwik-dialog">
      <div class="local-confirm-body"><i :class="localConfirm.acceptIcon" /><p>{{ localConfirm.message }}</p></div>
      <template #footer><div class="dialog-footer"><div class="kiwik-separator dialog-footer-separator"></div><div class="dialog-actions"><Button label="Volver" severity="secondary" text @click="localConfirmVisible = false" /><Button :label="localConfirm.acceptLabel" :icon="localConfirm.acceptIcon" :severity="localConfirm.danger ? 'danger' : 'success'" :loading="localConfirmBusy" @click="runLocalConfirm" /></div></div></template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import PurchaseReferenceCell from "./PurchaseReferenceCell.vue";
import { useRouter } from "vue-router";
import axios from "axios";
import { backendUrl } from "@/services/backendUrl";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import FloatLabel from "primevue/floatlabel";
import Menu from "primevue/menu";
import Message from "primevue/message";
import Panel from "primevue/panel";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import Toolbar from "primevue/toolbar";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import AttachmentsDialog from "@/components/attachments/AttachmentsDialog.vue";
import DocumentEmailDialog from "@/components/shared/DocumentEmailDialog.vue";
import DialogNotes from "@/components/dialogs/DialogNotes.vue";
import PurchaseOrderProductLookup from "./PurchaseOrderProductLookup.vue";
import PurchaseOrderStatistics from "./PurchaseOrderStatistics.vue";
import PurchaseOrderReceiptDialog from "./PurchaseOrderReceiptDialog.vue";
import DlgCuandoPedir from "../Fabricacion/Dlg_CuandoPedir.vue";
import SalesTraceabilityDialog from "../Ventas/SalesTraceabilityDialog.vue";
import CertificadosDocumento from '@/views/Calidad/Dlg_CertificadosDocumento.vue';
import OrderHeader from "@/components/shared/orders/OrderHeader.vue";
import OrderFooter from "@/components/shared/orders/OrderFooter.vue";
import OrderSummary from "@/components/shared/orders/OrderSummary.vue";
import OrderCondition from "@/components/shared/orders/OrderCondition.vue";
import { focusLastOrderLine } from "@/components/shared/orders/focusLastOrderLine";
import "@/components/shared/orders/orderForm.css";
import SupplierLookup from "@/components/shared/SupplierLookup.vue";
import { useSecurityStore } from "@/stores/securityStore";
import { useAuthStore } from "@/stores/authStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { receiptStateLabel, receiptStateSeverity, ORDER_CONFIRMED, suggestedDeliveryDate, maxLeadTimeDays, supplierLineIssue, supplierLineWarnings, type SupplierInfo, discountError, isDraftOrder, orderDiscountTotal, orderLineErrors, orderAccess, orderEditable, orderMenuActions, canReceiveMore, orderProgress, orderStateLabel, orderStateSeverity, orderTotals, orderLineNet, quantityError, ORDER_STATES } from "@/services/Compras/purchaseOrders";

const router = useRouter();
const toast = useToast();
const securityStore = useSecurityStore();
const authStore = useAuthStore();
// Mismas reglas que el servidor: leer = acceso a Pedidos; escribir y confirmar/anular exigen además su permiso.
const access = computed(() => orderAccess(code => securityStore.hasPermission(code), { nav: PERM.PURCHASE_NAV_ORDERS, edit: PERM.PURCHASE_ORDER_EDIT, state: PERM.PURCHASE_ORDER_STATE, notes: PERM.PURCHASE_ORDER_NOTES, docs: PERM.PURCHASE_ORDER_DOCS, deliveryNav: PERM.PURCHASE_NAV_DELIVERY, deliveryEdit: PERM.PURCHASE_DELIV_EDIT }));
const canEdit = computed(() => access.value.write);
const canChangeState = computed(() => access.value.state);

// El servidor identifica al usuario por la sesión del portal: todas las llamadas de pedidos la envían.
const portalConfig = () => authStore.portalRequestConfig();
const tableRef = ref<any>(null);
const rowMenu = ref<any>(null);
const selected = ref<any>(null);
const selectedState = ref<string | null>(null);
const tableLoadError = ref(false);
const states = ORDER_STATES;
const isDraft = isDraftOrder;
const stateLabel = orderStateLabel;
const stateSeverity = orderStateSeverity;
const lineNet = orderLineNet;

// ---- diálogo de confirmación propio (con la línea verde antes de los botones) ----
const localConfirmVisible = ref(false);
const localConfirmBusy = ref(false);
const localConfirm = ref<{ header: string; message: string; acceptLabel: string; acceptIcon: string; danger: boolean; action: (() => Promise<void>) | null }>({
  header: '', message: '', acceptLabel: 'Aceptar', acceptIcon: 'pi pi-check', danger: false, action: null,
});
function askLocalConfirm(options: { header: string; message: string; acceptLabel: string; acceptIcon?: string; danger?: boolean; action: () => Promise<void> }) {
  localConfirm.value = { acceptIcon: 'pi pi-check', danger: false, ...options };
  localConfirmBusy.value = false;
  localConfirmVisible.value = true;
}
async function runLocalConfirm() {
  const action = localConfirm.value.action;
  if (!action) { localConfirmVisible.value = false; return; }
  localConfirmBusy.value = true;
  try { await action(); } finally { localConfirmBusy.value = false; localConfirmVisible.value = false; }
}

// ---- formato ----
const currency = (value?: number | null) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0);
const quantity = (value?: number | null) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const pad = (value: number) => String(value).padStart(2, '0');
const parseServerDate = (value: any): Date | null => {
  if (value == null || value === '') return null;
  const d = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
};
const formatDate = (value?: any) => { const d = parseServerDate(value); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}` : '-'; };
const formatDay = (value?: any) => { const d = parseServerDate(value); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '-'; };
const isoDay = (d: Date | null) => d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : null;

const statsRef = ref<any>(null);
const timingVisible = ref(false);
const refresh = () => { selected.value = null; tableLoadError.value = false; tableRef.value?.refresh(); statsRef.value?.refresh(); };

// ---- diálogo del pedido (alta, edición de borrador y consulta) ----
const dialogVisible = ref(false);
const dialogLoading = ref(false);
const saving = ref(false);
const newLine = () => ({ productId: null as number | null, productLabel: '', description: '', quantity: 1, priceUnit: 0, discount: 0, tax: 0, uomId: null as number | null, received: 0, supplierInfo: null as SupplierInfo | null });
const emptyForm = () => ({
  pkid: null as number | null, code: '', state: 'Borrador / Draft', entityId: null as number | null, entityName: '', salesTarifaId: null as number | null,
  date: new Date() as Date | null, createDate: null as any, deliveryDate: null as Date | null, deliveryDateRaw: null as any,
  reference: '', notes: '', terms: '', termId: null as number | null, creatorName: '', deliveries: [] as any[], deliveryAuto: true, lines: [newLine()] as any[],
});
const form = ref<any>(emptyForm());
const selectedSupplier = ref<any>(null);
const editable = computed(() => orderEditable(!!form.value.pkid, form.value.state, access.value));
const dialogTitle = computed(() => form.value.pkid ? `Pedido ${form.value.code}` : 'Nuevo pedido a proveedor');
const supplierLabel = computed(() => selectedSupplier.value ? `${selectedSupplier.value.code ? `${selectedSupplier.value.code} — ` : ''}${selectedSupplier.value.name}` : form.value.entityName || '');
const rates = ref<any[]>([]);
const terms = ref<any[]>([]);
const loadOptions = async () => {
  try { const { data } = await axios.get(backendUrl('/WebGetPurchasesOrderOptions'), portalConfig()); rates.value = data?.rates || []; terms.value = data?.terms || []; } catch { rates.value = []; terms.value = []; }
};
const totals = computed(() => ({ ...orderTotals(form.value.lines), discount: orderDiscountTotal(form.value.lines) }));
const progress = computed(() => orderProgress(form.value.lines));
const showReceived = computed(() => !!form.value.pkid && !isDraft(form.value.state));
// Avisos por línea; la cantidad o el descuento escritos mal se ven al momento y nunca se corrigen solos.
const supplierIssueOf = (line: any) => supplierLineIssue(line.supplierInfo);
const warningsOf = (line: any) => supplierLineWarnings(line.supplierInfo, line.quantity);
const leadDays = computed(() => maxLeadTimeDays(form.value.lines.map((l: any) => l.supplierInfo)));
const leadHint = computed(() => leadDays.value === null ? '' : `Plazo del proveedor: ${leadDays.value} día${leadDays.value === 1 ? '' : 's'}.`);
// La fecha de entrega se propone con el plazo del proveedor hasta que el usuario la cambia a mano.
const applyLeadTime = () => {
  if (!editable.value || !(form.value.deliveryAuto || !form.value.deliveryDate)) return;
  const suggestion = suggestedDeliveryDate(form.value.date || new Date(), form.value.lines.map((l: any) => l.supplierInfo));
  if (suggestion) { form.value.deliveryDate = suggestion; form.value.deliveryAuto = true; }
};
const onDeliveryDateChange = (value: any) => { form.value.deliveryDate = value; form.value.deliveryAuto = false; };
/** Vuelve a leer de la ficha de cada producto cómo se relaciona con el proveedor del pedido (al abrir y al cambiar de proveedor). */
const refreshSupplierInfo = async () => {
  const supplierId = form.value.entityId;
  const ids = Array.from(new Set(form.value.lines.map((l: any) => l.productId).filter(Boolean)));
  if (!supplierId || !ids.length) { for (const l of form.value.lines) l.supplierInfo = null; return; }
  try {
    const { data } = await axios.get(backendUrl('/WebGetPurchasesOrderSupplierInfo'), { ...portalConfig(), params: { supplierId, productIds: ids.join(',') } });
    const byProduct = new Map<number, SupplierInfo>((data?.items || []).map((i: any) => [i.productId, i]));
    for (const l of form.value.lines) l.supplierInfo = l.productId ? (byProduct.get(l.productId) ?? null) : null;
    applyLeadTime();
  } catch { for (const l of form.value.lines) l.supplierInfo = null; }
};
watch(() => form.value.entityId, () => { if (dialogVisible.value && !dialogLoading.value) void refreshSupplierInfo(); });
const quantityIssue = (line: any) => (attempted.value || (line.quantity !== null && line.quantity !== undefined)) ? quantityError(line.quantity) : '';
const discountIssue = (line: any) => discountError(line.discount);
const lineProblem = computed(() => {
  if (!attempted.value) return '';
  const errors = orderLineErrors(form.value.lines, true); const first = errors.findIndex(e => e);
  return first >= 0 ? `Línea ${first + 1}: ${errors[first]}` : '';
});
// Errores junto a cada línea: la cantidad escrita mal se ve al momento; el resto (producto, vacío) tras intentar guardar.
const attempted = ref(false);

const selectSupplier = (supplier: any) => { selectedSupplier.value = supplier; };
const orderLinesTable = ref<{ $el: HTMLElement } | null>(null);
const addLine = () => {
  form.value.lines.push(newLine());
  void focusLastOrderLine(orderLinesTable.value?.$el);
};
const removeLine = (index: number) => form.value.lines.splice(index, 1);
const selectProduct = (line: any, selection: { product: any; info: SupplierInfo }) => {
  const { product, info } = selection;
  line.productId = product.pkid; line.productLabel = `${product.code} — ${product.description}`;
  // Se parte de lo que el proveedor tiene acordado en la ficha del producto; si no hay precio acordado, el coste del producto.
  line.description = (info.linked && info.supplierDescription) ? info.supplierDescription : (product.description || '');
  line.uomId = product.uomId ?? null;
  line.priceUnit = info.linked && Number(info.price) > 0 ? Number(info.price) : Number(product.costPrice ?? 0);
  line.tax = Number(product.purchaseTaxValue ?? product.taxValue ?? 0);
  line.supplierInfo = info;
  applyLeadTime();
};
const clearProduct = (line: any) => Object.assign(line, newLine());

const loadDefaultTarifa = async () => {
  try { form.value.salesTarifaId = (await axios.get(backendUrl('/WebLoadSalesQuoteCatalog'))).data?.defaultTarifaId ?? null; } catch { form.value.salesTarifaId = null; toast.add({ severity: 'error', summary: 'No se pudo cargar la tarifa', detail: 'Cierra y vuelve a abrir. Si se repite, pide a un administrador que revise tus permisos.', life: 6000 }); }
};
const openNew = async () => {
  form.value = emptyForm(); attempted.value = false; selectedSupplier.value = null; dialogLoading.value = false; dialogVisible.value = true;
  await Promise.all([loadOptions(), loadDefaultTarifa()]);
};
const openOrder = async (item: any) => {
  if (!item?.pkid) return;
  dialogVisible.value = true; dialogLoading.value = true; selectedSupplier.value = null; attempted.value = false;
  try {
    await loadOptions();
    const { data } = await axios.get(backendUrl(`/WebGetPurchasesOrder/${item.pkid}`), portalConfig());
    const day = parseServerDate(data.deliveryDate);
    form.value = {
      ...emptyForm(), pkid: data.pkid, code: data.code, state: data.state, entityId: data.entityId, entityName: data.entityName, salesTarifaId: data.salesTarifaId,
      date: parseServerDate(data.createDate), createDate: data.createDate, deliveryDate: day, deliveryDateRaw: data.deliveryDate, deliveryAuto: false,
      reference: data.reference || '', notes: data.notes || '', terms: data.terms || '', termId: data.termId ?? null, creatorName: data.creatorName || '', deliveries: data.deliveries || [],
      lines: (data.lines || []).map((l: any) => ({ productId: l.productId, productLabel: l.productCode ? `${l.productCode} — ${l.description}` : l.description, description: l.description, quantity: Number(l.quantity), priceUnit: Number(l.priceUnit), discount: Number(l.discount || 0), tax: Number(l.tax), uomId: l.uomId, received: Number(l.received || 0) })),
    };
  } catch (e: any) {
    dialogVisible.value = false;
    toast.add({ severity: 'error', summary: 'No se pudo abrir el pedido', detail: e.response?.data || 'Inténtalo de nuevo.', life: 5000 });
  } finally { dialogLoading.value = false; }
  await refreshSupplierInfo();
};

const validate = (): string | null => {
  attempted.value = true;
  if (!form.value.entityId) return 'Selecciona el proveedor del pedido.';
  if (!form.value.lines.length) return 'Añade al menos una línea.';
  const errors = orderLineErrors(form.value.lines, true);
  const first = errors.findIndex(e => e);
  if (first >= 0) return `Línea ${first + 1}: ${errors[first]} No se ha guardado nada.`;
  if (!form.value.salesTarifaId) return 'Configura una tarifa por defecto en Ventas → Lista de precios.';
  return null;
};

/** Guarda el borrador (alta o edición). Devuelve el id guardado o null si falla. Con close=true cierra el diálogo. */
const persist = async (): Promise<number | null> => {
  const problem = validate();
  if (problem) { toast.add({ severity: 'warn', summary: 'Revisa el pedido', detail: problem, life: 4500 }); return null; }
  const f = form.value;
  const payload = {
    userId: authStore.user?.pkid ?? null, entityId: f.entityId, salesTarifaId: f.salesTarifaId, dateCreate: (f.date || new Date()).toISOString(),
    deliveryDate: isoDay(f.deliveryDate), reference: f.reference, notes: access.value.notes ? f.notes : undefined, terms: f.terms, termId: f.termId,
    lines: f.lines.map((l: any) => ({ productId: l.productId, uomId: l.uomId, description: l.description, quantity: l.quantity, priceUnit: l.priceUnit, discount: l.discount ?? 0, tax: l.tax })),
  };
  try {
    if (f.pkid) { await axios.put(backendUrl(`/WebUpdatePurchasesOrder/${f.pkid}`), payload, portalConfig()); return f.pkid; }
    const { data } = await axios.post(backendUrl('/WebCreatePurchasesOrder'), payload, portalConfig());
    f.pkid = data.pkid; f.code = data.code;
    return data.pkid;
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'No se pudo guardar el pedido', detail: e.response?.data || 'Revisa los datos introducidos.', life: 5000 });
    return null;
  }
};
const saveOrder = async (_confirm: boolean) => {
  if (saving.value) return;
  saving.value = true;
  try {
    const id = await persist();
    if (id == null) return;
    toast.add({ severity: 'success', summary: 'Pedido guardado', detail: `${form.value.code} se ha guardado como borrador.`, life: 3500 });
    dialogVisible.value = false; refresh();
  } finally { saving.value = false; }
};
const confirmMessage = 'El pedido quedará confirmado y no podrá editarse. La confirmación no genera movimientos de almacén.';
const confirmById = async (id: number) => {
  try {
    const { data } = await axios.post(backendUrl(`/WebConfirmPurchasesOrder/${id}`), {}, portalConfig());
    toast.add({ severity: 'success', summary: 'Pedido confirmado', detail: `${data.code} está confirmado.`, life: 3500 });
    dialogVisible.value = false; refresh();
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'No se pudo confirmar', detail: e.response?.data || 'Inténtalo de nuevo.', life: 5000 });
  }
};
const confirmFromDialog = () => {
  // Si hay un error se avisa antes de pedir confirmación y no se envía nada.
  const problem = validate();
  if (problem) { toast.add({ severity: 'warn', summary: 'Revisa el pedido', detail: problem, life: 4500 }); return; }
  askConfirmOrder();
};
const askConfirmOrder = () => askLocalConfirm({
  header: 'Confirmar pedido', message: confirmMessage, acceptLabel: 'Guardar y confirmar', acceptIcon: 'pi pi-check-circle',
  action: async () => { saving.value = true; try { const id = await persist(); if (id != null) await confirmById(id); } finally { saving.value = false; } },
});
const confirmRow = (item: any) => askLocalConfirm({
  header: 'Confirmar pedido', message: confirmMessage, acceptLabel: 'Confirmar pedido', acceptIcon: 'pi pi-check-circle',
  action: async () => { await confirmById(item.pkid); },
});
const cancelRow = (item: any) => askLocalConfirm({
  header: 'Anular pedido', message: 'El pedido quedará anulado y no podrá recuperarse. Solo es posible si no tiene recepciones registradas.', acceptLabel: 'Anular pedido', acceptIcon: 'pi pi-ban', danger: true,
  action: async () => {
    try {
      await axios.post(backendUrl(`/WebCancelPurchasesOrder/${item.pkid}`), {}, portalConfig());
      toast.add({ severity: 'success', summary: 'Pedido anulado', detail: `${item.code} ha quedado anulado.`, life: 3500 });
      refresh();
    } catch (e: any) {
      toast.add({ severity: 'error', summary: 'No se pudo anular', detail: e.response?.data || 'Inténtalo de nuevo.', life: 5000 });
    }
  },
});

// ---- menú "..." de la fila ----
// ---- notas y documentos (mismos diálogos que Ventas) ----
const receiptRef = ref<any>(null);
const traceabilityRef = ref<any>(null);
const certificatesRef = ref<any>(null);
const onDeliveryGenerated = () => refresh();
const showAttachments = ref(false);
const showNotes = ref(false);
const notesReadonly = ref(true);
const noteRequest = { table: 'PURCHASES_ORDERS', pkField: 'PURCHASES_ORDERS_PK_ID', field: 'PURCHASES_ORDERS_DS_NOTES', id: -1 };
const openNotes = (item: any) => { noteRequest.id = item.pkid; notesReadonly.value = !(isDraft(item.state) && canEdit.value); showNotes.value = true; };
const onAttachmentsVisible = (value: boolean) => { if (!value) refresh(); };

const menuItems = computed(() => {
  const item = selected.value;
  if (!item) return [];
  const definitions: Record<string, any> = {
    open: { label: 'Abrir pedido', icon: 'pi pi-eye', command: () => openOrder(item) },
    edit: { label: 'Editar pedido', icon: 'pi pi-pencil', command: () => openOrder(item) },
    confirm: { label: 'Confirmar pedido', icon: 'pi pi-check-circle', command: () => confirmRow(item) },
    notes: { label: 'Notas', icon: 'pi pi-comments', command: () => openNotes(item) },
    documents: { label: `Documentos${item.attachmentCount ? ` (${item.attachmentCount})` : ''}`, icon: 'pi pi-paperclip', command: () => { showAttachments.value = true; } },
    receive: { label: 'Generar albarán', icon: 'pi pi-truck', disabled: !canReceiveMore(item.hasReceivable, item.receiptProgress), title: canReceiveMore(item.hasReceivable, item.receiptProgress) ? undefined : 'Todo lo pedido está recibido o ya está en un albarán', command: () => receiptRef.value?.open(item.pkid) },
    print: { label: 'Imprimir pedido', icon: 'pi pi-print', command: () => printOrder(item) },
    send: { label: item.dateSend ? 'Reenviar al proveedor' : 'Enviar al proveedor', icon: 'pi pi-envelope', disabled: isDraftOrder(item.state), title: isDraftOrder(item.state) ? 'Confirma el pedido antes de enviarlo' : undefined, command: () => orderEmailRef.value?.open(item.pkid, item.code, item.dateSend) },
    trace: { label: 'Trazabilidad comercial', icon: 'pi pi-sitemap', command: () => traceabilityRef.value?.open('PURCHASE_ORDER', item.pkid) },
    cancel: { label: 'Anular pedido', icon: 'pi pi-ban', command: () => cancelRow(item) },
  };
  // Grupos separados como en Ventas: abrir/editar | confirmar | notas y documentos | anular
  const actions = orderMenuActions(item.state, access.value);
  const groupOf = (a: string) => (a === 'open' || a === 'edit') ? 0 : (a === 'confirm' || a === 'receive' || a === 'print' || a === 'send') ? 1 : (a === 'trace' || a === 'notes' || a === 'documents') ? 2 : 3;
  const groups: any[][] = [[], [], [], []];
  for (const action of actions) groups[groupOf(action)].push(definitions[action]);
  if (!isDraft(item.state) && securityStore.hasPermission(PERM.CERTIFICATES_VIEW)) groups[2].push({ label: 'Certificados', icon: 'pi pi-verified', command: () => certificatesRef.value?.open({ orderId: item.pkid, code: item.code }) });
  return groups.filter(g => g.length).flatMap((group, index) => index ? [{ separator: true }, ...group] : group);
});
const orderEmailRef = ref<any>();
const printOrder = async (item: any) => {
  // La petición lleva la sesión del portal, así que se descarga el PDF y se abre en una pestaña (abierta antes para que no la bloquee el navegador).
  const tab = window.open('', '_blank');
  try {
    const { data } = await axios.get(backendUrl(`/WebGetPurchasesOrderPdf/${item.pkid}`), { ...portalConfig(), responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    if (tab) tab.location.href = url; else window.open(url, '_blank');
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    refresh();
  } catch (error: any) {
    tab?.close();
    let detail = 'No se pudo generar el PDF del pedido.';
    try { if (error.response?.data instanceof Blob) detail = (await error.response.data.text()) || detail; } catch { /* se mantiene el texto genérico */ }
    toast.add({ severity: 'error', summary: 'No se pudo imprimir el pedido', detail, life: 6000 });
  }
};
const openMenu = (event: Event, item: any) => { selected.value = item; rowMenu.value?.toggle(event); };
</script>

<style scoped>
.order-sent { display: inline-flex; align-items: center; gap: 0.4rem; color: #5c7a06; font-weight: 600; }
.delivery-page { width: 100%; box-sizing: border-box; min-height: calc(100dvh - 66px); display: flex; flex-direction: column; padding: 18px 16px 72px; color: #243044; background: linear-gradient(180deg,#fdf8f4 0%,#fff 32%); }
.page-header { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 15px 20px; border: 1px solid #f0ddc8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); margin-bottom: 14px; }
.page-header::after { content: ""; position: absolute; z-index: 0; width: 300px; height: 300px; right: 20px; top: 50%; transform: translateY(-50%); background: url("/logos/logo512.png") center/contain no-repeat; filter: grayscale(1); opacity: 0.075; pointer-events: none; }
.page-header > * { position: relative; z-index: 1; }
.page-heading { display: flex; align-items: center; gap: 14px; }
.page-icon { display: grid; width: 48px; height: 48px; place-items: center; border-radius: 12px; color: #fff; background: linear-gradient(135deg, #e8a25c, #c96a1e); box-shadow: 0 7px 16px rgba(201, 106, 30, 0.22); }
.page-icon i { font-size: 1.25rem; }
.breadcrumb { color: #8a93a2; font-size: 0.82rem; font-weight: 650; }
.page-heading h1 { margin: 3px 0 0; color: #202939; font-size: 1.45rem; }
.page-heading p { margin: 2px 0 0; color: #778192; font-size: 0.85rem; }
.header-actions { display: flex; gap: 4px; }
.list-card { flex: 0 0 auto; height: clamp(500px, calc(100dvh - 270px), 720px); min-height: 0; display: flex; flex-direction: column; border: 1px solid #dfe4ea; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(30, 41, 59, 0.055); overflow: hidden; }
@media (max-width: 900px) { .delivery-page { padding: 12px; } .list-card { height: 560px; } }
.list-toolbar { padding: 12px 16px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; }
.workspace-heading { display: flex; flex-direction: column; gap: 3px; }
.workspace-heading span { color: #344054; font-size: 1rem; font-weight: 800; }
.workspace-heading small { color: #7d8797; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 0.8rem; }
.delivery-table { flex: 1 1 auto; min-height: 0; }
.delivery-filters { display: flex; align-items: center; gap: 0.55rem; }
.state-filter { width: 220px; }
.invoice-filter { width: 230px; }
.delivery-code { display: inline-flex; align-items: center; gap: 0.4rem; white-space: nowrap; }
.orders-cell { display: inline-flex; align-items: center; gap: 0.3rem; max-width: 100%; font-size: 0.78rem; }
.invoice-code-tag { font-size: 0.72rem !important; }
.order-code { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.2rem 0.55rem; border-radius: 999px; background: #f1f5e4; color: #3f5208; font-weight: 700; font-size: 0.82rem; white-space: nowrap; border: 1px solid #dbe6b8; }
.draft-code { background: #fff3cd; color: #8a5a00; border: 1px dashed #e6b422; }
.draft-code i { font-size: 0.7rem; }
.notes-indicator { color: #7b8f22; font-size: 0.95rem; }
.table-error { margin: 10px 12px 0; }
.loading { display: flex; align-items: center; justify-content: center; gap: 0.55rem; padding: 2rem; color: #687386; }
.delivery-form { display: flex; flex-direction: column; gap: 1rem; }
.document-summary { display: grid; grid-template-columns: 1.4fr 1.2fr 0.8fr 0.8fr; gap: 0.8rem; padding: 1rem; background: #fffaf5; border: 1px solid #f0ddc8; border-radius: 10px; }
.document-summary small, .document-summary strong { display: block; }
.document-summary small { margin-bottom: 0.3rem; color: #7b8492; }
.document-summary strong { color: #303b32; }
.manual-detail { display: grid; grid-template-columns: 1fr 1fr; gap: 0.85rem; padding: 1rem; background: #fffdf8; border: 1px solid #f0ddc8; border-left: 4px solid #dc7c22; border-radius: 8px; }
.manual-detail small, .manual-detail strong { display: block; }
.manual-detail small { margin-bottom: 0.3rem; color: #7b8492; }
.manual-detail strong { color: #303b32; }
.manual-observations { grid-column: 1 / -1; }
.manual-observations p { margin: 0.2rem 0 0; color: #4b5563; white-space: pre-wrap; line-height: 1.5; }
.detail-lines { flex: 1 1 auto; min-height: 220px; overflow: hidden; border: 1px solid #e5e7eb; border-radius: 8px; }
.lines-toolbar { display: flex; justify-content: flex-end; margin-bottom: 0.5rem; }
.totals { display: flex; justify-content: flex-end; gap: 1.2rem; align-items: center; }
.totals span { color: #687386; }
.totals b { margin-left: 0.3rem; color: #26312a; }
.grand-total { padding: 0.6rem 0.8rem; border-radius: 8px; background: #fdf0e3; font-size: 1.05rem; }
.dialog-footer { width: 100%; }
.dialog-footer-separator { width: 100%; min-height: 1px; margin: 0 0 0.75rem; }
.dialog-actions { display: flex; justify-content: flex-end; gap: 0.5rem; width: 100%; }
.fixed-observations { height: 82px !important; min-height: 82px !important; max-height: 82px !important; resize: none !important; overflow-y: auto !important; }
.local-confirm-body { display: flex; align-items: flex-start; gap: 0.8rem; }
.local-confirm-body i { font-size: 1.6rem; color: #c96a1e; margin-top: 0.15rem; }
.local-confirm-body p { margin: 0; line-height: 1.5; }
.attachment-count { display:inline-flex; align-items:center; gap:.15rem; color:#7b8f22; font-size:.78rem; }
:deep(.p-datatable-mask){background:rgba(255,255,255,.92);backdrop-filter:blur(2px)}

.supplier-reference {
  overflow-wrap: anywhere;
  font-weight: 600;
}
.line-warning,
.line-error {
  display: block;
  margin-top: 0.3rem;
  font-size: 0.85rem;
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
}
.line-warning {
  color: #825308;
}
.line-error {
  color: #a52c21;
}
.order-deliveries {
  margin-top: 1rem;
  min-width: 0;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 0.75rem 1rem;
}
.order-deliveries h6 {
  margin: 0 0 0.5rem;
  color: #455238;
  font-size: 0.95rem;
}
.order-deliveries h6 i {
  color: #577708;
  margin-right: 0.4rem;
}
.order-deliveries :deep(.order-number) {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.order-deliveries :deep(.order-number .p-datatable-column-header-content) {
  justify-content: flex-end;
}
</style>
