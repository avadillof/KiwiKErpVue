<template>
  <div>
    <div v-if="submissions.length" class="ai-mode"><SelectButton v-model="mode" :options="MODES" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Qué actas ver" /></div>
    <template v-if="mode === 'inbox' && submissions.length">
      <div class="ai-shell">
        <GenericDataTable :localRows="sentRows" :showPaginator="true" :pageSize="25">
          <Column field="reference" header="Acta" sortable style="min-width: 11rem"><template #body="{ data }"><button type="button" class="ai-link" @click="emit('review', data as unknown as PortalSubmission)">{{ data.reference }}</button><small class="muted">{{ data.report ?? "Sin registrar" }}</small></template></Column>
          <Column field="body" header="Enviada por" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.contact ?? data.inspector }}<small class="muted">{{ data.body }}</small></template></Column>
          <Column field="sentAt" header="Enviada" sortable style="min-width: 9rem"><template #body="{ data }">{{ stamp(data.sentAt as string) }}</template></Column>
          <Column field="lines" header="Recoge" style="min-width: 16rem"><template #body="{ data }">{{ tests(data as unknown as PortalSubmission) }}<small class="muted">{{ some([...new Set((data as unknown as PortalSubmission).lines.map((l) => l.order))]) }}</small></template></Column>
          <Column field="file" header="Archivo" sortable style="min-width: 11rem"><template #body="{ data }"><Tag :value="ANALYSIS[data.file as keyof typeof ANALYSIS].label" :severity="ANALYSIS[data.file as keyof typeof ANALYSIS].severity" :icon="ANALYSIS[data.file as keyof typeof ANALYSIS].icon" /></template></Column>
          <Column field="status" header="Situación" sortable style="min-width: 10rem"><template #body="{ data }"><Tag :value="sentLook(data as unknown as PortalSubmission).label" :severity="sentLook(data as unknown as PortalSubmission).severity" /></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones del acta ${data.reference}`" @click="toggleSent($event, data as unknown as PortalSubmission)" /></template></Column>
        </GenericDataTable>
      </div>
    </template>
    <template v-else>
    <div v-if="!rows.length" class="ai-empty"><i class="pi pi-file-check" aria-hidden="true"></i><b>Todavía no hay actas</b><p>Cuando un inspector o un laboratorio envíe la suya, regístrala una vez y marca los ensayos y las series que ampara.</p><Button v-if="canManage" label="Registrar acta" icon="pi pi-plus" @click="emit('register')" /></div>
    <template v-else>
      <div class="ai-filters"><IconField><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por número, organismo, orden o serie" aria-label="Buscar" fluid /></IconField><Select v-model="show" :options="SHOW" optionLabel="label" optionValue="value" aria-label="Situación" /><Button v-if="canManage" label="Registrar acta" icon="pi pi-plus" class="ai-new" @click="emit('register')" /></div>
      <div class="ai-shell">
        <GenericDataTable :localRows="filtered" :showPaginator="true" :pageSize="25">
          <Column field="reference" header="Acta" sortable style="min-width: 11rem"><template #body="{ data }"><button type="button" class="ai-link" @click="emit('open', data.id as number)">{{ data.reference }}</button><small class="muted">{{ data.code }}</small></template></Column>
          <Column field="body" header="Organismo" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.body }}<small class="muted">{{ data.inspector }}</small></template></Column>
          <Column field="testedOn" header="Ensayos" sortable style="min-width: 8rem"><template #body="{ data }">{{ day(data.testedOn as string) }}</template></Column>
          <Column field="receivedOn" header="Recibida" sortable style="min-width: 8rem"><template #body="{ data }">{{ day(data.receivedOn as string) }}</template></Column>
          <Column field="total" header="Ampara" sortable style="min-width: 15rem"><template #body="{ data }">{{ data.total === 1 ? "1 resultado" : `${data.total} resultados` }}<small class="muted">{{ some(data.orders as string[]) }}{{ (data.serials as string[]).length ? `. ${some(data.serials as string[])}` : "" }}</small></template></Column>
          <Column field="urgency" header="Situación" sortable style="min-width: 11rem"><template #body="{ data }"><Tag :value="look(data as unknown as ReportRow).label" :severity="look(data as unknown as ReportRow).severity" /></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones del acta ${data.reference}`" @click="toggle($event, data as unknown as ReportRow)" /></template></Column>
        </GenericDataTable>
      </div>
    </template>
    </template>
    <Menu ref="menu" :model="items" popup />
  </div>
