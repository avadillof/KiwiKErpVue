<script setup>
import {computed,reactive,ref} from 'vue'
import AutoComplete from 'primevue/autocomplete'
import Button from 'primevue/button'
import {medida} from './ruta.mjs'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Origen from './Origen.vue'
import {cadMaterials} from './consulta'
import {idMateria} from './ruta.mjs'
/** Lo que la pieza gasta: lo que dice el diseño y la materia prima que el diseño no dibuja. Añadirla aquí la lleva a su lista de materiales en borrador. */
const props=defineProps(['node','parts','options','advice','locked'])
const n=computed(()=>props.node),units=computed(()=>props.options?.units||[]),classes=computed(()=>props.options?.technicalClasses||[])
const HOW=[{label:'Artículo existente',value:'use'},{label:'Artículo nuevo',value:'new'}]
const adding=ref(false),form=reactive({how:'use',item:null,code:'',description:'',classId:null,uomId:null,tracking:null,quantity:null,reason:'',basis:null}),found=ref([])
const TRACK=[{label:'No aplica',value:'NONE'},{label:'Por lote',value:'LOT'},{label:'Por número de serie',value:'SERIAL'}]
const design=computed(()=>props.parts.filter(p=>!p.raw))
async function search(ev){try{found.value=await cadMaterials(ev.query)}catch{found.value=[]}}
/** Desde una recomendación de la IA: se rellena lo que propone y decide la persona. */
function start(a){
  Object.assign(form,{how:a&&!a.candidates?.length?'new':'use',item:null,code:'',description:a?.description||'',classId:null,uomId:a?units.value.find(u=>u.label.toLowerCase()===medida(a.unit).toLowerCase())?.id??null:null,tracking:null,
    quantity:a?.quantity??null,reason:a?.reason||'',basis:a?'ESTIMATE':'MANUAL',hint:a||null})
  adding.value=true
}
const repeated=computed(()=>{
  const id=idMateria(form.how==='use'?{productId:form.item?.id}:{code:form.code})
  return (form.how==='use'?form.item?.id:form.code)&&(n.value.materias.some(m=>idMateria(m)===id)||design.value.some(p=>p.code===(form.how==='use'?form.item.code:form.code)))
})
const ready=computed(()=>form.quantity>0&&!repeated.value&&(form.how==='use'?form.item?.id:form.code&&form.description&&form.classId&&form.uomId&&form.tracking))
function add(){
  const use=form.how==='use'
  n.value.materias.push({productId:use?form.item.id:null,code:use?form.item.code:form.code,description:use?form.item.description:form.description,unit:use?form.item.unit:units.value.find(u=>u.id===form.uomId)?.label,
    classId:use?null:form.classId,uomId:use?null:form.uomId,tracking:use?null:form.tracking,quantity:form.quantity,reason:form.reason,basis:form.basis,from:form.hint?.description})
  adding.value=false
}
function drop(m){
  const id=idMateria(m)
  n.value.materias=n.value.materias.filter(x=>x!==m)
  for(const o of n.value.ruta?.operations||[])o.materials=o.materials.filter(x=>x!==id)
}
const amount=v=>v==null?'—':Number(v).toLocaleString('es-ES',{maximumFractionDigits:6})
</script>
<template>
  <div class="stuff">
    <table><thead><tr><th>Componente</th><th>De dónde sale</th><th class="num">Cantidad por unidad</th><th></th></tr></thead>
      <tbody>
        <tr v-for="p in design" :key="p.id"><td><b>{{p.code}}</b><small>{{p.description}}</small></td><td>Del diseño</td><td class="num">{{amount(p.quantity)}}</td><td></td></tr>
        <tr v-for="m in n.materias" :key="idMateria(m)"><td><b>{{m.code}}</b><small>{{m.description}}</small></td><td>{{m.productId?'Añadida por Ingeniería':'Añadida, artículo nuevo'}}<Origen v-if="m.basis==='ESTIMATE'" :basis="{kind:'ESTIMATE',reason:m.reason}"/></td>
          <td class="num"><InputNumber v-model="m.quantity" :min="0.000001" :maxFractionDigits="6" locale="es-ES" :suffix="m.unit?' '+m.unit:''" size="small" :invalid="!(m.quantity>0)" :disabled="locked" aria-label="Cantidad" @update:modelValue="m.basis='MANUAL'"/></td>
          <td><Button icon="pi pi-trash" text rounded size="small" severity="secondary" :aria-label="'Quitar '+m.code" :disabled="locked" @click="drop(m)"/></td></tr>
        <tr v-if="!parts.length"><td colspan="4" class="none">El diseño no dice de qué parte esta pieza. Añade su materia prima para que tenga lista de materiales.</td></tr>
      </tbody></table>
    <Button v-if="!adding" label="Añadir materia prima" icon="pi pi-plus" outlined size="small" class="first" :disabled="locked" @click="start(null)"/>

    <section v-if="advice?.length&&!adding" class="advice">
      <h4><i class="pi pi-sparkles"></i>La IA echa en falta</h4>
      <div v-for="(a,i) in advice" :key="i"><span><b>{{a.description}}</b><small>{{amount(a.quantity)}} {{medida(a.unit)}} por unidad. {{a.reason}}</small><small v-if="a.document">En el plano {{a.document}}: «{{a.quote}}»</small></span>
        <span v-if="a.document" class="tags">Material <Origen :basis="{kind:a.materialBasis,source:a.document}"/></span><span class="tags">Cantidad <Origen :basis="{kind:'ESTIMATE',reason:a.reason}"/></span><Button label="Revisar y añadir" size="small" outlined :disabled="locked" @click="start(a)"/></div>
    </section>

    <section v-if="adding" class="adding">
      <SelectButton v-model="form.how" :options="HOW" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-label="Artículo existente o nuevo" class="wide how"/>
      <template v-if="form.how==='use'">
        <div class="entry wide"><label for="cad-raw-item">Artículo</label><AutoComplete inputId="cad-raw-item" v-model="form.item" :suggestions="found" optionLabel="code" :delay="300" :minLength="3" forceSelection placeholder="Código o descripción" fluid @complete="search"><template #option="{option}"><span><b>{{option.code}}</b><small>{{option.description}}{{option.unit?', en '+option.unit:''}}</small></span></template><template #empty>Ningún artículo de compra coincide.</template></AutoComplete>
          <small v-if="form.item?.description">{{form.item.description}}{{form.item.unit?', se cuenta en '+form.item.unit:''}}</small></div>
        <div v-if="form.hint?.candidates?.length&&!form.item" class="wide maybe"><small>Parecidos en KiwiKERP:</small><Button v-for="c in form.hint.candidates" :key="c.id" :label="c.code" :title="c.description" size="small" outlined severity="secondary" @click="form.item=c"/></div>
      </template>
      <template v-else>
        <div class="entry"><label for="cad-raw-code">Código</label><InputText id="cad-raw-code" v-model.trim="form.code" maxlength="45" fluid/></div>
        <div class="entry"><label for="cad-raw-name">Descripción</label><InputText id="cad-raw-name" v-model="form.description" maxlength="145" fluid/></div>
        <div class="entry"><label for="cad-raw-class">Clase de producto</label><Select labelId="cad-raw-class" v-model="form.classId" :options="classes" optionLabel="label" optionValue="id" filter placeholder="Sin elegir" aria-label="Clase de producto" fluid/></div>
        <div class="entry"><label for="cad-raw-unit">Unidad</label><Select labelId="cad-raw-unit" v-model="form.uomId" :options="units" optionLabel="label" optionValue="id" filter placeholder="Sin elegir" aria-label="Unidad" fluid/></div>
        <div class="entry"><label for="cad-raw-track">Trazabilidad</label><Select labelId="cad-raw-track" v-model="form.tracking" :options="TRACK" optionLabel="label" optionValue="value" placeholder="Sin decidir" aria-label="Trazabilidad" fluid/></div>
      </template>
      <div class="entry"><label for="cad-raw-q">Cantidad por unidad</label><InputNumber inputId="cad-raw-q" v-model="form.quantity" :min="0" :maxFractionDigits="6" locale="es-ES" fluid @update:modelValue="form.basis='MANUAL'"/><small v-if="form.hint?.quantity">La IA propone {{amount(form.hint.quantity)}} {{medida(form.hint.unit)}}. Comprueba que la unidad sea la misma.</small></div>
      <div class="entry wide"><label for="cad-raw-why">Justificación</label><InputText id="cad-raw-why" v-model="form.reason" maxlength="500" placeholder="Largo de corte, sobremetal, merma…" fluid/></div>
      <Message v-if="repeated" severity="warn" size="small" class="wide">Ese artículo ya está en la lista.</Message>
      <div class="wide end"><Button label="Cancelar" text severity="secondary" size="small" @click="adding=false"/><Button label="Añadir a la lista" icon="pi pi-check" size="small" :disabled="!ready" @click="add"/></div>
    </section>
  </div>
