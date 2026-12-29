<template>
  <main class="ins">
    <header class="ins-head">
      <span class="ins-icon"><i class="pi pi-verified" aria-hidden="true"></i></span>
      <div><h1>Inspecciones</h1><p>Elige lo que recoge tu acta y envíanosla. La revisamos y te avisamos aquí.</p></div>
      <Button icon="pi pi-refresh" severity="secondary" outlined rounded aria-label="Actualizar" :loading="loading" @click="load" />
    </header>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Message v-if="data?.readOnly" severity="info" :closable="false" icon="pi pi-eye">Ves el Portal como administrador. Solo el inspector puede enviar o retirar sus actas.</Message>
    <section class="ins-panel">
      <div class="ins-bar"><SelectButton v-model="view" :options="VIEWS" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Qué ver" /><Button v-if="view === 'pending' && !data?.readOnly && pending.some(canSend)" :label="chosen.length > 1 ? `Preparar acta de ${chosen.length} inspecciones` : 'Preparar acta'" icon="pi pi-file-edit" :disabled="!chosen.length" @click="sending?.open(picked)" /></div>
      <div v-if="loading && !data" class="ins-list"><Skeleton v-for="n in 3" :key="n" height="5rem" /></div>
      <template v-else-if="view === 'pending'">
        <div v-if="!pending.length" class="ins-empty"><i class="pi pi-check-circle" aria-hidden="true"></i><b>No tienes nada pendiente</b><p>Cuando te convoquemos a una inspección, aparecerá aquí.</p></div>
        <ul v-else class="ins-list">
          <li v-for="i in pending" :key="i.id" class="ins-item" :class="{ on: chosen.includes(i.id), waiting: isWaiting(i) }"><label :for="`pi-${i.id}`">
            <Checkbox v-model="chosen" :inputId="`pi-${i.id}`" :value="i.id" :disabled="data?.readOnly || isWaiting(i)" />
            <span class="ins-main"><b>{{ i.name }}</b><span>{{ i.order }}, {{ i.productCode }} {{ i.product }}</span><small>{{ units(i) }}</small><small v-if="isWaiting(i)" class="ins-wait"><i class="pi pi-clock" aria-hidden="true"></i>Podrás enviar el acta cuando la empresa identifique las unidades.</small></span>
            <span class="ins-side"><Tag :value="due(i).label" :severity="due(i).severity" /><small><b>{{ isWaiting(i) ? "Convocada" : i.doneOn ? `Ensayo hecho el ${day(i.doneOn)}` : "Pendiente de acta" }}</b></small><small>{{ PORTAL_PLACE[i.place ?? ""] ?? "" }}</small><small v-if="i.reference">Pedido {{ i.reference }}</small></span>
          </label></li>
        </ul>
      </template>
      <template v-else>
        <div v-if="!data?.submissions.length" class="ins-empty"><i class="pi pi-send" aria-hidden="true"></i><b>Todavía no has enviado ninguna acta</b><p>Las que envíes quedarán aquí, con su situación.</p></div>
        <ul v-else class="ins-list">
          <li v-for="s in data.submissions" :key="s.id" class="ins-item ins-sent">
            <span class="ins-main"><b>Acta {{ s.reference }}</b><span v-for="(l, n) in s.lines" :key="n"><i :class="l.conforming ? 'pi pi-check good' : 'pi pi-times bad'" :aria-label="l.conforming ? 'Conforme' : 'No conforme'"></i> {{ l.name }}, {{ l.order }}<small v-if="l.units.length" class="ins-units">{{ l.units.join(", ") }}</small></span><small>Enviada el {{ stamp(s.sentAt) }}. Ensayos del {{ day(s.testedOn) }}.</small>
              <Message v-if="s.status === 'RETURNED'" severity="warn" :closable="false" class="ins-why"><b>Qué hay que cambiar:</b> {{ s.reason }}</Message>
              <Message v-else-if="s.status === 'REJECTED'" severity="error" :closable="false" class="ins-why">{{ s.reason }} Sus ensayos vuelven a estar pendientes.</Message>
              <small v-else-if="isChecking(s)" class="ins-wait"><i class="pi pi-hourglass" aria-hidden="true"></i>Estamos comprobando el archivo. Cuando termine, la empresa podrá revisarla.</small></span>
            <span class="ins-side"><Tag :value="submissionLook(s).label" :severity="submissionLook(s).severity" /><span class="ins-do"><Button v-if="s.status !== 'REJECTED' && !isChecking(s)" icon="pi pi-download" label="Descargar" text size="small" :aria-label="`Descargar el acta ${s.reference}`" @click="see(s)" /><Button v-if="s.status === 'SENT' && !data.readOnly" label="Retirar" text size="small" severity="danger" :loading="busy === s.id" @click="withdraw(s)" /></span></span>
          </li>
        </ul>
      </template>
    </section>
    <DlgEnviar ref="sending" :inspector="contactName" @sent="sent" @expired="emit('expired')" />
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { canSend, isChecking, isPending, isWaiting, PORTAL_PLACE, PortalError, portalInspectionsApi, submissionLook, type PortalInspection, type PortalInspections, type Submission } from "@/services/Portal/portalInspections";
import { saveOriginal } from "@/services/Calidad/openEvidence";
import DlgEnviar from "./Dlg_EnviarActa.vue";

