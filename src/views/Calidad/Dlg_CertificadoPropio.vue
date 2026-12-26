<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="data ? `Certificado ${data.code}` : 'Certificado propio'" :style="{ width: 'min(1180px, 97vw)' }" :draggable="false" :closable="!busy">
    <Message v-if="failed" severity="error" :closable="false">{{ failed }}</Message>
    <Skeleton v-else-if="!data || !r" height="26rem" />
    <div v-else class="cp">
      <header class="cp-head">
        <div class="cp-title"><b>{{ r.typeName }}</b><span class="muted">{{ r.productCode }}, {{ r.product }}</span></div>
        <Select v-if="data.revisions.length > 1" v-model="shown" :options="revisions" optionLabel="label" optionValue="value" aria-label="Revisión" />
        <b v-else>{{ rev(r.number) }}</b>
        <Tag :value="look.label" :severity="look.severity" />
      </header>
      <ol v-if="track.length" class="cp-track" aria-label="Recorrido"><li v-for="s in track" :key="s.label" :class="s.state" :aria-current="s.state === 'now' ? 'step' : undefined"><i :class="s.state === 'done' ? 'pi pi-check' : s.icon" aria-hidden="true"></i><span>{{ s.label }}</span></li></ol>

      <Message v-if="r.problems.length" severity="error" :closable="false" icon="pi pi-exclamation-triangle"><b>{{ r.status === "SIGNING" ? "No se puede emitir" : "Ha dejado de valer" }}: una evidencia ya no es válida.</b><ul><li v-for="p in r.problems" :key="p">{{ p }}</li></ul>{{ r.status === "SIGNING" ? "Resuélvelo y abre una revisión nueva." : "Lo que ampara y sigue en almacén queda retenido hasta emitir una revisión nueva." }}</Message>
      <Message v-if="r.closeReason" :severity="r.status === 'REPLACED' || r.status === 'CANCELLED' ? 'secondary' : 'warn'" :closable="false" icon="pi pi-info-circle"><b>{{ look.label }} por {{ r.closedBy }} el {{ day(r.closedAt) }}.</b> {{ r.closeReason }}</Message>

      <Tabs v-model:value="tab">
        <TabList><Tab value="summary">Resumen</Tab><Tab value="units">Unidades <span class="cp-n">{{ r.lines.length }}</span></Tab><Tab value="document">Documento</Tab><Tab v-if="r.signers.length" value="signs">Firmas <span class="cp-n">{{ r.signed }}/{{ r.signatures }}</span></Tab><Tab v-if="r.evidence.length" value="evidence">Evidencias <span class="cp-n">{{ r.evidence.length }}</span></Tab><Tab value="history">Historial</Tab></TabList>
        <TabPanels>
          <TabPanel value="summary">
            <div class="cp-scroll">
              <dl class="cp-facts"><div v-for="[name, value] in facts" :key="name"><dt>{{ name }}</dt><dd>{{ value }}</dd></div></dl>
              <section v-if="open">
                <h3>Qué falta para validarlo</h3>
                <Skeleton v-if="!checks && !checkError" height="5rem" />
                <Message v-else-if="checkError" severity="error" :closable="false">{{ checkError }}</Message>
                <template v-else-if="checks">
                  <Message v-if="checks.ready && !checks.checks.length" severity="success" :closable="false" icon="pi pi-check-circle">Está todo: unidades, materiales, ensayos y plantilla.</Message>
                  <ul v-else class="cp-checks">
                    <li v-if="!checks.template" class="bad"><i class="pi pi-times-circle" aria-hidden="true"></i><span><b>Plantilla</b>«{{ r.typeName }}» no tiene ninguna plantilla vigente.</span></li>
                    <li v-for="(c, i) in checks.checks" :key="i" :class="{ bad: c.blocks }"><i :class="c.blocks ? 'pi pi-times-circle' : 'pi pi-info-circle'" aria-hidden="true"></i><span><b>{{ AREA[c.area] }}</b>{{ c.message }}</span></li>
                  </ul>
                  <small v-if="checks.checks.some((c) => !c.blocks)" class="muted">Lo marcado con «i» es un aviso: no impide validarlo.</small>
                </template>
              </section>
              <section v-if="r.deliveries.length"><h3>Entregas</h3><ul class="cp-list"><li v-for="(d, i) in r.deliveries" :key="i"><b>{{ day(d.deliveredOn) }}, {{ d.recipient }}</b><span>{{ [d.means, d.notes].filter(Boolean).join(". ") }}</span><small class="muted">Lo registró {{ d.registeredBy }}</small></li></ul></section>
              <section v-if="data.incidents.length"><h3>Incidencias</h3><ul class="cp-list"><li v-for="i in data.incidents" :key="i.id"><b>{{ i.code }}</b><span>{{ i.title }}</span><Tag :value="i.status === 'OPEN' ? 'Abierta' : 'Cerrada'" :severity="i.status === 'OPEN' ? 'danger' : 'success'" /></li></ul></section>
            </div>
          </TabPanel>
          <TabPanel value="units">
            <div class="cp-table"><GenericDataTable :localRows="lines" :showPaginator="lines.length > 25" :pageSize="25">
              <Column field="name" header="Serie o lote" sortable style="min-width: 14rem"><template #body="{ data: l }"><b>{{ l.name }}</b></template></Column>
              <Column field="order" header="Orden de fabricación" sortable style="min-width: 14rem" />
              <Column field="quantity" header="Cantidad" sortable style="width: 9rem"><template #body="{ data: l }">{{ amount(l.quantity as number) }}</template></Column>
            </GenericDataTable></div>
          </TabPanel>
          <TabPanel value="document">
            <div class="cp-doc">
              <div class="cp-docs"><SelectButton v-if="documents.length > 1" v-model="which" :options="documents" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Qué documento" /><small class="muted">{{ open ? "Vista previa con los datos de ahora. No es un certificado." : which ? "Documento firmado que se registró." : "Original con los datos y la plantilla del día que se validó." }}</small>
                <Button v-if="!open && blob" label="Descargar" icon="pi pi-download" size="small" text @click="saveBlob(blob, ownFile(r))" /></div>
              <Message v-if="docError" severity="error" :closable="false">{{ docError }}</Message>
              <div class="cp-pdf"><VistaPdf :blob="blob" :issues="open ? preview?.issues ?? [] : []" :loading="drawing" :title="`${data.code} ${rev(r.number)}`" :empty="r.hasPdf || open ? 'No se ha podido preparar el documento.' : 'Esta revisión no llegó a validarse: no tiene documento.'" /></div>
            </div>
          </TabPanel>
          <TabPanel v-if="r.signers.length" value="signs">
            <ol class="cp-signs"><li v-for="s in r.signers" :key="s.position" :class="{ done: s.registeredAt }"><b class="cp-order">{{ s.position }}</b>
              <div><b>{{ s.title }}</b><small class="muted">{{ PARTY[s.party] }}</small></div>
              <div v-if="s.registeredAt"><span>{{ s.signer }}, {{ day(s.signedOn) }}</span><small class="muted">Lo registró {{ s.registeredBy }} el {{ day(s.registeredAt) }}. Documento {{ s.sha256?.slice(0, 12) }}</small><small v-if="s.recognised === false" class="warn">En el PDF no se lee el código del certificado (escaneado). Lo confirmó quien lo subió.</small></div>
              <span v-else class="muted">{{ s.position === nextSign?.position && r.status === "SIGNING" ? "Le toca firmar" : "Pendiente" }}</span>
              <Button v-if="s.registeredAt" icon="pi pi-eye" text rounded :aria-label="`Ver el documento firmado por ${s.signer}`" @click="which = s.position; tab = 'document'" /></li></ol>
            <small class="muted">Cada firma guarda el documento que se subió. KiwiKERP no comprueba la validez de las firmas digitales.</small>
          </TabPanel>
          <TabPanel v-if="r.evidence.length" value="evidence">
            <div class="cp-table"><GenericDataTable :localRows="evidence" :showPaginator="evidence.length > 25" :pageSize="25">
              <Column field="kindLabel" header="Tipo" sortable style="min-width: 14rem" />
              <Column field="label" header="Evidencia con la que se validó" sortable style="min-width: 24rem" />
            </GenericDataTable></div>
          </TabPanel>
          <TabPanel value="history">
            <ul class="cp-log cp-scroll"><li v-for="(l, i) in data.log" :key="i"><time>{{ stamp(l.at) }}</time><div><b>{{ LOG_ACTION[l.action] ?? l.action }}</b><span>{{ l.detail }}</span></div><small class="muted">{{ l.user }}</small></li></ul>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
    <Menu ref="menu" :model="more" popup />
    <DlgMotivo ref="ask" /><DlgPreparar ref="preparing" @saved="(d) => put(d, 'Borrador guardado')" /><DlgFirma ref="signing" @saved="(d) => put(d, 'Firma registrada')" /><DlgEntrega ref="delivering" @saved="(d) => put(d, 'Entrega registrada')" />
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button label="Cerrar" severity="secondary" text :disabled="!!busy" @click="visible = false" />
      <template v-if="r && data">
        <Button v-if="more.length" label="Más" icon="pi pi-ellipsis-v" severity="secondary" text :disabled="!!busy" aria-haspopup="menu" @click="menu?.toggle($event)" />
        <template v-if="r.status === 'DRAFT' && can.prepare"><Button label="Cambiar" icon="pi pi-pencil" outlined :disabled="!!busy" @click="preparing?.edit(r)" /><Button label="Enviar a validación" icon="pi pi-send" :loading="busy === 'submit'" @click="act('submit', 'Enviado a validación')" /></template>
        <template v-if="r.status === 'REVIEW' && can.validate"><Button label="Rechazar" icon="pi pi-times" severity="danger" outlined :disabled="!!busy" @click="refuse()" />
          <Button v-if="tab !== 'document'" label="Revisar el documento" icon="pi pi-file-pdf" @click="tab = 'document'" /><Button v-else label="Validar" icon="pi pi-check" :disabled="!preview?.publishable || !checks?.ready || drawing" :loading="busy === 'validate'" v-tooltip.top="preview?.publishable && checks?.ready ? undefined : 'Antes hay que resolver lo que falta'" @click="act('validate', 'Validado', { signature: preview!.signature })" /></template>
        <template v-if="r.status === 'SIGNING' && nextSign && can.sign"><Button label="No lo firma" icon="pi pi-times" severity="danger" outlined :disabled="!!busy" @click="refuse(nextSign)" /><Button label="Registrar firma" icon="pi pi-pen-to-square" :disabled="!!busy || r.problems.length > 0" @click="signing?.open(r)" /></template>
        <Button v-if="r.status === 'SIGNING' && !nextSign && can.issue" label="Emitir" icon="pi pi-verified" :loading="busy === 'issue'" :disabled="r.problems.length > 0" @click="act('issue', 'Certificado emitido')" />
        <Button v-if="r.problems.length && newest && can.prepare" label="Abrir una revisión nueva" icon="pi pi-plus" :disabled="!!busy" @click="revise" />
        <Button v-else-if="live && can.deliver" label="Registrar entrega" icon="pi pi-inbox" :disabled="!!busy || r.problems.length > 0" @click="delivering?.open(r)" />
      </template>
    </div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { amount } from "@/services/Calidad/certificateRecordsApi";
