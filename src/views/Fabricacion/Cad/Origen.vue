<script setup>
import {computed} from 'vue'
import {ORIGEN} from './ruta.mjs'
/** De dónde sale un dato: verde si está acreditado, ámbar si es una estimación. */
const props=defineProps(['basis','brief'])
const look=computed(()=>{
  const o=ORIGEN[props.basis?.kind]
  // Sin fuente, quien lo estima es la IA; con ella, es un dato de otra ruta que aquí habría que confirmar.
  return o&&props.basis.kind==='ESTIMATE'&&!props.basis.source?{...o,label:'Estimado por la IA',icon:'pi pi-sparkles',ia:true}:o
})
const title=computed(()=>[look.value?.label,props.basis?.source,props.basis?.reason].filter(Boolean).join('. '))
</script>
<template><span v-if="look" class="origin" :class="{ok:look.ok,ia:look.ia}" :title="title"><i :class="look.icon"></i><template v-if="!brief">{{look.label}}</template></span></template>
<style scoped>
.origin{display:inline-flex;align-items:center;gap:5px;padding:1px 7px;border-radius:6px;background:#fff0d9;color:#8a4c00;font-size:11.5px;font-weight:600;white-space:nowrap}
.origin.ok{background:#e5f4ea;color:#1b6a43}
.origin i{font-size:11px}
/* Todo lo que pone la IA se ve igual: destellos morados, sin fondo. */
.origin.ia{padding:0;background:none;color:#6a3fab;font-size:12px;font-weight:500}.origin.ia i{font-size:11.5px}
</style>
