<template>
  <div>
    <div v-if="!incidents.length" class="tt-empty"><i class="pi pi-shield" aria-hidden="true"></i><b>Sin incidencias</b><p>Se abre una cuando una unidad no supera un control, o cuando se rechaza un certificado y su material ya se ha usado.</p></div>
    <template v-else>
    <div class="flex mb-3"><Select v-model="origin" :options="ORIGINS" optionLabel="label" optionValue="value" aria-label="Origen" class="w-full md:w-16rem" /></div>
    <div class="tt-shell">
      <GenericDataTable :localRows="rows" :showPaginator="true" :pageSize="25">
        <Column field="code" header="Incidencia" sortable style="min-width: 17rem"><template #body="{ data }"><button type="button" class="pa-link" @click="show(data as unknown as Incident)">{{ data.code }}</button><small class="muted">{{ data.title }}</small></template></Column>
        <Column field="originLabel" header="Origen" sortable style="min-width: 12rem"><template #body="{ data }"><Tag :value="data.originLabel" :icon="data.originIcon" severity="secondary" /></template></Column>
        <Column field="reach" header="Afecta a" style="min-width: 16rem" />
        <Column field="createdAt" header="Abierta" sortable style="min-width: 9rem"><template #body="{ data }">{{ day(data.createdAt as string) }}<small class="muted">{{ data.createdBy }}</small></template></Column>
        <Column field="status" header="Situación" sortable style="width: 9rem"><template #body="{ data }"><Tag :value="look(data).label" :severity="look(data).severity" /></template></Column>
        <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="openMenu($event, data as unknown as Incident)" /></template></Column>
      </GenericDataTable>
    </div>
    </template>
    <Menu ref="menu" :model="items" popup />
    <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="chosen?.code" :style="{ width: 'min(760px, 96vw)' }" :draggable="false">
      <div v-if="chosen" class="in">
        <div class="in-head"><Tag :value="look(chosen).label" :severity="look(chosen).severity" /><b>{{ chosen.title }}</b></div>
        <p>{{ chosen.description }}</p>
        <Message v-if="chosen.status === 'CLOSED'" severity="success" :closable="false"><b>Cerrada por {{ chosen.closedBy }} el {{ day(chosen.closedAt) }}.</b> {{ chosen.resolution }}</Message>
        <section v-if="chosen.decisions.length"><h3>Qué se ha decidido</h3><ul><li v-for="(d, n) in chosen.decisions" :key="n"><b>{{ DECISION[d.action] }}</b><span><template v-if="d.item"><strong>{{ d.item }}</strong>: </template>{{ d.reason }}</span><small>{{ day(d.at) }}, {{ d.by }}</small></li></ul></section>
        <Message v-if="waiting.length" severity="warn" :closable="false" icon="pi pi-lock">{{ waiting.length === 1 ? "Un producto afectado sigue en almacén. No se puede" : `${waiting.length} productos afectados siguen en almacén. No se pueden` }} usar ni entregar hasta decidir qué se hace.{{ choices.length ? "" : " Lo decide quien resuelve no conformidades." }}</Message>
        <section v-for="g in groups" :key="g.kind"><h3>{{ g.title }}</h3><ul><li v-for="(i, n) in g.items" :key="n"><label v-if="canDecide(i)" class="in-pick"><Checkbox v-model="picked" :value="i.id" /><b>{{ i.code }}</b></label><b v-else>{{ i.code }}</b><span>{{ [i.productCode, i.detail].filter(Boolean).join(". ") }}</span><span class="in-state"><Tag v-if="i.decision" :value="STATE[i.decision].label" :severity="STATE[i.decision].severity" /><Tag v-else-if="i.held" :value="i.kind === 'SERIAL' ? 'Retenida' : `${amount(i.held)} retenidas`" severity="danger" /><strong v-if="i.quantity && i.kind !== 'SERIAL'">{{ amount(i.quantity) }}</strong></span></li></ul></section>
        <small v-if="!own(chosen)" class="muted">Es una foto del {{ day(chosen.createdAt) }}. Los consumos y las entregas no se han modificado.</small>
      </div>
      <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar ventana" severity="secondary" text @click="visible = false" /><Button v-if="chosen?.certificateId" label="Ver certificado" icon="pi pi-verified" outlined @click="emit('open', chosen.certificateId)" /><Button v-if="chosen?.orderId" label="Ver los controles" icon="pi pi-list-check" :outlined="chosen.status !== 'OPEN'" @click="controls(chosen)" /><Button v-if="chosen && waiting.length && choices.length" :label="picked.length === waiting.length ? 'Decidir' : `Decidir (${picked.length})`" icon="pi pi-directions" :disabled="!picked.length" @click="decide(chosen)" /><Button v-if="canValidate && chosen?.status === 'OPEN' && !own(chosen) && !waiting.length" label="Resolver" icon="pi pi-check" @click="close(chosen)" /></div></div></template>
    </Dialog>
    <DlgMotivo ref="ask" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { amount, recordsApi, type Incident } from "@/services/Calidad/certificateRecordsApi";
import { DECISION, productDecisions } from "@/services/Calidad/qualityControlsApi";
import { ORIGIN, originOf, type Origin } from "@/services/Calidad/origins";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";

