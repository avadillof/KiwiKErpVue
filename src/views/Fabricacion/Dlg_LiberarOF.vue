<template>
  <Dialog v-model:visible="visible" modal :header="`Liberar ${state?.orderCode ?? 'la OF'} al taller`" :style="{ width: 'min(760px, 96vw)' }" :draggable="false" class="kiwik-dialog">
    <div v-if="loading" class="lib-state" role="status"><i class="pi pi-spin pi-spinner"></i> Comprobando el material…</div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else-if="state">
      <Message :severity="verdict.severity" :closable="false" class="lib-verdict" :icon="verdict.icon">
        <strong>{{ verdict.title }}</strong>
        <span class="lib-text">{{ verdict.text }}</span>
      </Message>

      <section v-if="holds.length" class="lib-holds" aria-label="Qué falta para poder usarlo">
        <article v-for="h in holds" :key="h.key" :class="{ bad: BAD.includes(h.reason) }">
          <i :class="h.reason === 'TO_VALIDATE' ? 'pi pi-hourglass' : BAD.includes(h.reason) ? 'pi pi-times-circle' : 'pi pi-file-excel'" aria-hidden="true"></i>
          <div>
            <strong>{{ HOLD_LABEL[h.reason] }}<template v-if="h.type">: {{ h.type }}</template></strong>
            <span><b>{{ h.code }}</b>, {{ q(h.quantity) }} {{ n(h.quantity) === 1 ? "retenida" : "retenidas" }}<template v-if="h.document">. Llegó con {{ h.document }}<template v-if="h.lot">, lote {{ h.lot }}</template></template></span>
            <small v-if="h.supplier">{{ h.reason === "MISSING" ? "Lo tiene que mandar" : "Proveedor:" }} {{ h.supplier }}</small><small v-if="h.text">{{ h.text }}</small>
          </div>
          <Button v-if="action(h)" :label="action(h)!.label" :icon="action(h)!.icon" size="small" :loading="opening === h.key" @click="action(h)!.run()" />
          <small v-else class="lib-who">{{ h.reason === "MISSING" ? "Lo registra quien lleva los certificados" : "Lo resuelve Calidad" }}</small>
        </article>
      </section>

      <DataTable :value="rows" size="small" stripedRows class="lib-table" dataKey="productId" aria-label="Material de la OF">
        <Column field="code" header="Componente" style="min-width: 10rem"><template #body="{ data }"><strong>{{ data.code }}</strong><small v-if="branchText(data.branches)" class="lib-branches">{{ branchText(data.branches) }}</small></template></Column>
        <Column header="Necesario" class="num"><template #body="{ data }">{{ q(data.needed) }}</template></Column>
        <Column header="Reservado" class="num"><template #body="{ data }">{{ q(data.reserved) }}</template></Column>
        <Column header="Libre ahora" class="num"><template #body="{ data }">{{ q(data.free) }}</template></Column>
        <Column header="Ya pedido" class="num"><template #body="{ data }">{{ n(data.onOrder) > 0 ? q(data.onOrder) : "–" }}</template></Column>
        <Column header="Falta" class="num"><template #body="{ data }"><span :class="{ 'lib-miss': n(data.missing) > 0 }">{{ q(data.missing) }}</span></template></Column>
        <Column header="Estado" style="width: 13rem">
          <template #body="{ data }">
            <Tag :value="data.label" :severity="data.severity" :icon="data.icon" />
            <small v-if="n(data.unidentified) > 0 && n(data.unidentified) < n(data.missing)" class="lib-curing">{{ q(data.unidentified) }} en Almacén · {{ identificationLabel(data.identification).toLowerCase() }}</small>
            <small v-if="data.curing" class="lib-curing"><i class="pi pi-hourglass" aria-hidden="true"></i> {{ data.curing }}</small>
            <small v-if="data.certificate && !data.certificateHolds?.length" class="lib-curing"><i class="pi pi-lock" aria-hidden="true"></i> {{ data.certificate }}</small>
          </template>
        </Column>
      </DataTable>

      <small v-if="missingCount" class="lib-hint"><i class="pi pi-info-circle" aria-hidden="true"></i> Solo cuenta el material físico que hay en stock y libre. Una compra pedida y sin recibir o una OF hija sin terminar no cuentan todavía; «Ya pedido» es solo informativo. Lo que «Se fabrica» espera a su OF hija y no se compra; para lo que «Falta», mira «Cuándo pedir».</small>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" :disabled="!!acting" @click="visible = false" />
          <Button v-if="state && !state.released && state.canReserve && !state.canRelease && !allReserved(state)" label="Reservar lo disponible" icon="pi pi-lock" severity="secondary" outlined :loading="acting === 'reserve'" :disabled="!!acting" @click="run('reserve')" />
          <Button v-if="state && state.canRelease && (!state.released || !!state.startBlock)" :label="state.released ? 'Reponer reservas' : allReserved(state) ? 'Liberar' : 'Reservar y liberar'" icon="pi pi-send" :loading="acting === 'release'" :disabled="!!acting" @click="run('release')" />
        </div>
      </div>
    </template>
  </Dialog>
  <DlgRegistrar ref="registering" @saved="registered" />
  <DlgFicha ref="ficha" :canRegister="canRegister" :canValidate="canValidate" @changed="load(true)" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { formatQuantity, ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import type { CertificateHold, ReleaseState } from "@/services/Fabricacion/releaseStage";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { recordsApi, type CertificateDetail } from "@/services/Calidad/certificateRecordsApi";
import { qualityChanged, useQualityLive } from "@/services/Calidad/qualityLive";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgFicha from "@/views/Calidad/Dlg_FichaCertificado.vue";
import DlgRegistrar from "@/views/Calidad/Dlg_RegistrarCertificado.vue";
import { branchText } from "@/services/Fabricacion/bomBranches";
import { allReserved, releaseVerdict, componentRows, holdRows, HOLD_LABEL, identificationLabel, type HoldRow } from "@/services/Fabricacion/releaseDialog";

const props = defineProps<{ modelValue: boolean; orderId: number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void; (e: "done", orderId: number): void }>();
const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });

