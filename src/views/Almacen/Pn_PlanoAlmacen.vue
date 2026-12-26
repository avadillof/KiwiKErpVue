<template>
  <section class="wp" ref="root">
    <header class="wp-bar">
      <Select v-model="warehouseId" :options="warehouses" optionLabel="label" optionValue="id" placeholder="Elige un almacén" aria-label="Almacén" class="wp-warehouse" :appendTo="overlay" />
      <SelectButton v-model="mode" :options="MODES" optionLabel="label" optionValue="value" :allowEmpty="false" :disabled="!ready" aria-label="Forma de ver el almacén">
        <template #option="{ option }"><i :class="option.icon" aria-hidden="true"></i><span>{{ option.label }}</span></template>
      </SelectButton>
      <span class="wp-space"></span>
      <Button icon="pi pi-home" label="Centrar" text severity="secondary" :disabled="!ready" @click="center" />
      <Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Actualizar" v-tooltip.bottom="'Actualizar'" :loading="loading" @click="load" />
      <Button :icon="full ? 'pi pi-window-minimize' : 'pi pi-window-maximize'" text rounded severity="secondary" :aria-label="full ? 'Salir de pantalla completa' : 'Pantalla completa'" v-tooltip.left="full ? 'Salir de pantalla completa' : 'Pantalla completa'" @click="toggleFull" />
    </header>

    <div class="wp-body">
      <div class="wp-stage">
        <div ref="host" class="wp-canvas"></div>
        <div v-if="hovered" class="wp-tip" :style="{ left: `${tip.x}px`, top: `${tip.y}px` }"><template v-if="hoveredBox"><b>{{ hoveredBox.code }}</b><span>{{ hoveredBox.description }}</span><small>{{ num(hoveredBox.physical) }} en {{ hovered.code }}</small></template><template v-else><b>{{ hovered.code }}</b><span>{{ hovered.name }}</span><small>{{ count(hovered.id) }}</small></template></div>
        <span ref="anchor" class="wp-anchor" aria-hidden="true"></span>
        <Skeleton v-if="loading && !ready" class="wp-cover" height="100%" />
        <div v-else-if="problem" class="wp-cover wp-message">
          <i :class="problem.icon" aria-hidden="true"></i><b>{{ problem.title }}</b><p>{{ problem.text }}</p>
          <Button v-if="problem.action" :label="problem.action.label" outlined size="small" @click="problem.action.run" />
        </div>
        <template v-if="ready && !problem">
          <section class="wp-legend" aria-label="Leyenda de colores">
            <div><b>Color de la caja o de su tapa</b><span v-for="k in STATES" :key="k"><i class="wp-dot" :style="{ background: BOX[k] }" aria-hidden="true"></i>{{ STATE[k].label }}</span></div>
            <div><b>Suelo: tipo de zona</b><span v-for="t in zoneTypes" :key="t"><i class="wp-dot wp-floor" :style="{ background: ZONE[t] ?? ZONE.EXTERNAL }" aria-hidden="true"></i>{{ TYPES[t] ?? t }}</span></div>
            <small>Esquema hecho con tus ubicaciones y sus códigos. No está a escala.</small>
          </section>
          <p v-if="mode === 'walk'" class="wp-hint"><span class="wp-keys">Muévete con las flechas o W A S D (Mayús, más rápido) y arrastra para mirar. </span><span class="wp-touch">Muévete con los botones y arrastra para mirar. </span>Pulsa una caja para ver la pieza.</p>
          <p v-else class="wp-hint">Arrastra para girar, usa la rueda para acercarte y pulsa una caja para ver la pieza.</p>
          <div v-if="mode === 'walk'" class="wp-pad" role="group" aria-label="Moverse por el almacén">
            <Button v-for="b in PAD" :key="b.move" :icon="b.icon" :aria-label="b.label" :style="{ gridArea: b.move }" severity="secondary" @pointerdown.prevent="scene?.press(b.move, true)" @pointerup="scene?.press(b.move, false)" @pointerleave="scene?.press(b.move, false)" @pointercancel="scene?.press(b.move, false)" @keydown.enter.space.prevent="scene?.press(b.move, true)" @keyup.enter.space="scene?.press(b.move, false)" @blur="scene?.press(b.move, false)" />
          </div>
        </template>
      </div>

      <aside class="wp-side">
        <IconField><InputIcon class="pi pi-search" /><InputText v-model="query" placeholder="Buscar artículo o ubicación" aria-label="Buscar artículo o ubicación" fluid :disabled="!ready" /></IconField>

        <div v-if="product" class="wp-detail">
          <Button label="Volver" icon="pi pi-arrow-left" text size="small" severity="secondary" @click="reset" />
          <div class="wp-title"><h3>{{ product.code }}</h3><p>{{ product.description }}</p></div>
          <p v-if="away.length" class="wp-away"><i class="pi pi-truck" aria-hidden="true"></i><span><b>{{ num(sum(away, "physical")) }} en laboratorio</b>{{ away.map((s) => s.laboratoryName).filter(Boolean).join(", ") }}. No está en el almacén.</span></p>
          <p v-if="places.length || !away.length" class="wp-sub">{{ places.length === 1 ? "Está en 1 ubicación" : `Está en ${places.length} ubicaciones` }}, {{ num(sum(places, "physical")) }} en total</p>
          <ul class="wp-list"><li v-for="s in places" :key="s.locationId"><button type="button" @click="openLocation(s.locationId)"><i class="pi pi-map-marker" aria-hidden="true"></i><span><b>{{ byId.get(s.locationId)?.code }}</b><small>{{ byId.get(s.locationId)?.name }}</small></span><em>{{ num(s.physical) }}</em></button></li></ul>
        </div>

        <div v-else-if="place" class="wp-detail">
          <Button :label="query.trim() ? 'Volver a la búsqueda' : 'Todas las ubicaciones'" icon="pi pi-arrow-left" text size="small" severity="secondary" @click="reset" />
          <div class="wp-title"><h3>{{ place.code }}</h3><p>{{ place.name }}</p><Tag :value="TYPES[place.type] ?? place.type" severity="secondary" /><Tag v-if="place.active === false" value="Inactiva" severity="warn" /></div>
          <div class="wp-actions"><Button label="Ver existencias" icon="pi pi-table" size="small" outlined @click="stockVisible = true" /><Button v-if="drawn.has(place.id)" label="Llévame hasta aquí" icon="pi pi-directions" size="small" @click="guide" /></div>
          <p v-if="!drawn.has(place.id)" class="wp-sub">Es una zona: lo que guarda está repartido en sus ubicaciones.</p>
          <p class="wp-sub">{{ drawn.has(place.id) ? count(place.id) : goods(new Set(rows.map((r) => r.productId)).size) }}</p>
          <ul class="wp-list"><li v-for="s in contents" :key="s.productId"><button type="button" :aria-label="`Ver dónde más está ${s.code}`" @click="openProduct(s)"><i class="wp-dot" :style="{ background: BOX[boxState(s)] }" aria-hidden="true"></i><span><b>{{ s.code }}</b><small>{{ s.description }}</small><small v-if="s.reserved > 0">{{ num(s.reserved) }} con reserva</small></span><em>{{ num(s.physical) }}</em></button></li></ul>
        </div>

        <template v-else>
          <div class="wp-results">
            <template v-if="query.trim()">
              <h4 v-if="foundProducts.length">Artículos</h4>
              <ul class="wp-list"><li v-for="s in foundProducts" :key="s.productId"><button type="button" @click="openProduct(s)"><i class="pi pi-box" aria-hidden="true"></i><span><b>{{ s.code }}</b><small>{{ s.description }}</small></span></button></li></ul>
            </template>
            <template v-if="foundOutside.length">
              <h4>En laboratorio</h4>
              <ul class="wp-list"><li v-for="s in foundOutside" :key="s.productId"><button type="button" @click="openProduct(s)"><i class="pi pi-truck" aria-hidden="true"></i><span><b>{{ s.code }}</b><small>{{ s.laboratoryName || s.description }}</small></span><em>{{ num(s.physical) }}</em></button></li></ul>
            </template>
            <h4 v-if="foundPlaces.length">Ubicaciones</h4>
            <ul class="wp-list"><li v-for="l in foundPlaces" :key="l.id"><button type="button" @click="openLocation(l.id)"><i class="pi pi-map-marker" aria-hidden="true"></i><span><b>{{ l.code }}</b><small>{{ l.name }}</small></span><em v-if="held.get(l.id)" :title="count(l.id)">{{ held.get(l.id)!.length }}</em></button></li></ul>
            <p v-if="more" class="wp-sub">Hay más. Escribe para acotar.</p>
            <p v-if="ready && query.trim() && !foundProducts.length && !foundPlaces.length && !foundOutside.length" class="wp-sub">Nada con ese texto en este almacén.</p>
          </div>
        </template>
      </aside>
    </div>

    <Dialog v-model:visible="stockVisible" modal class="kiwik-dialog" :header="`Existencias en ${place?.code ?? ''}`" :style="{ width: 'min(80rem, 95vw)' }" :draggable="false" dismissableMask :appendTo="overlay">
      <div v-if="place" class="wp-stock">
        <div class="wp-title"><p>{{ place.name }}</p><Tag :value="TYPES[place.type] ?? place.type" severity="secondary" /><Tag v-if="place.active === false" value="Inactiva" severity="warn" /><Tag v-if="rows.length" :value="rows.length === 1 ? '1 línea' : `${rows.length} líneas`" severity="info" /></div>
        <GenericDataTable v-if="rows.length" :key="place.id" class="wp-table" :localRows="rows" :showPaginator="rows.length > 25" :pageSize="25">
          <Column field="code" header="Artículo" sortable style="min-width: 11rem"><template #body="{ data }"><b>{{ data.code }}</b></template></Column>
          <Column field="description" header="Descripción" sortable style="min-width: 15rem" />
          <Column v-if="inside.size > 1" field="locationCode" header="Ubicación" sortable style="min-width: 9rem" />
          <Column field="physical" header="Existencias" sortable class="wp-num" style="width: 9rem"><template #body="{ data }"><b>{{ num(Number(data.physical)) }}</b></template></Column>
          <Column field="reserved" header="Reservado" sortable class="wp-num" style="width: 9rem"><template #body="{ data }">{{ Number(data.reserved) > 0 ? num(Number(data.reserved)) : "—" }}</template></Column>
          <Column field="order" header="Situación" sortable style="min-width: 12rem"><template #body="{ data }"><Tag :value="STATE[data.state as State].label" :severity="STATE[data.state as State].severity" /></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="openMenu($event, data as unknown as MapStock)" /></template></Column>
        </GenericDataTable>
        <div v-else class="wp-empty"><i class="pi pi-inbox" aria-hidden="true"></i><b>Ubicación vacía</b><p>Ahora mismo no guarda ningún artículo.</p></div>
      </div>
      <template #footer>
        <div class="dialog-footer"><div class="kiwik-separator"></div><div>
          <Button label="Cerrar" severity="secondary" text @click="stockVisible = false" />
          <Button v-if="place && drawn.has(place.id)" label="Llévame hasta aquí" icon="pi pi-directions" @click="guide" />
        </div></div>
      </template>
    </Dialog>
    <Menu ref="menu" :model="menuItems" popup :appendTo="overlay" />
    <PopCaja ref="card" :appendTo="overlay" :warehouse="warehouses.find((w) => w.id === warehouseId)?.label ?? ''" :places="cardPlaces" @place="openCardPlace" @product="openCardProduct" @closed="onCardClosed" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import PopCaja from "./Pop_CajaAlmacen.vue";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { buildPlan, type MapLocation, type MapStock } from "@/libs/warehouse/warehousePlan";
