<template>
  <div class="pw">
    <section class="pw-main">
      <header class="pw-file">
        <span class="pw-icon"><i class="pi pi-file-word" aria-hidden="true"></i></span>
        <div class="pw-name">
          <b>{{ word.nombre }}</b>
          <span class="pw-state">
            <Tag v-if="found.known.length" severity="success" icon="pi pi-check" :value="found.known.length === 1 ? '1 campo en uso' : `${found.known.length} campos en uso`" />
            <Tag v-if="found.unknown.length" severity="danger" icon="pi pi-times" :value="found.unknown.length === 1 ? '1 por corregir' : `${found.unknown.length} por corregir`" />
            <small>{{ changed ? "Word nuevo, sin guardar todavía" : "Word de esta revisión" }}</small>
          </span>
        </div>
        <div class="pw-actions">
          <Button label="Ayuda" icon="pi pi-question-circle" size="small" severity="secondary" text aria-haspopup="dialog" @click="help?.toggle($event)" />
          <Button v-if="!changed" label="Descargar" icon="pi pi-download" size="small" severity="secondary" outlined :disabled="!!busy" @click="download" />
          <Button label="Descargar con los campos" icon="pi pi-list" size="small" severity="secondary" outlined :disabled="!!busy" v-tooltip.bottom="'Tu Word, con una página al final que lista todos los campos'" @click="downloadWithFields" />
          <FileUpload v-if="!readonly" mode="basic" accept=".docx" customUpload auto :maxFileSize="10485760" chooseLabel="Subir otro" chooseIcon="pi pi-upload" :chooseButtonProps="{ size: 'small' }" invalidFileSizeMessage="El Word debe ocupar menos de 10 MB." invalidFileTypeMessage="Elige un archivo .docx." :disabled="!!busy" @uploader="replace" />
        </div>
      </header>

      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-if="found.unknown.length" severity="error" :closable="false" icon="pi pi-ban">
        <b>{{ found.unknown.length === 1 ? "Hay un campo que no existe" : `Hay ${found.unknown.length} campos que no existen` }} en la clase de la plantilla</b>
        <div class="pw-codes"><code v-for="t in found.unknown" :key="t">{{ t }}</code></div>
        Corrígelos en el Word y vuelve a subirlo. {{ sheetsApi.certificate ? "Mientras tanto no se podrá publicar la plantilla." : "Mientras tanto no se podrá publicar la ficha de un artículo que no los tenga." }}
      </Message>
      <Message v-if="!found.known.length && !found.unknown.length" severity="info" :closable="false" icon="pi pi-info-circle">
        <b>Este Word todavía no lleva campos</b>
        <ol class="pw-steps">
          <li>Descarga tu Word con los campos: es el mismo, con una página al final que los lista.</li>
          <li>Ábrelo en Word, mueve cada campo a su sitio y borra esa página.</li>
          <li>{{ readonly ? "Súbelo en una revisión nueva." : "Súbelo aquí con «Subir otro»." }}</li>
        </ol>
        <Button label="Descargar mi Word con los campos" icon="pi pi-download" size="small" :loading="busy === 'get'" @click="downloadWithFields" />
      </Message>

      <div class="pw-desk" :aria-busy="drawing || busy === 'put'">
        <div v-if="drawing || busy === 'put'" class="pw-wait"><Skeleton class="pw-sheet" height="100%" /><span role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> {{ busy === "put" ? "Leyendo el Word…" : "Preparando tu Word…" }}</span></div>
        <iframe v-else-if="url" :src="`${url}#toolbar=0&navpanes=0&view=FitH`" :title="`${word.nombre}, con los campos resaltados`"></iframe>
        <div v-else class="pw-fail"><i class="pi pi-file-word" aria-hidden="true"></i><b>No se ha podido enseñar el Word</b><p>{{ drawError }} La plantilla no se ve afectada.</p><Button label="Volver a intentarlo" icon="pi pi-refresh" size="small" outlined @click="draw" /></div>
      </div>
      <p v-if="url && !drawing && (found.known.length || found.unknown.length)" class="pw-legend"><span><i class="ok"></i>Se rellena con los datos del artículo</span><span v-if="found.unknown.length"><i class="bad"></i>No existe</span></p>
    </section>

    <aside class="pw-side">
      <div><h3>Campos disponibles</h3><p class="pw-muted">Pulsa uno para copiarlo y pégalo en tu Word.</p></div>
      <IconField><InputIcon class="pi pi-search" /><InputText v-model="query" placeholder="Buscar un campo" aria-label="Buscar un campo" fluid /></IconField>
      <div class="pw-list">
        <section v-for="g in groups" :key="g.label">
          <h4><i :class="ICONS[g.label] ?? 'pi pi-sliders-h'" aria-hidden="true"></i>{{ g.label }}<small v-if="g.used">{{ g.used }} en uso</small></h4>
          <p v-if="g.label === 'Imágenes'" class="pw-muted pw-note">El tamaño es el máximo: la imagen se ajusta dentro sin deformarse.</p>
          <template v-for="f in g.items" :key="f.key">
            <button type="button" :class="{ used: f.used }" :aria-label="`Copiar ${f.label}${f.used ? ', ya está en tu Word' : ''}`" @click="copy(f.value)">
              <i class="mark" :class="f.used ? 'pi pi-check-circle' : 'pi pi-circle'" aria-hidden="true"></i>
              <span>{{ f.label }}</span><code>{{ f.value }}</code><i class="copy" :class="copied === f.value ? 'pi pi-check' : 'pi pi-copy'" aria-hidden="true"></i>
            </button>
            <div v-if="sizes[f.key]" class="pw-size">
              <label :for="`pw-w-${f.key}`">Ancho (mm)<InputNumber v-model="sizes[f.key].width" :inputId="`pw-w-${f.key}`" :min="5" :max="280" showClear fluid size="small" /></label>
              <label :for="`pw-h-${f.key}`">Alto (mm)<InputNumber v-model="sizes[f.key].height" :inputId="`pw-h-${f.key}`" :min="5" :max="280" :disabled="!sizes[f.key].width" showClear fluid size="small" /></label>
            </div>
          </template>
        </section>
        <p v-if="!groups.length" class="pw-muted">No hay campos con ese texto.</p>
      </div>
      <span class="sr" aria-live="polite">{{ copied ? `Copiado ${copied}` : "" }}</span>
    </aside>

    <Popover ref="help">
      <div class="pw-help">
        <h3>Cómo se prepara el Word</h3>
        <ul>
          <li>Copia un campo de la lista y pégalo donde quieras ese dato. Toma el formato que tenga en el Word.</li>
          <li><b>Características:</b> haz una tabla con una sola fila que lleve <code v-pre>{{caracteristica.nombre}}</code>, <code v-pre>{{caracteristica.valor}}</code> y <code v-pre>{{caracteristica.unidad}}</code>. Esa fila se repite para cada una.</li>
          <li v-if="sheetsApi.certificate"><b>Unidades, ensayos, materiales y firmas:</b> haz una tabla con su cabecera y una fila con los campos de esa tabla, como <code v-pre>{{unidad.serie}}</code>. La fila se repite para cada elemento y la tabla sigue en las páginas que haga falta.</li>
          <li><b>Imagen del producto:</b> pon una imagen de muestra del tamaño que quieras y escribe <code v-pre>{{producto.imagen}}</code> en su texto alternativo (botón derecho, Ver texto alternativo). O escribe el campo en una línea con el tamaño que quieras, ancho por alto: <code v-pre>{{producto.imagen 60x40 mm}}</code>.</li>
          <li><b>Número de página:</b> usa el de Word.</li>
        </ul>
        <Button label="Descargar un Word de ejemplo" icon="pi pi-download" size="small" outlined :disabled="!!busy" @click="example" />
      </div>
    </Popover>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import Button from "primevue/button";
