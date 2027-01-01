<script setup>
import {computed,onBeforeUnmount,ref} from 'vue'
import Button from 'primevue/button'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Select from 'primevue/select'
import {cadProblem,readSuggestion,suggestMachinery} from './consulta'
import {ahorro,costeOperacion,faseDe,posicion} from './ruta.mjs'
import {medir} from './medir.js'
/** Maquinaria que la empresa no tiene, solo como referencia. Nunca entra en la ruta ni en los recursos. */
const props=defineProps(['session','node','shop','lot','locked'])
const n=computed(()=>props.node),key=ref(n.value.ruta?.operations[0]?.key||null),years=ref(5),problem=ref(''),busy=ref(false)
const choices=computed(()=>(n.value.ruta?.operations||[]).map(o=>({key:o.key,label:posicion(n.value.ruta,o.key)+' '+(faseDe(o,props.shop)||'Sin fase')})))
const op=computed(()=>n.value.ruta?.operations.find(o=>o.key===key.value)),now=computed(()=>op.value&&{setup:op.value.setup,unit:op.value.unit,rate:costeOperacion(op.value,props.shop).rate})
const mine=computed(()=>(n.value.maquinaria||[]).filter(m=>m.operation===key.value))
const slot=computed(()=>n.value.id+':'+key.value)
let timer=null,gone=false
onBeforeUnmount(()=>{gone=true;clearTimeout(timer)})
function add(m,more){n.value.maquinaria.push({operation:key.value,name:'',manufacturer:'',description:'',sourceUrl:'',price:null,priceUrl:'',setup:null,unit:null,basis:'',rate:now.value?.rate??null,...m,...more})}
async function search(){
  busy.value=true;problem.value=''
  const at=key.value,o=op.value
  try{
    const geometry=await medir(props.session,n.value)
    const asked=await suggestMachinery(props.session.remote.id,{partId:slot.value,operation:{phase:faseDe(o,props.shop),setup:o.setup,unit:o.unit},material:n.value.aleacion,annualUnits:n.value.anual||null,lotSize:props.lot||null,geometry})
    const wait=async a=>{
      if(gone)return
      if(a.status==='RUNNING'){timer=setTimeout(async()=>{try{await wait(await readSuggestion(props.session.remote.id,a.id))}catch{problem.value='Se ha perdido la conexión. Vuelve a buscar.';busy.value=false}},3000);return}
      busy.value=false
      if(a.status==='ERROR'){problem.value=a.error;return}
      for(const m of a.result.machines)if(!n.value.maquinaria.some(x=>x.operation===at&&x.sourceUrl===m.sourceUrl))n.value.maquinaria.push({operation:at,...m,rate:costeOperacion(o,props.shop).rate})
      if(!a.result.machines.length)problem.value='No se ha encontrado ninguna máquina con una página que la respalde.'
    }
    await wait(asked)
  }catch(e){problem.value=cadProblem(e).message.replace(' No se ha guardado nada.','');busy.value=false}
}
const saving=m=>now.value&&ahorro({now:now.value,next:m,annual:n.value.anual,lot:props.lot,investment:m.price,years:years.value})
const money=v=>Number(v).toLocaleString('es-ES',{style:'currency',currency:'EUR',maximumFractionDigits:0})
const lacks=m=>[!n.value.anual&&'las unidades al año',now.value?.unit==null&&'el tiempo actual',now.value?.rate==null&&'el coste por hora del centro actual',m.unit==null&&'el tiempo con la máquina',m.rate==null&&'su coste por hora'].filter(Boolean).join(', ')
const web=u=>/^https?:\/\//i.test(u||'')?u:null
const fig=v=>v==null?'—':Number(v).toLocaleString('es-ES',{maximumFractionDigits:4})
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch{return ''}}
</script>
<template>
  <div class="outside">
    <Message severity="secondary" icon="pi pi-globe">Referencias de maquinaria que tu empresa no tiene. No se usan en la ruta ni en la planificación, y el ahorro es una estimación con los datos que ves.</Message>
    <p v-if="!choices.length" class="none">Define antes alguna operación para poder comparar.</p>
    <template v-else>
      <div class="fields">
        <div class="entry"><label for="cad-mac-op">Operación</label><Select labelId="cad-mac-op" v-model="key" :options="choices" optionLabel="label" optionValue="key" aria-label="Operación" :disabled="busy" fluid/></div>
        <div class="entry"><label for="cad-mac-year">Unidades al año</label><InputNumber inputId="cad-mac-year" v-model="n.anual" :min="0" locale="es-ES" placeholder="Sin indicar" fluid/></div>
        <div class="entry"><label for="cad-mac-span">Repartir la inversión en</label><InputNumber inputId="cad-mac-span" v-model="years" :min="1" :max="30" suffix=" años" showButtons fluid/></div>
      </div>
      <p class="today">Hoy: {{fig(now?.setup)}} min de preparación por lote y {{fig(now?.unit)}} min por unidad{{now?.rate!=null?', a '+Number(now.rate).toLocaleString('es-ES')+' €/h':', sin coste por hora'}}. Lotes de {{lot}}.</p>
      <div class="go"><Button v-if="shop?.ai?.ready&&shop.ai.web" label="Buscar en Internet" icon="pi pi-search" size="small" :loading="busy" :disabled="locked||!session.remote?.id" @click="search"/><Button label="Añadir a mano" icon="pi pi-plus" outlined size="small" :disabled="locked||busy" @click="add({},{})"/>
        <small v-if="shop?.ai?.ready&&shop.ai.web">La búsqueda solo lleva la operación, el material, el tamaño y el volumen. Nunca la referencia ni el plano.</small><small v-else-if="shop?.ai&&!shop.ai.web">Buscar en Internet necesita OpenAI como proveedor de IA.</small></div>
      <ProgressBar v-if="busy" mode="indeterminate" class="bar-wait"/>
      <Message v-if="problem" severity="warn">{{problem}}</Message>
      <section v-for="(m,i) in mine" :key="i" class="machine">
        <header class="top"><div><InputText v-if="!web(m.sourceUrl)||!m.basis" v-model="m.name" maxlength="200" placeholder="Máquina y modelo" aria-label="Máquina y modelo" size="small"/><b v-else>{{m.name}}</b><small>{{[m.manufacturer,m.description].filter(Boolean).join('. ')}}</small></div>
          <a v-if="web(m.sourceUrl)" :href="m.sourceUrl" target="_blank" rel="noopener noreferrer"><i class="pi pi-external-link"></i>{{host(m.sourceUrl)}}</a><InputText v-else v-model.trim="m.sourceUrl" placeholder="Fuente: https://…" aria-label="Fuente" size="small"/>
          <Button icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Quitar referencia" :disabled="locked" @click="n.maquinaria.splice(n.maquinaria.indexOf(m),1)"/></header>
        <div class="figures">
          <div class="entry"><label>Inversión</label><InputNumber v-model="m.price" :min="0" mode="currency" currency="EUR" locale="es-ES" :maxFractionDigits="0" placeholder="Sin precio" aria-label="Inversión" size="small" fluid @update:modelValue="m.priceUrl=null"/><small v-if="web(m.priceUrl)"><a :href="m.priceUrl" target="_blank" rel="noopener noreferrer">{{host(m.priceUrl)}}</a></small><small v-else>{{m.price===null?'No se ha encontrado publicado':'Dato tuyo'}}</small></div>
          <div class="entry"><label>Preparación</label><InputNumber v-model="m.setup" :min="0" :maxFractionDigits="2" locale="es-ES" suffix=" min" aria-label="Preparación" size="small" fluid/></div>
          <div class="entry"><label>Por unidad</label><InputNumber v-model="m.unit" :min="0" :maxFractionDigits="4" locale="es-ES" suffix=" min" aria-label="Por unidad" size="small" fluid/></div>
          <div class="entry"><label>Coste por hora</label><InputNumber v-model="m.rate" :min="0" :maxFractionDigits="2" locale="es-ES" suffix=" €/h" aria-label="Coste por hora" size="small" fluid/></div>
        </div>
        <p v-if="m.basis" class="basis">Tiempos estimados por la IA. {{m.basis}}</p>
        <dl v-if="saving(m)"><div><dt>Horas al año</dt><dd>{{Math.round(saving(m).hoursBefore).toLocaleString('es-ES')}} → {{Math.round(saving(m).hoursAfter).toLocaleString('es-ES')}}</dd></div><div><dt>Ahorro de operación</dt><dd :class="{bad:saving(m).operating<0}">{{money(saving(m).operating)}}</dd></div>
          <div><dt>Ahorro anual con la inversión</dt><dd :class="{bad:saving(m).perYear<0}">{{saving(m).perYear===null?'Falta la inversión':money(saving(m).perYear)}}</dd></div><div><dt>Se recupera en</dt><dd>{{saving(m).payback===null?'No se recupera':saving(m).payback.toLocaleString('es-ES',{maximumFractionDigits:1})+' años'}}</dd></div></dl>
        <p v-else class="basis">Para calcular el ahorro falta {{lacks(m)}}.</p>
      </section>
    </template>
  </div>
