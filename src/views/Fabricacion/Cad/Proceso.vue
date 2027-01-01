<script setup>
import {computed,ref,watch,nextTick} from 'vue'
import Button from 'primevue/button'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Select from 'primevue/select'
import Splitter from 'primevue/splitter'
import SplitterPanel from 'primevue/splitterpanel'
import {referencia} from './articulos.mjs'
import {MODO} from './aspecto.mjs'
/** Ficha preliminar de cada artículo. Solo cambia el borrador de esta pantalla. */
const props=defineProps(['session','articles','node','active','matches','units'])
const emit=defineEmits(['choose','go'])
const n=computed(()=>props.node),item=computed(()=>props.matches.get(n.value.id)?.item)
const ICON={MAKE:'pi pi-wrench',BUY:'pi pi-shopping-cart',SUBCONTRACT:'pi pi-truck',PHANTOM:'pi pi-clone',UNKNOWN:'pi pi-question-circle'}
const ROUTE=[
  {title:'Operación',icon:'pi pi-wrench',fields:[
    {key:'route',label:'Ruta y revisión',hint:'RUT-… Rev. A'},
    {key:'phase',label:'Fase u operación',hint:'Montaje, taladrado…'},
    {key:'center',label:'Centro de trabajo',hint:'Dónde se hace'},
    {key:'setup',label:'Preparación por lote',time:true},
    {key:'minutes',label:'Duración por unidad',time:true}]},
  {title:'Orden y materiales',icon:'pi pi-sort-alt',fields:[
    {key:'depends',label:'Va después de',hint:'Secuencias, o INICIO'},
    {key:'prepare',label:'Preparar antes de',hint:'Qué operación lo necesita'},
    {key:'consume',label:'Consumir en',hint:'Qué operación lo gasta'}]}
]
const QUALITY={title:'Trazabilidad y calidad',icon:'pi pi-verified',fields:[
  {key:'tracking',label:'Trazabilidad',hint:'Lote, serie…',options:['Por lote','Por número de serie','No aplica']},
  {key:'quality',label:'Control o certificado',hint:'Ensayo, certificado 3.1…'},
  {key:'control',label:'Criterio de aceptación',hint:'Cuándo es válido'}]}
