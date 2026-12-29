<template>
  <div>
    <div class="op-filters">
      <SelectButton v-if="missing" v-model="mode" :options="MODES" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Qué se enseña"><template #option="{ option }">{{ option.label }}<Badge v-if="option.value === 'missing' && missing.length" :value="missing.length" severity="warn" class="ml-2" /></template></SelectButton>
      <IconField class="op-search"><InputIcon class="pi pi-search" /><InputText v-model="search" :placeholder="mode === 'missing' ? 'Buscar por orden, artículo o tipo' : 'Buscar por código, serie, orden, cliente o pedido'" aria-label="Buscar certificados propios" fluid /></IconField>
      <Select v-if="mode === 'records'" v-model="status" :options="STATES" optionLabel="label" optionValue="value" aria-label="Situación" />
      <Button v-if="canPrepare" label="Preparar certificado" icon="pi pi-plus" class="op-new" @click="emit('prepare')" />
    </div>
    <template v-if="mode === 'records'">
      <div v-if="!rows.length" class="op-empty"><i class="pi pi-verified" aria-hidden="true"></i><b>{{ records.length ? "Ninguno coincide" : "Todavía no hay certificados propios" }}</b><p>{{ records.length ? "Cambia la búsqueda o la situación." : "Se preparan desde una orden, mientras se fabrica o al terminarla, con los ensayos y materiales que ya están registrados." }}</p></div>
      <div v-else class="op-shell" :style="{ height }">
        <GenericDataTable :localRows="rows" :showPaginator="true" :pageSize="25">
          <Column field="code" header="Certificado" sortable style="min-width: 13rem"><template #body="{ data }"><button type="button" class="op-link" @click="emit('open', Number(data.id))">{{ data.code }}</button> {{ rev(data.number as number) }}<small class="muted">{{ data.typeName }}</small></template></Column>
          <Column field="productCode" header="Artículo" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.productCode }}<small class="muted">{{ data.product }}</small></template></Column>
          <Column field="units" header="Ampara" style="min-width: 12rem"><template #body="{ data }">{{ data.units }}<small class="muted">{{ data.orderCodes }}</small></template></Column>
          <Column field="customer" header="Cliente y pedido" sortable style="min-width: 12rem"><template #body="{ data }">{{ data.customer ?? "—" }}<small v-if="data.salesOrder" class="muted">{{ data.salesOrder }}</small></template></Column>
          <Column field="date" header="Fecha" sortable style="width: 8rem"><template #body="{ data }">{{ day(data.date as string) }}</template></Column>
          <Column field="stateLabel" header="Situación" sortable style="min-width: 13rem"><template #body="{ data }"><Tag :value="look(data).label" :severity="look(data).severity" /><small v-if="(data.problems as string[]).length" class="late" v-tooltip.top="(data.problems as string[]).join('\n')"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> Una evidencia ya no vale</small><small v-else-if="data.status === 'SIGNING' && data.signatures" class="muted">{{ data.signed }} de {{ data.signatures }} firmas</small></template></Column>
          <Column field="responsible" header="Responsable" sortable style="min-width: 9rem" />
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="toggle($event, data as unknown as OwnCertificate)" /></template></Column>
        </GenericDataTable>
      </div>
    </template>
    <template v-else>
      <div v-if="!lacking.length" class="op-empty"><i class="pi pi-check-circle" aria-hidden="true"></i><b>{{ missing?.length ? "Ninguna coincide" : "No falta ningún certificado propio" }}</b><p>Aquí salen las órdenes que tienen que llevar uno y todavía no lo tienen emitido.</p></div>
      <div v-else class="op-shell" :style="{ height }">
        <GenericDataTable :localRows="lacking" :showPaginator="true" :pageSize="25">
          <Column field="order" header="Orden" sortable style="min-width: 10rem"><template #body="{ data }"><b>{{ data.order }}</b><small class="muted">{{ data.finished ? "Terminada" : "En fabricación" }}</small></template></Column>
          <Column field="productCode" header="Artículo" sortable style="min-width: 14rem"><template #body="{ data }">{{ data.productCode }}<small class="muted">{{ data.product }}</small></template></Column>
          <Column field="type" header="Certificado que falta" sortable style="min-width: 14rem" />
          <Column field="covered" header="Emitidas" sortable style="width: 9rem"><template #body="{ data }">{{ amount(data.covered as number) }} de {{ amount(data.total as number) }}</template></Column>
          <Column field="pending" header="Por certificar" sortable style="min-width: 12rem"><template #body="{ data }"><b>{{ amount(data.pending as number) }}</b><small v-if="data.overlap" class="over" v-tooltip.top="overlapText(data as unknown as OwnMissing)"><i class="pi pi-clone" aria-hidden="true"></i> Borradores solapados</small></template></Column>
          <Column field="effect" header="Mientras tanto" style="min-width: 13rem" />
          <Column field="stateLabel" header="Situación" sortable style="min-width: 11rem"><template #body="{ data }"><Tag :value="data.stateLabel" :severity="NEED_STATUS[data.status as OwnNeedStatus].severity" /><small v-if="data.reason" class="late">{{ data.reason }}</small></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.order}`" @click="toggleMissing($event, data as unknown as OwnMissing)" /></template></Column>
        </GenericDataTable>
      </div>
    </template>
    <Menu ref="menu" :model="items" popup />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Badge from "primevue/badge";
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
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { amount, BLOCKS } from "@/services/Calidad/certificateRecordsApi";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { NEED_STATUS, overlapText, OWN_STATUS, ownApi, ownFile, ownLook, unitsText, type OwnCertificate, type OwnMissing, type OwnNeedStatus, type OwnStatus } from "@/services/Calidad/ownCertificatesApi";
import { day, rev, saveBlob } from "@/services/Fabricacion/technicalSheetsApi";

