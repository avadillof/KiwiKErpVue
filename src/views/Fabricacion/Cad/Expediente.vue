<script setup>
import {computed,ref,watch,onMounted,defineAsyncComponent} from 'vue'
const Visor=defineAsyncComponent(()=>import('./Visor.vue'))
const show3D=ref(false)
import {clasificar,isStep} from './lotes.mjs'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import FloatLabel from 'primevue/floatlabel'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Ramas from './Ramas.vue'
import {modes,prepare,proyecto,cantidades,actions} from './modelo.mjs'
import {conciliar,vacio,importar,referencia} from './articulos.mjs'
import Decision from './Decision.vue'
import {SITUACION,MODO,situacion} from './aspecto.mjs'
import Splitter from 'primevue/splitter'
import SplitterPanel from 'primevue/splitterpanel'
import { readCadProducts } from './consulta'
import { useRouter } from 'vue-router'
import { onBeforeUnmount, shallowRef } from 'vue'
const router=useRouter()
const cat=shallowRef(vacio)
const loadingCatalog=ref(false)
const lifetime=new AbortController()
const refresh=async()=>{
  if(loadingCatalog.value)return
  loadingCatalog.value=true
  try{
    const products=await readCadProducts(lifetime.signal)
    if(lifetime.signal.aborted)return
    cat.value=products.length
      ? importar({origin:'Empresa de la sesión',date:new Date().toLocaleDateString('es-ES'),products},'')
      : {...vacio,origin:'Catálogo vacío de la sesión'}
  }catch{
    cat.value=vacio
    notice.value='Catálogo no disponible. Revisa la sesión y los permisos.'
  }finally{loadingCatalog.value=false}
}
onMounted(refresh)
onBeforeUnmount(()=>{
  lifetime.abort()
  scanner?.terminate()
  sessions.value=[]
  cat.value=vacio
})
const matches=computed(()=>s.value?.cad?conciliar(s.value,cat.value):new Map())
const pending=computed(()=>current.value.filter(a=>matches.value.get(a.id).state!==0))
/** Situación de cada definición, para los contadores, los colores y los filtros. */
const states=computed(()=>new Map(defs.value.map(a=>[a.id,situacion(a,matches.value.get(a.id))])))
const totales=computed(()=>Object.fromEntries(Object.keys(SITUACION).map(k=>[k,defs.value.filter(a=>states.value.get(a.id)===k).length])))
const mark=ref('')
/** Filtra los dos árboles o la lista y elige la primera que cumple. */
function filtrar(k){
  mark.value=mark.value===k?'':k
  const first=mark.value&&states.value.get(chosen.value)!==k&&defs.value.find(a=>states.value.get(a.id)===k)
  if(first)choose(first.id)
}
const sections=ref(['supply'])
const KIND=[['Montaje en uso',d=>d.name===s.value.source||d.tree],['SolidWorks',d=>/^sld/.test(d.type)],['Otros STEP',d=>/^(step|stp)$/.test(d.type)],['Planos y documentos',()=>true]]
const docGroups=computed(()=>{
  const left=[...s.value.docs]
  return KIND.map(([label,is])=>({label,docs:left.filter(is).map(d=>left.splice(left.indexOf(d),1)[0])})).filter(g=>g.docs.length)
})
const weight=b=>b>=1048576?(b/1048576).toLocaleString('es-ES',{maximumFractionDigits:1})+' MB':Math.max(1,Math.round(b/1024))+' KB'
const docChecks=computed(()=>[
  {label:'Estructura del montaje',ok:!!s.value.cad,help:'Añade un STEP de montaje o una lista Excel de materiales.'},
  {label:'Geometría 3D',ok:!!stepSource.value,help:'Añade el STEP.'},
  {label:'Variante fijada',ok:!!(s.value.fixedConfig&&s.value.fixedRev),help:'Pide la configuración y la revisión a quien lo diseñó.'},
  {label:'Referencias de SolidWorks',ok:false,help:'Hacen falta los archivos hijos: en SolidWorks, «Pack and Go» con la lista de materiales de la configuración.'}
])
/** Unidades de cada definición en un montaje completo. */
const unidades=computed(()=>{
  const out=new Map([[s.value.root,1]])
  for(const f of s.value.cad.filas)out.set(f.c,(out.get(f.c)||0)+f.total)
  return out
})
import {read,attach} from './entrada.js'

const pages=['Documentos','Estructuras','Catálogo','Proceso y calidad','Necesidades','Revisión']
const icons=['folder-open','sitemap','tags','cog','box','check-square']
const sessions=ref([]),index=ref(0),step=ref(1),query=ref(''),filter=ref('Todas')
const s=computed(()=>sessions.value[index.value])
const n=computed(()=>s.value?.nodes?.get(s.value.selected))
const plan=computed(()=>s.value?.cad?proyecto({...s.value,catalog:cat.value}):null)
const chosen=computed(()=>n.value?.id)
const active=computed(()=>plan.value?.active.has(chosen.value))
const defs=computed(()=>s.value?.cad?[...s.value.nodes.values()]:[])
const current=computed(()=>defs.value.filter(a=>plan.value.active.has(a.id)))



const uses=computed(()=>s.value.cad.filas.filter(f=>f.c===chosen.value))

