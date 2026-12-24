<template>
  <div class="pw">
    <section class="pw-main">
      <div class="pw-file">
        <i class="pi pi-file-word" aria-hidden="true"></i>
        <div><b>{{ word.nombre }}</b><small>{{ changed ? "Word nuevo, sin guardar todavía" : "Word de esta revisión" }}</small></div>
        <Button v-if="!changed" label="Descargar" icon="pi pi-download" size="small" severity="secondary" outlined :disabled="!!busy" @click="download" />
        <Button label="Descargar con los campos" icon="pi pi-list" size="small" severity="secondary" outlined :disabled="!!busy" v-tooltip.bottom="'Tu Word, con una página al final que lista todos los campos'" @click="downloadWithFields" />
        <FileUpload v-if="!readonly" mode="basic" accept=".docx" customUpload auto :maxFileSize="10485760" chooseLabel="Subir otro" chooseIcon="pi pi-upload" :chooseButtonProps="{ severity: 'secondary', outlined: true, size: 'small' }" invalidFileSizeMessage="El Word debe ocupar menos de 10 MB." invalidFileTypeMessage="Elige un archivo .docx." :disabled="!!busy" @uploader="replace" />
      </div>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-if="busy === 'put'" severity="secondary" :closable="false" icon="pi pi-spin pi-spinner">Leyendo el Word…</Message>

      <Message v-if="found.unknown.length" severity="error" :closable="false" icon="pi pi-ban">
        <b>{{ found.unknown.length === 1 ? "Hay un campo que no existe" : `Hay ${found.unknown.length} campos que no existen` }} en la clase de la plantilla</b>
        <div class="pw-codes"><code v-for="t in found.unknown" :key="t">{{ t }}</code></div>
        Corrígelos en el Word y vuelve a subirlo. Mientras tanto no se podrá publicar la ficha de un artículo que no los tenga.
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
      <section v-else>
        <h3>Campos encontrados en el Word</h3>
        <div v-if="found.known.length" class="pw-tags"><Tag v-for="t in found.known" :key="t" :value="t" severity="success" icon="pi pi-check" /></div>
        <p v-else class="pw-muted">Ninguno que se reconozca.</p>
      </section>
      <section>
        <h3>Cómo se prepara el Word</h3>
        <ul class="pw-help">
          <li>Copia un campo de la lista y pégalo donde quieras ese dato. Toma el formato que tenga en el Word.</li>
          <li><b>Características:</b> haz una tabla con una sola fila que lleve <code v-pre>{{caracteristica.nombre}}</code>, <code v-pre>{{caracteristica.valor}}</code> y <code v-pre>{{caracteristica.unidad}}</code>. Esa fila se repite para cada una.</li>
          <li><b>Imagen del producto:</b> pon una imagen de muestra del tamaño que quieras y escribe <code v-pre>{{producto.imagen}}</code> en su texto alternativo (botón derecho, Ver texto alternativo). O escribe el campo en una línea con el tamaño que quieras, ancho por alto: <code v-pre>{{producto.imagen 60x40 mm}}</code>.</li>
          <li><b>Número de página:</b> usa el de Word.</li>
        </ul>
        <Button label="Descargar un Word de ejemplo" icon="pi pi-download" size="small" text @click="example" />
      </section>
    </section>

    <aside class="pw-side">
      <h3>Campos disponibles</h3>
      <IconField><InputIcon class="pi pi-search" /><InputText v-model="query" placeholder="Buscar un campo" aria-label="Buscar un campo" fluid /></IconField>
      <div class="pw-list">
        <template v-for="g in groups" :key="g.label">
          <h4>{{ g.label }}</h4>
          <p v-if="g.label === 'Imágenes'" class="pw-muted pw-note">El tamaño es el máximo: la imagen se ajusta dentro sin deformarse.</p>
          <template v-for="f in g.items" :key="f.key">
            <button type="button" :aria-label="`Copiar ${f.label}`" @click="copy(f.value)">
              <span>{{ f.label }}</span><code>{{ f.value }}</code><i :class="copied === f.value ? 'pi pi-check' : 'pi pi-copy'" aria-hidden="true"></i>
            </button>
            <div v-if="sizes[f.key]" class="pw-size">
              <label :for="`pw-w-${f.key}`">Ancho (mm)<InputNumber v-model="sizes[f.key].width" :inputId="`pw-w-${f.key}`" :min="5" :max="280" showClear fluid size="small" /></label>
              <label :for="`pw-h-${f.key}`">Alto (mm)<InputNumber v-model="sizes[f.key].height" :inputId="`pw-h-${f.key}`" :min="5" :max="280" :disabled="!sizes[f.key].width" showClear fluid size="small" /></label>
            </div>
          </template>
        </template>
        <p v-if="!groups.length" class="pw-muted">No hay campos con ese texto.</p>
      </div>
      <span class="sr" aria-live="polite">{{ copied ? `Copiado ${copied}` : "" }}</span>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import Button from "primevue/button";
