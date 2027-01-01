<template>
    <main class="products-page">
        <header class="products-header">
            <div class="products-title">
                <div class="products-icon"><i class="pi pi-box"></i></div>
                <div>
                    <span class="breadcrumb">{{ moduloOrigen }} / Datos maestros</span>
                    <h1>Artículos y servicios</h1>
                    <p>Catálogo comercial, clasificación, unidades de medida y disponibilidad de compra y venta.</p>
                </div>
            </div>
            <nav class="header-actions" aria-label="Navegación">
                <Button :label="moduloOrigen" icon="pi pi-arrow-left" severity="secondary" text
                    @click="volver" />
                <Button label="Inicio" icon="pi pi-home" severity="secondary" text
                    @click="router.push({ name: 'Dashboard' })" />
            </nav>
        </header>

        <section class="products-workspace">
            <Toolbar class="products-toolbar">
                <template #start>
                    <div class="workspace-heading">
                        <span>Catálogo de artículos</span>
                        <small>Productos y servicios disponibles para los procesos comerciales.</small>
                    </div>
                </template>
                <template #end>
                    <Button v-if="securityStore.hasPermission(PERM.DRAWINGS_VIEW)" label="Planos" icon="pi pi-compass"
                        severity="secondary" outlined size="small" class="mr-2"
                        @click="router.push({ name: 'Planos', query: esFabricacion ? { from: 'fabricacion' } : {} })" />
                    <Button v-if="securityStore.hasPermission(PERM.CERTIFICATES_VIEW)" label="Calidad y certificados" icon="pi pi-verified"
                        severity="secondary" outlined size="small" class="mr-2"
                        @click="router.push({ name: 'CalidadCertificados', query: esFabricacion ? { from: 'fabricacion' } : {} })" />
                    <Button v-if="esFabricacion && canImportIngenieria" label="Importar ingeniería"
                        icon="pi pi-sitemap" severity="secondary" outlined size="small" class="mr-2"
                        @click="ingenieriaVisible = true" />
                    <Button v-if="canImportProducts" :label="esFabricacion ? 'Importar artículos' : 'Importar desde Excel'"
                        icon="pi pi-file-excel" severity="secondary" outlined size="small" class="mr-2"
                        @click="productImportRef?.open(esCompras)" />
                    <Button v-if="securityStore.hasPermission(PERM.PROD_EDIT)" label="Impresión etiquetas" icon="pi pi-barcode"
                        size="small" severity="secondary" @click="openLabelBulk()" class="mr-2" />
                    <Button v-if="securityStore.hasPermission(PERM.PROD_EDIT)" class="new-document" label="Nuevo artículo" icon="pi pi-plus"
                        size="small" @click="newProduct"/>
                </template>
            </Toolbar>

                <GenericDataTable :key="tableKey" endpoint="WebGetProducts" :showPaginator="true" :filterable="true"
                :showActions="true" :params="{ familyId: selectedFamily ?? undefined, usage: selectedUsage ?? undefined }" @edit="editProduct" @delete="deleteProduct" ref="tableRef" dataKey="pkid"
                selectionMode="single" v-model:selection="productSelected" @data-loaded="onProductsLoaded">

                <template #panelOptions><div class="products-filters"><Select v-model="selectedFamily" :options="families" optionLabel="description" optionValue="pkid" showClear filter placeholder="Familia: Todas" class="family-filter" /><Select v-model="selectedUsage" :options="usages" optionLabel="label" optionValue="value" showClear placeholder="Uso: Todos" class="usage-filter"><template #value="{ value, placeholder }"><span v-if="value" class="usage-value"><i :class="'usage-dot usage-' + value" />{{ usages.find(u => u.value === value)?.label ?? value }}</span><span v-else>{{ placeholder }}</span></template><template #option="{ option }"><span class="usage-value"><i :class="'usage-dot usage-' + option.value" />{{ option.label }}</span></template></Select></div></template>


                <template #headerActions>
                    <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="refreshTable" />
                    <Button icon="pi pi-ellipsis-v" text rounded @click="openMenuTable($event)" />
                    <Menu ref="menuTable" :model="menuItemsTable" popup />
                </template>

                <Column field="code" sortField="productProductDsCode" sortable header="Código" style="width: 16%">
                    <template #body="{ data }"><span class="code-with-attachments"><span class="product-code" :class="data.sale && data.purchase ? 'code-both' : data.sale ? 'code-sale' : data.purchase ? 'code-purchase' : 'code-none'" :title="data.sale && data.purchase ? 'Compra y venta' : data.sale ? 'Venta' : data.purchase ? 'Compra' : 'Ni compra ni venta'">{{ data.code }}</span><Tag v-if="Number(data.attachmentCount || 0) > 0" :value="String(data.attachmentCount)" icon="pi pi-paperclip" severity="info" rounded title="Documentos adjuntos" /><i v-if="data.hasNotes" class="pi pi-comment notes-indicator" title="Tiene observaciones"></i></span></template>
                </Column>

                <Column field="description" sortField="productProductDsDescriptionSp" header="Descripción" sortable />

                <Column field="category" sortField="category.descriptionEs" header="Categoría" sortable />

                <Column field="family" sortField="categoryType.descriptionEs" header="Tipo" sortable />

                <Column field="familiproduct" sortField="familia.categoriesDsDescriptionsp" header="Familia" sortable />

                <Column field="uom" sortField="unitOfMeasure.description" header="U.M." sortable />

                <Column v-if="hasStockData" header="Existencias" style="width: 7rem">
                    <template #body="{ data }">
                        <Button v-if="stockByProduct[String(data.pkid)]" size="small" outlined rounded class="stock-btn"
                            :severity="stockSeverity(stockByProduct[String(data.pkid)])"
                            :label="stockQty(stockByProduct[String(data.pkid)].available)"
                            :icon="Number(stockByProduct[String(data.pkid)].pending) > 0 ? 'pi pi-exclamation-triangle' : 'pi pi-angle-down'"
                            iconPos="right" title="Ver existencias" aria-label="Ver existencias" @click="toggleStock($event, data)" />
                        <span v-else class="stock-none">—</span>
                    </template>
                </Column>

                <Column field="sale" sortField="sale" header="Para Vender" sortable>
                    <template #body="slotProps">
                        <Tag :value="slotProps.data.sale ? 'Si' : 'No'"
                            :severity="slotProps.data.sale ? 'success' : 'danger'" />
                    </template>
                </Column>


                <Column field="purchase" sortField="purchase" header="Para Comprar" sortable>
                    <template #body="slotProps">
                        <Tag :value="slotProps.data.purchase ? 'Si' : 'No'"
                            :severity="slotProps.data.purchase ? 'success' : 'danger'" />
                    </template>
                </Column>


                <Column field="active" sortField="active" header="Estado" sortable>
                    <template #body="slotProps">
                        <Tag :value="slotProps.data.active ? 'ACTIVO' : 'INACTIVO'"
                            :severity="slotProps.data.active ? 'success' : 'danger'" />
                    </template>
                </Column>


                <Column header="Acciones" style="width: 5%">
                    <template #body="slotProps">
                        <Button icon="pi pi-ellipsis-v" text rounded @click="openMenu($event, slotProps.data)" />
                    </template>
                </Column>

            </GenericDataTable>

            <Popover ref="stockPopover">
                <div v-if="stockPopRow && stockByProduct[String(stockPopRow.pkid)]" class="stock-pop">
                    <strong>{{ stockPopRow.code }}</strong>
                    <small>{{ stockPopRow.description }}</small>
                    <table v-if="stockByProduct[String(stockPopRow.pkid)].locations?.length" class="stock-pop-locations">
                        <thead><tr><th>Ubicación</th><th>Físico</th><th>Reserv.</th><th>Disp.</th></tr></thead>
                        <tbody>
                            <tr v-for="(loc, i) in stockByProduct[String(stockPopRow.pkid)].locations" :key="i">
                                <td><b>{{ loc.location }}</b><small>{{ loc.warehouse }}<template v-if="loc.lot"> · Lote {{ loc.lot }}</template></small></td>
                                <td>{{ stockQty(loc.physical) }}</td>
                                <td>{{ stockQty(loc.reserved) }}</td>
                                <td>{{ stockQty(loc.available) }}</td>
                            </tr>
                        </tbody>
                    </table>
                    <small v-if="stockByProduct[String(stockPopRow.pkid)].moreLocations">Hay más ubicaciones: consúltalas en la ficha.</small>
                    <div class="stock-pop-total">Total de la pieza</div>
                    <table>
                        <tbody>
                            <tr><td><i class="pi pi-box"></i> Físico</td><td>{{ stockQty(stockByProduct[String(stockPopRow.pkid)].physical) }}</td></tr>
                            <tr><td><i class="pi pi-lock"></i> Reservado</td><td>{{ stockQty(stockByProduct[String(stockPopRow.pkid)].reserved) }}</td></tr>
                            <tr class="stock-pop-strong"><td><i class="pi pi-check-circle"></i> Disponible</td><td>{{ stockQty(stockByProduct[String(stockPopRow.pkid)].available) }}</td></tr>
                            <template v-if="stockByProduct[String(stockPopRow.pkid)].serialTracking">
                                <tr><td><i class="pi pi-qrcode"></i> Con número de serie</td><td>{{ stockQty(stockByProduct[String(stockPopRow.pkid)].serialized) }}</td></tr>
                                <tr><td><i class="pi pi-exclamation-triangle"></i> Pendiente de conciliar</td><td>{{ stockQty(stockByProduct[String(stockPopRow.pkid)].pending) }}</td></tr>
                            </template>
                        </tbody>
                    </table>
                    <small>Detalle por ubicación: pestaña «Existencias» de la ficha.</small>
                </div>
            </Popover>

            <Menu ref="menuOptionRegistro" :model="menuItems" :popup="true" v-if="menuItems.length > 0" />
        </section>

        <section class="product-stats-card">
            <div class="stats-header"><div><h6><i class="pi pi-chart-bar"></i> Resumen de artículos</h6><span>Calidad del catálogo y actividad comercial del artículo seleccionado</span></div><Button :icon="statisticsExpanded?'pi pi-chevron-up':'pi pi-chevron-down'" text rounded @click="statisticsExpanded=!statisticsExpanded" /></div>
            <div v-if="statisticsExpanded" class="stats-body">
                <div v-if="loadingStatistics" class="stats-loading"><i class="pi pi-spin pi-spinner"></i> Cargando indicadores...</div>
                <template v-else>
                    <div class="stats-section-title">Vista global</div>
                    <div class="kpi-grid">
                        <div class="kpi-card"><span class="kpi-icon active"><i class="pi pi-box"></i></span><div><small>Artículos activos</small><strong>{{ productStatistics.global.activeCount }}</strong><em>No eliminados</em></div></div>
                        <div class="kpi-card"><span class="kpi-icon physical"><i class="pi pi-truck"></i></span><div><small>Productos físicos</small><strong>{{ productStatistics.global.physicalCount }}</strong><em>Requieren entrega</em></div></div>
                        <div class="kpi-card"><span class="kpi-icon services"><i class="pi pi-cog"></i></span><div><small>Servicios</small><strong>{{ productStatistics.global.serviceCount }}</strong><em>Sin entrega física</em></div></div>
                        <div class="kpi-card"><span class="kpi-icon new"><i class="pi pi-calendar-plus"></i></span><div><small>Altas este año</small><strong>{{ productStatistics.global.newThisYearCount }}</strong><em>{{ new Date().getFullYear() }}</em></div></div>
                        <div class="kpi-card"><span class="kpi-icon price"><i class="pi pi-euro"></i></span><div><small>Vendibles sin precio</small><strong>{{ productStatistics.global.withoutPriceCount }}</strong><em>Solo artículos de venta</em></div></div>
                        <div class="kpi-card"><span class="kpi-icon quality"><i class="pi pi-exclamation-triangle"></i></span><div><small>Datos incompletos</small><strong>{{ productStatistics.global.incompleteCount }}</strong><em>UOM, categoría o impuesto según uso</em></div></div>
                    </div>
                    <div class="selected-stats">
                        <div class="selected-heading"><div><b>Actividad del artículo seleccionado</b><span v-if="productStatistics.selected">{{ productStatistics.selected.productName }}</span></div><Tag v-if="productStatistics.selected" :value="productStatistics.selected.productCode" severity="info" rounded /></div>
                        <Message v-if="!productStatistics.selected" severity="info" :closable="false">Selecciona un artículo de la tabla para consultar su actividad comercial.</Message>
                        <div v-else class="kpi-grid">
                            <div class="kpi-card"><span class="kpi-icon quoted"><i class="pi pi-file-edit"></i></span><div><small>Presupuestado</small><strong>{{ quantity(productStatistics.selected.quotedQuantity) }}</strong><em>{{ currency(productStatistics.selected.quotedAmount) }} netos</em></div></div>
                            <div class="kpi-card"><span class="kpi-icon ordered"><i class="pi pi-shopping-cart"></i></span><div><small>Pedido</small><strong>{{ quantity(productStatistics.selected.orderedQuantity) }}</strong><em>{{ currency(productStatistics.selected.orderedAmount) }} netos</em></div></div>
                            <div class="kpi-card"><span class="kpi-icon delivered"><i class="pi pi-check-circle"></i></span><div><small>Entregado</small><strong>{{ quantity(productStatistics.selected.deliveredQuantity) }}</strong><em>{{ currency(productStatistics.selected.deliveredAmount) }} netos</em></div></div>
                            <div class="kpi-card"><span class="kpi-icon pending"><i class="pi pi-clock"></i></span><div><small>Pendiente de entregar</small><strong>{{ quantity(productStatistics.selected.pendingDeliveryQuantity) }}</strong><em>Pedidos en curso</em></div></div>
                            <div class="kpi-card"><span class="kpi-icon draft"><i class="pi pi-receipt"></i></span><div><small>En factura borrador</small><strong>{{ quantity(productStatistics.selected.draftInvoiceQuantity) }}</strong><em>{{ currency(productStatistics.selected.draftInvoiceAmount) }} netos</em></div></div>
                            <div class="kpi-card"><span class="kpi-icon invoiced"><i class="pi pi-verified"></i></span><div><small>Facturado</small><strong>{{ quantity(productStatistics.selected.invoicedQuantity) }}</strong><em>{{ currency(productStatistics.selected.invoicedAmount) }} netos</em></div></div>
                        </div>
                    </div>
                </template>
            </div>
        </section>
    </main>
    <DialogNotes v-model:visible="showNotes" :request="noteRequest" @saved="refreshTable" />
    <AttachmentsDialog v-model:visible="showAttachments" moduleFolder="ATTACHEMENTS_PRODUCTS_DOCUMENTS"
        :title="`Documentos indexados a ${productSelected?.description ?? ''}`" :entityId="productSelected?.pkid" @update:visible="onAttachmentsVisible" />
    <Frm_Product ref="productFormRef" @saved="refreshTable" @documents="refreshTable" />
    <ProductImportDialog ref="productImportRef" @saved="refreshTable" />
    <Dlg_ImportarIngenieria v-if="esFabricacion && canImportIngenieria" v-model:visible="ingenieriaVisible" @saved="refreshTable" />
    <Dlg_FichaArticulo v-if="esFabricacion" v-model:visible="showSheet" :productId="sheetProduct" />
    <Pn_LabelPrint v-model:visible="showLabelPrint" :product="productSelected" />
    <Pn_LabelBulkPrint v-model:visible="showLabelBulk" :seed="bulkSeed" />

