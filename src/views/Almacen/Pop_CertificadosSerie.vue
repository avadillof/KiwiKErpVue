<template>
  <Popover ref="pop">
    <div class="sc">
      <header><b>Certificados de {{ serial }}</b><small>{{ product }}</small></header>
      <ul>
        <li v-for="(c, i) in list" :key="i">
          <span class="sc-what"><b>{{ c.type }}</b><small>{{ [SERIAL_SOURCE[c.kind], c.reference].filter(Boolean).join(". ") }}</small></span>
          <Tag :value="SERIAL_CERTIFICATE[c.status].label" :icon="SERIAL_CERTIFICATE[c.status].icon" :severity="SERIAL_CERTIFICATE[c.status].severity" />
          <small class="sc-help" :class="{ bad: c.status === 'REJECTED' }">{{ c.reason ? `${c.reason[0]!.toUpperCase()}${c.reason.slice(1)}` : SERIAL_CERTIFICATE[c.status].help }}</small>
          <span v-if="canSee && (c.certificateId || c.reportId)" class="sc-actions">
            <Button v-if="hasDocument(c)" label="Ver documento" icon="pi pi-file" size="small" outlined :loading="opening === c" @click="view(c)" />
            <Button label="Abrir ficha" icon="pi pi-arrow-up-right" size="small" text @click="open(c)" />
          </span>
        </li>
      </ul>
      <Message v-if="!canSee && list.some((c) => c.certificateId || c.reportId)" severity="secondary" size="small" :closable="false">Para abrirlos hace falta el permiso de consultar certificados.</Message>
    </div>
  </Popover>
  <DlgRecibido ref="received" :canRegister="canRegister" :canValidate="canValidate" @changed="emit('changed')" />
  <DlgPropio ref="own" @changed="emit('changed')" />
  <DlgActa ref="act" @changed="emit('changed')" @control="(order, control, unit) => controls?.show(order, { controlId: control, unitId: unit })" />
  <DlgControles ref="controls" @changed="emit('changed')" />
  <DlgPaginas ref="pages" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Message from "primevue/message";
import Popover from "primevue/popover";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { qualityMessage } from "@/services/Calidad/qualityControlsApi";
import { hasDocument, SERIAL_CERTIFICATE, SERIAL_SOURCE, type SerialCertificate } from "@/services/Calidad/serialCertificates";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgControles from "@/views/Calidad/Dlg_ControlesOF.vue";
import DlgActa from "@/views/Calidad/Dlg_FichaActa.vue";
import DlgPaginas from "@/views/Calidad/Dlg_PaginasSeguras.vue";
import DlgPropio from "@/views/Calidad/Dlg_CertificadoPropio.vue";
import DlgRecibido from "@/views/Calidad/Dlg_FichaCertificado.vue";

/** Los certificados y las actas de una serie, con su documento. Se abren las mismas fichas que en Calidad, con sus permisos. */
const emit = defineEmits<{ changed: [] }>();
const security = useSecurityStore();
const canSee = computed(() => security.hasPermission(PERM.CERTIFICATES_VIEW));
const canRegister = computed(() => security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canValidate = computed(() => security.hasPermission(PERM.CERTIFICATES_VALIDATE));
const pop = ref<InstanceType<typeof Popover>>();
const received = ref<InstanceType<typeof DlgRecibido>>();
const own = ref<InstanceType<typeof DlgPropio>>();
const act = ref<InstanceType<typeof DlgActa>>();
const controls = ref<InstanceType<typeof DlgControles>>();
const pages = ref<InstanceType<typeof DlgPaginas>>();
const toast = useToast();
const opening = ref<SerialCertificate>();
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
  if (c.kind === "REPORT") void act.value?.show(c.reportId!);
  else void (c.kind === "OWN" ? own : received).value?.show(c.certificateId!);
}
/** Directo al documento. Un acta que llegó del Portal se ve por páginas, como en Calidad. */
async function view(c: SerialCertificate) {
  if (c.kind === "OWN") { pop.value?.hide(); void own.value?.show(c.certificateId!, true); return; }
  opening.value = c;
  try {
    if (c.kind === "REPORT") await pages.value?.show(c.reportId!, c.file ?? "Acta");
    else await received.value?.openDocument({ id: c.certificateId! });
    pop.value?.hide();
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha podido abrir", detail: qualityMessage(e), life: 6000 });
  } finally { opening.value = undefined; }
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
.sc-actions { display: flex; flex-wrap: wrap; gap: 0.25rem; grid-column: 1 / -1; }
.sc-help { grid-column: 1 / -1; }
.sc-help.bad { color: var(--p-red-700); }
</style>
