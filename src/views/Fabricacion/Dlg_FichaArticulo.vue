<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="sheet ? `Ficha técnica de ${sheet.productCode}` : 'Ficha técnica'" :style="{ width: 'min(1400px, 97vw)', height: '94vh' }" :draggable="false" :closable="!busy" :closeOnEscape="!busy">
    <div v-if="picking" class="fa-pick">
      <label for="fa-article">Artículo</label>
      <ArticuloFicha v-model="article" inputId="fa-article" />
      <small v-if="!sheet">Elige el artículo del que quieres la ficha técnica.</small>
    </div>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <div v-if="loading && !sheet" class="fa"><Skeleton height="100%" /><Skeleton height="100%" /></div>
    <div v-else-if="sheet" class="fa">
      <aside class="fa-side">
        <div class="fa-id"><b>{{ sheet.productDescription }}</b><small>{{ sheet.className }} · {{ sheet.sheetCode }}</small></div>

        <Message v-if="sheet.changes.length" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">
          <b>La ficha vigente ya no coincide con el artículo</b>
          <ul class="fa-changes"><li v-for="c in sheet.changes" :key="c">{{ c }}</li></ul>
          <small>{{ sheet.draft ? `La ${rev(sheet.draft.number)} en borrador ya lleva los datos actuales.` : "Lo publicado no se toca. Crea una revisión nueva para recogerlo." }}</small>
        </Message>
        <Message v-else-if="sheet.current && !sheet.draft" severity="success" :closable="false" icon="pi pi-check-circle">La ficha vigente está al día.</Message>

        <section v-if="sheet.revisions.length">
          <h3>Revisiones</h3>
          <ol class="fa-revs">
            <li v-for="r in sheet.revisions" :key="r.id">
              <button type="button" :class="{ on: shownId === r.id }" :aria-pressed="shownId === r.id" @click="show(r)">
                <span class="fa-rev"><b>{{ rev(r.number) }}</b><Tag :value="STATUS[r.status].label" :severity="STATUS[r.status].severity" /></span>
                <span>{{ r.reason }}</span>
                <small>{{ r.publishedAt ? `Publicada el ${day(r.publishedAt)} por ${r.publishedBy}` : `Creada el ${day(r.createdAt)} por ${r.createdBy}` }}<br />Plantilla {{ r.templateCode }}<template v-if="r.status !== 'DRAFT'">, {{ rev(r.templateRevision) }}</template></small>
              </button>
            </li>
          </ol>
        </section>

        <section v-if="canEdit && !(sheet.current && !sheet.draft && !newRevision)">
          <h3>{{ sheet.draft ? "Plantilla del borrador" : sheet.current ? `Nueva ${rev(nextNumber)}` : "Crear la ficha" }}</h3>
          <Message v-if="!usable.length" severity="info" :closable="false">No hay plantillas publicadas para la clase «{{ sheet.className }}». Publica una en «Plantillas de fichas técnicas».</Message>
          <div v-else class="fa-form">
            <FloatLabel variant="on">
              <Select v-model="templateId" inputId="fa-template" :options="usable" optionLabel="name" optionValue="id" :disabled="busy" fluid @update:modelValue="sheet.draft && changeTemplate()">
                <template #option="{ option }"><div class="fa-opt"><span>{{ option.name }}</span><small>{{ option.id === sheet.ownTemplateId ? "Propia de este artículo" : option.classDefault ? `Por defecto en ${option.className}` : option.className ?? "Cualquier clase" }}</small></div></template>
              </Select>
              <label for="fa-template">Plantilla</label>
            </FloatLabel>
            <small v-if="ownUnpublished" class="fa-hint">La plantilla propia del artículo no tiene revisión vigente. Publícala o elige otra.</small>
            <label class="fa-own"><Checkbox :modelValue="!!templateId && templateId === sheet.ownTemplateId" binary :disabled="busy || !templateId" @update:modelValue="setOwn" /> Usar siempre esta plantilla en este artículo</label>
            <FloatLabel v-if="!sheet.draft && sheet.current" variant="on"><Textarea id="fa-reason" v-model="reason" rows="2" :maxlength="500" autoResize fluid /><label for="fa-reason">Motivo de la revisión</label></FloatLabel>
          </div>
        </section>
      </aside>

      <VistaPdf :blob="blob" :issues="issues" :loading="previewing" :empty="emptyText" />
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" severity="secondary" text :disabled="busy" @click="visible = false" />
          <Button v-if="shown?.hasPdf && blob" label="Descargar PDF" icon="pi pi-download" severity="secondary" outlined @click="download" />
          <template v-if="sheet?.draft">
            <Button v-if="canEdit" label="Descartar borrador" severity="danger" text :disabled="busy" @click="discard" />
            <Button v-if="canPublish" :label="`Publicar ${rev(sheet.draft.number)}`" icon="pi pi-check" :disabled="!publishable" :loading="busy" @click="publish" />
          </template>
          <template v-else-if="sheet && canEdit">
            <Button v-if="sheet.current && !newRevision" :label="`Nueva ${rev(nextNumber)}`" icon="pi pi-plus" :outlined="!sheet.changes.length" @click="newRevision = true" />
            <Button v-else label="Crear borrador" icon="pi pi-plus" :disabled="!templateId || (!!sheet.current && !reason.trim())" :loading="busy" @click="createDraft" />
          </template>
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Select from "primevue/select";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import { day, pdfBlob, rev, sheetMessage, sheetsApi, STATUS, type ProductOption, type ProductSheet, type SheetIssue, type SheetRevision } from "@/services/Fabricacion/technicalSheetsApi";
import ArticuloFicha from "./Sel_ArticuloFicha.vue";
import VistaPdf from "./Pn_VistaPdf.vue";

