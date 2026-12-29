<template>
  <div>
    <div v-if="!products.length" class="tt-empty"><i class="pi pi-box" aria-hidden="true"></i><b>Ningún artículo está marcado «Con certificado»</b><p>La casilla está en la ficha de cada producto: Documentación, apartado Certificados.</p></div>
    <template v-else>
      <div class="pa-filters"><IconField><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar por código, descripción o clase" aria-label="Buscar artículos" fluid /></IconField><Select v-model="onlyPending" :options="WHICH" optionLabel="label" optionValue="value" aria-label="Qué artículos ver" /></div>
      <div class="tt-shell">
        <GenericDataTable :localRows="rows" :showPaginator="true" :pageSize="25">
          <Column field="code" header="Artículo" sortable style="min-width: 11rem"><template #body="{ data }"><button type="button" class="pa-link" @click="open(data as unknown as ProductCertificates)">{{ data.code }}</button><small class="muted">{{ data.description }}</small></template></Column>
          <Column field="className" header="Clase" sortable style="min-width: 12rem" />
          <Column field="state" header="Situación" sortable style="min-width: 10rem"><template #body="{ data }"><Tag v-if="data.state === 'UNSET'" value="Sin configurar" severity="warn" /><Tag v-else-if="data.state === 'EXEMPT'" value="Exento" severity="secondary" v-tooltip.top="'Se ha decidido que no necesita ninguno'" /><Tag v-else :value="data.required === 1 ? '1 requisito' : `${data.required} requisitos`" severity="success" /></template></Column>
          <Column header="Certificados que se piden" style="min-width: 16rem"><template #body="{ data }">{{ names(data as unknown as ProductCertificates) || "—" }}</template></Column>
          <Column field="notices" header="Avisos" sortable style="width: 7rem"><template #body="{ data }"><span v-if="data.notices" v-tooltip.top="notice(data as unknown as ProductCertificates)" class="pa-warn"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ data.notices }}</span><span v-else class="muted">—</span></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${data.code}`" @click="openMenu($event, data as unknown as ProductCertificates)" /></template></Column>
        </GenericDataTable>
      </div>
    </template>
    <Menu ref="menu" :model="items" popup />
    <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="`Certificados de ${chosen?.code ?? ''}`" :style="{ width: 'min(860px, 96vw)' }" :draggable="false">
      <CertificadosProducto v-if="chosen" :productId="chosen.id" :flagged="true" @changed="emit('changed')" />
      <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text @click="visible = false" /></div></div></template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Select from "primevue/select";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import type { ProductCertificates } from "@/services/Calidad/certificatesApi";
import CertificadosProducto from "./Pn_CertificadosProducto.vue";

/** Artículos marcados «Con certificado» y lo que se les pide. */
const props = defineProps<{ products: ProductCertificates[] }>();
const onlyPending = defineModel<boolean>("onlyPending", { default: false });
const WHICH = [{ value: false, label: "Todos" }, { value: true, label: "Sin configurar" }];
const emit = defineEmits<{ changed: [] }>();
const search = ref("");
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const rows = computed(() => props.products
  .filter((p) => (!onlyPending.value || p.state === "UNSET") && plain(`${p.code} ${p.description} ${p.className}`).includes(plain(search.value.trim())))
  .map((p) => ({ ...p, notices: p.lines.reduce((n, l) => n + l.warnings.length, 0) })));
const names = (p: ProductCertificates) => p.lines.filter((l) => !l.excluded && l.typeActive).map((l) => l.typeName).join(", ");
const notice = (p: ProductCertificates) => p.lines.flatMap((l) => l.warnings.map((w) => `${l.typeName}: ${w}`)).join("\n");
const visible = ref(false);
const chosen = ref<ProductCertificates | null>(null);
function open(p: ProductCertificates) { chosen.value = p; visible.value = true; }
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function openMenu(event: Event, p: ProductCertificates) { items.value = [{ label: "Ver y configurar certificados", icon: "pi pi-verified", command: () => open(p) }]; menu.value?.toggle(event); }
</script>

<style scoped>
.pa-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; padding-bottom: 0.85rem; }
.pa-filters > :first-child { flex: 0 1 28rem; }
.tt-shell { height: var(--quality-height, clamp(380px, calc(100dvh - 490px), 760px)); }
.muted { color: var(--p-text-muted-color); }
small.muted { display: block; }
.pa-link { padding: 0; border: 0; background: none; color: var(--p-primary-800); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.pa-link:hover { text-decoration: underline; }
.pa-warn { color: var(--p-orange-700); }
.tt-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 4rem 1.5rem; text-align: center; }
.tt-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.tt-empty p { max-width: 60ch; margin: 0 0 0.5rem; color: var(--p-text-muted-color); line-height: 1.5; }
</style>