import { BOX, boxState, WarehouseScene, ZONE, type Aim, type Move, type SceneMode } from "@/libs/warehouse/warehouseScene";

/** Plano del almacén en 3D: ver qué hay en cada ubicación, buscar un artículo y recorrerlo a pie. Solo consulta. */
const props = defineProps<{ warehouses: { id: number; label: string }[]; initialId?: number | null }>();
const emit = defineEmits<{ locations: [] }>();
const auth = useAuthStore();
const toast = useToast();
const MODES = [{ label: "Vista general", value: "general", icon: "pi pi-th-large" }, { label: "Recorrer", value: "walk", icon: "pi pi-user" }];
const PAD: { move: Move; icon: string; label: string }[] = [{ move: "turnLeft", icon: "pi pi-replay", label: "Girar a la izquierda" }, { move: "forward", icon: "pi pi-arrow-up", label: "Avanzar" }, { move: "turnRight", icon: "pi pi-refresh", label: "Girar a la derecha" }, { move: "left", icon: "pi pi-arrow-left", label: "Paso a la izquierda" }, { move: "back", icon: "pi pi-arrow-down", label: "Retroceder" }, { move: "right", icon: "pi pi-arrow-right", label: "Paso a la derecha" }];
const TYPES: Record<string, string> = { RECEIVING: "Recepción", STORAGE: "Almacenamiento", PRODUCTION: "Producción", QUALITY: "Control de calidad", SHIPPING: "Expediciones", QUARANTINE: "Cuarentena", EXTERNAL: "Externa" };
/** Los mismos nombres en la leyenda y en la tabla de existencias. */
type State = keyof typeof BOX;
const STATE: Record<State, { label: string; severity: string }> = { free: { label: "Sin reservas", severity: "success" }, part: { label: "Una parte reservada", severity: "warn" }, full: { label: "Todo reservado", severity: "danger" } };
const STATES: State[] = ["free", "part", "full"];
const LIMIT = 60;