import FileUpload from "primevue/fileupload";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { sizedImage, wordFields, wordGroups, type SheetFields, type SheetWord } from "@/libs/sheets/sheetDesign";
import { saveBlob, sheetMessage, sheetsApi } from "@/services/Fabricacion/technicalSheetsApi";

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
const groups = computed(() => wordGroups(props.catalogue).map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, key: i.value, value: sizes[i.value] ? sizedImage(i.value, sizes[i.value].width, sizes[i.value].height) : i.value })).filter((i) => plain(`${g.label} ${i.label} ${i.value}`).includes(plain(query.value.trim()))) })).filter((g) => g.items.length));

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
const example = () => run("get", async () => saveBlob(await sheetsApi.wordExample(), "Ficha tecnica de ejemplo.docx"));
const replace = (event: { files: File | File[] }) => run("put", async () => {
  const file = Array.isArray(event.files) ? event.files[0] : event.files;
  if (file) word.value = await sheetsApi.uploadWord(file);
});
</script>

<style scoped>
.pw { display: grid; grid-template-columns: minmax(0, 1fr) 380px; flex: 1 1 auto; min-height: 0; gap: 1rem; }
.pw h3 { margin: 0 0 0.6rem; font-size: 1rem; }
.pw-main { display: flex; flex-direction: column; gap: 1.25rem; min-height: 0; overflow-y: auto; padding: 1.1rem 1.25rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.pw-file { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 0.8rem; }
.pw-file > i { color: var(--p-blue-600); font-size: 1.9rem; }
.pw-file > div:first-of-type { display: grid; flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; }
.pw-file small, .pw-muted { color: var(--p-text-muted-color); }
.pw-tags, .pw-codes { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.pw-codes { margin: 0.4rem 0; }
.pw-steps { display: grid; gap: 0.3rem; margin: 0.5rem 0 0.8rem; padding-left: 1.2rem; font-weight: 400; line-height: 1.5; }
.pw-help { display: grid; gap: 0.5rem; margin: 0 0 0.5rem; padding-left: 1.1rem; max-width: 80ch; line-height: 1.5; }
code { padding: 0.05rem 0.3rem; border-radius: 4px; background: var(--p-surface-100); font-size: 0.86em; overflow-wrap: anywhere; }
.pw-side { display: flex; flex-direction: column; gap: 0.6rem; min-height: 0; padding: 1.1rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.pw-side h3 { margin: 0; }
.pw-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.pw-list h4 { margin: 0.8rem 0 0.25rem; color: var(--p-text-muted-color); font-size: 0.82rem; font-weight: 600; }
.pw-size { display: grid; grid-template-columns: 1fr 1fr; gap: 0.35rem 0.6rem; padding: 0.1rem 0.5rem 0.7rem; }
.pw-size label { display: grid; gap: 0.2rem; color: var(--p-text-muted-color); font-size: 0.8rem; }
.pw-note { margin: 0 0 0.25rem; padding: 0 0.5rem; font-size: 0.82rem; line-height: 1.4; }
.pw-list button { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.1rem 0.5rem; width: 100%; padding: 0.45rem 0.5rem; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.pw-list button:hover, .pw-list button:focus-visible { background: var(--p-primary-50); }
.pw-list button code { grid-row: 2; justify-self: start; }
.pw-list button i { grid-row: 1 / 3; grid-column: 2; align-self: center; color: var(--p-primary-700); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 960px) { .pw { grid-template-columns: minmax(0, 1fr); overflow-y: auto; } .pw-main, .pw-list { overflow: visible; } }
</style>