</template>

<style scoped>
.products-page { --kiwi: #9cc10a; --kiwi-dark: #648506; display: flex; width: 100%; min-height: calc(100dvh - 66px); flex-direction: column; padding: 18px 16px 72px; color: #243044; background: rgba(247,248,250,.58); }
.products-header { position:relative; isolation:isolate; overflow:hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 18px; padding: 15px 20px; border: 1px solid #e3e8d2; border-radius: 15px; background:#fff; box-shadow: 0 6px 18px rgba(31,41,55,.055); }
.products-header::after { content:""; position:absolute; z-index:0; width:300px; height:300px; right:20px; top:50%; transform:translateY(-50%); background:url('/logos/logo512.png') center/contain no-repeat; filter:grayscale(1); opacity:.075; pointer-events:none; }
.products-header > * { position:relative; z-index:1; }
.products-title { display: flex; align-items: center; gap: 14px; }
.products-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg,#b1d70e,#719808); box-shadow: 0 7px 15px rgba(113,152,8,.22); }
.products-icon i { font-size: 1.3rem; }
.breadcrumb { color: #8791a0; font-size: .8rem; font-weight: 700; }
.products-title h1 { margin: 3px 0 2px; color: #202939; font-size: 1.38rem; }
.products-title p { margin: 0; color: #7a8494; font-size: .92rem; }
.header-actions { display: flex; align-items: center; gap: 3px; }
.products-workspace { display: flex; height: clamp(500px,calc(100dvh - 300px),700px); min-height: 480px; flex-direction: column; overflow: hidden; border: 1px solid #dfe4ea; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(30,41,59,.055); }
.products-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; background: #fff; }
.products-toolbar :deep(.p-toolbar-end) { flex-wrap: wrap; justify-content: flex-end; row-gap: .5rem; }
.workspace-heading { display: flex; flex-direction: column; gap: 3px; }
.workspace-heading span { color: #344054; font-size: 1rem; font-weight: 800; }
.workspace-heading small { color: #8a93a2; font-size: .82rem; }
.code-with-attachments { display:flex; align-items:center; flex-wrap:wrap; gap:.35rem .45rem; min-width:0; }.product-code { font-size:.96rem; line-height:1.25; overflow-wrap:anywhere; }.code-with-attachments :deep(.p-tag) { flex:0 0 auto; font-size:.72rem; padding:.15rem .4rem; }
.product-code[class*="code-"] { display:inline-flex; align-items:center; gap:.35rem; padding:.12rem .55rem .12rem .45rem; border:1px solid transparent; border-radius:999px; font-weight:700; }
.product-code[class*="code-"]::before { content:""; width:.5rem; height:.5rem; flex:0 0 auto; border-radius:50%; background:currentColor; }
.product-code.code-both { color:#4c6b06; border-color:#d3e19a; background:#f0f6da; }
.product-code.code-sale { color:#2875b6; border-color:#bcd9f2; background:#e9f4fc; }
.product-code.code-purchase { color:#c65d16; border-color:#f3cfae; background:#fff2e8; }
.product-code.code-none { color:#667085; border-color:#e1e4e8; background:#f2f4f6; }
.notes-indicator { flex:0 0 auto; color:#7b8f22; font-size:.95rem; }
.products-toolbar :deep(.new-document) { border-color: var(--kiwi); background: var(--kiwi); color: #253000; }
.products-toolbar :deep(.new-document:hover) { border-color: #8bad09; background: #8bad09; color: #253000; }
.products-toolbar :deep(.family-filter), .products-workspace :deep(.family-filter) { min-width: 220px; }
.products-filters { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
.products-workspace :deep(.usage-filter) { min-width: 190px; }
.usage-value { display: inline-flex; align-items: center; gap: .45rem; }
.usage-dot { width: .55rem; height: .55rem; flex: 0 0 auto; border-radius: 50%; }
.usage-dot.usage-sale { background: #2875b6; }
.usage-dot.usage-purchase { background: #c65d16; }
.usage-dot.usage-both { background: #4c6b06; }
.products-workspace :deep(.table-container) { min-height: 0; flex: 1; border: 0; border-radius: 0; }
.products-workspace :deep(.p-datatable-header) { border-color: #e8ecf0; background: #fafbfc; }
.products-workspace :deep(.p-datatable-thead > tr > th) { padding-block: .78rem; color: #596579; background: #f5f7f9; font-size: .95rem; }
.products-workspace :deep(.p-datatable-tbody > tr > td) { padding-block: .72rem; border-color: #eef1f4; font-size: 1rem; }
.products-workspace :deep(.p-datatable-tbody > tr:hover) { background: #fbfdef; }
.products-workspace :deep(.p-tag) { font-size: .72rem; }
.product-stats-card{margin-top:14px;overflow:hidden;border:1px solid #dfe4ea;border-radius:14px;background:#fff;box-shadow:0 5px 18px rgba(30,41,59,.045)}
.stats-header{display:flex;align-items:center;justify-content:space-between;padding:13px 16px;border-bottom:1px solid #e8ecf0}.stats-header h6{margin:0 0 .2rem;color:#344054;font-size:.98rem}.stats-header h6 i{margin-right:.45rem;color:#7d9e0b}.stats-header span{color:#7d8797;font-size:.82rem}.stats-body{padding:14px 16px 18px}.stats-loading{min-height:130px;display:flex;align-items:center;justify-content:center;gap:.55rem;color:#687386}.stats-section-title{margin-bottom:.55rem;color:#6b7565;font-size:.76rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em}.kpi-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.7rem}.kpi-card{display:flex;align-items:center;gap:.7rem;min-width:0;padding:.8rem;border:1px solid #e7eadf;border-radius:9px;background:#fbfcfa}.kpi-icon{display:grid;place-items:center;width:35px;height:35px;flex:0 0 35px;border-radius:9px}.kpi-icon.active{background:#e8f3ff;color:#2875b6}.kpi-icon.physical{background:#e7f5f1;color:#16846e}.kpi-icon.services{background:#f5ebfb;color:#9253b5}.kpi-icon.new{background:#fff3d6;color:#a66c00}.kpi-icon.price{background:#fdeaea;color:#c33f3f}.kpi-icon.quality{background:#fff0e5;color:#c65d16}.kpi-icon.quoted{background:#edf5d9;color:#66880c}.kpi-icon.ordered{background:#e8f3ff;color:#2875b6}.kpi-icon.delivered{background:#e7f5f1;color:#16846e}.kpi-icon.pending{background:#fff3d6;color:#a66c00}.kpi-icon.draft{background:#f5ebfb;color:#9253b5}.kpi-icon.invoiced{background:#eef1f5;color:#667085}.kpi-card small,.kpi-card strong,.kpi-card em{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kpi-card small{color:#788071;font-size:.72rem}.kpi-card strong{margin:.12rem 0;color:#303b32;font-size:1.08rem}.kpi-card em{color:#899184;font-size:.68rem;font-style:normal}.selected-stats{margin-top:1rem;padding-top:1rem;border-top:1px solid #e7eadf}.selected-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:.65rem}.selected-heading b,.selected-heading span{display:block}.selected-heading b{color:#465143;font-size:.9rem}.selected-heading span{margin-top:.15rem;color:#7d8797;font-size:.78rem}
@media(max-width:1200px){.kpi-grid{grid-template-columns:repeat(3,1fr)}}
@media (max-width:700px) { .products-page { min-height: calc(100dvh - 58px); padding: 12px 10px 66px; } .products-header { align-items: flex-start; margin-bottom: 12px; } .products-title p { display: none; } .header-actions :deep(.p-button-label) { display: none; } .workspace-heading small { display: none; } .products-workspace{height:560px;min-height:420px}.kpi-grid{grid-template-columns:1fr}.stats-header span{display:none} }
.stock-btn{min-width:4.2rem;font-weight:700;padding-top:.2rem;padding-bottom:.2rem}.stock-none{color:#9ca3af}
.stock-pop{min-width:260px;display:flex;flex-direction:column;gap:4px}.stock-pop small{color:#6b7280}.stock-pop table{border-collapse:collapse;margin:6px 0;width:100%}
.stock-pop td{padding:5px 4px;border-bottom:1px dotted #e5e7eb;font-size:.82rem}.stock-pop td:last-child{text-align:right;font-weight:700}.stock-pop td i{color:#7d9e0b;margin-right:6px}.stock-pop-strong td{font-weight:800}
.stock-pop-locations th{font-size:.68rem;color:#6b7280;text-align:right;padding:2px 4px;text-transform:uppercase}.stock-pop-locations th:first-child{text-align:left}.stock-pop-locations td:first-child{text-align:left;font-weight:400}.stock-pop-locations th:not(:first-child),.stock-pop-locations td:not(:first-child){text-align:right;width:4.5rem;font-variant-numeric:tabular-nums;padding-left:10px}.stock-pop-locations td:not(:first-child):not(:last-child){font-weight:400}.stock-pop-locations td:first-child b{display:block;font-size:.82rem}.stock-pop-locations td:first-child small{font-size:.7rem}.stock-pop-total{margin-top:6px;font-size:.7rem;font-weight:800;color:#6b7280;text-transform:uppercase}
</style>








<script setup lang="ts">
import { backendUrl } from '@/services/backendUrl';
import DialogNotes from '@/components/dialogs/DialogNotes.vue'
import type { ProductsDTO } from '../../models/ProductsDTO.ts';
import { ref, computed, watch, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import Toolbar from 'primevue/toolbar';
import Menu from 'primevue/menu';
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import Popover from 'primevue/popover';
import Column from 'primevue/column';
import Select from 'primevue/select';
import axios from 'axios';
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { useCompanyStore } from '../../stores/companyStore';
import { useSecurityStore } from '../../stores/securityStore.ts';
import { useAuthStore } from '../../stores/authStore';
import { PERM } from '@/services/Frm_Main/permissions';
import GenericDataTable from '@/components/shared/GenericDataTable.vue';
import AttachmentsDialog from '@/components/attachments/AttachmentsDialog.vue';
import Frm_Product from './Frm_Product.vue';
import ProductImportDialog from './ProductImportDialog.vue';
import { canImportEngineering, canImportMasterData } from '@/services/importSecurity';
import Dlg_ImportarIngenieria from '@/views/Fabricacion/Dlg_ImportarIngenieria.vue';
import Dlg_FichaArticulo from '@/views/Fabricacion/Dlg_FichaArticulo.vue';
import Pn_LabelPrint from './Frm_Etiquetas/Pn_LabelPrint.vue';
import Pn_LabelBulkPrint from './Frm_Etiquetas/Pn_LabelBulkPrint.vue';

const productFormRef = ref();
const productImportRef = ref<InstanceType<typeof ProductImportDialog>>();
const securityStore = useSecurityStore();
const canImportProducts = computed(() => canImportMasterData(securityStore, 'products'));
const canImportIngenieria = computed(() => canImportEngineering(securityStore));
const ingenieriaVisible = ref(false);
const authStore = useAuthStore();
const router = useRouter();
const route = useRoute();
const esFabricacion = computed(() => route.query.from === 'fabricacion');
// Vista compartida Ventas/Compras: el hub origen viaja en ?from=compras.
// Sin query, si el usuario solo tiene Compras, se vuelve a Compras.
const esCompras = computed(() => {
    if (esFabricacion.value) return false;
    if (route.query.from === 'compras') return true;
    if (route.query.from === 'ventas') return false;
    const puedeCompras = authStore.user?.admin === true || securityStore.hasModule('PURCHASES');
    const puedeVentas = authStore.user?.admin === true || securityStore.hasModule('SALES');
    return puedeCompras && !puedeVentas;
});
// Desde el asistente CAD se abre la ficha de un artículo y se vuelve a la misma pieza.
const esCad = computed(() => route.query.cad === '1');
const moduloOrigen = computed(() => esCad.value ? 'Asistente CAD' : esFabricacion.value ? 'Fabricación' : esCompras.value ? 'Compras' : 'Ventas');
function volver() {
    router.push({ name: esCad.value ? 'AsistenteCad' : esFabricacion.value ? 'Fabricacion' : esCompras.value ? 'Compras' : 'Ventas' });
}
// Existencias del catálogo: los mismos totales que Almacén, sólo de los artículos de la página que se ve. Sin Almacén, sin movimientos o sin permiso para consultar existencias no se piden ni se muestran.
interface StockLocation { warehouse: string; location: string; lot: string | null; physical: number; reserved: number; available: number; serialized: number; pending: number }
interface StockSummary { physical: number; reserved: number; available: number; serialized: number; pending: number; serialTracking: boolean; locations?: StockLocation[]; moreLocations?: boolean }
const stockByProduct = ref<Record<string, StockSummary>>({});
const hasStockData = computed(() => Object.keys(stockByProduct.value).length > 0);
const stockPopover = ref();
const stockPopRow = ref<any | null>(null);
let stockLoad = 0;
let stockRows: any[] = [];
const onProductsLoaded = async (rows: any[]) => {
    stockRows = rows ?? [];
    const request = ++stockLoad;
    if (!securityStore.loaded) return; // al recargarse los permisos se vuelve a pasar por aquí
    if (!securityStore.hasPermission(PERM.WAREHOUSE_VIEW)) { stockByProduct.value = {}; return; }
    const ids = (rows ?? []).map((r: any) => r?.pkid).filter((id: any) => Number.isFinite(Number(id))).slice(0, 60);
    if (!ids.length) { stockByProduct.value = {}; return; }
    try {
        const { data } = await axios.get(backendUrl('/WebGetProductsStockSummary'), { params: { ids: ids.join(',') } });
        if (request === stockLoad) stockByProduct.value = data && typeof data === 'object' ? data : {};
    } catch {
        if (request === stockLoad) stockByProduct.value = {}; // el catálogo se usa igual sin esta columna
    }
};
watch(() => securityStore.loaded, (ready) => { if (ready) void onProductsLoaded(stockRows); });
const stockQty = (value: unknown) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 }).format(Number(value ?? 0));
const stockSeverity = (s: StockSummary) => (Number(s.pending) > 0 ? 'warn' : Number(s.available) > 0 ? 'success' : 'danger');
const toggleStock = (event: Event, row: any) => { stockPopRow.value = row; stockPopover.value?.toggle(event); };

const tableRef = ref();
const menuTable = ref();
const menuOptionRegistro = ref();
const productSelected = ref<any>(null);
const confirm = useConfirm();
const toast = useToast();
const companyStore = useCompanyStore();
const showAttachments = ref(false);
const showNotes = ref(false);
const showLabelPrint = ref(false);
const showLabelBulk = ref(false);
const bulkSeed = ref<any>(null);
const openLabelBulk = (seed?: any) => { bulkSeed.value = seed ?? productSelected.value ?? null; showLabelBulk.value = true; };
const tableKey = ref(0);
const products = ref([]);
const selectedFamily = ref<number | null>(null);
const families = ref<any[]>([]);
const usages = [
    { label: 'Solo venta', value: 'sale' },
    { label: 'Solo compra', value: 'purchase' },
    { label: 'Compra y venta', value: 'both' }
];
const selectedUsage = ref<string | null>(null);
const loadFamilies = async () => {
    try {
        const { data } = await axios.get(backendUrl(`/WebGetProductFamilies`), { params: { page: 0, size: 200 } });
        families.value = data?.content ?? data ?? [];
    } catch {
        families.value = [];
    }
};
const applyFamilyFilter = () => { tableRef.value?.refreshWithQuery('', { familyId: selectedFamily.value ?? undefined, usage: selectedUsage.value ?? undefined }); };
watch([selectedFamily, selectedUsage], applyFamilyFilter);
const openMenuTable = (event: Event) => menuTable.value.toggle(event);

const statisticsExpanded = ref(true);
const loadingStatistics = ref(false);
const productStatistics = ref<any>({
    global: { activeCount: 0, physicalCount: 0, serviceCount: 0, newThisYearCount: 0, withoutPriceCount: 0, incompleteCount: 0 },
    selected: null
});
const currency = (value: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0);
const quantity = (value: number) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(Number(value) || 0);
const loadStatistics = async (productId?: number | null) => {
    loadingStatistics.value = true;
    try {
        const suffix = productId ? `?productId=${productId}` : '';
        const response = await fetch(backendUrl(`/WebGetProductStatistics${suffix}`));
        if (!response.ok) throw new Error(await response.text());
        const data = await response.json();
        productStatistics.value = { global: data.global ?? productStatistics.value.global, selected: data.selected ?? null };
    } catch (error) {
        console.error(error);
        productStatistics.value.selected = null;
    } finally {
        loadingStatistics.value = false;
    }
};

onMounted(() => { loadStatistics(); loadFamilies(); const ficha = Number(route.query.ficha); if (esCad.value && Number.isSafeInteger(ficha) && ficha > 0) productFormRef.value?.open(ficha); });
watch(productSelected, value => loadStatistics(value?.pkid ?? null));

const refreshTable = async () => { await tableRef.value?.refresh(); await loadStatistics(productSelected.value?.pkid ?? null); };
const onAttachmentsVisible = (value: boolean) => { showAttachments.value = value; if (!value) refreshTable(); };

const menuItemsTable = computed(() => {

    const items: any[] = [];

    if (securityStore.hasPermission(PERM.PROD_FAMILIES_NAV)) {

        items.push({
            label: 'Familias de Productos',
            icon: 'pi pi-tags',
            command: () => router.push({
                name: 'FamiliasProductos',
                query: { from: 'products' }
            })
        });

        items.push({
            separator: true
        });
    }

    items.push(
        {
            label: 'Refrescar',
            icon: 'pi pi-refresh',
            command: () => refreshTable()
        },
        {
            label: 'Exportar Excel',
            icon: 'pi pi-file-excel',
            command: () => tableRef.value.exportToExcel()
        }
    );

    return items;
});

const noteRequest = {
    table: 'PRODUCT_PRODUCT',
    pkField: 'PRODUCT_PRODUCT_PK_ID',
    field: 'PRODUCT_PRODUCT_DS_NOTES',
    id: -1
}

/** Acceso directo a la ficha técnica del artículo, solo desde Fabricación. */
const showSheet = ref(false);
const sheetProduct = ref<number | null>(null);

const menuItems = computed(() => {

    const items: any[] = [];


    items.push({
        label: 'Ficha del Producto',
        icon: 'pi pi-pencil',
        command: () => editProduct(productSelected.value)
    });

    if (esFabricacion.value && securityStore.hasPermission(PERM.TECHNICAL_SHEETS_VIEW)) {
        items.push({
            label: 'Ficha técnica',
            icon: 'pi pi-file-pdf',
            command: () => { sheetProduct.value = Number(productSelected.value?.pkid); showSheet.value = true; }
        });
    }

    if (securityStore.hasPermission(PERM.PROD_EDIT)) {
        items.push({
            label: 'Imprimir etiqueta',
            icon: 'pi pi-tags',
            command: () => { showLabelPrint.value = true; }
        });
    }



    if (securityStore.hasPermission(PERM.PROD_DELETE)) {

        items.push({
            label: 'Borrar',
            icon: 'pi pi-trash',
            style: 'color: var(--red-500)',
            command: () => deleteProduct()
        });
    };


    if (securityStore.hasPermission(PERM.PROD_NOTES)) {
        if (items.length > 0) {
            items.push({
                separator: true
            });
        }

        items.push({
            label: 'Notas',
            icon: 'pi pi-comments',
            style: 'color: var(--red-500)',
            command: () => openNotes()
        });
    }


    if (securityStore.hasPermission(PERM.PROD_DOCS)) {

        if (items.length > 0) {
            items.push({
                separator: true
            });
        }


        items.push({
            label: 'Documentos',
            icon: 'pi pi-paperclip',
            command: () => openAttachments()
        });
    }



    return items;
});

const openMenu = (event: Event, product: any) => {
    productSelected.value = product;
    menuOptionRegistro.value.toggle(event);
};



function newProduct() {

    productFormRef.value?.open(null);

}



function editProduct(product: ProductsDTO) {

    productFormRef.value?.open(product.pkid);

}



function deleteProduct() {

    // Se fija aquí: lo que se borra es lo que se preguntó, aunque cambie la selección.
    const product = productSelected.value;
    if (!product) return;

    confirm.require({
        message: `¿Estás seguro de que quieres borrar el Producto/Servicio ${product.description}? Esta acción no se puede deshacer.`,
        header: 'Confirmar eliminación',
        icon: 'pi pi-exclamation-triangle',
        rejectProps: {
            label: 'Cancelar',
            severity: 'secondary'
        },
        acceptProps: {
            label: 'Borrar',
            severity: 'danger'
        },
        accept: async () => {
            try {
                const response = await fetch(
                    backendUrl(`/WebDeleteProduct`),
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            pkid: product.pkid
                        })
                    }
                );

                if (!response.ok) {
                    throw new Error('Error al eliminar el Producto/Servicio');
                }

                toast.add({
                    severity: 'success',
                    summary: 'Borrado',
                    detail: 'Producto eliminado correctamente',
                    life: companyStore.companyInfo.toastDuration ?? 3000
                });

                refreshTable();
            } catch (error) {
                console.error(error);

                toast.add({
                    severity: 'error',
                    summary: 'Error',
                    detail: 'No se pudo eliminar el Producto',
                    life: companyStore.companyInfo.toastDuration ?? 3000
                });
            }
        }
    });
}

function openAttachments() {

    showAttachments.value = true;

}







const openNotes = () => {
    if (!productSelected.value) return;
    noteRequest.id = productSelected.value!.pkid;
    showNotes.value = true;
};

</script>