/** Lo que un inspector externo tiene pendiente y las actas que ha enviado. Solo ve lo suyo. */
const props = defineProps<{ contactName: string }>();
const emit = defineEmits<{ expired: [] }>();
const toast = useToast();
const confirm = useConfirm();
const data = ref<PortalInspections>();
const loading = ref(false);
const error = ref("");
const busy = ref(0);
const view = ref<"pending" | "sent">("pending");
const chosen = ref<number[]>([]);
const sending = ref<InstanceType<typeof DlgEnviar>>();
const pending = computed(() => data.value?.inspections.filter(isPending) ?? []);
const picked = computed(() => pending.value.filter((i) => chosen.value.includes(i.id)));
const VIEWS = computed(() => [{ value: "pending", label: `Pendientes (${pending.value.length})` }, { value: "sent", label: `Mis actas (${data.value?.submissions.length ?? 0})` }]);
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("es-ES");
const stamp = (iso: string) => new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
function units(i: PortalInspection) {
  if (isWaiting(i)) return i.perUnit ? `${i.waiting} ${i.waiting === 1 ? "unidad" : "unidades"} sin identificar todavía` : `Una muestra de ${i.sampleSize}, con las unidades sin identificar todavía`;
  if (!i.perUnit) return i.sampleSize ? `Una muestra de ${i.sampleSize}${i.sampleSize === 1 ? " unidad" : " unidades"}` : "Toda la orden";
  const left = i.units.filter((u) => u.state === "PENDING").map((u) => u.name);
  return left.length > 6 ? `${left.slice(0, 6).join(", ")} y ${left.length - 6} más` : left.join(", ");
}
function due(i: PortalInspection) {
  if (!i.expected) return { label: "Sin fecha", severity: "secondary" };
  const today = new Date(), iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return i.expected.slice(0, 10) < iso ? { label: `Era para el ${day(i.expected)}`, severity: "danger" } : { label: `Para el ${day(i.expected)}`, severity: "info" };
}
function failed(e: unknown, summary: string) {
  if (e instanceof PortalError && e.status === 401) { emit("expired"); return; }
  toast.add({ severity: "error", summary, detail: e instanceof Error ? e.message : "", life: 6000 });
}
function apply(state: PortalInspections) { data.value = { ...state, readOnly: state.readOnly ?? data.value?.readOnly }; chosen.value = chosen.value.filter((id) => pending.value.some((i) => i.id === id && canSend(i))); }
async function load() {
  loading.value = true;
  error.value = "";
  try { apply(await portalInspectionsApi.mine()); } catch (e) { if (e instanceof PortalError && e.status === 401) emit("expired"); else error.value = e instanceof Error ? e.message : "No se han podido cargar."; } finally { loading.value = false; }
}
function sent(state: PortalInspections) { chosen.value = []; apply(state); view.value = "sent"; looks = 0; toast.add({ severity: "success", summary: "Acta enviada", detail: "Comprobamos el archivo y te avisaremos aquí cuando la revisemos.", life: 5000 }); }
async function see(s: Submission) {
  try { saveOriginal(await portalInspectionsApi.file(s.id), s.fileName); } catch (e) { failed(e, "No se ha podido descargar"); }
}
function withdraw(s: Submission) {
  confirm.require({ header: "Retirar el acta", message: `La empresa dejará de ver el acta ${s.reference}. Podrás enviarla otra vez.`, icon: "pi pi-undo", rejectProps: { label: "Cancelar", severity: "secondary", text: true }, acceptProps: { label: "Retirar", severity: "danger" }, accept: async () => {
    busy.value = s.id;
    try { apply(await portalInspectionsApi.withdraw(s.id)); toast.add({ severity: "success", summary: "Acta retirada", life: 3000 }); } catch (e) { failed(e, "No se ha podido retirar"); void load(); } finally { busy.value = 0; }
  } });
}
/** Mientras se comprueba un archivo, se actualiza sola durante cinco minutos; después, con el botón. */
let looks = 0;
const timer = window.setInterval(async () => {
  if (looks >= 30 || document.hidden || loading.value || busy.value || !data.value?.submissions.some(isChecking)) return;
  looks++;
  try { apply(await portalInspectionsApi.mine()); } catch (e) { looks = 30; if (e instanceof PortalError && e.status === 401) emit("expired"); }
}, 10000);
onBeforeUnmount(() => window.clearInterval(timer));
onMounted(load);
defineExpose({ reload: load });
</script>

