<script setup>
import {computed,ref,watch} from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import {NATURALEZAS,naturalezaSugerida,pideNaturaleza} from './ruta.mjs'
/** La naturaleza de todas las piezas nuevas que se fabrican, de una vez. Viene sugerida por su sitio en el diseño; no se pone nada hasta que se acepta. */
const props=defineProps(['visible','session'])
const emit=defineEmits(['update:visible'])
const rows=ref([])
watch(()=>props.visible,v=>{if(v)rows.value=[...props.session.nodes.values()].filter(n=>pideNaturaleza(n)&&!n.naturaleza).map(n=>({n,code:n.code||n.name,description:n.description,value:naturalezaSugerida(props.session,n)}))},{immediate:true})
const ready=computed(()=>rows.value.length&&rows.value.every(r=>r.value))
function accept(){
  for(const r of rows.value)r.n.naturaleza=r.value
  emit('update:visible',false)
}
</script>
<template>
  <Dialog appendTo="self" :visible="visible" modal class="kiwik-dialog" header="Naturaleza de las piezas nuevas" :draggable="false" :style="{width:'820px',maxWidth:'96vw'}" @update:visible="v=>emit('update:visible',v)">
    <p>La sugerencia sale de su sitio en el diseño. Repásala y cambia lo que no encaje.</p>
    <DataTable :value="rows" dataKey="n.id" size="small" scrollable scrollHeight="48vh">
      <Column header="Artículo"><template #body="{data}"><b>{{data.code}}</b><small class="what">{{data.description}}</small></template></Column>
      <Column header="Naturaleza" style="width:330px"><template #body="{data}"><Select v-model="data.value" :options="NATURALEZAS" optionLabel="label" optionValue="value" size="small" :aria-label="'Naturaleza de '+data.code" fluid/><small class="what">{{NATURALEZAS.find(x=>x.value===data.value)?.help}}</small></template></Column>
      <template #empty>Todas tienen ya la suya.</template>
    </DataTable>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" label="Cancelar" @click="emit('update:visible',false)"/>
      <Button :label="rows.length===1?'Aceptar':'Aceptar las '+rows.length" icon="pi pi-check" :disabled="!ready" @click="accept"/>
    </div></div></template>
  </Dialog>
</template>
<style scoped>
p{margin:0 0 12px}.what{display:block}
</style>
