<template>
  <Dialog v-model:visible="visible" modal header="Anular órdenes de fabricación" :style="{ width: 'min(1120px, 97vw)' }" :draggable="false" :closable="!cancelling" :closeOnEscape="!cancelling" class="kiwik-dialog">
    <div v-if="!preview && loading" class="abo-state" role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Calculando qué cambiaría…</div>
    <div v-else-if="!preview" class="abo-state">
      <Message severity="error" :closable="false">{{ error }}</Message>
      <Button label="Volver a calcular" icon="pi pi-refresh" outlined size="small" @click="load" />
    </div>
    <div v-else class="abo">
      <Message v-if="error" severity="error" :closable="false" icon="pi pi-exclamation-triangle">{{ error }}</Message>
      <div class="abo-summary">
        <div>
          <strong v-if="preview.orders.length">Se {{ preview.orders.length === 1 ? "anulará" : "anularán" }} {{ count(preview.orders.length, "orden", "órdenes") }} y {{ preview.orders.length === 1 ? "sus" : "todas sus" }} OT ({{ workOrders }})</strong>
          <strong v-else>Ninguna de estas órdenes se puede anular</strong>
          <small>Has elegido {{ scopeText }}. El stock, las series, los certificados, los pedidos y las compras no cambian.</small>
        </div>
        <span v-if="loading" class="abo-busy" role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Recalculando…</span>
      </div>

      <SeccionesFicha v-model="section" :sections="sections" fixedHeight class="abo-sections" :class="{ 'abo-stale': loading }">
        <template #orders>
          <div class="abo-table">
            <GenericDataTable :localRows="listed" :filterable="false" :showPaginator="listed.length > 25" :pageSize="25" :pageSizeOptions="[25, 50, 100]">
              <Column style="width: 52px">
                <template #body="{ data }"><Checkbox :modelValue="!removed.has(data.pkid)" binary :disabled="cancelling" :aria-label="`Anular ${data.code}`" @update:modelValue="toggle(data)" /></template>
              </Column>
              <Column field="code" header="Orden" style="width: 160px"><template #body="{ data }"><span class="abo-code" :class="{ off: removed.has(data.pkid) }">{{ data.code }}</span><small v-if="data.parentCode" class="abo-muted abo-block">Hija de {{ data.parentCode }}</small></template></Column>
              <Column field="productCode" header="Artículo" style="min-width: 190px"><template #body="{ data }"><strong>{{ data.productCode }}</strong><small v-if="data.productDescription" class="abo-muted abo-block">{{ data.productDescription }}</small></template></Column>
              <Column field="quantity" header="Cantidad" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ formatQuantity(data.quantity) }}</template></Column>
              <Column header="OT" style="width: 64px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ data.workOrders.length }}</template></Column>
              <Column header="Reservado" style="min-width: 130px"><template #body="{ data }">{{ data.reservations.length ? data.reservations.map((r: Reserved) => `${r.productCode} (${formatQuantity(r.quantity)})`).join(", ") : "—" }}</template></Column>
              <Column header="Pedido" style="min-width: 110px"><template #body="{ data }"><span v-for="sale in data.sales" :key="sale" class="abo-nowrap abo-block">{{ sale }}</span><template v-if="!data.sales.length">—</template></template></Column>
            </GenericDataTable>
          </div>
        </template>

        <template #excluded>
          <p v-if="!preview.excluded.length" class="abo-none"><i class="pi pi-check-circle" aria-hidden="true"></i>Todas las que has elegido se pueden anular.</p>
          <div v-else class="abo-table">
            <GenericDataTable :localRows="preview.excluded" :filterable="false" :showPaginator="preview.excluded.length > 25" :pageSize="25" :pageSizeOptions="[25, 50, 100]">
              <Column field="code" header="Orden" sortable style="width: 160px"><template #body="{ data }"><span class="abo-code">{{ data.code }}</span></template></Column>
              <Column field="kind" header="Situación" sortable style="width: 190px"><template #body="{ data }"><Tag :value="excludedKind(data.kind).label" :severity="excludedKind(data.kind).severity" /></template></Column>
              <Column header="Por qué" style="min-width: 300px"><template #body="{ data }"><span class="abo-wrap">{{ data.reason }}</span></template></Column>
            </GenericDataTable>
          </div>
        </template>

        <template #related-actions>
          <Button v-if="addable.length > 1" :label="`Anular también las ${addable.length}`" icon="pi pi-plus" size="small" outlined :disabled="loading || cancelling" @click="add(addable)" />
        </template>
        <template #related>
          <ul v-if="preview.children.length" class="abo-list">
            <li v-for="child in preview.children" :key="child.pkid">
              <div><strong>{{ child.code }}</strong> <span>{{ child.productCode }}</span><small class="abo-muted abo-block">Hija de {{ child.parentCode }}. {{ child.status === "CONFIRMED" ? "Seguirá en el taller aunque su madre se anule." : `${ORDER_STATUS_LABELS[child.status] ?? child.status}: se queda como está.` }}</small></div>
              <Button v-if="child.status === 'CONFIRMED' && !inExcluded(child.pkid)" label="Anular también" icon="pi pi-plus" size="small" text :disabled="loading || cancelling" @click="add([child.pkid])" />
              <small v-else-if="inExcluded(child.pkid)" class="abo-muted">No se puede anular</small>
            </li>
          </ul>
          <p v-else class="abo-none"><i class="pi pi-check-circle" aria-hidden="true"></i>Ninguna orden hija se queda en marcha.</p>
          <template v-if="pairs.length">
            <h4>Se anulan juntas, la madre primero</h4>
            <ul class="abo-list"><li v-for="pair in pairs" :key="pair.pkid"><div><strong>{{ pair.parentCode }}</strong> <i class="pi pi-arrow-right abo-muted" aria-label="y después"></i> <strong>{{ pair.code }}</strong></div></li></ul>
          </template>
        </template>

        <template #reservations>
          <p v-if="!preview.reservations.length" class="abo-none"><i class="pi pi-bookmark" aria-hidden="true"></i>Estas órdenes no tienen material reservado.</p>
          <ul v-else class="abo-list">
            <li v-for="item in preview.reservations" :key="item.productCode">
              <div><strong>{{ item.productCode }}</strong> <span>{{ item.productDescription }}</span><small class="abo-muted abo-block">{{ codes(item.orders) }}</small></div>
              <b class="abo-qty">{{ formatQuantity(item.quantity) }}</b>
            </li>
          </ul>
        </template>

        <template #sales>
          <p v-if="!preview.sales.length" class="abo-none"><i class="pi pi-shopping-cart" aria-hidden="true"></i>Ningún pedido de cliente depende de estas órdenes.</p>
          <ul v-else class="abo-list">
            <li v-for="item in preview.sales" :key="item.lineId">
              <div><strong>{{ item.orderCode }}</strong> <span>{{ item.customer }}</span><small class="abo-muted abo-block">{{ item.productCode }}, {{ codes(item.orders) }}<template v-if="item.deliveryDate">. Entrega el {{ day(item.deliveryDate) }}</template></small></div>
              <b class="abo-qty">{{ formatQuantity(item.quantity) }} sin cubrir</b>
            </li>
          </ul>
        </template>
      </SeccionesFicha>

      <Message v-if="preview.serials" severity="info" :closable="false" icon="pi pi-barcode">{{ count(preview.serials, "serie ya asignada para controles previos quedará bloqueada", "series ya asignadas para controles previos quedarán bloqueadas") }}. Lo ensayado se conserva.</Message>

      <div class="abo-reason">
        <label for="abo-reason">Motivo de la anulación <span aria-hidden="true">*</span></label>
        <Textarea id="abo-reason" v-model="reason" rows="2" maxlength="300" :disabled="!preview.orders.length || cancelling" placeholder="Por qué se anulan. Queda guardado en cada orden." />
        <small class="abo-muted">Al menos 5 caracteres. {{ reason.length }}/300</small>
      </div>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" :disabled="cancelling" @click="visible = false" />
          <Button :label="action" icon="pi pi-ban" severity="danger" :disabled="!ready" @click="confirmVisible = true" />
        </div>
      </div>
    </template>
  </Dialog>

  <Dialog v-model:visible="confirmVisible" modal header="Confirmar anulación" :style="{ width: 'min(500px, 95vw)' }" :draggable="false" :closable="!cancelling" :closeOnEscape="!cancelling" class="kiwik-dialog">
    <div v-if="preview" class="abo-confirm">
      <p>Vas a anular <strong>{{ count(preview.orders.length, "orden de fabricación", "órdenes de fabricación") }}</strong> y sus {{ workOrders }} OT. No se puede deshacer.</p>
      <p v-if="preview.sales.length">{{ count(new Set(preview.sales.map((s) => s.orderCode)).size, "pedido de cliente se queda", "pedidos de cliente se quedan") }} sin esa fabricación.</p>
      <p v-if="addable.length">{{ count(addable.length, "orden hija sigue", "órdenes hijas siguen") }} en el taller.</p>
      <label class="abo-check"><Checkbox v-model="understood" binary inputId="abo-understood" :disabled="cancelling" /> <span>He revisado la lista y quiero anularlas</span></label>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Volver" text severity="secondary" :disabled="cancelling" @click="confirmVisible = false" />
          <Button :label="action" icon="pi pi-ban" severity="danger" :loading="cancelling" :disabled="!understood || cancelling" @click="run" />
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
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import SeccionesFicha from "@/views/Frm_Products/Pn_SeccionesFicha.vue";
import { HrApiError } from "@/services/RecursosHumanos/hrApi";
import { formatQuantity, newRequestKey, ordMessage, ordPost, ORDER_STATUS_LABELS } from "@/services/Fabricacion/ordersApi";
import { cancelSections, count, excludedKind, workOrderCount, type CancelOrder, type CancelPreview, type CancelResult, type CancelScope } from "@/services/Fabricacion/bulkCancel";

