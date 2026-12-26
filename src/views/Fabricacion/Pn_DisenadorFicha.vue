<template>
  <div class="ds" :class="{ 'ds-readonly': readonly }" @keydown="shortcuts">
    <div v-if="!readonly" class="ds-tools">
      <div class="ds-group" role="group" aria-label="Añadir elementos">
        <Button v-for="t in tools" :key="t.type" :label="t.label" :icon="t.icon" size="small" severity="secondary" outlined :disabled="(t.type === 'tabla' || t.type === 'datos') && zone !== 'pagina'" @click="add(t.type)" />
      </div>
      <div class="ds-into"><label id="ds-into">Añadir en</label><SelectButton v-model="zone" :options="ZONES" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-labelledby="ds-into" /></div>
      <div class="ds-group">
        <Button icon="pi pi-undo" v-tooltip.bottom="'Deshacer (Ctrl+Z)'" aria-label="Deshacer" text size="small" severity="secondary" :disabled="!past.length" @click="undo" />
        <Button icon="pi pi-refresh" v-tooltip.bottom="'Rehacer (Ctrl+Y)'" aria-label="Rehacer" text size="small" severity="secondary" :disabled="!future.length" @click="redo" />
      </div>
    </div>

    <div class="ds-work">
      <section class="ds-editor">
        <div class="ds-view">
          <div class="ds-pages">
            <SelectButton v-model="page" :options="pageOptions" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-label="Página" />
            <template v-if="!readonly">
              <Button label="Página" icon="pi pi-plus" text size="small" :disabled="design.paginas.length >= 20" @click="addPage" />
              <Button icon="pi pi-trash" text size="small" severity="danger" v-tooltip.bottom="'Quitar esta página'" aria-label="Quitar esta página" :disabled="design.paginas.length < 2" @click="dropPage" />
            </template>
          </div>
          <span v-if="picked.length === 1" class="ds-pos">X {{ mm(picked[0].xMm) }} · Y {{ mm(picked[0].yMm) }} · {{ mm(picked[0].wMm) }} × {{ mm(picked[0].hMm) }} mm</span>
          <div class="ds-zoom">
            <Select v-if="!readonly" v-model="step" :options="STEPS" optionLabel="label" optionValue="value" size="small" aria-label="Cuadrícula" />
            <Button icon="pi pi-search-minus" text size="small" severity="secondary" aria-label="Reducir" :disabled="zoom <= 40" @click="zoom = Math.max(40, zoom - 10)" />
            <span class="ds-pct">{{ zoom }} %</span>
            <Button icon="pi pi-search-plus" text size="small" severity="secondary" aria-label="Ampliar" :disabled="zoom >= 200" @click="zoom = Math.min(200, zoom + 10)" />
            <Button label="Ajustar" text size="small" severity="secondary" @click="fitWidth" />
          </div>
        </div>
        <div ref="viewport" class="ds-viewport" @pointerdown.self="selection = []">
          <div class="ds-sheet" :style="{ width: size.w * px + 24 + 'px', height: size.h * px + 24 + 'px' }">
            <div class="ds-ruler ds-ruler-x" aria-hidden="true" :style="rulerStyle('x')"><span v-for="n in Math.floor(size.w / 10) + 1" :key="n" :style="{ left: (n - 1) * 10 * px + 'px' }">{{ (n - 1) * 10 }}</span></div>
            <div class="ds-ruler ds-ruler-y" aria-hidden="true" :style="rulerStyle('y')"><span v-for="n in Math.floor(size.h / 10) + 1" :key="n" :style="{ top: (n - 1) * 10 * px + 'px' }">{{ (n - 1) * 10 }}</span></div>
            <div class="ds-paper" :style="paperStyle" @pointerdown.self="selection = []">
              <div class="ds-band ds-band-top" :style="{ height: design.cabeceraMm * px + 'px' }"><small>Cabecera</small></div>
              <div class="ds-band ds-band-bottom" :style="{ height: design.pieMm * px + 'px' }"><small>Pie</small></div>
              <div class="ds-margin" :style="{ inset: design.margenMm * px + 'px' }"></div>
              <div v-for="e in visible" :key="e.id" class="ds-el" :class="{ on: selection.includes(e.id), locked: e.locked }" :style="boxStyle(e)" :tabindex="readonly ? -1 : 0" role="button"
                :aria-label="elementName(e, catalogue)" :aria-pressed="selection.includes(e.id)" @pointerdown="startMove($event, e)" @keydown="nudge" @focus="onFocus(e)">
                <span v-if="e.tipo === 'texto' || e.tipo === 'campo'" class="ds-text" :style="textStyle(e)"><span v-for="(p, i) in canvasText((e.tipo === 'campo' ? e.campo : e.texto) ?? '', catalogue)" :key="i" :class="{ 'ds-field': p.field, 'ds-unknown': p.unknown }">{{ p.text }}</span></span>
                <img v-else-if="e.tipo === 'imagen' && e.origen === 'fija' && pictures[e.recurso ?? '']" :src="pictures[e.recurso ?? '']" alt="" draggable="false" :style="{ objectPosition: { izquierda: 'left', centro: 'center', derecha: 'right' }[e.alinear ?? 'centro'] }" />
                <span v-else-if="e.tipo === 'imagen'" class="ds-image"><i class="pi pi-image" aria-hidden="true"></i>{{ elementName(e, catalogue) }}</span>
                <table v-else-if="e.tipo === 'tabla'" :style="tableStyle(e)">
                  <thead v-if="e.mostrarCabecera !== false"><tr :style="{ background: e.colorCabecera ?? '#E8F0D0', color: e.colorTextoCabecera ?? '#000' }"><th>Característica</th><th>Valor</th><th v-if="e.mostrarUnidad !== false">Unidad</th></tr></thead>
                  <tbody>
                    <tr v-if="e.continuaDe"><td :colspan="3"><i>Continuación de la tabla anterior</i></td></tr>
                    <tr v-for="a in e.continuaDe ? [] : rowsOf(e)" v-else :key="a.code"><td>{{ a.name }}</td><td class="ds-field">Valor</td><td v-if="e.mostrarUnidad !== false">{{ a.unit }}</td></tr>
                  </tbody>
                </table>
                <table v-else-if="e.tipo === 'datos'" class="ds-data" :style="tableStyle(e)">
                  <colgroup><col v-for="(c, i) in e.columnas" :key="i" :style="{ width: `${(c.ancho * 100) / e.columnas!.reduce((n, x) => n + (x.ancho || 1), 0)}%` }" /></colgroup>
                  <thead v-if="e.mostrarCabecera !== false"><tr :style="{ background: e.colorCabecera ?? '#E8F0D0', color: e.colorTextoCabecera ?? '#000' }"><th v-for="(c, i) in e.columnas" :key="i">{{ c.titulo }}</th></tr></thead>
                  <tbody><tr v-for="n in 3" :key="n"><td v-for="(c, i) in e.columnas" :key="i" class="ds-field">{{ columnsOf(e.fuente, catalogue)[c.campo] ?? c.campo }}</td></tr></tbody>
                </table>
                <button v-if="!readonly && selection.length === 1 && selection[0] === e.id && !e.locked" type="button" class="ds-handle" aria-label="Cambiar tamaño arrastrando" @pointerdown.stop.prevent="startResize($event, e)"></button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <aside v-if="!readonly" class="ds-props">
        <template v-if="picked.length">
          <div class="ds-head">
            <b>{{ picked.length > 1 ? `${picked.length} elementos` : elementName(picked[0], catalogue) }}</b>
            <div>
              <Button :icon="anyLocked ? 'pi pi-lock' : 'pi pi-lock-open'" text size="small" severity="secondary" v-tooltip.left="anyLocked ? 'Desbloquear' : 'Bloquear'" :aria-label="anyLocked ? 'Desbloquear' : 'Bloquear'" @click="toggleLock" />
              <Button icon="pi pi-copy" text size="small" severity="secondary" v-tooltip.left="'Duplicar (Ctrl+D)'" aria-label="Duplicar" @click="copy" />
              <Button icon="pi pi-trash" text size="small" severity="danger" v-tooltip.left="'Eliminar (Supr)'" aria-label="Eliminar" :disabled="anyLocked" @click="remove" />
            </div>
          </div>
          <Message v-if="anyLocked" severity="info" size="small" :closable="false" icon="pi pi-lock">Bloqueado: desbloquéalo para cambiarlo.</Message>
          <div class="ds-align" :inert="anyLocked" role="group" aria-label="Alinear">
            <Button v-for="a in ALIGN" :key="a.value" text size="small" severity="secondary" :aria-label="a.label" v-tooltip.bottom="a.label" :disabled="a.value.startsWith('distribute') && picked.length < 3" @click="doAlign(a.value)"><span class="ds-ico" :data-a="a.value"><i></i><i></i></span></Button>
          </div>
          <small class="ds-hint">{{ picked.length > 1 ? "Se alinean entre ellos." : "Se alinea con los márgenes. Ctrl + clic para elegir varios." }}</small>
        </template>
        <div v-if="one" class="ds-form" :inert="one.locked" :class="{ dim: one.locked }">
          <template v-if="one.tipo === 'texto'">
            <div class="ds-f full"><label for="p-text">Texto</label><Textarea id="p-text" ref="textBox" v-model="one.texto" rows="3" autoResize :maxlength="4000" fluid /></div>
            <div class="ds-f full"><label id="p-insert">Insertar campo en el texto</label><Select :modelValue="null" :options="groups" optionLabel="label" optionValue="value" optionGroupLabel="label" optionGroupChildren="items" filter placeholder="Elige un campo" aria-labelledby="p-insert" fluid @update:modelValue="insertField" /></div>
          </template>
          <div v-if="one.tipo === 'campo'" class="ds-f full"><label id="p-field">Campo</label><Select v-model="one.campo" :options="groups" optionLabel="label" optionValue="value" optionGroupLabel="label" optionGroupChildren="items" filter aria-labelledby="p-field" fluid /></div>
          <template v-if="one.tipo === 'imagen'">
            <div class="ds-f full"><label id="p-src">Imagen</label><Select v-model="one.origen" :options="SOURCES" optionLabel="label" optionValue="value" aria-labelledby="p-src" fluid /></div>
            <div v-if="one.origen === 'fija'" class="ds-f full"><FileUpload mode="basic" accept="image/png,image/jpeg" customUpload auto :maxFileSize="5242880" :chooseLabel="one.recurso ? 'Cambiar archivo' : 'Subir PNG o JPG'" invalidFileSizeMessage="La imagen debe ocupar menos de 5 MB." @uploader="upload" /></div>
          </template>
          <template v-if="one.tipo === 'tabla'">
            <div class="ds-f full"><label id="p-attrs">Características</label><MultiSelect :modelValue="one.atributos ?? []" :options="attributeOptions" optionLabel="name" optionValue="code" filter display="chip" :maxSelectedLabels="3" selectedItemsLabel="{0} elegidas" placeholder="Todas las de la clase" aria-labelledby="p-attrs" :disabled="!!one.continuaDe" fluid @update:modelValue="one.atributos = $event" /></div>
            <div v-if="continuations.length" class="ds-f full"><label id="p-cont">Continúa otra tabla</label><Select v-model="one.continuaDe" :options="continuations" optionLabel="label" optionValue="value" showClear placeholder="No" aria-labelledby="p-cont" fluid @update:modelValue="!$event && delete one.continuaDe" /></div>
          </template>

          <template v-if="one.tipo === 'datos'">
            <div class="ds-f full"><label id="p-source">Qué enseña</label><Select :modelValue="one.fuente" :options="sources" optionLabel="label" optionValue="value" aria-labelledby="p-source" fluid @update:modelValue="setSource" /></div>
            <div class="ds-f full"><label>Columnas</label>
              <ol class="ds-cols">
                <li v-for="(c, i) in one.columnas" :key="i">
                  <Select v-model="c.campo" :options="columnOptions" optionLabel="label" optionValue="value" filter size="small" :aria-label="`Dato de la columna ${i + 1}`" fluid @update:modelValue="c.titulo = columnsOf(one.fuente, catalogue)[c.campo] ?? c.titulo" />
                  <InputText v-model="c.titulo" :maxlength="100" size="small" placeholder="Título" :aria-label="`Título de la columna ${i + 1}`" fluid />
                  <InputNumber v-model="c.ancho" :min="1" :max="100" size="small" :aria-label="`Ancho relativo de la columna ${i + 1}`" fluid />
                  <span><Button icon="pi pi-arrow-up" text rounded size="small" severity="secondary" :disabled="!i" :aria-label="`Adelantar la columna ${i + 1}`" @click="one.columnas!.splice(i - 1, 0, one.columnas!.splice(i, 1)[0])" /><Button icon="pi pi-trash" text rounded size="small" severity="danger" :disabled="one.columnas!.length < 2" :aria-label="`Quitar la columna ${i + 1}`" @click="one.columnas!.splice(i, 1)" /></span>
                </li>
              </ol>
              <Button label="Añadir columna" icon="pi pi-plus" text size="small" :disabled="(one.columnas?.length ?? 0) >= 16" @click="addColumn" />
              <small class="ds-hint">El ancho es relativo a las demás. Lo que no cabe sigue en páginas nuevas, con la misma cabecera y el mismo pie.</small>
            </div>
          </template>

          <template v-if="hasText">
            <div class="ds-f"><label for="p-font">Letra (pt)</label><InputNumber inputId="p-font" v-model="one.fontPt" :min="5" :max="72" :step="0.5" :maxFractionDigits="1" locale="es-ES" showButtons fluid /></div>
            <div class="ds-f"><label>Estilo</label><div class="ds-inline"><ToggleButton v-model="one.bold" onLabel="Negrita" offLabel="Negrita" size="small" /><ToggleButton v-if="one.tipo !== 'tabla' && one.tipo !== 'datos'" v-model="one.italic" onLabel="Cursiva" offLabel="Cursiva" size="small" /></div></div>
          </template>
          <div v-if="['texto', 'campo', 'imagen'].includes(one.tipo)" class="ds-f full"><label id="p-al">Alineación</label><SelectButton :modelValue="one.alinear ?? (one.tipo === 'imagen' ? 'centro' : 'izquierda')" :options="HOR" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-labelledby="p-al" @update:modelValue="one.alinear = $event" /></div>
          <div v-if="['texto', 'campo'].includes(one.tipo)" class="ds-f full"><label id="p-va">Posición en el recuadro</label><SelectButton :modelValue="one.vertical ?? 'arriba'" :options="VER" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-labelledby="p-va" @update:modelValue="one.vertical = $event" /></div>

          <div class="ds-f" v-for="c in colors" :key="c.key"><label :for="`p-${c.key}`">{{ c.label }}</label><div class="ds-inline"><ColorPicker :inputId="`p-${c.key}`" :modelValue="(one[c.key] ?? c.def).slice(1)" @update:modelValue="setColor(c.key, $event)" /><small>{{ one[c.key] ?? (c.optional ? 'Sin color' : c.def) }}</small><Button v-if="c.optional && one[c.key]" icon="pi pi-times" text size="small" severity="secondary" :aria-label="`Quitar ${c.label.toLowerCase()}`" @click="delete one[c.key]" /></div></div>
          <div v-if="['linea', 'rect'].includes(one.tipo) || one.borde" class="ds-f"><label for="p-gr">Grosor (mm)</label><InputNumber inputId="p-gr" :modelValue="one.grosorMm ?? 0.25" :min="0.1" :max="10" :step="0.1" :maxFractionDigits="2" locale="es-ES" showButtons fluid @update:modelValue="one.grosorMm = $event ?? 0.25" /></div>

          <div v-if="one.tipo === 'tabla'" class="ds-checks full">
            <label><Checkbox :modelValue="one.mostrarCabecera !== false" binary @update:modelValue="one.mostrarCabecera = $event" /> Mostrar títulos</label>
            <label><Checkbox :modelValue="one.mostrarUnidad !== false" binary @update:modelValue="one.mostrarUnidad = $event" /> Unidad en su columna</label>
            <label><Checkbox v-model="one.ocultarVacias" binary /> Ocultar las opcionales sin valor</label>
          </div>
          <div v-if="one.tipo === 'datos'" class="ds-checks full">
            <label><Checkbox :modelValue="one.mostrarCabecera !== false" binary @update:modelValue="one.mostrarCabecera = $event" /> Mostrar títulos</label>
            <label><Checkbox v-model="one.obligatorio" binary /> No validar si no tiene filas</label>
          </div>
          <div v-if="['texto', 'campo'].includes(one.tipo)" class="ds-checks full"><label><Checkbox v-model="one.ajustar" binary /> Reducir la letra si no cabe</label></div>
          <div v-if="one.tipo === 'campo' || one.tipo === 'texto' || (one.tipo === 'imagen' && one.origen !== 'fija')" class="ds-checks full"><label><Checkbox v-model="one.obligatorio" binary /> No publicar si falta el dato</label></div>

          <div class="ds-f"><label for="p-x">X (mm)</label><InputNumber inputId="p-x" :modelValue="one.xMm" :min="0" :max="size.w" :maxFractionDigits="2" locale="es-ES" fluid @update:modelValue="setBox('xMm', $event)" /></div>
          <div class="ds-f"><label for="p-y">Y (mm)</label><InputNumber inputId="p-y" :modelValue="one.yMm" :min="0" :max="size.h" :maxFractionDigits="2" locale="es-ES" fluid @update:modelValue="setBox('yMm', $event)" /></div>
          <div class="ds-f"><label for="p-w">Ancho (mm)</label><InputNumber inputId="p-w" :modelValue="one.wMm" :min="0" :max="size.w" :maxFractionDigits="2" locale="es-ES" fluid @update:modelValue="setBox('wMm', $event)" /></div>
          <div class="ds-f"><label for="p-h">Alto (mm)</label><InputNumber inputId="p-h" :modelValue="one.hMm" :min="0" :max="size.h" :maxFractionDigits="2" locale="es-ES" fluid @update:modelValue="setBox('hMm', $event)" /></div>
          <div v-if="one.tipo !== 'tabla' && one.tipo !== 'datos'" class="ds-f full"><label id="p-zone">Se repite</label><SelectButton :modelValue="oneZone" :options="ZONES" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-labelledby="p-zone" @update:modelValue="moveTo" /></div>
          <div class="ds-f full ds-inline"><Button label="Traer delante" text size="small" severity="secondary" @click="order(true)" /><Button label="Enviar detrás" text size="small" severity="secondary" @click="order(false)" /><Button v-if="one.tipo === 'linea'" label="Girar" text size="small" severity="secondary" @click="turn" /></div>
        </div>

        <template v-if="!picked.length">
          <div class="ds-head"><b>Página</b></div>
          <div class="ds-form">
            <div class="ds-f full"><label id="p-or">Orientación</label><SelectButton :modelValue="design.orientacion" :options="ORIENT" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-labelledby="p-or" @update:modelValue="setOrientation(design, $event)" /></div>
            <div class="ds-f full"><label for="p-m">Márgenes (mm)</label><InputNumber inputId="p-m" :modelValue="design.margenMm" :min="0" :max="40" showButtons fluid @update:modelValue="design.margenMm = $event ?? 0" /></div>
            <div class="ds-f"><label for="p-ch">Cabecera (mm)</label><InputNumber inputId="p-ch" :modelValue="design.cabeceraMm" :min="0" :max="100" showButtons fluid @update:modelValue="design.cabeceraMm = $event ?? 0" /></div>
            <div class="ds-f"><label for="p-ph">Pie (mm)</label><InputNumber inputId="p-ph" :modelValue="design.pieMm" :min="0" :max="100" showButtons fluid @update:modelValue="design.pieMm = $event ?? 0" /></div>
          </div>
          <div class="ds-head"><b>Elementos</b><small>{{ visible.length }}</small></div>
          <div class="ds-list">
            <button v-for="e in visible" :key="e.id" type="button" @click="selection = [e.id]"><i v-if="e.locked" class="pi pi-lock" aria-label="Bloqueado"></i>{{ elementName(e, catalogue) }}</button>
            <p v-if="!visible.length" class="ds-hint">Página vacía. Añade elementos con los botones de arriba.</p>
          </div>
        </template>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch, type CSSProperties } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import ColorPicker from "primevue/colorpicker";
