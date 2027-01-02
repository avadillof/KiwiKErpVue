<script setup>
import {computed} from 'vue'
import {FASE} from './ruta.mjs'
/** De dónde sale la fase: del catálogo, nueva propuesta por la IA o nueva puesta por Ingeniería. */
const props=defineProps({from:String,text:Boolean,chosen:Boolean})
const look=computed(()=>FASE[props.from])
</script>
<template><span v-if="look" class="phase" :class="from" :title="text?undefined:look.label" :role="text?undefined:'img'" :aria-label="text?undefined:look.label"><i :class="look.icon" aria-hidden="true"></i><template v-if="text">{{look.label}}<span v-if="chosen&&from==='master'" class="by"><b class="pi pi-sparkles" aria-hidden="true"></b>Elegida por la IA</span></template></span></template>
<style scoped>
.phase{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:500;color:#576c81;white-space:nowrap}
i{display:grid;place-items:center;flex:none;width:21px;height:21px;border-radius:6px;background:#e9eff4;color:#41607a;font-size:11.5px}
/* El mismo que llevan en Estructuras los artículos que ya existen. */
.master i{background:#fff3b8;box-shadow:inset 0 0 0 1px #f0dd94;color:#8a6800}.phase.ia,.by{color:#6a3fab}.by{display:inline-flex;align-items:center;gap:5px;margin-left:6px}.by b{font-size:11.5px;font-weight:400}
.ia i{background:#f0eafa;color:#6a3fab}.own i{background:#e4f0cc;color:#3f5c00}
</style>