type Reserved = CancelOrder["reservations"][number];
const visible = defineModel<boolean>("visible", { default: false });
const props = defineProps<{ scope: CancelScope | null }>();
const emit = defineEmits<{ cancelled: [result: CancelResult] }>();
const toast = useToast();

const preview = ref<CancelPreview | null>(null);
const loading = ref(false);
const error = ref("");
const reason = ref("");
const section = ref("orders");
const confirmVisible = ref(false);
const understood = ref(false);
const cancelling = ref(false);
/** Todo lo que ha estado en la selección. Lo que se desmarca sigue en la lista, para poder volver a marcarlo. */
const chosen = ref<number[] | null>(null);
const removed = ref(new Map<number, CancelOrder>());
// Una clave por vista previa: si la respuesta se pierde y se reintenta, el Back devuelve lo que ya hizo.
let requestKey = newRequestKey();
let turn = 0;

const workOrders = computed(() => (preview.value ? workOrderCount(preview.value) : 0));
const sections = computed(() => (preview.value ? cancelSections(preview.value, removed.value.size) : []));
const listed = computed(() => [...(preview.value?.orders ?? []), ...removed.value.values()]);
const pairs = computed(() => (preview.value?.orders ?? []).filter((o) => o.parentId && preview.value!.orders.some((m) => m.pkid === o.parentId)));
const inExcluded = (id: number) => !!preview.value?.excluded.some((o) => o.pkid === id);
const addable = computed(() => (preview.value?.children ?? []).filter((c) => c.status === "CONFIRMED" && !inExcluded(c.pkid)).map((c) => c.pkid));
const scopeText = computed(() => props.scope?.text ?? "");
const action = computed(() => (preview.value?.orders.length ? `Anular ${count(preview.value.orders.length, "orden", "órdenes")}` : "Anular órdenes"));
const ready = computed(() => !!preview.value?.token && !loading.value && !cancelling.value && reason.value.trim().length >= 5);
const codes = (list: string[]) => (list.length > 4 ? `${list.slice(0, 4).join(", ")} y ${list.length - 4} más` : list.join(", "));
const day = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

