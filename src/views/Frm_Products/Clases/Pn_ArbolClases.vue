<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Select from "primevue/select";
import Skeleton from "primevue/skeleton";
import TreeTable from "primevue/treetable";
import type { TechnicalClass } from "./clases";

/** El árbol de clases, con su búsqueda y su menú. No guarda nada: avisa de lo que se pide. */
const props = defineProps<{ rows: TechnicalClass[]; inherited: Map<number, number>; loading: boolean; canEdit: boolean }>();
const emit = defineEmits<{ create: [parent?: TechnicalClass]; edit: [row: TechnicalClass]; attributes: [row: TechnicalClass]; copy: [row: TechnicalClass]; toggle: [row: TechnicalClass]; remove: [row: TechnicalClass]; refresh: [] }>();

const find = ref("");
const view = ref("all");
const VIEWS = [
  { label: "Todas las clases", value: "all" },
  { label: "Solo activas", value: "active" },
  { label: "Solo inactivas", value: "inactive" },
];
const expanded = ref<Record<string, boolean>>({});
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const filtering = computed(() => !!find.value || view.value !== "all");
const matches = (row: TechnicalClass) =>
  (view.value === "all" || (view.value === "active") === row.active) && (!find.value || plain(`${row.name} ${row.code}`).includes(plain(find.value)));