/** Incidencias de calidad: unidades que no superan un control y certificados rechazados con material ya usado. */
const props = defineProps<{ incidents: Incident[]; canValidate: boolean }>();
const emit = defineEmits<{ changed: []; open: [certificateId: number]; controls: [orderId: number] }>();
/** Una no conformidad de fabricación: se resuelve en los controles de su orden, no se cierra a mano. */
const own = (i: Incident) => i.kind === "NONCONFORMITY";
const look = (i: any) => (i.status !== "OPEN" ? { label: "Cerrada", severity: "success" } : i.lastState === "REPEAT" ? { label: "A repetir", severity: "warn" } : { label: "Abierta", severity: "danger" });
function controls(i: Incident) { visible.value = false; emit("controls", i.orderId!); }
const toast = useToast();
const KINDS = [["MATERIAL", "Material usado"], ["ORDER", "Órdenes de fabricación"], ["SERIAL", "Números de serie fabricados"], ["CUSTOMER", "Pedidos de cliente"], ["DELIVERY", "Entregado a"], ["OWN_CERT", "Certificados propios"]] as const;
const count = (i: Incident, kind: string) => i.items.filter((x) => x.kind === kind).length;
const say = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");
const ORIGINS = [{ value: "ALL", label: "Todos los orígenes" }, ...(Object.keys(ORIGIN) as Origin[]).map((value) => ({ value, label: ORIGIN[value].label }))];
const origin = ref<Origin | "ALL">("ALL");
const from = (i: Incident) => { const o = originOf(i); return { originLabel: o ? ORIGIN[o].one : "Ensayo", originIcon: o ? ORIGIN[o].icon : "pi pi-list-check" }; };
const rows = computed(() => props.incidents.filter((i) => origin.value === "ALL" || originOf(i) === origin.value).map((i) => ({ ...i, ...from(i), reach: [say(count(i, "ORDER"), "orden", "órdenes"), say(count(i, "SERIAL"), "serie", "series"), say(count(i, "CUSTOMER"), "pedido de cliente", "pedidos de cliente"), say(count(i, "DELIVERY"), "entrega", "entregas")].filter(Boolean).join(", ") || "Sin orden ni entrega identificada", ...(own(i) ? { reach: `${i.items[0]?.code ?? ""}, ${i.items[0]?.productCode ?? ""}` } : {}) })));
const visible = ref(false);
const chosen = ref<Incident>();
const groups = computed(() => KINDS.map(([kind, title]) => ({ kind, title, items: chosen.value?.items.filter((i) => i.kind === kind) ?? [] })).filter((g) => g.items.length));
/** Producto terminado que esta incidencia retiene y sobre el que nadie ha decidido. */
const waiting = computed(() => chosen.value?.items.filter((i) => i.held && !i.decision && i.id) ?? []);
const security = useSecurityStore();
const choices = computed(() => productDecisions(security.hasPermission(PERM.QUALITY_RESOLVE), security.hasPermission(PERM.QUALITY_CONCESSION)));
const STATE = { RELEASE: { label: "Liberada", severity: "success" }, CONCESSION: { label: "Por concesión", severity: "success" }, SCRAP: { label: "Desechada", severity: "secondary" } } as const;
const picked = ref<number[]>([]);
const canDecide = (i: Incident["items"][number]) => choices.value.length > 0 && waiting.value.length > 1 && waiting.value.includes(i);
const choose = () => { picked.value = waiting.value.map((i) => i.id!); };
function show(i: Incident) { chosen.value = i; choose(); visible.value = true; }
// Tras decidir, la ficha abierta enseña ya cómo ha quedado.
watch(() => props.incidents, (all) => { if (visible.value && chosen.value) { chosen.value = all.find((i) => i.id === chosen.value!.id); choose(); } });
const decide = (i: Incident) => ask.value?.open({ title: `Decidir sobre ${picked.value.length === 1 ? waiting.value.find((x) => x.id === picked.value[0])?.code : `${picked.value.length} productos`}`, action: "Guardar decisión", choices: choices.value, choicesLabel: "Qué se hace", warning: "Queda anotado con tu usuario. Los consumos y las existencias no cambian.", run: async ({ reason, choice }) => { await recordsApi.decideProducts(i.id, { version: i.version, items: picked.value, action: choice!, reason }); toast.add({ severity: "success", summary: "Decisión guardada", detail: i.code, life: 3000 }); emit("changed"); } });
const ask = ref<InstanceType<typeof DlgMotivo>>();
const close = (i: Incident) => ask.value?.open({ title: `Resolver ${i.code}`, action: "Cerrar incidencia", label: "Qué se ha decidido y hecho", long: true, run: async ({ reason }) => { await recordsApi.closeIncident(i.id, i.version, reason); visible.value = false; toast.add({ severity: "success", summary: "Incidencia cerrada", detail: i.code, life: 3000 }); emit("changed"); } });
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, i: Incident) {
  items.value = [{ label: "Ver a qué afecta", icon: "pi pi-sitemap", command: () => show(i) }, ...(i.certificateId ? [{ label: "Ver certificado", icon: "pi pi-verified", command: () => emit("open", i.certificateId!) }] : []), ...(i.orderId ? [{ label: i.status === "OPEN" ? "Resolver en sus controles" : "Ver los controles", icon: "pi pi-list-check", command: () => controls(i) }] : []), ...(choices.value.length && i.status === "OPEN" && i.items.some((x) => x.held && !x.decision) ? [{ separator: true }, { label: "Decidir sobre lo retenido", icon: "pi pi-directions", command: () => show(i) }] : []), ...(props.canValidate && i.status === "OPEN" && !own(i) && !i.items.some((x) => x.held && !x.decision) ? [{ separator: true }, { label: "Resolver", icon: "pi pi-check", command: () => close(i) }] : [])];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.tt-shell { height: var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px)); }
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
.in li .in-state { display: flex; align-items: center; justify-content: end; gap: 0.6rem; color: inherit; }
.in-pick { display: flex; align-items: center; gap: 0.6rem; cursor: pointer; }
.in li span { color: var(--p-text-muted-color); }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