import FileUpload from "primevue/fileupload";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Popover from "primevue/popover";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { sizedImage, wordFields, wordGroups, type SheetFields, type SheetWord } from "@/libs/sheets/sheetDesign";
import { saveBlob, sheetMessage, useSheetsApi } from "@/services/Fabricacion/technicalSheetsApi";

const sheetsApi = useSheetsApi();
/** Plantilla hecha con el Word del cliente: qué campos lleva, cuáles se pueden usar y cómo cambiar el archivo. */
const props = defineProps<{ catalogue: SheetFields; readonly?: boolean; revisionId: number; classId: number | null; changed: boolean }>();
const word = defineModel<SheetWord>({ required: true });
const toast = useToast();
const busy = ref<"" | "get" | "put">("");
const error = ref("");
const query = ref("");
const copied = ref("");
const found = computed(() => wordFields(word.value, props.catalogue));
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Tamaño con el que se copia cada campo de imagen: el de la foto y el del logotipo no tienen por qué parecerse. */
const sizes = reactive<Record<string, { width: number | null; height: number | null }>>({ "{{producto.imagen}}": { width: 80, height: 60 }, "{{empresa.logo}}": { width: 40, height: 15 } });
const ICONS: Record<string, string> = { "Tabla de características": "pi pi-table", Imágenes: "pi pi-image", Producto: "pi pi-box", Artículo: "pi pi-box", Empresa: "pi pi-building", Documento: "pi pi-file" };
/** Lo que ya está escrito en el Word, para marcarlo en la lista. */
const inWord = computed(() => new Set([...(word.value.campos ?? []), ...(word.value.imagenes ?? []).map((i) => (i === "producto" ? "producto.imagen" : "empresa.logo"))].map((t) => t.toLowerCase())));
const isUsed = (token: string) => { const t = token.replace(/[{}]/g, "").toLowerCase(); return t.startsWith("caracteristica.") ? word.value.tabla : inWord.value.has(t); };
const groups = computed(() => wordGroups(props.catalogue).map((g) => {
  const items = g.items.map((i) => ({ ...i, key: i.value, used: isUsed(i.value), value: sizes[i.value] ? sizedImage(i.value, sizes[i.value].width, sizes[i.value].height) : i.value }));
  return { ...g, used: items.filter((i) => i.used).length, items: items.filter((i) => plain(`${g.label} ${i.label} ${i.value}`).includes(plain(query.value.trim()))) };
}).filter((g) => g.items.length));