</template>

<script setup lang="ts">
import { plantShort as stamp } from "@/libs/plantTime";
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import type { ReportRow } from "@/services/Calidad/inspectionReports";
import { ANALYSIS, isReviewable, type PortalSubmission } from "@/services/Calidad/qualityControlsApi";
import { isChecking, SUBMISSION } from "@/services/Portal/portalInspections";
import { day } from "@/services/Fabricacion/technicalSheetsApi";

/** Actas recibidas de organismos externos, qué amparan y cuáles quedan por validar. */
const props = defineProps<{ rows: ReportRow[]; canManage: boolean; submissions: PortalSubmission[] }>();
const mode = defineModel<"reports" | "inbox">("mode", { default: "reports" });
const emit = defineEmits<{ open: [id: number]; document: [id: number]; register: []; review: [submission: PortalSubmission] }>();
const MODES = computed(() => { const n = props.submissions.filter(isReviewable).length; return [{ value: "reports", label: "Registradas" }, { value: "inbox", label: n ? `Enviadas desde el Portal (${n} por revisar)` : "Enviadas desde el Portal" }]; });
/** La situación del archivo y la del acta van aparte: que uno sea seguro no dice nada de la otra. */
const sentRows = computed(() => props.submissions.map((s) => ({ ...s, file: s.analysis?.state ?? "NONE" })));
const sentLook = (s: PortalSubmission) => (isChecking(s) ? { label: "En cuarentena", severity: "secondary" } : SUBMISSION[s.status]);
const tests = (s: PortalSubmission) => some([...new Set(s.lines.map((l) => l.name))]);
function toggleSent(event: Event, s: PortalSubmission) {
  items.value = [{ label: s.status === "SENT" && props.canManage ? "Revisar" : "Ver detalle", icon: "pi pi-search", command: () => emit("review", s) }, ...(s.reportId ? [{ label: `Abrir ${s.report}`, icon: "pi pi-folder-open", command: () => emit("open", s.reportId!) }] : [])];
  menu.value?.toggle(event);
}
const SHOW = [{ value: "ALL", label: "Todas" }, { value: "WAITING", label: "Por validar" }, { value: "FAILED", label: "Con algo no conforme" }];
const show = defineModel<string>("show", { default: "ALL" });
const search = ref("");
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const some = (list: string[]) => (list.length > 3 ? `${list.slice(0, 3).join(", ")} y ${list.length - 3} más` : list.join(", "));
const look = (r: ReportRow) => (r.failed ? { label: "Con algo no conforme", severity: "danger", order: 0 } : r.waiting ? { label: r.waiting === r.total ? "Por validar" : `Por validar ${r.waiting}`, severity: "info", order: 1 } : r.passed === r.total ? { label: "Aprobada", severity: "success", order: 3 } : { label: "Resuelta", severity: "secondary", order: 2 });
const filtered = computed(() => props.rows.filter((r) => (show.value === "ALL" || (show.value === "WAITING" ? r.waiting > 0 : r.failed > 0)) && plain([r.reference, r.code, r.body, r.inspector ?? "", ...r.orders, ...r.serials].join(" ")).includes(plain(search.value.trim()))).map((r) => ({ ...r, urgency: look(r).order })));
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function toggle(event: Event, r: ReportRow) { items.value = [{ label: r.waiting ? "Revisar y validar" : "Ver qué ampara", icon: "pi pi-file-check", command: () => emit("open", r.id) }, { label: "Ver el documento", icon: "pi pi-external-link", command: () => emit("document", r.id) }]; menu.value?.toggle(event); }
</script>

<style scoped>
.ai-mode { padding: 0 1rem 0.9rem; }
.ai-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; padding-bottom: 0.85rem; }
.ai-filters > :first-child { flex: 0 1 28rem; }
.ai-new { margin-left: auto; }
.ai-shell { height: var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px)); }
small.muted { display: block; color: var(--p-text-muted-color); }
.ai-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; cursor: pointer; }
.ai-link:hover { text-decoration: underline; }
.ai-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.ai-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.ai-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
