<template>
  <Dialog v-model:visible="visible" modal header="Importar ingeniería de fabricación" :style="{ width: 'min(1180px, 97vw)' }" :draggable="false" :closable="!busy" :closeOnEscape="!busy" class="kiwik-dialog">
    <div class="eng-body" :aria-busy="busy">
      <Stepper :value="step" linear class="eng-steps">
        <StepList>
          <Step :value="1">Archivo</Step>
          <Step :value="2">Revisión</Step>
          <Step :value="3">Resultado</Step>
        </StepList>
      </Stepper>
      <Message v-if="error" severity="error" :closable="false" role="alert" class="mb-3">{{ error }}</Message>

      <template v-if="step === 1">
        <div class="flex align-items-center justify-content-between gap-3 flex-wrap mb-3">
          <p class="eng-text m-0">Centros, fases, procesos con sus operaciones, listas de materiales y vinculaciones, en un solo Excel. Los artículos tienen que existir ya en KiwiKERP.</p>
          <Button label="Descargar plantilla" icon="pi pi-download" outlined size="small" :disabled="busy" @click="downloadTemplate" />
        </div>
        <label class="eng-drop" @dragover.prevent @drop.prevent="onDrop">
          <i class="pi pi-file-excel" aria-hidden="true"></i>
          <strong>{{ filename || "Arrastra aquí la plantilla rellena o selecciónala" }}</strong>
          <small>.xlsx o .xls, hasta 10 MB y 20.000 filas</small>
          <input type="file" accept=".xlsx,.xls" :disabled="busy" aria-label="Seleccionar archivo Excel" @change="onSelect" />
        </label>
        <template v-if="read">
          <Message v-if="read.problems.length" severity="error" :closable="false" class="mt-3">
            <ul class="eng-list"><li v-for="p in read.problems" :key="p">{{ p }}</li></ul>
          </Message>
          <div class="flex flex-wrap gap-2 mt-3">
            <Tag v-for="s in read.found" :key="s.name" :severity="s.rows ? 'success' : 'secondary'" :value="`${s.name}: ${s.rows.toLocaleString('es-ES')}`" />
          </div>
          <small v-if="read.ignored.length" class="eng-text block mt-2">Hojas que no son de la plantilla y no se leen: {{ read.ignored.join(", ") }}.</small>
        </template>
        <div class="eng-field mt-4">
          <label for="eng-category">Categoría para las fases nuevas que no traen la suya</label>
          <Select v-model="phaseCategory" inputId="eng-category" :options="catalogs.phaseCategories" optionLabel="label" optionValue="code" placeholder="Elegir categoría" showClear :disabled="busy" />
        </div>
      </template>

      <template v-else-if="review">
        <Message :severity="verdict.severity" :icon="verdict.icon" :closable="false" class="eng-verdict mb-3">
          <strong class="block">{{ verdict.title }}</strong>{{ verdict.text }}
        </Message>
        <DataTable :value="review.sheets" size="small" dataKey="name" class="mb-3">
          <Column header="Hoja"><template #body="{ data }">
            <Button link class="eng-sheet" :label="data.name" :disabled="!data.total" @click="sheetFilter = data.name; statusFilter = null" /></template></Column>
          <Column v-for="c in counters" :key="c.key" :header="c.label" headerClass="eng-right" bodyClass="eng-right">
            <template #body="{ data }"><span :class="data[c.key] ? c.css : 'eng-muted'">{{ data[c.key].toLocaleString("es-ES") }}</span></template></Column>
        </DataTable>
        <div class="flex align-items-center gap-2 flex-wrap mb-2">
          <Select v-model="sheetFilter" :options="sheetOptions" placeholder="Hoja: todas" showClear size="small" aria-label="Filtrar por hoja" />
          <Select v-model="statusFilter" :options="statusOptions" optionLabel="label" optionValue="value" placeholder="Resultado: todos" showClear size="small" aria-label="Filtrar por resultado" />
          <span class="flex-1"></span>
          <Button v-if="step === 2 && revisable.length > 1" :label="`Crear revisión nueva en ${revisable.length} rutas`" icon="pi pi-copy" text size="small" :disabled="busy" @click="reviseRows(revisable.map((r) => r.id))" />
          <Button v-if="step === 2 && keepable.length > 1" :label="`Conservar KiwiKERP en ${keepable.length} filas`" icon="pi pi-lock" text size="small" :disabled="busy" @click="keepRows(keepable.map((r) => r.id))" />
          <Button :label="step === 2 ? 'Descargar incidencias' : 'Descargar resumen'" icon="pi pi-download" text size="small" :disabled="busy || (step === 2 && !withRemarks)" @click="downloadReport(step === 2)" />
        </div>
        <DataTable :value="rows" size="small" dataKey="id" paginator :rows="25" :alwaysShowPaginator="false" :loading="busy">
          <template #empty><div class="eng-empty">No hay filas con este filtro.</div></template>
          <Column header="Hoja y fila" style="width: 9rem"><template #body="{ data }">{{ data.sheet }} <span class="eng-muted">{{ data.row }}</span></template></Column>
          <Column header="Registro" style="width: 17rem"><template #body="{ data }"><strong class="eng-code">{{ data.key || "—" }}</strong><small v-if="data.label" class="block eng-text">{{ data.label }}</small></template></Column>
          <Column header="Resultado" style="width: 12rem"><template #body="{ data }"><Tag :severity="severity(data)" :value="statusLabel(data, review.imported)" /></template></Column>
          <Column header="Detalle"><template #body="{ data }">
            <dl v-if="data.changes?.length" class="eng-changes">
              <template v-for="c in data.changes" :key="c.field">
                <dt>{{ c.field }}</dt>
                <dd v-if="isPhaseOrder(c)" class="eng-orders">
                  <template v-for="o in phaseOrders(c)" :key="o.label">
                    <span class="eng-muted">{{ o.label }}</span>
                    <ol :aria-label="`Orden de fases: ${o.label}`"><li v-for="s in o.steps" :key="s.sequence" :class="{ changed: s.changed }"><small>{{ s.sequence }}</small> {{ s.phase }}</li></ol>
                  </template>
                </dd>
                <dd v-else-if="c.before === c.after">{{ c.before }} <span class="eng-muted">(sin cambios)</span></dd>
                <dd v-else-if="data.kept && c.conflict">{{ c.before }} <span class="eng-muted">(se conserva)</span></dd>
                <dd v-else><span class="eng-muted">{{ c.before }}</span> <i class="pi pi-arrow-right" aria-label="pasa a" /> <strong>{{ c.after }}</strong></dd>
              </template>
            </dl>
            <div v-for="i in data.issues" :key="i" :class="data.kept ? 'eng-text' : 'eng-issue'">{{ i }}</div>
            <div v-for="n in data.notes" :key="n" class="eng-text">{{ n }}</div></template></Column>
          <Column v-if="step === 2 && (keepable.length || keep.length || revisable.length || revise.length)" style="width: 3.5rem"><template #body="{ data }">
            <Button v-if="data.canKeep || data.canRevise" icon="pi pi-ellipsis-h" text rounded size="small" severity="secondary" :aria-label="`Opciones de ${data.sheet} fila ${data.row}`" :disabled="busy" @click="openMenu($event, data)" /></template></Column>
        </DataTable>
        <Menu ref="menu" :model="menuItems" popup />
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div class="flex justify-content-end gap-2 pt-3">
          <Button v-if="step === 2" label="Volver al archivo" icon="pi pi-arrow-left" text severity="secondary" :disabled="busy" @click="step = 1; error = ''" />
          <Button :label="step === 3 ? 'Cerrar' : 'Cancelar'" text severity="secondary" :disabled="busy" @click="visible = false" />
          <Button v-if="step === 1" label="Revisar" icon="pi pi-search" :loading="busy" :disabled="!read || !!read.problems.length" @click="startReview" />
          <Button v-if="step === 2" label="Importar" icon="pi pi-check" :loading="busy" :disabled="!review || review.blocked || review.nothingToCreate" @click="run" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Menu from "primevue/menu";