const state = ref<ReleaseState | null>(null);
const loading = ref(false);
const error = ref("");
const acting = ref<"" | "reserve" | "release">("");

const n = (v: string | number | null | undefined) => Number(v) || 0;
const q = (v: string | number | null | undefined) => formatQuantity(v);
const rows = computed(() => (state.value ? componentRows(state.value.components) : []));
const missingCount = computed(() => rows.value.filter((r) => n(r.missing) > 0).length);
const holds = computed(() => holdRows(state.value?.components ?? []));
const BAD: CertificateHold["reason"][] = ["REVOKED", "REJECTED", "NONCONFORMING"];

// Lo que falta se resuelve desde aquí, con los mismos formularios y permisos de Calidad.
const security = useSecurityStore();
const canSee = computed(() => security.hasPermission(PERM.CERTIFICATES_VIEW));
const canRegister = computed(() => security.hasPermission(PERM.CERTIFICATES_REGISTER));
const canValidate = computed(() => security.hasPermission(PERM.CERTIFICATES_VALIDATE));
const registering = ref<InstanceType<typeof DlgRegistrar>>();
const ficha = ref<InstanceType<typeof DlgFicha>>();
const opening = ref("");
function action(h: HoldRow) {
  if (h.reason === "TO_VALIDATE" && h.certificateId && canSee.value) return { label: canValidate.value ? "Revisar y validar" : "Ver certificado", icon: "pi pi-verified", run: () => void ficha.value?.show(h.certificateId!) };
  if (h.needId && canRegister.value && ["MISSING", "REVOKED", "REJECTED"].includes(h.reason)) return { label: h.reason === "MISSING" ? "Registrar certificado" : "Registrar el que lo sustituye", icon: "pi pi-file-plus", run: () => void register(h) };
  return null;
}
/** Abre el formulario con el pedido, el proveedor y la entrada ya elegidos. */
async function register(h: HoldRow) {
  opening.value = h.key;
  try {
    const all = await recordsApi.receptions({ needId: h.needId });
    const r = all.find((x) => x.delivery === h.document && (x.lotCode ?? null) === (h.lot ?? null)) ?? all[0];
    if (!r) { await load(); return; } // ya se ha resuelto mientras tanto
    await registering.value?.open({ typeId: r.typeId, typeName: r.typeName, supplierId: r.supplierId, supplier: r.supplier, scope: r.scope, needId: r.needId, group: r.key, replaces: h.reason !== "MISSING" });
  } catch (e) {
    toast.add({ severity: "error", summary: "No se ha podido abrir", detail: certificateMessage(e), life: 7000 });
  } finally {
    opening.value = "";
  }
}
function registered(c: CertificateDetail) {
  toast.add({ severity: "success", summary: "Certificado registrado", detail: "Queda por validar: hasta entonces el material sigue retenido.", life: 6000 });
  if (canValidate.value) void ficha.value?.show(c.id);
}
// Si aquí mismo o en otra pantalla se registra o valida un certificado, se ve al momento.
useQualityLive(() => { if (visible.value && !acting.value) void load(true); });
const verdict = computed(() => releaseVerdict(state.value));

