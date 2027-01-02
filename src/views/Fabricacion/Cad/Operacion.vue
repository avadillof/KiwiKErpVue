<script setup>
import {computed,ref} from 'vue'
import Button from 'primevue/button'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import MultiSelect from 'primevue/multiselect'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import ToggleSwitch from 'primevue/toggleswitch'
import Origen from './Origen.vue'
import Fase from './Fase.vue'
import {origenFase,centrosDe,circular,codigo,externa,faseDe,posicion,situar} from './ruta.mjs'
/** Una operación de la ruta. Todo se puede corregir: lo que se cambia pasa a ser un dato de Ingeniería. */
const props=defineProps(['route','operation','shop','parts','locked','canCenter','canMachine'])
const emit=defineEmits(['resource'])
const o=computed(()=>props.operation)
const phases=computed(()=>(props.shop?.phases||[]).map(p=>({...p,label:p.description+' ('+p.code+')'})))
const centers=computed(()=>{
  const list=centrosDe(o.value,props.shop),now=props.shop?.centers.find(c=>c.id===o.value.centerId)
  return now&&!list.includes(now)?[now,...list]:list
})
const center=computed(()=>props.shop?.centers.find(c=>c.id===o.value.centerId)),machines=computed(()=>center.value?.machines||[]),machine=computed(()=>machines.value.find(m=>m.id===o.value.machineId))
const fits=computed(()=>!center.value||centrosDe(o.value,props.shop).includes(center.value))
const outside=computed(()=>externa(o.value,props.shop))
const before=computed(()=>props.route.operations.filter(x=>x!==o.value).map(x=>({key:x.key,label:posicion(props.route,x.key)+' '+(faseDe(x,props.shop)||'Sin fase'),off:circular(props.route,o.value.key,x.key)})))
const spent=computed(()=>new Map(props.route.operations.filter(x=>x!==o.value).flatMap(x=>x.materials.map(m=>[m,posicion(props.route,x.key)]))))
const parts=computed(()=>props.parts.map(p=>({...p,label:p.code+(spent.value.has(p.id)?', en la '+spent.value.get(p.id):'')})))
const controls=computed(()=>(props.shop?.controls||[]).filter(c=>!o.value.controls.some(x=>x.controlId===c.id))),pick=ref(null)
function phase(id){
  Object.assign(o.value,{phaseId:id,newPhase:null})
  const allowed=centrosDe(o.value,props.shop),own=props.shop.phases.find(p=>p.id===id)?.preferred
  if(!allowed.some(c=>c.id===o.value.centerId))place(allowed.find(c=>c.id===own)?.id??(allowed.length===1?allowed[0].id:null))
}
function place(id){
  const c=props.shop?.centers.find(x=>x.id===id)
  situar(o.value,{centerId:id,machineId:c?.machines.length===1?c.machines[0].id:null})
}
function time(field,v){
  o.value[field]=v
  o.value.basis={...o.value.basis,[field]:v===null?undefined:{kind:'MANUAL'}}
}
function fresh(){Object.assign(o.value,{phaseId:null,newPhase:{code:'',description:'',category:null,ai:false}})}
function named(v){
  const p=o.value.newPhase
  if(!p.code||p.code===codigo(p.description,40))p.code=codigo(v,40)
  p.description=v
}
function addControl(id){
  const c=props.shop.controls.find(x=>x.id===id)
  o.value.controls.push({controlId:c?.id??null,name:c?.name||'',criterion:''})
  o.value.quality=true
  pick.value=null
}
/** Un material se gasta en una sola operación: elegirlo aquí lo quita de la otra. */
function spend(list){
  for(const x of props.route.operations)if(x!==o.value)x.materials=x.materials.filter(m=>!list.includes(m))
  o.value.materials=list
}
const TIMES=[['setup','Preparación por lote'],['unit','Ejecución por unidad']]
</script>
<template>
  <fieldset class="op" :disabled="locked">
    <section>
      <div class="entry wide"><label for="cad-op-phase" class="from">Fase<Fase :from="origenFase(o,route.source)" text/></label>
        <div class="with"><Select v-if="!o.newPhase" labelId="cad-op-phase" :modelValue="o.phaseId" :options="phases" optionLabel="label" optionValue="id" filter placeholder="Elige una fase del maestro" aria-label="Fase" :disabled="locked" fluid @update:modelValue="phase"><template #empty>No hay fases activas.</template></Select>
          <InputText v-else id="cad-op-phase" :modelValue="o.newPhase.description" maxlength="145" placeholder="Nombre de la fase nueva" @update:modelValue="named"/>
          <Button :icon="o.newPhase?'pi pi-list':'pi pi-plus'" outlined severity="secondary" :title="o.newPhase?'Elegir una del maestro':'Fase nueva'" :aria-label="o.newPhase?'Elegir una fase del maestro':'Fase nueva'" :disabled="locked" @click="o.newPhase?o.newPhase=null:fresh()"/></div>
      </div>
      <template v-if="o.newPhase">
        <div class="entry"><label for="cad-op-code">Código de la fase</label><InputText id="cad-op-code" v-model.trim="o.newPhase.code" maxlength="50" fluid/></div>
        <div class="entry"><label for="cad-op-cat">Categoría</label><Select labelId="cad-op-cat" v-model="o.newPhase.category" :options="shop?.categories||[]" optionLabel="label" optionValue="code" placeholder="Sin elegir" aria-label="Categoría" :disabled="locked" fluid/></div>
        <p class="hint wide"><i class="pi pi-info-circle"></i>Se crea en el maestro cuando se apruebe la ruta y se confirmen los borradores.</p>
      </template>
      <div class="entry"><label for="cad-op-center">Centro de trabajo</label>
        <div class="with"><Select labelId="cad-op-center" :modelValue="o.centerId" :options="centers" optionLabel="name" optionValue="id" filter showClear placeholder="Sin elegir" aria-label="Centro de trabajo" :invalid="!fits" :disabled="locked" fluid @update:modelValue="place"><template #empty>Esta fase no tiene centros activos.</template></Select>
          <Button v-if="canCenter" icon="pi pi-plus" outlined severity="secondary" title="Dar de alta un centro" aria-label="Dar de alta un centro" :disabled="locked" @click="emit('resource','center')"/></div>
        <small v-if="!fits" class="off">No es un centro de esa fase.</small><small v-else-if="center" class="res-note"><span>{{center.hourlyCost===null?'Sin coste por hora':Number(center.hourlyCost).toLocaleString('es-ES')+' €/h'}}</span><Button v-if="canCenter" :label="center.hourlyCost===null?'Ponérselo':'Editar centro'" text size="small" @click="emit('resource','center',{edit:true})"/></small></div>
      <div class="entry"><label for="cad-op-machine">Máquina prevista</label>
        <div class="with"><Select labelId="cad-op-machine" :modelValue="o.machineId" :options="machines" optionLabel="name" optionValue="id" showClear :placeholder="center?'Cualquiera del centro':'Elige antes el centro'" aria-label="Máquina prevista" :disabled="locked||!center" fluid @update:modelValue="v=>situar(o,{machineId:v})"><template #empty>Este centro no tiene máquinas activas.</template>
          <template #option="{option}"><span class="machine">{{option.name}}<small>{{option.operators.length===1?'1 autorizado':option.operators.length+' autorizados'}}, hasta {{option.maxOperators}} a la vez</small></span></template></Select>
          <Button v-if="canMachine" icon="pi pi-plus" outlined severity="secondary" title="Dar de alta una máquina" aria-label="Dar de alta una máquina" :disabled="locked||!center" @click="emit('resource','machine')"/></div>
        <small v-if="machine" class="res-note" :class="{off:machine.operators.length<o.operators}">{{machine.operators.length?'Pueden manejarla: '+machine.operators.map(x=>x.name).join(', '):'Nadie está autorizado a manejarla.'}}<Button v-if="canMachine" :label="machine.operators.length?'Editar máquina':'Autorizar operarios'" text size="small" @click="emit('resource','machine',{edit:true,tab:machine.operators.length?'data':'operators'})"/></small></div>
      <Message v-if="o.missing" severity="warn" size="small" icon="pi pi-exclamation-triangle" class="wide">Falta un recurso. {{o.missing}}
        <Button label="Ya está resuelto" size="small" text :disabled="locked" @click="o.missing=''"/></Message>
    </section>

    <section>
      <div v-for="[field,label] in TIMES" :key="field" class="entry"><label :for="'cad-op-'+field">{{label}}<Origen :basis="o.basis?.[field]"/></label>
        <InputNumber :inputId="'cad-op-'+field" :modelValue="o[field]" :min="0" :maxFractionDigits="4" locale="es-ES" suffix=" min" placeholder="Sin definir" :disabled="locked" fluid @update:modelValue="v=>time(field,v)"/>
        <small v-if="o.basis?.[field]?.reason||o.basis?.[field]?.source">{{[o.basis[field].source,o.basis[field].reason].filter(Boolean).join('. ')}}</small></div>
      <div class="entry"><label for="cad-op-people">Operarios a la vez</label><InputNumber inputId="cad-op-people" v-model="o.operators" :min="1" :max="50" showButtons :disabled="locked" fluid/></div>
      <div class="entry"><label for="cad-op-wait">Espera al terminar</label><InputNumber inputId="cad-op-wait" v-model="o.wait" :min="0" :maxFractionDigits="2" locale="es-ES" suffix=" min" placeholder="Ninguna" :disabled="locked" fluid/>
        <span v-if="o.wait" class="switch"><ToggleSwitch v-model="o.waitMandatory" inputId="cad-op-must" :disabled="locked"/><label for="cad-op-must">Obligatoria (secado, curado)</label></span></div>
      <div v-if="outside" class="entry"><label for="cad-op-sub">Plazo del proveedor</label><InputNumber inputId="cad-op-sub" v-model="o.subcontract" :min="0" locale="es-ES" suffix=" min" placeholder="Sin definir" :disabled="locked" fluid/></div>
      <div class="entry wide"><label for="cad-op-after">Va después de</label><MultiSelect labelId="cad-op-after" inputId="cad-op-after" v-model="o.after" :options="before" optionLabel="label" optionValue="key" optionDisabled="off" display="chip" :showToggleAll="false" placeholder="Nada: puede empezar al principio" aria-label="Va después de" :disabled="locked" fluid><template #empty>No hay otras operaciones.</template></MultiSelect></div>
      <div v-if="parts.length" class="entry wide"><label for="cad-op-parts">Materiales que se gastan aquí</label><MultiSelect inputId="cad-op-parts" :modelValue="o.materials" :options="parts" optionLabel="label" optionValue="id" display="chip" :filter="parts.length>8" placeholder="Ninguno" aria-label="Materiales que se gastan aquí" :disabled="locked" fluid @update:modelValue="spend"/></div>
    </section>

    <section>
      <div class="entry wide"><label for="cad-op-how">Instrucciones para el taller</label><Textarea id="cad-op-how" v-model="o.instructions" rows="2" autoResize maxlength="4000" placeholder="Amarre, herramientas, parámetros…" fluid/></div>
      <div class="wide checks">
        <label>Controles de calidad</label>
        <div v-for="(c,i) in o.controls" :key="i" class="control"><InputText v-if="!c.controlId" v-model.trim="c.name" maxlength="120" placeholder="Qué se comprueba" aria-label="Qué se comprueba" size="small"/><b v-else :title="'Del catálogo de Calidad'"><i class="pi pi-verified"></i>{{c.name}}</b>
          <InputText v-model.trim="c.criterion" maxlength="300" placeholder="Criterio de aceptación" aria-label="Criterio de aceptación" size="small" @update:modelValue="c.basis=undefined"/><Origen v-if="c.basis" :basis="{kind:c.basis}" brief/>
          <Button icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Quitar control" :disabled="locked" @click="o.controls.splice(i,1)"/></div>
        <div class="with add"><Select v-model="pick" :options="controls" optionLabel="name" optionValue="id" filter placeholder="Añadir del catálogo de Calidad" aria-label="Añadir control del catálogo" size="small" :disabled="locked" @update:modelValue="v=>v&&addControl(v)"><template #option="{option}"><span class="machine">{{option.name}}<small v-if="option.checks">{{option.checks}}</small></span></template><template #empty>No hay más controles activos.</template></Select>
          <Button label="Escribir uno" icon="pi pi-pencil" text size="small" :disabled="locked" @click="addControl(null)"/></div>
      </div>
    </section>
  </fieldset>
