<template>
  <Dialog v-model:visible="visible" modal :style="{ width: 'min(1100px, 97vw)' }" :draggable="false" :closable="!saving" class="kiwik-dialog" @show="load">
    <template #header>
      <div class="po-head">
        <span class="po-icon"><i class="pi pi-shopping-cart"></i></span>
        <div>
          <strong>Pedir lo que falta{{ order ? ` para ${order.code}` : "" }}</strong>
          <small>{{ order ? "Material de esta orden y de sus hijas" : "Material que falta para las fases bloqueadas" }}, agrupado por proveedor habitual</small>
        </div>
      </div>
    </template>

    <div class="dlg-scroll">
      <div v-if="loading" class="po-state"><i class="pi pi-spin pi-spinner"></i> Calculando lo que falta…</div>
      <div v-else-if="error" class="po-state po-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
      <template v-else-if="data">
        <p class="po-intro">
          <i class="pi pi-info-circle"></i>
          <span>
            El sistema calcula la cantidad: lo que {{ order ? "necesita la orden" : "necesitan las OF bloqueadas" }}, menos el stock disponible y menos lo que ya está pedido a proveedores.
            Se crearán <b>pedidos en borrador</b> (uno por proveedor): nada se envía hasta que Compras los revise y los confirme.
          </span>
        </p>

        <div v-if="!groups.length && !pending.length && !data.covered.length" class="po-state">
          <i class="pi pi-check-circle"></i> {{ order ? "No queda nada por comprar para esta orden." : "Ninguna fase está bloqueada por falta de material." }}
        </div>

        <section v-for="g in groups" :key="g.supplierId" class="po-group" :class="{ off: !g.include }">
          <header>
            <Checkbox v-model="g.include" binary :inputId="`inc-${g.supplierId}`" />
            <label :for="`inc-${g.supplierId}`"><i class="pi pi-building"></i> <strong>{{ g.supplierName }}</strong></label>
            <Tag :value="`${g.lines.length} ${g.lines.length === 1 ? 'artículo' : 'artículos'}`" severity="secondary" rounded />
            <small v-if="leadOf(g)" class="muted">entrega estimada en {{ leadOf(g) }} {{ leadOf(g) === 1 ? "día" : "días" }}</small>
          </header>
          <DataTable :value="g.lines" dataKey="productId" size="small" class="po-table">
            <Column header="Artículo" style="min-width: 220px">
              <template #body="{ data: l }">
                <strong>{{ l.code }}</strong> <Tag v-if="l.manual" value="Elegido por ti" severity="info" rounded />
                <br /><small class="muted">{{ l.description }}</small>
              </template>
            </Column>
            <Column header="Necesario" style="width: 100px"><template #body="{ data: l }">{{ q(l.needed) }}</template></Column>
            <Column header="En stock" style="width: 100px"><template #body="{ data: l }">{{ q(l.stock) }}</template></Column>
            <Column header="Ya pedido" style="width: 100px"><template #body="{ data: l }">{{ q(l.onOrder) }}</template></Column>
            <Column header="Falta" style="width: 90px"><template #body="{ data: l }"><b>{{ q(l.missing) }}</b></template></Column>
            <Column header="Pedir" style="width: 170px">
              <template #body="{ data: l }">
                <InputNumber v-model="l.qty" :min="0" :minFractionDigits="0" :maxFractionDigits="6" locale="es-ES" :disabled="!g.include || saving" class="po-qty" />
                <small v-if="l.adjustedToMinimum" class="po-min">Pedido mínimo del proveedor</small>
              </template>
            </Column>
            <Column header="Para" style="min-width: 130px"><template #body="{ data: l }"><small class="muted">{{ l.orders.join(", ") }}</small></template></Column>
            <Column header="" style="width: 60px">
              <template #body="{ data: l }"><Button v-if="l.manual" icon="pi pi-undo" text rounded severity="secondary" title="Quitar de este proveedor" :disabled="saving" @click="unassign(g, l)" /></template>
            </Column>
          </DataTable>
        </section>

        <section v-if="pending.length" class="po-group po-warn">
          <header>
            <i class="pi pi-exclamation-triangle"></i> <strong>Elige proveedor ({{ pending.length }})</strong>
            <small class="muted">Estos artículos no tienen un proveedor habitual. Elige uno y pasan a su pedido en borrador.</small>
          </header>
          <ul class="po-pick">
            <li v-for="l in pending" :key="l.productId">
              <div class="po-pick-info">
                <strong>{{ l.code }}</strong> <small class="muted">{{ l.description }}</small>
                <span>faltan <b>{{ q(l.missing) }}</b> · {{ l.reason }}</span>
              </div>
              <div class="po-pick-ctl">
                <template v-if="l.canChoose === false"><small class="muted">No se puede pedir: no es comprable.</small></template>
                <Select v-else-if="l.candidates?.length" :options="l.candidates" optionLabel="supplierName" placeholder="Proveedor de su ficha" class="po-select"
                  @update:modelValue="(c: Candidate) => assign(l, c.supplierId, c.supplierName, c.price, c.leadTimeDays)" />
                <SupplierLookup v-else :modelValue="null" label="" class="po-lookup" @selected="(s: any) => assign(l, s.pkid, s.name ?? s.code, null, null)" />
              </div>
            </li>
          </ul>
        </section>

        <section v-if="data.covered.length" class="po-group po-ok">
          <header><i class="pi pi-check-circle"></i> <strong>Ya cubierto con stock o pedidos abiertos ({{ data.covered.length }})</strong></header>
          <ul class="po-list">
            <li v-for="l in data.covered" :key="l.productId">
              <strong>{{ l.code }}</strong> <small class="muted">{{ l.description }}</small>
              <span>necesario {{ q(l.needed) }} · stock {{ q(l.stock) }} · ya pedido {{ q(l.onOrder) }}</span>
            </li>
          </ul>
        </section>
      </template>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text :disabled="saving" @click="visible = false" />
          <Button :label="createLabel" icon="pi pi-check" :loading="saving" :disabled="!ready" @click="create" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import InputNumber from "primevue/inputnumber";
