<script setup>
import {computed,inject} from 'vue'
import {SITUACION} from './aspecto.mjs'
/** ¿Está en el catálogo? Base de datos amarilla, sí; tachada, no. La insignia dice qué falta. */
const props=defineProps(['state'])
const look=computed(()=>SITUACION[props.state])
// Sin catálogo leído no se puede decir que algo no exista.
const read=inject('catalogoLeido',computed(()=>true))
const unknown=computed(()=>!read.value&&props.state==='nada')
const text=computed(()=>unknown.value?'Catálogo sin leer':look.value.label+'. '+look.value.help)
</script>
<template>
  <span class="mark" :class="[look.tone,{missing:state==='nada'&&!unknown}]" role="img" :aria-label="text" :title="text">
    <i class="pi pi-database"></i><i v-if="unknown" class="badge pi pi-question"></i><i v-else-if="look.badge" class="badge" :class="look.badge"></i>
  </span>
</template>
<style scoped>
.mark{position:relative;display:inline-grid!important;place-items:center;flex:0 0 26px!important;width:26px;min-width:26px!important;height:26px;overflow:visible!important;border-radius:8px;background:var(--soft);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--bar) 55%,transparent)}
.mark i.pi-database{color:var(--tone)!important;font-size:14px!important}
.mark i.badge{position:absolute;right:-4px;bottom:-4px;display:grid;place-items:center;width:13px;height:13px;border:1.5px solid #fff;border-radius:50%;background:var(--bar);color:#fff!important;font-size:6.5px!important;font-weight:700}
.exact{--soft:#fff3b8;--tone:#8a6800}
.missing{background:none;box-shadow:none;outline:1.5px dashed #c0cad2;outline-offset:-1.5px}
.missing i.pi-database{color:#a3afba!important}
.missing::after{content:"";position:absolute;width:24px;height:2px;border-radius:2px;background:#8a98a5;box-shadow:0 0 0 1.5px #fff;transform:rotate(-45deg)}
</style>
