<script setup>
import {computed,ref} from 'vue'
import {actions} from './modelo.mjs'
import {referencia} from './articulos.mjs'
const props=defineProps(['node','cat','result','enabled'])
const find=ref('')
const items=computed(()=>props.cat.rows.filter(a=>(a.code+' '+a.description).toLowerCase().includes(find.value.toLowerCase())).slice(0,40))
const n=computed(()=>props.node)
const item=computed(()=>props.result.item)
function select(row,action){
  Object.assign(n.value,{link:row?.id??null,code:row?.code||'',ack:false,revision:'',action})
}
</script>
<template>
  <div class="identity">
    <strong :style="{color:result.color}">{{result.label}}</strong>
    <p>{{result.why}}</p>
    <small v-if="result.excluded">Referencia excluida como equivalencia. Revisar plano.</small>
    <small>Referencia CAD · {{referencia(n)}}</small>
    <div v-if="item" class="erpCard">
      <b>{{item.code}} · {{item.description}}</b>
      <p>{{item.classification||'Sin clase'}} · {{item.unit||'Unidad pendiente'}}</p>
      <p>{{item.nature||'Naturaleza pendiente'}} · {{item.supply||'Suministro pendiente'}}</p>
      <p>Configuración {{item.config||'sin acreditar'}}</p>
      <p>Revisión CAD · {{n.rev||'sin acreditar'}} · Artículo ERP · {{item.rev||'sin acreditar'}}</p>
      <p>Revisión BOM · {{item.bom?.map(b=>b.revision+' ('+b.status+')').join(', ')||'sin datos'}}</p>
      <details><summary>Propiedades y revisiones</summary>
        <pre>{{item.attrs}}</pre>
        <p>Revisiones de artículo {{item.revisions}}</p>

        <p>Ruta {{item.process||'sin datos'}}</p>
      </details>
      <button v-if="enabled&&n.link!==item.id" @click="select(item,'Reutilizar')">Elegir candidato</button>
    </div>
    <template v-if="enabled">
      <label v-if="cat.rows.length">Buscar en KiwiKERP
        <input type="search" v-model.trim="find" placeholder="Código o descripción">
      </label>
      <div v-if="find" class="results">
        <button v-for="a in items" :key="a.id" @click="select(a,'Reutilizar');find=''">{{a.code}} · {{a.description}} · {{a.unit}} · {{a.rev}}</button>
        <small>{{items.length? 'Hasta 40 resultados. Selección manual.':'Sin resultados en esta consulta.'}}</small>
      </div>
      <label>Decisión de Ingeniería
        <select :value="n.action" @change="select(['Pendiente','Proponer alta'].includes($event.target.value)?null:item,$event.target.value)">
          <option v-for="a in actions" :key="a" :disabled="!item&&!['Pendiente','Proponer alta'].includes(a)">{{a}}</option>
        </select>
      </label>
      <label v-if="n.action==='Proponer alta'">Código propuesto<input v-model.trim="n.code"></label>
      <details>
        <summary>Datos técnicos verificados por Ingeniería</summary>
        <label v-for="(label,k) in {config:'Configuración de pieza',rev:'Revisión de pieza',nature:'Naturaleza',supply:'Estrategia',properties:'Atributos técnicos (JSON de origen)'}" :key="k">{{label}}
          <input v-model.trim="n[k]" @input="n.ack=false">
        </label>
      </details>
      <label v-if="item&&n.link" class="inline"><input type="checkbox" v-model="n.ack">Confirmo la revisión técnica con la fuente indicada</label>
    </template>
    <small>La identificación no acredita stock. Lo calculará el MRP.</small>
  </div>
</template>
<style scoped>
.identity{display:grid;gap:8px;overflow-wrap:anywhere}
.erpCard{padding:10px;background:#f4f8ef;border-radius:8px}
.results{max-height:160px;overflow:auto}
.results button{width:100%;text-align:left;padding:7px;border-bottom:1px solid #dae7cc}
pre{white-space:pre-wrap}
</style>
