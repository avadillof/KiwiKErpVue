<template>
  <div>
    <div v-if="!receptions.length" class="tt-empty"><i class="pi pi-check-circle" aria-hidden="true"></i><b>No hay material esperando un certificado</b><p>Lo que se reciba sin su certificado validado saldrá aquí, con lo que no se puede hacer mientras tanto.</p></div>
    <template v-else>
      <div class="ne-filters"><IconField><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por albarán, artículo, lote o serie" aria-label="Buscar material" fluid /></IconField></div>
      <div class="tt-shell">
        <GenericDataTable :localRows="rows" :showPaginator="true" :pageSize="25">
          <Column field="delivery" header="Recibido con" sortable style="min-width: 10rem"><template #body="{ data }"><b>{{ data.delivery }}</b><small class="muted">{{ data.supplier }}, {{ day(data.receivedAt as string) }}</small></template></Column>
          <Column field="productCode" header="Artículo" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.productCode }}<small class="muted">{{ data.identity }}</small></template></Column>
          <Column field="typeName" header="Falta" sortable style="min-width: 12rem"><template #body="{ data }">{{ data.typeName }}<small class="muted">{{ data.document }}</small></template></Column>
          <Column field="held" header="Retenido" sortable style="width: 8rem"><template #body="{ data }"><b class="held">{{ amount(data.held) }}</b><small v-if="!data.serials" class="muted">de {{ amount(data.quantity) }}</small></template></Column>
          <Column field="why" header="Por qué" sortable style="min-width: 14rem"><template #body="{ data }"><Tag :value="HOLD[data.reason as HoldReason].label" :severity="HOLD[data.reason as HoldReason].severity" /><small v-if="data.replacing" class="muted">{{ data.replacing }}</small></template></Column>
          <Column header="Mientras tanto" style="min-width: 13rem"><template #body="{ data }">{{ BLOCKS[(refused(data.reason as HoldReason) ? data.dueRejected : data.duePending) as Step] }}</template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.productCode} de ${data.delivery}`" @click="openMenu($event, data as unknown as Row)" /></template></Column>
        </GenericDataTable>
      </div>
    </template>
    <Menu ref="menu" :model="items" popup />
    <DlgMotivo ref="ask" />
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
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { certificateMessage, type Step } from "@/services/Calidad/certificatesApi";
import { amount, BLOCKS, heldBy, HOLD, HOLDS, recordsApi, refusedLeft, type HoldReason, type Reception, type ReceptionItem } from "@/services/Calidad/certificateRecordsApi";
import { decisions } from "@/services/Calidad/qualityControlsApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";

/** Material recibido que todavía no está amparado. Sigue siendo físico en Almacén: aquí se ve lo que no se puede usar. */
const props = defineProps<{ receptions: Reception[]; canRegister: boolean; canValidate: boolean }>();
const emit = defineEmits<{ changed: []; register: [reception: Reception & { reason: HoldReason }] }>();
const toast = useToast();
const search = ref("");
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const replacing = (r: Row) => { const n = r.reason === "revoked" || r.reason === "rejected" ? r.items.reduce((s, i) => s + Number(i.replacing), 0) : 0; return n > 0 ? `Sustitución por validar: ${amount(n)}` : ""; };
type Row = Reception & { held: number; reason: HoldReason };
const refused = (reason: HoldReason) => reason === "revoked" || reason === "rejected" || reason === "material";
/** Una fila por motivo: de una misma recepción puede haber una parte revocada y otra que solo está pendiente. */
const rows = computed(() => props.receptions
  .filter((r) => plain([r.delivery, r.document, r.supplier, r.productCode, r.productName, r.lotCode, r.typeName, ...r.items.map((i) => i.serialCode)].join(" ")).includes(plain(search.value.trim())))
  .flatMap((r) => HOLDS.map((reason) => ({ ...r, key: `${r.key}|${reason}`, reason, why: HOLDS.indexOf(reason), held: heldBy(r.items, reason), items: r.items.filter((i) => Number(i[reason]) > 0) })))
  .filter((r) => r.held > 0)
  .map((r) => ({ ...r, replacing: replacing(r), identity: r.serials ? (r.items.length === 1 ? `Serie ${r.items[0].serialCode}` : `${r.items.length} series`) + (r.lotCode ? `, lote ${r.lotCode}` : "") : r.lotCode ? `Lote ${r.lotCode}` : r.productName })));
