<template>
  <div>
    <div v-if="!incidents.length" class="tt-empty"><i class="pi pi-shield" aria-hidden="true"></i><b>Sin incidencias</b><p>Se abre una cuando una unidad no supera un control, o cuando se rechaza un certificado y su material ya se ha usado.</p></div>
    <div v-else class="tt-shell">
      <GenericDataTable :localRows="rows" :showPaginator="true" :pageSize="25">
        <Column field="code" header="Incidencia" sortable style="min-width: 17rem"><template #body="{ data }"><button type="button" class="pa-link" @click="show(data as unknown as Incident)">{{ data.code }}</button><small class="muted">{{ data.title }}</small></template></Column>
        <Column field="reach" header="Afecta a" style="min-width: 16rem" />
        <Column field="createdAt" header="Abierta" sortable style="min-width: 9rem"><template #body="{ data }">{{ day(data.createdAt as string) }}<small class="muted">{{ data.createdBy }}</small></template></Column>
        <Column field="status" header="Situación" sortable style="width: 9rem"><template #body="{ data }"><Tag :value="look(data).label" :severity="look(data).severity" /></template></Column>
        <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="openMenu($event, data as unknown as Incident)" /></template></Column>
      </GenericDataTable>
    </div>
    <Menu ref="menu" :model="items" popup />
    <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="chosen?.code" :style="{ width: 'min(760px, 96vw)' }" :draggable="false">
      <div v-if="chosen" class="in">
        <div class="in-head"><Tag :value="look(chosen).label" :severity="look(chosen).severity" /><b>{{ chosen.title }}</b></div>
        <p>{{ chosen.description }}</p>
        <Message v-if="chosen.status === 'CLOSED'" severity="success" :closable="false"><b>Cerrada por {{ chosen.closedBy }} el {{ day(chosen.closedAt) }}.</b> {{ chosen.resolution }}</Message>
        <section v-if="chosen.decisions.length"><h3>Qué se ha decidido</h3><ul><li v-for="(d, n) in chosen.decisions" :key="n"><b>{{ DECISION[d.action] }}</b><span>{{ d.reason }}</span><small>{{ day(d.at) }}, {{ d.by }}</small></li></ul></section>
        <section v-for="g in groups" :key="g.kind"><h3>{{ g.title }}</h3><ul><li v-for="(i, n) in g.items" :key="n"><b>{{ i.code }}</b><span>{{ [i.productCode, i.detail].filter(Boolean).join(". ") }}</span><strong v-if="i.quantity && i.kind !== 'SERIAL'">{{ amount(i.quantity) }}</strong></li></ul></section>
        <small v-if="!own(chosen)" class="muted">Es una foto del {{ day(chosen.createdAt) }}. Los consumos y las entregas no se han modificado.</small>
      </div>
      <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar ventana" severity="secondary" text @click="visible = false" /><Button v-if="chosen?.certificateId" label="Ver certificado" icon="pi pi-verified" outlined @click="emit('open', chosen.certificateId)" /><Button v-if="chosen?.orderId" label="Ver los controles" icon="pi pi-list-check" :outlined="chosen.status !== 'OPEN'" @click="controls(chosen)" /><Button v-if="canValidate && chosen?.status === 'OPEN' && !own(chosen)" label="Resolver" icon="pi pi-check" @click="close(chosen)" /></div></div></template>
    </Dialog>
    <DlgMotivo ref="ask" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { amount, recordsApi, type Incident } from "@/services/Calidad/certificateRecordsApi";
import { DECISION } from "@/services/Calidad/qualityControlsApi";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";

/** Incidencias de calidad: unidades que no superan un control y certificados rechazados con material ya usado. */
const props = defineProps<{ incidents: Incident[]; canValidate: boolean }>();
const emit = defineEmits<{ changed: []; open: [certificateId: number]; controls: [orderId: number] }>();
/** Una no conformidad de fabricación: se resuelve en los controles de su orden, no se cierra a mano. */
const own = (i: Incident) => i.kind === "NONCONFORMITY";
const look = (i: any) => (i.status !== "OPEN" ? { label: "Cerrada", severity: "success" } : i.lastState === "REPEAT" ? { label: "A repetir", severity: "warn" } : { label: "Abierta", severity: "danger" });
function controls(i: Incident) { visible.value = false; emit("controls", i.orderId!); }
const toast = useToast();
const KINDS = [["MATERIAL", "Material usado"], ["ORDER", "Órdenes de fabricación"], ["SERIAL", "Números de serie fabricados"], ["CUSTOMER", "Pedidos de cliente"], ["DELIVERY", "Entregado a"]] as const;
const count = (i: Incident, kind: string) => i.items.filter((x) => x.kind === kind).length;
const say = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");
const rows = computed(() => props.incidents.map((i) => ({ ...i, reach: [say(count(i, "ORDER"), "orden", "órdenes"), say(count(i, "SERIAL"), "serie", "series"), say(count(i, "CUSTOMER"), "pedido de cliente", "pedidos de cliente"), say(count(i, "DELIVERY"), "entrega", "entregas")].filter(Boolean).join(", ") || "Sin orden ni entrega identificada", ...(own(i) ? { reach: `${i.items[0]?.code ?? ""}, ${i.items[0]?.productCode ?? ""}` } : {}) })));
const visible = ref(false);
const chosen = ref<Incident>();
const groups = computed(() => KINDS.map(([kind, title]) => ({ kind, title, items: chosen.value?.items.filter((i) => i.kind === kind) ?? [] })).filter((g) => g.items.length));
function show(i: Incident) { chosen.value = i; visible.value = true; }
const ask = ref<InstanceType<typeof DlgMotivo>>();
const close = (i: Incident) => ask.value?.open({ title: `Resolver ${i.code}`, action: "Cerrar incidencia", label: "Qué se ha decidido y hecho", long: true, run: async ({ reason }) => { await recordsApi.closeIncident(i.id, i.version, reason); visible.value = false; toast.add({ severity: "success", summary: "Incidencia cerrada", detail: i.code, life: 3000 }); emit("changed"); } });
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, i: Incident) {
  items.value = [{ label: "Ver a qué afecta", icon: "pi pi-sitemap", command: () => show(i) }, ...(i.certificateId ? [{ label: "Ver certificado", icon: "pi pi-verified", command: () => emit("open", i.certificateId!) }] : []), ...(i.orderId ? [{ label: i.status === "OPEN" ? "Resolver en sus controles" : "Ver los controles", icon: "pi pi-list-check", command: () => controls(i) }] : []), ...(props.canValidate && i.status === "OPEN" && !own(i) ? [{ separator: true }, { label: "Resolver", icon: "pi pi-check", command: () => close(i) }] : [])];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.tt-shell { height: clamp(380px, calc(100dvh - 440px), 760px); }
.muted { color: var(--p-text-muted-color); }
small.muted { display: block; }
.pa-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.pa-link:hover { text-decoration: underline; }
.in { display: grid; gap: 0.9rem; }
.in p { margin: 0; }
.in-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
.in h3 { margin: 0 0 0.4rem; font-size: 0.95rem; }
.in ul { display: grid; margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.in li { display: grid; grid-template-columns: minmax(9rem, auto) minmax(0, 1fr) auto; gap: 0.75rem; padding: 0.6rem 0.85rem; }
.in li + li { border-top: 1px solid var(--p-content-border-color); }
.in li span { color: var(--p-text-muted-color); }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