import { certificateMessage, PARTY } from "@/services/Calidad/certificatesApi";
import { AREA, EVIDENCE_KIND, LOG_ACTION, ownApi, ownFile, ownLook, type OwnChecks, type OwnDetail, type OwnPreview, type OwnSigner } from "@/services/Calidad/ownCertificatesApi";
import { day, pdfBlob, rev, saveBlob } from "@/services/Fabricacion/technicalSheetsApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import VistaPdf from "@/views/Fabricacion/Pn_VistaPdf.vue";
import DlgEntrega from "./Dlg_EntregaCertificado.vue";
import DlgFirma from "./Dlg_FirmaCertificado.vue";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";
import DlgPreparar from "./Dlg_PrepararCertificado.vue";

/** Expediente de un certificado propio: es el mismo se abra desde Calidad, la orden, la serie o el pedido. */
const emit = defineEmits<{ changed: [] }>();
const toast = useToast();
const security = useSecurityStore();
const can = computed(() => ({ prepare: security.hasPermission(PERM.OWN_CERTIFICATES_PREPARE), validate: security.hasPermission(PERM.OWN_CERTIFICATES_VALIDATE), sign: security.hasPermission(PERM.OWN_CERTIFICATES_SIGN), issue: security.hasPermission(PERM.OWN_CERTIFICATES_ISSUE), revoke: security.hasPermission(PERM.OWN_CERTIFICATES_REVOKE), deliver: security.hasPermission(PERM.OWN_CERTIFICATES_DELIVER) }));
const visible = ref(false);
const failed = ref("");
const busy = ref("");
const data = ref<OwnDetail>();
const shown = ref(0);
const tab = ref("summary");
const r = computed(() => data.value?.revisions.find((x) => x.revisionId === shown.value) ?? data.value?.revisions[0]);
const newest = computed(() => r.value?.revisionId === data.value?.revisions[0]?.revisionId);
const revisions = computed(() => (data.value?.revisions ?? []).map((x) => ({ value: x.revisionId, label: `${rev(x.number)}, ${ownLook(x).label.toLowerCase()}` })));
const look = computed(() => ownLook(r.value!));
/** Todavía sin validar: se ve con los datos de ahora. */
const open = computed(() => r.value?.status === "DRAFT" || r.value?.status === "REVIEW");
const live = computed(() => r.value?.status === "ISSUED" || r.value?.status === "DELIVERED");
const nextSign = computed(() => r.value?.signers.find((s) => !s.registeredAt));
const track = computed(() => {
  const c = r.value!, at = { DRAFT: 0, REVIEW: 1, SIGNING: nextSign.value ? 2 : 3, ISSUED: 4, DELIVERED: 5 }[c.status as string];
  if (at === undefined) return [];
  return [["Borrador", "pi pi-pencil"], ["Validación", "pi pi-eye"], ["Firmas", "pi pi-pen-to-square"], ["Emisión", "pi pi-verified"], ["Entrega", "pi pi-inbox"]].map(([label, icon], i) => ({ label, icon, state: i < at ? "done" : i === at ? "now" : "next" }));
});
const facts = computed(() => { const c = r.value!; return ([["Cliente", c.customer], ["Pedido de cliente", c.salesOrder], ["Órdenes de fabricación", c.orders.map((o) => o.code).join(", ")], ["Fecha del certificado", c.date && day(c.date)], ["Plantilla", c.template ?? checks.value?.template], ["Preparado", c.preparedBy ?? c.createdBy], ["Validado", c.validatedBy && `${c.validatedBy}, ${day(c.validatedAt)}`], ["Emitido", c.issuedBy && `${c.issuedBy}, ${day(c.issuedAt)}`], ["Motivo de la revisión", c.number > 1 ? c.reason : null], ["Notas", c.notes]] as [string, string | null | undefined][]).filter((f): f is [string, string] => !!f[1]); });
const lines = computed(() => r.value!.lines.map((l, i) => ({ ...l, id: i, name: l.serial ?? (l.lot ? `Lote ${l.lot}` : "Sin lote") })));
const evidence = computed(() => r.value!.evidence.map((e, i) => ({ ...e, id: i, kindLabel: EVIDENCE_KIND[e.kind] })));
const stamp = (iso: string) => new Date(iso).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

