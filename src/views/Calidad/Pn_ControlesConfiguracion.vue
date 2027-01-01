<template>
  <div>
    <template v-if="view === 'rules'">
      <div v-if="!setup.rules.length" class="tt-empty"><i class="pi pi-directions" aria-hidden="true"></i><b>Todavía no se aplican en ningún sitio</b><p>{{ setup.controls.length ? "Aplica un control a una clase, y lo tendrán todos sus artículos, o a un artículo suelto." : "Crea antes un control en fábrica o una inspección externa." }}</p><Button v-if="canEdit && setup.controls.length" label="Aplicar un control" outlined size="small" @click="create()" /></div>
      <template v-else>
        <IconField class="cc-search"><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por clase, artículo, control o fase" aria-label="Buscar" fluid /></IconField>
        <div class="tt-shell searched"><GenericDataTable :localRows="rules" :showPaginator="false">
          <Column field="owner" header="Clase o artículo" sortable style="min-width: 13rem"><template #body="{ data }"><b>{{ data.owner }}</b><small class="muted">{{ data.classId ? "Clase, lo heredan sus artículos" : "Artículo" }}</small></template></Column>
          <Column field="controlCode" header="Control o inspección" sortable style="min-width: 13rem"><template #body="{ data }">{{ data.controlCode }}<small class="muted">{{ data.controlName }}</small></template></Column>
          <Column field="maker" header="Quién lo hace" sortable style="min-width: 10rem" />
          <Column field="settings" header="Configuración" style="min-width: 16rem"><template #body="{ data }"><template v-if="!data.excluded"><Tag v-if="data.config" value="Propia" severity="info" /><small v-for="line in data.settings as string[]" :key="line" class="line">{{ line }}</small></template></template></Column>
          <Column field="phase" header="Fase" sortable style="min-width: 13rem"><template #body="{ data }"><Tag v-if="data.excluded" value="No se le hace" severity="secondary" /><template v-else>{{ data.phase }}</template></template></Column>
          <Column v-if="canEdit" header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.controlCode} en ${data.owner}`" @click="ruleMenu($event, data as unknown as ControlRule)" /></template></Column>
        </GenericDataTable></div>
      </template>
    </template>
    <div v-else-if="!all.length" class="tt-empty"><i :class="external ? 'pi pi-id-card' : 'pi pi-list-check'" aria-hidden="true"></i><b>{{ external ? "Todavía no hay inspecciones externas" : "Todavía no hay controles" }}</b><p>{{ external ? "Crea las que exigen tus clientes o la norma: una prueba presenciada, una radiografía de laboratorio, la revisión de un dossier…" : "Crea los ensayos y comprobaciones que hace tu empresa: una prueba de presión, un arranque, una revisión visual…" }} Después di a qué artículos se hacen y en qué fase.</p><Button v-if="canEdit" :label="external ? 'Nueva inspección' : 'Nuevo control'" outlined size="small" @click="create()" /></div>
    <template v-else>
    <div class="cc-filters">
      <IconField class="cc-find"><InputIcon class="pi pi-search" /><InputText v-model="text" :placeholder="external ? 'Buscar por inspección, organismo o medida' : 'Buscar por control o por lo que se comprueba'" aria-label="Buscar" fluid /></IconField>
      <Select v-model="validates" :options="VALIDATES" optionLabel="label" optionValue="value" placeholder="Validación: Todas" class="cc-pick" aria-label="Quién lo valida" />
      <Select v-model="applied" :options="APPLIED" optionLabel="label" optionValue="value" placeholder="Aplicación: Todas" class="cc-pick" aria-label="Dónde se aplica" />
      <Select v-model="state" :options="STATES" optionLabel="label" optionValue="value" placeholder="Estado: Todos" class="cc-pick" aria-label="Estado" />
      <span class="muted" role="status">{{ filtered ? `${controls.length} de ${all.length}` : all.length }} {{ external ? (all.length === 1 ? "inspección" : "inspecciones") : all.length === 1 ? "control" : "controles" }}</span>
      <Button v-if="filtered" label="Limpiar" icon="pi pi-times" text size="small" severity="secondary" @click="clear" />
    </div>
    <div v-if="!controls.length" class="tt-empty"><i class="pi pi-filter-slash" aria-hidden="true"></i><b>Ninguno coincide con el filtro</b><p>Cambia la búsqueda o quita algún filtro.</p></div>
    <div v-else class="tt-shell searched"><GenericDataTable :localRows="controls" :showPaginator="false">
      <Column field="code" :header="external ? 'Inspección' : 'Control'" sortable style="min-width: 13rem"><template #body="{ data }"><b>{{ data.code }}</b><small class="muted">{{ data.name }}</small></template></Column>
      <Column v-if="external" field="mode" header="Mientras se espera" sortable style="min-width: 11rem"><template #body="{ data }">{{ named(MODE, data.mode as InspectionMode) }}<small class="muted">{{ named(RECORD, data.recordMode as RecordMode | null) }}</small></template></Column>
      <Column v-if="external" field="body" header="Quién la hace" sortable style="min-width: 12rem"><template #body="{ data }">{{ data.body || "Sin organismo habitual" }}<small class="muted">{{ named(PLACE, data.place as InspectionPlace) }}</small></template></Column>
      <Column v-if="!external" field="points" header="Qué se comprueba" style="min-width: 16rem"><template #body="{ data }"><small v-for="(p, i) in data.points as Point[]" :key="i" class="line">{{ p.name }}: <span class="muted">{{ limits(p) }}</span></small></template></Column>
      <Column field="perUnit" :header="external ? 'Se inspecciona' : 'Resultado'" sortable style="min-width: 11rem"><template #body="{ data }">{{ data.external ? scopeText(data as unknown as QualityControl) : data.perUnit ? "Por unidad" : "Por OT" }}<small class="muted">{{ data.byQuality ? "Lo valida Calidad" : data.external ? "Basta con el resultado del organismo" : "Basta el operario" }}{{ data.stage === "BEFORE" ? ". Antes de iniciar" : data.stage === "END" ? ". Al finalizar" : "" }}</small></template></Column>
      <Column field="uses" header="Se aplica en" sortable style="min-width: 9rem"><template #body="{ data }"><button v-if="data.uses" type="button" class="cc-link" @click="emit('rules', data.code as string)">{{ data.uses === 1 ? "1 sitio" : `${data.uses} sitios` }}</button><span v-else class="none">Sin aplicar</span></template></Column>
      <Column field="active" header="Estado" sortable style="width: 9rem"><template #body="{ data }"><Tag :value="data.active ? 'Activo' : 'Desactivado'" :severity="data.active ? 'success' : 'secondary'" /></template></Column>
      <Column v-if="canEdit" header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="controlMenu($event, data as unknown as QualityControl)" /></template></Column>
    </GenericDataTable></div>
    </template>
    <Menu ref="menu" :model="items" popup />
    <DlgControl v-model:visible="editing" :control="chosen" :external="external" @saved="(s, name) => done(s, external ? 'Inspección guardada' : 'Control guardado', name)" />
    <DlgRegla v-model:visible="ruling" :rule="rule" :controlId="preset" :controls="setup.controls" :classes="classes" :phases="setup.phases" @saved="(s) => done(s, 'Guardado', '')" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Select from "primevue/select";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import type { ClassOption } from "@/services/Calidad/certificatesApi";
import { limits, MODE, named, PLACE, qualityApi, qualityMessage, RECORD, scopeText, type RecordMode, type ControlRule, type InspectionMode, type InspectionPlace, type Point, type QualityControl, type QualitySetup } from "@/services/Calidad/qualityControlsApi";
import DlgControl from "./Dlg_ControlCalidad.vue";
import DlgRegla from "./Dlg_ReglaControl.vue";

/** Un apartado de la configuración: los controles de fábrica, las inspecciones externas o a qué clases y artículos se hacen. */
const props = defineProps<{ view: "factory" | "external" | "rules"; setup: QualitySetup; classes: ClassOption[]; canEdit: boolean }>();
const emit = defineEmits<{ changed: [setup: QualitySetup]; /** Ver dónde se aplica un control. */ rules: [code: string] }>();
const search = defineModel<string>("search", { default: "" });
const external = computed(() => props.view === "external");
const all = computed(() => props.setup.controls.filter((c) => c.external === external.value));
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Filtros de la tabla de controles o de inspecciones. Se suman entre sí. */
const VALIDATES = [{ label: "Validación: Todas", value: "" }, { label: "Lo valida Calidad", value: "quality" }, { label: "Sin validación de Calidad", value: "direct" }];
const APPLIED = [{ label: "Aplicación: Todas", value: "" }, { label: "Aplicado en algún sitio", value: "yes" }, { label: "Sin aplicar", value: "no" }];
const STATES = [{ label: "Estado: Todos", value: "" }, { label: "Activos", value: "on" }, { label: "Desactivados", value: "off" }];
const text = ref("");
const validates = ref("");
const applied = ref("");
const state = ref("");
const filtered = computed(() => !!(text.value.trim() || validates.value || applied.value || state.value));
function clear() { text.value = validates.value = applied.value = state.value = ""; }
const controls = computed(() => {
  const words = plain(text.value).split(/\s+/).filter(Boolean);
  return all.value.filter((c) => {
    if (validates.value && !!c.byQuality !== (validates.value === "quality")) return false;
    if (applied.value && !!c.uses !== (applied.value === "yes")) return false;
    if (state.value && !!c.active !== (state.value === "on")) return false;
    const content = plain([c.code, c.name, c.external ? c.body : "", ...(c.points ?? []).map((p) => p.name)].join(" "));
    return words.every((word) => content.includes(word));
  });
});
const rules = computed(() => props.setup.rules
  .map((r) => { const c = r.config ?? props.setup.controls.find((x) => x.id === r.controlId); return { ...r, maker: c?.external ? "Organismo externo" : "La fábrica", settings: (c?.points ?? []).map((p) => `${p.name}: ${limits(p)}`) }; })
  .filter((r) => plain(`${r.owner} ${r.controlCode} ${r.controlName} ${r.phase ?? ""} ${r.maker}`).includes(plain(search.value.trim()))));
const toast = useToast();
const confirm = useConfirm();
const editing = ref(false);
const chosen = ref<QualityControl | null>(null);
const ruling = ref(false);
const rule = ref<ControlRule | null>(null);
function open(c: QualityControl | null) { chosen.value = c; editing.value = true; }
/** Control que ya viene elegido al aplicarlo desde su menú. */
const preset = ref<number>();
function openRule(r: ControlRule | null, controlId?: number) { rule.value = r; preset.value = controlId; ruling.value = true; }
const create = () => (props.view === "rules" ? openRule(null) : open(null));
defineExpose({ create });
function done(s: QualitySetup, summary: string, detail: string) { toast.add({ severity: "success", summary, detail, life: 3000 }); emit("changed", s); }
async function act(action: () => Promise<QualitySetup>, summary: string, detail: string) {
  try { done(await action(), summary, detail); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido", detail: qualityMessage(e), life: 6000 }); }
}
const ask = (header: string, message: string, accept: () => void) => confirm.require({ header, message, icon: "pi pi-exclamation-triangle", acceptLabel: "Borrar", rejectLabel: "Cancelar", acceptProps: { severity: "danger" }, rejectProps: { severity: "secondary", text: true }, accept });
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function controlMenu(event: Event, c: QualityControl) {
  items.value = [
    { label: "Editar", icon: "pi pi-pencil", command: () => open(c) },
    ...(c.active ? [{ label: "Aplicar a una clase o artículo", icon: "pi pi-directions", command: () => openRule(null, c.id) }] : []),
    { label: c.active ? "Desactivar" : "Activar", icon: c.active ? "pi pi-eye-slash" : "pi pi-eye", command: () => void act(() => qualityApi.saveControl(c.id, { ...c, active: !c.active }), c.active ? "Control desactivado" : "Control activado", c.name) },
    ...(c.uses ? [] : [{ separator: true }, { label: "Borrar", icon: "pi pi-trash", command: () => ask("Borrar el control", `Se borra «${c.name}». Ningún artículo lo tiene.`, () => void act(() => qualityApi.deleteControl(c.id), "Control borrado", c.name)) }]),
  ];
  menu.value?.toggle(event);
}
function ruleMenu(event: Event, r: ControlRule) {
  items.value = [{ label: "Editar", icon: "pi pi-pencil", command: () => openRule(r) }, { separator: true }, { label: "Quitar", icon: "pi pi-trash", command: () => ask("Quitar el control", `«${r.controlName}» dejará de estar en ${r.owner}. Las órdenes ya confirmadas lo conservan.`, () => void act(() => qualityApi.deleteRule(r.id, r.version), "Quitado", r.owner)) }];
  menu.value?.toggle(event);
}
</script>

<style scoped>
.cc-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin-bottom: 0.85rem; }
.cc-find { flex: 1 1 16rem; max-width: 26rem; }
.cc-pick { flex: 0 1 13.5rem; min-width: 10rem; }
.cc-search { max-width: 28rem; margin-bottom: 0.85rem; }
.tt-shell { height: var(--setup-height); }
.tt-shell.searched { height: calc(var(--setup-height) - 3.4rem); }
.none { color: var(--p-orange-700); font-weight: 600; }
.cc-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 600; cursor: pointer; }
.cc-link:hover { text-decoration: underline; }
.muted { color: var(--p-text-muted-color); }
small.muted, .line { display: block; }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