import Message from "primevue/message";
import Select from "primevue/select";
import Step from "primevue/step";
import StepList from "primevue/steplist";
import Stepper from "primevue/stepper";
import Tag from "primevue/tag";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { downloadImportWorkbook } from "@/services/entityImport";
import { createdSummary, isPhaseOrder, phaseOrders, readEngineeringWorkbook, reportRows, statusLabel, statusLabels, type EngineeringReview, type ReadResult, type ReviewRow, type ReviewStatus } from "@/services/Fabricacion/engineeringImport";

const visible = defineModel<boolean>("visible", { default: false });
const emit = defineEmits<{ saved: [] }>();
const auth = useAuthStore();

const step = ref(1);
const busy = ref(false);
const error = ref("");
const filename = ref("");
const read = ref<ReadResult | null>(null);
const phaseCategory = ref<string | null>(null);
const catalogs = ref<{ phaseCategories: { code: string; label: string }[]; units: { id: number; label: string }[]; technicalClasses?: { code: string; label: string }[] }>({ phaseCategories: [], units: [] });
const review = ref<EngineeringReview | null>(null);
const keep = ref<string[]>([]);
/** Rutas ya importadas con otras operaciones para las que se pide la revisión siguiente. */
const revise = ref<string[]>([]);
const sheetFilter = ref<string | null>(null);
const statusFilter = ref<string | null>(null);
const menu = ref();
const menuRow = ref<ReviewRow | null>(null);