const root = ref<HTMLElement>();
const host = ref<HTMLElement>();
const scene = shallowRef<WarehouseScene | null>(null);
const warehouseId = ref<number | null>(props.initialId ?? props.warehouses[0]?.id ?? null);
const mode = ref<SceneMode>("general");
const loading = ref(false);
const ready = ref(false);
const error = ref("");
const unsupported = ref(false);
const locations = shallowRef<MapLocation[]>([]);
const stock = shallowRef<MapStock[]>([]);
/** Lo que ha salido de este almacén a un laboratorio: se cuenta aparte y no se dibuja. */
const outside = shallowRef<MapStock[]>([]);
const drawn = shallowRef(new Set<number>());
const zoneTypes = shallowRef<string[]>([]);

type Problem = { icon: string; title: string; text: string; action?: { label: string; run: () => void } };
const problem = computed<Problem | null>(() => {
  if (unsupported.value) return { icon: "pi pi-desktop", title: "Este navegador no puede mostrar el plano", text: "Necesita aceleración gráfica (WebGL). Actívala en los ajustes del navegador o prueba con otro. La lista de la derecha sigue funcionando." };
  if (error.value) return { icon: "pi pi-exclamation-triangle", title: "No se ha podido cargar el almacén", text: error.value, action: { label: "Reintentar", run: () => void load() } };
  if (!loading.value && warehouseId.value == null) return { icon: "pi pi-warehouse", title: "Todavía no hay almacenes", text: "Da de alta el primero en «Almacenes y ubicaciones».", action: { label: "Ir a Almacenes y ubicaciones", run: () => emit("locations") } };
  if (ready.value && !locations.value.length) return { icon: "pi pi-map-marker", title: "Este almacén no tiene ubicaciones", text: "Crea sus zonas, estanterías y huecos, y el plano se dibuja solo.", action: { label: "Ir a Almacenes y ubicaciones", run: () => emit("locations") } };
  return null;
});

