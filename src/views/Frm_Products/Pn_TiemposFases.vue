<template>
  <div>
    <div class="tf-top">
    <p class="tf-legend" aria-hidden="true"><span><i class="tf-key"></i>De la revisión</span><span><i class="tf-key own"></i>Propio de esta pieza</span><span><i class="tf-key pending"></i>Sin definir</span></p>
    <Button v-if="blanks.length && !loading" :label="`Poner a 0 los ${blanks.length} que faltan`" icon="pi pi-eraser" size="small" outlined severity="secondary" type="button" @click="askZero" />
    </div>
    <DataTable :value="rows" :loading="loading" dataKey="operationId" scrollable class="tf-table" :rowClass="(row: Fase) => (row.enabled ? '' : 'tf-off')">
      <template #empty><div class="p-4 text-center text-color-secondary">La revisión seleccionada todavía no tiene fases.</div></template>
      <ColumnGroup type="header">
        <HeaderRow><Column header="Fase" :rowspan="2" frozen /><Column header="Duración" :colspan="2" headerClass="tf-group" /><Column header="De esa duración, en ensayo" :colspan="2" headerClass="tf-group" /><Column header="Después" :colspan="2" headerClass="tf-group" /></HeaderRow>
        <HeaderRow><Column v-for="c in COLUMNS" :key="c.key" :header="c.header" :headerClass="c.first ? 'tf-sub tf-first' : 'tf-sub'" /></HeaderRow>
      </ColumnGroup>
      <Column frozen style="min-width: 17rem">
        <template #body="{ data }">
          <div class="tf-phase">
            <span class="tf-name"><b class="tf-number">{{ data.sequence }}</b><b>{{ data.phaseCode }}</b><label v-if="data.optional" :for="`tf-on-${data.operationId}`"><Checkbox :modelValue="data.enabled" binary :inputId="`tf-on-${data.operationId}`" size="small" @update:modelValue="emit('enable', data, $event)" />{{ data.enabled ? "Opcional, se aplica" : "Opcional, no se aplica" }}</label></span>
            <span class="tf-text">{{ data.description || data.phaseDescription }}</span>
            <PruebasFase :tests="testsOf(tests, data.phaseCode, data.sequence)" compact />
            <Message v-if="problem(data)" severity="error" size="small" variant="simple">{{ problem(data) }}</Message>
          </div>
        </template>
      </Column>
      <Column v-for="c in COLUMNS" :key="c.key" :bodyClass="c.first ? 'tf-first' : undefined" style="width: 8.2rem; min-width: 7rem">
        <template #body="{ data }">
          <div class="tf-cell" :class="state(data, c)">
            <InputNumber :modelValue="value(data, c.key)" :min="0" :maxFractionDigits="3" locale="es-ES" suffix=" min" size="small" fluid :placeholder="c.test ? '—' : 'Sin definir'" :disabled="!data.enabled" :invalid="c.test && !!problem(data)" :aria-label="`${c.name}, fase ${data.sequence}`" @update:modelValue="emit('change', data, c.key, $event)" />
            <Button v-if="data[c.key] !== null" icon="pi pi-undo" text rounded size="small" severity="secondary" :disabled="!data.enabled" v-tooltip.top="'Volver al valor de la revisión'" :aria-label="`Volver al valor de la revisión: ${c.name}, fase ${data.sequence}`" @click="emit('change', data, c.key, null)" />
          </div>
        </template>
      </Column>
      <template #footer><slot name="footer" /></template>
    </DataTable>
  </div>
</template>

<script lang="ts">
export type Key = "setupMinutes" | "unitMinutes" | "testFixedMinutes" | "testUnitMinutes" | "waitMinutes" | "subcontractMinutes";
export type FaseTiempos = { operationId: number; sequence: number; phaseCode: string; phaseDescription: string; description: string; optional: boolean; enabled: boolean } & Record<Key, number | null>;
</script>

<script setup lang="ts" generic="Fase extends FaseTiempos">
import { computed } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import ColumnGroup from "primevue/columngroup";
import DataTable from "primevue/datatable";
import InputNumber from "primevue/inputnumber";
import Message from "primevue/message";
import HeaderRow from "primevue/row";
import { useConfirm } from "primevue/useconfirm";
import { testsOf, type PhaseTest } from "@/services/Calidad/phaseTests";
import PruebasFase from "../Calidad/Pn_PruebasFase.vue";

