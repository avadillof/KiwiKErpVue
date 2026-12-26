<template>
  <div>
    <Message v-if="error" severity="error" :closable="false" class="mb-3">{{ error }}</Message>
    <div v-if="needs.length" class="cd-needs"><span v-for="n in needs" :key="n.typeId"><b>{{ n.type }}</b><Tag :value="NEED_STATUS[n.status].label" :severity="NEED_STATUS[n.status].severity" /><small><b class="cd-left">{{ amount(n.pending) }} por certificar</b>. {{ amount(n.covered) }} de {{ amount(n.total) }} con certificado emitido{{ n.validated > n.covered ? `, ${amount(n.validated - n.covered)} en firma` : "" }}{{ n.blocks ? `. ${BLOCKS[n.blocks]}` : "" }}{{ n.reason ? `. ${n.reason}` : "" }}</small><Message v-if="n.overlap" severity="warn" :closable="false" size="small" icon="pi pi-clone" class="cd-over">{{ overlapText(n) }}</Message></span></div>
    <Skeleton v-if="loading" height="16rem" />
    <CertificadosPropios v-else-if="!error" :records="records" :canPrepare="canPrepare && !!about.product" :height="height ?? '44vh'" @open="(id) => ficha?.show(id)" @prepare="preparing?.open({ product: about.product, orderId: about.orderId, typeId: needs.find((n) => n.status !== 'APPROVED')?.typeId })" />
    <DlgFicha ref="ficha" @changed="load" />
    <DlgPreparar ref="preparing" @saved="created" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { amount, BLOCKS } from "@/services/Calidad/certificateRecordsApi";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { NEED_STATUS, overlapText, ownApi, type OwnCertificate, type OwnAbout, type OwnDetail, type OwnNeed } from "@/services/Calidad/ownCertificatesApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import CertificadosPropios from "./Pn_CertificadosPropios.vue";
import DlgFicha from "./Dlg_CertificadoPropio.vue";
import DlgPreparar from "./Dlg_PrepararCertificado.vue";

/** Los certificados propios de una orden, una serie o un pedido. Abre los mismos expedientes que Calidad. */
const props = defineProps<{ about: OwnAbout; height?: string }>();
const security = useSecurityStore();
const canPrepare = computed(() => security.hasPermission(PERM.OWN_CERTIFICATES_PREPARE));
const loading = ref(true);
const error = ref("");
const records = ref<OwnCertificate[]>([]);
const needs = ref<OwnNeed[]>([]);
const ficha = ref<InstanceType<typeof DlgFicha>>();
const preparing = ref<InstanceType<typeof DlgPreparar>>();
let turn = 0;
async function load() {
  const mine = ++turn, a = props.about;
  error.value = "";
  try {
    const [list, required] = await Promise.all([ownApi.list({ orderId: a.orderId, serialId: a.serialId, salesOrderId: a.salesOrderId }), a.orderId ? ownApi.required(a.orderId) : Promise.resolve([])]);
    if (mine !== turn) return;
    records.value = list;
    needs.value = required;
  } catch (e) { if (mine === turn) error.value = certificateMessage(e); } finally { if (mine === turn) loading.value = false; }
}
function created(d: OwnDetail) { void load(); ficha.value?.start(d); }
watch(() => props.about, () => { records.value = []; needs.value = []; loading.value = true; void load(); }, { immediate: true });
</script>

<style scoped>
.cd-needs { display: grid; gap: 0.5rem; margin-bottom: 1rem; }
.cd-needs > span { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.8rem; }
.cd-over { flex-basis: 100%; }
.cd-left { color: var(--p-text-color); }
.cd-needs small { color: var(--p-text-muted-color); }
</style>