const detail=computed(()=>plan.value.lines.filter(l=>l.component===chosen.value))
const docPicker=ref()
const docsOpen=ref(false),add=ref(false),files=ref([]),busy=ref(false),notice=ref('')
const refCode=ref(''),config=ref(''),rev=ref(''),accept=ref(false)
const calculating=false,error=ref('')
function goto(i){
  // De Estructuras a Catálogo, y al revés, se sigue viendo lo mismo.
  if(!(i>0&&i<3&&step.value>0&&step.value<3)){query.value='';mark.value=''}
  step.value=i
  filter.value='Todas'
}
function choose(id){s.value.selected=id}
function openFiles(existing){
  add.value=existing
  refCode.value=existing?s.value.ref:''
  config.value=existing?s.value.config:''
  rev.value=existing?s.value.revision:''
  accept.value=false;files.value=[];notice.value='';docsOpen.value=true
}
const intake=ref(null),packageFiles=ref([]),batchNote=ref(''),projectKey=ref(''),linkTo=ref(-1)
const zipPicker=ref(),showBatch=ref(false),openOnly=ref(false)
const decisions=ref({}),reviewLinks=ref({})
const stepSource=computed(()=>s.value?.docs.find(d=>isStep(d)&&d.file))
const selectedProduct=computed(()=>intake.value?.products.find(p=>p.id===projectKey.value))
const filesToShow=computed(()=>intake.value?.docs.filter(d=>!openOnly.value||!d.binding))
const unlinked=computed(()=>intake.value?.docs.filter(d=>!d.binding&&!d.repeat)||[])
let scanner=null
const usingTarget=ref(false)
function canUse(session,p){
  if(!session)return true
  if(p.ambiguity&&session.stepLink!==p.id)return false
  if(p.step?.warning && session.stepLink!==p.id)return false
  const hashMatches=session.stepLink===p.id||session.docs.some(d=>d.hash===p.id&&!d.error&&isStep(d))
  if(p.rev && session.revision && !['Sin verificar',p.rev].includes(session.revision))return false
  if(p.step && session.cad)return hashMatches
  return session.ref===p.code
}
function cancelScan(){
  scanner?.terminate()
  scanner=null
  busy.value=false
  batchNote.value='Lectura cancelada · no se ha incorporado ningún documento'
}
function selectProduct(p){
  projectKey.value=p.id
  linkTo.value=p.old&&canUse(p.old,p)?sessions.value.indexOf(p.old):-1
}
function scan(batch){
  if(!batch.length||busy.value)return
  showBatch.value=true
  batchNote.value='Validando archivos…'
  busy.value=true
  const w=new Worker(new URL('./explorar.js',import.meta.url),{type:'module'})
  scanner=w
  const started=performance.now()
  const timer=setTimeout(()=>{if(scanner===w)cancelScan()},55000)
  const finish=()=>{clearTimeout(timer);w.terminate();busy.value=false;scanner=null}
  w.onerror=()=>{if(scanner!==w)return;finish();batchNote.value='No se ha podido abrir el lote. Se conserva la revisión anterior.'}
  w.onmessage=({data})=>{
    if(scanner!==w)return
    if(data.progress){batchNote.value='Leyendo '+data.progress;return}
    finish()
    if(data.error){batchNote.value=data.error+' · la revisión anterior sigue separada';return}
    const docs=[...packageFiles.value,...data.docs.filter(d=>!packageFiles.value.some(v=>v.path===d.path&&v.hash===d.hash))]
    if(docs.length>240||docs.reduce((k,v)=>k+v.size,0)>120e6){batchNote.value='Límite acumulado excedido';return}
    packageFiles.value=docs
    intake.value=clasificar(docs,sessions.value,decisions.value)
    for(const d of intake.value.docs){
      if(!d.isRoot && d.binding && !intake.value.products.some(p=>p.id===d.binding))d.binding=''
    }
    const first=intake.value.products.find(p=>p.id===projectKey.value)||intake.value.products[0]
    if(first)selectProduct(first)
    else {projectKey.value='';linkTo.value=-1}
    usingTarget.value=false
    batchNote.value='Lectura local · '+((performance.now()-started)/1000).toFixed(2)+' s'
  }
  w.postMessage({files:batch})
}
function assign(doc){
  decisions.value[doc.hash]={binding:doc.binding}
}
function appendEvidence(){
  if(!s.value||busy.value||!usingTarget.value)return
  const files=unlinked.value.filter(d=>!d.isRoot&&!isStep(d)&&d.binding===''&&!d.warning?.includes('incompatible')&&d.manual)
  for(const doc of files){
    if(s.value.docs.some(v=>v.hash===doc.hash))continue
    const {cad,binding,uid,...meta}=doc
    s.value.docs.push({...meta,note:meta.note+' · anexo aceptado manualmente'})
    doc.original=s.value.label
  }
  showBatch.value=false
  goto(0)
}
function linked(p){
  return intake.value.docs.filter(d=>d.binding===p.id&&!d.repeat)
}
function confirmBatch(view){
  const p=selectedProduct.value
  if(!p||busy.value)return
  const docs=linked(p)
  if(docs.some(d=>!d.isRoot&&d.warning?.startsWith('Versiones')&&decisions.value[d.hash]?.binding!==p.id)){
    batchNote.value='Confirma individualmente las versiones pendientes antes de continuar.'
    return
  }
  if(docs.some(d=>d.rev&&p.rev&&p.rev!==d.rev)){
    batchNote.value='Hay revisiones incompatibles. Desvincula el anexo de otra revisión.'
    return
  }
  let session=sessions.value[linkTo.value]
  if(!canUse(session,p)){
    batchNote.value='Estructura diferente. Selecciona un expediente independiente.'
    return
  }
  if(!session){
    const project=p.step?.cad?prepare(p.step.cad,p.code):{docs:[]}
    sessions.value.push({...project,ref:p.code,label:p.code+' · '+(p.rev||'Rev. pendiente')+' · '+(sessions.value.length+1),
      config:'',revision:p.rev||'',fixedRev:p.rev,selected:project.root,source:p.step?.name||p.name,stepLink:p.step?.hash})
    linkTo.value=sessions.value.length-1
    session=sessions.value[linkTo.value]
  }
  if(!session.cad&&p.step?.cad){
    const update=prepare(p.step.cad,session.ref)
    Object.assign(session,{...update,docs:session.docs,selected:update.root,stepLink:p.id,source:p.step.name})
  }
  // Las decisiones pertenecen al expediente. Confirmar una relación documenta
  // su procedencia sin desglosar ni cambiar la estrategia del artículo.
  p.old=session
  p.existing=session.label
  for(const d of docs){
    const {cad,file,repeat,isRoot,original,uid,binding,...info}=d
    const existing=session.docs.find(v=>v.hash===d.hash)
    if(existing){
      if(isStep(d)&&!existing.file)Object.assign(existing,{file,assembly:cad,hash:d.hash,note:d.note+' · huella verificada'})
      continue
    }
    if(isStep(d))session.docs.push({...info,file,assembly:cad})
    else session.docs.push(info)
  }
  session.references=intake.value.suggestions.filter(r=>r.to===p.id||r.from===p.id)
    .map(r=>({...r,decision:reviewLinks.value[r.from+r.to]||'Por revisar'}))
  index.value=linkTo.value
  showBatch.value=false
  notice.value=''
  goto(0)
  if(view)show3D.value=true
}
async function ingestExcel(doc){
  const target=s.value
  busy.value=true
  try{
    const parsed=await read(doc.file,target.ref,lifetime.signal)
    if(parsed.error){doc.error=parsed.error;return}
    if(parsed.tree&&target.cad){doc.note='Fuente alternativa · abrir en expediente separado para comparar';return}
    const pos=target.docs.indexOf(doc)
    if(pos<0)return
    const meta={...doc,...parsed}
    target.docs.splice(pos,1)
    const msg=attach(target,meta)
    if(msg){target.docs.push(doc);notice.value=msg}
  }finally{busy.value=false}
}
function receive(ev){
  const batch=Array.from(ev.target.files)
  ev.target.value=''
  if(batch.some(f=>/\.zip$/i.test(f.name))){
    docsOpen.value=false
    scan(batch)
  }else if(docsOpen.value)files.value=batch
  else scan(batch)
}
async function ingest(){
  busy.value=true
  if(files.value.length>240 || files.value.reduce((sum,f)=>sum+f.size,0)>65e6){
    busy.value=false
    notice.value='Carga fuera de límites'
    return
  }
  let target=add.value?s.value:{ref:refCode.value.trim(),config:config.value.trim(),revision:rev.value.trim(),docs:[]}
  if(!add.value){
    target.fixedConfig=target.config
    target.fixedRev=target.revision
    target.label=target.ref+' · '+(target.config||'?')+' / '+(target.revision||'?')+' · '+(sessions.value.length+1)
    sessions.value.push(target)
    index.value=sessions.value.length-1
    target=s.value
  }
  goto(0)
  const msgs=[]
  try{
    for(const f of files.value){
      if(lifetime.signal.aborted)break
      const doc=await read(f,target.ref,lifetime.signal)
      if(doc.error){target.docs.push(doc);continue}
      if(isStep(doc)&&!doc.error){
        doc.file=f
        doc.assembly=doc.tree
      }
      const msg=attach(target,doc)
      if(msg) msgs.push(f.name+' · '+msg)
    }
  }finally{busy.value=false;docsOpen.value=false;notice.value=msgs.join(' · ')}
}
watch(index,()=>{notice.value='';goto(0)})
// Vista previa de cantidades brutas, sin consulta de stock ni envío de la estructura.
const calc=computed(()=>plan.value?cantidades(plan.value):null)
const needs=computed(()=>current.value.map(a=>({
  a, q:calc.value?.needs[plan.value.ids.get(a.id)]
})).filter(x=>x.q))
const routeFields={route:'Ruta y revisión',phase:'Fase / operación',center:'Centro de trabajo',setup:'Preparación (min/lote)',minutes:'Duración (min/ud.)',depends:'Dependencias · secuencias o INICIO',prepare:'Preparar antes de',consume:'Consumir en'}
const qualityFields={tracking:'Trazabilidad · lote / serie',quality:'Control o certificado',control:'Criterio de aceptación'}
const routes=computed(()=>current.value.filter(a=>a.mode==='MAKE'))
const blockers=computed(()=>{
  if(!plan.value) return []
  const list=[...plan.value.issues,...(calc.value?.issues||[])]
  if(s.value.docs.some(d=>d.error)) list.push("Hay documentos con errores de lectura")
  if(s.value.docs.some(d=>d.error)) list.push('Verificar los errores de documentación')
  for(const a of pending.value)list.push(a.name+" · "+matches.value.get(a.id).why)
  if(!s.value.fixedConfig||!s.value.fixedRev||[s.value.config,s.value.revision].includes('Sin verificar')) list.unshift('Configuración y revisión de origen sin verificar')
  for(const a of routes.value) if(Object.keys(routeFields).some(k=>a[k]==='')) list.push(a.name+' · ruta incompleta')
  for(const a of current.value){
    if(a.mode==='MAKE' && [a.setup,a.minutes].some(v=>v!=='' && (!Number.isFinite(Number(v))||Number(v)<0))) list.push(a.name+' · tiempos no válidos')
    if(a.mode!=='PHANTOM' && (!a.quality||!a.tracking||!a.control)) list.push(a.name+' · definir trazabilidad y calidad o indicar que no aplican')
    if(a.mode==='SUBCONTRACT') list.push(a.name+' · verificar cesión de materiales al proveedor')
    if(a.mode==='MAKE'&&!a.group) list.push(a.name+' · revisar si necesita materia prima')
  }
  for(const line of plan.value.lines) if(line.quantity!==line.from && !s.value.nodes.get(line.component).reason.trim()) list.push('Cantidad modificada sin justificación · '+s.value.nodes.get(line.component).name)
  if(!calc.value) list.push('Falta el cálculo de materiales')
  return list
})
const proposals=computed(()=>current.value.map(a=>({
  ...Object.fromEntries(Object.entries(a).filter(([k])=>!Object.hasOwn(routeFields,k))),
  source:s.value.source,original:s.value.cad.nodos[a.id].nombre,prior:cat.value.rows.find(p=>p.id===a.link),identification:matches.value.get(a.id),
  needs:calc.value?.needs[plan.value.ids.get(a.id)]??0,
  lines:plan.value.lines.filter(l=>l.parent===a.id).map(l=>({...l,code:s.value.nodes.get(l.component).code})),
  routeData:a.mode==='MAKE'?Object.fromEntries(Object.keys(routeFields).map(k=>[k,a[k]])):null
})))
const snapshot=computed(()=>JSON.stringify({ref:s.value?.ref,config:s.value?.config,revision:s.value?.revision,
  package:s.value?.evidence,
  catalogue:{origin:cat.value.origin,date:cat.value.date,hash:cat.value.hash,complete:cat.value.complete},
  purpose:'BORRADOR LOCAL · SIN AUTORIZACIÓN DE APLICACIÓN',
  evidence:s.value?.docs.map(({file,assembly,...doc})=>doc),related:s.value?.references,proposal:proposals.value,issues:blockers.value,erpWrites:0},null,2))