const byId = computed(() => new Map(locations.value.map((l) => [l.id, l])));
const held = computed(() => { const m = new Map<number, MapStock[]>(); for (const s of stock.value) m.set(s.locationId, [...(m.get(s.locationId) ?? []), s]); return m; });
const num = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 3 });
const sum = (list: MapStock[], key: "physical" | "reserved") => list.reduce((n, s) => n + s[key], 0);
const goods = (n: number) => (n ? (n === 1 ? "1 artículo" : `${n} artículos`) : "Vacía");
const count = (id: number) => goods(held.value.get(id)?.length ?? 0);

// ------------------------------------------------------------------ buscar y elegir
const query = ref("");
const product = shallowRef<MapStock | null>(null);
const place = shallowRef<MapLocation | null>(null);
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const wanted = computed(() => plain(query.value.trim()));
const allProducts = computed(() => (wanted.value ? [...new Map(stock.value.filter((s) => plain(`${s.code} ${s.description}`).includes(wanted.value)).map((s) => [s.productId, s])).values()] : []));
const allPlaces = computed(() => locations.value.filter((l) => plain(`${l.code} ${l.name}`).includes(wanted.value)));
const foundProducts = computed(() => allProducts.value.slice(0, LIMIT));
const foundPlaces = computed(() => allPlaces.value.slice(0, LIMIT));
const more = computed(() => allProducts.value.length > LIMIT || allPlaces.value.length > LIMIT);
const places = computed(() => stock.value.filter((s) => s.productId === product.value?.productId));
const away = computed(() => outside.value.filter((s) => s.productId === product.value?.productId));
const foundOutside = computed(() => outside.value.filter((s) => plain(`${s.code} ${s.description} ${s.laboratoryName ?? ""} laboratorio`).includes(wanted.value)).slice(0, LIMIT));
const contents = computed(() => held.value.get(place.value?.id ?? -1) ?? []);