import FileUpload from "primevue/fileupload";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Textarea from "primevue/textarea";
import ToggleButton from "primevue/togglebutton";
import { useToast } from "primevue/usetoast";
import { align, allElements, canvasText, columnsOf, continuable, duplicate, elementName, fieldGroups, fit, listOf, newElement, pageSize, removeElements, removePage, setOrientation, snap, type AlignAction, type SheetAttribute, type SheetDesign, type SheetElement, type SheetElementType, type SheetFields, type SheetZone } from "@/libs/sheets/sheetDesign";
import { sheetMessage, useSheetsApi } from "@/services/Fabricacion/technicalSheetsApi";

const sheetsApi = useSheetsApi();
/** Lienzo A4 de una ficha técnica. Es orientativo: el PDF definitivo lo dibuja el Back y se ve en la vista previa. */
const props = defineProps<{ catalogue: SheetFields; readonly?: boolean }>();
const design = defineModel<SheetDesign>({ required: true });
const toast = useToast();

const TOOLS: { type: SheetElementType; label: string; icon: string }[] = [
  { type: "texto", label: "Texto", icon: "pi pi-align-left" }, { type: "campo", label: "Campo", icon: "pi pi-database" }, { type: "tabla", label: "Características", icon: "pi pi-table" },
  { type: "imagen", label: "Imagen", icon: "pi pi-image" }, { type: "linea", label: "Línea", icon: "pi pi-minus" }, { type: "rect", label: "Rectángulo", icon: "pi pi-stop" },
];
const ZONES: { label: string; value: SheetZone }[] = [{ label: "Cabecera", value: "cabecera" }, { label: "Solo esta página", value: "pagina" }, { label: "Pie", value: "pie" }];
const STEPS = [{ label: "Libre", value: 0 }, { label: "Cuadrícula 1 mm", value: 1 }, { label: "Cuadrícula 5 mm", value: 5 }];
const SOURCES = [{ label: "Imagen del producto", value: "producto" }, { label: "Logotipo de la empresa", value: "empresa" }, { label: "Imagen fija", value: "fija" }];
const HOR = [{ label: "Izquierda", value: "izquierda" }, { label: "Centro", value: "centro" }, { label: "Derecha", value: "derecha" }];
const VER = [{ label: "Arriba", value: "arriba" }, { label: "Centro", value: "medio" }, { label: "Abajo", value: "abajo" }];
const ORIENT = [{ label: "Vertical", value: "vertical" }, { label: "Horizontal", value: "horizontal" }];
const ALIGN: { label: string; value: AlignAction }[] = [
  { label: "Alinear a la izquierda", value: "left" }, { label: "Centrar en horizontal", value: "center" }, { label: "Alinear a la derecha", value: "right" },
  { label: "Alinear arriba", value: "top" }, { label: "Centrar en vertical", value: "middle" }, { label: "Alinear abajo", value: "bottom" },
  { label: "Repartir en horizontal (3 o más)", value: "distributeX" }, { label: "Repartir en vertical (3 o más)", value: "distributeY" },
];
type ColorKey = "color" | "fondo" | "borde" | "colorCabecera" | "colorTextoCabecera";

