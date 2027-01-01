<script setup>
import {computed,ref,watch} from 'vue'
import Checkbox from 'primevue/checkbox'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import {isStep} from './lotes.mjs'
/** El paquete como un explorador: carpetas y conjuntos a la izquierda, archivos a la derecha y sus datos abajo. Solo presenta: vincular y validar sigue en Expediente. */
const props=defineProps(['intake','unlinked','product','sessions','session','canUse','links','weight'])
const project=defineModel('project'),target=defineModel('target'),attaching=defineModel('attaching')
const emit=defineEmits(['select','assign'])
const place=ref(''),find=ref(''),picked=ref(''),order=ref({by:'name',down:false})
const folder=d=>d.path.includes('/')?d.path.slice(0,d.path.lastIndexOf('/')):''
const file=d=>d.path.split('/').pop()
/** Las carpetas del ZIP, cada una con su nivel. */
const folders=computed(()=>{
  const all=new Set()
  for(const d of props.intake.docs){const parts=folder(d).split('/').filter(Boolean);parts.forEach((_,i)=>all.add(parts.slice(0,i+1).join('/')))}
  return [...all].sort((a,b)=>a.localeCompare(b,'es',{numeric:true})).map(path=>({path,name:path.split('/').pop(),level:path.split('/').length-1,count:props.intake.docs.filter(d=>folder(d)===path||folder(d).startsWith(path+'/')).length}))
})
const repeated=computed(()=>props.intake.docs.filter(d=>d.repeat))
watch(()=>props.unlinked.length,n=>{if(!n&&place.value==='?')place.value=''})
const TYPES={step:'Montaje STEP',stp:'Montaje STEP',sldasm:'Ensamblaje SolidWorks',sldprt:'Pieza SolidWorks',slddrw:'Plano SolidWorks',pdf:'PDF',xlsx:'Excel',jpg:'Imagen',jpeg:'Imagen',png:'Imagen',txt:'Texto',csv:'CSV'}
const kind=d=>d.part?'Pieza STEP':TYPES[d.type]||d.type.toUpperCase()
const ICON={step:'pi-box',stp:'pi-box',sldasm:'pi-sitemap',sldprt:'pi-cog',slddrw:'pi-pencil',pdf:'pi-file-pdf',xlsx:'pi-file-excel',jpg:'pi-image',jpeg:'pi-image',png:'pi-image'}
const rows=computed(()=>{
  const text=find.value.trim().toLowerCase()
  const list=props.intake.docs.filter(d=>(!text||d.path.toLowerCase().includes(text))&&(
    place.value===''||(place.value==='?'?!d.binding&&!d.repeat:place.value==='='?d.repeat:folder(d)===place.value||folder(d).startsWith(place.value+'/'))))
  const value={name:d=>file(d),type:kind,size:d=>d.size}[order.value.by]
  const sorted=[...list].sort((a,b)=>{const x=value(a),y=value(b);return typeof x==='number'?x-y:x.localeCompare(y,'es',{numeric:true})})
  return order.value.down?sorted.reverse():sorted
})
function sort(by){order.value={by,down:order.value.by===by&&!order.value.down}}
const current=computed(()=>props.intake.docs.find(d=>d.uid===picked.value))
const choices=computed(()=>[{label:'Sin vincular',value:''},...props.intake.products.map(p=>({label:p.code,value:p.id}))])
const targets=computed(()=>[{label:'Expediente nuevo',value:-1,off:false},...props.sessions.map((v,i)=>({label:v.label,value:i,off:!props.canUse(v,props.product)}))])
const own=d=>props.product&&d.binding===props.product.id
const attachable=d=>attaching.value&&!d.binding&&!d.repeat&&!d.isRoot&&!isStep(d)&&!d.warning?.includes('incompatible')
const size=computed(()=>rows.value.reduce((n,d)=>n+d.size,0))
const REVIEW=[{label:'Por revisar',value:undefined},{label:'Confirmada como evidencia',value:'Confirmada como evidencia'},{label:'Descartada',value:'Descartada'}]
</script>
<template>
  <p v-if="!intake.products.length" class="tell"><i class="pi pi-exclamation-triangle"></i>No hay ningún montaje. Añade el conjunto o adjunta los documentos al expediente abierto.</p>
  <div v-for="r in intake.suggestions" :key="r.from+r.to" class="tell relation" title="No crea artículos ni añade materiales">
    <i class="pi pi-link"></i><span>¿{{intake.products.find(p=>p.id===r.to).code}} es parte de {{intake.products.find(p=>p.id===r.from).code}}? Coincide «{{r.match}}».</span>
    <Select v-model="links[r.from+r.to]" :options="REVIEW" optionLabel="label" optionValue="value" placeholder="Por revisar" size="small" aria-label="Revisar relación"/>
  </div>
  <div class="explorer">
    <div class="where">
      <i class="pi pi-folder-open"></i>
      <button @click="place=''">Paquete</button>
      <template v-for="(part,i) in place&&!['?','='].includes(place)?place.split('/'):[]" :key="i"><i class="pi pi-angle-right"></i><button @click="place=place.split('/').slice(0,i+1).join('/')">{{part}}</button></template>
      <template v-if="place==='?'||place==='='"><i class="pi pi-angle-right"></i><span>{{place==='?'?'Sin vincular':'Repetidos'}}</span></template>
      <IconField><InputIcon class="pi pi-search"/><InputText type="search" v-model="find" size="small" placeholder="Buscar archivo" aria-label="Buscar archivo" fluid/></IconField>
    </div>
    <div class="side">
      <h5 v-if="intake.products.length">Conjuntos</h5>
      <div class="productsR">
        <button v-for="p in intake.products" :key="p.id" :class="{on:project===p.id}" :aria-pressed="project===p.id" :title="p.name" @click="emit('select',p)">
          <i class="pi pi-box"></i><span><b>{{p.code}}</b><small>{{p.step?p.step.note.split(' · ')[0]:'Solo SolidWorks'}}</small><small v-if="p.existing">Ya está en {{p.existing}}</small><small v-if="p.ambiguity||p.step?.warning" class="warn">Revisa la variante</small></span>
          <i v-if="project===p.id" class="pi pi-check"></i>
        </button>
      </div>
      <h5>Carpetas</h5>
      <button :class="{here:place===''}" @click="place=''"><i class="pi pi-inbox"></i><span>Todo</span><small>{{intake.docs.length}}</small></button>
      <button v-for="f in folders" :key="f.path" :class="{here:place===f.path}" :style="{'--in':(f.level+1)*14+'px'}" :title="f.path" @click="place=f.path"><i :class="place===f.path?'pi pi-folder-open':'pi pi-folder'"></i><span>{{f.name}}</span><small>{{f.count}}</small></button>
      <button v-if="unlinked.length" :class="{here:place==='?'}" @click="place='?'"><i class="pi pi-question-circle warn"></i><span>Sin vincular</span><small>{{unlinked.length}}</small></button>
      <button v-if="repeated.length" :class="{here:place==='='}" @click="place='='"><i class="pi pi-copy"></i><span>Repetidos</span><small>{{repeated.length}}</small></button>
    </div>
    <div class="main">
      <div class="cols">
        <button v-for="[k,label] in [['name','Nombre'],['type','Tipo'],['size','Tamaño']]" :key="k" :class="k" @click="sort(k)">{{label}}<i v-if="order.by===k" :class="order.down?'pi pi-angle-down':'pi pi-angle-up'"></i></button>
        <span>Va con</span>
      </div>
      <div class="inventory">
        <div v-for="d in rows" :key="d.uid" :class="{picked:d.uid===picked,own:own(d)}" @click="picked=d.uid">
          <button class="name" :title="d.path"><i :class="['pi',ICON[d.type]||'pi-file','t-'+d.type]"></i><span>{{file(d)}}</span><i v-if="d.warning" class="pi pi-exclamation-triangle warn" :title="d.warning"></i></button>
          <span class="type">{{kind(d)}}</span>
          <span class="size">{{weight(d.size)}}</span>
          <span class="with" @click.stop>
            <Tag v-if="d.repeat" value="Repetido" severity="secondary"/>
            <Tag v-else-if="d.isRoot" value="Montaje principal" severity="success"/>
            <label v-else-if="attachable(d)" class="inline"><Checkbox v-model="d.manual" binary/>Adjuntar</label>
            <Select v-else v-model="d.binding" :options="choices" optionLabel="label" optionValue="value" placeholder="Sin vincular" size="small" :aria-label="'Vincular '+d.name" @change="emit('assign',d)"/>
          </span>
        </div>
        <p v-if="!rows.length">No hay archivos aquí.</p>
      </div>
    </div>
    <div class="info">
      <template v-if="current"><b>{{file(current)}}</b><span>{{current.warning||current.note}}</span><small :title="current.hash">SHA-256 {{current.hash.slice(0,16)}}…<template v-if="current.original">, ya en {{current.original}}</template></small></template>
      <template v-else><span>{{rows.length}} {{rows.length===1?'archivo':'archivos'}}, {{weight(size)}}</span><details v-if="product?.missing.length"><summary><i class="pi pi-info-circle"></i>{{product.missing.length===1?'1 aviso':product.missing.length+' avisos'}} de SolidWorks</summary><p v-for="w in product.missing" :key="w">{{w}}</p></details></template>
    </div>
  </div>
  <div class="under">
    <div v-if="product" class="to"><span>Guardar en</span><Select v-model="target" :options="targets" optionLabel="label" optionValue="value" optionDisabled="off" size="small" aria-label="Destino del conjunto"/></div>
    <label v-if="unlinked.length&&session" class="inline"><Checkbox v-model="attaching" binary/>Adjuntar archivos sueltos a «{{session.label}}»</label>
  </div>