async function load() {
  const mine = ++turn;
  const ids = chosen.value?.filter((id) => !removed.value.has(id));
  if (ids && !ids.length) {
    // Se han desmarcado todas: no hay nada que preguntar.
    preview.value = { orders: [], excluded: [], reservations: [], sales: [], children: [], token: null };
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const found = await ordPost<CancelPreview>("/WebPreviewManufacturingOrdersCancellation", ids ? { ids } : { filter: props.scope?.filter });
    if (mine !== turn) return;
    preview.value = found;
    if (!chosen.value) chosen.value = [...found.orders, ...found.excluded].map((o) => o.pkid);
    requestKey = newRequestKey();
  } catch (e) {
    if (mine !== turn) return;
    error.value = ordMessage(e, "No se pudo calcular qué cambiaría.");
    if (preview.value) preview.value.token = null; // lo que hay en pantalla ya no sirve para confirmar
  } finally {
    if (mine === turn) loading.value = false;
  }
}

function toggle(order: CancelOrder) {
  if (removed.value.has(order.pkid)) removed.value.delete(order.pkid);
  else removed.value.set(order.pkid, order);
  error.value = "";
  void load();
}

function add(ids: number[]) {
  chosen.value = [...new Set([...(chosen.value ?? []), ...ids])];
  ids.forEach((id) => removed.value.delete(id));
  error.value = "";
  void load();
}