type Node = { key: string; data: TechnicalClass & { hit: boolean }; children: Node[] };
const tree = computed(() => {
  const nodes = new Map<number, Node>();
  props.rows.forEach((row) => nodes.set(row.pkid, { key: String(row.pkid), data: { ...row, hit: matches(row) }, children: [] }));
  const roots: Node[] = [];
  props.rows.forEach((row) => {
    const node = nodes.get(row.pkid)!;
    const parent = row.parentId ? nodes.get(row.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  });
  if (!filtering.value) return roots;
  // Se conserva la rama de lo encontrado, para que se vea de dónde cuelga.
  const keep = (list: Node[]): Node[] => list.map((node) => ({ ...node, children: keep(node.children) })).filter((node) => node.data.hit || node.children.length);
  return keep(roots);
});
function expandAll() {
  const keys: Record<string, boolean> = {};
  const visit = (list: Node[]) => list.forEach((node) => { if (node.children.length) { keys[node.key] = true; visit(node.children); } });
  visit(tree.value);
  expanded.value = keys;
}
// Al abrirlo se ve entero; después se respeta lo que se haya plegado, salvo que se busque algo.
watch([() => props.rows.length > 0, find, view], expandAll, { immediate: true });
// Una clase recién creada o movida no se queda escondida dentro de una rama plegada.
watch(() => props.rows, (now, before) => {
  const was = new Map(before.map((row) => [row.pkid, row.parentId]));
  const open = before.length ? now.filter((row) => row.parentId && was.get(row.pkid) !== row.parentId) : [];
  if (!open.length) return;
  const keys = { ...expanded.value }, parents = new Map(now.map((row) => [row.pkid, row.parentId]));
  open.forEach((row) => { for (let id = row.parentId, left = 20; id && left--; id = parents.get(id) ?? null) keys[id] = true; });
  expanded.value = keys;
});
const shown = computed(() => props.rows.filter(matches).length);
const active = computed(() => props.rows.filter((row) => row.active).length);

const menu = ref();
const picked = ref<TechnicalClass | null>(null);
const root = computed(() => picked.value?.code === "PRODUCT");
const items = computed(() => {
  const row = picked.value;
  if (!row) return [];
  return [
    { label: "Añadir clase hija", icon: "pi pi-plus", disabled: !row.active, command: () => emit("create", row) },
    { label: "Editar", icon: "pi pi-pencil", disabled: root.value, command: () => emit("edit", row) },
    { separator: true },
    { label: "Atributos técnicos", icon: "pi pi-sliders-h", disabled: root.value || !row.active, command: () => emit("attributes", row) },
    { label: "Copiar atributos de otra clase", icon: "pi pi-copy", disabled: root.value || !row.active, command: () => emit("copy", row) },
    { separator: true },
    { label: row.active ? "Desactivar" : "Activar", icon: row.active ? "pi pi-eye-slash" : "pi pi-eye", disabled: root.value, command: () => emit("toggle", row) },
    { label: "Eliminar", icon: "pi pi-trash", disabled: root.value, command: () => emit("remove", row) },
  ];
});
function openMenu(event: Event, row: TechnicalClass) {
  picked.value = row;
  menu.value.toggle(event);
}
</script>

<template>
  <section class="clases">
    <div class="tools">
      <IconField class="find"><InputIcon class="pi pi-search" /><InputText v-model.trim="find" type="search" placeholder="Buscar registros..." aria-label="Buscar clase" fluid /></IconField>
      <Select v-model="view" :options="VIEWS" optionLabel="label" optionValue="value" class="view" aria-label="Qué clases ver" />
      <Button v-if="canEdit" label="Nueva clase" icon="pi pi-plus" @click="emit('create')" />
      <Button icon="pi pi-angle-double-down" text rounded severity="secondary" class="wide" title="Expandir todo" aria-label="Expandir todo" @click="expandAll" />
      <Button icon="pi pi-angle-double-up" text rounded severity="secondary" class="wide" title="Contraer todo" aria-label="Contraer todo" @click="expanded = {}" />
      <Button icon="pi pi-refresh" text rounded severity="secondary" title="Refrescar" aria-label="Refrescar" :loading="loading" @click="emit('refresh')" />
    </div>
    <div v-if="loading && !rows.length" class="waiting"><Skeleton v-for="i in 6" :key="i" height="42px" /></div>
    <TreeTable v-else v-model:expandedKeys="expanded" :value="tree" scrollable scrollHeight="flex" class="tree">
      <Column field="name" header="Clase" expander style="min-width: 270px">
        <template #body="{ node }">
          <div class="name" :class="{ context: filtering && !node.data.hit }">
            <i :class="['pi', node.data.code === 'PRODUCT' ? 'pi-box' : node.children?.length ? 'pi-folder' : 'pi-tag']"></i>
            <div><b>{{ node.data.name }}</b><small>{{ node.data.code === "PRODUCT" ? "Clase general, solo para comprar o producto estándar" : node.data.code }}</small></div>
          </div>
        </template>
      </Column>
      <Column header="Productos" style="width: 120px"><template #body="{ node }"><span :class="{ zero: !node.data.productCount }">{{ node.data.productCount || "—" }}</span></template></Column>
      <Column header="Atributos" style="width: 175px">
        <template #body="{ node }">
          <span v-if="node.data.attributeCount || inherited.get(node.data.pkid)">{{ node.data.attributeCount || 0 }} {{ node.data.attributeCount === 1 ? "propio" : "propios" }}<small v-if="inherited.get(node.data.pkid)" class="inherited">{{ inherited.get(node.data.pkid) }} {{ inherited.get(node.data.pkid) === 1 ? "heredado" : "heredados" }}</small></span>
          <span v-else class="zero">—</span>
        </template>
      </Column>
      <Column header="Clases hijas" style="width: 125px"><template #body="{ node }"><span :class="{ zero: !node.data.childCount }">{{ node.data.childCount || "—" }}</span></template></Column>
      <Column header="Estado" style="width: 115px"><template #body="{ node }"><span class="status" :class="node.data.active ? 'on' : 'off'">{{ node.data.active ? "Activa" : "Inactiva" }}</span></template></Column>
      <Column v-if="canEdit" header="Acciones" style="width: 100px">
        <template #body="{ node }"><Button icon="pi pi-ellipsis-v" text rounded severity="secondary" :aria-label="'Acciones de ' + node.data.name" aria-haspopup="true" @click="openMenu($event, node.data)" /></template>
      </Column>
      <template #empty><div class="empty">{{ filtering ? "Ninguna clase coincide. Cambia la búsqueda o el filtro." : "No hay clases." }}</div></template>
    </TreeTable>
    <footer><span><i class="pi pi-database"></i>Total: {{ filtering ? `${shown} de ${rows.length}` : rows.length }}</span><span>{{ active }} activas</span></footer>
    <Menu ref="menu" :model="items" popup />
  </section>
</template>

<style scoped>
.clases { display: flex; flex-direction: column; min-height: 0; height: 100%; overflow: hidden; border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding: 0.75rem 1rem; border-bottom: 1px solid #e5e7eb; }
.find { flex: 1 1 220px; min-width: 0; }
.view { width: 190px; }
.waiting { display: grid; gap: 8px; padding: 14px 16px; }
.tree { flex: 1; min-height: 0; }
/* La cabecera verde de las demás tablas; la común solo alcanza a DataTable. */
.tree :deep(.p-treetable-thead > tr > th) { border-bottom: 1px solid #9dbc28; border-right: 1px solid rgba(255, 255, 255, 0.35); background: linear-gradient(to bottom, #d9f46d 0%, #c8ea4a 55%, #bddf39 100%); color: #5e7f05; font-size: 0.82rem; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; }
.tree :deep(.p-treetable-tbody > tr > td) { padding: 6px 14px; border-bottom: 1px solid #edf0f2; vertical-align: middle; }
.tree :deep(.p-treetable-tbody > tr:hover) { background: #f8fce8; }
.tree :deep(.p-treetable-node-toggle-button) { color: #6f8700; }
.tree :deep(.p-treetable-body-cell-content) { display: flex; align-items: center; gap: 0.4rem; }
.name { display: flex; align-items: center; gap: 0.65rem; min-width: 0; }
.name > i { color: #7d9900; }
.name b, .name small { display: block; }
.name b { font-weight: 600; }
.name small, .inherited { color: #64707d; font-size: 0.74rem; }
.name.context { opacity: 0.55; }
.inherited { display: block; }
.zero { color: #7b8794; }
.status { padding: 0.2rem 0.6rem; border-radius: 999px; font-size: 0.78rem; font-weight: 700; }
.status.on { color: #166534; background: #dcfce7; }
.status.off { color: #991b1b; background: #fee2e2; }
.empty { padding: 1.5rem; text-align: center; color: #64707d; }
footer { display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 1rem; border-top: 1px solid #e5e7eb; color: #64707d; font-size: 0.82rem; }
footer span:first-child { color: #2563eb; }
footer i { margin-right: 0.45rem; }
@media (max-width: 640px) { .view { flex: 1 1 120px; width: auto; min-width: 0; } .tools .wide { display: none; } }
</style>
