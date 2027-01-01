<script setup>
import {computed,ref,watch} from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import {referencia} from './articulos.mjs'
import {reutilizar} from './propuesta.mjs'
/** Códigos exactos, todos en una lista. Solo se confirma lo que se marca; lo dudoso no entra aquí. */
const props=defineProps(['visible','nodes','matches','units','session'])
const emit=defineEmits(['update:visible','done'])
const marked=ref([]),find=ref(''),reason=ref('')
watch(()=>props.visible,v=>{if(v){marked.value=[];find.value='';reason.value=''}})
const all=computed(()=>props.nodes.map(n=>{const item=props.matches.get(n.id).item;return {id:n.id,n,item,ref:n.id===props.session.root?props.session.ref:referencia(n),units:props.units.get(n.id)||0}}))
const rows=computed(()=>{const t=find.value.toLowerCase();return all.value.filter(r=>!t||(r.n.name+' '+r.item.code+' '+r.item.description).toLowerCase().includes(t))})
// Lo marcado se guarda aparte: filtrar no lo desmarca.
const shown=computed({
  get:()=>rows.value.filter(r=>marked.value.includes(r.id)),
  set:v=>{const visible=new Set(rows.value.map(r=>r.id));marked.value=[...marked.value.filter(id=>!visible.has(id)),...v.map(r=>r.id)]}
})
function confirm(){
  const chosen=all.value.filter(r=>marked.value.includes(r.id))
  for(const r of chosen)reutilizar(r.n,r.item,reason.value.trim())
  emit('done',chosen.length)
  emit('update:visible',false)
}
</script>
<template>
  <Dialog appendTo="self" :visible="visible" modal class="kiwik-dialog" header="Revisar coincidencias exactas" :draggable="false" :style="{width:'1040px',maxWidth:'97vw'}" @update:visible="v=>emit('update:visible',v)">
    <div class="tools">
      <p>Mismo código en el diseño y en KiwiKERP. Marca las que has comprobado.</p>
      <IconField><InputIcon class="pi pi-search"/><InputText type="search" v-model="find" size="small" placeholder="Buscar" aria-label="Buscar coincidencia" fluid/></IconField>
    </div>
    <DataTable v-model:selection="shown" :value="rows" dataKey="id" size="small" scrollable scrollHeight="46vh" class="exact-table">
      <Column selectionMode="multiple" headerStyle="width:42px"/>
      <Column field="ref" header="Código" sortable><template #body="{data}"><b>{{data.item.code}}</b><small v-if="data.n.name!==data.ref">{{data.n.name.slice(0,data.n.name.lastIndexOf(')_')+1)}}</small></template></Column>
      <Column field="item.description" header="Descripción en KiwiKERP" sortable/>
      <Column field="item.unit" header="Unidad"/>
      <Column header="Clase"><template #body="{data}">{{data.item.classification.split(' / ').pop()||'—'}}</template></Column>
      <Column field="units" header="Uds." sortable style="text-align:right"/>
      <template #empty>No queda ninguna coincidencia exacta por revisar.</template>
    </DataTable>
    <div class="why"><label for="cad-bulk-why">Justificación, común a todas</label><Textarea id="cad-bulk-why" v-model="reason" rows="2" autoResize placeholder="Por ejemplo: códigos y medidas comprobados con la lista del plano, revisión B" fluid/></div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" label="Cancelar" @click="emit('update:visible',false)"/>
      <Button :label="marked.length?'Confirmar '+marked.length:'Confirmar'" icon="pi pi-check" :disabled="!marked.length||!reason.trim()" @click="confirm"/>
    </div></div></template>
  </Dialog>
</template>
<style scoped>
.tools{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 20px;margin-bottom:10px}
.tools p{margin:0}
.tools>.p-iconfield{width:min(260px,100%)}
.exact-table :deep(small){display:block}
.why{margin-top:14px}
.why label{display:block;margin:0 0 5px;font-size:12px;font-weight:600;color:#576c81}
</style>
