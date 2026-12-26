<template>
  <div>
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
    <Menu ref="menu" :model="items" popup />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Select from "primevue/select";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import type { ReportRow } from "@/services/Calidad/inspectionReports";
import { day } from "@/services/Fabricacion/technicalSheetsApi";

/** Actas recibidas de organismos externos, qué amparan y cuáles quedan por validar. */
const props = defineProps<{ rows: ReportRow[]; canManage: boolean }>();
const emit = defineEmits<{ open: [id: number]; document: [id: number]; register: [] }>();
const SHOW = [{ value: "ALL", label: "Todas" }, { value: "WAITING", label: "Por validar" }, { value: "FAILED", label: "Con algo no conforme" }];
const show = ref("ALL");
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
.ai-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; padding-bottom: 0.85rem; }
.ai-filters > :first-child { flex: 0 1 28rem; }
.ai-new { margin-left: auto; }
.ai-shell { height: clamp(380px, calc(100dvh - 490px), 760px); }
small.muted { display: block; color: var(--p-text-muted-color); }
.ai-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; cursor: pointer; }
.ai-link:hover { text-decoration: underline; }
.ai-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.ai-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.ai-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