const zone = ref<SheetZone>("pagina");
const page = ref(0);
const step = ref(1);
const zoom = ref(90);
const selection = ref<string[]>([]);
const viewport = ref<HTMLElement>();
const textBox = ref<{ $el: HTMLTextAreaElement }>();
const size = computed(() => pageSize(design.value));
const px = computed(() => (96 / 25.4) * (zoom.value / 100));
const pageOptions = computed(() => design.value.paginas.map((_, i) => ({ label: design.value.paginas.length > 1 ? String(i + 1) : "Página 1", value: i })));
const visible = computed(() => [...design.value.cabecera, ...(design.value.paginas[page.value]?.elementos ?? []), ...design.value.pie]);
const picked = computed(() => visible.value.filter((e) => selection.value.includes(e.id)));
const one = computed(() => (picked.value.length === 1 ? picked.value[0] : null));
const oneZone = computed(() => (one.value ? listOf(design.value, one.value.id)?.zone : undefined));
const anyLocked = computed(() => picked.value.some((e) => e.locked));
const hasText = computed(() => !!one.value && ["texto", "campo", "tabla", "datos"].includes(one.value.tipo));
const groups = computed(() => fieldGroups(props.catalogue));
const colors = computed<{ key: ColorKey; label: string; def: string; optional?: boolean }[]>(() => {
  const t = one.value?.tipo;
  if (t === "linea") return [{ key: "color", label: "Color", def: "#000000" }];
  if (t === "rect") return [{ key: "borde", label: "Borde", def: "#000000", optional: true }, { key: "fondo", label: "Fondo", def: "#FFFFFF", optional: true }];
  if (t === "tabla" || t === "datos") return [{ key: "color", label: "Texto", def: "#000000" }, { key: "colorCabecera", label: "Fondo del título", def: "#E8F0D0" }, { key: "colorTextoCabecera", label: "Texto del título", def: "#000000" }];
  if (t === "imagen") return [];
  return [{ key: "color", label: "Color", def: "#000000" }, { key: "fondo", label: "Fondo", def: "#FFFFFF", optional: true }, { key: "borde", label: "Borde", def: "#000000", optional: true }];
});
const tools = computed(() => (props.catalogue.tables ? [...TOOLS.slice(0, 2), { type: "datos" as const, label: "Tabla de datos", icon: "pi pi-list" }, ...TOOLS.slice(2)] : TOOLS));
const sources = computed(() => Object.entries(props.catalogue.tables ?? {}).map(([value, t]) => ({ value, label: t.label })));
const columnOptions = computed(() => Object.entries(columnsOf(one.value?.fuente, props.catalogue)).map(([value, label]) => ({ value, label: value.startsWith("ensayo.") ? `Resultado: ${label}` : label })));
/** Otra tabla, otras columnas: se proponen las primeras. */
function setSource(source: string) {
  if (!one.value) return;
  one.value.fuente = source;
  one.value.columnas = Object.entries(props.catalogue.tables?.[source]?.columns ?? {}).slice(0, 5).map(([campo, titulo]) => ({ campo, titulo, ancho: 20 }));
}
function addColumn() {
  const used = new Set(one.value?.columnas?.map((c) => c.campo)), next = columnOptions.value.find((o) => !used.has(o.value)) ?? columnOptions.value[0];
  if (one.value && next) (one.value.columnas ??= []).push({ campo: next.value, titulo: columnsOf(one.value.fuente, props.catalogue)[next.value] ?? "", ancho: 20 });
}
const continuations = computed(() => (one.value?.tipo === "tabla" ? continuable(design.value, one.value.id).map((t) => ({ value: t.id, label: `La de la página ${design.value.paginas.findIndex((p) => p.elementos.includes(t)) + 1}` })) : []));
/** Las elegidas que ya no están en el catálogo siguen a la vista, para poder quitarlas. */
const attributeOptions = computed(() => [...props.catalogue.attributes, ...(one.value?.atributos ?? []).filter((c) => !props.catalogue.attributes.some((a) => a.code === c)).map((code) => ({ code, name: `${code} (no existe)` }))]);
const mm = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 1 });
const rowsOf = (e: SheetElement): SheetAttribute[] => e.atributos?.length ? e.atributos.map((c) => props.catalogue.attributes.find((a) => a.code === c)).filter((a): a is SheetAttribute => !!a) : props.catalogue.attributes;