<style scoped>
.ins { display: grid; gap: 1rem; padding: 1.4rem; }
.ins small { color: var(--p-text-muted-color); line-height: 1.45; }
.ins-head { display: flex; align-items: center; gap: 1rem; }
.ins-head > div { flex: 1; min-width: 0; }
.ins-head h1 { margin: 0; font-size: 1.45rem; }
.ins-head p { margin: 0.2rem 0 0; color: var(--p-text-muted-color); }
.ins-icon { display: grid; width: 48px; height: 48px; flex: none; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #8eaf23, #536d12); }
.ins-icon i { font-size: 1.25rem; }
.ins-panel { border: 1px solid var(--p-content-border-color); border-radius: 14px; background: #fff; }
.ins-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.8rem; padding: 0.9rem 1rem; border-bottom: 1px solid var(--p-content-border-color); }
.ins-list { display: grid; gap: 0.7rem; margin: 0; padding: 1rem; list-style: none; }
.ins-item { border: 1px solid var(--p-content-border-color); border-radius: 11px; }
.ins-item.on { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.ins-item > label, .ins-sent { display: flex; align-items: flex-start; gap: 0.9rem; padding: 0.9rem 1rem; }
.ins-item > label { cursor: pointer; }
.ins-item.waiting > label { cursor: default; }
.ins-wait { display: flex; align-items: center; gap: 0.4rem; }
.ins-main { display: grid; flex: 1; gap: 0.2rem; min-width: 0; overflow-wrap: anywhere; }
.ins-side { display: grid; flex: none; gap: 0.25rem; justify-items: end; text-align: right; }
.ins-units { display: block; padding-left: 1.4rem; }
.ins-do { display: flex; gap: 0.2rem; }
.ins-why { margin-top: 0.4rem; }
.good { color: var(--p-green-600); }
.bad { color: var(--p-red-600); }
.ins-empty { display: grid; justify-items: center; gap: 0.3rem; padding: 3rem 1rem; text-align: center; }
.ins-empty i { color: var(--p-primary-color); font-size: 2rem; }
.ins-empty p { margin: 0; color: var(--p-text-muted-color); }
@media (max-width: 620px) { .ins { padding: 0.8rem; } .ins-item > label, .ins-sent { flex-wrap: wrap; } .ins-side { flex: 1 1 100%; justify-items: start; text-align: left; } }
</style>