/** En silencio no se borra lo que se está viendo: solo se cambia cuando llega lo nuevo. */
async function load(silent = false) {
  const id = props.orderId;
  if (!id) return;
  loading.value = !silent;
  error.value = "";
  if (!silent) state.value = null;
  try {
    const fresh = await ordGet<ReleaseState>(`/WebGetManufacturingOrderRelease/${id}`);
    if (props.orderId === id) state.value = fresh;
  } catch (e) {
    if (!silent) error.value = ordMessage(e, "No se pudo consultar el material de la OF.");
  } finally {
    loading.value = false;
  }
}
watch(() => [props.modelValue, props.orderId] as const, ([open]) => { if (open) void load(); }, { immediate: true });

/** El Back decide: si no alcanza el material devuelve lo que falta y no cambia nada. Al terminar bien se cierra el diálogo. */
async function run(kind: "reserve" | "release") {
  const id = props.orderId;
  if (!id || acting.value) return;
  acting.value = kind;
  try {
    const result = await ordPost<ReleaseState & { message?: string }>(`/${kind === "reserve" ? "WebReserveManufacturingOrder" : "WebReleaseManufacturingOrder"}/${id}`);
    toast.add({ severity: "success", summary: kind === "reserve" ? "Material reservado" : "OF liberada", detail: result.message, life: 5000 });
    emit("done", id);
    visible.value = false;
    qualityChanged();
  } catch (e) {
    toast.add({ severity: "warn", summary: kind === "reserve" ? "No se pudo reservar" : "No se puede liberar", detail: ordMessage(e), life: 15000 });
    await load();
  } finally {
    acting.value = "";
  }
}
</script>

<style scoped>
.lib-branches { display: block; white-space: pre-line; margin-top: 0.2rem; color: var(--p-text-muted-color, #64748b); }
.lib-curing { display: block; margin-top: 0.25rem; color: #764300; }
.lib-holds { display: grid; gap: 0.6rem; margin-bottom: 1rem; }
.lib-holds article { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 0.9rem; padding: 0.8rem 1rem; border: 1px solid var(--p-orange-200); border-left: 4px solid var(--p-orange-500); border-radius: 10px; background: var(--p-orange-50); }
.lib-holds article > i { color: var(--p-orange-600); font-size: 1.6rem; }
.lib-holds article.bad { border-color: var(--p-red-200); border-left-color: var(--p-red-600); background: var(--p-red-50); }
.lib-holds article.bad > i { color: var(--p-red-600); }
.lib-holds article > div { display: grid; flex: 1 1 16rem; min-width: 0; overflow-wrap: anywhere; }
.lib-holds strong { font-size: 1.05rem; }
.lib-holds small { color: #5a6a7e; }
.lib-state { display: flex; align-items: center; gap: 0.6rem; padding: 1rem 0; color: #5a6a7e; }
.lib-verdict { margin-bottom: 0.9rem; }
.lib-verdict strong { display: block; }
.lib-text { display: block; margin-top: 0.15rem; font-size: 0.9rem; }
.lib-table :deep(.num) { text-align: right; white-space: nowrap; }
.lib-table :deep(th.num .p-datatable-column-header-content) { justify-content: flex-end; }
.lib-miss { color: #b3541c; font-weight: 700; }
.lib-hint { display: block; margin-top: 0.7rem; color: #5a6a7e; line-height: 1.4; }
</style>
