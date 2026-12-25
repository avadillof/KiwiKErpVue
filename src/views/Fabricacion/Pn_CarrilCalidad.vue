<template>
  <div class="cq" :style="{ height: height + 'px' }">
    <button v-for="mark in items" :key="mark.m.id" v-tooltip.bottom="{ value: milestoneTitle(mark.m), showDelay: 200, pt: { text: { style: 'white-space: pre-line' } } }" type="button" class="cq-mark"
      :class="[mark.m.milestone.toLowerCase(), { estimated: mark.m.estimated, left: mark.left }]" :style="{ left: mark.x + 'px', top: 7 + mark.level * MARK_H + 'px' }" :aria-label="milestoneTitle(mark.m)" @click="open(mark.m.orderId, mark.m.id)">
      <i class="cq-gem" aria-hidden="true"><i :class="MILESTONE[mark.m.milestone].icon"></i></i>
      <span><b>{{ mark.m.name }}</b> {{ MILESTONE[mark.m.milestone].label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { inject } from "vue";
import { MARK_H, MILESTONE, milestoneTitle, OPEN_INSPECTION, type Mark } from "@/services/Fabricacion/qualityMilestones";

/** Carril de hitos de Calidad: rombo hueco si es una espera estimada, relleno si ya está resuelta. */
defineProps<{ items: (Mark & { left: boolean; level: number })[]; height: number }>();
const open = inject(OPEN_INSPECTION, () => {});
</script>

<style scoped>
.cq { position: relative; box-sizing: border-box; border-bottom: 1px solid #dce3db; background: #faf8ff; }
.cq-mark { position: absolute; display: flex; align-items: center; gap: 9px; height: 24px; margin-left: -11px; padding: 0; border: 0; background: none; color: #37304f; font: inherit; font-size: .84rem; cursor: pointer; --tone: #6941b8; }
.cq-mark.left { flex-direction: row-reverse; margin-left: 11px; transform: translateX(-100%); }
.cq-mark span { max-width: 340px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cq-mark:hover b { text-decoration: underline; }
.cq-mark:focus-visible { outline: 2px solid #6941b8; outline-offset: 2px; border-radius: 4px; }
.cq-gem { display: grid; flex: 0 0 auto; width: 18px; height: 18px; margin: 0 2px; place-items: center; box-sizing: border-box; border: 2px solid var(--tone); border-radius: 3px; background: var(--tone); color: #fff; transform: rotate(45deg); }
.cq-gem > i { font-size: .62rem; transform: rotate(-45deg); }
.estimated .cq-gem { background: #fff; color: var(--tone); }
.ok { --tone: #22774a; }
.nok { --tone: #b42323; }
.waived { --tone: #596273; }
</style>