// ------------------------------------------------------------------ el Word en pantalla
const help = ref<InstanceType<typeof Popover>>();
const url = ref("");
const drawing = ref(false);
const drawError = ref("");
let turn = 0;
const release = () => { if (url.value) URL.revokeObjectURL(url.value); url.value = ""; };
async function draw() {
  const mine = ++turn;
  drawing.value = true;
  drawError.value = "";
  try {
    const pdf = await sheetsApi.wordOutline(word.value.archivo, props.classId);
    if (mine === turn) { release(); url.value = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" })); }
  } catch (e) {
    if (mine === turn) { release(); drawError.value = sheetMessage(e); }
  } finally {
    if (mine === turn) drawing.value = false;
  }
}
watch(() => [word.value.archivo, props.classId], draw, { immediate: true });
onBeforeUnmount(() => { turn++; release(); });

let timer: ReturnType<typeof setTimeout> | undefined;
async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    // Sin permiso de portapapeles (o sin HTTPS): el camino clásico.
    const box = document.createElement("textarea");
    box.value = value;
    document.body.appendChild(box);
    box.select();
    const done = document.execCommand("copy");
    box.remove();
    if (!done) { toast.add({ severity: "warn", summary: "No se ha podido copiar", detail: `Escríbelo a mano: ${value}`, life: 6000 }); return; }
  }
  copied.value = value;
  clearTimeout(timer);
  timer = setTimeout(() => { copied.value = ""; }, 1800);
}
async function run(kind: "get" | "put", action: () => Promise<void>) {
  busy.value = kind;
  error.value = "";
  try { await action(); } catch (e) { error.value = sheetMessage(e); } finally { busy.value = ""; }
}
const download = () => run("get", async () => saveBlob(await sheetsApi.word(props.revisionId), word.value.nombre));
const downloadWithFields = () => run("get", () => sheetsApi.saveWordWithFields(word.value, props.classId));
const example = () => run("get", async () => saveBlob(await sheetsApi.wordExample(), sheetsApi.certificate ? "Certificado de ejemplo.docx" : "Ficha tecnica de ejemplo.docx"));
const replace = (event: { files: File | File[] }) => run("put", async () => {
  const file = Array.isArray(event.files) ? event.files[0] : event.files;
  if (file) word.value = await sheetsApi.uploadWord(file);
});
</script>

