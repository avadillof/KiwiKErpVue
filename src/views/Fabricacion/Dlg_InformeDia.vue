<template>
  <Dialog v-model:visible="visible" modal header="Plan de taller" :style="{ width: 'min(1240px, 97vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving" class="kiwik-dialog">
    <Tabs v-model:value="tab" class="rep-tabs">
      <TabList>
        <Tab value="plan"><i class="pi pi-file-pdf" aria-hidden="true"></i> Plan del día</Tab>
        <Tab value="archive"><i class="pi pi-folder-open" aria-hidden="true"></i> Entregados a taller</Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="plan">
          <div class="rep-bar">
            <FloatLabel variant="on">
              <DatePicker id="repDate" v-model="day" dateFormat="dd/mm/yy" :minDate="today" :maxDate="maxDay" showIcon :disabled="loading || saving" @update:modelValue="rebuild" />
              <label for="repDate">Día</label>
            </FloatLabel>
            <Button label="Hoy" size="small" text severity="secondary" :disabled="loading || saving" @click="setOffset(0)" />
            <Button label="Mañana" size="small" text severity="secondary" :disabled="loading || saving" @click="setOffset(1)" />
            <FloatLabel v-if="canArchive" variant="on" class="rep-to">
              <Select inputId="repTo" v-model="recipient" :options="recipientOptions" optionLabel="label" filter :filterFields="['name', 'code', 'jobTitle']" filterPlaceholder="Nombre, código o puesto" showClear
                :loading="recipientsLoading" :disabled="saving || !!archived" :invalid="!!recipientsError" fluid emptyMessage="No hay empleados en alta" emptyFilterMessage="Ningún empleado en alta coincide">
                <template #option="{ option }"><div class="rep-person"><span>{{ option.name }}</span><small>{{ [option.code, option.jobTitle].filter(Boolean).join(" · ") }}</small></div></template>
              </Select>
              <label for="repTo">Se entrega a (opcional)</label>
            </FloatLabel>
          </div>
          <Message v-if="recipientsError" severity="warn" :closable="false" class="mb-2">{{ recipientsError }}</Message>
          <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
          <Message v-else-if="archived" severity="success" icon="pi pi-check-circle" :closable="false">
            <b>{{ archived.code }}</b> {{ reused ? "ya estaba archivado y el plan no ha cambiado desde entonces." : "archivado y descargado." }} Lo tienes en «Entregados a taller».
          </Message>
          <Message v-else-if="!loading" severity="info" icon="pi pi-info-circle" :closable="false">{{ canArchive ? "Vista previa. Al bajarlo a taller se le da un número de documento y se guarda una copia exacta que no se puede modificar ni borrar desde KiwiKERP." : "Vista previa. Lo entrega a taller quien gestiona la planificación; los ya entregados están en «Entregados a taller»." }}</Message>
          <Skeleton v-if="loading" height="54vh" class="rep-frame" />
          <iframe v-else-if="url" :src="url" class="rep-frame" title="Plan de taller en PDF"></iframe>
        </TabPanel>

        <TabPanel value="archive">
          <template v-if="viewing">
            <div class="rep-bar">
              <Button label="Volver a la lista" icon="pi pi-arrow-left" size="small" text severity="secondary" @click="closeViewing" />
              <b>{{ viewing.code }}</b>
              <span class="muted">Generado el {{ stamp(viewing.createdAt) }} por {{ viewing.createdBy }}</span>
              <Button label="Descargar" icon="pi pi-download" size="small" severity="secondary" outlined class="rep-push" @click="download(viewing)" />
            </div>
            <iframe v-if="viewUrl" :src="viewUrl" class="rep-frame" :title="`Plan archivado ${viewing.code}`"></iframe>
            <small class="muted rep-hash">Huella SHA-256 comprobada: {{ viewing.hash }}</small>
          </template>
          <template v-else>
            <div class="rep-bar">
              <FloatLabel variant="on"><DatePicker id="repFrom" v-model="from" dateFormat="dd/mm/yy" showIcon showButtonBar /><label for="repFrom">Días desde</label></FloatLabel>
              <FloatLabel variant="on"><DatePicker id="repUntil" v-model="until" dateFormat="dd/mm/yy" showIcon showButtonBar /><label for="repUntil">hasta</label></FloatLabel>
              <small class="muted">Busca por documento, por una OF incluida, o por quién lo generó o lo recibió.</small>
            </div>
            <div class="rep-list">
              <GenericDataTable v-if="tab === 'archive'" :key="listKey" endpoint="WebGetManufacturingDayPlans" :requestConfig="auth.portalRequestConfig" :params="listParams" :showPaginator="true" :filterable="true" :showActions="true" :pageSize="10" :pageSizeOptions="[10, 25, 50]">
                <Column field="code" header="Documento" style="min-width: 170px"><template #body="{ data }"><strong>{{ data.code }}</strong><br /><small class="muted">Versión {{ data.version }}</small></template></Column>
                <Column field="day" header="Día del plan" style="min-width: 120px"><template #body="{ data }">{{ dayText(data.day) }}</template></Column>
                <Column field="createdAt" header="Generado" style="min-width: 160px"><template #body="{ data }">{{ stamp(data.createdAt) }}<br /><small class="muted">{{ data.createdBy }}</small></template></Column>
                <Column field="deliveredTo" header="Entregado a" style="min-width: 150px"><template #body="{ data }">{{ data.deliveredTo || "–" }}</template></Column>
                <Column field="orders" header="Órdenes" style="min-width: 230px"><template #body="{ data }"><span :title="data.orders">{{ ordersText(data.orders) }}</span><br /><small class="muted">{{ data.phases }} {{ data.phases === 1 ? "fase" : "fases" }}</small></template></Column>
                <Column header="Acciones" style="width: 85px"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded aria-label="Acciones del plan archivado" @click.stop="openMenu($event, data)" /></template></Column>
              </GenericDataTable>
            </div>
            <Menu ref="menu" :model="menuItems" popup />
          </template>
        </TabPanel>
      </TabPanels>
    </Tabs>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button v-if="tab === 'plan' && !archived && canArchive" label="Archivar y descargar" icon="pi pi-download" :loading="saving" :disabled="!report || loading || !!error" @click="archive" />
          <Button v-else-if="tab === 'plan' && archived" label="Descargar otra vez" icon="pi pi-download" @click="download(archived)" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Menu from "primevue/menu";
