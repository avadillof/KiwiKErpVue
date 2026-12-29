<template>
  <div>
    <div v-if="!records.length" class="tt-empty"><i class="pi pi-file-check" aria-hidden="true"></i><b>Todavía no se ha registrado ningún certificado</b><p>Se registran desde «Lo que falta», con el documento que manda el proveedor o el laboratorio.</p></div>
    <template v-else>
      <div class="ne-filters">
        <IconField><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por número, proveedor, artículo, lote o serie" aria-label="Buscar certificados" fluid /></IconField>
        <Select v-model="status" :options="STATES" optionLabel="label" optionValue="value" aria-label="Situación" />
      </div>
      <div class="tt-shell">
        <GenericDataTable :localRows="rows" :showPaginator="true" :pageSize="25">
          <Column field="reference" header="Certificado" sortable style="min-width: 12rem"><template #body="{ data }"><button type="button" class="pa-link" @click="emit('open', Number(data.id))">{{ data.reference || `Sin número (registro ${data.id})` }}</button><small class="muted">{{ data.typeName }}</small></template></Column>
          <Column field="from" header="De" sortable style="min-width: 12rem" />
          <Column field="covers" header="Qué ampara" style="min-width: 17rem" />
          <Column field="issuedOn" header="Fecha" sortable style="width: 8rem"><template #body="{ data }">{{ day(data.issuedOn as string) }}<small v-if="data.expired" class="late">Caducado</small></template></Column>
          <Column field="statusLabel" header="Situación" sortable style="min-width: 9rem"><template #body="{ data }"><Tag :value="look(data).label" :severity="look(data).severity" /><small v-if="data.badLines" class="late">{{ data.badLines === 1 ? "1 línea rechazada" : `${data.badLines} líneas rechazadas` }}</small><small v-if="data.pendingLink" class="muted">Queda por aplicar</small></template></Column>
          <Column field="receivedAt" header="Registrado" sortable style="min-width: 9rem"><template #body="{ data }">{{ day(data.receivedAt as string) }}<small class="muted">{{ data.receivedBy }}</small></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.reference || data.id}`" @click="openMenu($event, data as unknown as CertificateRecord)" /></template></Column>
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
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { amount, RECORD, recordLook, type CertificateRecord, type Coverage, type RecordStatus } from "@/services/Calidad/certificateRecordsApi";

/** Certificados recibidos. Uno puede amparar varios artículos, lotes, series y pedidos. */
const props = defineProps<{ records: CertificateRecord[] }>();
const emit = defineEmits<{ open: [id: number]; document: [record: CertificateRecord] }>();
const status = defineModel<RecordStatus | "ALL">("status", { default: "ALL" });
const search = ref("");
const STATES = [{ value: "ALL", label: "Todos" }, ...(Object.keys(RECORD) as RecordStatus[]).map((value) => ({ value, label: RECORD[value].label }))];
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** «VALV-400: 3 series, lote L1 (20)». */
function covers(lines: Coverage[]): string {
  const by = new Map<string, Coverage[]>();
  for (const l of lines.filter((x) => !x.rejectedAt)) by.set(l.productCode, [...(by.get(l.productCode) ?? []), l]);
  return [...by].map(([code, list]) => {
    const serials = list.filter((l) => l.serialCode), parts = list.filter((l) => !l.serialCode).map((l) => (l.quantity == null ? "todo el artículo" : l.lotCode ? `lote ${l.lotCode} (${amount(l.quantity)})` : amount(l.quantity)));
    if (serials.length) parts.unshift(serials.length === 1 ? `serie ${serials[0].serialCode}` : `${serials.length} series`);
    return `${code}: ${parts.slice(0, 3).join(", ")}${parts.length > 3 ? ` y ${parts.length - 3} más` : ""}`;
  }).join("; ") || "Nada";
}
const today = new Date().toISOString().slice(0, 10);
const rows = computed(() => props.records
  .filter((c) => (status.value === "ALL" || c.status === status.value) && plain([c.reference, c.supplier, c.issuer, c.typeName, c.typeCode, ...c.coverage.flatMap((l) => [l.productCode, l.lotCode, l.serialCode, l.document])].join(" ")).includes(plain(search.value.trim())))
  .map((c) => ({
    ...c, from: [c.supplier, c.issuer].filter(Boolean).join(", "), covers: covers(c.coverage), statusLabel: recordLook(c).label, badLines: c.coverage.filter((l) => l.rejectedAt).length, expired: !!c.validUntil && c.validUntil.slice(0, 10) < today,
    pendingLink: (c.status === "RECEIVED" || c.status === "VALIDATED") && c.coverage.some((l) => l.free != null && Number(l.free) > 0),
  })));
const look = (c: any) => recordLook(c);
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, c: CertificateRecord) {
  items.value = [{ label: c.status === "RECEIVED" ? "Revisar" : "Ver", icon: "pi pi-verified", command: () => emit("open", c.id) }, { label: "Abrir el documento", icon: "pi pi-file", command: () => emit("document", c) }];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.ne-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding-bottom: 0.85rem; }
.ne-filters > :first-child { flex: 0 1 30rem; }
.tt-shell { height: var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px)); }
.muted { color: var(--p-text-muted-color); }
small.muted, .late { display: block; }
.late { color: var(--p-red-700); }
.pa-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.pa-link:hover { text-decoration: underline; }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