<style scoped>
.pw { display: grid; grid-template-columns: minmax(0, 1fr) 380px; flex: 1 1 auto; min-height: 0; gap: 1rem; }
.pw h3 { margin: 0; font-size: 1rem; }
.pw-main { display: flex; flex-direction: column; min-height: 0; overflow-y: auto; border: 1px solid var(--p-content-border-color); border-radius: 12px; }
.pw-main > .p-message { flex: 0 0 auto; margin: 0.9rem 1rem 0; }
.pw-file { display: flex; flex-wrap: wrap; align-items: center; gap: 0.7rem 0.9rem; padding: 0.9rem 1rem; border-bottom: 1px solid var(--p-content-border-color); background: var(--p-primary-50); }
.pw-icon { display: grid; flex: 0 0 auto; width: 46px; height: 46px; place-items: center; border-radius: 12px; background: var(--p-blue-600); color: #fff; }
.pw-icon i { font-size: 1.35rem; }
.pw-name { display: grid; flex: 1 1 15rem; gap: 0.3rem; min-width: 0; overflow-wrap: anywhere; }
.pw-name b { font-size: 1.05rem; }
.pw-state, .pw-actions, .pw-codes { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
.pw-muted, .pw-state small { color: var(--p-text-muted-color); }
.pw-codes { margin: 0.4rem 0; }
.pw-steps { display: grid; gap: 0.3rem; margin: 0.5rem 0 0.8rem; padding-left: 1.2rem; font-weight: 400; line-height: 1.5; }
.pw-desk { display: grid; flex: 1 0 340px; margin: 0.9rem 1rem 1rem; overflow: hidden; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: var(--p-surface-100); }
.pw-desk iframe { width: 100%; height: 100%; border: 0; }
.pw-wait { display: grid; grid-template-rows: minmax(0, 1fr) auto; justify-items: center; gap: 0.8rem; padding: 1.5rem 1rem 1rem; color: var(--p-text-muted-color); }
.pw-wait .pw-sheet { max-width: 460px; border-radius: 4px; }
.pw-fail { display: grid; place-content: center; justify-items: center; gap: 0.5rem; padding: 2rem; text-align: center; }
.pw-fail > i { color: var(--p-text-muted-color); font-size: 2rem; }
.pw-fail p { max-width: 52ch; margin: 0 0 0.4rem; color: var(--p-text-muted-color); line-height: 1.5; }
.pw-legend { display: flex; flex-wrap: wrap; gap: 0.3rem 1.2rem; margin: -0.35rem 1rem 0.8rem; color: var(--p-text-muted-color); font-size: 0.85rem; }
.pw-legend span { display: inline-flex; align-items: center; gap: 0.4rem; }
.pw-legend i { width: 1.4rem; height: 0.85rem; border-radius: 3px; }
/* Los mismos colores que pinta el Back sobre el Word (TechnicalSheetWord.highlight). */
.pw-legend .ok { background: #ddf08c; }
.pw-legend .bad { background: #fbd5d0; }
code { padding: 0.05rem 0.3rem; border-radius: 4px; background: var(--p-surface-100); font-size: 0.86em; overflow-wrap: anywhere; }
.pw-side { display: flex; flex-direction: column; gap: 0.7rem; min-height: 0; padding: 1rem; border: 1px solid var(--p-content-border-color); border-radius: 12px; }
.pw-side > div > p { margin: 0.2rem 0 0; font-size: 0.88rem; }
.pw-list { flex: 1 1 auto; min-height: 0; margin: 0 -0.4rem; padding: 0 0.4rem; overflow-y: auto; }
.pw-list section { margin-bottom: 1rem; }
.pw-list h4 { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 0.5rem; margin: 0 0 0.3rem; padding: 0.45rem 0.6rem; border-radius: 8px; background: var(--p-surface-100); font-size: 0.88rem; font-weight: 600; }
.pw-list h4 i { color: var(--p-primary-700); }
.pw-list h4 small { margin-left: auto; color: var(--p-green-800); font-weight: 600; }
.pw-size { display: grid; grid-template-columns: 1fr 1fr; gap: 0.35rem 0.6rem; padding: 0.1rem 0.5rem 0.7rem 2.1rem; }
.pw-size label { display: grid; gap: 0.2rem; color: var(--p-text-muted-color); font-size: 0.8rem; }
.pw-note { margin: 0 0 0.25rem; padding: 0 0.6rem; font-size: 0.82rem; line-height: 1.4; }
.pw-list button { display: grid; grid-template-columns: 1.1rem minmax(0, 1fr) auto; align-items: center; gap: 0.1rem 0.5rem; width: 100%; padding: 0.45rem 0.5rem; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.pw-list button:hover, .pw-list button:focus-visible { background: var(--p-primary-50); }
.pw-list button code { grid-row: 2; grid-column: 2; justify-self: start; }
.pw-list button .mark { grid-row: 1 / 3; color: var(--p-surface-300); }
.pw-list button.used .mark { color: var(--p-green-600); }
.pw-list button.used span { font-weight: 600; }
.pw-list button .copy { grid-row: 1 / 3; grid-column: 3; color: var(--p-primary-700); }
.pw-help { display: grid; gap: 0.7rem; justify-items: start; max-width: min(520px, 82vw); padding: 0.4rem; }
.pw-help h3 { margin: 0; font-size: 1rem; }
.pw-help ul { display: grid; gap: 0.5rem; margin: 0; padding-left: 1.1rem; line-height: 1.5; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 960px) { .pw { grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; overflow-y: auto; } .pw-main { overflow: hidden; } .pw-list { overflow: visible; } .pw-desk { flex: 0 0 55vh; } .pw-list h4 { position: static; } }
</style>