const ask = ref<InstanceType<typeof DlgMotivo>>();
async function remove(r: Row, item: ReceptionItem) {
  const material = r.reason === "material";
  try {
    const places = await recordsApi.places(item.batchId);
    if (!places.length) { toast.add({ severity: "warn", summary: "No se puede retirar", detail: "Todo está reservado. Libera antes la reserva desde Almacén.", life: 6000 }); return; }
    ask.value?.open({ title: `Retirar ${r.productCode}${item.serialCode ? ` serie ${item.serialCode}` : ""} del almacén`, action: "Retirar", danger: true, warning: `Registra una salida de existencias: para devolverlo al proveedor o desecharlo. Solo se puede retirar ${material ? "el material no conforme" : "lo rechazado o revocado"}. El pedido y el albarán no cambian.`, max: refusedLeft(item, material), places,
      run: async ({ reason, quantity, locationId }) => { await recordsApi.remove(item.batchId, { reason, quantity: quantity!, locationId: locationId!, material }); toast.add({ severity: "success", summary: "Retirado del almacén", detail: `${amount(quantity)} de ${r.productCode}`, life: 4000 }); emit("changed"); } });
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha podido", detail: certificateMessage(e), life: 6000 });
  }
}
const can = (r: Row) => r.items.some((i) => (r.reason === "revoked" || r.reason === "rejected" ? i.replaceable.length > 0 : r.reason !== "material" && Number(i.open) > 0));
const security = useSecurityStore();
const choices = computed(() => decisions(security.hasPermission(PERM.QUALITY_RESOLVE), security.hasPermission(PERM.QUALITY_CONCESSION), true));
/** Material que no cumple: volver a ensayarlo, reprocesarlo o aceptarlo por concesión. Devolverlo o desecharlo es retirarlo. */
function decide(r: Row, item: ReceptionItem) {
  const n = item.nonconforming[0];
  ask.value?.open({ title: `Decidir sobre ${r.productCode}${item.serialCode ? ` serie ${item.serialCode}` : ""}`, action: "Guardar decisión", choices: choices.value, choicesLabel: "Qué se hace", max: Math.min(Number(n.quantity), Number(item.material)), warning: "El rechazo se conserva en el historial. Para devolverlo al proveedor o desecharlo, usa «Retirar del almacén».",
    run: async ({ reason, quantity, choice }) => { await recordsApi.dispose(n.linkId, { action: choice!, quantity: quantity!, reason }); toast.add({ severity: "success", summary: "Decisión guardada", detail: r.productCode, life: 3500 }); emit("changed"); } });
}
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, r: Row) {
  const there = refused(r.reason) ? r.items : [];
  items.value = [
    ...(props.canRegister && can(r) ? [{ label: refused(r.reason) ? "Registrar certificado que lo sustituye" : "Registrar certificado recibido", icon: "pi pi-file-plus", command: () => emit("register", r) }] : []),
    ...(r.reason === "material" && choices.value.length ? r.items.filter((i) => i.nonconforming.length).slice(0, 20).map((i) => ({ label: r.serials && r.items.length > 1 ? `Decidir sobre la serie ${i.serialCode}` : "Decidir qué se hace", icon: "pi pi-directions", command: () => decide(r, i) })) : []),
    ...(props.canValidate && there.length ? [there.length === 1 ? { label: "Retirar del almacén", icon: "pi pi-sign-out", command: () => remove(r, there[0]) } : { label: "Retirar del almacén", icon: "pi pi-sign-out", items: there.slice(0, 20).map((i) => ({ label: `Serie ${i.serialCode}`, command: () => remove(r, i) })) }] : []),
  ];
  if (!items.value.length) items.value = [{ label: r.reason === "checking" ? "Está por validar" : r.reason === "material" ? "No conforme: lo retira quien valida" : "No hay nada que hacer aquí", disabled: true }];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.ne-filters { max-width: 28rem; padding-bottom: 0.85rem; }
.tt-shell { height: var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px)); }
.muted { color: var(--p-text-muted-color); }
small.muted { display: block; }
.held { color: var(--p-orange-700); }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
