<template>
  <DlgActa ref="acta" @control="(orderId, controlId, unitId) => emit('control', orderId, controlId, unitId)" @changed="emit('changed')" />
  <DlgCertificado ref="certificate" :canRegister="can(PERM.CERTIFICATES_REGISTER)" :canValidate="can(PERM.CERTIFICATES_VALIDATE)" @changed="emit('changed')" />
  <DlgDocumento ref="purchase" />
  <DlgPropio ref="propio" @changed="emit('changed')" />
  <DlgDe ref="propios" />
  <Dialog v-model:visible="matrixVisible" modal :header="`Ensayos por serie de ${matrixOf?.orderCode ?? ''}`" :style="{ width: 'min(1180px, 96vw)' }" :draggable="false" class="kiwik-dialog">
    <MatrizEnsayos v-if="matrixOf" :orderId="matrixOf.orderId" height="clamp(280px, 55vh, 560px)" />
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text @click="matrixVisible = false" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import { useToast } from "primevue/usetoast";
import type { PhaseDocument, PhaseQualityActions, QualityPhase } from "@/services/Fabricacion/phaseQuality";
import { canSeeOwn } from "@/services/Calidad/ownCertificatesApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgDe from "@/views/Calidad/Dlg_CertificadosDe.vue";
import DlgPropio from "@/views/Calidad/Dlg_CertificadoPropio.vue";
import DlgActa from "@/views/Calidad/Dlg_FichaActa.vue";
import DlgCertificado from "@/views/Calidad/Dlg_FichaCertificado.vue";
import DlgDocumento from "@/views/Calidad/Dlg_CertificadosDocumento.vue";
import MatrizEnsayos from "@/views/Calidad/Pn_MatrizEnsayos.vue";

/** Lo que se abre desde los distintivos de una OT. Los permisos son los de cada expediente. */
const emit = defineEmits<{ control: [orderId: number, controlId: number, unitId: number | null]; tests: [phase: QualityPhase]; changed: [] }>();
const toast = useToast();
const security = useSecurityStore();
const can = (permission: string) => security.hasPermission(permission);
const CERTIFICATES = [PERM.CERTIFICATES_VIEW, PERM.CERTIFICATES_SETUP, PERM.CERTIFICATES_REGISTER, PERM.CERTIFICATES_VALIDATE];
const TESTS = [...CERTIFICATES, PERM.QUALITY_RESOLVE, PERM.QUALITY_CONCESSION, PERM.MANUFACTURING_EXECUTION, PERM.MANUFACTURING_ORDERS];
const acta = ref<InstanceType<typeof DlgActa>>();
const certificate = ref<InstanceType<typeof DlgCertificado>>();
const purchase = ref<InstanceType<typeof DlgDocumento>>();
const propio = ref<InstanceType<typeof DlgPropio>>();
const propios = ref<InstanceType<typeof DlgDe>>();
const matrixVisible = ref(false);
const matrixOf = ref<QualityPhase>();
const canTests = () => TESTS.some(can);

const actions: PhaseQualityActions = {
  canTests,
  canOpen: (d: PhaseDocument) => (d.kind === "FINAL" ? !d.unlinked && canSeeOwn(security) : d.kind === "REPORT" ? canTests() : d.kind === "SUPPLIER" && CERTIFICATES.some(can) && !!(d.certificateId || d.purchaseOrderId || d.deliveryId)),
  tests: (phase) => emit("tests", phase),
  matrix: (phase) => { matrixOf.value = phase; matrixVisible.value = true; },
  document: (phase, d) => {
    if (d.kind === "FINAL") {
      if (d.ownCertificateId) void propio.value?.show(d.ownCertificateId);
      else propios.value?.open({ title: phase.orderCode, orderId: phase.orderId });
    } else if (d.kind === "REPORT") {
      if (d.reportId) void acta.value?.show(d.reportId);
      else emit("control", phase.orderId, d.controlId!, null);
    } else if (d.certificateId) void certificate.value?.show(d.certificateId);
    else if (d.purchaseOrderId) purchase.value?.open({ orderId: d.purchaseOrderId, code: d.document ?? "" });
    else if (d.deliveryId) purchase.value?.open({ deliveryId: d.deliveryId, code: d.document ?? "" });
    else toast.add({ severity: "info", summary: "Sin expediente", detail: "Este documento todavía no tiene expediente.", life: 4000 });
  },
};
defineExpose(actions);
</script>
