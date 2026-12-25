<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="cert ? cert.reference || `Certificado sin número (registro ${cert.id})` : 'Certificado'" :style="{ width: 'min(880px, 96vw)' }" :draggable="false" :closable="!busy">
    <Skeleton v-if="!cert && !failed" height="16rem" />
    <Message v-else-if="failed" severity="error" :closable="false">{{ failed }}</Message>
    <div v-else-if="cert" class="cf">
      <header class="cf-head">
        <div><span class="cf-title"><b>{{ cert.typeName }}</b><Tag :value="look.label" :severity="look.severity" /></span><small>{{ [cert.supplier, cert.issuer].filter(Boolean).join(", ") }}</small></div>
        <Button label="Abrir el documento" icon="pi pi-file" size="small" outlined :loading="opening" @click="openDocument(cert)" />
      </header>
      <dl>
        <div><dt>Fecha</dt><dd>{{ cert.issuedOn ? day(cert.issuedOn) : "Sin fecha" }}</dd></div><div v-if="cert.validUntil"><dt>Caduca</dt><dd>{{ day(cert.validUntil) }}</dd></div>
        <div><dt>Registrado</dt><dd>{{ day(cert.receivedAt) }}, {{ cert.receivedBy }}</dd></div><div v-if="cert.validatedAt"><dt>Validado</dt><dd>{{ day(cert.validatedAt) }}, {{ cert.validatedBy }}</dd></div>
        <div v-if="cert.closedAt"><dt>{{ look.label }}</dt><dd>{{ day(cert.closedAt) }}, {{ cert.closedBy }}</dd></div>
      </dl>
      <p v-if="cert.notes && !editing">{{ cert.notes }}</p>
      <form v-if="editing" class="cf-edit" @submit.prevent="saveHeader">
        <FloatLabel variant="on"><InputText id="cf-ref" v-model="header.reference" maxlength="100" fluid /><label for="cf-ref">Número del certificado</label></FloatLabel>
        <FloatLabel variant="on"><DatePicker v-model="header.issuedOn" inputId="cf-date" dateFormat="dd/mm/yy" :maxDate="new Date()" showIcon fluid /><label for="cf-date">Fecha</label></FloatLabel>
        <FloatLabel variant="on"><DatePicker v-model="header.validUntil" inputId="cf-until" dateFormat="dd/mm/yy" showIcon showClear fluid /><label for="cf-until">Caduca (si caduca)</label></FloatLabel>
        <FloatLabel variant="on"><InputText id="cf-issuer" v-model="header.issuer" maxlength="200" fluid /><label for="cf-issuer">Laboratorio o entidad que lo firma</label></FloatLabel>
        <div class="cf-edit-actions"><Button type="button" label="Descartar" severity="secondary" text size="small" @click="editing = false" /><Button type="submit" label="Guardar datos" icon="pi pi-check" size="small" :loading="busy" /></div>
      </form>
      <Button v-else-if="cert.status === 'RECEIVED' && canRegister" label="Corregir datos" icon="pi pi-pencil" text size="small" class="cf-correct" @click="edit" />
      <Message v-if="cert.closeReason" :severity="cert.status === 'REJECTED' ? 'error' : 'secondary'" :closable="false">{{ kindText(cert.rejectKind) }}{{ cert.closeReason }}</Message>
      <Message v-for="i in cert.incidents" :key="i.id" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">Parte del material ya se había usado: se abrió la incidencia {{ i.code }}{{ i.status === "CLOSED" ? ", ya cerrada" : "" }}.</Message>
      <Message v-if="missing" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">{{ missing }}</Message>

      <section>
        <h3>Qué ampara</h3>
        <ul class="cf-lines">
          <li v-for="l in cert.coverage" :key="l.id" :class="{ off: l.rejectedAt }">
            <div><b>{{ l.productCode }}</b> {{ l.serialCode ? `serie ${l.serialCode}` : l.lotCode ? `lote ${l.lotCode}` : "" }}<small>{{ l.document }}</small><small v-if="l.rejectedAt" class="bad">Rechazado el {{ day(l.rejectedAt) }} por {{ l.rejectedBy }}: {{ kindText(l.rejectKind) }}{{ l.rejectReason }}</small></div>
            <span class="cf-qty">{{ l.quantity == null ? "Todo el artículo" : l.serialCode ? "" : amount(l.quantity) }}<small v-if="!l.rejectedAt && l.free != null && Number(l.free) > 0">{{ l.serialCode ? "Sin recibir" : `${amount(l.free)} por aplicar` }}</small></span>
            <Button v-if="canReject && !l.rejectedAt && l.quantity != null && open" icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${l.productCode} ${l.serialCode ?? l.lotCode ?? ''}`" @click="lineMenu($event, l)" /><span v-else></span>
          </li>
        </ul>
      </section>

      <section v-if="cert.candidates.length && open && (cert.status === 'RECEIVED' ? canRegister : canValidate)" class="cf-link">
        <h3>Material al que se puede aplicar</h3>
        <ul class="cf-lines"><li v-for="c in cert.candidates" :key="keyOf(c)" class="pick"><label :for="`cl-${keyOf(c)}`"><b>{{ c.productCode }}</b> {{ c.serialCode ? `serie ${c.serialCode}` : c.lotCode ? `lote ${c.lotCode}` : "" }}<small>{{ c.delivery }}</small><small v-if="c.replaces" class="bad">Sustituye a {{ certificateName(c.replaces) }}, {{ c.replaces.revoked ? "revocado" : "rechazado" }}</small><small v-else-if="c.choose">Pendiente, sin certificado</small></label><InputNumber v-if="!c.serialCode" v-model="amounts[keyOf(c)]" :min="0" :max="Number(c.quantity)" :maxFractionDigits="6" locale="es-ES" size="small" :disabled="!picked.includes(keyOf(c))" :aria-label="`Cantidad de ${c.productCode} de ${c.delivery}`" /><span v-else></span><Checkbox v-model="picked" :inputId="`cl-${keyOf(c)}`" :value="keyOf(c)" /></li></ul>
        <template v-if="replacing.length">
          <FloatLabel variant="on" class="cf-why"><InputText id="cf-why" v-model="why" maxlength="500" fluid /><label for="cf-why">Motivo de la sustitución *</label></FloatLabel>
          <label v-if="doubtful" for="cf-ok" class="cf-ok"><Checkbox v-model="conforming" inputId="cf-ok" binary /><span>Confirmo que el material cumple y que solo fallaba el documento. *</span></label>
        </template>
        <Button :label="cert.status === 'VALIDATED' ? 'Aplicar y liberar' : 'Aplicar'" icon="pi pi-link" size="small" :disabled="!ready" :loading="busy" @click="apply" />
      </section>

      <section v-if="links.length">
        <h3>Aplicado a</h3>
        <ul class="cf-lines"><li v-for="l in links" :key="l.id" :class="{ off: !l.live || refused.has(l.coverageId) }"><div><b>{{ l.delivery }}</b> {{ l.productCode }}{{ l.serialCode ? ` serie ${l.serialCode}` : l.lotCode ? ` lote ${l.lotCode}` : "" }}<small v-if="!l.live">{{ l.undoneReason }} ({{ day(l.undoneAt) }}, {{ l.undoneBy }})</small><small v-else-if="refused.has(l.coverageId) && !l.replacedBy.length" class="bad">Rechazado: sigue retenido</small><small v-if="l.replacesId">Sustituye a {{ certificateName({ reference: l.replacesReference, id: l.replacesId }) }}: {{ l.replaceReason }}</small><small v-for="n in l.replacedBy" :key="n.id">{{ n.status === "RECEIVED" ? "Lo sustituirá, si se valida," : "Sustituido por" }} {{ certificateName(n) }}{{ l.serialCode ? "" : `: ${amount(n.quantity)}` }}{{ n.status === "REJECTED" ? " (también rechazado)" : "" }}</small></div><span class="cf-qty">{{ amount(l.quantity) }}</span><Button v-if="l.live && cert.status === 'RECEIVED' && canRegister" icon="pi pi-times" text rounded severity="secondary" :aria-label="`Quitar de ${l.delivery}`" v-tooltip.left="'Quitar'" @click="unlink(l)" /><span v-else></span></li></ul>
      </section>

      <details class="cf-history"><summary>Historial</summary><ul><li v-for="(h, n) in cert.history" :key="n"><time>{{ stamp(h.at) }}</time><span><b>{{ ACTION[h.action] ?? h.action }}</b> {{ h.detail }}</span><small>{{ h.user }}</small></li></ul></details>
    </div>
    <Menu ref="menu" :model="items" popup />
    <DlgMotivo ref="ask" />
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cerrar" severity="secondary" text :disabled="busy" @click="visible = false" />
        <Button v-if="cert?.status === 'RECEIVED' && canRegister" label="Anular registro" severity="secondary" outlined :disabled="busy" @click="cancel" />
        <Button v-if="cert && open && canValidate" :label="cert.status === 'VALIDATED' ? 'Revocar' : 'Rechazar'" icon="pi pi-times" severity="danger" outlined :disabled="busy" @click="reject" />
        <Button v-if="cert?.status === 'RECEIVED' && canValidate" label="Validar" icon="pi pi-check" :disabled="!!missing" :loading="busy" @click="validate" />
      </div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { amount, certificateName, recordLook, REJECT_KINDS, recordsApi, type Candidate, type CertificateDetail, type CertificateLink, type Coverage, type RejectKind } from "@/services/Calidad/certificateRecordsApi";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";

/** Ficha de un certificado: qué ampara, a qué se ha aplicado, y validar, rechazar entero o por líneas, o revocar. */
defineProps<{ canRegister: boolean; canValidate: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const toast = useToast();
const visible = ref(false);
const cert = ref<CertificateDetail | null>(null);
const failed = ref("");
const busy = ref(false);
const opening = ref(false);
const picked = ref<string[]>([]);
const amounts = ref<Record<string, number | null>>({});
const why = ref("");
const conforming = ref(false);
/** Lo pendiente y cada certificado que se puede sustituir son opciones distintas de la misma recepción. */
const keyOf = (c: Candidate) => `${c.batchNeedId}-${c.replaces?.linkId ?? 0}`;
const chosen = computed(() => (cert.value?.candidates ?? []).filter((c) => picked.value.includes(keyOf(c))));
const replacing = computed(() => chosen.value.filter((c) => c.replaces));
const doubtful = computed(() => replacing.value.some((c) => !c.replaces!.classified));
const ready = computed(() => chosen.value.length > 0 && chosen.value.every((c) => c.serialCode || amounts.value[keyOf(c)]) && (!replacing.value.length || !!why.value.trim()) && (!doubtful.value || conforming.value));
const ACTION: Record<string, string> = { RECEIVED: "Registrado", CHANGED: "Corregido", LINKED: "Aplicado a", UNLINKED: "Quitado de una recepción", VALIDATED: "Validado", REJECTED: "Rechazado", REVOKED: "Revocado", CANCELLED: "Anulado", LINE_REJECTED: "Rechazada una parte", REPLACES: "Sustituye a", REPLACED: "Sustituido por" };
const kindText = (k: RejectKind | null) => (k === "MATERIAL" ? "Falla el material. " : k === "DOCUMENT" ? "Falla el documento. " : "");
const stamp = (iso: string) => new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
const look = computed(() => recordLook(cert.value!));
const open = computed(() => cert.value?.status === "RECEIVED" || cert.value?.status === "VALIDATED");
const refused = computed(() => new Set(cert.value?.coverage.filter((l) => l.rejectedAt).map((l) => l.id)));
const links = computed(() => cert.value?.links ?? []);
const canReject = computed(() => open.value && cert.value!.coverage.filter((l) => !l.rejectedAt).length > 0);
const missing = computed(() => {
  const c = cert.value;
  if (!c || c.status !== "RECEIVED") return "";
  if (c.needsReference && !c.reference) return "No se puede validar: falta el número del certificado, que este tipo exige. Añádelo en «Corregir datos».";
  if (c.needsDate && !c.issuedOn) return "No se puede validar: falta la fecha del certificado, que este tipo exige. Añádela en «Corregir datos».";
  return c.validUntil && c.validUntil.slice(0, 10) < new Date().toISOString().slice(0, 10) ? "No se puede validar: el certificado está caducado." : "";
});
function put(c: CertificateDetail) { cert.value = c; why.value = ""; conforming.value = false; amounts.value = Object.fromEntries(c.candidates.map((x) => [keyOf(x), Number(x.quantity)])); picked.value = c.candidates.filter((x) => !x.choose && !x.replaces).map(keyOf); }
async function show(id: number) {
  cert.value = null;
  failed.value = "";
  editing.value = false;
  visible.value = true;
  try { put(await recordsApi.get(id)); } catch (e) { failed.value = certificateMessage(e); }
}
async function run(action: () => Promise<CertificateDetail>, done: string, close: boolean) {
  busy.value = true;
  try {
    put(await action());
    toast.add({ severity: "success", summary: done, life: 3500 });
    if (close) visible.value = false;
    emit("changed");
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha podido", detail: certificateMessage(e), life: 7000 });
  } finally {
    busy.value = false;
  }
}
const validate = () => run(() => recordsApi.validate(cert.value!.id, cert.value!.version), "Certificado validado", true);
const apply = () => run(() => recordsApi.link(cert.value!.id, chosen.value.map((c) => ({ coverageId: c.coverageId, batchNeedId: c.batchNeedId, quantity: c.serialCode ? 1 : amounts.value[keyOf(c)]!, ...(c.replaces ? { replacesLinkId: c.replaces.linkId, reason: why.value.trim(), conforming: conforming.value } : {}) }))), "Certificado aplicado", false);
const editing = ref(false);
const header = ref<{ reference: string; issuer: string; issuedOn: Date | null; validUntil: Date | null }>({ reference: "", issuer: "", issuedOn: null, validUntil: null });
const parse = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00`) : null);
const iso = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null);
function edit() { const c = cert.value!; header.value = { reference: c.reference ?? "", issuer: c.issuer ?? "", issuedOn: parse(c.issuedOn), validUntil: parse(c.validUntil) }; editing.value = true; }
async function saveHeader() {
  const c = cert.value!, h = header.value;
  await run(() => recordsApi.edit(c.id, { version: c.version, reference: h.reference.trim() || null, issuer: h.issuer.trim() || null, issuedOn: iso(h.issuedOn), validUntil: iso(h.validUntil), supplierId: c.supplierId, notes: c.notes }), "Datos corregidos", false);
  if (cert.value!.version !== c.version) editing.value = false;
}
const ask = ref<InstanceType<typeof DlgMotivo>>();
/** Con motivo: el diálogo se queda abierto si el Back dice que no. */
const after = async (action: Promise<CertificateDetail>, done: string, close: boolean) => { put(await action); toast.add({ severity: "success", summary: done, life: 3500 }); if (close) visible.value = false; emit("changed"); };
function reject() {
  const c = cert.value!, revoke = c.status === "VALIDATED";
  ask.value?.open({ title: revoke ? "Revocar el certificado" : "Rechazar el certificado", action: revoke ? "Revocar" : "Rechazar", danger: true,
    warning: revoke ? "Todo lo que ampara vuelve a quedar retenido. Las reservas se conservan y lo ya consumido o entregado no cambia: si lo hay, se abrirá una incidencia." : "Afecta a todo lo que ampara el documento. Para rechazar solo una serie, un lote o una cantidad, usa el menú de su línea.", choices: REJECT_KINDS, choicesLabel: "Qué falla",
    run: ({ reason, choice }) => after(recordsApi.reject(c.id, c.version, choice as RejectKind, reason), revoke ? "Certificado revocado" : "Certificado rechazado", true) });
}
function cancel() { const c = cert.value!; ask.value?.open({ title: "Anular el registro", action: "Anular", danger: true, warning: "Para un certificado registrado por error. Se conserva en el historial y su material vuelve a quedar sin certificado.", run: ({ reason }) => after(recordsApi.cancel(c.id, c.version, reason), "Registro anulado", true) }); }
function unlink(l: CertificateLink) { const c = cert.value!; ask.value?.open({ title: `Quitar de ${l.delivery}`, action: "Quitar", run: ({ reason }) => after(recordsApi.unlink(c.id, l.id, reason), "Quitado", false) }); }
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function lineMenu(event: Event, l: Coverage) {
  const c = cert.value!, name = `${l.productCode}${l.serialCode ? ` serie ${l.serialCode}` : l.lotCode ? ` lote ${l.lotCode}` : ""}`;
  items.value = [{ label: "Rechazar solo esto", icon: "pi pi-times", command: () => ask.value?.open({ title: `Rechazar ${name}`, action: "Rechazar", danger: true, warning: "Lo demás de este certificado sigue como está.", max: l.serialCode ? undefined : Number(l.quantity), choices: REJECT_KINDS, choicesLabel: "Qué falla",
    run: ({ reason, quantity, choice }) => after(recordsApi.rejectLine(c.id, l.id, { version: c.version, quantity: l.serialCode ? null : quantity, kind: choice as RejectKind, reason }), "Rechazado en parte", false) }) }];
  menu.value?.toggle(event);
}
/** Se abre en otra pestaña, que se pide ya para que el navegador no la bloquee. */
async function openDocument(c: { id: number }) {
  const tab = window.open("", "_blank");
  opening.value = true;
  try {
    const url = URL.createObjectURL(await recordsApi.document(c.id));
    if (tab) tab.location.href = url; else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    tab?.close();
    toast.add({ severity: "error", summary: "No se ha podido abrir", detail: certificateMessage(e), life: 7000 });
  } finally {
    opening.value = false;
  }
}
defineExpose({ show, openDocument });
</script>

