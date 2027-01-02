<template>
  <main class="process-page">
    <Toast />
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-sliders-h"></i></span>
        <div>
          <span>KiwiKERP / Fabricación / Configuración</span>
          <h1>Procesos de fabricación</h1>
          <p>
            Define revisiones, operaciones, tiempos y dependencias reutilizando
            el maestro de fases.
          </p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button
          label="Fabricación"
          icon="pi pi-arrow-left"
          text
          severity="secondary"
          @click="router.push({ name: 'Fabricacion' })"
        />
      </div>
    </header>

    <section class="table-panel">
      <Toolbar class="maintenance-toolbar">
        <template #start>
          <div class="workspace-heading">
            <span>Directorio de procesos</span>
            <small>Consulta las revisiones, operaciones y dependencias configuradas.</small>
          </div>
        </template>
        <template #end>
          <Button
            v-if="canEdit"
            class="new-document"
            label="Nuevo proceso"
            icon="pi pi-plus"
            size="small"
            @click="openNew"
          />
        </template>
      </Toolbar>
      <GenericDataTable
        ref="processTable"
        endpoint="WebGetManufacturingProcesses"
        dataKey="pkid"
        :requestConfig="auth.portalRequestConfig"
        :showPaginator="true"
        :filterable="true"
        :showActions="true"
        :pageSize="10"
        :pageSizeOptions="[10, 25, 50]"
        @load-error="loadError"
      >
        <template #headerActions>
          <Button
            icon="pi pi-refresh"
            text
            rounded
            title="Refrescar"
            @click="processTable?.refresh?.(false)"
          />
          <Button
            icon="pi pi-ellipsis-v"
            text
            rounded
            title="Más acciones"
            @click="openTableMenu($event)"
          />
          <Menu ref="tableMenu" :model="tableMenuItems" popup />
        </template>
        <Column field="code" header="Código" sortable style="width: 270px; min-width: 270px"
          ><template #body="{ data }"
            ><strong class="process-code">{{ data.code }}</strong></template
          ></Column
        >
        <Column
          field="description"
          header="Descripción"
          sortable
          style="min-width: 200px"
        ><template #body="{ data }"
          ><span class="process-description">{{ data.description }}</span></template
        ></Column>
        <Column field="currentRevision" header="Revisión" style="width: 100px"
          ><template #body="{ data }">{{
            data.currentRevision || "—"
          }}</template></Column
        >
        <Column
          field="currentStatus"
          header="Estado revisión"
          style="width: 145px"
          ><template #body="{ data }"
            ><span
              :class="[
                'status-pill',
                String(data.currentStatus || '').toLowerCase(),
              ]"
              >{{ statusLabel(data.currentStatus) }}</span
            ></template
          ></Column
        >
        <Column
          field="operationCount"
          header="Operaciones"
          style="width: 115px"
        />
        <Column
          field="revisionCount"
          header="Revisiones"
          style="width: 105px"
        />
        <Column field="active" header="Proceso" style="width: 100px"
          ><template #body="{ data }"
            ><span
              :class="['status-pill', data.active ? 'active' : 'inactive']"
              >{{ data.active ? "Activo" : "Inactivo" }}</span
            ></template
          ></Column
        >
        <Column header="Acciones" style="width: 85px"
          ><template #body="{ data }"
            ><div class="row-actions">
              <Button
                icon="pi pi-ellipsis-v"
                text
                rounded
                title="Acciones del proceso"
                @click="openRowMenu($event, data)"
              /></div></template
        ></Column>
      </GenericDataTable>
      <Menu ref="rowMenu" :model="rowMenuItems" popup />
      <Dlg_ProductosProceso ref="productsDialog" />
      <Dlg_DivisionLotes ref="splitDialog" />
      <AttachmentsDialog
        v-model:visible="showProcessDocuments"
        moduleFolder="ATTACHEMENTS_MANUFACTURINGPROCESSES_DOCUMENTS"
        :title="`Documentos del proceso ${selectedProcess?.code ?? ''}`"
        :entityId="selectedProcess?.pkid || 0"
        accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
        :maxFileSize="15728640"
      />
    </section>

    <Dialog
      v-model:visible="dialogVisible"
      modal
      :header="
        form.pkid ? 'Proceso de fabricación' : 'Nuevo proceso de fabricación'
      "
      :style="{ width: '98vw', maxWidth: '1840px', height: '94vh' }"
      :contentStyle="{
        flex: '1 1 0',
        minHeight: '0',
        overflow: 'auto',
      }"
      class="kiwik-dialog process-dialog"
    >
      <div class="process-form">
        <section class="identity-grid">
          <FloatLabel variant="on"
            ><InputText
              id="processCode"
              v-model="form.code"
              maxlength="50"
              :disabled="Boolean(form.pkid)"
            /><label for="processCode">Código *</label></FloatLabel
          >
          <FloatLabel variant="on"
            ><InputText
              id="processDescription"
              v-model="form.description"
              maxlength="145"
            /><label for="processDescription">Descripción *</label></FloatLabel
          >
          <Button
            :label="form.notes ? 'Editar notas' : 'Añadir notas'"
            icon="pi pi-file-edit"
            outlined
            severity="secondary"
            @click="notesVisible = true"
          />
        </section>

        <section class="revision-card">
          <div class="section-heading">
            <div>
              <i class="pi pi-history"></i
              ><span
                ><strong>Revisión del proceso</strong
                ><small
                  >Una revisión vigente no se modifica; se crea otra para
                  conservar el histórico.</small
                ></span
              >
            </div>
            <div class="revision-actions">
              <Select
                v-model="selectedRevisionId"
                :options="form.revisions"
                optionLabel="revision"
                optionValue="pkid"
                placeholder="Seleccionar revisión"
                :disabled="!form.pkid"
                @change="selectStoredRevision"
              /><Button
                v-if="canEdit"
                label="Nueva revisión"
                icon="pi pi-plus"
                outlined
                @click="newRevision"
              />
            </div>
          </div>
          <div class="revision-grid">
            <FloatLabel variant="on"
              ><InputText
                id="revisionCode"
                v-model="revision.revision"
                :disabled="!editable"
              /><label for="revisionCode">Revisión *</label></FloatLabel
            >
            <FloatLabel variant="on"
              ><Select
                id="revisionStatus"
                v-model="revision.status"
                :options="revisionStatuses"
                :optionDisabled="(option: { value: string }) => option.value !== 'DRAFT' && option.value !== revision.status && !canPublish"
                optionLabel="label"
                optionValue="value"
                :disabled="!editable"
              /><label for="revisionStatus">Estado *</label></FloatLabel
            >
            <FloatLabel variant="on" class="date-field"
              ><DatePicker
                id="validFrom"
                v-model="revision.validFrom"
                dateFormat="dd/mm/yy"
                showIcon
                iconDisplay="input"
                :manualInput="false"
                fluid
                :disabled="!editable"
              /><label for="validFrom">Válida desde</label></FloatLabel
            >
            <FloatLabel variant="on" class="date-field"
              ><DatePicker
                id="validTo"
                v-model="revision.validTo"
                dateFormat="dd/mm/yy"
                showIcon
                iconDisplay="input"
                :manualInput="false"
                fluid
                :disabled="!editable"
              /><label for="validTo">Válida hasta</label></FloatLabel
            >
            <FloatLabel variant="on" class="change-description"
              ><InputText
                id="changeDescription"
                v-model="revision.changeDescription"
                :disabled="!editable"
              /><label for="changeDescription"
                >Motivo / descripción del cambio</label
              ></FloatLabel
            >
          </div>
          <Message v-if="editable && centerProblems.length" :severity="blockedByCenter ? 'error' : 'warn'" :closable="false" icon="pi pi-building">
            <div class="center-problems">
              <span>{{ blockedByCenter ? "No se puede publicar" : revision.status === "ACTIVE" ? "Revisa antes de publicar" : "Puedes guardarla como borrador, pero no publicarla" }}: {{ centerProblems.length === 1 ? "una fase no tiene" : `${centerProblems.length} fases no tienen` }} un centro de trabajo válido.</span>
              <Button v-for="x in centerProblems.slice(0, 8)" :key="x.step.clientKey || x.step.sequence" :label="`${x.step.sequence} ${phaseName(x.step.phaseId)}: ${x.problem.toLowerCase()}${x.maybe ? ' (opcional)' : ''}`" size="small" outlined severity="secondary" @click="openOperationConfiguration(x.step)" />
              <small v-if="centerProblems.length > 8">y {{ centerProblems.length - 8 }} más</small>
              <small v-if="centerProblems.some((x) => x.maybe)">Una opcional no lo necesita si todos los artículos de la ruta la omiten.</small>
            </div>
          </Message>
          <Message v-if="!editable" severity="info" :closable="false"
            >Esta revisión está
            {{ statusLabel(revision.status).toLowerCase() }} y se muestra sólo
            para consulta. Crea una revisión nueva para cambiarla.</Message
          >
        </section>

        <section
          class="flow-card flow-editor"
          :class="{ 'is-expanded': flowExpanded }"
        >
          <div class="section-heading">
            <div>
              <i class="pi pi-sitemap"></i
              ><span
                ><strong>Diseño del flujo de fabricación</strong
                ><small
                  >Las fases de una misma columna trabajan en paralelo; una fase
                  con varias predecesoras espera a que terminen todas.</small
                ></span
              >
            </div>
            <div class="section-heading-actions">
              <Button
                :label="flowExpanded ? 'Cerrar ruta completa' : 'Ver ruta completa'"
                :icon="flowExpanded ? 'pi pi-window-minimize' : 'pi pi-window-maximize'"
                outlined
                severity="secondary"
                :disabled="!revision.operations.length"
                @click="toggleFullRoute"
              />
              <Button
                label="Reporte de fases"
                icon="pi pi-file-pdf"
                outlined
                :disabled="!revision.operations.length"
                @click="generatePhaseReport"
              />
              <Button
                label="Añadir fase inicial"
                icon="pi pi-plus"
                :disabled="!editable"
                @click="addInitialOperation"
              />
            </div>
          </div>
          <div v-if="!revision.operations.length" class="empty-state">
            <i class="pi pi-sitemap"></i
            ><strong>Añade la primera fase del proceso</strong
            ><span
              >Después podrás crear ramas simultáneas y volver a unirlas mediante
              sus dependencias.</span
            >
          </div>
          <div v-else>
            <div class="flow-tools-row">
              <div class="flow-legend">
                <span><i class="pi pi-arrows-h"></i> Columnas: dependencia</span>
                <span><i class="pi pi-sitemap"></i> Misma columna: paralelo</span>
                <span><i class="pi pi-link"></i> Varias entradas: unión AND</span>
              </div>
              <div class="flow-zoom" aria-label="Controles de zoom de la ruta">
                <Button
                  icon="pi pi-minus"
                  text
                  rounded
                  severity="secondary"
                  title="Alejar"
                  aria-label="Alejar ruta"
                  :disabled="flowZoom <= 0.5"
                  @click="changeFlowZoom(-0.1)"
                />
                <span>{{ Math.round(flowZoom * 100) }} %</span>
                <Button
                  icon="pi pi-plus"
                  text
                  rounded
                  severity="secondary"
                  title="Acercar"
                  aria-label="Acercar ruta"
                  :disabled="flowZoom >= 1.5"
                  @click="changeFlowZoom(0.1)"
                />
                <Button
                  label="100 %"
                  icon="pi pi-refresh"
                  text
                  severity="secondary"
                  @click="setFlowZoom(1)"
                />
                <Button
                  label="Ajustar"
                  icon="pi pi-expand"
                  outlined
                  severity="secondary"
                  @click="fitFlowRoute"
                />
              </div>
            </div>
            <div ref="flowBoard" class="flow-board">
              <div
                ref="flowCanvas"
                class="flow-canvas"
                :style="{ transform: `scale(${flowZoom})` }"
              >
                <svg
                  class="flow-connections"
                  :width="flowCanvasSize.width"
                  :height="flowCanvasSize.height"
                  :viewBox="`0 0 ${flowCanvasSize.width} ${flowCanvasSize.height}`"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="flow-arrow-head"
                      markerWidth="8"
                      markerHeight="8"
                      refX="7"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M 0 0 L 8 4 L 0 8 z" />
                    </marker>
                  </defs>
                  <g
                    v-for="connection in flowConnections"
                    :key="connection.key"
                    :class="{
                      'is-highlighted': isHighlightedConnection(connection),
                      'is-muted': isMutedConnection(connection),
                    }"
                  >
                    <path
                      class="flow-connection-halo"
                      :d="connection.path"
                    />
                    <path
                      class="flow-connection-line"
                      :d="connection.path"
                      marker-end="url(#flow-arrow-head)"
                    />
                  </g>
                </svg>
                <div ref="flowOrigin" class="flow-origin">
                  <i class="pi pi-cog"></i><strong>Proceso</strong>
                </div>
                <template
                  v-for="(level, levelIndex) in operationLevels"
                  :key="levelIndex"
                >
                  <div class="flow-column">
                    <small>{{
                      levelIndex === 0 ? "Inicio" : `Etapa ${levelIndex + 1}`
                    }}</small>
                    <div class="flow-column-nodes">
                      <article
                        v-for="operation in level"
                        :key="operation.clientKey || operation.pkid || operation.sequence"
                        :ref="(element) => setOperationNodeRef(operation, element)"
                        class="flow-operation"
                        :class="{
                          'has-no-center': editable && !!centerProblem(operation, workCenters),
                          'is-path-highlighted':
                            highlightedOperationSequences.has(operation.sequence),
                        }"
                        :data-operation-sequence="operation.sequence"
                        @mouseenter="highlightedOperationSequence = operation.sequence"
                        @mouseleave="highlightedOperationSequence = null"
                      >
                      <div class="flow-operation-title">
                        <span class="flow-sequence">{{ operation.sequence }}</span>
                        <Select
                          v-model="operation.phaseId"
                          :options="phases"
                          optionLabel="displayName"
                          optionValue="pkid"
                          placeholder="Seleccionar fase"
                          filter
                          :disabled="!editable"
                          @change="phaseChanged(operation)"
                        />
                        <span v-if="operation.optional" class="optional-operation-badge"
                          >Opcional</span
                        >
                      </div>
                      <em v-if="operation.predecessorSequences?.length">
                        <i class="pi pi-link"></i> Tras
                        {{ operation.predecessorSequences.join(", ") }}
                      </em>
                      <em v-else><i class="pi pi-play"></i> Inicio libre</em>
                      <div class="flow-node-actions">
                        <Button
                          label="Configurar"
                          icon="pi pi-cog"
                          size="small"
                          text
                          @click="openOperationConfiguration(operation)"
                        />
                        <template v-if="editable">
                        <Button
                          label="Después"
                          icon="pi pi-arrow-right"
                          size="small"
                          outlined
                          @click="addDependentOperation(operation)"
                        />
                        <Button
                          label="En paralelo"
                          icon="pi pi-sitemap"
                          size="small"
                          text
                          @click="addParallelOperation(operation)"
                        />
                        <Button
                          icon="pi pi-trash"
                          size="small"
                          text
                          rounded
                          severity="danger"
                          title="Eliminar fase"
                          aria-label="Eliminar fase"
                          @click="removeOperationByReference(operation)"
                        />
                        </template>
                      </div>
                      </article>
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </section>

      </div>
      <template #footer
        ><div class="dialog-footer">
          <Button
            label="Cerrar"
            text
            severity="secondary"
            @click="dialogVisible = false"
          /><Button
            label="Guardar proceso"
            icon="pi pi-check"
            :loading="saving"