function openProduct(s: MapStock) {
  place.value = null;
  product.value = s;
  scene.value?.paint(new Set([s.productId]));
  scene.value?.mark(places.value.map((p) => p.locationId));
}
function openLocation(id: number) {
  const found = byId.value.get(id);
  if (!found) return;
  product.value = null;
  place.value = found;
  scene.value?.paint(null);
  scene.value?.mark([id]);
  scene.value?.focus(id);
  stockVisible.value = true;
}

// ------------------------------------------------------------------ existencias de una ubicación
const stockVisible = ref(false);
/** La ubicación elegida y todo lo que cuelga de ella: al pulsar una zona o estantería se ve lo que guarda entera. */
const inside = computed(() => {
  const ids = new Set<number>(place.value ? [place.value.id] : []);
  for (let before = 0; before !== ids.size;) { before = ids.size; for (const l of locations.value) if (l.parentId != null && ids.has(l.parentId)) ids.add(l.id); }
  return ids;
});
const rows = computed(() => stock.value.filter((s) => inside.value.has(s.locationId)).map((s) => { const state = boxState(s); return { ...s, locationCode: byId.value.get(s.locationId)?.code ?? "", state, order: STATES.indexOf(state) }; }));
const menu = ref<InstanceType<typeof Menu>>();
const menuItems = ref<MenuItem[]>([]);
function openMenu(event: Event, s: MapStock) {
  menuItems.value = [{ label: "Ver en el plano dónde está", icon: "pi pi-map-marker", command: () => { stockVisible.value = false; openProduct(s); } }];
  menu.value?.toggle(event);
}
function reset() { product.value = null; place.value = null; paintSearch(); scene.value?.mark([]); }
const paintSearch = () => scene.value?.paint(allProducts.value.length ? new Set(allProducts.value.map((s) => s.productId)) : null);
watch(query, reset);
function guide() {
  stockVisible.value = false;
  if (scene.value && !scene.value.walkTo(place.value!.id)) toast.add({ severity: "warn", summary: "Plano del almacén", detail: "No hay paso hasta esa ubicación en el plano.", life: 4000 });
}