/** Ficha técnica de un artículo: sus revisiones, el borrador con vista previa y la publicación. Sin artículo, primero lo pide. */
const props = defineProps<{ productId: number | null }>();
const emit = defineEmits<{ changed: [] }>();
const visible = defineModel<boolean>("visible", { required: true });
const toast = useToast();
const confirm = useConfirm();
const security = useSecurityStore();
const canEdit = computed(() => security.hasPermission(PERM.TECHNICAL_SHEETS_EDIT));
const canPublish = computed(() => security.hasPermission(PERM.TECHNICAL_SHEETS_PUBLISH));

const article = ref<ProductOption | null>(null);
const picking = computed(() => !props.productId);
const sheet = ref<ProductSheet | null>(null);
const loading = ref(false);
const busy = ref(false);
const error = ref("");
const newRevision = ref(false);
const reason = ref("");
const templateId = ref<number | null>(null);
const usable = computed(() => sheet.value?.templates.filter((t) => t.published) ?? []);
const ownUnpublished = computed(() => !!sheet.value?.ownTemplateId && !usable.value.some((t) => t.id === sheet.value!.ownTemplateId));
const nextNumber = computed(() => (sheet.value?.revisions[0]?.number ?? 0) + 1);
const id = computed(() => props.productId ?? (article.value && typeof article.value === "object" ? article.value.id : null));

const shownId = ref<number | null>(null);
const shown = computed(() => sheet.value?.revisions.find((r) => r.id === shownId.value) ?? null);
const blob = ref<Blob | null>(null);
const issues = ref<SheetIssue[]>([]);
const signature = ref("");
const publishable = ref(false);
const previewing = ref(false);
const emptyText = computed(() => (shown.value ? "No se ha podido mostrar el PDF." : canEdit.value ? "Este artículo todavía no tiene ficha técnica. Elige la plantilla y crea el borrador para verla." : "Este artículo todavía no tiene ficha técnica."));

function apply(data: ProductSheet) {
  sheet.value = data;
  newRevision.value = false;
  reason.value = "";
  const wanted = data.draft?.templateId ?? data.proposedTemplateId ?? null;
  templateId.value = data.templates.some((t) => t.published && t.id === wanted) ? wanted : null;
  const first = data.draft ?? data.current ?? data.revisions[0];
  if (first) void show(first);
  else { turn++; shownId.value = null; blob.value = null; issues.value = []; publishable.value = false; previewing.value = false; }
}
watch([visible, id], async ([open, product]) => {
  if (!open) { article.value = null; return; }
  sheet.value = null;
  error.value = "";
  if (!product) return;
  loading.value = true;
  try {
    const data = await sheetsApi.product(product);
    if (product === id.value) apply(data);
  } catch (e) {
    error.value = sheetMessage(e);
  } finally {
    loading.value = false;
  }
}, { immediate: true });

let turn = 0;
async function show(r: SheetRevision) {
  const mine = ++turn, product = id.value!;
  shownId.value = r.id;
  previewing.value = true;
  publishable.value = false;
  issues.value = [];
  blob.value = null;
  error.value = "";
  try {
    if (r.status === "DRAFT") {
      const p = await sheetsApi.previewDraft(product);
      if (mine !== turn) return;
      blob.value = pdfBlob(p.pdf);
      issues.value = p.issues;
      signature.value = p.signature;
      publishable.value = p.publishable;
    } else {
      const file = await sheetsApi.pdf(r.id);
      if (mine === turn) blob.value = file;
    }
  } catch (e) {
    if (mine === turn) error.value = sheetMessage(e);
  } finally {
    if (mine === turn) previewing.value = false;
  }
}

