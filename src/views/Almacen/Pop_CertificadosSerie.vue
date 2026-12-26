<template>
  <Popover ref="pop">
    <div class="sc">
      <header><b>Certificados de {{ serial }}</b><small>{{ product }}</small></header>
      <ul>
        <li v-for="c in list" :key="`${c.kind}-${c.type}`">
          <span class="sc-what"><b>{{ c.type }}</b><small>{{ c.kind === "OWN" ? "Certificado propio" : c.kind === "SUPPLIER" ? "Del proveedor o laboratorio" : "" }}{{ c.reference ? `${c.kind === "NONE" ? "" : ". "}${c.reference}` : "" }}</small></span>
          <Tag :value="SERIAL_CERTIFICATE[c.status].label" :icon="SERIAL_CERTIFICATE[c.status].icon" :severity="SERIAL_CERTIFICATE[c.status].severity" />
          <small class="sc-help" :class="{ bad: c.status === 'REJECTED' }">{{ c.reason ? `${c.reason[0]!.toUpperCase()}${c.reason.slice(1)}` : SERIAL_CERTIFICATE[c.status].help }}</small>
          <Button v-if="c.certificateId && canSee" label="Abrir" icon="pi pi-arrow-up-right" size="small" text @click="open(c)" />
        </li>
      </ul>
    </div>
  </Popover>
  <DlgRecibido ref="received" :canRegister="canRegister" :canValidate="canValidate" @changed="emit('changed')" />
  <DlgPropio ref="own" @changed="emit('changed')" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Popover from "primevue/popover";
import Tag from "primevue/tag";
import { SERIAL_CERTIFICATE, type SerialCertificate } from "@/services/Calidad/serialCertificates";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgPropio from "@/views/Calidad/Dlg_CertificadoPropio.vue";
import DlgRecibido from "@/views/Calidad/Dlg_FichaCertificado.vue";

/** Los certificados de una serie. Se abren las mismas fichas que en Calidad, con sus permisos. */
const emit = defineEmits<{ changed: [] }>();
const security = useSecurityStore();
const canSee = computed(() => security.hasPermission(PERM.CERTIFICATES_VIEW));
const canRegister = computed(() => security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canValidate = computed(() => security.hasPermission(PERM.CERTIFICATES_VALIDATE));
const pop = ref<InstanceType<typeof Popover>>();
const received = ref<InstanceType<typeof DlgRecibido>>();
const own = ref<InstanceType<typeof DlgPropio>>();
const serial = ref("");
const product = ref("");
const list = ref<SerialCertificate[]>([]);
function toggle(event: Event, row: { serialCode: string; productCode: string; certificates: SerialCertificate[] }) {
  serial.value = row.serialCode;
  product.value = row.productCode;
  list.value = row.certificates;
  pop.value?.toggle(event);
}
function open(c: SerialCertificate) {
  pop.value?.hide();
  void (c.kind === "OWN" ? own : received).value?.show(c.certificateId!);
}
defineExpose({ toggle });
</script>

<style scoped>
.sc { display: grid; gap: 0.7rem; width: min(27rem, 88vw); }
.sc header { display: grid; }
.sc small { color: var(--p-text-muted-color); }
.sc ul { display: grid; margin: 0; padding: 0; list-style: none; }
.sc li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.25rem 0.8rem; padding: 0.7rem 0; border-top: 1px solid var(--p-content-border-color); }
.sc-what { display: grid; overflow-wrap: anywhere; }
.sc-help.bad { color: var(--p-red-700); }
</style>
