<template>
  <div>
    <div v-if="!setup.controls.length" class="tt-empty"><i class="pi pi-list-check" aria-hidden="true"></i><b>Todavía no hay controles</b><p>Crea los ensayos y comprobaciones que hace tu empresa: una prueba de presión, un arranque, una inspección visual… y las inspecciones de un organismo externo. Después di a qué artículos y en qué fase se hacen.</p><Button v-if="canEdit" label="Nuevo control" outlined size="small" @click="open(null)" /></div>
    <div v-else class="cc">
      <section>
        <header><h3>Controles</h3><Button v-if="canEdit" label="Nuevo control" icon="pi pi-plus" size="small" outlined @click="open(null)" /></header>
        <div class="tt-shell"><GenericDataTable :localRows="setup.controls" :showPaginator="false">
          <Column field="code" header="Control" sortable style="min-width: 13rem"><template #body="{ data }"><b>{{ data.code }}</b><small class="muted">{{ data.name }}</small></template></Column>
          <Column field="external" header="Quién lo hace" sortable style="min-width: 12rem"><template #body="{ data }">{{ data.external ? named(MODE, data.mode as InspectionMode) : "La fábrica" }}<small class="muted">{{ data.external ? `${data.body || "Organismo externo"}, ${named(PLACE, data.place as InspectionPlace).toLowerCase()}` : "En la propia fase" }}</small></template></Column>
          <Column field="points" header="Qué se comprueba" style="min-width: 16rem"><template #body="{ data }"><small v-for="(p, i) in data.points as Point[]" :key="i" class="line">{{ p.name }}: <span class="muted">{{ limits(p) }}</span></small></template></Column>
          <Column field="perUnit" header="Resultado" sortable style="min-width: 10rem"><template #body="{ data }">{{ data.external ? scopeText(data as unknown as QualityControl) : data.perUnit ? "Por unidad" : "Por OT" }}<small class="muted">{{ data.byQuality ? "Lo valida Calidad" : data.external ? "Basta con el acta" : "Basta el operario" }}</small></template></Column>
          <Column field="active" header="Estado" sortable style="width: 9rem"><template #body="{ data }"><Tag :value="data.active ? 'Activo' : 'Desactivado'" :severity="data.active ? 'success' : 'secondary'" /></template></Column>
          <Column v-if="canEdit" header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="controlMenu($event, data as unknown as QualityControl)" /></template></Column>
        </GenericDataTable></div>
      </section>
      <section>
        <header><h3>A qué se aplican</h3><Button v-if="canEdit" label="Aplicar un control" icon="pi pi-plus" size="small" outlined @click="openRule(null)" /></header>
        <div v-if="!setup.rules.length" class="tt-empty small"><b>Ningún artículo tiene controles</b><p>Aplica un control a una clase, y lo tendrán todos sus artículos, o a un artículo suelto.</p></div>
        <div v-else class="tt-shell"><GenericDataTable :localRows="setup.rules" :showPaginator="false">
          <Column field="owner" header="Clase o artículo" sortable style="min-width: 12rem"><template #body="{ data }"><b>{{ data.owner }}</b><small class="muted">{{ data.classId ? "Clase, lo heredan sus artículos" : "Artículo" }}</small></template></Column>
          <Column field="controlCode" header="Control" sortable style="min-width: 12rem"><template #body="{ data }">{{ data.controlCode }}<small class="muted">{{ data.controlName }}</small></template></Column>
          <Column field="phase" header="Fase" sortable style="min-width: 12rem"><template #body="{ data }"><Tag v-if="data.excluded" value="No se le hace" severity="secondary" /><template v-else>{{ data.phase }}</template></template></Column>
          <Column v-if="canEdit" header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.controlCode} en ${data.owner}`" @click="ruleMenu($event, data as unknown as ControlRule)" /></template></Column>
        </GenericDataTable></div>
      </section>
      <small class="muted">Cada orden copia sus controles al confirmarse. Los cambios valen para las que se confirmen desde ahora.</small>
    </div>
    <Menu ref="menu" :model="items" popup />
    <DlgControl v-model:visible="editing" :control="chosen" @saved="(s, name) => done(s, 'Control guardado', name)" />
    <DlgRegla v-model:visible="ruling" :rule="rule" :controls="setup.controls" :classes="classes" :phases="setup.phases" @saved="(s) => done(s, 'Guardado', '')" />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import type { ClassOption } from "@/services/Calidad/certificatesApi";
import { limits, MODE, named, PLACE, qualityApi, qualityMessage, scopeText, type ControlRule, type InspectionMode, type InspectionPlace, type Point, type QualityControl, type QualitySetup } from "@/services/Calidad/qualityControlsApi";
import DlgControl from "./Dlg_ControlCalidad.vue";
import DlgRegla from "./Dlg_ReglaControl.vue";

/** Catálogo de controles y a qué clases o artículos se hacen. */
defineProps<{ setup: QualitySetup; classes: ClassOption[]; canEdit: boolean }>();
const emit = defineEmits<{ changed: [setup: QualitySetup] }>();
const toast = useToast();
const confirm = useConfirm();
const editing = ref(false);
const chosen = ref<QualityControl | null>(null);
const ruling = ref(false);
const rule = ref<ControlRule | null>(null);
function open(c: QualityControl | null) { chosen.value = c; editing.value = true; }
function openRule(r: ControlRule | null) { rule.value = r; ruling.value = true; }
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
.cc { display: grid; gap: 1.4rem; }
.cc header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 0.6rem; }
.cc h3 { margin: 0; font-size: 1.05rem; }
.tt-shell { height: 300px; }
.muted { color: var(--p-text-muted-color); }
small.muted, .line { display: block; }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty.small { padding: 2rem 1.5rem; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
