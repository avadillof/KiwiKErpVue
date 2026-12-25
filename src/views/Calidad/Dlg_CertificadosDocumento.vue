<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="`Certificados de ${from?.code ?? ''}`" :style="{ width: 'min(1080px, 96vw)' }" :draggable="false">
    <Skeleton v-if="loading && !needs.length" height="14rem" />
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else>
      <Message v-if="held" severity="warn" :closable="false" icon="pi pi-lock" class="mb-3">{{ held === 1 ? "Una entrada de este documento tiene" : `${held} entradas de este documento tienen` }} material retenido hasta que se validen sus certificados.</Message>
      <NecesidadesCertificado compact :needs="needs" :receptions="receptions" :active="active" :canRegister="canRegister" :canValidate="canValidate" @changed="load" @register="register" @open="(id) => ficha?.show(id)" />
    </template>
    <DlgRegistrar ref="registering" @saved="registered" />
    <DlgFicha ref="ficha" :canRegister="canRegister" :canValidate="canValidate" @changed="load" />
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text @click="visible = false" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import { useToast } from "primevue/usetoast";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { recordsApi, type CertificateDetail, type Need, type Reception } from "@/services/Calidad/certificateRecordsApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgFicha from "./Dlg_FichaCertificado.vue";
import DlgRegistrar from "./Dlg_RegistrarCertificado.vue";
import NecesidadesCertificado from "./Pn_NecesidadesCertificado.vue";

/** Los certificados de un pedido a proveedor o de un albarán de compra, sin salir de Compras. */
const visible = ref(false);
const from = ref<{ orderId?: number; deliveryId?: number; code: string }>();
const needs = ref<Need[]>([]);
const receptions = ref<Reception[]>([]);
const held = computed(() => receptions.value.length);
const active = ref(true);
const loading = ref(false);
const error = ref("");
const toast = useToast();
const security = useSecurityStore();
const canRegister = computed(() => security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canValidate = computed(() => security.hasPermission(PERM.CERTIFICATES_VALIDATE));
let turn = 0;
async function load() {
  const f = from.value!, mine = ++turn, filter = { orderId: f.orderId, deliveryId: f.deliveryId };
  loading.value = true;
  error.value = "";
  try {
    const [n, r, s] = await Promise.all([recordsApi.needs(filter), recordsApi.receptions(filter), recordsApi.settings()]);
    if (mine !== turn) return;
    needs.value = n;
    receptions.value = r;
    active.value = s.retention;
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    loading.value = false;
  }
}
function open(f: { orderId?: number; deliveryId?: number; code: string }) { from.value = f; needs.value = []; receptions.value = []; visible.value = true; void load(); }
const registering = ref<InstanceType<typeof DlgRegistrar>>();
const ficha = ref<InstanceType<typeof DlgFicha>>();
const register = (n: Need) => registering.value?.open({ typeId: n.typeId, typeName: n.typeName, supplierId: n.supplierId, supplier: n.supplier, scope: n.scope, needId: n.id });
function registered(c: CertificateDetail) { toast.add({ severity: "success", summary: "Certificado registrado", detail: "Queda por validar.", life: 4000 }); void load(); if (canValidate.value) void ficha.value?.show(c.id); }
defineExpose({ open });
</script>
