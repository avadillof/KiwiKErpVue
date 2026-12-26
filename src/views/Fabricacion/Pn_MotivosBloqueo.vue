<template>
  <div class="blk">
    <div v-for="(item, i) in items" :key="i" class="blk-item">
      <Tag v-if="item.kind !== 'other'" :value="item.label" :icon="ICON[item.kind]" :severity="item.kind === 'material' ? 'warn' : 'info'" />
      <span v-else class="blk-other"><i class="pi pi-lock" aria-hidden="true"></i>{{ item.label }}</span>
      <small v-if="item.ref" class="blk-ref">{{ item.ref }}</small>
      <ul v-if="item.parts?.length" class="blk-parts">
        <li v-for="part in item.parts" :key="part.code"><b>{{ part.code }}</b><span>{{ part.missing === part.needed ? `faltan ${part.missing}` : `faltan ${part.missing} de ${part.needed}` }}<small v-if="part.stock"> · {{ part.stock === part.missing ? "sin stock suficiente" : `en almacén faltan ${part.stock}` }}</small></span></li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Tag from "primevue/tag";
import { summarizeBlocks, type BlockKind } from "@/services/Fabricacion/blockReasons";

/** Motivos de bloqueo del Back como etiquetas, con el material que falta en lista. Solo presenta. */
const props = defineProps<{ reasons: string[] | null | undefined }>();
const items = computed(() => summarizeBlocks(props.reasons));
const ICON: Record<BlockKind, string> = { material: "pi pi-box", phase: "pi pi-link", child: "pi pi-sitemap", other: "pi pi-lock" };
</script>

<style scoped>
.blk { display: grid; gap: 8px; }
.blk-item { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.blk-ref { color: #56637a; overflow-wrap: anywhere; }
.blk-other { display: inline-flex; gap: 6px; }
.blk-other i { margin-top: 4px; font-size: .75rem; }
.blk-parts { flex: 1 0 100%; display: grid; gap: 0; margin: 2px 0 0; padding: 0; list-style: none; }
.blk-parts li { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; border-top: 1px solid #f0dfc0; font-size: .84rem; }
.blk-parts b { font-weight: 600; overflow-wrap: anywhere; }
.blk-parts span { flex: none; color: #7a4a00; }
</style>