async function run() {
  const approved = preview.value;
  if (!approved?.token || cancelling.value || !understood.value) return;
  cancelling.value = true;
  error.value = "";
  try {
    const result = await ordPost<CancelResult>("/WebCancelManufacturingOrders", { ids: approved.orders.map((o) => o.pkid), token: approved.token, reason: reason.value.trim(), requestKey, confirm: true });
    toast.add({ severity: "success", summary: result.orders === 1 ? "Orden anulada" : `${result.orders} órdenes anuladas`, detail: result.reservations ? "Su material vuelve a estar libre." : undefined, life: 5000 });
    confirmVisible.value = false;
    visible.value = false;
    emit("cancelled", result);
  } catch (e) {
    confirmVisible.value = false;
    error.value = ordMessage(e, "No se pudieron anular las órdenes.");
    // Si el Back la ha rechazado, se recalcula. Si no ha contestado puede haberla hecho: se deja igual para que repetirla sea seguro.
    if (e instanceof HrApiError && e.status < 500) {
      error.value = `${error.value.replace(/ ?Recalcula[^.]*\./, "")} La lista ya está recalculada: revísala y vuelve a anular.`;
      void load();
    }
    else error.value = "No ha llegado la respuesta. Vuelve a pulsar «Anular»: si ya se habían anulado, no se repite.";
  } finally {
    cancelling.value = false;
  }
}

watch(confirmVisible, (open) => { if (open) understood.value = false; });
watch(visible, (open) => {
  if (!open) return;
  preview.value = null;
  chosen.value = props.scope?.ids ? [...props.scope.ids] : null;
  removed.value = new Map();
  reason.value = "";
  error.value = "";
  section.value = "orders";
  void load();
});
</script>

<style scoped>
.abo { display: grid; gap: 1rem; }
.abo-state { display: grid; justify-items: center; gap: 1rem; padding: 3rem 1rem; color: var(--p-text-muted-color); }
.abo-summary { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.abo-summary strong { display: block; font-size: 1.15rem; }
.abo-summary small { display: block; margin-top: 0.2rem; color: var(--p-text-muted-color); }
.abo-busy { flex: 0 0 auto; color: var(--p-text-muted-color); }
.abo-stale { opacity: 0.6; }
.abo .abo-sections { height: clamp(380px, 46dvh, 620px); }
.abo-table { height: calc(clamp(380px, 46dvh, 620px) - 118px); min-height: 230px; }
.abo-code { font-weight: 700; white-space: nowrap; }
.abo-code.off { color: var(--p-text-muted-color); font-weight: 400; }
.abo-block { display: block; }
.abo-muted { color: var(--p-text-muted-color); }
.abo-nowrap { white-space: nowrap; }
.abo-wrap { white-space: normal; }
.abo-none { display: grid; justify-items: center; gap: 0.75rem; margin: 2.5rem 0; color: var(--p-text-muted-color); }
.abo-none i { font-size: 1.6rem; }
.abo-list { margin: 0; padding: 0; list-style: none; }
.abo-list li { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.6rem 0; border-bottom: 1px solid var(--p-content-border-color); }
.abo-list li:last-child { border-bottom: 0; }
.abo-qty { flex: 0 0 auto; font-variant-numeric: tabular-nums; }
.abo h4 { margin: 1.25rem 0 0.25rem; font-size: 0.95rem; }
.abo-reason { display: grid; gap: 0.3rem; }
.abo-reason label { font-weight: 600; }
.abo-reason label span { color: var(--p-red-600); }
.abo-confirm p { margin: 0 0 0.75rem; line-height: 1.5; }
.abo-check { display: flex; align-items: center; gap: 0.6rem; padding: 0.75rem; border: 1px solid var(--p-content-border-color); border-radius: 8px; cursor: pointer; }
</style>