import Message from "primevue/message";
import Select from "primevue/select";
import Skeleton from "primevue/skeleton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { archiveDayPlan, fetchArchivedPdf, listDayPlanRecipients, prepareDayPlan, type ArchivedDayPlan, type DayPlanRecipient } from "@/services/Fabricacion/dayPlanArchive";
import { buildDayReport, type DayReport, type ReportSource } from "@/services/Fabricacion/dayReport";
import { loadAgendaRows } from "@/services/Fabricacion/operatorAgenda";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { listIncidents, toIsoDate } from "@/services/Fabricacion/simulatorApi";
import { buildDayPlanPdf, dayPlanContent, dayPlanOrders } from "@/services/Informes/manufacturingDayPlanPdf";

const props = defineProps<{ modelValue: boolean; initialDay?: string }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const toast = useToast();
const auth = useAuthStore();
/** Entregarlo a taller lo archiva: es de quien gestiona la planificación. Los demás lo consultan. */
const canArchive = computed(() => useSecurityStore().hasPermission(PERM.MANUFACTURING_ORDERS));
const companyStore = useCompanyStore();
const company = () => ({ name: companyStore.companyInfo.nameCompany, slogan: companyStore.companyInfo.sloganCompany, logoUrl: companyStore.companyInfo.urlLogo });