// ------------------------------------------------------------------ deshacer
const past = ref<string[]>([]);
const future = ref<string[]>([]);
let baseline = JSON.stringify(design.value);
let dragging = false;
let timer: ReturnType<typeof setTimeout> | undefined;
function commit() {
  clearTimeout(timer);
  const now = JSON.stringify(design.value);
  if (now === baseline) return;
  past.value = [...past.value.slice(-99), baseline];
  future.value = [];
  baseline = now;
}
watch(design, () => { if (!dragging) { clearTimeout(timer); timer = setTimeout(commit, 350); } }, { deep: true });
function restore(from: typeof past, to: typeof past) {
  commit();
  const target = from.value.pop();
  if (!target) return;
  to.value.push(baseline);
  baseline = target;
  design.value = JSON.parse(target);
  page.value = Math.min(page.value, design.value.paginas.length - 1);
  selection.value = [];
}
const undo = () => restore(past, future);
const redo = () => restore(future, past);

// ------------------------------------------------------------------ cambios
function add(type: SheetElementType) {
  commit();
  const e = newElement(type, design.value, zone.value);
  (zone.value === "pagina" ? design.value.paginas[page.value].elementos : design.value[zone.value]).push(e);
  selection.value = [e.id];
}
function remove() { commit(); removeElements(design.value, selection.value); selection.value = []; }
function copy() {
  commit();
  const copies = picked.value.map((e) => ({ list: listOf(design.value, e.id)!.list, e: duplicate([e], design.value)[0] }));
  copies.forEach((c) => c.list.push(c.e));
  selection.value = copies.map((c) => c.e.id);
}
function toggleLock() { const lock = !anyLocked.value; picked.value.forEach((e) => { e.locked = lock; }); }
function doAlign(action: AlignAction) { commit(); align(picked.value, action, design.value); }
function setBox(key: "xMm" | "yMm" | "wMm" | "hMm", value: number | null) { if (one.value && value !== null) { one.value[key] = value; fit(one.value, design.value); } }
function setColor(key: ColorKey, value: string) { if (one.value && /^[0-9a-f]{6}$/i.test(value)) one.value[key] = `#${value.toUpperCase()}`; }
function turn() { if (one.value) { [one.value.wMm, one.value.hMm] = [one.value.hMm, one.value.wMm]; fit(one.value, design.value); } }
function order(front: boolean) {
  const at = one.value && listOf(design.value, one.value.id);
  if (!at) return;
  const [e] = at.list.splice(at.list.findIndex((x) => x.id === one.value!.id), 1);
  if (front) at.list.push(e); else at.list.unshift(e);
}
function moveTo(to: SheetZone) {
  const e = one.value, at = e && listOf(design.value, e.id);
  if (!e || !at || at.zone === to) return;
  commit();
  at.list.splice(at.list.findIndex((x) => x.id === e.id), 1);
  (to === "pagina" ? design.value.paginas[page.value].elementos : design.value[to]).push(e);
}
function insertField(token: string | null) {
  const e = one.value;
  if (!e || !token) return;
  const box = textBox.value?.$el, text = e.texto ?? "";
  const from = box?.selectionStart ?? text.length, to = box?.selectionEnd ?? text.length;
  e.texto = text.slice(0, from) + token + text.slice(to);
  void nextTick(() => { box?.focus(); box?.setSelectionRange(from + token.length, from + token.length); });
}
function addPage() { commit(); design.value.paginas.push({ elementos: [] }); page.value = design.value.paginas.length - 1; selection.value = []; }
function dropPage() { commit(); removePage(design.value, page.value); page.value = Math.min(page.value, design.value.paginas.length - 1); selection.value = []; }