const groups=a=>a.mode==='PHANTOM'?[]:a.mode==='MAKE'?[...ROUTE,QUALITY]:[QUALITY]
const filled=(a,f)=>a[f.key]!==''&&a[f.key]!=null
const progress=computed(()=>new Map(props.articles.map(a=>{
  const all=groups(a).flatMap(g=>g.fields)
  return [a.id,{done:all.filter(f=>filled(a,f)).length,total:all.length}]
})))
const complete=a=>{const p=progress.value.get(a.id);return a.mode!=='UNKNOWN'&&p.done===p.total}
const ready=computed(()=>props.articles.filter(complete).length)
const mode=ref(''),find=ref('')
const kinds=computed(()=>Object.entries(MODO).map(([key,label])=>({key,label,total:props.articles.filter(a=>a.mode===key).length})).filter(k=>k.total))
// Si el último de un tipo cambia de suministro, su filtro deja de existir.
watch(kinds,v=>{if(mode.value&&!v.some(k=>k.key===mode.value))mode.value=''})
const name=a=>a.id===props.session.root?props.session.ref:referencia(a)
// Primero el conjunto y lo que se fabrica: es lo que lleva ruta.
const ORDER=['MAKE','SUBCONTRACT','BUY','UNKNOWN','PHANTOM']
const sorted=computed(()=>[...props.articles].sort((a,b)=>(b.id===props.session.root)-(a.id===props.session.root)||ORDER.indexOf(a.mode)-ORDER.indexOf(b.mode)))
const about=computed(()=>item.value?.description||n.value.description||n.value.name)
const list=computed(()=>sorted.value.filter(a=>(!mode.value||a.mode===mode.value)&&(name(a)+' '+a.name+' '+(props.matches.get(a.id)?.item?.description||'')).toLowerCase().includes(find.value.toLowerCase())))
const next=computed(()=>{
  const at=list.value.findIndex(a=>a.id===n.value.id)
  return [...list.value.slice(at+1),...list.value.slice(0,Math.max(at,0))].find(a=>!complete(a))
})
const rows=ref()
function advance(){
  emit('choose',next.value.id)
  nextTick(()=>rows.value?.querySelector('.selected')?.scrollIntoView({block:'nearest'}))
}
</script>
<template>
  <Splitter class="workspace" stateKey="kiwik.cad.paneles.proceso" stateStorage="local">
    <SplitterPanel :size="32" :minSize="22"><article class="tree">
      <header><i class="pi pi-list-check"></i><div><h3>Artículos</h3></div><small><b>{{ready}}</b> de {{articles.length}} completos</small></header>
      <ProgressBar class="overall" :value="Math.round(ready/articles.length*100)" :showValue="false" aria-label="Fichas completas"/>
      <div class="tools">
        <IconField><InputIcon class="pi pi-search"/><InputText type="search" v-model="find" size="small" placeholder="Buscar artículo" aria-label="Buscar artículo técnico" fluid/></IconField>
        <div class="kinds" role="group" aria-label="Filtrar por suministro">
          <button :aria-pressed="!mode" @click="mode=''">Todos <b>{{articles.length}}</b></button>
          <button v-for="k in kinds" :key="k.key" :aria-pressed="mode===k.key" @click="mode=mode===k.key?'':k.key"><i :class="ICON[k.key]"></i>{{k.label}} <b>{{k.total}}</b></button>
        </div>
      </div>
      <div ref="rows" class="rows">
        <button v-for="a in list" :key="a.id" :class="['line','sheet',{selected:active&&a.id===n.id}]" :title="a.name" @click="emit('choose',a.id)">
          <i :class="[ICON[a.mode],'m-'+a.mode]" :title="MODO[a.mode]"></i>
          <span><b>{{name(a)}}</b><small v-if="matches.get(a.id)?.item">{{matches.get(a.id).item.description}}</small></span>
          <i v-if="complete(a)" class="pi pi-check-circle full" title="Completo"></i>
          <small v-else-if="a.mode==='UNKNOWN'" class="ask">Por decidir</small>
          <small v-else class="count" :class="{begun:progress.get(a.id).done}">{{progress.get(a.id).done}} / {{progress.get(a.id).total}}</small>
        </button>
        <p v-if="!list.length" class="pad">Ningún artículo coincide.</p>
      </div>
    </article></SplitterPanel>

    <SplitterPanel :size="68" :minSize="40"><article class="inspector">
      <div v-if="!active" class="nothing">
        <i class="pi pi-arrow-left"></i><h3>Elige un artículo de la lista</h3>
        <p>{{name(n)}} va dentro de algo que se compra o se encarga completo: no lleva ficha.</p>
      </div>
      <template v-else>
        <header class="who">
          <i :class="ICON[n.mode]"></i>
          <div><h3 :title="n.name">{{name(n)}}</h3><small v-if="about&&about!==name(n)">{{about}}</small></div>
          <span class="mode" :class="'m-'+n.mode">{{MODO[n.mode]}}</span>
        </header>
        <section class="sheet-body" :key="n.id">
          <dl class="facts">
            <div><dt>Por montaje</dt><dd>{{units.get(n.id)||0}} uds.</dd></div>
            <div><dt>Artículo en KiwiKERP</dt><dd>{{item?.code||'Sin artículo'}}</dd></div>
            <div><dt>Ruta que ya tiene</dt><dd>{{item?.process||'Ninguna'}}</dd></div>
            <div class="class"><label for="cad-class">Clase técnica</label><InputText id="cad-class" v-model="n.classification" size="small" placeholder="Sin clasificar" fluid/></div>
          </dl>
          <Message v-if="n.mode==='UNKNOWN'" severity="warn" icon="pi pi-question-circle">
            <div class="decide"><span>Falta decidir si se fabrica, se compra o se encarga.</span><Button label="Decidirlo" icon="pi pi-arrow-right" size="small" outlined severity="warn" @click="emit('go',1)"/></div>
          </Message>
          <Message v-else-if="n.mode==='PHANTOM'" severity="secondary" icon="pi pi-clone">Se monta dentro del conjunto: no lleva ruta ni controles propios.</Message>
          <Message v-else-if="n.mode==='SUBCONTRACT'" severity="warn" icon="pi pi-truck">Falta definir proveedor, plazo, materiales cedidos y recepción.</Message>
          <div class="cards">
            <section v-for="g in groups(n)" :key="g.title" class="card-group">
              <h4><i :class="g.icon"></i>{{g.title}}<small :class="{all:g.fields.every(f=>filled(n,f))}"><i v-if="g.fields.every(f=>filled(n,f))" class="pi pi-check"></i>{{g.fields.filter(f=>filled(n,f)).length}} / {{g.fields.length}}</small></h4>
              <div class="inputs">
                <div v-for="f in g.fields" :key="f.key" class="entry">
                  <label :for="'cad-'+f.key">{{f.label}}</label>
                  <InputNumber v-if="f.time" :inputId="'cad-'+f.key" :modelValue="n[f.key]===''?null:Number(n[f.key])" :min="0" :maxFractionDigits="2" locale="es-ES" suffix=" min" placeholder="0 min" fluid @update:modelValue="v=>n[f.key]=v??''"/>
                  <Select v-else-if="f.options" :labelId="'cad-'+f.key" :inputId="'cad-'+f.key" :modelValue="n[f.key]||null" :options="f.options" editable :placeholder="f.hint" :aria-label="f.label" fluid @update:modelValue="v=>n[f.key]=v??''"/>
                  <InputText v-else :id="'cad-'+f.key" v-model="n[f.key]" :placeholder="f.hint" fluid/>
                </div>
              </div>
            </section>
          </div>
          <p v-if="n.mode==='MAKE'" class="note"><i class="pi pi-info-circle"></i>Es una propuesta de una sola operación. La ruta completa se hace en el diseñador de procesos.</p>
        </section>
        <div class="steps">
          <Button label="Ver necesidades" icon="pi pi-box" text severity="secondary" size="small" @click="emit('go',4)"/>
          <Button label="Siguiente pendiente" icon="pi pi-arrow-right" iconPos="right" size="small" :disabled="!next" @click="advance"/>
        </div>
      </template>
    </article></SplitterPanel>
  </Splitter>