const tab = ref<string | number>("plan");
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const today = ref(startOfToday());
const maxDay = computed(() => { const d = new Date(today.value); d.setDate(d.getDate() + 13); return d; });
const day = ref<Date>(startOfToday());
const recipient = ref<DayPlanRecipient | null>(null);
const recipients = ref<DayPlanRecipient[]>([]);
const recipientsLoading = ref(false);
const recipientsError = ref("");
const recipientOptions = computed(() => recipients.value.map((person) => ({ ...person, label: person.name })));
/** Si falla, el plan se puede archivar igual sin indicar a quién se entrega. */
async function loadRecipients() {
  recipientsLoading.value = true;
  recipientsError.value = "";
  try {
    recipients.value = await listDayPlanRecipients();
  } catch (e) {
    recipients.value = [];
    recipientsError.value = `No se han podido cargar los empleados; puedes archivar el plan sin indicar a quién se entrega. ${ordMessage(e, "")}`;
  } finally {
    recipientsLoading.value = false;
  }
}
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const report = ref<DayReport | null>(null);
const archived = ref<ArchivedDayPlan | null>(null);
const reused = ref(false);
let source: ReportSource | null = null;
let incidents: Awaited<ReturnType<typeof listIncidents>> = [];

const url = ref("");
const viewUrl = ref("");
function show(target: typeof url, blob: Blob | null) {
  if (target.value) URL.revokeObjectURL(target.value);
  target.value = blob ? URL.createObjectURL(blob) : "";
}
onBeforeUnmount(() => { show(url, null); show(viewUrl, null); });

const longDate = (d: Date) => d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());
const dayText = (iso: string) => iso.split("-").reverse().join("/");
const stamp = (iso: string) => `${dayText(iso.slice(0, 10))} ${iso.slice(11, 16)}`;
const ordersText = (orders: string | null) => { const list = (orders ?? "").split(", ").filter(Boolean); return list.length > 3 ? `${list.slice(0, 3).join(", ")} y ${list.length - 3} más` : list.join(", ") || "–"; };

/** Se abre con el día que se está mirando; si queda fuera de lo consultable, con el más cercano. */
function openingDay() {
  const asked = props.initialDay ? new Date(`${props.initialDay}T00:00:00`) : today.value;
  return new Date(Math.min(maxDay.value.getTime(), Math.max(today.value.getTime(), asked.getTime())));
}

let turn = 0;
async function rebuild() {
  archived.value = null;
  if (!source || !day.value) return;
  const mine = ++turn;
  report.value = buildDayReport(source, incidents, toIsoDate(day.value), longDate(day.value));
  try {
    const pdf = await buildDayPlanPdf(report.value, company(), null);
    if (mine === turn) show(url, pdf);
  } catch (e) {
    if (mine === turn) error.value = `No se pudo componer el PDF. ${ordMessage(e, "")}`;
  }
}
const setOffset = (days: number) => { const d = startOfToday(); d.setDate(d.getDate() + days); day.value = d; void rebuild(); };

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [monitor, open, plan] = await Promise.all([ordGet<ReportSource>("/WebGetManufacturingMonitor", { days: 30 }), listIncidents(), loadAgendaRows()]);
    const material = new Map(plan.map((row) => [row.pkid, row.materialBlock]));
    for (const job of [...monitor.machines.flatMap((m) => m.jobs), ...monitor.unassigned]) job.materialBlock = material.get(job.pkid) ?? null;
    source = monitor;
    incidents = open;
    await rebuild();
  } catch (e) {
    report.value = null;
    error.value = `No se pudo calcular el plan del día. ${ordMessage(e)}`;
  } finally {
    loading.value = false;
  }
}

