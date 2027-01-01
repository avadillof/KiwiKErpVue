<script setup>
import {computed,ref} from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import {actions} from './modelo.mjs'
const props=defineProps(['node','cat','result','look','enabled'])
const find=ref('')
const items=computed(()=>props.cat.rows.filter(a=>(a.code+' '+a.description).toLowerCase().includes(find.value.toLowerCase())).slice(0,40))
const n=computed(()=>props.node)
const item=computed(()=>props.result.item)
const NATURE={PHYSICAL:'Físico',PHANTOM:'Fantasma',CONSUMABLE:'Consumible',SERVICE:'Servicio'},SUPPLY={MAKE:'Se fabrica',BUY:'Se compra',SUBCONTRACT:'Se subcontrata',MAKE_OR_BUY:'Se fabrica o se compra'}
/** Lo que se conoce a cada lado. Lo que falta en los dos no se enseña. */
const sides=computed(()=>item.value?[
  ['Unidad',n.value.unit,item.value.unit],['Revisión',n.value.rev,item.value.rev],['Configuración',n.value.config,item.value.config],['Clase',n.value.classification,item.value.classification],
  ['Naturaleza',NATURE[n.value.nature]||n.value.nature,NATURE[item.value.nature]||item.value.nature],['Suministro',SUPPLY[n.value.supply]||n.value.supply,SUPPLY[item.value.supply]||item.value.supply]
].filter(r=>r[1]||r[2]):[])
const detail=computed(()=>{
  const r=props.result
  if(r.state===0)return 'Datos técnicos contrastados por Ingeniería'
  return props.look.tone==='ok'&&/ · (Verificar|Confirmar) /.test(r.why)?'Falta contrastar sus datos técnicos':r.why
})
const options=computed(()=>actions.map(a=>({value:a,off:!item.value&&!['Pendiente','Proponer alta'].includes(a)})))
const attrs=computed(()=>(item.value?.attrs||[]).map(a=>({name:a.attributeName||a.name||a.label||a.attributeCode||a.code,value:a.value??a.displayValue??a.textValue??a.numberValue,raw:a})))
function select(row,action){
  Object.assign(n.value,{link:row?.id??null,code:row?.code||'',ack:false,revision:'',action})
}
</script>
<template>
  <div class="identity">
    <p class="verdict" :class="cat.rows.length?look.tone:'none'" :title="result.why"><i :class="look.icon"></i><span><b>{{cat.rows.length?look.label:result.label}}</b><small>{{detail}}</small></span></p>
    <div v-if="item" class="erpCard">
      <small>En KiwiKERP</small>
      <b>{{item.code}}</b><span>{{item.description}}</span>
      <Button v-if="enabled&&n.link!==item.id" label="Es este" icon="pi pi-check" size="small" @click="select(item,'Reutilizar')"/>
      <span v-else-if="n.link===item.id" class="linked"><i class="pi pi-link"></i>Elegido</span>
    </div>
    <table v-if="sides.length" class="sides">
      <thead><tr><th></th><th>Diseño</th><th>KiwiKERP</th></tr></thead>
      <tbody><tr v-for="[label,cad,erp] in sides" :key="label" :class="{differs:cad&&erp&&cad!==erp}"><th scope="row">{{label}}</th><td>{{cad||'—'}}</td><td>{{erp||'—'}}</td></tr></tbody>
    </table>
    <details v-if="item"><summary>Más de este artículo</summary>
      <dl class="more">
        <template v-for="(a,i) in attrs" :key="i"><dt>{{a.name||'Atributo'}}</dt><dd>{{a.name?a.value??'—':JSON.stringify(a.raw)}}</dd></template>
        <dt>Listas de materiales</dt><dd>{{item.bom?.map(b=>b.revision+' ('+({ACTIVE:'vigente',DRAFT:'borrador',OBSOLETE:'obsoleta'}[b.status]||b.status)+')').join(', ')||'Ninguna'}}</dd>
        <dt>Ruta</dt><dd>{{item.process||'Ninguna'}}</dd>
      </dl>
    </details>
    <template v-if="enabled">
      <IconField v-if="cat.rows.length"><InputIcon class="pi pi-search"/><InputText type="search" v-model.trim="find" :placeholder="item?'Buscar otro artículo':'Buscar el artículo'" aria-label="Buscar en KiwiKERP" fluid/></IconField>
      <div v-if="find" class="results">
        <button v-for="a in items" :key="a.id" @click="select(a,'Reutilizar');find=''"><b>{{a.code}}</b><small>{{a.description}}</small></button>
        <small v-if="!items.length">Ningún artículo coincide.</small>
      </div>
      <label>Qué se hace
        <Select :modelValue="n.action" :options="options" optionLabel="value" optionValue="value" optionDisabled="off" aria-label="Decisión de Ingeniería" fluid @update:modelValue="v=>select(['Pendiente','Proponer alta'].includes(v)?null:item,v)"/>
      </label>
      <label v-if="n.action==='Proponer alta'">Código propuesto<InputText v-model.trim="n.code" fluid/></label>
      <details>
        <summary>Datos técnicos del diseño</summary>
        <label v-for="(label,k) in {config:'Configuración',rev:'Revisión',nature:'Naturaleza',supply:'Suministro',properties:'Atributos técnicos'}" :key="k">{{label}}
          <InputText v-model.trim="n[k]" fluid @update:modelValue="n.ack=false"/>
        </label>
      </details>
      <label v-if="item&&n.link" class="check"><Checkbox v-model="n.ack" binary/>He contrastado los datos técnicos</label>
    </template>
  </div>
</template>
<style scoped>
.identity{display:grid;gap:13px;overflow-wrap:anywhere;margin-bottom:12px}
.ok{--tone:#1b7a4c;--soft:#e5f4ea}.maybe{--tone:#945c00;--soft:#fff1d6}.bad{--tone:#b33530;--soft:#fdeae8}.none{--tone:#5b6d7e;--soft:#eef1f4}
.verdict{display:flex;gap:10px;align-items:center;margin:0;padding:10px 12px;border-radius:9px;background:var(--soft);color:var(--tone)}
.verdict i{font-size:19px}
.verdict small{color:#405264}
.erpCard{display:grid;gap:3px;padding:12px;border:1px solid #dbe5cf;border-radius:9px}
.erpCard b{font-size:16px;color:#213342}
.erpCard .p-button{justify-self:start;margin-top:7px}
.linked{display:flex;gap:6px;align-items:center;margin-top:5px;color:#1b7a4c;font-weight:600}
.sides{margin:0}
.sides th,.sides td{padding:6px 8px;background:none;border-bottom:1px solid #edf1ec;font-weight:400;color:#576c81}
.sides td{color:#213342}
.sides thead th{font-size:12px}
.sides .differs td{color:#b33530;font-weight:600}
.more{display:grid;grid-template-columns:auto 1fr;gap:5px 12px;margin:0;font-size:13px}
.more dt{color:#576c81}.more dd{margin:0;text-align:right}
.results{max-height:220px;overflow:auto;border:1px solid #dbe5cf;border-radius:9px}
.results button{display:block;width:100%;text-align:left;padding:8px 11px;border-radius:0;border-bottom:1px solid #edf1ec}
.results>small{padding:10px}
.identity label{margin:0}
.identity .check{display:flex;flex-direction:row;align-items:center;gap:9px}
</style>