// ------------------------------------------------------------------ ratón y teclado
let stop: (() => void) | undefined;
function track(event: PointerEvent, move: (dx: number, dy: number) => void) {
  stop?.();
  commit();
  dragging = true;
  const x = event.clientX, y = event.clientY;
  const onMove = (next: PointerEvent) => { if (next.pointerId === event.pointerId) move((next.clientX - x) / px.value, (next.clientY - y) / px.value); };
  stop = () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); dragging = false; stop = undefined; commit(); };
  const end = (next: PointerEvent) => { if (next.pointerId === event.pointerId) stop?.(); };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}
let pointing = false;
function onFocus(e: SheetElement) { if (!pointing && !props.readonly && !selection.value.includes(e.id)) selection.value = [e.id]; }
function startMove(event: PointerEvent, e: SheetElement) {
  if (props.readonly || event.button !== 0) return;
  pointing = true;
  setTimeout(() => { pointing = false; });
  if (event.ctrlKey || event.metaKey || event.shiftKey) { selection.value = selection.value.includes(e.id) ? selection.value.filter((id) => id !== e.id) : [...selection.value, e.id]; return; }
  if (!selection.value.includes(e.id)) selection.value = [e.id];
  const items = picked.value.filter((x) => !x.locked).map((x) => ({ x, left: x.xMm, top: x.yMm }));
  if (items.length) track(event, (dx, dy) => items.forEach((i) => { i.x.xMm = snap(i.left + dx, step.value); i.x.yMm = snap(i.top + dy, step.value); fit(i.x, design.value); }));
}
function startResize(event: PointerEvent, e: SheetElement) {
  const w = e.wMm, h = e.hMm;
  track(event, (dx, dy) => {
    e.wMm = Math.min(size.value.w - e.xMm, Math.max(e.tipo === "linea" ? 0.5 : 2, snap(w + dx, step.value)));
    e.hMm = Math.min(size.value.h - e.yMm, Math.max(e.tipo === "linea" ? 0.5 : 2, snap(h + dy, step.value)));
  });
}
function nudge(event: KeyboardEvent) {
  const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key];
  if (!by || props.readonly) return;
  event.preventDefault();
  const n = event.shiftKey ? 5 : step.value || 0.5;
  picked.value.filter((e) => !e.locked).forEach((e) => { e.xMm += by[0] * n; e.yMm += by[1] * n; fit(e, design.value); });
}
function shortcuts(event: KeyboardEvent) {
  if (props.readonly || (event.target as HTMLElement).closest("input, textarea, [role=combobox], [role=listbox]")) return;
  const key = event.key.toLowerCase(), ctrl = event.ctrlKey || event.metaKey;
  if ((key === "delete" || key === "backspace") && selection.value.length && !anyLocked.value) remove();
  else if (ctrl && key === "d" && selection.value.length) copy();
  else if (ctrl && key === "z" && !event.shiftKey) undo();
  else if (ctrl && (key === "y" || key === "z")) redo();
  else return;
  event.preventDefault();
}