// ------------------------------------------------------------------ qué falta y documento
const checks = ref<OwnChecks>();
const checkError = ref("");
const which = ref(0);
const documents = computed(() => (open.value || !r.value?.hasPdf ? [] : [{ value: 0, label: "Original" }, ...r.value.signers.filter((s) => s.registeredAt).map((s) => ({ value: s.position, label: `Firma ${s.position}` }))]));
const blob = ref<Blob | null>(null);
const preview = ref<OwnPreview>();
const drawing = ref(false);
const docError = ref("");
let turn = 0, draw = 0;
watch(() => (r.value ? `${r.value.revisionId}:${r.value.version}` : ""), async (key) => {
  checks.value = undefined;
  checkError.value = "";
  blob.value = null;
  preview.value = undefined;
  docError.value = "";
  which.value = r.value?.signed ? r.value.signed : 0;
  if (!key) return;
  if (tab.value === "document") void show();
  if (!open.value) return;
  const mine = ++turn;
  try { const c = await ownApi.checks(r.value!.revisionId); if (mine === turn) checks.value = c; } catch (e) { if (mine === turn) checkError.value = certificateMessage(e); }
});
watch([tab, which], () => { if (tab.value === "document") void show(); });
async function show() {
  const c = r.value, mine = ++draw;
  if (!c || (!open.value && !c.hasPdf)) return;
  drawing.value = true;
  docError.value = "";
  blob.value = null;
  try {
    if (open.value) {
      const p = await ownApi.preview(c.revisionId);
      if (mine !== draw) return;
      preview.value = p;
      blob.value = pdfBlob(p.pdf);
    } else {
      const b = await ownApi.pdf(c.revisionId, which.value || undefined);
      if (mine === draw) blob.value = b;
    }
  } catch (e) { if (mine === draw) docError.value = certificateMessage(e); } finally { if (mine === draw) drawing.value = false; }
}