:disabled="!editable || blockedByCenter"
            :title="blockedByCenter ? 'Pon un centro válido en cada fase, o guárdala como borrador' : undefined"
            @click="saveProcess"
          /></div
      ></template>
    </Dialog>

    <Dialog
      v-model:visible="operationConfigurationVisible"
      modal
      :header="`Configuración de fase ${selectedOperation?.sequence || ''}`"
      :style="{ width: 'min(980px,96vw)' }"
      class="kiwik-dialog operation-configuration-dialog"
    >
      <div v-if="selectedOperation" class="operation-configuration">
        <div class="operation-configuration__heading">
          <span class="flow-sequence">{{ selectedOperation.sequence }}</span>
          <div>
            <strong>{{ phaseName(selectedOperation.phaseId) }}</strong>
            <small
              >El orden lo determinan las dependencias, no el número de la
              fase.</small
            >
          </div>
        </div>
        <div class="operation-configuration__main">
          <FloatLabel variant="on" class="configuration-description">
            <InputText
              id="operationDescription"
              v-model="selectedOperation.description"
              maxlength="145"
              :disabled="!editable"
            />
            <label for="operationDescription">Descripción en este proceso</label>
          </FloatLabel>
          <FloatLabel variant="on">
            <Select
              id="operationCenter"
              v-model="selectedOperation.preferredWorkCenterId"
              :options="workCenters"
              optionLabel="displayName"
              optionValue="pkid"
              showClear
              filter
              :disabled="!editable"
            />
            <label for="operationCenter">Centro de trabajo preferente</label>
          </FloatLabel>
          <FloatLabel variant="on" class="configuration-dependencies">
            <MultiSelect
              id="operationDependencies"
              v-model="selectedOperation.predecessorSequences"
              :options="dependencyOptions(selectedOperation)"
              optionLabel="label"
              optionValue="value"
              display="chip"
              :disabled="!editable"
            />
            <label for="operationDependencies">Depende de</label>
          </FloatLabel>
        </div>
        <div class="operation-configuration__times">
          <FloatLabel variant="on">
            <InputNumber
              v-model="selectedOperation.setupMinutes"
              :min="0"
              :maxFractionDigits="2"
              :disabled="!editable"
            />
            <label>Preparación (min)</label>
          </FloatLabel>
          <FloatLabel variant="on">
            <InputNumber
              v-model="selectedOperation.unitMinutes"
              :min="0"
              :maxFractionDigits="2"
              :disabled="!editable"
            />
            <label>Por unidad (min)</label>
          </FloatLabel>
          <FloatLabel variant="on">
            <InputNumber
              v-model="selectedOperation.waitMinutes"
              :min="0"
              :maxFractionDigits="2"
              :disabled="!editable"
            />
            <label>Espera (min)</label>
          </FloatLabel>
          <label
            class="operation-wait-mandatory"
            title="Si está marcada, taller no podrá iniciar la fase siguiente hasta que pase la espera (secado, curado, enfriado...), contada desde el fin real de esta fase. Si no, es solo un margen de planificación y se puede adelantar."
          >
            <Checkbox
              v-model="selectedOperation.waitMandatory"
              binary
              :disabled="!editable || !Number(selectedOperation.waitMinutes)"
            />
            Espera obligatoria
          </label>
          <Message v-if="Number(selectedOperation.waitMinutes) > 0 && !selectedOperation.waitMandatory" severity="warn" size="small" variant="simple" icon="pi pi-exclamation-triangle">
            Sin marcarla, el taller podrá iniciar la fase siguiente sin esperar.
          </Message>
          <FloatLabel variant="on">
            <InputNumber
              v-model="selectedOperation.subcontractMinutes"
              :min="0"
              :maxFractionDigits="2"
              :disabled="!editable"
            />
            <label>Subcontratación (min)</label>
          </FloatLabel>
          <FloatLabel variant="on">
            <InputNumber
              v-model="selectedOperation.requiredOperators"
              :min="1"
              :max="50"
              :maxFractionDigits="0"
              :disabled="!editable"
              v-tooltip.top="'Personas que deben estar presentes a la vez durante toda la fase. No puede superar el máximo de operarios de la máquina.'"
            />
            <label>Operarios necesarios</label>
          </FloatLabel>
        </div>
        <div class="operation-configuration__tests">
          <b>Tiempo de ensayo, incluido en la duración</b>
          <div class="operation-configuration__times">
            <FloatLabel variant="on">
              <InputNumber v-model="selectedOperation.testFixedMinutes" inputId="testFixed" :min="0" :maxFractionDigits="2" :invalid="!!testProblem" :disabled="!editable" />
              <label for="testFixed">Ensayo fijo (min)</label>
            </FloatLabel>
            <FloatLabel variant="on">
              <InputNumber v-model="selectedOperation.testUnitMinutes" inputId="testUnit" :min="0" :maxFractionDigits="2" :invalid="!!testProblem" :disabled="!editable" />
              <label for="testUnit">Ensayo por unidad (min)</label>
            </FloatLabel>
          </div>
          <Message v-if="testProblem" severity="error" size="small" variant="simple">{{ testProblem }}</Message>
          <small>No alarga la operación: dice qué parte de la preparación y del tiempo por unidad es ensayo. Si varias pruebas se hacen a la vez, indica el tiempo real, no la suma. Vacío, no se desglosa. La espera del inspector o del laboratorio no va aquí.</small>
        </div>
        <small class="operators-hint">
          Una máquina trabaja en una orden a la vez. «Operarios necesarios» son las personas que esa fase ocupa a la vez; el planificador
          las reserva en esa máquina y no puede asignar al mismo operario a dos sitios a la vez. El tiempo indicado no se acorta por sumar operarios.
        </small>
        <FloatLabel variant="on">
          <Textarea
            id="operationInstructions"
            v-model="selectedOperation.instructions"
            rows="4"
            class="w-full"
            :disabled="!editable"
          />
          <label for="operationInstructions">Instrucciones de trabajo</label>
        </FloatLabel>
        <div class="operation-configuration__flags">
          <label>
            <Checkbox
              v-model="selectedOperation.optional"
              binary
              :disabled="!editable || selectedOperation.qualityControl"
            />
            Fase opcional según el producto
          </label>
          <label>
            <Checkbox
              v-model="selectedOperation.qualityControl"
              binary
              :disabled="!editable || selectedOperation.optional"
            />
            Requiere control de calidad
          </label>
        </div>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <Button
            :label="editable ? 'Aplicar' : 'Cerrar'"
            icon="pi pi-check"
            @click="operationConfigurationVisible = false"
          />
        </div>
      </template>
    </Dialog>

    <Dlg_RutasSinCentro ref="noCenterDialog" @open="openEdit" />
    <Dialog
      v-model:visible="notesVisible"
      modal
      header="Notas del proceso"
      :style="{ width: 'min(720px,94vw)' }"
      class="kiwik-dialog"
      ><Textarea v-model="form.notes" rows="8" class="w-full" /><template
        #footer
        ><div class="dialog-footer">
          <Button
            label="Aceptar"
            icon="pi pi-check"
            @click="notesVisible = false"
          /></div></template
    ></Dialog>
  </main>
