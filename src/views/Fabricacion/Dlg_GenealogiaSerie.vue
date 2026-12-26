<template>
  <Dialog v-model:visible="visible" modal header="Genealogía de una serie" :style="{ width: 'min(860px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <form class="gen-search" @submit.prevent="search()">
      <FloatLabel variant="on">
        <InputText id="genCode" v-model="code" autocomplete="off" :disabled="loading" />
        <label for="genCode">Código de serie (o código externo)</label>
      </FloatLabel>
      <Button type="submit" label="Consultar" icon="pi pi-search" :disabled="loading || code.trim().length < 2" />
    </form>
    <div v-if="error" class="gen-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>
    <div v-else-if="loading" class="gen-state"><i class="pi pi-spin pi-spinner"></i> Buscando…</div>
    <div v-else-if="!matches.length" class="gen-state">Escribe una serie para ver de qué componentes está hecha y en qué unidades se usó.</div>
    <div v-for="m in matches" :key="m.id" class="gen-card">
      <div class="gen-title">
        <i class="pi pi-tag"></i> <b>{{ m.code }}</b>
        <Tag :value="m.status" severity="secondary" />
        <span class="gen-sub">{{ m.productCode }} · {{ m.productName }}</span>
        <span v-if="m.externalCode" class="gen-sub">Cód. externo {{ m.externalCode }}</span>
        <Button v-if="canOwn" label="Certificados propios" icon="pi pi-verified" size="small" text class="gen-own" @click="propios?.open({ title: m.code, serialId: m.id })" />
      </div>

      <div class="gen-section">Se usó en</div>
      <p v-if="!m.usedIn.length && !m.unassigned" class="gen-none">No consta que se haya usado en ninguna unidad fabricada.</p>
      <p v-if="m.unassigned" class="gen-warn"><i class="pi pi-info-circle"></i> Consumida por la OF <b>{{ m.unassigned.order }}</b>, pero todavía no consta en qué unidad terminada quedó.</p>
      <ul v-if="m.usedIn.length" class="gen-chain">
        <li v-for="u in m.usedIn" :key="u.id">
          <i class="pi pi-arrow-up"></i>
          <a href="#" @click.prevent="open(u.code)">{{ u.code }}</a> <span class="gen-sub">{{ u.productCode }} · {{ u.productName }} · OF {{ u.order }}</span>
        </li>
      </ul>

      <div class="gen-section">Está hecha con</div>
      <p v-if="!m.components.length" class="gen-none">No tiene series de componentes registradas (compra, saldo inicial o fabricada antes de existir la genealogía).</p>
      <ul v-else class="gen-tree">
        <GenNode v-for="c in m.components" :key="c.id" :node="c" @open="open" />
      </ul>
    </div>
    <DlgDe ref="propios" />
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div><Button label="Cerrar" text severity="secondary" @click="visible = false" /></div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Tag from "primevue/tag";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { canSeeOwn } from "@/services/Calidad/ownCertificatesApi";
import { useSecurityStore } from "@/stores/securityStore";
import DlgDe from "../Calidad/Dlg_CertificadosDe.vue";
import GenNode from "./Pn_GenealogiaNodo.vue";
import type { SerialMatch } from "@/services/Fabricacion/genealogyApi";

const props = defineProps<{ modelValue: boolean; serial?: string | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();

const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const code = ref("");
const security = useSecurityStore();
const canOwn = computed(() => canSeeOwn(security));
const propios = ref<InstanceType<typeof DlgDe>>();
const loading = ref(false);
const error = ref("");
const matches = ref<SerialMatch[]>([]);

async function search(value?: string) {
  if (value !== undefined) code.value = value;
  const wanted = code.value.trim();
  if (wanted.length < 2) return;
  loading.value = true;
  error.value = "";
  try {
    const res = await ordGet<{ matches: SerialMatch[] }>("/WebGetManufacturingSerialGenealogy", { code: wanted });
    matches.value = res.matches;
  } catch (e) {
    matches.value = [];
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}
const open = (serial: string) => search(serial);

watch(() => [props.modelValue, props.serial] as const, ([isOpen, serial]) => {
  if (!isOpen) return;
  matches.value = [];
  error.value = "";
  code.value = serial ?? "";
  if (serial) search();
});
</script>

<style scoped>
.gen-search { display: flex; gap: 0.75rem; align-items: center; margin: 0.5rem 0 1rem; }
.gen-search :deep(.p-inputtext) { min-width: 320px; }
.gen-state, .gen-error { padding: 1.25rem; color: var(--p-text-muted-color); display: flex; gap: 0.5rem; align-items: center; }
.gen-error { color: var(--p-red-500); }
.gen-card { border: 1px solid var(--p-content-border-color); border-radius: 8px; padding: 0.9rem 1rem; margin-bottom: 0.9rem; }
.gen-title { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; font-size: 1.05rem; }
.gen-sub { color: var(--p-text-muted-color); font-size: 0.85rem; }
.gen-section { margin: 0.9rem 0 0.35rem; font-weight: 600; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--p-text-muted-color); }
.gen-none { margin: 0; color: var(--p-text-muted-color); font-size: 0.9rem; }
.gen-warn { margin: 0.25rem 0; color: var(--p-orange-600); font-size: 0.9rem; }
.gen-chain, .gen-tree { list-style: none; margin: 0; padding: 0; }
.gen-chain li { padding: 0.2rem 0; display: flex; gap: 0.4rem; align-items: baseline; }
.gen-own { margin-left: auto; }
</style>