// ------------------------------------------------------------------ escena
const hovered = shallowRef<MapLocation | null>(null);
const hoveredBox = shallowRef<MapStock | null>(null);
const tip = ref({ x: 0, y: 0 });
function onHover(pick: Aim | null, x: number, y: number) {
  hovered.value = pick ? (byId.value.get(pick.locationId) ?? null) : null;
  hoveredBox.value = pick?.stock ?? null;
  if (hovered.value) tip.value = { x: Math.min(x + 14, Math.max(0, (host.value?.clientWidth ?? 0) - 230)), y: Math.min(y + 14, Math.max(0, (host.value?.clientHeight ?? 0) - 90)) };
}

// ------------------------------------------------------------------ globo de una caja
const card = ref<InstanceType<typeof PopCaja>>();
const anchor = ref<HTMLElement>();
const boxed = shallowRef<MapStock | null>(null);
/** Ubicaciones de este almacén donde está la pieza de la caja. */
const cardPlaces = computed(() => stock.value.filter((s) => s.productId === boxed.value?.productId).length);
async function onSelect(pick: Aim | null, x: number, y: number) {
  if (!pick?.stock) {
    card.value?.hide();
    if (pick) openLocation(pick.locationId);
    return;
  }
  const s = pick.stock;
  product.value = null;
  place.value = byId.value.get(s.locationId) ?? null;
  boxed.value = s;
  hovered.value = null;
  paintSearch();
  scene.value?.markBox(s);
  anchor.value!.style.left = `${x}px`;
  anchor.value!.style.top = `${y}px`;
  await nextTick();
  card.value?.show(anchor.value!, s, place.value);
}
function openCardPlace() { const id = boxed.value!.locationId; card.value?.hide(); openLocation(id); }
function openCardProduct() { const s = boxed.value!; card.value?.hide(); openProduct(s); }
/** Al cerrar se quita el recuadro, salvo que ya se esté señalando otra cosa. */
function onCardClosed() { if (boxed.value && place.value?.id === boxed.value.locationId && !stockVisible.value) scene.value?.mark([]); boxed.value = null; }
watch(mode, (m) => { card.value?.hide(); scene.value?.setMode(m); });
const center = () => { mode.value = "general"; scene.value?.setMode("general", true); };

let turn = 0;
async function load() {
  const id = warehouseId.value, mine = ++turn;
  if (id == null) return;
  loading.value = true;
  error.value = "";
  try {
    const { data } = await axios.get(backendUrl("/WebGetWarehouseMap"), { ...auth.portalRequestConfig(), params: { warehouseId: id } });
    if (mine !== turn) return;
    const labs = new Set((data.locations as MapLocation[]).filter((l) => l.laboratory).map((l) => l.id));
    const all = (data.stock as MapStock[]).map((s) => ({ ...s, physical: Number(s.physical), reserved: Number(s.reserved) }));
    locations.value = (data.locations as MapLocation[]).filter((l) => !l.laboratory);
    stock.value = all.filter((s) => !labs.has(s.locationId));
    outside.value = all.filter((s) => labs.has(s.locationId));
    product.value = null;
    place.value = null;
    hovered.value = null;
    card.value?.hide();
    const plan = buildPlan(locations.value, stock.value);
    drawn.value = new Set(plan.cells.map((c) => c.id));
    zoneTypes.value = [...new Set(plan.zones.map((z) => z.type))];
    stockVisible.value = false;
    scene.value?.load(plan, stock.value);
    paintSearch();
    ready.value = true;
  } catch (e: any) {
    if (mine !== turn) return;
    ready.value = false;
    error.value = typeof e?.response?.data === "string" && e.response.data ? e.response.data : "Comprueba la conexión y vuelve a intentarlo.";
  } finally {
    if (mine === turn) loading.value = false;
  }
}
watch(warehouseId, () => { ready.value = false; locations.value = []; stock.value = []; outside.value = []; query.value = ""; void load(); });
watch(() => props.warehouses, (list) => { if (warehouseId.value == null) warehouseId.value = list[0]?.id ?? null; });