</template>

<script setup lang="ts">
import { centerProblem, routeCenterProblems } from "@/services/Fabricacion/routeCenters";
import Dlg_RutasSinCentro from "./Dlg_RutasSinCentro.vue";
import { testTimeProblem } from "@/services/Fabricacion/phaseQuality";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { useRoute, useRouter } from "vue-router";
import axios from "axios";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import Toast from "primevue/toast";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import Dlg_ProductosProceso from "./Dlg_ProductosProceso.vue";
import Dlg_DivisionLotes from "./Dlg_DivisionLotes.vue";
import AttachmentsDialog from "@/components/attachments/AttachmentsDialog.vue";
import { backendUrl } from "@/services/backendUrl";
import {
  buildReportPdf,
  type ReportRow,
  type ReportVisual,
} from "@/services/Informes/reportEngine";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";

type Operation = {
  pkid?: number | null;
  clientKey?: string;
  sequence: number;
  phaseId: number | null;
  description: string;
  preferredWorkCenterId: number | null;
  setupMinutes: number | null;
  unitMinutes: number | null;
  waitMinutes: number | null;
  waitMandatory: boolean;
  subcontractMinutes: number | null;
  testFixedMinutes: number | null;
  testUnitMinutes: number | null;
  requiredOperators: number;
  instructions: string;
  qualityControl: boolean;
  optional: boolean;
  predecessorSequences: number[];
  phaseCode?: string;
  phaseDescription?: string;
  preferredWorkCenterName?: string;
};
type Revision = {
  pkid: number | null;
  revision: string;
  status: string;
  validFrom: Date | null;
  validTo: Date | null;
  changeDescription: string;
  operations: Operation[];
};
type FlowConnection = {
  key: string;
  path: string;
  sourceSequence: number | null;
  targetSequence: number;
};
const router = useRouter(),
  route = useRoute(),
  auth = useAuthStore(),
  companyStore = useCompanyStore(),
  confirm = useConfirm(),
  toast = useToast();
const processTable = ref<any>(),
  flowBoard = ref<HTMLElement | null>(null),
  flowCanvas = ref<HTMLElement | null>(null),
  flowOrigin = ref<HTMLElement | null>(null),
  dialogVisible = ref(false),
  operationConfigurationVisible = ref(false),
  notesVisible = ref(false),
  saving = ref(false),
  deletingProcessId = ref<number | null>(null),
  selectedRevisionId = ref<number | null>(null);
const productsDialog = ref<any>(null);
const splitDialog = ref<any>(null);
const showProcessDocuments = ref(false);
const tableMenu = ref(),
  rowMenu = ref(),
  selectedProcess = ref<any>(null);
const flowConnections = ref<FlowConnection[]>([]);
const highlightedOperationSequence = ref<number | null>(null);
const flowExpanded = ref(false);
const flowZoom = ref(1);
const flowCanvasSize = reactive({ width: 1, height: 1 });
const operationNodeElements = new Map<number, HTMLElement>();
let flowLayoutFrame: number | null = null;
let flowResizeObserver: ResizeObserver | null = null;
const selectedOperation = ref<Operation | null>(null);
const testProblem = computed(() => {
  const o = selectedOperation.value;
  return o ? testTimeProblem(o.setupMinutes, o.unitMinutes, o.testFixedMinutes, o.testUnitMinutes) : "";
});
const revisionReadOnly = ref(false);
const phases = ref<any[]>([]),
  workCenters = ref<any[]>([]);