</template>
<style scoped>
.op{display:grid;gap:12px;min-width:0;margin:0;padding:0;border:0}
.op section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 14px;padding:14px 15px;border:1px solid #e1e9d8;border-radius:11px;background:#fbfcf8;overflow:visible!important}
.wide{grid-column:1/-1}
.entry{min-width:0}
.entry>label,.checks>label,.switch label{display:flex;flex-direction:row;align-items:center;gap:8px;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
.entry>small{margin-top:4px;overflow-wrap:anywhere}.off{color:#a34700!important}
.with{display:flex;gap:6px}.with>:first-child{flex:1;min-width:0}
.hint{display:flex;gap:7px;margin:0;font-size:12.5px}.hint i{margin-top:3px;color:#719400}
.machine small{display:block}
.switch{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:12.5px}
.checks{display:grid;gap:7px}
.control{display:flex;align-items:center;gap:8px}
.control b{flex:0 1 40%;min-width:0;font-size:13px}.control b i{margin-right:7px;color:#719400}
.control input{flex:1;min-width:0}
.add{align-items:center}.add>:first-child{flex:0 1 290px}
@media(max-width:620px){.op section{grid-template-columns:minmax(0,1fr)}.control{flex-wrap:wrap}.control b{flex-basis:100%}}
.from{display:flex!important;align-items:center;justify-content:space-between;gap:8px}
.op :deep(.p-multiselect-label){flex-wrap:wrap;white-space:normal}
.res-note{display:flex!important;flex-wrap:wrap;align-items:center;gap:0 6px}.res-note .p-button{padding:2px 6px}
</style>