function save(blob: Blob, code: string) {
  const link = document.createElement("a");
  const href = URL.createObjectURL(blob);
  link.href = href;
  link.download = `Plan_de_taller_${code}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
async function download(item: ArchivedDayPlan) {
  try {
    save(await fetchArchivedPdf(item.id), item.code);
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudo descargar", detail: ordMessage(e), life: 6000 });
  }
}

/** Primero se archiva y luego se descarga: nunca sale a taller un papel del que no quede copia. */
async function archive() {
  const current = report.value;
  if (!current || saving.value) return;
  saving.value = true;
  error.value = "";
  const to = recipient.value?.name.trim() ?? "";
  try {
    const content = dayPlanContent(current);
    const ticket = await prepareDayPlan(current.date, content);
    if (ticket.existing && (ticket.existing.deliveredTo ?? "") === to) {
      const pdf = await fetchArchivedPdf(ticket.existing.id);
      show(url, pdf);
      save(pdf, ticket.existing.code);
      reused.value = true;
      archived.value = ticket.existing;
    } else {
      const pdf = await buildDayPlanPdf(current, company(), { code: ticket.code, version: ticket.version, user: ticket.user, at: ticket.at, deliveredTo: to });
      const stored = await archiveDayPlan({ day: current.date, version: ticket.version, content, deliveredToId: recipient.value?.id ?? null, deliveredTo: to, phases: current.phases, orders: dayPlanOrders(current) }, pdf);
      show(url, pdf);
      save(pdf, stored.code);
      reused.value = false;
      archived.value = stored;
    }
    listKey.value++;
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha archivado el plan", detail: ordMessage(e), life: 7000 });
  } finally {
    saving.value = false;
  }
}

// ------------------------------------------------------------------ archivo
const from = ref<Date | null>(null);
const until = ref<Date | null>(null);
const listKey = ref(0);
const listParams = computed(() => ({ from: from.value ? toIsoDate(from.value) : undefined, to: until.value ? toIsoDate(until.value) : undefined }));
watch(listParams, () => { listKey.value++; });
const viewing = ref<ArchivedDayPlan | null>(null);
const menu = ref();
const menuRow = ref<ArchivedDayPlan | null>(null);
const openMenu = (event: Event, row: ArchivedDayPlan) => { menuRow.value = row; menu.value?.toggle(event); };
const menuItems = computed(() => {
  const row = menuRow.value;
  return row ? [
    { label: "Ver", icon: "pi pi-eye", command: () => void view(row) },
    { label: "Descargar", icon: "pi pi-download", command: () => void download(row) },
  ] : [];
});
async function view(row: ArchivedDayPlan) {
  try {
    show(viewUrl, await fetchArchivedPdf(row.id));
    viewing.value = row;
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudo abrir el plan archivado", detail: ordMessage(e), life: 7000 });
  }
}
function closeViewing() {
  viewing.value = null;
  show(viewUrl, null);
}

watch(() => props.modelValue, (open) => {
  if (!open) return;
  tab.value = "plan";
  closeViewing();
  archived.value = null;
  recipient.value = null;
  today.value = startOfToday();
  day.value = openingDay();
  void load();
  if (canArchive.value) void loadRecipients();
}, { immediate: true });
</script>

<style scoped>
.rep-tabs :deep(.p-tabpanels) { padding: 14px 0 0; }
.rep-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; }
.rep-to { flex: 1 1 260px; max-width: 420px; margin-left: auto; }
.rep-person { display: grid; line-height: 1.3; }
.rep-person small { color: #56637a; }
.rep-push { margin-left: auto; }
.rep-frame { display: block; width: 100%; height: 54vh; margin-top: 12px; border: 1px solid #dfe5cf; border-radius: 10px; background: #f4f6ef; }
.rep-list { height: 54vh; display: flex; flex-direction: column; }
.rep-list > :deep(.table-container) { flex: 1 1 auto; min-height: 0; height: auto; }
.rep-hash { display: block; margin-top: 8px; overflow-wrap: anywhere; }
.muted { color: #56637a; }
</style>