</template>
<style scoped>
.stuff{display:grid;gap:14px;align-content:start}
table{margin:0}td small{display:block}td .origin{margin-left:8px}
.num{text-align:right;font-variant-numeric:tabular-nums}.num :deep(input){width:150px;text-align:right}
.none{padding:16px!important;color:#576c81}
.first{justify-self:start}
.advice,.adding{padding:14px 15px;border:1px solid #e1e9d8;border-radius:11px;background:#fbfcf8;overflow:visible!important}
.advice h4{display:flex;gap:9px;align-items:center;margin:0 0 6px;font-size:14px;color:#213342}.advice h4 i{color:#719400}
.advice>div{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:9px 0;border-top:1px solid #edf1ec}.advice>div>span:first-child{flex:1 1 260px!important;min-width:0}
.advice .tags{flex:none;display:flex;gap:6px;align-items:center;font-size:12px;color:#576c81}
.adding{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 14px}.wide{grid-column:1/-1}.how{justify-self:start}
.entry{min-width:0}.entry label{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}.entry small{margin-top:4px}
.maybe{display:flex;flex-wrap:wrap;align-items:center;gap:7px}.end{display:flex;justify-content:flex-end;gap:8px}
@media(max-width:620px){.adding{grid-template-columns:minmax(0,1fr)}}
</style>