import Select from "primevue/select";
import Tag from "primevue/tag";
import SupplierLookup from "@/components/shared/SupplierLookup.vue";
import { useToast } from "primevue/usetoast";
import { backendUrl } from "@/services/backendUrl";
import { manufacturingReference } from "@/services/Compras/purchaseReference";
import { useAuthStore } from "@/stores/authStore";
import { formatQuantity, ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";

interface Line {
  productId: number; code: string; description: string | null; needed: number; stock: number; onOrder: number; missing: number; toOrder: number;
  adjustedToMinimum?: boolean; canChoose?: boolean; candidates?: Candidate[]; manual?: boolean; uomId: number | null; price: number; tax: number; leadTimeDays: number | null; orders: string[]; reason?: string; qty: number;
}
interface Candidate { supplierId: number; supplierName: string; price: number; leadTimeDays: number | null }
interface Group { supplierId: number; supplierName: string; lines: Line[]; include: boolean }
interface Proposal { groups: Omit<Group, "include">[]; unassigned: Line[]; covered: Line[]; orders: string[] }

const props = defineProps<{ modelValue: boolean; /** Solo lo de esta orden y sus hijas; sin ella, lo de todas las bloqueadas. */ order?: { pkid: number; code: string } | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void; (e: "created", codes: string[]): void }>();

const toast = useToast();
const auth = useAuthStore();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const data = ref<Proposal | null>(null);
const groups = ref<Group[]>([]);
const pending = ref<Line[]>([]);

const q = (value: number | string | null | undefined) => formatQuantity(value ?? 0);
const leadOf = (g: Group) => g.lines.reduce((max, l) => Math.max(max, l.leadTimeDays ?? 0), 0);

const chosen = computed(() => groups.value.filter((g) => g.include && g.lines.some((l) => Number(l.qty) > 0)));
const ready = computed(() => !loading.value && !saving.value && chosen.value.length > 0);
const createLabel = computed(() => (chosen.value.length === 1 ? "Crear 1 pedido en borrador" : `Crear ${chosen.value.length} pedidos en borrador`));

async function load() {
  loading.value = true;
  error.value = "";
  data.value = null;
  groups.value = [];
  pending.value = [];
  try {
    const result = await ordGet<Proposal>("/WebGetManufacturingPurchaseProposal", { orderId: props.order?.pkid });
    data.value = result;
    pending.value = result.unassigned.map((l) => ({ ...l, qty: Number(l.toOrder) }));
    groups.value = result.groups.map((g) => ({ ...g, include: true, lines: g.lines.map((l) => ({ ...l, qty: Number(l.toOrder) })) }));
  } catch (e) {
    error.value = ordMessage(e, "No se pudo calcular lo que falta. Puede que no tengas permiso en Compras.");
  } finally {
    loading.value = false;
  }
}

/** Pasa el artículo al pedido del proveedor elegido (si no hay pedido de ese proveedor, se crea uno). El precio es el de su ficha o el coste del artículo. */
function assign(line: Line, supplierId: number, supplierName: string, price: number | null, leadTimeDays: number | null) {
  let group = groups.value.find((g) => g.supplierId === supplierId);
  if (!group) {
    group = { supplierId, supplierName, include: true, lines: [] };
    groups.value.push(group);
  }
  group.lines.push({ ...line, manual: true, price: price && price > 0 ? price : line.price, leadTimeDays });
  pending.value = pending.value.filter((l) => l.productId !== line.productId);
}

function unassign(group: Group, line: Line) {
  group.lines = group.lines.filter((l) => l.productId !== line.productId);
  pending.value.push({ ...line, manual: false });
  if (!group.lines.length) groups.value = groups.value.filter((g) => g !== group);
}

const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function create() {
  if (!ready.value) return;
  saving.value = true;
  try {
    const config = auth.portalRequestConfig();
    let tarifa: number | null = null;
    try { tarifa = (await axios.get(backendUrl("/WebLoadSalesQuoteCatalog"))).data?.defaultTarifaId ?? null; } catch { tarifa = null; }
    if (!tarifa) {
      toast.add({ severity: "warn", summary: "Falta la tarifa", detail: "Configura una tarifa por defecto en Ventas → Lista de precios.", life: 5000 });
      return;
    }
    const created: string[] = [];
    const failed: string[] = [];
    for (const g of chosen.value) {
      const lines = g.lines.filter((l) => Number(l.qty) > 0);
      const lead = leadOf(g);
      const delivery = lead > 0 ? new Date(Date.now() + lead * 86400000) : null;
      const payload = {
        userId: auth.user?.pkid ?? null, entityId: g.supplierId, salesTarifaId: tarifa, dateCreate: new Date().toISOString(),
        deliveryDate: delivery ? isoDay(delivery) : undefined, reference: manufacturingReference(lines.flatMap((l) => l.orders)),
        lines: lines.map((l) => ({ productId: l.productId, uomId: l.uomId, description: l.description ?? l.code, quantity: Number(l.qty), priceUnit: l.price, discount: 0, tax: l.tax })),
      };
      try {
        const res = await axios.post(backendUrl("/WebCreatePurchasesOrder"), payload, config);
        created.push(String(res.data?.code ?? g.supplierName));
        g.include = false;
      } catch (e: any) {
        failed.push(`${g.supplierName}: ${typeof e?.response?.data === "string" ? e.response.data : "no se pudo crear"}`);
      }
    }
    if (failed.length) {
      toast.add({ severity: "warn", summary: created.length ? "Algunos pedidos no se crearon" : "No se creó ningún pedido", detail: failed.join(" · "), life: 9000 });
    }
    if (created.length) {
      toast.add({ severity: "success", summary: "Pedidos en borrador creados", detail: created.join(", "), life: 6000 });
      emit("created", created);
      if (!failed.length) visible.value = false;
    }
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.po-head { display: flex; align-items: center; gap: 14px; }
.po-head strong { display: block; font-size: 1.1rem; }
.po-head small { color: var(--p-text-muted-color); }
.po-icon { display: grid; width: 42px; height: 42px; flex: none; place-items: center; border-radius: 12px; font-size: 1.15rem; color: #2f5a1c; background: #eaf4df; }
.dlg-scroll { overflow-y: auto; max-height: calc(100vh - 17rem); padding-right: .4rem; }
.po-state { display: flex; align-items: center; gap: 10px; padding: 1.2rem; color: var(--p-text-muted-color); }
.po-error { color: #8a2f2a; }
.po-intro { display: flex; gap: 10px; align-items: flex-start; margin: 0 0 1rem; padding: .7rem .9rem; border-radius: 10px; background: #f3f8ee; border: 1px solid #dbe9cd; color: #3d4b33; }
.po-intro i { margin-top: 3px; color: #5a8a2c; }
.po-group { margin-bottom: 1rem; border: 1px solid #e5e9dd; border-radius: 12px; padding: .7rem .9rem; background: #fff; }
.po-group.off { opacity: .55; }
.po-group > header { display: flex; align-items: center; gap: 10px; margin-bottom: .5rem; flex-wrap: wrap; }
.po-group > header label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
.po-warn { background: #fff8f0; border-color: #f2dcbf; }
.po-warn > header i { color: #b86a14; }
.po-ok { background: #f6fbf3; border-color: #dbe9cd; }
.po-ok > header i { color: #4f8a2c; }
.po-pick { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.po-pick li { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; justify-content: space-between; padding: 6px 0; border-top: 1px solid #f2dcbf; }
.po-pick li:first-child { border-top: 0; }
.po-pick-info { display: flex; flex-direction: column; flex: 1 1 340px; }
.po-pick-info span { color: #5b5b5b; font-size: .88rem; }
.po-pick-ctl { flex: 0 1 360px; min-width: 260px; }
.po-select { width: 100%; }
.po-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.po-list li { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: baseline; }
.po-list li span { color: #5b5b5b; font-size: .88rem; }
.po-qty { width: 100%; }
.po-qty :deep(input) { width: 100%; }
.po-min { display: block; color: #8a5a14; margin-top: 2px; }
.muted { color: var(--p-text-muted-color); }
</style>
