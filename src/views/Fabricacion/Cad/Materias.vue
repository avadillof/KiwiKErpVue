<script setup>
import {computed,ref,watch,nextTick} from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Material from './Material.vue'
import Origen from './Origen.vue'
import {alDia,desglose,faseDe,idMateria,posicion,porUnidad,titular} from './ruta.mjs'
/** Lo que la pieza gasta: lo que dice el diseño y la materia prima que el diseño no dibuja. Añadirla aquí la lleva a su lista de materiales en borrador. */
const props=defineProps(['serial','session','node','parts','options','kind','advice','locked','shop','dry','listed','reopens'])
const emit=defineEmits(['reopen'])
const n=computed(()=>props.node),units=computed(()=>props.options?.units||[])
/** Qué se está rellenando: nada, una desde cero o una que ya está. Las propuestas de la IA tienen cada una la suya. */
const adding=ref(false),editing=ref(null)
const open=ref(''),seen=ref(new Set()),cards={}
// La primera sale abierta. Al aceptar o descartar una, se abre la siguiente; si se pliega, se queda plegada.
watch(()=>(props.advice||[]).map(a=>a.description),(now,old)=>{if(!now.includes(open.value)&&(open.value||!old?.length))open.value=now[0]||''},{immediate:true})
watch(open,d=>{if(d)seen.value.add(d)},{immediate:true})
function unfold(a){
  adding.value=false;editing.value=null;open.value=a.description
  void nextTick(()=>cards[a.description]?.scrollIntoView({block:'start'}))
}
/** La materia prima con los datos que tiene ahora su propuesta. */
const raws=computed(()=>n.value.materias.map(m=>({m,now:alDia(props.session,m)})))
const design=computed(()=>props.parts.filter(p=>!p.raw))
// ---- Dónde se gasta cada cosa: o se dice de todas, o de ninguna y se entregan en la primera operación.
const operations=computed(()=>n.value.ruta?.operations||[])
const places=computed(()=>[{value:null,label:'Sin indicar'},...operations.value.map(o=>({value:o.key,label:posicion(n.value.ruta,o.key)+' '+(faseDe(o,props.shop)||'Sin fase')}))])
const where=id=>operations.value.find(o=>o.materials.includes(id))?.key??null
function spend(id,key){
  for(const o of operations.value)o.materials=o.materials.filter(x=>x!==id)
  operations.value.find(o=>o.key===key)?.materials.push(id)
}
const spentIn=()=>props.parts.length?props.parts.map(p=>where(p.id)).find(Boolean)??null:operations.value[0]?.key??null
// ---- Una pieza que de verdad no gasta nada lo dice por escrito.
const excusing=ref(false),excuse=ref('')
function justify(){n.value.sinMaterial=excuse.value.trim();excusing.value=false}
/** La operación que dijo la IA, si es la ruta de esa misma propuesta. Si no, donde se gasta lo demás. */
const loose=a=>n.value.ruta?.pendientes?.find(p=>p.kind==='raw'&&p.name===a.description&&!operations.value.some(o=>o.raw?.includes(p.ref)))
const proposed=a=>loose(a)?null:operations.value.find(o=>a.key&&a.suggestion===n.value.ruta?.suggestionId&&o.raw?.includes(a.key))?.key??spentIn()
function save(m,operation){
  const old=editing.value
  if(old){
    spend(idMateria(old),null)
    for(const p of n.value.ruta?.pendientes||[])if(p.kind==='material'&&p.ref===idMateria(old))p.ref=idMateria(m)
    n.value.materias=n.value.materias.map(x=>x===old?m:x)
  }else n.value.materias.push(m)
  spend(idMateria(m),operation)
  n.value.sinMaterial=null
  adding.value=false;editing.value=null
}
/** La IA recomienda para todas sus alternativas: si la ruta elegida cita otras y esta no, es de otra alternativa. */
const idle=a=>{const r=n.value.ruta,cited=(r?.operations||[]).flatMap(o=>o.raw||[]);return !!a.key&&a.suggestion===r?.suggestionId&&cited.length>0&&!cited.includes(a.key)&&!loose(a)}
/** Lo que conviene saber antes de aceptarla. */
const advised=a=>props.serial?.serial&&props.serial.labels!=='NO'&&/etiquet|n[uú]mero de serie/i.test(titular(a.description).title)?'KiwiKERP ya imprime la etiqueta del número de serie. Descártala si no hay que grabar ni colocar nada más.'
  :idle(a)?'La ruta elegida no la gasta: es de otra alternativa.':''
const discard=a=>{
  const p=loose(a)
  if(p)p.descartada=true
  n.value.descartadas=[...n.value.descartadas||[],a.description]}
