<template>
  <Dialog v-model:visible="visible" modal header="Imprimir etiquetas de serie" class="kiwik-dialog" :style="{ width: 'min(640px, 94vw)' }">
    <div class="grid">
      <div class="col-12"><label>Plantilla</label>
        <Select :loading="loading" :disabled="loading" v-model="templateId" :options="templates" optionLabel="nombre" optionValue="id" class="w-full" size="small" />
      </div>
      <div class="col-12"><label>Copias por serie</label><InputNumber v-model="copies" :min="1" :max="20" class="w-full" size="small" /></div>
    </div>
    <p class="count"><i class="pi pi-tag"></i> {{ items.length }} serie(s) · {{ totalLabels }} etiqueta(s)<template v-if="missing.length"> · sin datos: {{ missing.join(', ') }}</template></p>
    <ul v-if="items.length" class="serial-list">
      <li v-for="item in items" :key="item.code"><b>{{ item.code }}</b> <span>{{ item.productCode }} · {{ item.productName }}</span></li>
    </ul>
    <PrinterControls ref="printer" language="ZPL" :zpl="zpl" />
    <small v-if="msg" class="msg" role="status">{{ msg }}</small>
    <template #footer>
      <div class="print-footer">
        <div class="kiwik-separator" />
        <div class="print-footer-actions">
          <Button label="Cerrar" text severity="secondary" @click="visible = false" />
          <Button label="Descargar .zpl" icon="pi pi-download" size="small" severity="secondary" :disabled="!zpl" @click="download" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import Dialog from 'primevue/dialog';
import Button from 'primevue/button';
import Select from 'primevue/select';
import InputNumber from 'primevue/inputnumber';
import PrinterControls from '../../../components/Printing/PrinterControls.vue';
import { LABEL_SAMPLE, withAttributeValues, type LabelTemplate } from '../../../libs/labels/labelTemplate';
import { buildZpl, downloadZpl } from '../../../libs/labels/zplGenerator';
import { loadTemplates, templateError } from '../../../services/Labels/labelTemplateService';
import { loadProductLabelAttributes } from '../../../services/Labels/labelAttributeService';
import { loadSerialLabelData, serialSample, type SerialLabelData } from '../../../services/Labels/serialLabelService';

/** Etiquetas de números de serie (con datos reales de Almacén y Fabricación). Se usa desde las series y desde el parte de fabricación. */
const props = defineProps<{ serials: string[]; autoPrint?: boolean }>();
const visible = defineModel<boolean>('visible', { default: false });

const templates = ref<LabelTemplate[]>([]);
const templateId = ref('');
const copies = ref(1);
const loading = ref(false);
const msg = ref('');
const items = ref<SerialLabelData[]>([]);
const attributes = ref<Record<string, Record<string, string>>>({});
let loadId = 0;
const printer = ref<{ print: () => Promise<void>; canPrint: () => boolean } | null>(null);

watch(visible, (open) => { if (open) void load(); else loadId++; });
async function load(): Promise<void> {
  const request = ++loadId;
  loading.value = true; msg.value = ''; items.value = []; attributes.value = {};
  try {
    const [rows, data] = await Promise.all([loadTemplates(), loadSerialLabelData(props.serials)]);
    if (request !== loadId) return;
    templates.value = rows;
    items.value = data;
    if (!rows.some((t) => t.id === templateId.value)) templateId.value = rows[0]?.id ?? '';
    if (!rows.length) msg.value = 'No hay plantillas. Crea una en Productos / Etiquetas.';
    attributes.value = await loadProductLabelAttributes(data.map((d) => d.productId));
    if (request === loadId && props.autoPrint && zpl.value) {
      await nextTick();
      // Una sola vez por apertura: si no hay impresora elegida, el diálogo queda abierto para imprimir a mano.
      if (printer.value?.canPrint()) await printer.value.print();
    }
  } catch (e) {
    if (request === loadId) msg.value = templateError(e);
  } finally {
    if (request === loadId) loading.value = false;
  }
}

const tpl = computed(() => templates.value.find((t) => t.id === templateId.value));
const missing = computed(() => props.serials.filter((code) => !items.value.some((i) => i.code === code)));
const totalLabels = computed(() => items.value.length * (copies.value || 1));
const zpl = computed(() => {
  const t = tpl.value;
  if (!t || !items.value.length) return '';
  const parts: string[] = [];
  for (const item of items.value) {
    const one = buildZpl(t, withAttributeValues({ ...LABEL_SAMPLE, ...serialSample(item) }, t, attributes.value[String(item.productId)]));
    for (let i = 0; i < Math.min(copies.value || 1, 20); i++) parts.push(one);
  }
  return parts.join('\n');
});
function download(): void {
  if (zpl.value) downloadZpl(`series_${new Date().toISOString().slice(0, 10)}`, zpl.value);
}
</script>

<style scoped>
.print-footer { width: 100%; }
.print-footer-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
label { font-size: .72rem; font-weight: 700; color: #6b7280; display: block; margin-bottom: 3px; }
.count { font-size: .8rem; color: #42560c; margin: 10px 0 4px; }
.serial-list { list-style: none; margin: 0 0 6px; padding: 0; max-height: 140px; overflow: auto; font-size: .78rem; border: 1px solid #e5e7eb; border-radius: 8px; }
.serial-list li { padding: 4px 10px; border-bottom: 1px dotted #e5e7eb; }
.serial-list li span { color: #6b7280; margin-left: 6px; }
.msg { color: #6b7280; font-size: .75rem; }
</style>