const form = reactive<any>({
  pkid: null,
  code: "",
  description: "",
  notes: "",
  active: true,
  revisions: [],
});
const revision = reactive<Revision>(blankRevision());
/** Fases sin dónde hacerse: en borrador avisan; para publicar, lo impiden. El Back comprueba lo mismo. */
const centerProblems = computed(() => routeCenterProblems(revision.operations, workCenters.value));
const blockedByCenter = computed(() => revision.status === "ACTIVE" && centerProblems.value.some((x) => !x.maybe));
const noCenterDialog = ref<any>(null);
const revisionStatuses = [
  { label: "Borrador", value: "DRAFT" },
  { label: "Vigente", value: "ACTIVE" },
  { label: "Obsoleta", value: "OBSOLETE" },
];
const security = useSecurityStore();
const canEdit = computed(() => security.hasPermission(PERM.MANUFACTURING_PHASES));
const canPublish = computed(() => security.hasPermission(PERM.MANUFACTURING_PUBLISH));
const editable = computed(() => canEdit.value && !revisionReadOnly.value);
function blankRevision(code = "01"): Revision {
  return {
    pkid: null,
    revision: code,
    status: "DRAFT",
    validFrom: null,
    validTo: null,
    changeDescription: "",
    operations: [],
  };
}
function blankOperation(sequence: number): Operation {
  return {
    clientKey: `new-${Date.now()}-${Math.random()}`,
    pkid: null,
    sequence,
    phaseId: null,
    description: "",
    preferredWorkCenterId: null,
    setupMinutes: null,
    unitMinutes: null,
    waitMinutes: null,
    waitMandatory: false,
    subcontractMinutes: null,
    testFixedMinutes: null,
    testUnitMinutes: null,
    requiredOperators: 1,
    instructions: "",
    qualityControl: false,
    optional: false,
    predecessorSequences: [],
  };
}
function applyRevision(value: any) {
  Object.assign(
    revision,
    blankRevision(),
    JSON.parse(JSON.stringify(value || blankRevision())),
  );
  revision.operations = (revision.operations || []).map((op: any) => ({
    ...blankOperation(op.sequence || 10),
    ...op,
    predecessorSequences: op.predecessorSequences || [],
  }));
  revision.validFrom = parseDate(revision.validFrom);
  revision.validTo = parseDate(revision.validTo);
  selectedRevisionId.value = revision.pkid;
  revisionReadOnly.value = Boolean(
    revision.pkid && revision.status !== "DRAFT",
  );
}
function parseDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}
function formatDate(value: Date | null): string | null {
  if (!value) return null;
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function resetForm() {
  Object.assign(form, {
    pkid: null,
    code: "",
    description: "",
    notes: "",
    active: true,
    revisions: [],
  });
  applyRevision(blankRevision());
}
const statusLabel = (value: string) =>
  (({ DRAFT: "Borrador", ACTIVE: "Vigente", OBSOLETE: "Obsoleta" }) as any)[
    value
  ] || "Sin revisión";
const phaseName = (id: number | null) =>
  phases.value.find((item) => item.pkid === id)?.description ||
  "Fase pendiente";
const phaseFor = (operation: Operation) =>
  phases.value.find((item) => item.pkid === operation.phaseId);
const workCenterName = (id: number | null) =>
  workCenters.value.find((item) => item.pkid === id)?.name || "";
const dependencyOptions = (current: Operation) =>
  revision.operations
    .filter((item) => item !== current && item.sequence)
    .map((item) => ({
      label: `${item.sequence} · ${phaseName(item.phaseId)}`,
      value: item.sequence,
    }));
const operationLevels = computed(() => {
  const remaining = [...revision.operations],
    placed = new Set<number>(),
    levels: Operation[][] = [];
  while (remaining.length) {
    const level = remaining
      .filter((op) =>
        (op.predecessorSequences || []).every((seq) => placed.has(seq)),
      )
      .sort((left, right) => {
        const leftParents = left.predecessorSequences || [];
        const rightParents = right.predecessorSequences || [];
        const leftParent = leftParents.length ? Math.min(...leftParents) : -1;
        const rightParent = rightParents.length ? Math.min(...rightParents) : -1;
        return leftParent - rightParent || left.sequence - right.sequence;
      });
    if (!level.length) {
      levels.push(remaining.splice(0));
      break;
    }
    levels.push(level);
    level.forEach((op) => placed.add(op.sequence));
    level.forEach((op) => remaining.splice(remaining.indexOf(op), 1));
  }
  return levels;
});
function setOperationNodeRef(operation: Operation, element: unknown) {
  if (element instanceof HTMLElement) {
    operationNodeElements.set(operation.sequence, element);
  } else {
    operationNodeElements.delete(operation.sequence);
  }
}
type FlowRect = Pick<DOMRect, "left" | "right" | "top" | "width" | "height">;
function layoutFlowRect(element: HTMLElement, canvas: HTMLElement): FlowRect {
  let left = 0;
  let top = 0;
  let current: HTMLElement | null = element;
  while (current && current !== canvas) {
    left += current.offsetLeft;
    top += current.offsetTop;
    current = current.offsetParent as HTMLElement | null;
  }
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  return { left, right: left + width, top, width, height };
}
function connectionPath(
  source: FlowRect,
  target: FlowRect,
  laneIndex = 0,
  laneCount = 1,
): string {
  const startX = source.right + 1;
  const startY = source.top + source.height / 2;
  const endX = target.left - 8;
  const endY = target.top + target.height / 2;
  const availableWidth = Math.max(32, endX - startX - 16);
  const middleX =
    startX + 8 + (availableWidth * (laneIndex + 1)) / (laneCount + 1);
  return `M ${startX} ${startY} H ${middleX} V ${endY} H ${endX}`;
}
const highlightedOperationSequences = computed(() => {
  const selectedSequence = highlightedOperationSequence.value;
  const highlighted = new Set<number>();
  if (selectedSequence === null) return highlighted;

  const operationsBySequence = new Map(
    revision.operations.map((operation) => [operation.sequence, operation]),
  );
  const successorsBySequence = new Map<number, number[]>();
  revision.operations.forEach((operation) => {
    (operation.predecessorSequences || []).forEach((predecessorSequence) => {
      const successors = successorsBySequence.get(predecessorSequence) || [];
      successors.push(operation.sequence);
      successorsBySequence.set(predecessorSequence, successors);
    });
  });

  const collectPredecessors = (sequence: number) => {
    if (highlighted.has(sequence)) return;
    highlighted.add(sequence);
    const operation = operationsBySequence.get(sequence);
    (operation?.predecessorSequences || []).forEach(collectPredecessors);
  };
  const collectSuccessors = (sequence: number) => {
    if (highlighted.has(sequence) && sequence !== selectedSequence) return;
    highlighted.add(sequence);
    (successorsBySequence.get(sequence) || []).forEach(collectSuccessors);
  };

  collectPredecessors(selectedSequence);
  collectSuccessors(selectedSequence);
  return highlighted;
});
function isHighlightedConnection(connection: FlowConnection): boolean {
  const highlighted = highlightedOperationSequences.value;
  return (
    highlightedOperationSequence.value !== null &&
    highlighted.has(connection.targetSequence) &&
    (connection.sourceSequence === null ||
      highlighted.has(connection.sourceSequence))
  );
}
function isMutedConnection(connection: FlowConnection): boolean {
  return (
    highlightedOperationSequence.value !== null &&
    !isHighlightedConnection(connection)
  );
}
function updateFlowConnections() {
  const canvas = flowCanvas.value;
  const origin = flowOrigin.value;
  if (!canvas || !origin || !dialogVisible.value) {
    flowConnections.value = [];
    return;
  }
  flowCanvasSize.width = Math.max(canvas.scrollWidth, canvas.clientWidth, 1);
  flowCanvasSize.height = Math.max(canvas.scrollHeight, canvas.clientHeight, 1);
  const originRect = layoutFlowRect(origin, canvas);
  const connections: FlowConnection[] = [];
  const laneBySequence = new Map<number, { index: number; count: number }>();
  operationLevels.value.forEach((level) =>
    level.forEach((operation, index) =>
      laneBySequence.set(operation.sequence, { index, count: level.length }),
    ),
  );
  revision.operations.forEach((operation) => {
    const target = operationNodeElements.get(operation.sequence);
    if (!target) return;
    const targetRect = layoutFlowRect(target, canvas);
    const predecessors = operation.predecessorSequences || [];
    if (!predecessors.length) {
      connections.push({
        key: `origin-${operation.sequence}`,
        path: connectionPath(originRect, targetRect),
        sourceSequence: null,
        targetSequence: operation.sequence,
      });
      return;
    }
    predecessors.forEach((predecessorSequence) => {
      const source = operationNodeElements.get(predecessorSequence);
      if (!source) return;
      const lane = laneBySequence.get(predecessorSequence) || {
        index: 0,
        count: 1,
      };
      connections.push({
        key: `${predecessorSequence}-${operation.sequence}`,
        path: connectionPath(
          layoutFlowRect(source, canvas),
          targetRect,
          lane.index,
          lane.count,
        ),
        sourceSequence: predecessorSequence,
        targetSequence: operation.sequence,
      });
    });
  });
  flowConnections.value = connections;
}
function scheduleFlowConnections() {
  nextTick(() => {
    if (flowLayoutFrame !== null) cancelAnimationFrame(flowLayoutFrame);
    flowLayoutFrame = requestAnimationFrame(() => {
      flowLayoutFrame = requestAnimationFrame(() => {
        flowLayoutFrame = null;
        updateFlowConnections();
      });
    });
  });
}
function setFlowZoom(value: number) {
  flowZoom.value = Math.min(1.5, Math.max(0.5, Number(value.toFixed(2))));
  scheduleFlowConnections();
}
function changeFlowZoom(delta: number) {
  setFlowZoom(flowZoom.value + delta);
}
async function fitFlowRoute() {
  const board = flowBoard.value;
  const canvas = flowCanvas.value;
  if (!board || !canvas) return;
  const horizontalScale =
    (board.clientWidth - 48) / Math.max(canvas.scrollWidth, 1);
  const verticalScale =
    (board.clientHeight - 48) / Math.max(canvas.scrollHeight, 1);
  setFlowZoom(Math.min(1, horizontalScale, verticalScale));
  await nextTick();
  board.scrollTo({ left: 0, top: 0, behavior: "smooth" });
}
async function toggleFullRoute() {
  flowExpanded.value = !flowExpanded.value;
  await nextTick();
  scheduleFlowConnections();
  if (flowExpanded.value) {
    flowBoard.value?.scrollTo({ left: 0, top: 0 });
  }
}
async function loadCatalogs() {
  const [phaseResponse, centerResponse] = await Promise.all([
    axios.get(backendUrl("/WebGetManufacturingPhases"), {
      ...auth.portalRequestConfig(),
      params: { page: 0, size: 500 },
    }),
    axios.get(backendUrl("/WebGetManufacturingWorkCenters"), {
      ...auth.portalRequestConfig(),
      params: { page: 0, size: 500, activeOnly: true },
    }),
  ]);
  phases.value = (phaseResponse.data.content || [])
    .filter((item: any) => item.active)
    .map((item: any) => ({
      ...item,
      displayName: `${item.code} — ${item.description}`,
    }));
  workCenters.value = (centerResponse.data.content || []).map((item: any) => ({
    ...item,
    displayName: `${item.code} — ${item.name}`,
  }));
}
async function openNew() {
  resetForm();
  dialogVisible.value = true;
  await loadCatalogs();
}
async function openEdit(row: any) {
  try {
    await loadCatalogs();
    const { data } = await axios.get(
      backendUrl(`/WebGetManufacturingProcess/${row.pkid}`),
      auth.portalRequestConfig(),
    );
    Object.assign(form, data);
    applyRevision(
      data.revisions?.find((item: any) => item.status === "ACTIVE") ||
        data.revisions?.[0] ||
        blankRevision(),
    );
    dialogVisible.value = true;
  } catch (error: any) {
    showError("No se pudo cargar el proceso", error);
  }
}
function selectStoredRevision() {
  applyRevision(
    form.revisions.find((item: any) => item.pkid === selectedRevisionId.value),
  );
}
function nextRevisionCode() {
  const max = Math.max(
    0,
    ...form.revisions.map(
      (item: any) => Number.parseInt(item.revision, 10) || 0,
    ),
  );
  return String(max + 1).padStart(2, "0");
}
function newRevision() {
  const clone = JSON.parse(JSON.stringify(revision));
  clone.pkid = null;
  clone.revision = nextRevisionCode();
  clone.status = "DRAFT";
  clone.validFrom = null;
  clone.validTo = null;
  clone.changeDescription = "";
  clone.operations = (clone.operations || []).map((op: any) => ({
    ...op,
    pkid: null,
    clientKey: `new-${Date.now()}-${Math.random()}`,
  }));
  applyRevision(clone);
}
function nextOperationSequence() {
  const max = Math.max(
    0,
    ...revision.operations.map((item) => Number(item.sequence) || 0),
  );
  return Math.ceil((max + 1) / 10) * 10;
}
async function revealOperation(operation: Operation) {
  await nextTick();
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
  const board = flowBoard.value;
  const node = board?.querySelector<HTMLElement>(
    `[data-operation-sequence="${operation.sequence}"]`,
  );
  if (!board || !node) return;
  const boardRect = board.getBoundingClientRect();
  const nodeRect = node.getBoundingClientRect();
  let left = board.scrollLeft;
  let top = board.scrollTop;
  const safeMargin = 48;
  if (nodeRect.right > boardRect.right - safeMargin)
    left += nodeRect.right - boardRect.right + safeMargin;
  if (nodeRect.left < boardRect.left + safeMargin)
    left -= boardRect.left - nodeRect.left + safeMargin;
  if (nodeRect.bottom > boardRect.bottom - safeMargin)
    top += nodeRect.bottom - boardRect.bottom + safeMargin;
  if (nodeRect.top < boardRect.top + safeMargin)
    top -= boardRect.top - nodeRect.top + safeMargin;
  board.scrollTo({ left, top, behavior: "smooth" });
}
function appendOperation(operation: Operation) {
  revision.operations.push(operation);
  scheduleFlowConnections();
  revealOperation(operation);
}
function addInitialOperation() {
  appendOperation(blankOperation(nextOperationSequence()));
}
function addDependentOperation(parent: Operation) {
  const operation = blankOperation(nextOperationSequence());
  operation.predecessorSequences = [parent.sequence];
  appendOperation(operation);
}
function addParallelOperation(reference: Operation) {
  const operation = blankOperation(nextOperationSequence());
  operation.predecessorSequences = [...(reference.predecessorSequences || [])];
  appendOperation(operation);
}
function openOperationConfiguration(operation: Operation) {
  selectedOperation.value = operation;
  operationConfigurationVisible.value = true;
}
function removeOperationByReference(operation: Operation) {
  const index = revision.operations.indexOf(operation);
  if (index >= 0) {
    removeOperation(index);
    if (selectedOperation.value === operation) {
      operationConfigurationVisible.value = false;
      selectedOperation.value = null;
    }
  }
}
function removeOperation(index: number) {
  const removed = revision.operations[index].sequence;
  revision.operations.splice(index, 1);
  revision.operations.forEach(
    (op) =>
      (op.predecessorSequences = (op.predecessorSequences || []).filter(
        (seq) => seq !== removed,
      )),
  );
  scheduleFlowConnections();
}
// Último texto que se copió automáticamente de la fase a la descripción de cada operación.
const automaticOperationDescription = new WeakMap<Operation, string>();
function phaseChanged(operation: Operation) {
  const phase = phases.value.find((item) => item.pkid === operation.phaseId);
  if (!phase) return;
  // La descripción se actualiza con la fase nueva salvo que el usuario la haya personalizado: se considera
  // automática si está vacía, si es la última copiada o si coincide con la descripción de alguna fase.
  const current = (operation.description || "").trim();
  const isAutomatic =
    !current ||
    current === automaticOperationDescription.get(operation) ||
    phases.value.some(
      (item) =>
        String(item.description || "").trim().toLowerCase() ===
        current.toLowerCase(),
    );
  if (isAutomatic) operation.description = phase.description;
  automaticOperationDescription.set(operation, phase.description);
  operation.preferredWorkCenterId =
    operation.preferredWorkCenterId || phase.preferredWorkCenterId || null;
}
function reportMinutes(value: number | null): string {
  if (value === null || value === undefined) return "—";
  return `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(value)} min`;
}
function reportMoney(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return `${new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value))} €/h`;
}
function reportHours(minutes: number): string {
  return `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(minutes / 60)} h`;
}
function phaseTimeSummaryRows(rows: ReportRow[]) {
  const totals = { setup: 0, unit: 0, wait: 0, subcontract: 0, total: 0 };
  const summaryRows = rows.map<ReportRow>((row) => {
    const setup = Number(row._setupMinutes || 0);
    const unit = Number(row._unitMinutes || 0);
    const wait = Number(row._waitMinutes || 0);
    const subcontract = Number(row._subcontractMinutes || 0);
    const total = Number(row._totalMinutes || 0);
    totals.setup += setup;
    totals.unit += unit;
    totals.wait += wait;
    totals.subcontract += subcontract;
    totals.total += total;
    return {
      sequence: row.sequence,
      stage: row.stage,
      phase: row.phase,
      setup: row.setup,
      unit: row.unit,
      wait: row.wait,
      subcontract: row.subcontract,
      total: row.baseTime,
      hours: row._hasTime ? reportHours(total) : "—",
    };
  });
  return { summaryRows, totals };
}
function phaseReportRows(): ReportRow[] {
  const operationsWithSuccessors = new Set(
    revision.operations.flatMap((item) => item.predecessorSequences || []),
  );
  const rows: ReportRow[] = [];
  operationLevels.value.forEach((level, levelIndex) => {
    level
      .slice()
      .sort((left, right) => left.sequence - right.sequence)
      .forEach((operation) => {
        const phase = phaseFor(operation);
        const preferredCenter =
          operation.preferredWorkCenterName ||
          workCenterName(operation.preferredWorkCenterId) ||
          workCenterName(phase?.preferredWorkCenterId || null) ||
          "Sin asignar";
        const phaseInstructions = String(phase?.instructions || "").trim();
        const operationInstructions = String(operation.instructions || "").trim();
        const hasInstructions = Boolean(
          operationInstructions || phaseInstructions,
        );
        const flags = [
          operation.optional ? "Opcional por producto" : "Obligatoria",
          operation.qualityControl ? "Control de calidad" : "",
          !operationsWithSuccessors.has(operation.sequence)
            ? "Fin del flujo"
            : "",
          phase?.subcontracted ? "Subcontratada" : "",
          phase && !phase.active ? "Fase inactiva" : "",
        ]
          .filter(Boolean)
          .join(" · ");
        const successors = revision.operations
          .filter((candidate) =>
            (candidate.predecessorSequences || []).includes(operation.sequence),
          )
          .map((candidate) => candidate.sequence)
          .sort((left, right) => left - right);
        const timeValues = [
          operation.setupMinutes,
          operation.unitMinutes,
          operation.waitMinutes,
          operation.subcontractMinutes,
        ];
        const hasTime = timeValues.some(
          (value) => value !== null && value !== undefined,
        );
        const totalMinutes = timeValues.reduce<number>(
          (total, value) => total + Number(value || 0),
          0,
        );
        rows.push({
          sequence: operation.sequence,
          level: levelIndex + 1,
          stage: `Etapa ${levelIndex + 1}`,
          phase: `${phase?.code || operation.phaseCode || "—"} — ${phase?.description || operation.phaseDescription || "Fase pendiente"}`,
          operationDescription: operation.description || "—",
          application: operation.optional ? "Opcional" : "Obligatoria",
          category: phase?.category || "—",
          dependencies: operation.predecessorSequences?.length
            ? `Tras ${operation.predecessorSequences.join(" + ")}`
            : "Inicio libre",
          continuesTo: successors.length
            ? `Continúa en ${successors.join(", ")}`
            : "Fin del flujo",
          preferredCenter,
          compatibleCenters: phase?.workCenterNames || preferredCenter,
          setup: reportMinutes(operation.setupMinutes),
          unit: reportMinutes(operation.unitMinutes),
          wait: reportMinutes(operation.waitMinutes),
          subcontract: reportMinutes(operation.subcontractMinutes),
          timeSummary: [
            `Preparación: ${reportMinutes(operation.setupMinutes)}`,
            `Por unidad: ${reportMinutes(operation.unitMinutes)}`,
            `Espera: ${reportMinutes(operation.waitMinutes)}`,
            `Subcontratación: ${reportMinutes(operation.subcontractMinutes)}`,
            ...(operation.testFixedMinutes || operation.testUnitMinutes
              ? [`Incluye ensayo: ${reportMinutes(operation.testFixedMinutes || 0)} fijo, ${reportMinutes(operation.testUnitMinutes || 0)} por unidad`]
              : []),
          ].join("\n"),
          baseTime: hasTime ? reportMinutes(totalMinutes) : "—",
          hourlyCost: reportMoney(phase?.hourlyCost),
          flags: flags || "—",
          instructions: hasInstructions ? "Sí" : "No",
          _setupMinutes: Number(operation.setupMinutes || 0),
          _unitMinutes: Number(operation.unitMinutes || 0),
          _waitMinutes: Number(operation.waitMinutes || 0),
          _subcontractMinutes: Number(operation.subcontractMinutes || 0),
          _totalMinutes: totalMinutes,
          _hasTime: hasTime,
        });
      });
  });
  return rows;
}
const FLOW_REPORT_BAND_COLUMNS = 3;
const FLOW_REPORT_MAX_BANDS_PER_PAGE = 3;
const FLOW_REPORT_BAND_GAP = 18;
/** Relación alto/ancho útil de una página A4 apaisada para repartir tramos. */
const FLOW_REPORT_PAGE_RATIO = 0.6;

type FlowReportBand = {
  x: number;
  y: number;
  width: number;
  height: number;
  fromLevel: number;
  toLevel: number;
};

function composeFlowReportPage(
  snapshot: HTMLCanvasElement,
  bands: FlowReportBand[],
  scale: number,
) {
  const gap = FLOW_REPORT_BAND_GAP;
  const pixelBands = bands.map((band) => ({
    x: band.x * scale,
    y: band.y * scale,
    width: band.width * scale,
    height: band.height * scale,
  }));
  const width = Math.ceil(Math.max(...pixelBands.map((band) => band.width)));
  const height = Math.ceil(
    pixelBands.reduce((total, band) => total + band.height, 0) +
      gap * Math.max(0, pixelBands.length - 1),
  );
  const composite = document.createElement("canvas");
  composite.width = Math.max(1, width);
  composite.height = Math.max(1, height);
  const context = composite.getContext("2d");
  if (!context) {
    return {
      imageData: snapshot.toDataURL("image/png"),
      pixelWidth: snapshot.width,
      pixelHeight: snapshot.height,
    };
  }
  context.fillStyle = "#fbfcf8";
  context.fillRect(0, 0, composite.width, composite.height);
  let offsetY = 0;
  pixelBands.forEach((band) => {
    context.drawImage(
      snapshot,
      band.x,
      band.y,
      band.width,
      band.height,
      0,
      offsetY,
      band.width,
      band.height,
    );
    offsetY += band.height + gap;
  });
  return {
    imageData: composite.toDataURL("image/png"),
    pixelWidth: composite.width,
    pixelHeight: composite.height,
  };
}

async function captureFlowReportVisuals(): Promise<ReportVisual[]> {
  const canvasElement = flowCanvas.value;
  if (!canvasElement) return [];
  scheduleFlowConnections();
  await nextTick();
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
  const columns = Array.from(
    canvasElement.querySelectorAll<HTMLElement>(".flow-column"),
  ).filter((element): element is HTMLElement => Boolean(element));
  const contentElements = [flowOrigin.value, ...columns].filter(
    (element): element is HTMLElement => Boolean(element),
  );
  const contentWidth = Math.ceil(
    Math.max(
      1,
      ...contentElements.map(
        (element) => element.offsetLeft + element.offsetWidth,
      ),
    ) + 20,
  );
  const contentHeight = Math.ceil(
    Math.max(
      1,
      ...contentElements.map(
        (element) => element.offsetTop + element.offsetHeight,
      ),
    ) + 20,
  );
  const captureScale = Math.max(
    0.8,
    Math.min(1.5, 6000 / Math.max(contentWidth, contentHeight)),
  );
  const { default: html2canvas } = await import("html2canvas");
  const snapshot = await html2canvas(canvasElement, {
    backgroundColor: "#fbfcf8",
    logging: false,
    scale: captureScale,
    useCORS: true,
    width: contentWidth,
    height: contentHeight,
    onclone: (_document, clonedElement) => {
      clonedElement.style.transform = "none";
      clonedElement.style.width = `${contentWidth}px`;
      clonedElement.style.minWidth = `${contentWidth}px`;
      clonedElement.style.height = `${contentHeight}px`;
      clonedElement.style.minHeight = `${contentHeight}px`;
      clonedElement.style.backgroundImage =
        "linear-gradient(rgba(156, 193, 10, 0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(156, 193, 10, 0.045) 1px, transparent 1px)";
      clonedElement.style.backgroundSize = "24px 24px";
      clonedElement
        .querySelectorAll<HTMLElement>(".flow-node-actions")
        .forEach((actions) => {
          actions.style.visibility = "hidden";
        });
    },
  });
  if (!columns.length) {
    return [
      {
        title: "MAPA VISUAL DEL PROCESO",
        imageData: snapshot.toDataURL("image/png"),
        pixelWidth: snapshot.width,
        pixelHeight: snapshot.height,
      },
    ];
  }
  const rects = columns.map((element) =>
    layoutFlowRect(element, canvasElement),
  );
  const bands: FlowReportBand[] = [];
  for (let start = 0; start < rects.length; start += FLOW_REPORT_BAND_COLUMNS) {
    const group = rects.slice(start, start + FLOW_REPORT_BAND_COLUMNS);
    const first = group[0];
    const last = group[group.length - 1];
    const left = start === 0 ? 0 : Math.max(0, first.left - 24);
    const right = Math.min(contentWidth, last.right + 24);
    const bottom = Math.min(
      contentHeight,
      Math.max(...group.map((rect) => rect.top + rect.height)) + 24,
    );
    bands.push({
      x: left,
      y: 0,
      width: right - left,
      height: bottom,
      fromLevel: start + 1,
      toLevel: start + group.length,
    });
  }
  const pages: ReportVisual[] = [];
  let bandIndex = 0;
  while (bandIndex < bands.length) {
    const pageBands: FlowReportBand[] = [];
    while (
      bandIndex < bands.length &&
      pageBands.length < FLOW_REPORT_MAX_BANDS_PER_PAGE
    ) {
      const candidate = [...pageBands, bands[bandIndex]];
      const candidateWidth = Math.max(
        ...candidate.map((band) => band.width),
      );
      const candidateHeight =
        candidate.reduce((total, band) => total + band.height, 0) +
        FLOW_REPORT_BAND_GAP * (candidate.length - 1);
      if (
        pageBands.length > 0 &&
        candidateHeight / candidateWidth > FLOW_REPORT_PAGE_RATIO
      ) {
        break;
      }
      pageBands.push(bands[bandIndex]);
      bandIndex += 1;
    }
    if (!pageBands.length) {
      pageBands.push(bands[bandIndex]);
      bandIndex += 1;
    }
    const firstLevel = pageBands[0].fromLevel;
    const lastLevel = pageBands[pageBands.length - 1].toLevel;
    const paginated = bands.length > FLOW_REPORT_MAX_BANDS_PER_PAGE;
    pages.push({
      title: paginated
        ? `MAPA VISUAL DEL PROCESO · Etapas ${firstLevel}-${lastLevel} de ${rects.length}`
        : "MAPA VISUAL DEL PROCESO",
      ...composeFlowReportPage(snapshot, pageBands, captureScale),
    });
  }
  return pages;
}
async function generatePhaseReport() {
  const rows = phaseReportRows();
  if (!rows.length) return;
  try {
    const validity = [
      revision.validFrom
        ? `Desde ${revision.validFrom.toLocaleDateString("es-ES")}`
        : "",
      revision.validTo
        ? `Hasta ${revision.validTo.toLocaleDateString("es-ES")}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const routeColumns = [
      { key: "sequence", header: "Nº", align: "right" as const },
      { key: "phase", header: "Fase" },
      { key: "application", header: "Aplicación" },
      { key: "dependencies", header: "Procedencia" },
      { key: "continuesTo", header: "Continuación" },
      { key: "preferredCenter", header: "Centro preferente" },
      { key: "baseTime", header: "Tiempo base (1 ud.)", align: "right" as const },
      { key: "flags", header: "Características" },
    ];
    const detailColumns = [
      { key: "sequence", header: "Nº", align: "right" as const },
      { key: "phase", header: "Fase" },
      { key: "operationDescription", header: "Descripción en el proceso" },
      { key: "category", header: "Categoría" },
      { key: "compatibleCenters", header: "Centros compatibles" },
      { key: "timeSummary", header: "Tiempos" },
      { key: "hourlyCost", header: "Coste", align: "right" as const },
      { key: "flags", header: "Características" },
      { key: "instructions", header: "Instrucciones" },
    ];
    const timeSummaryColumns = [
      { key: "sequence", header: "Nº", align: "right" as const },
      { key: "phase", header: "Fase" },
      { key: "stage", header: "Etapa" },
      { key: "setup", header: "Preparación", align: "right" as const },
      { key: "unit", header: "Por unidad", align: "right" as const },
      { key: "wait", header: "Espera", align: "right" as const },
      { key: "subcontract", header: "Subcontratación", align: "right" as const },
      { key: "total", header: "Tiempo total (1 ud.)", align: "right" as const },
      { key: "hours", header: "Equivalente", align: "right" as const },
    ];
    const { summaryRows, totals: timeTotals } = phaseTimeSummaryRows(rows);
    const hasAnyTime = rows.some((row) => Boolean(row._hasTime));
    const timeSummaryFooter: ReportRow = {
      sequence: "",
      phase: "TOTAL DEL PROCESO",
      stage: `${rows.length} fases`,
      setup: timeTotals.setup ? reportMinutes(timeTotals.setup) : "—",
      unit: timeTotals.unit ? reportMinutes(timeTotals.unit) : "—",
      wait: timeTotals.wait ? reportMinutes(timeTotals.wait) : "—",
      subcontract: timeTotals.subcontract
        ? reportMinutes(timeTotals.subcontract)
        : "—",
      total: hasAnyTime ? reportMinutes(timeTotals.total) : "—",
      hours: hasAnyTime ? reportHours(timeTotals.total) : "—",
    };
    const routeSections = operationLevels.value.map((level, levelIndex) => ({
      title:
        levelIndex === 0
          ? "ETAPA 1 · Inicio del proceso"
          : `ETAPA ${levelIndex + 1}`,
      rows: rows.filter((row) => Number(row.level) === levelIndex + 1),
      columns: routeColumns,
      bodyFontSize: 8,
    }));
    const visuals = await captureFlowReportVisuals();
    const visualCaption =
      "El recorrido se lee de izquierda a derecha. Las fases de una misma etapa pueden ejecutarse en paralelo y las uniones esperan a todas sus predecesoras.";
    const pdfUrl = await buildReportPdf({
      code: "RPT-FAB-002",
      title: "Fases del proceso de fabricación",
      subtitle: `${form.code || "Proceso"} — ${form.description || "Sin descripción"}`,
      filtersText: `Revisión ${revision.revision} · ${statusLabel(revision.status)}${validity ? ` · ${validity}` : ""}${revision.changeDescription ? ` · ${revision.changeDescription}` : ""}`,
      columns: routeColumns,
      rows,
      visual: visuals.length
        ? visuals.map((visual) => ({
            ...visual,
            caption:
              visuals.length > 1
                ? `${visualCaption} El mapa se reparte en tramos para mantener la legibilidad; cada fase muestra sus predecesoras.`
                : visualCaption,
          }))
        : undefined,
      sections: [
        ...(visuals.length ? [] : routeSections),
        {
          title: "RESUMEN Y TOTAL DE TIEMPOS",
          rows: summaryRows,
          columns: timeSummaryColumns,
          bodyFontSize: 7.5,
          footerRows: [timeSummaryFooter],
          startOnNewPage: true,
        },
        {
          title: "DETALLE TÉCNICO DE LAS FASES",
          rows,
          columns: detailColumns,
          bodyFontSize: 7.2,
          startOnNewPage: true,
        },
      ],
      dottedRows: true,
      company: {
        name: companyStore.companyInfo.nameCompany,
        slogan: companyStore.companyInfo.sloganCompany,
        logoUrl: companyStore.companyInfo.urlLogo,
      },
    });
    const safeCode = String(form.code || "proceso").replace(
      /[^a-zA-Z0-9_-]+/g,
      "_",
    );
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = `RPT-FAB-002_${safeCode}_REV-${revision.revision}.pdf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 30000);
  } catch (error) {
    console.error(error);
    toast.add({
      severity: "error",
      summary: "No se pudo generar el reporte de fases",
      detail: "Revisa el proceso e inténtalo de nuevo.",
      life: 4500,
    });
  }
}
async function saveProcess() {
  try {
    saving.value = true;
    const payload = {
      pkid: form.pkid,
      code: form.code,
      description: form.description,
      notes: form.notes,
      active: form.active,
      revisions: [
        {
          ...revision,
          validFrom: formatDate(revision.validFrom),
          validTo: formatDate(revision.validTo),
        },
      ],
    };
    const { data } = await axios.post(
      backendUrl("/WebSaveManufacturingProcess"),
      payload,
      auth.portalRequestConfig(),
    );
    Object.assign(form, data);
    applyRevision(
      data.revisions?.find(
        (item: any) => item.revision === revision.revision,
      ) || data.revisions?.[0],
    );
    toast.add({
      severity: "success",
      summary: "Proceso guardado",
      detail: "La revisión y sus dependencias se han guardado.",
      life: 3500,
    });
    processTable.value?.refresh?.(false);
  } catch (error: any) {
    showError("No se pudo guardar el proceso", error);
  } finally {
    saving.value = false;
  }
}
async function toggleProcess(row: any) {
  try {
    await axios.post(
      backendUrl(`/WebToggleManufacturingProcess/${row.pkid}`),
      {},
      auth.portalRequestConfig(),
    );
    processTable.value?.refresh?.(false);
  } catch (error: any) {
    showError("No se pudo cambiar el estado", error);
  }
}
async function confirmDeleteProcess(row: any) {
  const revisionCount = Number(row.revisionCount || 0);
  const operationCount = Number(row.operationCount || 0);
  confirm.require({
    header: "Eliminar proceso de fabricación",
    icon: "pi pi-exclamation-triangle",
    message:
      `Se eliminará definitivamente “${row.code || "—"} — ${row.description || ""}”, ` +
      `junto con ${revisionCount} revisión(es) y ${operationCount} operación(es). ` +
      "Los productos que tengan asignado este proceso quedarán sin proceso de fabricación. " +
      "Esta acción no se puede deshacer.",
    rejectProps: {
      label: "Cancelar",
      severity: "secondary",
      outlined: true,
    },
    acceptProps: {
      label: "Eliminar proceso",
      icon: "pi pi-trash",
      severity: "danger",
    },
    accept: () => {
      confirm.close();
      deleteProcess(row);
    },
  });
}
async function deleteProcess(row: any) {
  try {
    deletingProcessId.value = row.pkid;
    const { data } = await axios.post(
      backendUrl(`/WebDeleteManufacturingProcess/${row.pkid}`),
      {},
      auth.portalRequestConfig(),
    );
    const assignedProducts = Number(data.assignedProductCount || 0);
    toast.add({
      severity: "success",
      summary: "Proceso eliminado",
      detail: assignedProducts
        ? `${assignedProducts} producto${assignedProducts === 1 ? " ha" : "s han"} quedado sin proceso de fabricación asignado.`
        : "El proceso y todas sus revisiones se han eliminado.",
      life: 4500,
    });
    processTable.value?.refresh?.(false);
  } catch (error: any) {
    if (error?.response?.status === 404) {
      toast.add({
        severity: "error",
        summary: "No se pudo eliminar el proceso",
        detail:
          "El proceso ya no existe o el servidor en ejecución no incluye la eliminación de procesos. Reinicia el backend con la última compilación.",
        life: 8000,
      });
      processTable.value?.refresh?.(false);
      return;
    }
    showError("No se pudo eliminar el proceso", error);
  } finally {
    deletingProcessId.value = null;
  }
}
const openTableMenu = (event: Event) => tableMenu.value?.toggle(event);
const openRowMenu = (event: Event, process: any) => {
  selectedProcess.value = process;
  rowMenu.value?.toggle(event);
};
const tableMenuItems = computed(() => [
  {
    label: "Refrescar",
    icon: "pi pi-refresh",
    command: () => processTable.value?.refresh?.(false),
  },
  {
    label: "Exportar Excel",
    icon: "pi pi-file-excel",
    command: () => processTable.value?.exportToExcel?.(),
  },
  {
    label: "Rutas en uso sin centro válido",
    icon: "pi pi-building",
    command: () => noCenterDialog.value?.open(),
  },
]);
const rowMenuItems = computed(() => {
  const process = selectedProcess.value;
  if (!process) return [];
  // Con una revisión publicada, activarlo, desactivarlo o borrarlo es de quien publica. El Back lo comprueba igual.
  const publishedOnly = !canPublish.value && !!process.currentStatus && process.currentStatus !== "DRAFT";
  return [
    {
      label: canEdit.value ? "Editar proceso" : "Ver proceso",
      icon: "pi pi-pencil",
      command: () => openEdit(process),
    },
    {
      label: "Productos asignados",
      icon: "pi pi-box",
      command: () => productsDialog.value?.open(process),
    },
    {
      visible: canEdit.value,
      label: "División en lotes",
      icon: "pi pi-clone",
      command: () => splitDialog.value?.open(process),
    },
    {
      label: "Documentos",
      icon: "pi pi-paperclip",
      command: () => {
        showProcessDocuments.value = true;
      },
    },
    {
      visible: canEdit.value,
      label: process.active ? "Desactivar proceso" : "Activar proceso",
      icon: process.active ? "pi pi-eye-slash" : "pi pi-eye",
      disabled: publishedOnly,
      command: () => toggleProcess(process),
    },
    {
      visible: canEdit.value,
      label: "Eliminar proceso",
      icon: "pi pi-trash",
      disabled: publishedOnly || deletingProcessId.value === process.pkid,
      command: () => confirmDeleteProcess(process),
    },
  ];
});
function showError(summary: string, error: any) {
  toast.add({
    severity: "error",
    summary,
    detail:
      typeof error?.response?.data === "string"
        ? error.response.data
        : error?.message || "Error inesperado",
    life: 6500,
  });
}
const loadError = (error: any) =>
  showError("No se pudieron cargar los procesos", error);
watch(
  () => [
    dialogVisible.value,
    flowExpanded.value,
    flowZoom.value,
    revision.operations
      .map(
        (operation) =>
          `${operation.sequence}:${operation.phaseId || ""}:${(operation.predecessorSequences || []).join(",")}`,
      )
      .join("|"),
  ],
  scheduleFlowConnections,
  { flush: "post" },
);
watch(dialogVisible, (visible) => {
  if (!visible) {
    flowExpanded.value = false;
    flowZoom.value = 1;
  }
});
watch(flowCanvas, (canvas) => {
  flowResizeObserver?.disconnect();
  if (canvas) flowResizeObserver?.observe(canvas);
  scheduleFlowConnections();
});
onMounted(() => {
  flowResizeObserver = new ResizeObserver(scheduleFlowConnections);
  if (flowCanvas.value) flowResizeObserver.observe(flowCanvas.value);
  window.addEventListener("resize", scheduleFlowConnections);
  loadCatalogs().catch(() => undefined);
  // Enlace desde otras pantallas (p. ej. al no poder confirmar una OF): ?abrir=<proceso>&revision=<revisión>.
  const open = Number(route.query.abrir);
  if (open > 0) {
    void openEdit({ pkid: open }).then(() => {
      const wanted = Number(route.query.revision);
      const found = wanted > 0 ? form.revisions?.find((item: any) => item.pkid === wanted) : null;
      if (found) applyRevision(found);
    });
  }
});
onBeforeUnmount(() => {
  flowExpanded.value = false;
  flowResizeObserver?.disconnect();
  window.removeEventListener("resize", scheduleFlowConnections);
  if (flowLayoutFrame !== null) cancelAnimationFrame(flowLayoutFrame);
});
</script>

<style scoped>
.process-page {
  width: 100%;
  padding: 18px 16px 94px;
  color: #253044;
  background: linear-gradient(180deg, #f7faf1, #fff 320px);
}
.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 16px 20px;
  border: 1px solid #dfe8c8;
  border-radius: 14px;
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
  background: linear-gradient(135deg, #9cc10a, #637d09);
  font-size: 1.15rem;
}
.toolbar-title > div > span {
  color: #8993a2;
  font-size: 0.78rem;
}
.toolbar-title h1 {
  margin: 2px 0;
  font-size: 1.45rem;
}
.toolbar-title p {
  margin: 0;
  color: #778192;
  font-size: 0.84rem;
}
.toolbar-actions,
.row-actions,
.dialog-footer,
.revision-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.table-panel {
  display: flex;
  min-height: calc(100vh - 285px);
  flex-direction: column;
  margin-top: 16px;
  overflow: hidden;
  padding: 0;
  border: 1px solid #e1e7d5;
  border-radius: 13px;
  background: #fff;
}
.maintenance-toolbar {
  padding: 13px 17px;
  border: 0;
  border-bottom: 1px solid #e8ecf0;
  border-radius: 0;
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
.maintenance-toolbar :deep(.new-document) {
  border-color: #9cc10a;
  background: #9cc10a;
  color: #253000;
}
.table-panel :deep(.table-container) {
  min-height: calc(100vh - 305px);
  flex: 1;
}
:deep(.process-dialog .p-dialog-content) {
  min-height: 0;
  flex: 1 1 0;
  overflow: auto;
}
:deep(.process-dialog) {
  position: relative;
  display: flex;
  max-height: 94vh;
  flex-direction: column;
  overflow: hidden;
}
:deep(.process-dialog .p-dialog-header) {
  flex: 0 0 auto;
}
:deep(.process-dialog .p-dialog-footer) {
  z-index: 2;
  flex: 0 0 auto;
  background: #fff;
}
.process-code {
  color: #58700a;
  white-space: nowrap;
}
.process-description {
  font-size: 0.88rem;
}
.status-pill {
  display: inline-flex;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 800;
}
.status-pill.active,
.status-pill.active {
  color: #087443;
  background: #d9f6e5;
}
.status-pill.draft {
  color: #976400;
  background: #fff0c7;
}
.status-pill.obsolete,
.status-pill.inactive {
  color: #687181;
  background: #eceff3;
}
.process-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 12px;
}
.identity-grid {
  display: grid;
  grid-template-columns: 220px minmax(340px, 1fr) auto;
  gap: 12px;
}
.identity-grid input,
.revision-grid input {
  width: 100%;
}
.revision-card,
.operations-card,
.flow-card {
  padding: 16px;
  border: 1px solid #dfe5d5;
  border-radius: 12px;
  background: #fff;
}
.flow-editor.is-expanded {
  position: absolute;
  z-index: 4;
  inset: 64px 12px 12px;
  display: flex;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 16px 48px rgba(32, 44, 18, 0.22);
}
.flow-editor.is-expanded > div:last-child {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}
.flow-editor.is-expanded .flow-board {
  height: auto;
  min-height: 0;
  flex: 1;
}
.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 16px;
}
.section-heading > div:first-child {
  display: flex;
  align-items: center;
  gap: 11px;
}
.section-heading > div:first-child > i {
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  border-radius: 9px;
  color: #708d0b;
  background: #eff6d8;
}
.section-heading span {
  display: flex;
  flex-direction: column;
}
.section-heading small {
  margin-top: 2px;
  color: #7b8594;
}
.section-heading-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.revision-grid {
  display: grid;
  grid-template-columns: 140px 170px 190px 190px minmax(320px, 1fr);
  gap: 10px;
}
.date-field :deep(.p-datepicker),
.date-field :deep(.p-inputtext) {
  width: 100%;
}
.operation-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.operation-row {
  display: grid;
  grid-template-columns: 105px minmax(520px, 1fr) 390px 145px 38px;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid #e4e9dc;
  border-left: 4px solid #9cc10a;
  border-radius: 10px;
  background: #fafcf7;
}
.operation-number {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.operation-number > span {
  color: #74805f;
  font-size: 0.68rem;
  font-weight: 800;
  text-transform: uppercase;
}
.operation-number :deep(input) {
  width: 95px;
}
.operation-main {
  display: grid;
  grid-template-columns: 1fr 1.35fr 1fr 1.2fr;
  gap: 9px;
}
.time-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.time-grid :deep(input) {
  width: 100%;
}
.operation-flags {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 0.76rem;
}
.operation-flags label {
  display: flex;
  align-items: center;
  gap: 6px;
}
.empty-state {
  display: flex;
  min-height: 150px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 6px;
  color: #7f8996;
  border: 1px dashed #d7ddcb;
  border-radius: 10px;
}
.empty-state i {
  font-size: 1.6rem;
  color: #92b40b;
}
.flow-board {
  box-sizing: border-box;
  /* Reserva dentro del diálogo el espacio de cabecera, revisión y footer. */
  height: clamp(260px, calc(94vh - 520px), 420px);
  min-height: 260px;
  overflow: auto;
  overscroll-behavior: contain;
  scroll-padding: 48px;
  scrollbar-gutter: stable both-edges;
  padding: 24px 20px 48px;
  border: 1px solid #e1e8d3;
  border-radius: 12px;
  background:
    linear-gradient(rgba(156, 193, 10, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(156, 193, 10, 0.045) 1px, transparent 1px),
    #fbfcf8;
  background-size: 24px 24px;
}
.flow-canvas {
  position: relative;
  display: flex;
  width: max-content;
  min-width: 100%;
  min-height: 100%;
  align-items: flex-start;
  gap: 72px;
  transform-origin: top left;
}
.flow-connections {
  position: absolute;
  z-index: 0;
  top: 0;
  left: 0;
  overflow: visible;
  pointer-events: none;
}
.flow-connections g {
  transition: opacity 0.16s ease;
}
.flow-connection-halo,
.flow-connection-line {
  fill: none;
  stroke-linecap: round;
  stroke: #91ad22;
  stroke-linejoin: round;
  stroke-width: 2;
}
.flow-connection-halo {
  stroke: #fbfcf8;
  stroke-width: 7;
}
.flow-connections g.is-muted {
  opacity: 0.16;
}
.flow-connections g.is-highlighted .flow-connection-line {
  filter: drop-shadow(0 0 2px rgba(106, 137, 0, 0.55));
  stroke: #6f9000;
  stroke-width: 3.2;
}
.flow-connections marker path {
  fill: #91ad22;
  stroke: none;
}
.flow-tools-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 18px;
  margin: -3px 0 10px;
}
.flow-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  color: #657083;
  font-size: 0.74rem;
}
.flow-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.flow-legend i {
  color: #86a60b;
}
.flow-zoom {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 2px 5px;
  border: 1px solid #e1e7d5;
  border-radius: 10px;
  background: #fff;
}
.flow-zoom > span {
  min-width: 52px;
  color: #56616f;
  font-size: 0.75rem;
  font-weight: 700;
  text-align: center;
}
.flow-origin {
  position: relative;
  z-index: 1;
  display: grid;
  min-width: 108px;
  min-height: 76px;
  place-items: center;
  align-content: center;
  gap: 5px;
  border: 2px solid #8dad0c;
  border-radius: 14px;
  color: #253000;
  background: #eff7cf;
  box-shadow: 0 6px 16px rgba(87, 111, 8, 0.12);
  align-self: center;
}
.flow-origin i {
  color: #759308;
  font-size: 1.25rem;
}
.flow-column {
  position: relative;
  z-index: 1;
  display: flex;
  min-width: 330px;
  flex-direction: column;
  gap: 8px;
}
.flow-column > small {
  color: #718047;
  font-weight: 800;
  text-transform: uppercase;
}
.flow-column-nodes {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0 0 72px;
}
.flow-operation {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px;
  border: 1px solid #dce5c5;
  border-left: 4px solid #9cc10a;
  border-radius: 9px;
  background: #fff;
  box-shadow: 0 3px 10px rgba(68, 85, 32, 0.06);
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease;
}
.flow-operation.is-path-highlighted {
  border-color: #8eae12;
  box-shadow: 0 0 0 2px rgba(156, 193, 10, 0.16);
}
.flow-operation-title {
  display: grid;
  grid-template-columns: 36px minmax(210px, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.operation-wait-mandatory { display: flex; align-items: center; gap: 0.5rem; font-size: 0.9rem; cursor: help; }
.center-problems { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; }
.center-problems small { flex-basis: 100%; }
.flow-operation.has-no-center { border-color: var(--p-orange-400); }
.optional-operation-badge {
  padding: 3px 7px;
  border: 1px solid #d5dfb8;
  border-radius: 999px;
  color: #5f7607;
  background: #f5f9e9;
  font-size: 0.65rem;
  font-weight: 700;
  white-space: nowrap;
}
.flow-operation-title :deep(.p-select) {
  width: 100%;
}
.flow-sequence {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: #789708;
  font-size: 0.72rem;
  font-weight: 800;
}
.flow-operation em {
  margin-top: 3px;
  color: #7b8594;
  font-size: 0.69rem;
  font-style: normal;
}
.flow-node-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
  padding-top: 3px;
  border-top: 1px solid #edf0e7;
}
.operation-configuration {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-top: 4px;
}
.operation-configuration__heading {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid #dfe8c8;
  border-radius: 10px;
  background: #fafcf3;
}
.operation-configuration__heading > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.operation-configuration__heading small {
  color: #778192;
}
.operation-configuration__main {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 14px;
}
.configuration-dependencies {
  grid-column: 1/-1;
}
.operation-configuration__tests {
  display: grid;
  gap: 0.6rem;
  padding-top: 0.9rem;
  border-top: 1px solid var(--p-content-border-color);
}
.operation-configuration__tests small {
  color: var(--p-text-muted-color);
}
.operation-configuration__times {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.operation-configuration__main :deep(.p-select),
.operation-configuration__main :deep(.p-multiselect),
.operation-configuration__main :deep(input),
.operation-configuration__times :deep(.p-inputnumber),
.operation-configuration__times :deep(input) {
  width: 100%;
}
.operation-configuration__flags {
  display: flex;
  flex-wrap: wrap;
  gap: 22px;
  padding: 12px;
  border-radius: 9px;
  background: #f5f7f1;
}
.operation-configuration__flags label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.dialog-footer {
  width: 100%;
  justify-content: flex-end;
  border-top: 1px solid #9cc10a;
  padding-top: 12px;
}
.w-full {
  width: 100%;
}
@media (max-width: 1250px) {
  .operation-row {
    grid-template-columns: 95px 1fr 1fr;
  }
  .operation-main {
    grid-column: 2/4;
  }
  .time-grid {
    grid-column: 2;
  }
  .operation-flags {
    grid-column: 3;
  }
  .revision-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .change-description {
    grid-column: 1/-1;
  }
}
@media (max-width: 760px) {
  .process-page {
    padding: 10px 8px 84px;
  }
  .page-toolbar,
  .section-heading {
    align-items: flex-start;
    flex-direction: column;
  }
  .identity-grid,
  .revision-grid,
  .operation-row,
  .operation-main,
  .time-grid {
    grid-template-columns: 1fr;
  }
  .operation-main,
  .time-grid,
  .operation-flags {
    grid-column: auto;
  }
  .toolbar-actions {
    flex-wrap: wrap;
  }
  .operation-configuration__main,
  .operation-configuration__times {
    grid-template-columns: 1fr;
  }
  .configuration-dependencies {
    grid-column: auto;
  }
}
.operators-hint { display: block; margin-top: 6px; color: #6b7280; font-size: 12px; line-height: 1.4; }
</style>