/** Tiempos de cada fase para una pieza. Solo pinta y avisa de los cambios: los valores y sus reglas son de la ficha. */
const props = defineProps<{ rows: Fase[]; loading: boolean; tests: PhaseTest[]; value: (row: Fase, key: Key) => number | null; problem: (row: Fase) => string }>();
const emit = defineEmits<{ change: [row: Fase, key: Key, value: number | null]; enable: [row: Fase, value: boolean] }>();
const COLUMNS: { key: Key; header: string; name: string; test?: boolean; first?: boolean }[] = [
  { key: "setupMinutes", header: "Preparación por lote", name: "Preparación por lote", first: true }, { key: "unitMinutes", header: "Por unidad", name: "Tiempo por unidad" },
  { key: "testFixedMinutes", header: "Fijo", name: "Ensayo, fijo", test: true, first: true }, { key: "testUnitMinutes", header: "Por unidad", name: "Ensayo, por unidad", test: true },
  { key: "waitMinutes", header: "Espera", name: "Espera tecnológica", first: true }, { key: "subcontractMinutes", header: "Subcontratación", name: "Subcontratación" },
];
/** Propio, heredado o sin definir. El ensayo es opcional: vacío no es algo pendiente. */
const state = (row: Fase, c: (typeof COLUMNS)[number]) => (row[c.key] !== null ? "own" : props.value(row, c.key) !== null || c.test || !row.enabled ? "" : "pending");

/** Tiempos que suelen ser 0 y nadie ha escrito. El tiempo por unidad no entra: ahí un 0 casi siempre es un olvido. Tampoco la preparación si lleva un ensayo fijo dentro. */
const ZEROS: { key: Key; one: string }[] = [{ key: "setupMinutes", one: "preparación" }, { key: "waitMinutes", one: "espera" }, { key: "subcontractMinutes", one: "subcontratación" }];
const blanks = computed(() => props.rows.filter((row) => row.enabled).flatMap((row) => ZEROS.filter((z) => props.value(row, z.key) === null && !(z.key === "setupMinutes" && Number(props.value(row, "testFixedMinutes") ?? 0) > 0)).map((z) => ({ row, ...z }))));
const confirm = useConfirm();
function askZero() {
  const parts = ZEROS.map((z) => ({ ...z, n: blanks.value.filter((b) => b.key === z.key).length })).filter((z) => z.n).map((z) => `${z.n} de ${z.one}`);
  const unit = props.rows.filter((row) => row.enabled && props.value(row, "unitMinutes") === null).length;
  confirm.require({
    header: "Poner a 0 los tiempos sin definir", icon: "pi pi-eraser",
    message: `Se pondrán a 0 minutos ${new Intl.ListFormat("es-ES").format(parts)}. Lo ya definido no cambia.${unit ? ` Por unidad ${unit === 1 ? "queda 1" : `quedan ${unit}`} sin definir.` : ""} Se guarda al pulsar Guardar.`,
    acceptProps: { label: "Poner a 0", icon: "pi pi-check" }, rejectProps: { label: "Cancelar", severity: "secondary", text: true },
    accept: () => blanks.value.forEach((b) => emit("change", b.row, b.key, 0)),
  });
}
</script>

<style scoped>
.tf-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; min-height: 2.2rem; margin-bottom: 0.6rem; }
.tf-legend { display: flex; flex-wrap: wrap; gap: 0.3rem 1.2rem; margin: 0; color: var(--p-text-muted-color); font-size: 0.85rem; }
.tf-legend span { display: inline-flex; align-items: center; gap: 0.4rem; }
.tf-key { width: 1.5rem; height: 0.9rem; border: 1px solid var(--p-content-border-color); border-radius: 3px; background: var(--p-content-background); }
.tf-key.own { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.tf-key.pending { border: 1px dashed var(--p-orange-400); background: var(--p-orange-50); }
.tf-table :deep(th), .tf-table :deep(td) { padding: 0.5rem 0.45rem; vertical-align: top; }
.tf-table :deep(th) { font-size: 0.85rem; }
.tf-table :deep(.tf-group) { border-left: 1px solid var(--p-content-border-color); border-bottom: 0; }
.tf-table :deep(.tf-sub) { padding-top: 0; color: var(--p-text-muted-color); font-weight: 500; }
.tf-table :deep(.tf-first) { border-left: 1px solid var(--p-content-border-color); }
.tf-table :deep(.tf-off .tf-text), .tf-table :deep(.tf-off .tf-name > b) { opacity: 0.55; }
.tf-phase { display: grid; gap: 0.2rem; }
.tf-name { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.55rem; }
.tf-name label { display: inline-flex; align-items: center; gap: 0.35rem; color: var(--p-text-muted-color); font-size: 0.82rem; cursor: pointer; }
.tf-number { padding: 0.1rem 0.4rem; border-radius: 0.35rem; background: #eaf3ce; color: #3c5312; }
.tf-text { color: var(--p-text-muted-color); font-size: 0.85rem; }
.tf-cell { position: relative; }
.tf-cell :deep(input) { text-align: right; }
.tf-cell.own :deep(input) { padding-right: 2.1rem !important; border-color: var(--p-primary-color); background: var(--p-primary-50); font-weight: 700; }
.tf-cell.pending :deep(input) { border: 1px dashed var(--p-orange-400); background: var(--p-orange-50); }
.tf-cell.pending :deep(input::placeholder) { color: var(--p-orange-700); }
.tf-cell > .p-button { position: absolute; top: 50%; right: 0.15rem; width: 1.7rem; height: 1.7rem; transform: translateY(-50%); }
</style>