</template>
<style scoped>
.tell{display:flex;align-items:center;gap:10px;margin:0 0 10px;padding:9px 13px;border-radius:9px;background:#fff6e5;color:#7a4700;font-size:13px}
.relation span{flex:1}
.explorer{display:grid;grid-template:"where where" auto "side main" minmax(210px,46vh) "info info" auto/minmax(200px,250px) minmax(0,1fr);border:1px solid #dbe3d3;border-radius:11px;overflow:hidden;background:#fff}
.where{grid-area:where;display:flex;align-items:center;gap:5px;padding:7px 11px;background:#f7faf3;border-bottom:1px solid #e1e9d8;min-width:0}
.where>i:first-child{color:#d79b1c;font-size:16px}
.where>.pi-angle-right{font-size:11px;color:#8a98a6}
.where>button{padding:4px 7px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;display:block!important}
.where .p-iconfield{margin-left:auto;flex:0 1 220px}
.side{grid-area:side;padding:8px;overflow:auto;border-right:1px solid #e1e9d8;background:#fbfcf9}
.side h5{margin:5px 8px 4px;font-size:12px;color:#576c81}
.side h5:not(:first-child){margin-top:12px}
.side>button{display:flex!important;width:100%;gap:8px!important;padding:5px 9px 5px calc(9px + var(--in,0px))!important;text-align:left;font-size:13px}
.side>button span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.side>button .pi-folder,.side>button .pi-folder-open{color:#e0a526}
.side>button.here,.side>button.here:hover{background:#e6f0cf;color:#2e3f00;font-weight:600}
.productsR{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;margin:0}
.productsR button,.productsR button:hover{display:flex!important;align-items:flex-start;gap:9px!important;width:100%;padding:8px 9px!important;border:1px solid transparent!important;text-align:left}
.productsR button.on{border-color:#a9c55a!important;background:#f1f8de}
.productsR span{flex:1;min-width:0}
.productsR b,.productsR small{display:block;margin:0!important;overflow-wrap:anywhere;font-size:12px}
.productsR b{font-size:13px}
.productsR i{margin-top:2px!important;font-size:15px!important}
.main{grid-area:main;display:flex;flex-direction:column;min-width:0;min-height:0}
.cols,.inventory>div{display:grid!important;grid-template-columns:minmax(0,1fr) 158px 74px 176px!important;align-items:center;gap:10px!important}
.cols{padding:4px 12px;border-bottom:1px solid #e1e9d8;font-size:12px;font-weight:600;color:#576c81}
.cols button{justify-self:start;padding:3px 5px!important;margin-left:-5px;gap:4px!important}
.cols .size{justify-self:end}
.cols i{font-size:11px}
.inventory{flex:1;max-height:none;border:0;border-radius:0;overflow:auto}
.inventory>div{min-height:36px;padding:3px 12px!important;border-bottom:1px solid #f1f4ee!important;cursor:default;font-size:13px}
.inventory>div:hover{background:#f6f9ee}
.inventory>div.picked{background:#e6f0cf}
.inventory>p{margin:18px;text-align:center}
.name,.name:hover{display:flex!important;gap:9px!important;min-width:0;padding:3px 0!important;background:none!important;color:#8795a1;text-align:left}
.own .name,.picked .name{color:#1d2f3f}
.name span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.name i{flex-shrink:0;font-size:16px;color:#7b8a98}
.name .t-pdf{color:#cf3d36}.name .t-step,.name .t-stp{color:#2f9e63}.name .t-sldasm,.name .t-sldprt,.name .t-slddrw{color:#2f7fd1}.name .t-xlsx,.name .t-csv{color:#4c8a22}.name .t-jpg,.name .t-jpeg,.name .t-png{color:#8a56d0}
.warn,.name i.warn{color:#c27800!important}
.name i.warn{font-size:13px}
.type{color:#576c81;white-space:nowrap}
.size{text-align:right;color:#576c81;white-space:nowrap;font-variant-numeric:tabular-nums}
.with{min-width:0}
.with .p-select{width:100%}
.with label.inline{margin:0}
.info{grid-area:info;display:flex;flex-wrap:wrap;align-items:center;gap:3px 14px;min-height:37px;padding:7px 13px;border-top:1px solid #e1e9d8;background:#f7faf3;font-size:12.5px;color:#465970}
.info b{color:#213342}.info small{margin-left:auto}
.info details{margin-left:auto}.info summary{display:flex;align-items:center;gap:6px;margin:0;font-size:12.5px;color:#8a5600}
.info details p{margin:5px 0;max-width:80ch}
.under{display:flex;flex-wrap:wrap;align-items:center;gap:8px 24px;margin-top:12px}
.under label.inline{margin:0}
.to{display:flex;align-items:center;gap:10px;font-size:13px;font-weight:600}
.to .p-select{width:min(330px,60vw)}
@media(max-width:820px){.explorer{grid-template:"where" auto "side" minmax(0,190px) "main" 42vh "info" auto/minmax(0,1fr)}.side{border-right:0;border-bottom:1px solid #e1e9d8}.cols,.inventory>div{grid-template-columns:minmax(0,1fr) 130px!important}.type,.size{display:none!important}}
</style>