function recover(){
  n.value.descartadas=[]
  for(const p of n.value.ruta?.pendientes||[])delete p.descartada
}
const taken=computed(()=>[...design.value.map(p=>p.code),...raws.value.filter(x=>x.m!==editing.value).map(x=>x.now.code)])
const menu=ref(),chosen=ref(null)
const items=computed(()=>[{label:'Modificar',icon:'pi pi-pencil',command:()=>{adding.value=false;editing.value=chosen.value}},{separator:true},{label:'Quitar',icon:'pi pi-trash',command:()=>drop(chosen.value)}])
function drop(m){
  const id=idMateria(m)
  if(editing.value===m)editing.value=null
  n.value.materias=n.value.materias.filter(x=>x!==m)
  for(const o of n.value.ruta?.operations||[])o.materials=o.materials.filter(x=>x!==id)
}
const amount=v=>v==null?'—':Number(v).toLocaleString('es-ES',{maximumFractionDigits:6})
</script>
<template>
  <div class="stuff">
    <Message v-if="reopens" :severity="dry?'warn':'secondary'" :icon="dry?'pi pi-exclamation-triangle':'pi pi-lock'">{{dry?'La ruta está aprobada, pero no dice de qué se hace la pieza. Vuelve a editarla para añadir su materia prima: no se pierde nada.':'La ruta está aprobada. Vuelve a editarla para cambiar sus materiales.'}}<Button label="Volver a editar" text size="small" @click="emit('reopen')"/></Message>
    <table v-if="parts.length"><thead><tr><th>Componente</th><th>De dónde sale</th><th class="num">Cantidad por unidad</th><th v-if="operations.length">Se gasta en</th><th></th></tr></thead>
      <tbody>
        <tr v-for="p in design" :key="p.id"><td><b>{{p.code}}</b><small>{{p.description}}</small></td><td>Del diseño</td><td class="num">{{amount(p.quantity)}}</td><td v-if="operations.length"><Select :modelValue="where(p.id)" :options="places" optionLabel="label" optionValue="value" placeholder="Sin indicar" size="small" :disabled="locked" :aria-label="'Operación en la que se gasta '+p.code" class="where" @update:modelValue="v=>spend(p.id,v)"/></td><td></td></tr>
        <tr v-for="{m,now} in raws" :key="idMateria(m)"><td><b>{{now.code}}</b> <Tag v-if="!m.productId" value="Nuevo" severity="success" title="Propuesto en este expediente. Se crea al confirmar"/><small>{{now.description}}</small></td><td>{{m.from?'Propuesta por la IA y aceptada':'Añadida por Ingeniería'}}<Origen v-if="m.basis==='ESTIMATE'" :basis="{kind:'ESTIMATE',reason:m.reason}"/></td>
          <td class="num">{{amount(m.quantity)}} {{now.unit}}<small v-if="desglose(m)">{{desglose(m)}}</small></td>
          <td v-if="operations.length"><Select :modelValue="where(idMateria(m))" :options="places" optionLabel="label" optionValue="value" placeholder="Sin indicar" size="small" :disabled="locked" :aria-label="'Operación en la que se gasta '+now.code" class="where" @update:modelValue="v=>spend(idMateria(m),v)"/></td>
          <td><Button icon="pi pi-ellipsis-v" text rounded size="small" severity="secondary" :aria-label="'Acciones de '+now.code" aria-haspopup="true" :disabled="locked" @click="e=>{chosen=m;menu.toggle(e)}"/></td></tr>
      </tbody></table>
    <section v-else-if="n.sinMaterial" class="empty ok"><i class="pi pi-check-circle"></i><div><b>No gasta material</b><span>{{n.sinMaterial}}</span><small>No tendrá lista de materiales: solo se podrá fabricar como parte de otro conjunto.</small></div><Button label="Quitar" text size="small" severity="secondary" :disabled="locked" @click="n.sinMaterial=null"/></section>
    <section v-else-if="listed" class="empty"><i class="pi pi-list"></i><div><b>Ya tiene su lista de materiales en KiwiKERP</b><span>Si añades materia prima aquí, al confirmar se te preguntará si se conserva o se crea otra revisión.</span></div></section>
    <section v-else class="empty due"><i class="pi pi-exclamation-triangle"></i><div><b>Falta decir de qué se hace</b><span>El diseño no dibuja la materia prima. {{advice?.length?'Abajo está lo que propone la IA: revísalo y acéptalo, o cámbialo.':'Añádela para que la pieza tenga su lista de materiales, o explica por qué no gasta nada.'}}</span>
      <div v-if="excusing" class="why"><InputText v-model="excuse" maxlength="500" size="small" placeholder="Por ejemplo: el cliente entrega el material" aria-label="Por qué no gasta material" fluid @keydown.enter.prevent="excuse.trim()&&justify()"/><Button label="Guardar" size="small" icon="pi pi-check" :disabled="!excuse.trim()" @click="justify"/><Button label="Cancelar" size="small" text severity="secondary" @click="excusing=false"/></div></div></section>
    <Material v-if="editing" :key="idMateria(editing)" :session="session" :value="editing" :places="places" :operation="where(idMateria(editing))" :units="units" :kind="kind" :taken="taken" :own="n.code" :locked="locked" @save="save" @cancel="editing=null"/>

    <div v-if="advice?.length&&!adding&&!editing" class="title"><h4>{{advice.length===1?'1 propuesta de la IA sin decidir':advice.length+' propuestas de la IA sin decidir'}}</h4><small>No entran en la lista hasta que las aceptes.</small></div>
    <template v-for="a in advice" :key="a.description">
      <!-- Se queda montada aunque se pliegue: lo escrito no se pierde al mirar otra. -->
      <Material v-if="seen.has(a.description)" v-show="open===a.description&&!adding&&!editing" :ref="el=>{cards[a.description]=el?.$el}" :session="session" :hint="a" :places="places" :operation="proposed(a)" :units="units" :kind="kind" :taken="taken" :own="n.code" :locked="locked" @save="save" @fold="open=''" @discard="discard(a)"><p v-if="advised(a)" class="tip"><i class="pi pi-info-circle"></i>{{advised(a)}}</p></Material>
      <section v-show="open!==a.description||adding||editing" class="short"><i class="pi pi-sparkles"></i><span><b>{{titular(a.description).title}}</b><small>{{a.quantity==null?'Cantidad sin dato':porUnidad(amount(a.quantity),a.unit)}}</small><small v-if="advised(a)" class="tip">{{advised(a)}}</small></span><Button label="Descartar" text size="small" severity="secondary" :aria-label="'Descartar '+titular(a.description).title" :disabled="locked" @click="discard(a)"/><Button label="Revisar" icon="pi pi-chevron-down" iconPos="right" size="small" outlined :aria-label="'Revisar '+titular(a.description).title" :disabled="locked" @click="unfold(a)"/></section>
    </template>

    <Material v-if="adding" :session="session" :places="places" :operation="spentIn()" :units="units" :kind="kind" :taken="taken" :own="n.code" :locked="locked" @save="save" @cancel="adding=false"/>
    <div v-if="!adding&&!editing&&!excusing" class="first"><Button :label="advice?.length?'Añadir otra a mano':'Añadir materia prima'" icon="pi pi-plus" :outlined="!dry||!!advice?.length" size="small" :disabled="locked" @click="adding=true"/><Button v-if="dry" label="No gasta material" text size="small" severity="secondary" :disabled="locked" @click="excuse='';excusing=true"/>
      <Button v-if="n.descartadas?.length" :label="n.descartadas.length===1?'Recuperar la propuesta descartada':'Recuperar las '+n.descartadas.length+' propuestas descartadas'" text size="small" severity="secondary" :disabled="locked" @click="recover"/></div>
    <Menu ref="menu" :model="items" popup appendTo="body"/>
  </div>
