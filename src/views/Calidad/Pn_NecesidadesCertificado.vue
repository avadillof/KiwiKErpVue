<template>
  <div>
    <div v-if="!needs.length" class="tt-empty"><i class="pi pi-inbox" aria-hidden="true"></i><b>No hace falta ningún certificado</b><p>{{ active ? "Aparecerán aquí al confirmar un pedido a proveedor con artículos que lo necesiten." : "El control está apagado: los pedidos se confirman sin pedir certificados." }}</p></div>
    <template v-else>
      <div class="ne-filters">
        <IconField><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por pedido, proveedor o artículo" aria-label="Buscar" fluid /></IconField>
        <Select v-if="!compact" v-model="state" :options="STATES" optionLabel="label" optionValue="value" aria-label="Situación" />
        <Button v-if="canRegister && chosen.length" :label="chosen.length === 1 ? 'Marcar 1 como pedido' : `Marcar ${chosen.length} como pedidos`" icon="pi pi-send" size="small" outlined @click="request(chosen)" />
      </div>
      <div class="tt-shell" :class="{ compact }">
        <GenericDataTable v-model:selection="chosen" :selectionMode="canRegister ? 'multiple' : undefined" :localRows="rows" :showPaginator="!compact" :pageSize="25">
          <Column field="document" header="Pedido" sortable style="min-width: 10rem"><template #body="{ data }"><b>{{ data.document }}</b><small class="muted">{{ data.supplier }}</small></template></Column>
          <Column field="productCode" header="Artículo" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.productCode }}<small class="muted">{{ data.productName }}</small></template></Column>
          <Column field="typeCode" header="Certificado" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.typeName }}<small class="muted">{{ data.typeCode }}</small></template></Column>
          <Column field="stateLabel" header="Situación" sortable style="min-width: 12rem"><template #body="{ data }"><Tag :value="look(data).label" :severity="look(data).severity" v-tooltip.top="hint(data as unknown as Need)" /><small v-if="data.split" class="muted">{{ data.split }}</small></template></Column>
          <Column field="progress" header="Amparado" sortable style="min-width: 10rem"><template #body="{ data }"><span v-if="data.target > 0 && data.state !== 'CANCELLED'" class="ne-progress"><ProgressBar :value="data.progress" :showValue="false" :aria-label="`${data.progress} % amparado`" /><small>{{ amount(data.validated) }} de {{ amount(data.target) }}</small></span><span v-else class="muted">—</span></template></Column>
          <Column field="received" header="Recibido" sortable style="width: 7rem"><template #body="{ data }">{{ amount(data.received) }}</template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.typeCode} en ${data.document}`" @click.stop="openMenu($event, data as unknown as Need)" /></template></Column>
        </GenericDataTable>
      </div>
    </template>
    <Menu ref="menu" :model="items" popup />
    <DlgMotivo ref="ask" />
  </div>
</template>

<script setup lang="ts">
import { plantDate } from "@/libs/plantTime";
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import ProgressBar from "primevue/progressbar";
import Select from "primevue/select";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { amount, heldBy, NEED, recordsApi, type Need, type NeedState, type Reception } from "@/services/Calidad/certificateRecordsApi";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";

/** Certificados que hacen falta en los pedidos a proveedor y cómo va cada uno. */
const props = defineProps<{ needs: Need[]; receptions: Reception[]; active: boolean; canRegister: boolean; canValidate: boolean; /** Dentro del diálogo de un pedido o un albarán. */ compact?: boolean }>();
const emit = defineEmits<{ changed: []; register: [need: Need]; open: [certificateId: number] }>();
const state = defineModel<NeedState | "OPEN" | "ALL">("state", { default: "OPEN" });
const toast = useToast();
const search = ref("");
const chosen = ref<Need[]>([]);
const STATES = [{ value: "OPEN", label: "Sin resolver" }, ...(Object.keys(NEED) as NeedState[]).map((value) => ({ value, label: NEED[value].label })), { value: "ALL", label: "Todas" }];
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const rows = computed(() => props.needs
  .filter((n) => (props.compact || state.value === "ALL" || (state.value === "OPEN" ? n.state !== "VALIDATED" && n.state !== "CANCELLED" : n.state === state.value)) && plain(`${n.document} ${n.supplier ?? ""} ${n.productCode} ${n.productName} ${n.typeCode} ${n.typeName}`).includes(plain(search.value.trim())))
  .map((n) => ({ ...n, split: split(n.id), stateLabel: NEED[n.state].label, progress: Number(n.target) > 0 ? Math.floor((Number(n.validated) / Number(n.target)) * 100) : 0 })));