// ------------------------------------------------------------------ acciones
const ask = ref<InstanceType<typeof DlgMotivo>>();
const preparing = ref<InstanceType<typeof DlgPreparar>>();
const signing = ref<InstanceType<typeof DlgFirma>>();
const delivering = ref<InstanceType<typeof DlgEntrega>>();
function put(d: OwnDetail, summary: string) {
  data.value = d;
  shown.value = d.revisions[0]!.revisionId;
  toast.add({ severity: "success", summary, detail: d.code, life: 3500 });
  emit("changed");
}
async function act(action: "submit" | "reopen" | "validate" | "issue" | "discard", summary: string, input: Record<string, unknown> = {}) {
  busy.value = action;
  try {
    put(await ownApi[action](r.value!, input), summary);
    if (action === "discard") visible.value = false;
    else if (action === "validate") tab.value = r.value!.signers.length ? "signs" : "summary";
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha podido", detail: certificateMessage(e), life: 9000 });
    if (action === "validate") void show();
  } finally { busy.value = ""; }
}
const refuse = (signer?: OwnSigner) => ask.value?.open({ title: signer ? `«${signer.title}» no lo firma` : "Rechazar el certificado", action: signer ? "Registrar" : "Rechazar", danger: true, warning: "La revisión se cierra y se conserva. Para seguir se abre otra.", run: async ({ reason }) => put(await ownApi.reject(r.value!, { reason, ...(signer ? { position: signer.position } : {}) }), "Rechazado") });
const revise = () => ask.value?.open({ title: "Abrir una revisión nueva", action: "Crear revisión", label: "Motivo de la revisión", warning: live.value ? "Se abre un borrador con las mismas unidades. La revisión emitida sigue siendo la válida hasta que emitas la nueva." : r.value!.status === "SIGNING" ? "Se abre un borrador con las mismas unidades. Esta revisión deja de poder firmarse y se conserva." : "Se abre un borrador con las mismas unidades.", run: async ({ reason }) => { put(await ownApi.revise(r.value!, { reason }), "Revisión creada"); tab.value = "summary"; } });
const revoke = () => ask.value?.open({ title: `Revocar ${data.value!.code}`, action: "Revocar", danger: true, warning: "Deja de valer. Lo que ampara y sigue en almacén queda retenido según lo que exija su artículo. Lo entregado no cambia y se abre una incidencia.", run: async ({ reason }) => put(await ownApi.revoke(r.value!, { reason }), "Revocado") });
async function copy() { try { saveBlob(await ownApi.copy(r.value!.revisionId), ownFile(r.value!).replace(".pdf", " copia.pdf")); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: certificateMessage(e), life: 7000 }); } }
const menu = ref<InstanceType<typeof Menu>>();
const more = computed<MenuItem[]>(() => {
  const c = r.value, out: MenuItem[] = [];
  if (!c) return out;
  if (c.status === "REVIEW" && (can.value.prepare || can.value.validate)) out.push({ label: "Devolver a borrador", icon: "pi pi-undo", command: () => void act("reopen", "Devuelto a borrador") });
  if (c.hasPdf) out.push({ label: "Volver a dibujarlo con sus datos", icon: "pi pi-refresh", command: () => void copy() });
  if (newest.value && can.value.prepare && !c.problems.length && ["SIGNING", "ISSUED", "DELIVERED", "REJECTED", "REVOKED"].includes(c.status)) out.push({ label: "Abrir una revisión nueva", icon: "pi pi-plus", command: () => void revise() });
  if (open.value && can.value.prepare) out.push({ label: "Descartar", icon: "pi pi-trash", command: () => void act("discard", "Descartado") });
  if (live.value && can.value.revoke) out.push({ label: "Revocar", icon: "pi pi-ban", command: () => void revoke() });
  return out;
});
let last = 0;
async function load(id: number) {
  const mine = ++last;
  data.value = undefined;
  failed.value = "";
  tab.value = "summary";
  visible.value = true;
  try { const d = await ownApi.detail(id); if (mine === last) { data.value = d; shown.value = d.revisions[0]!.revisionId; } } catch (e) { if (mine === last) failed.value = certificateMessage(e); }
}
/** Recién creado: ya se tiene el expediente. */
function start(d: OwnDetail) { last++; failed.value = ""; tab.value = "summary"; data.value = d; shown.value = d.revisions[0]!.revisionId; visible.value = true; }
defineExpose({ show: load, start });
</script>