</template>
<style scoped>
.stuff{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-content:start}
table{margin:0}td small{display:block}td .origin{margin-left:8px}
.num{text-align:right;font-variant-numeric:tabular-nums}.num :deep(input){width:150px;text-align:right}
.where{width:min(230px,100%)}
.empty{display:flex;align-items:flex-start;gap:12px;padding:14px 16px;border:1px solid #e1e9d8;border-radius:11px;background:#fbfcf8}.empty>i{margin-top:2px;font-size:17px;color:#719400}.empty>div{flex:1;min-width:0}.empty b,.empty span,.empty small{display:block}.empty span{margin-top:3px}.empty small{margin-top:5px}
.empty.due{border-color:#f3dcb4;background:#fffaf1}.empty.due>i{color:#d97a00}
.why{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.why :deep(input){flex:1 1 260px;width:auto}
.first{display:flex;gap:8px;justify-self:start}
.title{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 12px;margin-top:4px}.title h4{margin:0;font-size:14.5px;color:#213342}.tip{color:#8a4c00}p.tip{display:flex;gap:7px;margin:0}
.short{display:flex;align-items:center;gap:12px;padding:10px 16px;border:1px solid #d3c2ee;border-radius:12px;background:#f5f0fd}.short>i{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:9px;background:#6a3fab;color:#fff}.short>span{flex:1;min-width:0}.short b,.short small{display:block}
</style>