async function run(action: () => Promise<ProductSheet>, done?: { summary: string; close?: boolean }) {
  busy.value = true;
  error.value = "";
  try {
    const data = await action();
    if (done) toast.add({ severity: "success", summary: done.summary, detail: `${data.productCode} · ${data.productDescription}`, life: 4000 });
    emit("changed");
    if (done?.close) visible.value = false;
    else apply(data);
    return true;
  } catch (e) {
    error.value = sheetMessage(e);
    return false;
  } finally {
    busy.value = false;
  }
}
const createDraft = () => run(() => sheetsApi.createDraft(id.value!, templateId.value!, reason.value.trim()));
async function changeTemplate() {
  const wanted = templateId.value;
  if (!wanted || wanted === sheet.value!.draft!.templateId) return;
  if (!(await run(() => sheetsApi.changeTemplate(id.value!, wanted, sheet.value!.draft!.version)))) templateId.value = sheet.value!.draft!.templateId;
}
async function setOwn(on: boolean) {
  const picked = templateId.value;
  busy.value = true;
  error.value = "";
  try {
    const data = await sheetsApi.assignTemplate(id.value!, on ? picked : null);
    sheet.value = data;
    emit("changed");
  } catch (e) {
    error.value = sheetMessage(e);
  } finally {
    busy.value = false;
  }
}
function publish() {
  const draft = sheet.value!.draft!, current = sheet.value!.current;
  if (shownId.value !== draft.id) { void show(draft); return; }
  confirm.require({
    header: `Publicar ${rev(draft.number)}`,
    message: `Se guarda el PDF definitivo con los datos que estás viendo y ya no se podrá modificar.${current ? ` La ${rev(current.number)} quedará obsoleta, pero podrás consultarla.` : ""}`,
    icon: "pi pi-check-circle", acceptLabel: "Publicar", rejectLabel: "Cancelar", rejectProps: { severity: "secondary", text: true },
    accept: async () => {
      if (await run(() => sheetsApi.publish(id.value!, draft.version, signature.value), { summary: `${rev(draft.number)} publicada`, close: true })) return;
      // Si algo cambió desde la vista previa, se enseña lo nuevo dejando el aviso a la vista.
      const why = error.value;
      await show(draft);
      error.value = why;
    },
  });
}
function discard() {
  const draft = sheet.value!.draft!;
  confirm.require({
    header: "Descartar borrador", message: `Se elimina el borrador ${rev(draft.number)}. ${sheet.value!.current ? "La ficha vigente sigue igual." : "El artículo se queda sin ficha técnica."}`, icon: "pi pi-exclamation-triangle",
    acceptLabel: "Descartar", rejectLabel: "Cancelar", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true },
    accept: () => void run(() => sheetsApi.discardDraft(id.value!, draft.version), { summary: "Borrador descartado", close: true }),
  });
}
function download() {
  const url = URL.createObjectURL(blob.value!), a = document.createElement("a");
  a.href = url;
  a.download = `Ficha tecnica ${sheet.value!.productCode.replace(/[^\w.-]+/g, "_")} Rev ${String(shown.value!.number).padStart(2, "0")}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
</script>

<style scoped>
.fa-pick { display: grid; gap: 0.35rem; max-width: 640px; margin-bottom: 1rem; }
.fa-pick label { font-weight: 600; }
.fa-pick small { color: var(--p-text-muted-color); }
.fa { display: grid; grid-template-columns: 360px minmax(0, 1fr); flex: 1 1 auto; min-height: 0; gap: 1.25rem; }
.fa-side { display: flex; flex-direction: column; gap: 1.1rem; min-height: 0; overflow-y: auto; padding-right: 0.25rem; }
.fa-side h3 { margin: 0 0 0.6rem; font-size: 0.95rem; }
.fa-id { display: grid; gap: 0.2rem; }
.fa-id b { font-size: 1.05rem; }
.fa-id small, .fa-hint { color: var(--p-text-muted-color); }
.fa-changes { margin: 0.4rem 0; padding-left: 1.1rem; font-weight: 400; }
.fa-changes li { margin: 0.15rem 0; }
.fa-revs { display: grid; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
.fa-revs button { display: grid; gap: 0.25rem; width: 100%; padding: 0.7rem 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.fa-revs button:hover { background: var(--p-surface-50); }
.fa-revs button.on { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.fa-revs small { color: var(--p-text-muted-color); line-height: 1.45; }
.fa-rev { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.fa-form { display: flex; flex-direction: column; gap: 0.8rem; padding-top: 0.3rem; }
.fa-opt { display: grid; }
.fa-opt small { color: var(--p-text-muted-color); }
.fa-own { display: flex; align-items: center; gap: 0.5rem; font-size: 0.9rem; }
@media (max-width: 960px) { .fa { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(460px, 1fr); } .fa-side { overflow: visible; } }
</style>