const counters = [
  { key: "total", label: "Filas", css: "" }, { key: "create", label: "Se crean", css: "eng-create" }, { key: "update", label: "Se actualizan", css: "eng-create" }, { key: "reuse", label: "Se reutilizan", css: "" },
  { key: "conflict", label: "Conflictos", css: "eng-conflict" }, { key: "error", label: "Errores", css: "eng-issue" },
  { key: "notes", label: "Avisos", css: "" },
];
const statusOptions = [{ value: "ISSUES", label: "Con errores o conflictos" }, { value: "NOTES", label: "Con avisos" }, ...(Object.keys(statusLabels) as ReviewStatus[]).map((s) => ({ value: s as string, label: statusLabels[s] }))];
const sheetOptions = computed(() => (review.value?.sheets ?? []).filter((s) => s.total).map((s) => s.name));
const rows = computed(() => (review.value?.rows ?? []).filter((r) => (!sheetFilter.value || r.sheet === sheetFilter.value)
  && (!statusFilter.value || (statusFilter.value === "ISSUES" ? r.status === "ERROR" || r.status === "CONFLICT" : statusFilter.value === "NOTES" ? r.notes.length > 0 : r.status === statusFilter.value))));
const keepable = computed(() => (review.value?.rows ?? []).filter((r) => r.canKeep && !r.kept));
const revisable = computed(() => (review.value?.rows ?? []).filter((r) => r.canRevise && !r.revised));
const withRemarks = computed(() => (review.value?.rows ?? []).some((r) => r.issues.length || r.notes.length || r.changes?.length));
const severity = (r: ReviewRow) => (r.status === "ERROR" ? "danger" : r.status === "CONFLICT" ? "warn" : r.status === "CREATE" ? "success" : r.status === "UPDATE" ? "info" : "secondary");
const verdict = computed(() => {
  const r = review.value!;
  const issues = r.sheets.reduce((n, s) => n + s.error + s.conflict, 0);
  if (r.imported) return { severity: "success", icon: "pi pi-check-circle", title: `Importado: ${createdSummary(r.created)}.`, text: "Las rutas y listas nuevas están en borrador. Revísalas y publícalas cuando estén listas." + (r.created.articles ? " Completa las características de cada clase en la ficha del artículo." : "") };
  if (r.blocked) return { severity: "warn", icon: "pi pi-exclamation-triangle", title: `Hay ${issues.toLocaleString("es-ES")} ${issues === 1 ? "fila" : "filas"} por resolver.`, text: "No se importa nada hasta que todo el archivo esté limpio. Corrígelo en Excel y vuelve a cargarlo." + (keepable.value.length ? " En centros, fases, procesos y artículos también puedes conservar los datos de KiwiKERP desde el menú de la fila." : "") + (revisable.value.length ? " Las rutas que ya existen con otro orden u otros tiempos se corrigen con una revisión nueva en borrador: compara el orden y créala desde el menú de la fila." : "") };
  if (r.nothingToCreate) return { severity: "info", icon: "pi pi-info-circle", title: "No hay nada que importar.", text: "Todo lo del archivo ya está en KiwiKERP." };
  return { severity: "success", icon: "pi pi-check-circle", title: `Listo para importar: ${createdSummary(r.created)}.`, text: "Todavía no se ha guardado nada. Las rutas y listas entrarán en borrador y lo vigente no cambia." };
});
const menuItems = computed(() => {
  const row = menuRow.value, items = [];
  if (row?.canRevise) items.push(row.revised
    ? { label: "No crear la revisión nueva", icon: "pi pi-undo", command: () => decide(keep.value, revise.value.filter((x) => x !== row.id)) }
    : { label: "Crear revisión nueva en borrador", icon: "pi pi-copy", command: () => reviseRows([row.id]) });
  if (row?.canKeep) items.push(row.kept
    ? { label: "Volver a marcar como conflicto", icon: "pi pi-undo", command: () => releaseRow(row.id) }
    : { label: "Conservar lo de KiwiKERP", icon: "pi pi-lock", command: () => keepRows([row.id]) });
  return items;
});
function openMenu(event: Event, row: ReviewRow) { menuRow.value = row; menu.value.toggle(event); }

