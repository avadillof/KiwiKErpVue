<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" header="Registrar certificado recibido" :style="{ width: 'min(860px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="cr-form" class="cr" novalidate @submit.prevent="save">
      <p class="cr-for"><b>{{ start?.typeName }}</b><span v-if="start?.supplier">{{ start.supplier }}</span></p>
      <Message v-if="instructions" severity="secondary" :closable="false" icon="pi pi-list-check">{{ instructions }}</Message>

      <div class="cr-drop" :class="{ over, invalid: tried && !file }" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="drop">
        <ImgEvidencia v-if="file && isPhoto(file.type)" :file="file" alt="Documento original" size="small" /><i v-else :class="file ? 'pi pi-file' : 'pi pi-upload'" aria-hidden="true"></i>
        <span><b>{{ file && !isPhoto(file.type) ? file.name : "Documento original *" }}</b><small>{{ file ? weight(file.size) : "PDF, JPG o PNG, hasta 15 MB. Arrástralo aquí o elígelo." }}</small></span>
        <Button type="button" :label="file ? 'Cambiar' : 'Elegir archivo'" size="small" outlined @click="picker?.click()" />
        <input ref="picker" type="file" accept="application/pdf,image/png,image/jpeg" hidden @change="pick" />
      </div>
      <div class="cr-grid">
        <FloatLabel variant="on"><InputText id="cr-ref" v-model="reference" maxlength="100" fluid /><label for="cr-ref">Número del certificado</label></FloatLabel>
        <FloatLabel variant="on"><DatePicker v-model="issuedOn" inputId="cr-date" dateFormat="dd/mm/yy" :maxDate="now" showIcon fluid /><label for="cr-date">Fecha</label></FloatLabel>
        <FloatLabel variant="on"><DatePicker v-model="validUntil" inputId="cr-until" dateFormat="dd/mm/yy" showIcon showClear fluid /><label for="cr-until">Caduca (si caduca)</label></FloatLabel>
        <FloatLabel variant="on"><InputText id="cr-issuer" v-model="issuer" maxlength="200" fluid /><label for="cr-issuer">Laboratorio o entidad que lo firma</label></FloatLabel>
      </div>

      <section class="cr-cover">
        <h3>Qué ampara</h3>
        <p>Un mismo documento puede cubrir varias recepciones, lotes, series y pedidos. Marca solo lo que figura en él.</p>
        <Skeleton v-if="loading" height="6rem" />
        <Message v-else-if="failed" severity="error" :closable="false">{{ failed }}</Message>
        <template v-else>
        <label v-if="byProduct" class="cr-all"><Checkbox modelValue binary disabled /><span><b>{{ products.join(", ") }}</b><small>Este tipo de certificado ampara el artículo entero, también lo que se reciba después.</small></span></label>
          <template v-if="received.length">
            <h4>{{ byProduct ? "Certificados rechazados que sustituye" : "Material ya recibido" }}</h4>
            <Message v-if="mixed" severity="info" :closable="false" icon="pi pi-info-circle">Hay cantidades pendientes y otras con el certificado rechazado. Indica cuánto cubre este documento de cada una: lo que no marques seguirá retenido.</Message>
            <ul>
              <li v-for="r in received" :key="r.key">
                <Checkbox v-model="r.on" binary :inputId="`cr-${r.key}`" />
                <label :for="`cr-${r.key}`"><b>{{ r.group.productCode }}</b><template v-if="r.group.lotCode"> lote {{ r.group.lotCode }}</template><small>{{ r.group.delivery }}, {{ r.group.document }}</small><small v-if="r.old" class="cr-old">Sustituye a {{ certificateName(r.old) }}, {{ r.old.revoked ? "revocado" : "rechazado" }}{{ r.old.why ? `: ${r.old.why}` : "" }}</small><small v-else-if="r.beside" class="cr-new">Pendiente, sin certificado</small></label>
                <MultiSelect v-if="r.group.serials" v-model="r.serials" :options="r.open" optionLabel="serialCode" optionValue="batchNeedId" filter :maxSelectedLabels="2" selectedItemsLabel="{0} series" placeholder="Elige las series" :aria-label="`Series de ${r.group.delivery}`" :disabled="!r.on" :invalid="tried && r.on && !r.serials.length" />
                <InputGroup v-else><InputNumber v-model="r.quantity" :min="0" :max="r.max" :maxFractionDigits="6" locale="es-ES" :disabled="!r.on" :invalid="tried && r.on && !r.quantity" :aria-label="`Cantidad de ${r.group.productCode} de ${r.group.delivery}`" /><InputGroupAddon>de {{ amount(r.max) }}</InputGroupAddon></InputGroup>
              </li>
            </ul>
          </template>
          <div v-if="replacing.length" class="cr-why">
            <FloatLabel variant="on"><InputText id="cr-why" v-model="why" maxlength="500" fluid :invalid="tried && !why.trim()" /><label for="cr-why">Motivo de la sustitución *</label></FloatLabel>
            <label v-if="doubtful" for="cr-ok" :class="{ invalid: tried && !conforming }"><Checkbox v-model="conforming" inputId="cr-ok" binary :invalid="tried && !conforming" /><span>Confirmo que el material cumple y que solo fallaba el documento. *</span></label>
            <small>Registrar no libera nada. Al validarlo se liberan solo las cantidades marcadas, y el certificado anterior queda en el historial.</small>
            <small v-if="gone">De ese material ya han salido {{ amount(gone) }}: el certificado nuevo también tiene que cubrirlas.</small>
          </div>
          <template v-if="expected.length && !byProduct">
            <h4>Todavía no ha llegado</h4>
            <ul>
              <li v-for="e in expected" :key="e.need.id" class="wide">
                <Checkbox v-model="e.on" binary :inputId="`ce-${e.need.id}`" />
                <label :for="`ce-${e.need.id}`"><b>{{ e.need.productCode }}</b><small>{{ e.need.document }}. Se aplicará al recibirlo.</small></label>
                <div class="cr-expect">
                  <InputNumber v-if="!e.serials.length" v-model="e.quantity" :min="0" :maxFractionDigits="6" locale="es-ES" :disabled="!e.on" :invalid="tried && e.on && !e.quantity" placeholder="Cantidad" :aria-label="`Cantidad de ${e.need.productCode} de ${e.need.document}`" />
                  <InputText v-if="e.need.lots" v-model="e.lot" maxlength="100" placeholder="Lote" :disabled="!e.on" :aria-label="`Lote de ${e.need.document}`" />
                  <AutoComplete v-if="e.need.serials" v-model="e.serials" multiple :typeahead="false" placeholder="Series (Intro tras cada una)" :disabled="!e.on" :aria-label="`Series de ${e.need.document}`" />
                </div>
              </li>
            </ul>
          </template>
          <Button v-if="hidden" type="button" :label="hidden === 1 ? 'Añadir otra línea de este proveedor' : `Añadir otras ${hidden} líneas de este proveedor`" icon="pi pi-plus" size="small" text class="cr-more" @click="everything = true" />
          <Message v-if="!byProduct && !received.length && !expected.length" severity="info" :closable="false">No queda nada sin certificado de este tipo.</Message>
        </template>
      </section>
      <FloatLabel variant="on"><Textarea id="cr-notes" v-model="notes" rows="2" autoResize fluid maxlength="1000" /><label for="cr-notes">Notas</label></FloatLabel>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Registrar" icon="pi pi-check" type="submit" form="cr-form" :loading="saving" :disabled="loading" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import AutoComplete from "primevue/autocomplete";
import ImgEvidencia from "./Img_Evidencia.vue";
import { isPhoto } from "@/services/Calidad/openEvidence";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputGroup from "primevue/inputgroup";
import InputGroupAddon from "primevue/inputgroupaddon";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Skeleton from "primevue/skeleton";
import Textarea from "primevue/textarea";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { amount, certificateName, MAX_FILE, recordsApi, type Assignment, type CertificateDetail, type Need, type Reception, type Replaceable } from "@/services/Calidad/certificateRecordsApi";

/** Registra el documento que ha llegado y dice qué ampara. Registrar no libera nada: eso lo hace validar. */
type Start = Pick<Need, "typeId" | "typeName" | "supplierId" | "supplier" | "scope"> & { needId: number; /** Entrada y parte de la que se viene, si se ha elegido una. */ group?: string; replaces?: boolean };
type Part = { batchNeedId: number; serialCode: string | null; quantity: number; linkId?: number; used: number };
type Got = { key: string; needId: number; group: Reception; old: Replaceable | null; doubtful: boolean; beside: boolean; open: Part[]; max: number; on: boolean; quantity: number | null; serials: number[] };
type Coming = { need: Need; on: boolean; quantity: number | null; lot: string; serials: string[] };
const emit = defineEmits<{ saved: [detail: CertificateDetail] }>();
const visible = ref(false);
const start = ref<Start>();
const now = new Date();
const file = ref<File | null>(null);
const picker = ref<HTMLInputElement>();
const over = ref(false);
const reference = ref("");
const issuer = ref("");
const notes = ref("");
const issuedOn = ref<Date | null>(null);
const validUntil = ref<Date | null>(null);
const allReceived = ref<Got[]>([]);
const allExpected = ref<Coming[]>([]);
const everything = ref(false);
const loading = ref(false);
const failed = ref("");
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const why = ref("");
const conforming = ref(false);
const shown = (needId: number) => everything.value || needId === start.value?.needId;
const received = computed(() => allReceived.value.filter((r) => shown(r.needId)));
const expected = computed(() => allExpected.value.filter((e) => shown(e.need.id)));
const hidden = computed(() => allReceived.value.length + allExpected.value.length - received.value.length - expected.value.length);
const replacing = computed(() => received.value.filter((r) => r.on && r.old));
const doubtful = computed(() => replacing.value.some((r) => r.doubtful));
const mixed = computed(() => received.value.some((r) => r.beside));
const gone = computed(() => replacing.value.filter((r) => !r.group.serials).reduce((n, r) => n + r.open.reduce((s, i) => s + i.used, 0), 0));
const byProduct = computed(() => start.value?.scope === "PRODUCT");
const needs = ref<Need[]>([]);
const own = computed(() => needs.value.find((n) => n.id === start.value?.needId));
const products = computed(() => (own.value ? [own.value.productCode] : []));
const instructions = computed(() => own.value?.instructions);
let turn = 0;
async function open(from: Start) {
  const mine = ++turn;
  start.value = from;
  file.value = null;
  reference.value = issuer.value = notes.value = why.value = error.value = failed.value = "";
  issuedOn.value = validUntil.value = null;
  tried.value = everything.value = conforming.value = false;
  allReceived.value = [];
  allExpected.value = [];
  visible.value = true;
  loading.value = true;
  try {
    const [list, groups] = await Promise.all([recordsApi.needs(), recordsApi.receptions({ typeId: from.typeId })]);
    if (mine !== turn) return;
    const same = (supplierId: number | null) => supplierId === from.supplierId;
    needs.value = list.filter((n) => n.typeId === from.typeId && same(n.supplierId) && n.state !== "CANCELLED");
    // Una fila por lo pendiente y otra por cada certificado rechazado que se puede sustituir: nunca se mezclan.
    allReceived.value = groups.filter((g) => same(g.supplierId)).flatMap((group) => {
      const fresh: Part[] = from.scope === "PRODUCT" ? [] : group.items.filter((i) => Number(i.open) > 0).map((i) => ({ batchNeedId: i.batchNeedId, serialCode: i.serialCode, quantity: Number(i.open), used: 0 }));
      const olds = new Map<string, { old: Replaceable; doubtful: boolean; open: Part[] }>();
      for (const i of group.items) for (const o of i.replaceable) {
        const key = `${o.certificateId}|${o.revoked}`, row = olds.get(key) ?? { old: o, doubtful: false, open: [] };
        row.doubtful ||= !o.classified;
        row.open.push({ batchNeedId: i.batchNeedId, serialCode: i.serialCode, quantity: Number(o.quantity), linkId: o.linkId, used: Number(i.quantity) - Number(i.left) });
        olds.set(key, row);
      }
      const both = fresh.length > 0 && olds.size > 0;
      const row = (key: string, open: Part[], old: Replaceable | null, doubtful: boolean): Got => {
        const max = Number(open.reduce((n, i) => n + i.quantity, 0).toFixed(6));
        return { key: `${group.key}|${key}`, needId: group.needId, group, old, doubtful, beside: both, open, max, on: false, quantity: max, serials: [] };
      };
      return [...(fresh.length ? [row("new", fresh, null, false)] : []), ...[...olds].map(([key, o]) => row(key, o.open, o.old, o.doubtful))];
    });
    // Se marca solo lo que no admite duda: la parte de la que se viene o, si no hay nada rechazado, lo pendiente de este pedido.
    const mineRows = allReceived.value.filter((r) => r.needId === from.needId);
    const chosen = from.group ? mineRows.filter((r) => r.group.key === from.group && !!r.old === !!from.replaces) : [];
    if (from.group ? chosen.length === 1 : mineRows.length === 1) { const [r] = from.group ? chosen : mineRows; r.on = true; if (r.group.serials && r.open.length === 1) r.serials = [r.open[0].batchNeedId]; }
    else if (!from.group && !mineRows.some((r) => r.old)) for (const r of mineRows) r.on = !r.group.lotCode && !r.group.serials;
    // Lo que falta por llegar de cada línea, sin lo que ya declaran otros certificados.
    allExpected.value = needs.value.filter((n) => n.quantity == null || Number(n.quantity) > Math.max(Number(n.received), Number(n.validated))).map((need) => ({
      need, on: need.id === from.needId && !allReceived.value.some((r) => r.needId === need.id) && !need.lots && !need.serials, quantity: need.quantity == null ? null : Number(need.quantity) - Math.max(Number(need.received), Number(need.validated)), lot: "", serials: [],
    }));
  } catch (e) {
    failed.value = certificateMessage(e);
  } finally {
    loading.value = false;
  }
}
function take(f?: File | null) {
  if (!f) return;
  if (!/^(application\/pdf|image\/(png|jpeg))$/.test(f.type)) { error.value = "El documento tiene que ser un PDF, un JPG o un PNG."; return; }
  if (f.size > MAX_FILE) { error.value = "El documento supera los 15 MB."; return; }
  error.value = "";
  file.value = f;
}
function pick(e: Event) { const input = e.target as HTMLInputElement; take(input.files?.[0]); input.value = ""; }
function drop(e: DragEvent) { over.value = false; take(e.dataTransfer?.files?.[0]); }
const weight = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB`);
const iso = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null);
/** Reparte una cantidad entre las entradas de un mismo albarán y lote. */
function parts(r: Got): Assignment[] {
  const extra = (i: Part) => (i.linkId ? { replacesLinkId: i.linkId, reason: why.value.trim(), conforming: conforming.value } : {});
  if (r.group.serials) return r.open.filter((i) => r.serials.includes(i.batchNeedId)).map((i) => ({ batchNeedId: i.batchNeedId, quantity: 1, ...extra(i) }));
  const out: Assignment[] = [];
  let left = r.quantity ?? 0;
  for (const i of r.open) { const q = Math.min(left, i.quantity); if (q > 0) out.push({ batchNeedId: i.batchNeedId, quantity: Number(q.toFixed(6)), ...extra(i) }); left = Number((left - q).toFixed(6)); }
  return out;
}
async function save() {
  tried.value = true;
  if (!file.value) { error.value = "Adjunta el documento original."; return; }
  const got = received.value.filter((r) => r.on), coming = expected.value.filter((e) => e.on);
  if (!byProduct.value && !got.length && !coming.length) { error.value = "Marca qué material ampara el certificado."; return; }
  if (got.some((r) => (r.group.serials ? !r.serials.length : !r.quantity)) || coming.some((e) => !e.serials.length && !e.quantity)) { error.value = "Completa las cantidades o las series marcadas."; return; }
  if (replacing.value.length && !why.value.trim()) { error.value = "Indica el motivo de la sustitución."; return; }
  if (doubtful.value && !conforming.value) { error.value = "Confirma que el material cumple. Si no cumple, otro certificado no lo resuelve."; return; }
  saving.value = true;
  error.value = "";
  try {
    const detail = await recordsApi.register({
      typeId: start.value!.typeId, reference: reference.value.trim() || null, issuedOn: iso(issuedOn.value), validUntil: iso(validUntil.value), supplierId: start.value!.supplierId, issuer: issuer.value.trim() || null, notes: notes.value.trim() || null,
      received: got.flatMap(parts), productIds: byProduct.value && own.value ? [own.value.productId] : [],
      expected: byProduct.value ? [] : coming.map((e) => ({ needId: e.need.id, lotCode: e.lot.trim() || null, ...(e.serials.length ? { serialCodes: e.serials } : { quantity: e.quantity! }) })),
    }, file.value);
    visible.value = false;
    emit("saved", detail);
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    saving.value = false;
  }
}
defineExpose({ open });
</script>

<style scoped>
.cr { display: grid; gap: 1.1rem; }
.cr-for { display: flex; flex-wrap: wrap; gap: 0.2rem 0.75rem; margin: 0; font-size: 1.05rem; }
.cr small, .cr-for span, .cr-cover p { color: var(--p-text-muted-color); }
.cr-drop { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0.9rem; padding: 0.9rem 1rem; border: 1px dashed var(--p-primary-400); border-radius: 10px; background: var(--p-primary-50); }
.cr-drop.over { border-style: solid; background: var(--p-primary-100); }
.cr-drop.invalid { border-color: var(--p-red-400); }
.cr-drop > i { color: var(--p-primary-700); font-size: 1.4rem; }
.cr-drop span { display: grid; overflow-wrap: anywhere; }
.cr-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.cr-cover { display: grid; gap: 0.6rem; }
.cr-cover h3, .cr-cover h4, .cr-cover p { margin: 0; }
.cr-cover h3 { font-size: 1rem; }
.cr-cover h4 { margin-top: 0.35rem; font-size: 0.9rem; }
.cr-cover ul { display: grid; margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.cr-cover li { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(12rem, 16rem); align-items: center; gap: 0.8rem; padding: 0.75rem 1rem; }
.cr-cover li.wide { grid-template-columns: auto minmax(0, 1fr) minmax(14rem, 24rem); }
.cr-cover li + li { border-top: 1px solid var(--p-content-border-color); }
.cr-cover label { overflow-wrap: anywhere; cursor: pointer; }
.cr-cover label small { display: block; }
.cr-cover li :deep(.p-inputnumber), .cr-cover li :deep(.p-inputnumber-input), .cr-cover li :deep(.p-multiselect), .cr-cover li :deep(.p-autocomplete), .cr-cover li :deep(.p-autocomplete-input-multiple) { width: 100%; min-width: 0; }
.cr-cover li :deep(.p-inputgroupaddon) { white-space: nowrap; }
.cr-cover .cr-old { color: var(--p-red-700); }
.cr-cover .cr-new { color: var(--p-orange-700); }
.cr-why { display: grid; gap: 0.7rem; padding: 0.9rem 1rem; border-radius: 10px; background: var(--p-surface-50); }
.cr-why > label { display: flex; align-items: flex-start; gap: 0.6rem; }
.cr-why > label.invalid { color: var(--p-red-700); }
.cr-expect { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.cr-expect > * { flex: 1 1 8rem; min-width: 0; }
.cr-all { display: flex; align-items: flex-start; gap: 0.75rem; padding: 0.85rem 1rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.cr-all span { display: grid; }
.cr-more { justify-self: start; }
@media (max-width: 640px) {
  .cr-grid { grid-template-columns: minmax(0, 1fr); }
  .cr-drop { grid-template-columns: auto minmax(0, 1fr); }
  .cr-drop > :last-of-type { grid-column: 1 / -1; }
  .cr-cover li, .cr-cover li.wide { grid-template-columns: auto minmax(0, 1fr); }
  .cr-cover li > :nth-child(3) { grid-column: 1 / -1; }
}
</style>