const full = ref(false);
/** A pantalla completa solo se ve lo que está dentro del plano: las ventanas y desplegables tienen que abrirse ahí. */
const overlay = computed(() => (full.value && root.value ? root.value : "body"));
const onFull = () => { full.value = document.fullscreenElement === root.value; };
async function toggleFull() { try { if (full.value) await document.exitFullscreen(); else await root.value?.requestFullscreen(); } catch { /* el navegador no lo permite: se queda como está */ } }

onMounted(() => {
  document.addEventListener("fullscreenchange", onFull);
  try { scene.value = new WarehouseScene(host.value!, { hover: onHover, select: (p, x, y) => void onSelect(p, x, y), mode: (m) => { mode.value = m; }, moved: () => card.value?.hide() }); } catch { unsupported.value = true; }
  void load();
});
onBeforeUnmount(() => { turn++; document.removeEventListener("fullscreenchange", onFull); scene.value?.dispose(); });
</script>

<style scoped>
.wp { display: flex; flex-direction: column; height: clamp(540px, calc(100dvh - 190px), 1100px); overflow: hidden; border: 1px solid var(--p-content-border-color); border-radius: 12px; background: var(--p-content-background); }
.wp-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding: 0.7rem 0.9rem; border-bottom: 1px solid var(--p-content-border-color); }
.wp-warehouse { min-width: 15rem; }
.wp-space { flex: 1; }
.wp-bar :deep(.p-togglebutton-content) { display: inline-flex; align-items: center; gap: 0.45rem; }
.wp-bar :deep(.p-togglebutton:not(.p-togglebutton-checked, .p-disabled)) { color: var(--p-text-color); }
.wp-body { display: grid; grid-template-columns: minmax(0, 1fr) 340px; flex: 1; min-height: 0; }
.wp-stage { position: relative; min-width: 0; min-height: 0; background: #eef2e6; }
.wp-canvas, .wp-cover { position: absolute; inset: 0; }
.wp-message { display: grid; place-content: center; justify-items: center; gap: 0.5rem; padding: 2rem; background: var(--p-surface-50); text-align: center; }
.wp-message > i { color: var(--p-primary-600); font-size: 2.2rem; }
.wp-message p { max-width: 48ch; margin: 0 0 0.4rem; color: var(--p-text-muted-color); line-height: 1.5; }
.wp-tip { position: absolute; display: grid; max-width: 220px; padding: 0.5rem 0.7rem; border-radius: 8px; background: var(--p-surface-900); color: #fff; pointer-events: none; }
.wp-anchor { position: absolute; width: 1px; height: 1px; pointer-events: none; }
.wp-tip small { opacity: 0.85; }
.wp-hint { position: absolute; left: 0.8rem; top: 0.8rem; max-width: min(60ch, calc(100% - 1.6rem)); margin: 0; padding: 0.45rem 0.75rem; border-radius: 8px; background: rgb(255 255 255 / 0.9); font-size: 0.86rem; line-height: 1.4; pointer-events: none; }
.wp-touch { display: none; }
.wp-pad { position: absolute; right: 0.9rem; bottom: 0.9rem; display: grid; grid-template-areas: "turnLeft forward turnRight" "left back right"; gap: 0.35rem; touch-action: none; }
.wp-pad :deep(.p-button) { width: 2.75rem; height: 2.75rem; background: rgb(255 255 255 / 0.94); }
.wp-pad :deep(.p-button:first-child .p-button-icon), .wp-pad :deep(.p-button:nth-child(3) .p-button-icon) { font-size: 0.95rem; }
.wp-side { display: flex; flex-direction: column; gap: 0.7rem; min-height: 0; padding: 0.9rem; border-left: 1px solid var(--p-content-border-color); }
.wp-detail, .wp-results { flex: 1; min-height: 0; overflow-y: auto; }
.wp-detail { display: flex; flex-direction: column; align-items: flex-start; gap: 0.6rem; }
.wp-title { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.5rem; }
.wp-title h3 { margin: 0; font-size: 1.15rem; overflow-wrap: anywhere; }
.wp-title p { flex-basis: 100%; margin: 0; color: var(--p-text-muted-color); }
.wp-sub { margin: 0; color: var(--p-text-muted-color); font-size: 0.88rem; line-height: 1.4; }
.wp-away { display: flex; gap: 0.6rem; width: 100%; margin: 0; padding: 0.6rem 0.75rem; border-radius: 8px; background: #e3eefb; color: #1d4f8c; font-size: 0.88rem; line-height: 1.45; }
.wp-away b { display: block; }
.wp-away i { margin-top: 0.2rem; }
.wp-results h4 { margin: 0.4rem 0 0.3rem; font-size: 0.9rem; }
.wp-list { width: 100%; margin: 0; padding: 0; list-style: none; }
.wp-list button { display: grid; grid-template-columns: 1.1rem minmax(0, 1fr) auto; align-items: center; gap: 0.6rem; width: 100%; padding: 0.5rem; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.wp-list button:hover, .wp-list button:focus-visible { background: var(--p-primary-50); }
.wp-list button > i:not(.wp-dot) { color: var(--p-primary-700); }
.wp-list span { display: grid; min-width: 0; }
.wp-list b { overflow-wrap: anywhere; }
.wp-list small { overflow: hidden; color: var(--p-text-muted-color); text-overflow: ellipsis; white-space: nowrap; }
.wp-list em { font-style: normal; font-weight: 600; font-variant-numeric: tabular-nums; }
.wp-dot { display: inline-block; flex: 0 0 auto; width: 0.85rem; height: 0.85rem; border-radius: 3px; }
.wp-legend { position: absolute; left: 0.8rem; bottom: 0.8rem; display: grid; gap: 0.35rem; max-width: calc(100% - 12rem); padding: 0.6rem 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; background: rgb(255 255 255 / 0.94); font-size: 0.86rem; pointer-events: none; }
.wp-legend div { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.9rem; }
.wp-legend span { display: inline-flex; align-items: center; gap: 0.35rem; }
.wp-legend small { color: var(--p-text-muted-color); }
.wp-floor { border: 1px solid var(--p-surface-400); }
.wp-actions { display: flex; flex: 0 0 auto; flex-wrap: wrap; gap: 0.5rem; }
.wp-detail > * { flex-shrink: 0; }
.wp-stock { display: grid; gap: 0.9rem; min-width: 0; }
.wp-table { height: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.wp-table :deep(.wp-num) { text-align: right; }
.wp-table :deep(.wp-num .p-datatable-column-header-content) { justify-content: flex-end; }
.wp-empty { display: grid; justify-items: center; gap: 0.4rem; padding: 2.5rem 1rem; border: 1px dashed var(--p-content-border-color); border-radius: 10px; text-align: center; }
.wp-empty i { color: var(--p-primary-color); font-size: 1.8rem; }
.wp-empty p { margin: 0; color: var(--p-text-muted-color); }
@media (hover: none) { .wp-keys { display: none; } .wp-touch { display: inline; } }
@media (max-width: 900px) {
  .wp { height: auto; }
  .wp-warehouse { flex: 1 1 100%; }
  .wp-body { grid-template-columns: minmax(0, 1fr); }
  .wp-stage { height: auto; }
  .wp-canvas { position: relative; height: 62dvh; }
  .wp-pad { top: calc(62dvh - 6.9rem); bottom: auto; }
  .wp-legend { position: static; max-width: none; border-width: 1px 0 0; border-radius: 0; }
  .wp-side { border-left: 0; border-top: 1px solid var(--p-content-border-color); }
  .wp-detail, .wp-results { flex: none; max-height: 50dvh; }
}
</style>