// ------------------------------------------------------------------ imágenes fijas
const pictures = reactive<Record<string, string>>({});
async function loadPicture(id: string) {
  if (pictures[id] !== undefined) return;
  pictures[id] = "";
  try { pictures[id] = URL.createObjectURL(await sheetsApi.image(id)); } catch { /* se ve el marcador de posición */ }
}
watch(() => allElements(design.value).filter((e) => e.origen === "fija" && e.recurso).map((e) => e.recurso!).join(), (ids) => ids.split(",").filter(Boolean).forEach((id) => void loadPicture(id)), { immediate: true });
async function upload(event: { files: File | File[] }) {
  const file = Array.isArray(event.files) ? event.files[0] : event.files, target = one.value?.id;
  if (!file || !target) return;
  try {
    const id = await sheetsApi.uploadImage(file);
    const e = allElements(design.value).find((x) => x.id === target);
    if (e) e.recurso = id;
  } catch (error) {
    toast.add({ severity: "error", summary: "Imagen", detail: sheetMessage(error), life: 6000 });
  }
}

// ------------------------------------------------------------------ aspecto
const pt = (n: number) => `${(n * 25.4 / 72) * px.value}px`;
function boxStyle(e: SheetElement): CSSProperties {
  const border = e.borde || (e.tipo === "rect" && !e.fondo) ? `${(e.grosorMm ?? 0.25) * px.value}px solid ${e.borde ?? "#000"}` : undefined;
  const base: CSSProperties = { left: `${e.xMm * px.value}px`, top: `${e.yMm * px.value}px`, width: `${e.wMm * px.value}px`, height: `${e.hMm * px.value}px` };
  if (e.tipo === "linea") {
    const thick = `${Math.max(1, (e.grosorMm ?? 0.3) * px.value)}px`, vertical = e.hMm > e.wMm;
    return { ...base, background: `linear-gradient(${e.color ?? "#000"}, ${e.color ?? "#000"}) center / ${vertical ? `${thick} 100%` : `100% ${thick}`} no-repeat` };
  }
  return { ...base, background: e.fondo, border };
}
function textStyle(e: SheetElement): CSSProperties {
  const pad = (e.rellenoMm ?? (e.fondo || e.borde ? 25.4 / 72 : 0)) * px.value;
  return { fontSize: pt(e.fontPt ?? 10), fontWeight: e.bold ? 700 : 400, fontStyle: e.italic ? "italic" : "normal", color: e.color ?? "#000", padding: `${pad}px`,
    textAlign: ({ izquierda: "left", centro: "center", derecha: "right" } as const)[e.alinear ?? "izquierda"], alignContent: ({ arriba: "start", medio: "center", abajo: "end" } as const)[e.vertical ?? "arriba"] };
}
const tableStyle = (e: SheetElement): CSSProperties => ({ fontSize: pt(e.fontPt ?? 10), color: e.color ?? "#000", "--pad": `${(e.rellenoMm ?? 1.2) * px.value}px`, "--rule": e.borde ?? "#D0D5DD", fontWeight: e.bold ? 700 : 400 } as CSSProperties);
const paperStyle = computed<CSSProperties>(() => ({ width: `${size.value.w * px.value}px`, height: `${size.value.h * px.value}px`, backgroundSize: `${(step.value || 5) * px.value * (step.value === 1 ? 5 : 1)}px ${(step.value || 5) * px.value * (step.value === 1 ? 5 : 1)}px` }));
const rulerStyle = (axis: "x" | "y"): CSSProperties => ({ [axis === "x" ? "width" : "height"]: `${(axis === "x" ? size.value.w : size.value.h) * px.value}px`, backgroundImage: `repeating-linear-gradient(${axis === "x" ? "90deg" : "180deg"}, var(--p-surface-400) 0 1px, transparent 1px ${5 * px.value}px)` });
function fitWidth() { if (viewport.value) zoom.value = Math.max(40, Math.min(200, Math.floor(((viewport.value.clientWidth - 72) / (size.value.w * 96 / 25.4)) * 100))); }