</template>
<style scoped>
.outside{display:grid;gap:13px;align-content:start}
.fields{display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px 14px}.entry{min-width:0}.entry label{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}.entry small{margin-top:3px}.entry a{display:inline;margin:0}
.today,.basis,.none{margin:0;font-size:13px}.go{display:flex;flex-wrap:wrap;align-items:center;gap:9px 12px}.bar-wait{height:5px}
.machine{padding:13px 15px;border:1px dashed #b9c6d3;border-radius:11px;background:#fafbfd;overflow:visible!important}
.top{display:flex;align-items:flex-start;gap:12px;margin:0 0 11px;padding:0;border:0}.top>div{flex:1;min-width:0}.top a{display:inline-flex;gap:6px;align-items:center;margin:0;font-size:12.5px}.top div input{width:min(340px,100%)}
.figures{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:10px}
dl{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:12px 0 0;padding-top:11px;border-top:1px solid #e2e8ee}dt{font-size:12px;color:#576c81}dd{margin:2px 0 0;font-weight:700;color:#1b6a43;font-variant-numeric:tabular-nums}dd.bad{color:#a32c27}
@media(max-width:820px){.fields,.figures,dl{grid-template-columns:repeat(2,minmax(0,1fr))}.fields>:first-child{grid-column:1/-1}}
</style>
