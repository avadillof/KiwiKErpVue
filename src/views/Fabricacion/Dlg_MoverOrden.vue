<template>
  <Dialog v-model:visible="visible" modal :header="`Mover ${orderCode} a otro día`" :style="{ width: 'min(860px, 97vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving" class="kiwik-dialog">
    <div class="mv">
      <div class="mv-pick">
        <SelectButton v-model="scope" :options="scopes" optionLabel="label" optionValue="value" :allowEmpty="false" :disabled="saving" aria-label="Órdenes que se van a mover" />
      </div>
      <p class="mv-intro">
        {{ scope === "ORDER"
          ? "Se reprograman las fases sin empezar de esta orden. El cambio debe respetar la hoja de ruta y los días previstos de las demás órdenes."
          : "Se reprograma el árbol de fabricación, incluida la principal y las órdenes hijas, a partir del día elegido." }}
      </p>
      <div class="mv-pick">
        <FloatLabel variant="on">
          <DatePicker v-model="day" inputId="mvDay" dateFormat="dd/mm/yy" showIcon iconDisplay="input" :minDate="minDay" :maxDate="maxDay" :disabled="saving" @update:modelValue="asap = false" />
          <label for="mvDay">Empezar a partir del</label>
        </FloatLabel>
        <Button label="Lo antes posible" icon="pi pi-bolt" size="small" severity="secondary" :outlined="!asap" :aria-pressed="asap" :disabled="saving" @click="chooseAsap" />
      </div>

      <Message v-if="error" severity="error" :closable="false">
        <div class="mv-error">
          <span>{{ error }}</span>
          <Button v-if="chosen !== null" label="Recalcular vista previa" icon="pi pi-refresh" text size="small" @click="refreshPreview" />
        </div>
      </Message>
      <div v-if="loading" class="mv-wait" aria-busy="true"><Skeleton height="2.4rem" /><Skeleton height="7rem" /></div>
      <div v-else-if="!result && !error" class="mv-empty"><i class="pi pi-calendar" aria-hidden="true"></i> Elige un día para ver qué cambia. No se guarda nada hasta que confirmes.</div>
      <template v-else-if="result">
        <Message v-if="result.conflicts.length" severity="error" icon="pi pi-ban" :closable="false">
          <div>
            <b>No se puede mover solo esta orden.</b>
            <ul class="mv-conflicts"><li v-for="reason in result.conflicts" :key="reason">{{ reason }}</li></ul>
          </div>
        </Message>
        <Message v-if="result.lost.length" severity="error" icon="pi pi-ban" :closable="false"><b>No se puede mover a ese día.</b> El plan se quedaría sin hueco para: {{ result.lost.slice(0, 4).join("; ") }}<template v-if="result.lost.length > 4"> y {{ result.lost.length - 4 }} más</template>.</Message>
        <Message v-else-if="result.late.length" severity="warn" icon="pi pi-exclamation-triangle" :closable="false"><b>{{ result.late.length === 1 ? "Una orden incumpliría su fecha" : `${result.late.length} órdenes incumplirían su fecha` }}:</b> {{ result.late.slice(0, 6).join(", ") }}<template v-if="result.late.length > 6"> y {{ result.late.length - 6 }} más</template>.</Message>
        <Message v-else-if="!result.conflicts.length" severity="success" icon="pi pi-check-circle" :closable="false">Ninguna orden empeora respecto a su fecha objetivo.</Message>
        <Message v-for="text in result.warnings" :key="text" severity="info" icon="pi pi-info-circle" :closable="false">{{ text }} El plan pondrá esas fases después.</Message>

        <section v-for="group in groups" :key="group.title" class="mv-group">
          <h3>{{ group.title }} <small>{{ group.hint }}</small></h3>
          <DataTable :value="group.rows" size="small" dataKey="orderId" :rowClass="(row: MoveChange) => (row.getsLate ? 'mv-late' : '')">
            <Column header="Orden"><template #body="{ data }"><b>{{ data.orderCode }}</b><small>{{ data.productCode }}</small></template></Column>
            <Column header="Empieza"><template #body="{ data }"><span class="mv-was">{{ when(data.startBefore) }}</span><i class="pi pi-arrow-right" aria-label="pasa a"></i><b>{{ when(data.startAfter) }}</b></template></Column>
            <Column header="Termina"><template #body="{ data }"><span class="mv-was">{{ when(data.finishBefore) }}</span><i class="pi pi-arrow-right" aria-label="pasa a"></i><b>{{ when(data.finishAfter) }}</b><small>{{ shiftText(data.deltaMinutes) }}</small></template></Column>
            <Column header="Objetivo"><template #body="{ data }"><span>{{ data.targetDate ? date(data.targetDate) : "Sin fecha" }}</span><Tag v-if="data.targetDate" :value="data.lateDaysAfter ? `${data.lateDaysAfter} ${data.lateDaysAfter === 1 ? 'día' : 'días'} tarde` : 'A tiempo'" :severity="data.lateDaysAfter ? 'danger' : 'success'" /></template></Column>
          </DataTable>
        </section>
        <p v-if="!result.conflicts.length && !result.lost.length" class="mv-note">
          <template v-if="scope === 'ORDER'">Las demás órdenes conservan sus días previstos.</template>
          <template v-else-if="!others.length">Ninguna otra orden cambia.</template>
        </p>
        <p v-if="result.keptPhases" class="mv-note"><i class="pi pi-lock" aria-hidden="true"></i> {{ result.keptPhases === 1 ? "1 fase ya empezada o terminada no se mueve." : `${result.keptPhases} fases ya empezadas o terminadas no se mueven.` }}</p>
        <label v-if="result.late.length && !result.lost.length && !result.conflicts.length" class="mv-accept" for="mvAccept"><Checkbox v-model="accept" inputId="mvAccept" binary :disabled="saving" /> He visto los retrasos y quiero mover la orden igualmente</label>
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button label="Mover la orden" icon="pi pi-calendar-clock" :loading="saving" :disabled="!canSave" @click="save" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { previewMove, saveMove, shiftText, type MoveChange, type MoveResult, type MoveScope } from "@/services/Fabricacion/orderMove";
import { ordMessage } from "@/services/Fabricacion/ordersApi";
import { toIsoDate } from "@/services/Fabricacion/simulatorApi";