<style scoped>
.cf { display: grid; gap: 1rem; }
.cf p, .cf h3 { margin: 0; }
.cf h3 { margin-bottom: 0.45rem; font-size: 0.98rem; }
.cf small { display: block; color: var(--p-text-muted-color); }
.cf-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 0.75rem; }
.cf-title { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; font-size: 1.05rem; }
.cf dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.6rem 1rem; margin: 0; }
.cf dt { color: var(--p-text-muted-color); font-size: 0.82rem; }
.cf dd { margin: 0; font-weight: 600; }
.cf-edit { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 1rem; padding: 1rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.cf-edit-actions { display: flex; grid-column: 1 / -1; justify-content: flex-end; gap: 0.5rem; }
.cf-correct { justify-self: start; }
.cf-lines { display: grid; max-height: 17rem; margin: 0; padding: 0; overflow-y: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.cf-lines li { display: grid; grid-template-columns: minmax(0, 1fr) auto 2.5rem; align-items: center; gap: 0.75rem; min-height: 3.1rem; padding: 0.4rem 0.5rem 0.4rem 1rem; }
.cf-lines li + li { border-top: 1px solid var(--p-content-border-color); }
.cf-lines li.off { background: var(--p-surface-50); }
.cf-lines li.off b { text-decoration: line-through; }
.cf-lines label { cursor: pointer; }
.cf-qty { font-variant-numeric: tabular-nums; font-weight: 600; text-align: right; }
.cf-qty small { font-weight: 400; }
.cf small.bad { color: var(--p-red-700); }
.cf-link { display: grid; justify-items: start; gap: 0.6rem; }
.cf-link .cf-lines, .cf-why { width: 100%; }
.cf-lines li.pick { grid-template-columns: minmax(0, 1fr) 8rem 2.5rem; }
.cf-lines li.pick :deep(.p-inputnumber), .cf-lines li.pick :deep(.p-inputnumber-input) { width: 100%; min-width: 0; }
.cf-ok { display: flex; align-items: flex-start; gap: 0.6rem; }
.cf-history summary { font-weight: 600; cursor: pointer; }
.cf-history ul { display: grid; gap: 0.35rem; margin: 0.6rem 0 0; padding: 0; list-style: none; }
.cf-history li { display: grid; grid-template-columns: 8.5rem minmax(0, 1fr) auto; gap: 0.75rem; }
.cf-history time { color: var(--p-text-muted-color); font-variant-numeric: tabular-nums; }
@media (max-width: 640px) { .cf-history li { grid-template-columns: minmax(0, 1fr) auto; } .cf-history time { grid-column: 1 / -1; } }
</style>