async function guard(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true; error.value = "";
  try { await action(); } catch (e: any) {
    const data = e?.response?.data;
    if (e?.response?.status === 409 && data?.review) { review.value = data.review; focusIssues(); }
    error.value = typeof data === "string" && data ? data : data?.message || (e?.response ? "No se pudo completar la importación." : e?.message) || "No se pudo completar la importación.";
  } finally { busy.value = false; }
}
const post = async (path: string) => (await axios.post<EngineeringReview>(backendUrl(`/WebManufacturingImports/${path}`), {
  filename: filename.value, sheets: read.value!.sheets, phaseCategory: phaseCategory.value, keep: keep.value, revise: revise.value, fingerprint: review.value?.fingerprint,
}, auth.portalRequestConfig())).data;

const onSelect = (event: Event) => { const input = event.target as HTMLInputElement; const file = input.files?.[0]; input.value = ""; if (file) void load(file); };
const onDrop = (event: DragEvent) => { const file = event.dataTransfer?.files[0]; if (file) void load(file); };
async function load(file: File) {
  await guard(async () => {
    read.value = null; review.value = null; keep.value = []; revise.value = []; filename.value = "";
    if (!/\.xlsx?$/i.test(file.name)) throw new Error("Selecciona un archivo .xlsx o .xls.");
    if (file.size > 10 * 1024 * 1024) throw new Error("El archivo supera 10 MB.");
    const XLSX = await import("xlsx");
    let book;
    try { book = XLSX.read(await file.arrayBuffer(), { type: "array", cellFormula: true, cellNF: true, cellText: true }); }
    catch { throw new Error("No se puede leer este Excel. Comprueba que no esté protegido y vuelve a guardarlo como .xlsx."); }
    read.value = readEngineeringWorkbook(XLSX, book);
    filename.value = file.name;
  });
}
function focusIssues() { sheetFilter.value = null; statusFilter.value = review.value?.blocked ? "ISSUES" : null; }
async function startReview() { await guard(async () => { review.value = await post("preview"); step.value = 2; focusIssues(); }); }
async function decide(next: string[], nextRevise = revise.value) {
  const before = keep.value, beforeRevise = revise.value;
  keep.value = next; revise.value = nextRevise;
  await guard(async () => {
    try { review.value = await post("preview"); } catch (e) { keep.value = before; revise.value = beforeRevise; throw e; }
    if (!review.value.blocked && statusFilter.value === "ISSUES") statusFilter.value = null;
  });
}
const keepRows = (ids: string[]) => decide([...new Set([...keep.value, ...ids])]);
const reviseRows = (ids: string[]) => decide(keep.value, [...new Set([...revise.value, ...ids])]);
const releaseRow = (id: string) => decide(keep.value.filter((x) => x !== id));
async function run() { await guard(async () => { review.value = await post("run"); step.value = 3; sheetFilter.value = null; statusFilter.value = null; emit("saved"); }); }
async function downloadTemplate() {
  await guard(async () => {
    const [{ default: ExcelJS }, { buildEngineeringTemplate }] = await Promise.all([import("exceljs"), import("@/services/Fabricacion/engineeringTemplate")]);
    const book = buildEngineeringTemplate(ExcelJS, {
      units: catalogs.value.units.map((u) => u.label), categories: catalogs.value.phaseCategories.map((c) => c.label),
      // «Producto» es la clase general: proponerla no sirve para fabricar.
      classes: catalogs.value.technicalClasses?.filter((c) => c.code !== "PRODUCT").map((c) => c.label),
    });
    const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const link = document.createElement("a");
    link.href = url; link.download = "Plantilla_ingenieria_KiwiKERP.xlsx"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
async function downloadReport(onlyIssues: boolean) {
  await guard(async () => downloadImportWorkbook(onlyIssues ? "Incidencias_ingenieria.xlsx" : "Resumen_ingenieria.xlsx", ["Hoja", "Fila", "Registro", "Detalle", "Resultado", "Errores y conflictos", "Avisos"], reportRows(review.value!, onlyIssues)));
}

watch(visible, (open) => {
  if (!open) return;
  step.value = 1; error.value = ""; filename.value = ""; read.value = null; review.value = null; keep.value = []; revise.value = [];
  void guard(async () => { catalogs.value = (await axios.get(backendUrl("/WebManufacturingImports/catalogs"), auth.portalRequestConfig())).data; });
});
</script>

<style scoped>
.eng-body { height: min(620px, 68vh); overflow: auto; padding-right: 0.25rem; }
.eng-steps { max-width: 34rem; margin: 0 auto 1rem; }
.eng-text { color: var(--p-text-muted-color); line-height: 1.5; max-width: 80ch; }
.eng-muted { color: var(--p-text-muted-color); }
.eng-drop { display: flex; flex-direction: column; align-items: center; gap: 0.6rem; padding: 2rem 1rem; border: 2px dashed #b9c88c; border-radius: 12px; position: relative; background: #fcfef7; text-align: center; cursor: pointer; }
.eng-drop input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.eng-drop:focus-within { outline: 2px solid #7b9c0a; outline-offset: 2px; }
.eng-drop > i { font-size: 2rem; color: #718b14; }
.eng-drop small { color: var(--p-text-muted-color); }
.eng-field { display: flex; flex-direction: column; gap: 0.4rem; max-width: 26rem; }
.eng-field label { font-weight: 600; font-size: 0.9rem; }
.eng-list { margin: 0; padding-left: 1.1rem; }
.eng-sheet { padding: 0; }
.eng-code { overflow-wrap: anywhere; }
.eng-issue { color: var(--p-red-700); }
.eng-conflict { color: var(--p-orange-700); font-weight: 600; }
.eng-create { color: #4d6505; font-weight: 600; }
.eng-changes { display: grid; grid-template-columns: max-content 1fr; gap: 0.15rem 0.75rem; margin: 0 0 0.25rem; }
.eng-changes dt { color: var(--p-text-muted-color); }
.eng-changes dd { margin: 0; overflow-wrap: anywhere; }
.eng-changes .pi { font-size: 0.75rem; color: #4d6505; margin: 0 0.25rem; }
.eng-orders { display: grid; grid-template-columns: max-content 1fr; gap: 0.35rem 0.6rem; }
.eng-orders ol { display: flex; flex-wrap: wrap; gap: 0.25rem; margin: 0; padding: 0; list-style: none; }
.eng-orders li { padding: 0 0.4rem; border: 1px solid var(--p-content-border-color); border-radius: 6px; white-space: nowrap; }
.eng-orders li small { color: var(--p-text-muted-color); }
.eng-orders li.changed { border-color: #9cc10a; background: #eef4d8; font-weight: 600; }
.eng-empty { padding: 1rem; text-align: center; color: var(--p-text-muted-color); }
.eng-verdict :deep(.p-message-text) { color: var(--p-text-color); }
:deep(.eng-right) { text-align: right; }
:deep(th.eng-right .p-datatable-column-header-content) { justify-content: flex-end; }
</style>