const props = defineProps<{ orderId: number | null; orderCode: string }>();
const emit = defineEmits<{ (e: "moved", start: string | null): void }>();
const visible = defineModel<boolean>({ default: false });
const toast = useToast();

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const minDay = ref(startOfToday());
// El plan mira 60 días: más allá no habría dónde colocarla.
const maxDay = computed(() => { const d = new Date(minDay.value); d.setDate(d.getDate() + 55); return d; });
const day = ref<Date | null>(null);
const asap = ref(false);
const scope = ref<MoveScope>("ORDER");
const scopes = [
  { label: "Mover solo esta orden", value: "ORDER" },
  { label: "Mover el árbol completo", value: "TREE" },
];
const chosen = computed(() => (day.value ? toIsoDate(day.value) : asap.value ? "" : null));

const loading = ref(false);
const saving = ref(false);
const error = ref("");
const accept = ref(false);
const result = ref<MoveResult | null>(null);
const others = computed(() => result.value?.orders.filter((row) => !row.moved) ?? []);
const groups = computed(() => [
  { title: scope.value === "ORDER" ? "Orden seleccionada" : "Se mueven juntas", hint: `${result.value?.movedPhases ?? 0} fases sin empezar`, rows: result.value?.orders.filter((row) => row.moved) ?? [] },
  { title: "Otras órdenes que cambian", hint: "por el hueco que se libera o se ocupa", rows: others.value },
].filter((group) => group.rows.length));
const canSave = computed(() => result.value?.scope === scope.value && !loading.value && !saving.value
  && !result.value.conflicts.length && !result.value.lost.length && (!result.value.late.length || accept.value));

const date = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const when = (iso: string | null) => (iso ? `${date(iso)} ${iso.slice(11, 16)}` : "sin hueco");

function chooseAsap() {
  day.value = null;
  asap.value = true;
}

let turn = 0;
async function refreshPreview() {
  const value = chosen.value;
  const selectedScope = scope.value;
  const mine = ++turn;
  result.value = null;
  accept.value = false;
  error.value = "";
  if (value === null || !props.orderId || !visible.value) { loading.value = false; return; }
  loading.value = true;
  try {
    const data = await previewMove(props.orderId, value || null, selectedScope);
    if (data.scope !== selectedScope) throw new Error("El servidor no admite todavía este modo de reprogramación.");
    if (mine === turn) result.value = data;
  } catch (e) {
    if (mine === turn) error.value = ordMessage(e) || "No se pudo calcular el cambio.";
  } finally {
    if (mine === turn) loading.value = false;
  }
}
watch([chosen, scope, () => props.orderId], refreshPreview);
watch(visible, (open) => {
  turn++;
  if (!open) return;
  minDay.value = startOfToday();
  day.value = null;
  asap.value = false;
  scope.value = "ORDER";
  result.value = null;
  error.value = "";
  loading.value = false;
});

async function save() {
  if (!props.orderId || chosen.value === null || !canSave.value) return;
  saving.value = true;
  error.value = "";
  try {
    const data = await saveMove(props.orderId, chosen.value || null, scope.value, accept.value);
    const start = data.movedStart;
    toast.add({ severity: "success", summary: "Orden movida", detail: start ? `Empieza el ${when(start)}` : undefined, life: 4500 });
    visible.value = false;
    emit("moved", start);
  } catch (e) {
    result.value = null;
    error.value = ordMessage(e) || "No se pudo mover la orden.";
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.mv { display: grid; gap: 14px; }
.mv-intro, .mv-note { margin: 0; color: #48566a; line-height: 1.5; }
.mv-pick { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.mv-error { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
.mv-wait { display: grid; gap: 10px; }
.mv-empty { padding: 22px; border: 1px dashed #cfd8c6; border-radius: 10px; color: #48566a; text-align: center; }
.mv-group h3 { margin: 0 0 6px; font-size: .95rem; }
.mv-group h3 small { color: #56637a; font-weight: 400; }
.mv-group :deep(td small) { display: block; color: #56637a; }
.mv-group :deep(td .pi-arrow-right) { margin: 0 6px; color: #7f8ea3; font-size: .72rem; }
.mv-group :deep(td .p-tag) { margin-left: 8px; }
.mv-group :deep(tr.mv-late > td) { background: #fff4f1; }
.mv-conflicts { margin: 4px 0 0; padding-inline-start: 18px; }
.mv-was { color: #56637a; }
.mv-accept { display: flex; align-items: center; gap: 8px; font-weight: 600; cursor: pointer; }
</style>