/** Certificados que emite la empresa y, si se pasan, las órdenes a las que les falta el suyo. Una tabla cada vez. */
const props = withDefaults(defineProps<{ records: OwnCertificate[]; missing?: OwnMissing[]; canPrepare: boolean; height?: string }>(), { height: "var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px))" });
const emit = defineEmits<{ open: [id: number]; prepare: [from?: { productId: number; typeId: number; orderId: number }] }>();
const mode = defineModel<"records" | "missing">("mode", { default: "records" });
const status = defineModel<OwnStatus | "ALL" | "OPEN" | "BROKEN">("status", { default: "ALL" });
const toast = useToast();
const search = ref("");
const MODES = [{ value: "records", label: "Expedientes" }, { value: "missing", label: "Falta emitir" }];
const STATES = [{ value: "ALL", label: "Todas las situaciones" }, { value: "OPEN", label: "Sin terminar" }, { value: "BROKEN", label: "Con una evidencia que no vale" }, ...(Object.keys(OWN_STATUS) as OwnStatus[]).map((value) => ({ value, label: OWN_STATUS[value].label }))];
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const has = (...parts: unknown[]) => plain(parts.join(" ")).includes(plain(search.value.trim()));
const inState = (c: OwnCertificate) => (status.value === "ALL" ? true : status.value === "OPEN" ? ["DRAFT", "REVIEW", "SIGNING"].includes(c.status) : status.value === "BROKEN" ? c.problems.length > 0 : c.status === status.value);
const rows = computed(() => props.records
  .filter((c) => inState(c) && has(c.code, c.typeName, c.productCode, c.product, c.customer ?? "", c.salesOrder ?? "", ...c.orders.map((o) => o.code), ...c.serials, ...c.lots))
  .map((c) => ({ ...c, units: unitsText(c), orderCodes: c.orders.length > 2 ? `${c.orders.length} órdenes` : c.orders.map((o) => o.code).join(", "), stateLabel: ownLook(c).label, responsible: c.issuedBy ?? c.validatedBy ?? c.preparedBy ?? c.createdBy })));
const lacking = computed(() => (props.missing ?? []).filter((m) => has(m.order, m.productCode, m.product, m.type)).map((m) => ({ ...m, id: `${m.orderId}-${m.typeId}`, stateLabel: NEED_STATUS[m.status].label, effect: m.blocks ? BLOCKS[m.blocks] : "Solo avisa" })));
const look = (c: any) => ownLook(c);
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
async function download(c: OwnCertificate) {
  try { saveBlob(await ownApi.pdf(c.revisionId, c.signed || undefined), ownFile(c)); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido descargar", detail: certificateMessage(e), life: 6000 }); }
}
function toggle(event: Event, c: OwnCertificate) {
  items.value = [{ label: "Abrir el expediente", icon: "pi pi-folder-open", command: () => emit("open", c.id) }, ...(c.hasPdf ? [{ label: c.signed ? "Descargar el firmado" : "Descargar el PDF", icon: "pi pi-download", command: () => void download(c) }] : [])];
  menu.value?.toggle(event);
}
function toggleMissing(event: Event, m: OwnMissing) {
  items.value = [...(m.ownCertificateId ? [{ label: `Abrir ${m.reference}`, icon: "pi pi-folder-open", command: () => emit("open", m.ownCertificateId!) }] : []), ...(props.canPrepare ? [{ label: m.ownCertificateId ? "Preparar otro" : "Preparar el certificado", icon: "pi pi-plus", command: () => emit("prepare", { productId: m.productId, typeId: m.typeId, orderId: m.orderId }) }] : [])];
  if (!items.value.length) items.value = [{ label: "Nadie lo ha preparado todavía", disabled: true }];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.op-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding-bottom: 0.85rem; }
.op-search { flex: 0 1 26rem; }
.op-new { margin-left: auto; }
.muted { color: var(--p-text-muted-color); }
small.muted, .late { display: block; }
.late { color: var(--p-red-700); }
.over { display: block; color: var(--p-orange-700); }
.op-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.op-link:hover { text-decoration: underline; }
.op-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 3.5rem 1.5rem; text-align: center; }
.op-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.op-empty p { max-width: 60ch; margin: 0; color: var(--p-text-muted-color); line-height: 1.5; }
@media (max-width: 640px) { .op-search { flex-basis: 100%; } .op-new { margin-left: 0; } }
</style>