/** Si se ha rechazado o revocado una parte de lo recibido, cuánto es y cuánto solo está pendiente. */
function split(id: number) {
  const items = props.receptions.filter((r) => r.needId === id).flatMap((r) => r.items);
  const [revoked, rejected, material, checking, missing] = (["revoked", "rejected", "material", "checking", "missing"] as const).map((k) => heldBy(items, k));
  if (!revoked && !rejected && !material) return "";
  const parts: [number, string][] = [[revoked, "con certificado revocado"], [rejected, "con certificado rechazado"], [material, "de material no conforme"], [checking, "por validar"], [missing, "sin certificado"]];
  return parts.filter(([n]) => n > 0).map(([n, text]) => `${amount(n)} ${text}`).join(", ");
}
const look = (n: any) => NEED[n.state as NeedState];
const hint = (n: Need) => n.state === "CANCELLED" ? n.cancelReason ?? "" : n.requestedAt ? `Pedido el ${plantDate(n.requestedAt)} por ${n.requestedBy}${n.requestNotes ? `: ${n.requestNotes}` : ""}` : "";
const ask = ref<InstanceType<typeof DlgMotivo>>();
function request(list: Need[]) {
  const ids = list.filter((n) => n.state !== "CANCELLED").map((n) => n.id);
  ask.value?.open({ title: ids.length === 1 ? "Certificado pedido al proveedor" : `${ids.length} certificados pedidos`, action: "Guardar", label: "Nota (a quién, cómo…)", optional: true, warning: "Solo deja constancia de que se ha pedido. No se envía ningún correo.",
    run: async ({ reason }) => { await recordsApi.request(ids, reason || null); chosen.value = []; toast.add({ severity: "success", summary: "Marcado como pedido", life: 3000 }); emit("changed"); } });
}
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, n: Need) {
  const open = n.state !== "CANCELLED";
  items.value = [
    ...(open && props.canRegister ? [{ label: "Registrar certificado recibido", icon: "pi pi-file-plus", command: () => emit("register", n) }, { label: n.status === "REQUESTED" ? "Pedir otra vez" : "Marcar como pedido", icon: "pi pi-send", command: () => request([n]) }] : []),
    ...n.certificates.map((c) => ({ label: `Ver ${c.reference ?? `certificado ${c.id}`}`, icon: "pi pi-verified", command: () => emit("open", c.id) })),
    ...(open && props.canValidate && !Number(n.received) ? [{ separator: true }, { label: "Ya no hace falta", icon: "pi pi-ban", command: () => ask.value?.open({ title: `${n.typeName} de ${n.document}`, action: "Anular", danger: true, warning: "El material que llegue con esta línea entrará sin pedir este certificado.", run: async ({ reason }) => { await recordsApi.cancelNeed(n.id, reason); toast.add({ severity: "success", summary: "Anulado", detail: n.typeName, life: 3000 }); emit("changed"); } }) }] : []),
  ];
  if (!items.value.length) items.value = [{ label: "No hay nada que hacer aquí", disabled: true }];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.ne-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding-bottom: 0.85rem; }
.ne-filters > :first-child { flex: 0 1 26rem; }
.tt-shell { height: var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px)); }
.tt-shell.compact { height: 340px; }
.muted { color: var(--p-text-muted-color); }
small.muted { display: block; }
.ne-progress { display: grid; gap: 0.25rem; }
.ne-progress :deep(.p-progressbar) { height: 0.45rem; }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