</template>
<style scoped>
.m-MAKE{--tone:#4f6b06;--soft:#edf5d7}.m-BUY{--tone:#1f62a8;--soft:#e6f0fb}.m-SUBCONTRACT{--tone:#7040b4;--soft:#f1eafb}.m-PHANTOM{--tone:#56687a;--soft:#eef1f4}.m-UNKNOWN{--tone:#a35a00;--soft:#fff0d9}
header h3{margin:0!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
header small b{color:#213342}
.overall{height:3px;border-radius:0;flex-shrink:0;--p-progressbar-value-background:#9cc10a;--p-progressbar-background:#edf1ec}
.tools{display:grid;gap:9px;padding:11px 13px;border-bottom:1px solid #e5ecde}
.kinds{display:flex;flex-wrap:wrap;gap:5px}
.kinds button,.kinds button:hover{padding:4px 10px;gap:6px;border-radius:999px;background:#f1f5ee;color:#4f6277;font-size:12.5px;font-weight:600}
.kinds button i{font-size:11px}
.kinds button[aria-pressed=true]{background:#edf5d7;color:#364800;box-shadow:inset 0 0 0 1.5px #a9c55a}
.sheet{gap:11px!important;min-height:46px!important}
.sheet>i:first-child{display:grid;place-items:center;flex:0 0 28px;height:28px;border-radius:8px;background:var(--soft);color:var(--tone);font-size:13px}
.sheet>span{flex:1;min-width:0}
.sheet b,.sheet span small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.count{font-variant-numeric:tabular-nums;white-space:nowrap}
.count.begun{color:#4f6b06;font-weight:600}
.ask{color:#a35a00;white-space:nowrap}
.full{color:#2f9e63;font-size:16px!important}
.nothing{display:grid;justify-items:center;align-content:center;gap:5px;height:100%;padding:30px;text-align:center}
.nothing i{font-size:22px;color:#9cb35a}
.nothing p{max-width:46ch;margin:0}
.mode{padding:4px 11px;border-radius:999px;background:var(--soft);color:var(--tone);font-size:12.5px;font-weight:600}
.sheet-body{flex:1;padding:16px 18px;overflow:auto}
.facts{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1fr) minmax(170px,1.1fr);align-items:start;gap:10px 26px;margin:0 0 16px}
.facts dt,.facts label,.entry label{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
.facts dd{margin:0;padding-top:4px;font-weight:600;color:#213342;overflow-wrap:anywhere}
.cards{display:grid;gap:13px;margin-top:13px}
.card-group{padding:13px 15px 15px;border:1px solid #e1e9d8;border-radius:11px;background:#fbfcf8;overflow:visible}
.card-group h4{display:flex;align-items:center;gap:9px;margin:0 0 11px;font-size:14px;color:#213342}
.card-group h4>i{color:#719400}
.card-group h4 small{display:inline-flex;align-items:center;gap:5px;margin-left:auto;font-variant-numeric:tabular-nums}
.card-group h4 .all{color:#1b7a4c;font-weight:600}
.card-group h4 .all i{font-size:11px}
.inputs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(165px,100%),1fr));gap:12px 14px}
.entry{min-width:0}
.decide{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px}
.note{display:flex;align-items:center;gap:8px;margin:13px 2px 0;font-size:13px}
.note i{color:#719400}
.steps{display:flex;justify-content:flex-end;gap:8px;padding:10px 14px;border-top:1px solid #9cc10a}
@media(max-width:1050px){.facts{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.facts{grid-template-columns:minmax(0,1fr)}}
</style>
