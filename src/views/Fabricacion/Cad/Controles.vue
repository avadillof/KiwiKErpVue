<script setup>
import {computed,ref,watch} from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import {faseDe,posicion} from './ruta.mjs'
/** Los controles configurados en Calidad, para verlos y marcar varios a la vez. Se hacen dentro de una operación: si no viene ya dicha, se elige aquí. */
const props=defineProps(['visible','shop','route','operation'])
const emit=defineEmits(['update:visible'])
const find=ref(''),marked=ref([]),where=ref(null)
const ops=computed(()=>(props.route?.operations||[]).map(o=>({key:o.key,label:posicion(props.route,o.key)+' '+(faseDe(o,props.shop)||'Sin fase')})))
watch(()=>props.visible,v=>{if(v){find.value='';marked.value=[];where.value=props.operation||(ops.value.length===1?ops.value[0].key:null)}},{immediate:true})
const op=computed(()=>props.route?.operations.find(o=>o.key===where.value))
const used=computed(()=>new Set(op.value?.controls.map(c=>c.controlId)))
watch(used,v=>{marked.value=marked.value.filter(id=>!v.has(id))})
const plain=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
const rows=computed(()=>{const t=plain(find.value);return (props.shop?.controls||[]).filter(c=>!t||plain(c.name+' '+c.code+' '+(c.checks||'')).includes(t))})
function add(){
  // Lo marcado se añade aunque el buscador lo esconda.
  for(const c of props.shop.controls)if(marked.value.includes(c.id))op.value.controls.push({controlId:c.id,name:c.name,criterion:''})
  op.value.quality=true
  emit('update:visible',false)
}
</script>
<template>
  <Dialog appendTo="self" :visible="visible" modal class="kiwik-dialog" header="Controles de Calidad" :draggable="false" :style="{width:'760px',maxWidth:'96vw'}" @update:visible="v=>emit('update:visible',v)">
    <div class="tools">
      <IconField><InputIcon class="pi pi-search"/><InputText v-model.trim="find" type="search" placeholder="Buscar por control o por lo que comprueba" aria-label="Buscar control" fluid/></IconField>
      <Select v-if="!operation" v-model="where" :options="ops" optionLabel="label" optionValue="key" placeholder="¿En qué operación se hace?" aria-label="Operación" fluid/>
      <p v-else>Operación {{ops.find(o=>o.key===operation)?.label}}</p>
    </div>
    <div class="all">
      <label v-for="c in rows" :key="c.id" class="one" :class="{on:marked.includes(c.id),used:used.has(c.id)}">
        <Checkbox v-model="marked" :value="c.id" :disabled="used.has(c.id)" :aria-label="c.name"/>
        <span class="what"><b>{{c.name}}</b><small>{{c.code}}</small>
          <span v-if="c.points?.length" class="points"><em v-for="p in c.points" :key="p">{{p}}</em></span></span>
        <span class="how"><template v-if="used.has(c.id)"><i class="pi pi-check"></i>Ya lo lleva</template><template v-else><span v-if="c.external"><i class="pi pi-id-card"></i>Inspección externa</span><span v-if="c.perUnit!==undefined"><i class="pi pi-clone"></i>{{c.perUnit?'Por unidad':'Uno por orden'}}</span><span v-if="c.byQuality"><i class="pi pi-verified"></i>Lo valida Calidad</span></template></span>
      </label>
      <p v-if="!rows.length" class="empty">{{find?'Ningún control coincide con «'+find+'».':'No hay controles activos. Se crean en Calidad, en Controles en fábrica.'}}</p>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" label="Cancelar" @click="emit('update:visible',false)"/>
      <Button :label="marked.length>1?'Añadir '+marked.length+' controles':'Añadir control'" icon="pi pi-check" :disabled="!marked.length||!op" :title="marked.length&&!op?'Elige en qué operación se hace':undefined" @click="add"/>
    </div></div></template>
  </Dialog>
</template>
<style scoped>
.tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center;gap:10px 14px;margin-bottom:12px}.tools p{margin:0;font-weight:600;color:#33475b}
.all{display:grid;gap:8px;align-content:start;height:min(50vh,430px);overflow:auto;padding:1px;scrollbar-width:thin}
.one.one{display:flex;flex-direction:row;align-items:flex-start;gap:13px;margin:0;padding:12px 14px;border:1px solid #e1e9d8;border-radius:11px;background:#fff;color:#213342;font-size:13px;font-weight:400;cursor:pointer}
.one.one:hover{border-color:#b9cf7c}.one.one.on{border-color:#9cc10a;background:#f4f9e6;box-shadow:inset 0 0 0 1px #9cc10a}.one.one.used{background:#f7f9f5;cursor:default;border-color:#e1e9d8}
.what{flex:1;min-width:0}.what b{font-size:14px}.what small{display:block;color:#66788a}
.points{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}.points em{padding:2px 9px;border-radius:6px;background:#eef3e6;color:#3b5230;font-size:12.5px;font-style:normal}
.how{display:grid;gap:3px;flex:none;color:#576c81;font-size:12.5px}.how i{margin-right:6px;font-size:12px;color:#719400}.empty{margin:18px 0;text-align:center}
@media(max-width:620px){.tools{grid-template-columns:minmax(0,1fr)}.one.one{flex-wrap:wrap}.how{padding-left:33px}}
</style>