/** Lleva a un elemento desde un aviso de la vista previa. */
function locate(id: string) {
  const at = design.value.paginas.findIndex((p) => p.elementos.some((e) => e.id === id));
  if (at >= 0) page.value = at;
  selection.value = [id];
}
defineExpose({ locate });
onMounted(() => void nextTick(() => { fitWidth(); if (zoom.value > 100) zoom.value = 100; }));
onBeforeUnmount(() => { stop?.(); clearTimeout(timer); Object.values(pictures).filter(Boolean).forEach((u) => URL.revokeObjectURL(u)); });
</script>

<style scoped>
.ds { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: 0.75rem; }
.ds-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.25rem; }
.ds-group { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.ds-into { display: flex; align-items: center; gap: 0.5rem; }
.ds-into label { color: var(--p-text-muted-color); font-size: 0.85rem; }
.ds-work { display: grid; grid-template-columns: minmax(0, 1fr) 320px; flex: 1 1 auto; min-height: 0; gap: 1rem; }
.ds-readonly .ds-work { grid-template-columns: minmax(0, 1fr); }
.ds-editor { display: flex; flex-direction: column; min-width: 0; min-height: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; overflow: hidden; }
.ds-view { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.4rem 1rem; padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--p-content-border-color); }
.ds-pages, .ds-zoom { display: flex; align-items: center; gap: 0.25rem; }
.ds-pct { min-width: 3.2rem; font-size: 0.85rem; text-align: center; font-variant-numeric: tabular-nums; }
.ds-pos { color: var(--p-text-muted-color); font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.ds-viewport { flex: 1 1 auto; min-height: 260px; overflow: auto; padding: 1rem; background: var(--p-surface-200); }
.ds-sheet { position: relative; margin: 0 auto; }
.ds-ruler { position: absolute; background-color: var(--p-surface-0); color: var(--p-text-muted-color); font: 9px/1 Arial, sans-serif; user-select: none; }
.ds-ruler-x { top: 0; left: 24px; height: 20px; background-position: 0 100%; background-size: 100% 6px; background-repeat: no-repeat; }
.ds-ruler-y { top: 24px; left: 0; width: 20px; background-position: 100% 0; background-size: 6px 100%; background-repeat: no-repeat; }
.ds-ruler span { position: absolute; }
.ds-ruler-x span { top: 3px; transform: translateX(-50%); }
.ds-ruler-y span { left: 2px; transform: translateY(-50%); }
.ds-paper { position: absolute; top: 24px; left: 24px; background-color: #fff; background-image: linear-gradient(#eef1f5 1px, transparent 1px), linear-gradient(90deg, #eef1f5 1px, transparent 1px); box-shadow: 0 2px 10px rgb(0 0 0 / 0.18); overflow: hidden; isolation: isolate; }
.ds-band { position: absolute; left: 0; right: 0; background: rgb(156 193 10 / 0.05); pointer-events: none; }
.ds-band-top { top: 0; border-bottom: 1px dashed #b9cf6a; }
.ds-band-bottom { bottom: 0; border-top: 1px dashed #b9cf6a; }
.ds-band small { position: absolute; right: 4px; color: #7c9426; font: 10px/1.4 Arial, sans-serif; }
.ds-band-top small { bottom: 0; }
.ds-band-bottom small { top: 0; }
.ds-margin { position: absolute; border: 1px dashed #cbd5e1; pointer-events: none; }
.ds-el { position: absolute; box-sizing: border-box; cursor: grab; outline: 1px dashed transparent; outline-offset: 1px; touch-action: none; user-select: none; font-family: Arial, "Liberation Sans", sans-serif; }
.ds-readonly .ds-el { cursor: default; }
.ds-el:not(.on):hover { outline-color: #94a3b8; }
.ds-el.on, .ds-el:focus-visible { outline: 2px solid var(--p-primary-color); z-index: 1; }
.ds-el.locked { cursor: default; }
.ds-text { display: block; box-sizing: border-box; width: 100%; height: 100%; line-height: 1.2; white-space: pre-wrap; overflow-wrap: anywhere; }
.ds-field { border-radius: 2px; background: rgb(156 193 10 / 0.18); }
.ds-unknown { background: rgb(220 38 38 / 0.15); color: #b91c1c; }
.ds-image { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.25rem; width: 100%; height: 100%; border: 1px dashed #b9cf6a; background: rgb(156 193 10 / 0.08); color: #5d7312; font-size: 11px; text-align: center; overflow: hidden; }
.ds-el img { width: 100%; height: 100%; object-fit: contain; pointer-events: none; }
.ds-el table { width: 100%; border-collapse: collapse; line-height: 1.2; table-layout: fixed; }
.ds-el th, .ds-el td { padding: var(--pad); border-bottom: 1px solid var(--rule); text-align: left; overflow-wrap: anywhere; }
.ds-el th { font-weight: 700; }
.ds-el th:first-child { width: 50%; }
.ds-el:has(table) { overflow: hidden; box-shadow: inset 0 0 0 1px rgb(148 163 184 / 0.35); }
.ds-handle { position: absolute; right: -6px; bottom: -6px; width: 12px; height: 12px; padding: 0; border: 2px solid var(--p-primary-color); border-radius: 3px; background: #fff; cursor: nwse-resize; touch-action: none; }
.ds-props { display: flex; flex-direction: column; gap: 0.6rem; min-height: 0; overflow-y: auto; padding: 0.85rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.ds-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.ds-head b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ds-head > div { display: flex; flex: none; }
.ds-hint { margin: 0; color: var(--p-text-muted-color); font-size: 0.8rem; }
.ds-align { display: flex; justify-content: space-between; border: 1px solid var(--p-content-border-color); border-radius: 8px; }
.ds-align :deep(.p-button) { padding: 0.4rem 0.35rem; }
.ds-ico { position: relative; display: flex; gap: 2px; width: 16px; height: 16px; border: 0 solid currentColor; }
.ds-ico i { background: currentColor; opacity: 0.75; border-radius: 1px; }
.ds-ico[data-a="left"], .ds-ico[data-a="center"], .ds-ico[data-a="right"] { flex-direction: column; justify-content: center; }
.ds-ico[data-a="left"] { align-items: flex-start; border-left-width: 2px; padding-left: 2px; }
.ds-ico[data-a="right"] { align-items: flex-end; border-right-width: 2px; padding-right: 2px; }
.ds-ico[data-a="center"] { align-items: center; }
.ds-ico[data-a="left"] i, .ds-ico[data-a="center"] i, .ds-ico[data-a="right"] i { width: 11px; height: 4px; }
.ds-ico[data-a="left"] i:last-child, .ds-ico[data-a="center"] i:last-child, .ds-ico[data-a="right"] i:last-child { width: 6px; }
.ds-ico[data-a="top"], .ds-ico[data-a="middle"], .ds-ico[data-a="bottom"] { justify-content: center; }
.ds-ico[data-a="top"] { align-items: flex-start; border-top-width: 2px; padding-top: 2px; }
.ds-ico[data-a="bottom"] { align-items: flex-end; border-bottom-width: 2px; padding-bottom: 2px; }
.ds-ico[data-a="middle"] { align-items: center; }
.ds-ico[data-a="top"] i, .ds-ico[data-a="middle"] i, .ds-ico[data-a="bottom"] i { width: 4px; height: 11px; }
.ds-ico[data-a="top"] i:last-child, .ds-ico[data-a="middle"] i:last-child, .ds-ico[data-a="bottom"] i:last-child { height: 6px; }
.ds-ico[data-a="distributeX"] { justify-content: space-between; align-items: center; border-width: 0 2px; padding: 0 2px; }
.ds-ico[data-a="distributeX"] i { width: 2px; height: 10px; }
.ds-ico[data-a="distributeY"] { flex-direction: column; justify-content: space-between; align-items: center; border-width: 2px 0; padding: 2px 0; }
.ds-ico[data-a="distributeY"] i { width: 10px; height: 2px; }
.ds-form { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0.7rem; }
.ds-form.dim { opacity: 0.55; }
.ds-f { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
.ds-f > label { color: var(--p-text-muted-color); font-size: 0.8rem; }
.ds-f :deep(input) { min-width: 0; width: 100%; }
.ds-f :deep(.p-colorpicker-preview) { width: 1.75rem; border: 1px solid var(--p-form-field-border-color); }
.ds :deep(.p-togglebutton:not(.p-togglebutton-checked, .p-disabled)) { color: var(--p-text-color); }
.full { grid-column: 1 / -1; }
.ds-inline { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
.ds-checks { display: grid; gap: 0.45rem; }
.ds-checks label { display: flex; align-items: center; gap: 0.5rem; font-size: 0.88rem; }
.ds-list { display: flex; flex-direction: column; gap: 0.25rem; }
.ds-list button { display: flex; align-items: center; gap: 0.4rem; padding: 0.45rem 0.6rem; border: 1px solid var(--p-content-border-color); border-radius: 6px; background: none; color: inherit; font: inherit; font-size: 0.85rem; text-align: left; cursor: pointer; }
.ds-list button:hover { background: var(--p-surface-100); }
@media (max-width: 960px) { .ds-work { grid-template-columns: minmax(0, 1fr); overflow-y: auto; } .ds-props { overflow: visible; } }
.ds-data { table-layout: fixed; }
.ds-data th, .ds-data td { width: auto !important; }
.ds-cols { display: grid; gap: 0.6rem; margin: 0; padding: 0; list-style: none; }
.ds-cols li { display: grid; grid-template-columns: minmax(0, 1fr) 4rem auto; gap: 0.3rem; padding-bottom: 0.6rem; border-bottom: 1px solid var(--p-content-border-color); }
.ds-cols li > :first-child { grid-column: 1 / -1; }
.ds-cols span { display: inline-flex; }
</style>