const checked=ref(false)
watch(snapshot,()=>{checked.value=false})
const list=computed(()=>defs.value.filter(a=>
  (!mark.value||states.value.get(a.id)===mark.value)&&
  (a.name+' '+a.code+' '+(matches.value.get(a.id).item?.code||'')+' '+(matches.value.get(a.id).item?.description||'')).toLowerCase().includes(query.value.toLowerCase())))
function download(){
  if(!checked.value || !calc.value) return
  const url=URL.createObjectURL(new Blob([snapshot.value],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download='CAD-IA-04-borrador.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
</script>
<template>
<main class="cad-work">
  <section class="cad-header">
    <div class="logo"><i class="pi pi-sitemap"></i></div>
    <div class="cad-title"><small>Fabricación / Ingeniería de producto</small><h1>Asistente CAD</h1><p>Montajes en 3D, estructura del diseño y comparación con los artículos de la empresa.</p></div>
    <div class="cad-nav" role="navigation" aria-label="Navegación">
      <Button label="Fabricación" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({name:'Fabricacion'})"/>
      <Button label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({name:'Dashboard'})"/>
    </div>
  </section>
  <div class="brand">
    <Select v-if="sessions.length" v-model="index" :options="sessions.map((v,i)=>({label:v.label,value:i}))" optionLabel="label" optionValue="value" aria-label="Expediente" size="small" :disabled="busy" class="which"/>
    <Button v-if="s" label="Nuevo" icon="pi pi-folder-plus" severity="secondary" text size="small" title="Nuevo expediente" :disabled="busy" @click="openFiles(false)"/>
    <Tag severity="secondary" value="Solo consulta" icon="pi pi-lock" title="Consulta y propuesta: no cambia nada en KiwiKERP"/>
    <span class="grow"></span>
    <input type="file" ref="zipPicker" hidden multiple accept=".zip,.sldasm,.sldprt,.slddrw,.step,.stp,.pdf,.jpg,.png,.xlsx,.txt,.csv" @change="receive">
    <Button label="Cargar ZIP o archivos" icon="pi pi-folder-open" outlined size="small" :disabled="busy" @click="zipPicker.click()"/>
    <Button v-if="intake" label="Revisar paquete" text size="small" :disabled="busy" @click="showBatch=true"/>
    <Button label="Visor 3D" icon="pi pi-box" outlined size="small" :disabled="!stepSource||busy" @click="show3D=true"/>
    <Button v-if="s" label="Añadir documentos" icon="pi pi-plus" size="small" :disabled="!s||busy" @click="openFiles(true)"/>
  </div>
  <p v-if="error" role="alert">{{error}}</p>
  <article v-if="!s" class="pad">
    <h2>Empieza cargando un ZIP o sus archivos</h2>
    <p>Para ver el montaje hace falta un STEP. Todo se queda en esta pantalla: al salir se cierra.</p>
    <Button outlined label="Nuevo expediente" icon="pi pi-folder-plus" :disabled="busy" @click="openFiles(false)"/>
    <p role="status">{{notice}}</p>
  </article>
  <template v-if="s">
  <nav><button v-for="(title,i) in pages" :key="title" :disabled="!s.cad&&i>0" :class="{on:step===i}" @click="goto(i)">
    <i :class="'pi pi-'+icons[i]"></i>{{title}}</button></nav>
  <p v-if="notice" role="alert">{{notice}}</p>
  <article v-if="step===0" class="sources">
    <section class="files">
      <header><i class="pi pi-folder-open"></i><div><h3>Documentos</h3></div><small>{{s.docs.length}}</small></header>
      <div class="rows">
        <template v-for="g in docGroups" :key="g.label">
          <h4>{{g.label}} <small>{{g.docs.length}}</small></h4>
          <details v-for="doc in g.docs" :key="doc.hash||doc.name" class="document">
            <summary>
              <span class="kind" :class="'k-'+doc.type">{{doc.type}}</span>
              <span class="doc-name" :title="doc.name">{{doc.name.replace(/[.][^.]+$/,'')}}</span>
              <Tag v-if="doc.error" severity="danger" value="Revisar"/><Tag v-else-if="doc.name===s.source" severity="success" value="Se usa"/>
              <small v-if="doc.size">{{weight(doc.size)}}</small>
            </summary>
            <div>
              <Button v-if="doc.type==='xlsx'&&doc.file&&!doc.sheets" label="Leer Excel" icon="pi pi-table" size="small" outlined :disabled="busy" @click="ingestExcel(doc)"/>
              <p>{{doc.error||doc.note}}</p>
              <small>Huella SHA-256: {{doc.hash||'sin verificar'}}</small>
              <details v-for="(rows,key) in doc.sheets" :key="key" v-show="rows.length">
                <summary>{{key}} · {{rows.length}}</summary>
                <p v-for="r in rows" :key="r.row">Fila {{r.row}} · {{r.data}}</p>
              </details>
            </div>
          </details>
        </template>
      </div>
    </section>
    <aside class="about">
      <h2>{{s.ref}}</h2>
      <div class="go">
        <Button v-if="s.cad" label="Ver estructuras" icon="pi pi-sitemap" size="small" @click="goto(1)"/>
        <Button v-if="stepSource" label="Ver en 3D" icon="pi pi-box" size="small" outlined @click="show3D=true"/>
      </div>
      <template v-if="s.cad">
        <h4>Variante</h4>
        <div class="variant">
          <FloatLabel variant="on"><InputText id="cad-var-config" v-model.trim="s.config" :disabled="!!s.fixedConfig" size="small" fluid/><label for="cad-var-config">Configuración</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="cad-var-rev" v-model.trim="s.revision" :disabled="!!s.fixedRev" size="small" fluid/><label for="cad-var-rev">Revisión</label></FloatLabel>
          <p v-if="s.fixedConfig&&s.fixedRev" class="done"><i class="pi pi-lock"></i>Fijada. Otra revisión necesita otro expediente.</p>
          <Button v-else outlined size="small" label="Fijar variante" icon="pi pi-lock" title="Después no se puede cambiar: otra revisión necesita otro expediente" :disabled="!s.config||!s.revision||[s.config,s.revision].includes('Sin verificar')" @click="s.fixedConfig=s.config;s.fixedRev=s.revision"/>
        </div>
      </template>
      <h4>Qué tenemos</h4>
      <ul class="checks"><li v-for="c in docChecks" :key="c.label" :class="{yes:c.ok}"><i :class="c.ok?'pi pi-check-circle':'pi pi-circle'"></i><span>{{c.label}}<small v-if="!c.ok&&c.help">{{c.help}}</small></span></li></ul>
      <template v-if="s.references?.length"><h4>Montajes relacionados</h4><p v-for="r in s.references" :key="r.from+r.to" class="related" title="No cambia las necesidades">{{r.match}}<small>{{r.decision}}</small></p></template>
    </aside>
  </article>
  <template v-else-if="n">
    <section class="summary">
      <div><small>Referencia de trabajo</small><h2>{{s.ref}}</h2>
      <small v-if="s.config||s.revision">{{[s.config,s.revision&&'Rev. '+s.revision].filter(Boolean).join(', ')}}</small></div>
      <div title="Todas las posiciones del montaje"><small>Posiciones</small><h2>{{s.cad.enlaces.length}}</h2></div>
      <div title="Artículos distintos de la propuesta, sin lo que va dentro de un suministro cerrado"><small>Artículos</small><h2>{{current.length}} <small>/ {{defs.length}}</small></h2></div>
      <div title="Falta que Ingeniería confirme su artículo y sus datos"><small>Por validar</small><h2>{{pending.length}}</h2></div>
      <div title="Piezas que se compran o se encargan para una unidad"><small>Piezas por unidad</small>
        <h2>{{needs.filter(x=>!x.a.group||['BUY','SUBCONTRACT'].includes(x.a.mode)).reduce((k,x)=>k+x.q,0)}} uds.</h2>
      </div>
    </section>
    <section v-if="step<=2" class="situation">
      <div class="meter" aria-hidden="true"><i v-for="(v,k) in SITUACION" :key="k" :class="v.tone" :style="{flexGrow:totales[k]}" v-show="totales[k]"></i></div>
      <div class="compare03" role="group" aria-label="Filtrar por situación">
        <button :aria-pressed="!mark" @click="mark=''">Todas <b>{{defs.length}}</b></button>
        <button v-for="(v,k) in SITUACION" :key="k" :data-state="k" :class="v.tone" :aria-pressed="mark===k" :disabled="!totales[k]&&mark!==k" :title="v.help" @click="filtrar(k)"><i :class="v.icon"></i>{{v.label}} <b>{{totales[k]}}</b></button>
        <span class="grow"></span>
        <small v-if="!cat.rows.length">{{cat.origin}}</small>
        <Button text rounded size="small" severity="secondary" icon="pi pi-refresh" :title="'Actualizar catálogo: '+cat.rows.length+' artículos, leído el '+(cat.date||'—')" aria-label="Actualizar catálogo" :loading="loadingCatalog" @click="refresh"/>
        <Button v-if="s.auma" label="AUMA" icon="pi pi-bolt" outlined size="small" @click="mark='';query='';goto(1);choose(s.auma)"/>
        <IconField class="finder"><InputIcon class="pi pi-search"/><InputText type="search" v-model="query" size="small" placeholder="Buscar pieza o artículo" aria-label="Buscar componente" fluid/></IconField>
      </div>
    </section>
    <Splitter v-if="step===1||step===2" :key="step" class="workspace" :stateKey="'kiwik.cad.paneles.'+step" stateStorage="local">
      <SplitterPanel v-if="step===1" :size="35" :minSize="18"><Ramas :key="index+'-cad'" :cad="true" :matches="matches" :states="states" :filter="mark" :session="s" :plan="plan" :chosen="chosen" :query="query" @choose="choose"/></SplitterPanel>
      <SplitterPanel v-if="step===1" :size="37" :minSize="20"><Ramas :key="index+'-erp'" :cad="false" :matches="matches" :states="states" :filter="mark" :session="s" :plan="plan" :chosen="chosen" :query="query" @choose="choose"/></SplitterPanel>
      <SplitterPanel v-if="step===2" :size="70" :minSize="40"><article class="catalog">
        <div class="columns match"><span>En el diseño</span><span></span><span>En KiwiKERP</span><span>Uds.</span></div>
        <div class="rows"><button v-for="item in list" :key="item.id" :class="['line','match',{selected:item.id===chosen,inside:!plan.active.has(item.id)}]" :title="matches.get(item.id).why" @click="choose(item.id)">
          <span><b>{{item.id===s.root?item.name:referencia(item)}}</b><small v-if="!plan.active.has(item.id)">Dentro de un suministro cerrado</small></span>
          <i :class="[SITUACION[states.get(item.id)].icon,SITUACION[states.get(item.id)].tone]" :aria-label="SITUACION[states.get(item.id)].label"></i>
          <span v-if="states.get(item.id)==='alta'"><b>{{item.code||'Sin código todavía'}}</b><small>Artículo nuevo</small></span>
          <span v-else-if="matches.get(item.id).item"><b>{{matches.get(item.id).item.code}}</b><small>{{matches.get(item.id).item.description}}</small></span>
          <span v-else-if="matches.get(item.id).excluded"><b class="struck">{{matches.get(item.id).excluded}}</b><small>{{matches.get(item.id).why.split(' · ').pop()}}</small></span>
          <span v-else class="empty">{{cat.rows.length?'Sin artículo':'Sin catálogo'}}</span>
          <strong>{{unidades.get(item.id)||0}}</strong>
        </button><p v-if="!list.length" class="pad">Ninguna referencia coincide.</p></div>
      </article></SplitterPanel>
      <SplitterPanel :size="step===1?28:30" :minSize="20"><article class="inspector">
        <header><i class="pi pi-sliders-h"></i><div><small>Decisión de Ingeniería</small><h3 :title="n.name">{{chosen===s.root?s.ref:referencia(n)}}</h3></div></header>
        <section class="pad" :key="chosen">
          <Decision v-model:open="sections" :node="n" :cat="cat" :result="matches.get(chosen)" :state="states.get(chosen)" :look="SITUACION[states.get(chosen)]" :enabled="active" :session="s" :uses="uses" :lines="detail" :need="chosen===s.root?1:calc?calc.needs[plan.ids.get(chosen)]??0:'…'" @process="goto(3)"/>
        </section>
      </article></SplitterPanel>
    </Splitter>
    <article v-if="step===3" class="pad">
      <h2>Ficha técnica y proceso</h2>
      <select aria-label="Artículo técnico" :value="active?chosen:''" @change="choose($event.target.value)"><option disabled value="">Selecciona un artículo</option><option v-for="v in current" :value="v.id" :key="v.id">{{v.name}}</option></select>
      <template v-if="active">
        <p>{{modes[n.mode]}} · Propuesta manual. Los tiempos y controles requieren confirmación de Ingeniería.</p>
        <label>Clase técnica<input v-model="n.classification" placeholder="Pendiente de clasificar"></label>
        <div v-if="n.mode==='MAKE'">
          <h3>Ficha preliminar de operación</h3>
          <div class="fields"><label v-for="(label,k) in routeFields" :key="k">{{label}}<input v-model="n[k]" placeholder="Pendiente"></label></div>
          <p>Propuesta de una operación. La revisión de la ruta completa y las dependencias se hará en el diseñador de procesos.</p>
        </div>
        <p v-else-if="n.mode==='SUBCONTRACT'">Pendiente definir proveedor, plazo, materiales cedidos y recepción.</p>
        <h3 v-if="n.mode!=='PHANTOM'">Trazabilidad y calidad</h3>
        <div v-if="n.mode!=='PHANTOM'" class="fields"><label v-for="(label,k) in qualityFields" :key="k">{{label}}<input v-model="n[k]" placeholder="Pendiente"></label></div>
        <Button label="Consultar necesidades" @click="goto(4)"/>
      </template>
    </article>
    <article v-if="step===4" class="pad">
      <aside v-if="current.some(a=>a.mode==='UNKNOWN')">Hay ramas sin suministro definido. Sus interiores están pendientes y las cantidades son parciales.</aside>
      <h2>Necesidades brutas por válvula</h2>
      <p>Sin descontar existencias. Los fabricados muestran la demanda intermedia. Filtra por suministro para consultar las compras por separado.</p>
      <select aria-label="Filtrar necesidades" v-model="filter"><option>Todas</option><option v-for="v in Object.values(modes)" :key="v">{{v}}</option></select>
      <table><thead><tr><th>Referencia</th><th>Suministro</th><th>Total</th><th>Aportaciones CAD antes de editar</th></tr></thead>
        <tbody><tr v-for="{a,q} in needs.filter(r=>filter==='Todas'||modes[r.a.mode]===filter)" :key="a.id">
          <td><button @click="goto(1);choose(a.id)">{{a.name}}</button></td><td>{{modes[a.mode]}}</td><td>{{q}}</td>
          <td>{{s.cad.filas.filter(l=>l.c===a.id&&plan.active.has(l.p)&&['MAKE','PHANTOM'].includes(s.nodes.get(l.p).mode)).map(l=>l.total).join(' + ')}}</td>
        </tr></tbody></table>
    </article>
    <article v-if="step===5" class="pad">
      <h2>Revisión de la propuesta</h2>
      <p>Aplicación bloqueada. Revisión de listas, maestros y rutas pendiente de autorización independiente. Los códigos de simulación LAB no constituyen altas.</p>
      <p>Cero escrituras. Contraste de catálogo y cálculo provisional de materiales. Toda lista nueva sería un borrador. Publicación, órdenes y pedidos deshabilitados.</p>
      <div class="bar"><Tag v-for="v in actions" :key="v" :value="v+' · '+current.filter(a=>a.action===v).length" severity="secondary"/></div>
      <details><summary>{{blockers.length}} comprobaciones pendientes</summary><p v-for="(b,i) in blockers" :key="i">{{b}}</p></details>
      <table><thead><tr><th>Referencia</th><th>Decisión</th><th>Actual → propuesta</th><th>Lista directa · por unidad</th></tr></thead>
        <tbody><tr v-for="a in proposals" :key="a.id">
          <td><button @click="goto(2);choose(a.id)">{{a.name}}</button></td>
          <td>{{a.action}} · {{a.action==='Pendiente'?'Sin vincular':a.code}}</td>
          <td>{{a.prior?.supply||'—'}} → {{modes[a.mode]}}<small v-if="a.revision">Revisión {{a.revision}}</small>
            <details><summary>Ver campos</summary><pre>{{a}}</pre></details>
          </td>
          <td><div v-for="l in a.lines" :key="l.component">{{s.nodes.get(l.component).name}} · {{l.from}} → {{l.quantity}} {{l.unit||'sin unidad'}}</div></td>
        </tr></tbody></table>
      <footer><label class="inline"><Checkbox v-model="checked" binary/>He revisado el borrador y sus pendientes</label>
        <Button label="Descargar borrador JSON" outlined icon="pi pi-download" :disabled="!checked||!calc" @click="download"/>
        <Button disabled label="Aplicar en KiwiKERP" icon="pi pi-lock"/></footer>
    </article>
  </template>
  </template>
  <Dialog appendTo="self" v-model:visible="showBatch" modal class="kiwik-dialog" header="Revisar paquete CAD" :closable="!busy" :draggable="false" :style="{width:'1160px',maxWidth:'97vw'}">
    <div class="bar">
      <strong role="status">{{batchNote}}</strong><span class="grow"></span>
      <Button v-if="busy" label="Cancelar lectura" @click="cancelScan"/>
      <Button v-else label="Completar paquete" outlined icon="pi pi-plus" @click="zipPicker.click()"/>
    </div>
    <template v-if="intake&&!busy">
      <aside v-if="!intake.products.length">Sin ensamblaje confirmado. Añade el conjunto o vincula los documentos revisados al expediente abierto.</aside>
      <p>{{intake.docs.length}} archivos · {{intake.products.length}} conjuntos candidatos · {{unlinked.length}} sin vincular · {{intake.docs.filter(d=>d.repeat||d.original).length}} huellas repetidas. Selecciona un conjunto y confirma sus anexos.</p>
      <div class="productsR">
        <button v-for="p in intake.products" :key="p.id" :class="{on:projectKey===p.id}" @click="selectProduct(p)">
          <i class="pi pi-box"></i><div><h3>{{p.code}}</h3>
            <small>{{p.name}}</small>
            <b>{{p.step?.note||'Solo nativo'}} · {{linked(p).length}} documentos</b>
            <small v-if="p.existing">SHA-256 idéntico · {{p.existing}} · se conservan decisiones</small>

            <small v-if="p.ambiguity||p.step?.warning">Verificar revisión y configuración antes de unir</small>
          </div>
        </button>
      </div>
      <aside v-for="r in intake.suggestions" :key="r.from+r.to">
        Posible subconjunto · {{intake.products.find(p=>p.id===r.to).code}} en {{intake.products.find(p=>p.id===r.from).code}} por «{{r.match}}».
        <select aria-label="Revisar relación" v-model="reviewLinks[r.from+r.to]"><option :value="undefined">Por revisar</option><option>Confirmada como evidencia</option><option>Descartada</option></select>
        No crea artículos ni añade otra línea de materiales.
      </aside>
      <template v-if="selectedProduct">
        <p v-for="w in selectedProduct.missing" :key="w">{{w}}</p>
        <label>Destino del conjunto
          <select v-model="linkTo" aria-label="Destino del conjunto">
            <option :value="-1">Nuevo expediente independiente</option>
            <option v-for="(v,i) in sessions" :key="i" :value="i" :disabled="!canUse(v,selectedProduct)">{{v.label}}</option>
          </select>
        </label>
      </template>
      <label class="inline"><Checkbox v-model="openOnly" binary/>Solo sin vincular</label>
      <label v-if="unlinked.length" class="inline"><Checkbox v-model="usingTarget" binary/>Revisar anexos sin vincular para «{{s.label}}»</label>
      <div class="inventory">
        <div v-for="d in filesToShow" :key="d.uid">
          <div><b>{{d.path}}</b><small>{{d.note}}</small><small :title="d.hash">SHA-256 · {{d.hash.slice(0,16)}}… {{d.original?' · Existe en '+d.original:''}}</small></div>
          <div>
            <select v-if="!d.isRoot&&!d.repeat" v-model="d.binding" @change="assign(d)" :aria-label="'Vincular '+d.name">
              <option value="">Sin vincular</option><option v-for="p in intake.products" :key="p.id" :value="p.id">{{p.code}} · {{p.id.slice(0,6)}}</option>
            </select>
            <strong v-else>{{d.repeat?'Duplicado':'Origen de conjunto'}}</strong>
            <small v-if="d.warning">{{d.warning}}</small>
            <label v-if="usingTarget&&!d.binding&&!d.repeat&&!d.isRoot&&!isStep(d)&&!d.warning?.includes('incompatible')" class="inline"><Checkbox v-model="d.manual" binary/>Adjuntar al expediente abierto</label>
          </div>
        </div>
      </div>
      <p>{{intake.docs.filter(d=>d.type==='sldprt').length}} SLDPRT. Se compara por nombre y estructura STEP. Referencias y versiones nativas pendientes de lector autorizado.</p>
    </template>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button text severity="secondary" :disabled="busy" label="Cerrar" @click="showBatch=false"/>
      <Button v-if="usingTarget" label="Incorporar anexos marcados" :disabled="busy||!unlinked.some(d=>d.manual)" @click="appendEvidence"/>
      <Button outlined label="Analizar conjunto" :disabled="!selectedProduct||busy" @click="confirmBatch(false)"/>
      <Button label="Abrir en 3D" icon="pi pi-box" :disabled="!selectedProduct?.step||busy" @click="confirmBatch(true)"/>
    </div></div></template>
  </Dialog>
  <Dialog appendTo="self" v-model:visible="show3D" modal class="kiwik-dialog" header="Visor 3D" :style="{width:'95vw',maxWidth:'1620px'}" :draggable="false">
    <Visor v-if="show3D && s" :document="stepSource" :cad="s.cad" :chosen="chosen" @choose="choose"/>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button text severity="secondary" label="Cerrar" @click="show3D=false"/></div></div></template>
  </Dialog>
  <Dialog appendTo="self" v-model:visible="docsOpen" modal class="kiwik-dialog" :draggable="false" :closable="!busy" :header="add?'Añadir documentación':'Nuevo expediente'" :style="{width:'620px',maxWidth:'95vw'}">
    <p>Una variante, configuración y revisión por expediente. Cada estructura distinta se revisa por separado.</p>
    <div class="cad-form">
      <FloatLabel variant="on" class="all"><InputText id="cad-ref-code" v-model.trim="refCode" :disabled="add" fluid/><label for="cad-ref-code">Referencia de la raíz *</label></FloatLabel>
      <FloatLabel variant="on"><InputText id="cad-config" v-model.trim="config" :disabled="add" fluid/><label for="cad-config">Configuración, si se conoce</label></FloatLabel>
      <FloatLabel variant="on"><InputText id="cad-rev" v-model.trim="rev" :disabled="add" fluid/><label for="cad-rev">Revisión, si se conoce</label></FloatLabel>
      <div class="cad-files all">
        <span><b>Archivos *</b><small v-if="!files.length">ZIP, STEP, SLDASM, SLDPRT, XLSX o anexos técnicos.</small>
          <small v-for="(f,i) in files" :key="i+f.name" class="cad-file"><i class="pi pi-file" aria-hidden="true"></i>{{f.name}}<Button type="button" icon="pi pi-times" text rounded size="small" severity="secondary" :aria-label="'Quitar '+f.name" :disabled="busy" @click="files=files.filter((_,k)=>k!==i)"/></small></span>
        <Button type="button" :label="files.length?'Cambiar':'Elegir archivos'" icon="pi pi-paperclip" size="small" outlined :disabled="busy" @click="docPicker.click()"/>
        <input ref="docPicker" type="file" multiple hidden @change="receive">
      </div>
      <label class="inline all" for="cad-accept"><Checkbox v-model="accept" inputId="cad-accept" binary/>He comprobado que los documentos pertenecen a este expediente.</label>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button text severity="secondary" label="Cancelar" :disabled="busy" @click="docsOpen=false"/><Button label="Leer en local" icon="pi pi-check" :loading="busy" :disabled="!refCode||!accept||!files.length" @click="ingest"/></div></div></template>
  </Dialog>
</main>
</template>
<style>
@scope (.cad-work) {
*{box-sizing:border-box}
:scope{margin:0;background:#f5f8f6;color:#152842;font:14px/1.45 "Segoe UI",sans-serif;--p-form-field-padding-y:.5rem;--p-button-padding-y:.54rem;--p-button-label-font-weight:600;--p-button-primary-background:#9cc10a;--p-button-primary-color:#253000}
:scope{display:flex;flex-direction:column;gap:14px;width:100%;min-height:calc(100dvh - 66px);padding:18px 16px 84px}
:scope>*{flex-shrink:0}
:scope>.bar,:scope>p,:scope>small,:scope>.summary{margin-block:0}
.cad-header{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;gap:14px;margin-bottom:4px;padding:15px 20px;border:1px solid #e3e8d2;border-radius:15px;background:#fff;box-shadow:0 6px 18px rgba(31,41,55,.055)}
.cad-header::after{content:"";position:absolute;z-index:-1;width:300px;height:300px;right:20px;top:50%;transform:translateY(-50%);background:url('/logos/logo512.png') center/contain no-repeat;filter:grayscale(1);opacity:.075;pointer-events:none}
.cad-title{flex:1;min-width:0}
.cad-title small{color:#6b7585;font-size:.8rem;font-weight:700}
.cad-title h1{margin:3px 0 2px;color:#202939;font-size:1.38rem;letter-spacing:0}
.cad-title p{margin:0;color:#6b7585;font-size:.92rem}
.cad-nav{display:flex;align-items:center;gap:3px}
button,input,select{font:inherit;color:inherit}
button:not(.p-button){border:none;background:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;padding:5px 8px;border-radius:6px}
button:disabled{opacity:.52;cursor:default}
button:not(:disabled):hover{background:#eff6e2;color:#435807}
:focus-visible{outline:2px solid #759704;outline-offset:-2px}
select,input:not([type=checkbox],.p-inputtext){background:white;border:1px solid #ced8d6;border-radius:7px;min-width:0;max-width:100%;padding:8px 10px;color:#213342}
input[type=checkbox]{accent-color:#779400}
small{font-size:12px;color:#576c81;font-weight:400;display:block}
h1,h2,h3,p{margin:0}
h1{font-size:22px;letter-spacing:-.4px}
h2{font-size:19px}
h3{font-size:15px}
p{margin:9px 0;color:#465970}
a{display:block;color:#567300;margin:15px 0}
.brand,.bar,nav,header,.summary,footer{display:flex;align-items:center;gap:12px}
.brand,article,nav,.summary{background:white;border:1px solid #dce5d2;border-radius:13px;box-shadow:0 3px 12px #29412505;min-width:0}
.brand{padding:12px 20px;flex-wrap:wrap}
.logo,header>i{background:linear-gradient(135deg,#b1d70e,#719808);color:white;display:grid;place-items:center;flex:0 0 auto;width:50px;height:50px;border-radius:13px;box-shadow:0 7px 15px rgba(113,152,8,.22)}
.logo i{font-size:21px}
.bar{margin:11px 0;flex-wrap:wrap}
.bar select{font-weight:600}
.bar.search input{width:min(410px,100%)}
.grow{flex:1}
nav{padding:6px;gap:4px;overflow:auto}
nav button:not(.p-button){white-space:nowrap;flex:1;justify-content:center;padding:11px 13px;font-weight:600;color:#4f6277}
nav button.on:not(.p-button),nav button.on:not(.p-button):hover{background:#edf5d7;color:#364800;box-shadow:inset 0 0 0 1px #d4e5ac}
.summary{padding:14px 0;display:grid;grid-template-columns:2fr repeat(4,1fr)}
.summary div{padding:0 20px;border-left:1px solid #e6ebdf}
.summary div:first-child{border:0}
.summary h2{margin-top:3px;color:#274632;overflow-wrap:anywhere}
.summary h2 small{display:inline}
article{overflow:auto}
.ok{--tone:#1b7a4c;--soft:#e5f4ea;--bar:#2f9e63}.exact{--tone:#1f62a8;--soft:#e6f0fb;--bar:#2f7fd1}.maybe{--tone:#a35a00;--soft:#fff0d9;--bar:#e88400}.bad{--tone:#b33530;--soft:#fdeae8;--bar:#d64540}.fresh{--tone:#7040b4;--soft:#f1eafb;--bar:#9060d6}.none{--tone:#66788a;--soft:#eef1f4;--bar:#9aa8b5}
.workspace{height:clamp(440px,calc(100dvh - 215px),1100px);border:0;background:none}
.workspace .p-splitterpanel{overflow:hidden;min-width:0}
.workspace .p-splitterpanel>article{width:100%;height:100%}
.workspace .p-splitter-gutter{flex:0 0 13px!important;background:none}
.workspace .p-splitter-gutter-handle{width:4px;height:38px;border-radius:3px;background:#c5d2b4}
.workspace .p-splitter-gutter:hover .p-splitter-gutter-handle{background:#8fb00a}
.tree,.catalog,.inspector{display:flex;flex-direction:column;overflow:hidden}
.catalog{grid-column:span 2}
header{padding:9px 12px;border-bottom:1px solid #e5ecde;min-height:54px}
header>i.pi{display:grid}
header>i{width:34px;height:34px;flex-shrink:0;background:#edf5d7;color:#546a13;box-shadow:none;border-radius:9px}
header>div{flex:1;overflow:hidden}
header small,.pick b,.pick small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
header button:not(.p-button){padding:4px}
header button i,.line button>i{font-size:12px}
.columns{display:flex;justify-content:space-between;font-size:12px;color:#637381;background:#f7faf4;font-weight:600;padding:7px 15px}
.rows,.inspector section{overflow:auto;min-height:0;scrollbar-color:#b4c5ac transparent;scrollbar-width:thin}
.line{display:flex;align-items:center;width:100%;text-align:left;min-height:42px;padding:4px 13px;border-bottom:1px solid #edf1ec;gap:4px}
.line.selected{background:#f0f7df;box-shadow:inset 4px 0 #92b800;color:#263900}
.line:hover{background:#f6f9ee}
.line .pick{min-width:0;flex:1;gap:9px}
.line .pick span,.catalog .line span:first-child{min-width:0;flex:1;overflow-wrap:anywhere}
.line .pick i{color:#718c23;font-size:15px}
.line b{font-size:13px;display:block;text-align:left;font-weight:600}
.line small{text-align:left}
.line strong{font-size:13px;white-space:nowrap}
.muted{background:#f7f8fa;color:#617081}
.space{width:28px;flex-shrink:0}
.BUY{color:#056ba2}.PHANTOM{color:#925309}.MAKE{color:#537000}
.pad{padding:19px;overflow-wrap:anywhere}
.inspector .pad{padding:15px}
.inspector h3{margin:4px 0 9px}
aside,[role=alert]{padding:11px 12px;margin:12px 0;border-radius:8px;background:#eff6e2;color:#3b5409;font-size:13px}
[role=alert]{background:#fff1d9;color:#903c0d}
hr{border:none;border-top:1px solid #e1e9dd;margin:17px 0}
label:not([for^=cad-]){display:flex;flex-direction:column;font-size:13px;font-weight:600;margin:11px 0 6px;gap:5px}
label input:not(.p-checkbox-input),label select{width:100%;font-weight:400}
label.inline{display:flex!important;font-size:13px;font-weight:600;flex-direction:row;align-items:center;gap:9px}
label.inline input{width:auto}
summary{cursor:pointer;color:#436808;font-weight:600;margin:10px 0}
.which{max-width:min(420px,100%)}
.sources{display:grid;grid-template-columns:minmax(0,1fr) minmax(290px,350px);overflow:hidden}
.files{min-width:0;display:flex;flex-direction:column}
.files .rows{padding:4px 12px 14px}
.sources h4{margin:14px 6px 5px;font-size:12px;color:#576c81}
.sources h4 small{display:inline}
.document{border-bottom:1px solid #edf1ec}
.document>summary{display:flex;align-items:center;gap:10px;margin:0;padding:8px 6px;list-style:none;color:#213342;font-weight:500;border-radius:7px}
.document>summary::-webkit-details-marker{display:none}
.document>summary:hover{background:#f6f9ee}
.document>div{padding:4px 8px 12px 76px;overflow-wrap:anywhere}
.document>div p{margin:4px 0}
.doc-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.document>summary small{min-width:58px;text-align:right;font-variant-numeric:tabular-nums}
.kind{flex:0 0 58px;padding:3px 0;border-radius:6px;text-align:center;font-size:11px;font-weight:700;text-transform:uppercase;background:#eef1f4;color:#4a5c6d}
.k-pdf{background:#fdeae8;color:#a32c27}.k-step,.k-stp{background:#e5f4ea;color:#1b6e46}.k-sldasm,.k-sldprt,.k-slddrw{background:#e6f0fb;color:#1f5c9c}.k-xlsx,.k-csv{background:#e6f3e0;color:#3c6b1c}.k-jpg,.k-jpeg,.k-png{background:#f1eafb;color:#6a3fab}
.about{margin:0;padding:16px 18px;border-radius:0;border-left:1px solid #e5ecde;background:#fbfcf8;color:#213342;font-size:14px}
.about h4{margin-left:0}
.go{display:flex;flex-wrap:wrap;gap:7px;margin-top:11px}
.variant{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:9px}
.variant>:last-child{grid-column:1/-1;justify-self:start}
.done{display:flex;gap:7px;margin:0;font-size:13px}
.checks{list-style:none;margin:0;padding:0}
.checks li{display:flex;gap:9px;padding:6px 0;color:#576c81}
.checks i{margin-top:2px;color:#9aa8b5}
.checks .yes{color:#213342}.checks .yes i{color:#2f9e63}
.related{margin:4px 0;font-size:13px}
.cad-form{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}
.cad-form .all{grid-column:1/-1}
.cad-form label.inline{margin:0}
.cad-files{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px dashed var(--p-content-border-color);border-radius:10px}
.cad-files>span{flex:1;min-width:0;overflow-wrap:anywhere}
.cad-file{display:flex;align-items:center;gap:7px}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:4px 20px;margin-bottom:15px}
table{width:100%;text-align:left;border-collapse:collapse;font-size:13px;margin:12px 0}
th,td{border-bottom:1px solid #e4ecdb;padding:10px 12px;vertical-align:top}
th{background:#eef4df;color:#37520f}
td button:not(.p-button){font-weight:600;text-align:left;padding:0}
pre{max-width:340px;white-space:pre-wrap;overflow-wrap:anywhere}
footer{justify-content:flex-end;position:sticky;bottom:0;background:white;padding:13px;border-top:1px solid #9cc10a}
@media(max-width:1050px){
  .sources{grid-template-columns:minmax(0,1fr)}.about{border-left:0;border-top:1px solid #e5ecde}
  .workspace{flex-wrap:wrap;gap:13px;height:auto}.workspace .p-splitter-gutter{display:none}.workspace .p-splitterpanel{flex:1 1 42%!important}.workspace .p-splitterpanel:last-child{flex-basis:100%!important}.tree,.catalog{height:470px!important}
  .summary{grid-template-columns:repeat(2,1fr)}.summary div:first-child{grid-column:1/-1}
}
@media(max-width:680px){
  .workspace .p-splitterpanel{flex-basis:100%!important}.tree,.catalog{height:330px!important}.summary div{padding:0 10px}
  .brand{padding:10px}.brand .grow{display:none}.bar{gap:4px}
  :scope{padding:12px 10px 84px}.cad-header{align-items:flex-start;padding:12px}.cad-title p,.cad-nav .p-button-label{display:none}
}
.productsR{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(345px,100%),1fr));gap:10px;margin:12px 0}
.productsR button:not(.p-button){align-items:flex-start;text-align:left;border:1px solid #d5e0dc;padding:13px 15px;overflow-wrap:anywhere}
.productsR button.on{background:#f1f8de;color:#324804;border-color:#94b509}
.productsR small,.productsR b,.inventory small{display:block;font-size:12px;margin:4px 0}
.productsR i{font-size:21px;color:#719400;margin-top:3px}
.inventory{overflow:auto;max-height:34vh;border:1px solid #dae4dc;border-radius:10px}
.inventory>div{display:grid;grid-template-columns:1fr minmax(185px,32%);gap:10px;padding:8px 13px;border-bottom:1px solid #e6eced;overflow-wrap:anywhere}
.inventory select{width:100%}
.inventory>div>div+div small{color:#965d07}
@media(max-width:620px){.inventory>div{grid-template-columns:1fr}}
}
</style>
<style scoped>
.situation{background:#fff;border:1px solid #dce5d2;border-radius:13px;box-shadow:0 3px 12px #29412505}
.meter{display:flex;gap:2px;height:6px;margin:13px 16px 0}
.meter i{flex-basis:4px;background:var(--bar);border-radius:3px}
.compare03{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:11px 14px}
.compare03 button:not(.p-button),.compare03 button:not(.p-button):not(:disabled):hover{padding:6px 11px;gap:6px;background:var(--soft,#f1f5ee);color:var(--tone,#4f6277);border-radius:999px;font-weight:600;font-size:13px}
.compare03 button:not(.p-button)[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px currentColor}
.match{display:grid!important;grid-template-columns:minmax(0,1fr) 22px minmax(0,1.25fr) 46px;gap:12px!important;align-items:center}
.columns.match{padding:7px 16px}
.match>:last-child{text-align:right}
.line.match{min-height:46px;padding:7px 16px}
.line.match b,.line.match small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.line.match>i{color:var(--bar);font-size:16px}
.line.match>strong{font-variant-numeric:tabular-nums}
.line.inside>span:first-child b{font-weight:400}
.struck{text-decoration:line-through;color:#617081}
.empty{color:#617081;font-size:13px}
.finder{width:min(270px,100%)}
.inspector header h3{margin:0;overflow-wrap:anywhere}
</style>