<style scoped>
.cp { display: grid; gap: 1rem; min-width: 0; }
.cp > * { min-width: 0; }
.cp-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; }
.cp-title { display: grid; flex: 1 1 20rem; }
.cp-title b { font-size: 1.1rem; }
.muted { color: var(--p-text-muted-color); }
.cp-track { display: flex; margin: 0; padding: 0; list-style: none; }
.cp-track li { position: relative; display: grid; flex: 1 1 0; justify-items: center; gap: 0.3rem; color: var(--p-text-muted-color); font-size: 0.9rem; }
.cp-track li + li::before { content: ""; position: absolute; top: 1rem; right: calc(50% + 1.3rem); left: calc(-50% + 1.3rem); height: 2px; background: var(--p-content-border-color); }
.cp-track li.done + li::before { background: var(--p-primary-color); }
.cp-track i { display: grid; width: 2rem; height: 2rem; place-items: center; border: 2px solid var(--p-content-border-color); border-radius: 50%; }
.cp-track .done i { border-color: var(--p-primary-color); background: var(--p-primary-color); color: var(--p-primary-contrast-color); }
.cp-track .now { color: var(--p-text-color); font-weight: 700; }
.cp-track .now i { border-color: var(--p-primary-color); color: var(--p-primary-800); }
.cp ul { margin: 0.3rem 0; }
.cp h3 { margin: 1.2rem 0 0.5rem; font-size: 1rem; }
.cp-n { margin-left: 0.3rem; color: var(--p-text-muted-color); }
.cp-scroll { max-height: 46vh; overflow-y: auto; }
.cp-facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 0.8rem 1.5rem; margin: 0; }
.cp-facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
.cp-facts dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
.cp-checks, .cp-list, .cp-log { display: grid; gap: 0.6rem; padding: 0; list-style: none; }
.cp-checks li { display: flex; gap: 0.6rem; }
.cp-checks span { display: grid; }
.cp-checks i { margin-top: 0.2rem; color: var(--p-blue-600); }
.cp-checks .bad i { color: var(--p-red-600); }
.cp-list li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3rem 0.9rem; }
.cp-table { height: 44vh; min-height: 260px; }
.cp-doc { display: flex; flex-direction: column; gap: 0.7rem; }
.cp-docs { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; }
.cp-pdf { height: 44vh; min-height: 300px; }
.cp-signs { display: grid; gap: 0.6rem; margin: 0 0 0.8rem; padding: 0; list-style: none; }
.cp-signs li { display: grid; grid-template-columns: 2rem minmax(0, 1fr) minmax(0, 1.6fr) 3rem; align-items: center; gap: 0.8rem; min-height: 3.4rem; border-bottom: 1px solid var(--p-content-border-color); }
.cp-signs li > div { display: grid; }
.cp-order { display: grid; width: 1.8rem; height: 1.8rem; place-items: center; border: 2px solid var(--p-content-border-color); border-radius: 50%; }
.cp-signs .done .cp-order { border-color: var(--p-primary-color); background: var(--p-primary-color); color: var(--p-primary-contrast-color); }
.warn { color: var(--p-orange-700); }
.cp-log li { display: grid; grid-template-columns: 9.5rem minmax(0, 1fr) auto; gap: 1rem; padding-bottom: 0.6rem; border-bottom: 1px solid var(--p-content-border-color); }
.cp-log li > div { display: grid; overflow-wrap: anywhere; }
.cp-log time { color: var(--p-text-muted-color); }
@media (max-width: 640px) { .cp-track span { font-size: 0.75rem; } .cp-signs li { grid-template-columns: 2rem minmax(0, 1fr) 3rem; } .cp-signs li > :nth-child(3) { grid-column: 2; grid-row: 2; } .cp-log li { grid-template-columns: minmax(0, 1fr); gap: 0.1rem; } }
</style>
