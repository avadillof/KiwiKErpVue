<script setup>
import {computed,nextTick,ref,watch,onMounted,defineAsyncComponent} from 'vue'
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
import {prepare,proyecto,cantidades} from './modelo.mjs'
import {conciliar,vacio,importar,referencia} from './articulos.mjs'
import Decision from './Decision.vue'
import Proceso from './Proceso.vue'
import Marca from './Marca.vue'
import Aplicar from './Aplicar.vue'
import Paquete from './Paquete.vue'
import Masiva from './Masiva.vue'
import {propuesta,fiables} from './propuesta.mjs'
import {SITUACION,MODO,situacion,coincide,resumir} from './aspecto.mjs'
import Menu from 'primevue/menu'
import SelectButton from 'primevue/selectbutton'
import Splitter from 'primevue/splitter'
import SplitterPanel from 'primevue/splitterpanel'
import { readCadProducts, cadOptions, cadResources, cadProblem, listDossiers, relatedDossiers, archiveDossier, openDossier, readSuggestion } from './consulta'
import Curso from './Curso.vue'
import {estrategia,ficha,trabas as reglas} from './compatibilidad.mjs'
import Reutilizar from './Reutilizar.vue'
import {porDecidir,precargar,sinDecidir} from './reuso.mjs'
import {foto} from './propuesta.mjs'
/** Lo que impide validar una pieza: que su ficha no lo admita, o que haya cambiado y nadie haya dicho qué se hace. */
const trabas=(a,item,options,type,v)=>[...sinDecidir(v,a),...reglas(a,item,options,type)]
import {useMovible} from './movible.js'
import {avance,deFicha,enlazar,exigido,porNombrar,traducir} from './ruta.mjs'
import {certificatesApi} from '@/services/Calidad/certificatesApi'
import {isManufacturingStrategy,isSpecializedClass} from '@/services/Productos/supplyRules'
import ClasesProducto from '@/views/Frm_Products/Clases/ClasesProducto.vue'
import {guardador} from './guardar.js'
import {restaurar} from './guardado.mjs'
import {useSecurityStore} from '@/stores/securityStore'
import {PERM} from '@/services/Frm_Main/permissions'

import { useRouter, onBeforeRouteLeave } from 'vue-router'
import { useConfirm } from 'primevue/useconfirm'
import { onBeforeUnmount, provide, shallowRef, toRaw } from 'vue'
const router=useRouter()
const cat=shallowRef(vacio)
provide('catalogoLeido',computed(()=>!!cat.value.complete))
const loadingCatalog=ref(false)
const lifetime=new AbortController()
const refresh=async()=>{
  if(loadingCatalog.value)return
  loadingCatalog.value=true
  try{
    const {products,...cover}=await readCadProducts(lifetime.signal)
    if(lifetime.signal.aborted)return
    cat.value=products.length
      ? importar({origin:'Empresa de la sesión',date:new Date().toLocaleDateString('es-ES'),products,...cover},'')
      : {...vacio,origin:'Catálogo vacío de la sesión'}
  }catch{
    cat.value=vacio
    notice.value='Catálogo no disponible. Revisa la sesión y los permisos.'
  }finally{loadingCatalog.value=false}
}
onMounted(refresh)
onBeforeUnmount(()=>{
  keeper.stop(sessions.value)
  lifetime.abort()
  scanner?.terminate()
  sessions.value=[]
  cat.value=vacio
})
const matches=computed(()=>s.value?.cad?conciliar(s.value,cat.value):new Map())
const pending=computed(()=>current.value.filter(a=>plan.value.decide.has(a.id)&&(blocks.value.has(a.id)||a.action!=='Proponer alta'&&matches.value.get(a.id).state!==0)))
/** Por qué lo decidido no lo admite la ficha del artículo: no se da por validado. */
const blocks=computed(()=>new Map(defs.value.map(a=>[a.id,plan.value.decide.has(a.id)?trabas(a,matches.value.get(a.id)?.item,options.value,kind.value,s.value):[]]).filter(([,v])=>v.length)))
const reason=id=>blocks.value.get(id)?.[0].text||resumir(states.value.get(id),matches.value.get(id),s.value.nodes.get(id))
/** Situación de cada definición, para los contadores, los colores y los filtros. */
const states=computed(()=>new Map(defs.value.map(a=>[a.id,situacion(a,matches.value.get(a.id),blocks.value.has(a.id))])))
const validated=computed(()=>current.value.length?Math.floor((current.value.length-pending.value.length)*100/current.value.length):0)
const totales=computed(()=>Object.fromEntries(Object.keys(SITUACION).map(k=>[k,defs.value.filter(a=>states.value.get(a.id)===k).length])))
const mark=ref('')
/** Filtra los dos árboles o la lista y elige la primera que cumple. */
function filtrar(k){
  mark.value=mark.value===k?'':k
}
const KIND=[['Montaje en uso',d=>!d.part&&(inUse(d)||d.tree)],['SolidWorks',d=>/^sld/.test(d.type)],['Piezas en STEP',d=>d.part],['Otros STEP',d=>/^(step|stp)$/.test(d.type)],['Planos y documentos',()=>true]]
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

const pages=['Documentos','Estructuras','Proceso y calidad','Confirmar']
const icons=['folder-open','sitemap','cog','check-square']
const sessions=ref([]),index=ref(0),step=ref(1),query=ref(''),supply=ref(null)
const s=computed(()=>sessions.value[index.value])
const n=computed(()=>s.value?.nodes?.get(s.value.selected))
const plan=computed(()=>s.value?.cad?proyecto({...s.value,catalog:cat.value}):null)
const chosen=computed(()=>n.value?.id)
const active=computed(()=>plan.value?.active.has(chosen.value))
const decidable=computed(()=>plan.value?.decide.has(chosen.value))
const defs=computed(()=>s.value?.cad?[...s.value.nodes.values()]:[])
const current=computed(()=>defs.value.filter(a=>plan.value.active.has(a.id)))



const uses=computed(()=>s.value.cad.filas.filter(f=>f.c===chosen.value))

const detail=computed(()=>plan.value.lines.filter(l=>l.component===chosen.value))
const docPicker=ref()
const docsOpen=ref(false),add=ref(false),files=ref([]),busy=ref(false),notice=ref('')
const refCode=ref(''),config=ref(''),rev=ref(''),accept=ref(false)
const calculating=false,error=ref('')
/** Las mismas piezas de dos maneras: en árbol, como se montan, o en lista, una fila por artículo. Se recuerda la última. */
const VIEWS=[{value:'arbol',label:'Árbol',icon:'pi pi-sitemap'},{value:'lista',label:'Lista',icon:'pi pi-list'}]
const view=ref('arbol'),shelved=ref(null)
try{if(localStorage.getItem('kiwik.cad.vista')==='lista')view.value='lista'}catch{/* sin almacenamiento: en árbol */}
watch(view,v=>{try{localStorage.setItem('kiwik.cad.vista',v)}catch{/* solo para esta visita */}})
function goto(i){
  if(i!==1||step.value!==1){query.value='';mark.value='';supply.value=null}
  step.value=i
}
function choose(id){
  s.value.selected=id
  pinned.value=id
}
function openFiles(existing){
  add.value=existing
  refCode.value=existing?s.value.ref:''
  config.value=existing?s.value.config:''
  rev.value=existing?s.value.revision:''
  accept.value=false;files.value=[];notice.value='';docsOpen.value=true
}
const intake=ref(null),packageFiles=ref([]),batchNote=ref(''),projectKey=ref(''),linkTo=ref(-1)
const zipPicker=ref(),showBatch=ref(false)
const decisions=ref({}),reviewLinks=ref({})
/** El STEP del montaje, no el de una de sus piezas. */
const inUse=d=>s.value.stepLink&&isStep(d)?d.hash===s.value.stepLink:d.name===s.value.source
const stepSource=computed(()=>{
  const all=s.value?.docs.filter(d=>isStep(d)&&d.file)||[]
  return all.find(inUse)||all.find(d=>!d.part)
})
const selectedProduct=computed(()=>intake.value?.products.find(p=>p.id===projectKey.value))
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
  // Con la revisión abierta se suman archivos al paquete; si no, es otro conjunto y se empieza de cero.
  const more=showBatch.value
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
    const had=more?packageFiles.value:[]
    const docs=[...had,...data.docs.filter(d=>!had.some(v=>v.path===d.path&&v.hash===d.hash))]
    if(docs.length>240||docs.reduce((k,v)=>k+v.size,0)>120e6){batchNote.value='Límite acumulado excedido';return}
    packageFiles.value=docs
    if(!more){decisions.value={};reviewLinks.value={};projectKey.value=''}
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
/** El mismo STEP ya tiene un expediente guardado: lo normal es seguir con él, no empezar otro. */
async function begin(view){
  const p=selectedProduct.value
  if(!p||busy.value)return
  const hash=p.step?.hash
  if(hash&&!sessions.value[linkTo.value]){
    let old
    try{old=(await listDossiers(false,lifetime.signal)).find(r=>r.sourceHash===hash&&r.status!=='APPLIED'&&!sessions.value.some(v=>v.remote?.id===r.id))}catch{/* sin lista no se pregunta */}
    if(old){
      confirmation.require({
        header:'Este conjunto ya tiene un expediente',icon:'pi pi-folder-open',
        message:`${old.reference}, guardado por ${old.updatedBy} el ${new Date(old.updatedAt).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'})}. ${old.total?'Lleva '+(old.total-old.pending)+' de '+old.total+' piezas decididas.':''}`,
        acceptLabel:'Continuar con él',rejectLabel:'Empezar otro',rejectProps:{severity:'secondary',text:true},
        accept:()=>{showBatch.value=false;void resume(old,view?{view}:undefined)},reject:()=>confirmBatch(view)
      })
      return
    }
  }
  confirmBatch(view)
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
  let session=sessions.value[linkTo.value],made=null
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
    started.add(toRaw(session))
    made=session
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
      else if(!existing.file)existing.file=file
      continue
    }
    if(isStep(d))session.docs.push({...info,file,assembly:cad})
    else session.docs.push({...info,file})
  }
  session.references=intake.value.suggestions.filter(r=>r.to===p.id||r.from===p.id)
    .map(r=>({...r,decision:reviewLinks.value[r.from+r.to]||'Por revisar'}))
  index.value=linkTo.value
  showBatch.value=false
  notice.value=''
  goto(0)
  if(view)show3D.value=true
  else if(made?.cad)void offer(made)
}
// ---- Aprovechar lo que Ingeniería ya decidió en otro expediente
const started=new WeakSet(),origin=ref(false),origins=ref([])
/** Si hay un expediente anterior con los mismos archivos, o con parte de ellos, se ofrece al empezar. Nada se copia sin pedirlo. */
async function offer(v){
  const docs=v.docs.filter(d=>d.hash&&!d.error)
  let found=[]
  try{found=await relatedDossiers({hashes:docs.map(d=>d.hash),names:docs.map(d=>d.name),reference:v.ref,except:v.remote?.id},lifetime.signal)}catch{/* sin respuesta se empieza como siempre */}
  found=found.filter(r=>r.requestKey!==v.remote?.key)
  if(!found.length||s.value!==v)return
  origins.value=found
  origin.value=true
}
function openOrigin(){origins.value=[];origin.value=true}
const openChanges=computed(()=>s.value?.base?porDecidir(s.value).length:0)
async function openPrevious(row){
  origin.value=false
  await resume(row)
}
// En un expediente recién empezado, lo que ya dice la ficha de cada artículo que existe no se vuelve a preguntar.
watch(()=>[cat.value,s.value,s.value?.cad],()=>{const v=s.value;if(v?.cad&&cat.value.complete&&started.has(toRaw(v)))precargar(v,matches.value)},{flush:'post'})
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
  take(batch)
}
// Soltar archivos en cualquier parte de la pantalla es lo mismo que elegirlos.
const dragging=ref(false)
let over=0
const carries=ev=>ev.dataTransfer?.types.includes('Files')
function dragIn(ev){if(carries(ev)){over++;dragging.value=!busy.value}}
function dragOut(ev){if(carries(ev)&&--over<=0){over=0;dragging.value=false}}
function drop(ev){
  over=0
  dragging.value=false
  if(busy.value)return
  if([...ev.dataTransfer.items].some(i=>i.webkitGetAsEntry?.()?.isDirectory)){
    notice.value='Una carpeta no se puede soltar entera. Comprímela en un ZIP o suelta sus archivos.'
    return
  }
  const batch=Array.from(ev.dataTransfer.files)
  if(batch.length){notice.value='';take(batch)}
}
function take(batch){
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
    started.add(toRaw(target))
  }
  goto(0)
  const msgs=[],parts=[]
  const join=(f,doc)=>{
    const msg=attach(target,doc)
    if(msg) msgs.push(f.name+' · '+msg)
  }
  try{
    for(const f of files.value){
      if(lifetime.signal.aborted)break
      const doc=await read(f,target.ref,lifetime.signal)
      if(doc.error){target.docs.push(doc);continue}
      doc.file=f
      if(isStep(doc)&&!doc.error){
        doc.assembly=doc.tree
      }
      // Las piezas, al final: antes hace falta el conjunto al que pertenecen.
      if(doc.part)parts.push([f,doc])
      else join(f,doc)
    }
    for(const [f,doc] of parts)join(f,doc)
  }finally{busy.value=false;docsOpen.value=false;notice.value=msgs.join(' · ')}
  if(!add.value&&target.cad)void offer(target)
}
watch(index,()=>{notice.value='';goto(landing);landing=0})
// Vista previa de cantidades brutas, sin consulta de stock ni envío de la estructura.
const calc=computed(()=>plan.value?cantidades(plan.value):null)
const needs=computed(()=>current.value.map(a=>({
  a, q:calc.value?.needs[plan.value.ids.get(a.id)]
})).filter(x=>x.q))
const routeFields={route:'Ruta y revisión',phase:'Fase / operación',center:'Centro de trabajo',setup:'Preparación (min/lote)',minutes:'Duración (min/ud.)',depends:'Dependencias · secuencias o INICIO',prepare:'Preparar antes de',consume:'Consumir en'}
/** Las unidades que hacen falta con lo decidido. Lo que va dentro de un suministro cerrado, las del diseño. */
const porMontaje=computed(()=>{
  const out=new Map(unidades.value)
  for(const {a,q} of needs.value)out.set(a.id,q)
  return out
})
const suministros=computed(()=>Object.entries(MODO).map(([value,label])=>({value,label,count:current.value.filter(a=>a.mode===value).length})).filter(o=>o.count||o.value===supply.value))
const routes=computed(()=>current.value.filter(a=>a.mode==='MAKE'))
const blockers=computed(()=>{
  if(!plan.value) return []
  const list=[...plan.value.issues,...(calc.value?.issues||[])]
  if(s.value.docs.some(d=>d.error)) list.push("Hay documentos con errores de lectura")
  if(s.value.docs.some(d=>d.error)) list.push('Verificar los errores de documentación')
  for(const a of pending.value)list.push(a.name+" · "+matches.value.get(a.id).why)
  if(!s.value.fixedConfig||!s.value.fixedRev||[s.value.config,s.value.revision].includes('Sin verificar')) list.unshift('Configuración y revisión de origen sin verificar')
  for(const a of routes.value) if(!a.ruta?.approved&&!(!a.ruta&&deFicha(a,matches.value.get(a.id))?.process)) list.push(a.name+' · ruta sin aprobar')
  for(const a of current.value){
    if(a.mode!=='PHANTOM' && !deFicha(a,matches.value.get(a.id)) && (!a.tracking||!exigido(a,shop.value))) list.push(a.name+' · definir trazabilidad y calidad o indicar que no aplican')
    if(a.mode==='SUBCONTRACT') list.push(a.name+' · verificar cesión de materiales al proveedor')
    if(a.mode==='MAKE'&&!a.group&&!a.materias.length&&!a.sinMaterial) list.push(a.name+' · revisar si necesita materia prima')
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
  routeData:a.mode==='MAKE'?a.ruta:null
})))
const snapshot=computed(()=>JSON.stringify({ref:s.value?.ref,config:s.value?.config,revision:s.value?.revision,
  package:s.value?.evidence,
  catalogue:{origin:cat.value.origin,date:cat.value.date,hash:cat.value.hash,complete:cat.value.complete},
  purpose:'BORRADOR LOCAL · SIN AUTORIZACIÓN DE APLICACIÓN',
  evidence:s.value?.docs.map(({file,assembly,...doc})=>doc),related:s.value?.references,proposal:proposals.value,issues:blockers.value,erpWrites:0},null,2))

/** Lo que se ve con el filtro y la búsqueda. La pieza elegida se queda a la vista aunque una decisión la saque del filtro, hasta elegir otra o cambiarlo. */
const pinned=ref('')
const hits=computed(()=>new Set(defs.value.filter(a=>a.id===pinned.value||(!supply.value||a.mode===supply.value&&plan.value.active.has(a.id))&&coincide(a,matches.value.get(a.id),states.value.get(a.id),mark.value,query.value)).map(a=>a.id)))
const narrowed=computed(()=>!!mark.value||!!supply.value||!!query.value.trim())
const list=computed(()=>defs.value.filter(a=>hits.value.has(a.id)))
// Al filtrar o buscar, el panel de la derecha pasa a lo primero que se ve; si no se ve nada, se vacía.
watch([mark,query,supply],()=>{
  pinned.value=''
  if(narrowed.value&&s.value?.cad&&!hits.value.has(chosen.value)&&list.value.length)choose((list.value.find(a=>plan.value.decide.has(a.id))||list.value[0]).id)
})
const nothing=computed(()=>narrowed.value&&!list.value.length)

// ---- Decisión de una pieza, en su diálogo. Cancelar la deja como estaba al abrirlo.
const deciding=ref(false),panel=ref('decision')
let before=null,fromSheet=false
/** `what`: la decisión del artículo o su ficha de proceso. Las dos se aceptan o se deshacen igual. */
const listRows=ref(),{box,settle:dragSettle,move,pt:dragPt}=useMovible(()=>deciding.value&&panel.value==='decision')
function decide(id,what='decision',sheet=false){
  choose(id)
  fromSheet=sheet
  panel.value=what
  before={id,node:JSON.stringify(n.value),edits:{...s.value.edits},altas:JSON.stringify(s.value.altas||[])}
  deciding.value=true
  keeper.mark(s.value)
  // Que se vea en la lista aunque esté fuera de lo que se enseña; el árbol ya lo hace.
  void nextTick(()=>listRows.value?.querySelector('.selected')?.scrollIntoView({block:'nearest'}))
}
function cancelDecision(){
  if(before?.id===chosen.value){
    Object.assign(n.value,JSON.parse(before.node))
    s.value.edits=before.edits
    s.value.altas=JSON.parse(before.altas)
  }
  deciding.value=false
}
/** Decidir el artículo desde Proceso y calidad no saca de esa pestaña. */
const settle=id=>step.value===2?decide(id):go({id,step:1})
/** Cierra la decisión. Si se abrió desde la ficha de proceso, vuelve a ella. */
function closeDecision(keep){
  const back=fromSheet&&step.value===2
  if(keep)deciding.value=false
  else cancelDecision()
  if(back&&active.value)decide(chosen.value,'process')
}
/** La fila siguiente que se puede decidir, esté validada o no, dentro del filtro puesto. Tras la última, la primera. */
const following=computed(()=>{
  const at=list.value.findIndex(a=>a.id===chosen.value)
  return [...list.value.slice(at+1),...list.value.slice(0,Math.max(at,0))].find(a=>plan.value.decide.has(a.id))?.id
})
/** Su ficha de proceso y calidad, abierta. */
function process(id){
  deciding.value=false
  if(step.value!==2)goto(2)
  decide(id,'process')
}
const rowMenu=ref()
const rowItems=computed(()=>[
  {label:n.value?.action==='Proponer alta'&&decidable.value?'Cambiar nombre, código o suministro':decidable.value||plan.value?.excluded.has(chosen.value)?'Decidir artículo y suministro':'Ver datos',icon:'pi pi-sliders-h',command:()=>step.value===1?decide(chosen.value):settle(chosen.value)},
  {label:'Proceso y calidad',icon:'pi pi-cog',disabled:!active.value,command:()=>process(chosen.value)},
  ...step.value===2?[{label:'Ver en Estructuras',icon:'pi pi-sitemap',command:()=>goto(1)}]:[],
  {label:'Ver en 3D',icon:'pi pi-box',disabled:!stepSource.value,command:()=>{show3D.value=true}},
  {label:'Abrir ficha del artículo',icon:'pi pi-tag',disabled:!canOpenSheet.value||!matches.value.get(chosen.value)?.item,command:()=>openSheet(matches.value.get(chosen.value).item.id)}
])
function openMenu(ev,id){
  choose(id)
  rowMenu.value.toggle(ev)
}

// ---- El expediente se guarda solo en KiwiKERP. Revisar un conjunto lleva días y hay que poder salir a otra pantalla.
const confirmation=useConfirm()
let landing=0
/** Lo decidido de un expediente, aunque no sea el que se ve. */
function contar(v){
  if(!v.cad)return {total:0,pending:0}
  const p=proyecto({...v,catalog:cat.value}),m=conciliar(v,cat.value)
  return {total:p.decide.size,pending:[...p.decide].filter(id=>trabas(v.nodes.get(id),m.get(id)?.item,options.value,tipo(v),v).length||v.nodes.get(id).action!=='Proponer alta'&&m.get(id).state!==0).length}
}
const catalogued=computed(()=>!!cat.value.complete&&!loadingCatalog.value&&!!options.value)
const keeper=guardador({editing:v=>deciding.value&&v===s.value?before:null,count:contar,waiting:()=>loadingCatalog.value,known:()=>catalogued.value,signal:lifetime.signal})
watch([()=>s.value?.nodes,()=>s.value?.base,()=>s.value?.edits,()=>s.value?.references,()=>s.value?.tipo,()=>s.value?.ia,()=>s.value?.altas,deciding,
  ()=>s.value&&[s.value.ref,s.value.config,s.value.revision,s.value.fixedConfig,s.value.fixedRev,s.value.source,s.value.stepLink,...s.value.docs.map(d=>[d.hash,d.name,d.note,d.error,!!d.file,!!d.sheets].join('|'))].join('¦')
],()=>keeper.mark(s.value),{deep:true})
const remote=computed(()=>s.value?.remote)
const hour=v=>{const d=new Date(v);return (d.toDateString()===new Date().toDateString()?'':d.toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'})+' ')+d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}
const moment=v=>new Date(v).toDateString()===new Date().toDateString()?'a las '+hour(v):'el '+hour(v).replace(' ',' a las ')
/** Otro abierto que no ha llegado a guardarse no sale en la lista: se deja a mano. */
const loose=computed(()=>sessions.value.some(v=>v!==s.value&&keeper.unsaved(v)))
const keeping=computed(()=>{
  const r=remote.value
  if(!r)return null
  if(r.conflict?.gone)return {icon:'pi pi-exclamation-triangle',text:'Sin guardar: eliminado',tone:'bad'}
  if(r.conflict)return {icon:'pi pi-exclamation-triangle',text:'Sin guardar: hay otra versión',tone:'bad'}
  if(r.error)return {icon:'pi pi-exclamation-triangle',text:'Sin guardar. Reintentando',title:r.error,tone:'bad'}
  if(r.saving||r.dirty||!r.id)return {icon:'pi pi-spin pi-spinner',text:'Guardando',tone:''}
  if(r.sending)return {icon:'pi pi-spin pi-spinner',text:r.sending.left===1?'Guardando 1 archivo':'Guardando '+r.sending.left+' archivos',title:r.sending.name,tone:''}
  if(r.filesError)return {icon:'pi pi-exclamation-triangle',text:'Falta un archivo por guardar',title:r.filesError+' Las decisiones sí están guardadas. Pulsa para reintentar.',tone:'bad',retry:true}
  return {icon:'pi pi-check',text:'Guardado '+moment(r.at),title:'El expediente se guarda solo. Último cambio: '+r.by,tone:'ok'}
})
const opening=ref(null),loadError=ref('')
/** Vuelve a un expediente guardado, donde se dejó. */
async function resume(row,place){
  if(opening.value)return
  place??=places().find(p=>p.key===row.requestKey)||{}
  opening.value=row.id
  loadError.value=''
  try{
    const at=sessions.value.findIndex(v=>v.remote?.id===row.id)
    // Si aquí está igual o con cambios por guardar, vale el de aquí.
    if(at>=0&&(keeper.unsaved(sessions.value[at])||sessions.value[at].remote.version>=(row.version||0))){show(at,place);return}
    const {structure,state,files,...head}=await openDossier(row.id,lifetime.signal)
    sessions.value[at>=0?at:sessions.value.length]=restaurar(state,structure)
    const to=at>=0?at:sessions.value.length-1,v=sessions.value[to]
    keeper.adopt(v,head,files)
    if(place.selected&&v.nodes?.has(place.selected))v.selected=place.selected
    show(to,place)
    await keeper.recover(v)
    if(place.view&&stepSource.value)show3D.value=true
  }catch(e){if(!lifetime.signal.aborted)loadError.value=e?.response?cadProblem(e).message.replace(' No se ha guardado nada.',''):'No se ha podido abrir el expediente. Comprueba la conexión.'}
  finally{opening.value=null}
}
function show(at,place){
  const step0=sessions.value[at].cad?Math.min(place.step??1,pages.length-1):0
  if(index.value===at)goto(step0)
  else {landing=step0;index.value=at}
}
/** A la lista de expedientes, que es donde se empieza. Si no se ha podido guardar, no se deja el expediente sin avisar. */
const shelving=ref(false)
async function shelf(){
  const v=s.value
  if(!v||shelving.value)return
  shelving.value=true
  try{
    if(!await keeper.save(v,true)&&!v.remote?.conflict){notice.value='KiwiKERP no ha podido guardar los últimos cambios, así que el expediente sigue abierto. Vuelve a intentarlo.';return}
    if(s.value===v)index.value=-1
  }finally{shelving.value=false}
}
// Por dónde iba cada uno en este navegador: al abrirlo de nuevo se sigue en la misma pestaña y pieza.
const PLACE='kiwik.cad.sitios'
function places(){try{return JSON.parse(localStorage.getItem(PLACE)||'[]')}catch{return []}}
watch([step,chosen,()=>remote.value?.id],()=>{
  const r=remote.value
  if(!r?.id||lifetime.signal.aborted)return
  try{localStorage.setItem(PLACE,JSON.stringify([{key:r.key,step:step.value,selected:chosen.value},...places().filter(p=>p.key!==r.key)].slice(0,30)))}catch{/* se abrirá por el principio */}
})
/** La ficha se abre encima: al cerrarla o guardarla se sigue aquí, en la misma pieza. */
const Ficha=defineAsyncComponent(()=>import('@/views/Frm_Products/Frm_Product.vue'))
const security=useSecurityStore()
const canOpenSheet=computed(()=>security.hasPermission(PERM.PROD_EDIT))
const sheet=ref(null),sheetForm=ref()
/** La ficha también cambia clases: se releen el catálogo y las opciones, sin tocar lo decidido. */
const sheetSaved=()=>Promise.all([refresh(),loadOptions()])
// El mismo mantenimiento de clases que en la ficha y en Configuración. El expediente sigue abierto debajo.
const canClasses=computed(()=>security.hasPermission(PERM.PROD_MASTER_EDIT)),classesRef=ref()
function openClasses(create){
  if(create)classesRef.value.openNew(n.value.alta.classId)
  else classesRef.value.open()
}
async function classCreated(created){
  await loadOptions()
  const a=n.value
  if(deciding.value&&a?.action==='Proponer alta'){
    const c=options.value?.technicalClasses.find(x=>x.id===created.pkid)
    if(c)Object.assign(a,{classification:c.label,alta:{...a.alta,classId:c.id,values:{}}})
  }
}
function openSheet(product){
  if(sheetForm.value)return sheetForm.value.open(product)
  sheet.value=product
}
watch(sheetForm,f=>{if(f&&sheet.value)f.open(sheet.value)})
const newMenu=ref()
const ways=computed(()=>[
  {label:'Desde un ZIP o archivos',icon:'pi pi-folder-open',command:()=>zipPicker.value.click()},
  {label:'Crear a mano',icon:'pi pi-pencil',command:()=>openFiles(false)},
  ...intake.value?[{separator:true},{label:'Volver al último paquete cargado',icon:'pi pi-history',command:()=>{showBatch.value=true}}]:[]
])
/** Fuera de la lista, pero se puede recuperar. Lo que se creó en KiwiKERP con él no cambia. */
function discard(){
  const v=s.value,used=v.remote?.status==='APPLIED',word=used?'Archivar':'Desechar'
  confirmation.require({
    header:word+' el expediente',icon:used?'pi pi-box':'pi pi-trash',
    message:`${v.ref} sale de los expedientes en curso. Podrás recuperarlo en Expedientes, dentro de «Desechados». Los artículos de KiwiKERP no cambian.`,
    acceptLabel:word,rejectLabel:'Cancelar',rejectProps:{severity:'secondary',text:true},
    accept:async()=>{
      try{
        // Se guarda antes: lo que se recupere será lo último que se hizo.
        if(!await keeper.save(v,true)||!v.remote?.id)throw 0
        await archiveDossier(v.remote.id,true)
        release(v.remote.id)
      }catch(e){notice.value=e?.response?cadProblem(e).message:'No se ha podido guardar el expediente, así que no se ha desechado. Vuelve a intentarlo.'}
    }
  })
}
/** Deja de estar abierto aquí. */
function release(id){
  const at=sessions.value.findIndex(v=>v.remote?.id===id)
  if(at<0)return
  const seen=s.value
  keeper.stop([sessions.value[at]])
  sessions.value.splice(at,1)
  index.value=seen?.remote?.id===id?-1:sessions.value.indexOf(seen)
}
function closeGone(){
  sessions.value.splice(index.value,1)
  index.value=-1
}
async function keepMine(){
  s.value.copia=true
  s.value.label=s.value.ref+' · copia'
  await keeper.copy(s.value)
}
async function takeTheirs(){
  const {id,key}=remote.value
  sessions.value.splice(index.value,1)
  index.value=-1
  await resume({id,requestKey:key})
}
/** Un original guardado con el expediente, para verlo o pasarlo a otro programa. */
async function getFile(doc){
  try{
    const file=doc.file||await keeper.bring(s.value,doc),a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([file],{type:'application/octet-stream'}))
    a.download=doc.name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),4000)
  }catch{notice.value='No se ha podido recuperar «'+doc.name+'».'}
}
const risky=()=>sessions.value.some(v=>keeper.unsaved(v)||keeper.sending(v))
const warn=e=>{if(risky())e.preventDefault()}
onMounted(()=>addEventListener('beforeunload',warn))
onBeforeUnmount(()=>removeEventListener('beforeunload',warn))
onBeforeRouteLeave(async()=>{
  // Lo pendiente se guarda al salir; solo se pregunta si no se ha podido.
  await Promise.all(sessions.value.filter(keeper.unsaved).map(v=>keeper.save(v,true)))
  if(remote.value?.id)store({id:remote.value.id,key:remote.value.key,step:step.value,selected:chosen.value})
  if(!risky())return true
  const files=!sessions.value.some(keeper.unsaved)
  return new Promise(resolve=>confirmation.require({
  header:'Salir sin terminar de guardar',message:files?'Las decisiones están guardadas, pero todavía se están guardando los archivos. Si sales ahora, los que falten habrá que volver a añadirlos.':'KiwiKERP no ha podido guardar los últimos cambios. Si sales ahora, se pierden.',icon:'pi pi-exclamation-triangle',
  acceptLabel:'Salir',rejectLabel:'Seguir aquí',rejectProps:{severity:'secondary',text:true},accept:()=>resolve(true),reject:()=>resolve(false),onHide:()=>resolve(false)
  }))
})

// ---- De la propuesta a KiwiKERP
const options=ref(null),bulk=ref(false)
// El recuento de la lista de expedientes se corrige al releer el catálogo con los artículos recién creados.
watch(()=>[catalogued.value,remote.value?.id,remote.value?.status,pending.value.length].join(),()=>{if(catalogued.value&&remote.value?.status==='APPLIED')keeper.mark(s.value)})
// Tipo de los artículos nuevos: uno para todo el expediente, y se guarda con él. Solo se propone cuando no hay otro posible.
const only=ref({category:null,type:null})
const tipo=v=>v?.tipo||only.value
const kind=computed({get:()=>tipo(s.value),set:v=>{s.value.tipo=v}})
async function loadOptions(){
  try{
    options.value=await cadOptions(lifetime.signal)
    const storable=options.value.productCategories.filter(c=>c.storable)
    if(storable.length===1){
      const types=options.value.categoryTypes.filter(t=>t.parentId===storable[0].id)
      only.value={category:storable[0].id,type:types.length===1?types[0].id:null}
    }
  }catch{/* se conservan las que hubiera; el Back comprueba al aplicar */}
}
onMounted(loadOptions)
// Los recursos del taller se leen al entrar en Proceso y calidad.
const shop=shallowRef(null)
async function loadShop(){
  try{
    // Sin permiso para verlos en Calidad, la ficha lo dice y lo demás sigue igual.
    const [found,types,classes]=await Promise.all([cadResources(lifetime.signal),certificatesApi.types().catch(()=>null),certificatesApi.classes().catch(()=>null)])
    shop.value={...found,certificates:types&&classes?{types,...classes}:null}
  }
  catch{if(!lifetime.signal.aborted)notice.value='No se han podido leer las fases y los centros de trabajo. Comprueba la conexión y vuelve a entrar en Proceso y calidad.'}
}
watch(step,v=>{if(v===2)void loadShop()})
/** Los borradores que aún llaman «B1» a un componente se corrigen al abrir el expediente, sin tener que entrar en cada pieza. Una ruta aprobada no se toca. */
const naming=new Set()
async function nameParts(){
  const v=s.value,id=v?.remote?.id
  if(!id||!v.nodes||v.remote.conflict||naming.has(id))return
  naming.add(id)
  try{
    for(const a of porNombrar([...v.nodes.values()])){
      const from=a.ruta.suggestionId,r=await readSuggestion(id,from,lifetime.signal).catch(()=>null)
      // Mientras llegaba la respuesta la han podido abrir, aprobar o cambiar.
      if(!r?.refs||v.remote?.conflict||deciding.value&&n.value?.id===a.id||a.ruta?.suggestionId!==from||!porNombrar([a]).length)continue
      for(const o of a.ruta.operations)traducir(o,r.refs,r.refNames)
    }
  }finally{naming.delete(id)}
}
watch(()=>[step.value===2&&!deciding.value,s.value?.remote?.id,!!s.value?.nodes],([here])=>{if(here)void nameParts()},{immediate:true})
/** Los pendientes que ya se han encontrado por su código: solo falta que Ingeniería diga que son los mismos. */
const found=computed(()=>pending.value.filter(a=>states.value.get(a.id)==='exacto').length)
/** Cómo va cada apartado, para verlo sin entrar. */
const stages=computed(()=>{
  const docs=s.value?.docs||[],bad=docs.filter(d=>d.error).length,first={text:bad?(bad===1?'1 con error de lectura':bad+' con errores de lectura'):docs.length===1?'1 documento':docs.length+' documentos',tone:bad?'warn':''}
  if(!s.value?.cad)return [first,...Array(3).fill({text:'Falta la estructura',tone:''})]
  const states=current.value.map(a=>avance(a,s.value,shop.value,matches.value)),sheets=states.filter(x=>x.complete).length,drafts=states.filter(x=>x.draft).length,all=current.value.length,left=pending.value.length
  return [first,left?{text:left+(found.value===left?' por confirmar':' por validar'),tone:'warn'}:{text:'Todo validado',tone:'ok'},
    sheets===all?{text:'Fichas completas',tone:'ok'}:drafts===all?{text:'Falta para fabricar',tone:'warn'}:{text:sheets+' de '+all+' fichas completas',tone:''},
    remote.value?.status==='APPLIED'?drafts===all?{text:'Borradores creados',tone:'ok'}:{text:'Creado solo una parte',tone:'warn'}:{text:'Crear los borradores',tone:''}]
})
const payload=computed(()=>propuesta(s.value,matches.value,kind.value))
const reliable=computed(()=>plan.value?fiables(s.value,plan.value,matches.value,(a,item)=>!ficha(a.mode,item)):[])
/** Clase, unidad y trazabilidad de esta alta, en las demás que las tengan vacías. */
function fillNew(){
  const from=n.value
  for(const a of defs.value)if(a!==from&&a.action==='Proponer alta'){
    // La clase general no sirve para lo que se fabrica.
    const fits=isSpecializedClass(options.value?.technicalClasses.find(c=>c.id===from.alta.classId))||!isManufacturingStrategy(estrategia(a.mode))
    if(!a.alta.classId&&from.alta.classId&&fits){a.alta.classId=from.alta.classId;a.classification=from.classification}
    a.alta.uomId??=from.alta.uomId
    if(!a.tracking)Object.assign(a,{tracking:from.tracking,etiquetas:from.etiquetas})
  }
}
/** A qué parte de la ficha se va. */
const jump=ref(null)
watch(deciding,v=>{if(!v)jump.value=null})
function go({id,step,jump:to}){
  jump.value=to?{...to,id}:null
  mark.value='';query.value='';supply.value=null
  goto(step)
  decide(id,step===2?'process':'decision')
}
/** Lo creado ya es un artículo de KiwiKERP: se reutiliza, para que repetir no proponga crearlo otra vez. */
async function applied(result){
  if(remote.value?.id)Object.assign(remote.value,{status:'APPLIED'})
  for(const a of result.articles){
    const node=s.value.nodes.get(a.id)
    if(node)Object.assign(node,{action:'Reutilizar',link:a.productId,code:a.code,ack:true})
    // La materia prima nueva ya es un artículo: las rutas la siguen citando con su identidad nueva.
    else enlazar(s.value,a.id,{id:a.productId,code:a.code,description:a.description})
  }
  for(const r of result.routes||[]){
    const node=s.value.nodes.get(r.id)
    if(node?.ruta)node.ruta.applied={process:r.process,processId:r.processId,revisionId:r.revisionId,revision:r.revision,proposalId:result.proposalId}
  }
  await refresh()
  // Cómo quedan las fichas: si alguien las cambia después, un expediente nuevo lo dirá.
  for(const a of s.value.nodes.values())if(a.action==='Reutilizar'&&a.link)a.foto=foto(cat.value.rows.find(r=>r.id===a.link))||a.foto
}
function download(){
  if(!calc.value) return
  const url=URL.createObjectURL(new Blob([snapshot.value],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download='CAD-propuesta-'+s.value.ref.replace(/[^\w.-]+/g,'_')+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
</script>
<template>
<main class="cad-work" :class="{dragging}" @dragenter.prevent="dragIn" @dragover.prevent @dragleave="dragOut" @drop.prevent="drop">
  <section class="cad-header">
    <div class="logo"><i class="pi pi-sitemap"></i></div>
    <div class="cad-title"><small>Fabricación / Ingeniería de producto</small><h1>Del diseño a fabricación</h1><p>Del diseño de un producto a sus artículos, listas de materiales y rutas.</p></div>
    <div class="cad-nav" role="navigation" aria-label="Navegación">
      <Button v-if="s" label="Expedientes" icon="pi pi-arrow-left" severity="secondary" text title="Guardar y volver a la lista de expedientes" :disabled="busy" :loading="shelving" @click="shelf"/>
      <Button v-else label="Fabricación" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({name:'Fabricacion'})"/>
      <Button label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({name:'Dashboard'})"/>
    </div>
  </section>
  <div v-show="s" class="brand">
    <strong v-if="s&&!loose" class="name" :title="s.label">{{s.ref}}</strong>
    <Select v-else-if="s" v-model="index" :options="sessions.map((v,i)=>({label:v.label,value:i}))" optionLabel="label" optionValue="value" aria-label="Expediente" size="small" :disabled="busy" class="which"/>
    <Button v-if="s" :label="remote?.status==='APPLIED'?'Archivar':'Desechar'" :icon="remote?.status==='APPLIED'?'pi pi-box':'pi pi-trash'" severity="secondary" text size="small" title="Sacarlo de los expedientes en curso. Se puede recuperar" :disabled="busy||!!remote?.conflict" @click="discard"/>
    <component :is="keeping.retry?'button':'span'" v-if="keeping" class="keeping" :class="keeping.tone" :title="keeping.title" role="status" @click="keeping.retry&&keeper.upload(s)"><i :class="keeping.icon"></i>{{keeping.text}}</component>
    <Tag v-if="remote?.status==='APPLIED'" :severity="stages[3]?.tone==='ok'?'success':'warn'" :value="stages[3]?.text" :icon="stages[3]?.tone==='ok'?'pi pi-check':'pi pi-exclamation-triangle'"/>
    <Tag v-else-if="s" severity="secondary" value="Propuesta" icon="pi pi-lock" title="Nada cambia en KiwiKERP hasta que Ingeniería los cree en Confirmar"/>
    <span class="grow"></span>
    <input type="file" ref="zipPicker" hidden multiple accept=".zip,.sldasm,.sldprt,.slddrw,.step,.stp,.pdf,.jpg,.png,.xlsx,.txt,.csv" @change="receive">
    <Button v-if="s" label="Visor 3D" icon="pi pi-box" outlined size="small" :disabled="!stepSource||busy" :loading="!!remote?.reading" @click="show3D=true"/>
    <Button v-if="s" label="Añadir a este expediente" icon="pi pi-plus" size="small" title="Más planos, STEP o Excel del conjunto que tienes abierto" :disabled="!s||busy" @click="openFiles(true)"/>
  </div>
  <p v-if="error" role="alert">{{error}}</p>
  <div v-if="remote?.conflict" class="clash" role="alert"><i class="pi pi-users"></i>
    <template v-if="remote.conflict.gone"><span><b>Han eliminado este expediente.</b> Lo que ves aquí ya no está guardado.</span>
      <Button label="Cerrarlo" size="small" outlined severity="secondary" @click="closeGone"/><Button label="Guardarlo como copia" size="small" @click="keepMine"/></template>
    <template v-else><span><b>{{remote.conflict.updatedBy}} ha guardado cambios en este expediente ({{hour(remote.conflict.updatedAt)}}).</b> Lo último que has hecho aquí no se ha guardado, para no pisar lo suyo.</span>
    <Button label="Guardar lo mío como copia" size="small" outlined severity="secondary" @click="keepMine"/><Button label="Abrir su versión" size="small" @click="takeTheirs"/></template></div>
  <section v-if="!s" class="start">
    <p v-if="loadError" role="alert">{{loadError}}</p>
    <Curso :opening="opening" @open="r=>resume(r)" @count="c=>{shelved=c}" @gone="release" @create="ev=>newMenu.toggle(ev)"/>
    <Menu ref="newMenu" :model="ways" popup appendTo="body"/>
    <div v-if="shelved!==null" class="drop" :class="{slim:shelved}">
      <span class="stack" aria-hidden="true"><i class="pi pi-file-pdf"></i><i class="pi pi-box"></i><i class="pi pi-sitemap"></i></span>
      <h2>{{dragging?'Suelta para revisar el paquete':shelved?'También puedes arrastrar aquí el ZIP de otro conjunto':'Arrastra aquí el ZIP del conjunto'}}</h2>
      <p v-if="!shelved">o todos sus archivos a la vez. El asistente reconoce el conjunto, sus piezas y sus planos.</p>
      <Button v-if="!shelved" label="Cargar ZIP o archivos" icon="pi pi-folder-open" :disabled="busy" @click="zipPicker.click()"/>
      <ul aria-label="Archivos admitidos"><li class="need">STEP<small>Montaje y vista 3D</small></li><li>SolidWorks<small>Inventario</small></li><li>PDF e imágenes<small>Planos</small></li><li>Excel<small>Lista de materiales</small></li></ul>
    </div>
    <p v-if="notice" role="alert">{{notice}}</p>
    <div v-if="shelved!==null" class="byhand"><span v-if="!shelved">¿Quieres poner tú la referencia y la revisión?</span><Button v-if="!shelved" label="Crear a mano" icon="pi pi-pencil" text size="small" :disabled="busy" @click="openFiles(false)"/>
      <small>El expediente se guarda solo mientras trabajas. En KiwiKERP no se crea ningún artículo hasta que lo crees en Confirmar.</small><Button v-if="intake&&!shelved" label="Volver al último paquete cargado" icon="pi pi-history" text size="small" :disabled="busy" @click="showBatch=true"/></div>
  </section>
  <template v-if="s">
  <nav class="stages" aria-label="Apartados del expediente"><button v-for="(title,i) in pages" :key="title" type="button" :disabled="!s.cad&&i>0" :class="{on:step===i}" :aria-current="step===i?'page':undefined" @click="goto(i)">
    <i class="badge" :class="'pi pi-'+icons[i]" aria-hidden="true"></i><span><b>{{title}}</b><small :class="stages[i].tone"><i v-if="stages[i].tone==='ok'" class="pi pi-check-circle" aria-hidden="true"></i>{{stages[i].text}}</small></span></button></nav>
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
              <Tag v-if="doc.error" severity="danger" value="Revisar"/><Tag v-else-if="!doc.part&&inUse(doc)" severity="success" value="Se usa"/>
              <small v-if="doc.size">{{weight(doc.size)}}</small>
            </summary>
            <div>
              <Button v-if="doc.type==='xlsx'&&doc.file&&!doc.sheets" label="Leer Excel" icon="pi pi-table" size="small" outlined :disabled="busy" @click="ingestExcel(doc)"/>
              <p>{{doc.error||doc.note}}</p>
              <Button v-if="doc.hash&&(doc.file||remote?.files.includes(doc.hash))" label="Descargar original" icon="pi pi-download" size="small" text @click="getFile(doc)"/>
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
      <div class="what"><i class="pi pi-sitemap"></i><div><h2>{{s.ref}}</h2>
        <small>{{[s.config,s.revision?'Rev. '+s.revision:'Revisión sin indicar',s.source].filter(Boolean).join(', ')}}</small></div></div>
      <button class="progress" :class="{all:!pending.length}" :disabled="!pending.length" :title="pending.length?'Ir a la siguiente pieza por validar':'Todo validado por Ingeniería'" @click="settle(pending[0].id)">
        <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18"/><circle class="arc" cx="22" cy="22" r="18" pathLength="100" :stroke-dasharray="validated+' 100'"/></svg>
        <b>{{validated}}%</b><span><strong>{{pending.length?(found===pending.length?'Por confirmar: ':'Por validar: ')+pending.length:'Artículos validados'}}</strong><small v-if="found&&found===pending.length">{{found===1?referencia(pending[0])+': '+reason(pending[0].id):'Ya existen: confirma que son los mismos'}}</small><small v-else>{{current.length-pending.length}} de {{current.length}} artículos decididos</small></span>
      </button>
      <dl>
        <div title="Artículos distintos de la propuesta, sin lo que va dentro de un suministro cerrado"><i class="pi pi-tags"></i><dd>{{current.length}}</dd><dt>{{current.length===defs.length?'artículos':'artículos de '+defs.length}}</dt></div>
        <div title="Todas las posiciones del montaje"><i class="pi pi-share-alt"></i><dd>{{s.cad.enlaces.length}}</dd><dt>posiciones</dt></div>
        <div title="Piezas que se compran o se encargan para una unidad"><i class="pi pi-box"></i><dd>{{needs.filter(x=>!x.a.group||['BUY','SUBCONTRACT'].includes(x.a.mode)).reduce((k,x)=>k+x.q,0)}}</dd><dt>piezas por unidad</dt></div>
      </dl>
    </section>
    <section v-if="step<=1" class="situation">
      <div class="meter" aria-hidden="true"><i v-for="(v,k) in SITUACION" :key="k" :class="v.tone" :style="{flexGrow:totales[k]}" v-show="totales[k]"></i></div>
      <div class="compare03" role="group" aria-label="Filtrar por situación">
        <button :aria-pressed="!mark&&!supply" @click="mark='';supply=null">Todas <b>{{defs.length}}</b></button>
        <button v-for="(v,k) in SITUACION" :key="k" :data-state="k" :class="v.tone" :aria-pressed="mark===k" :disabled="!totales[k]&&mark!==k" :title="v.help" v-show="k!=='excluido'||totales[k]" @click="filtrar(k)"><Marca :state="k"/>{{v.label}} <b>{{totales[k]}}</b></button>
        <span class="grow"></span>
        <small v-if="!cat.rows.length">{{cat.origin}}</small>
        <Button text rounded size="small" severity="secondary" icon="pi pi-refresh" :title="cat.complete?'Catálogo completo: '+cat.rows.length+' artículos, leído el '+cat.date+'. Actualizar':'Catálogo sin leer. Actualizar'" aria-label="Actualizar catálogo" :loading="loadingCatalog" @click="refresh"/>
        <Button v-if="openChanges||s.base" :label="openChanges?'Decidir '+openChanges+(openChanges===1?' cambio':' cambios'):'Comparar con el anterior'" :icon="openChanges?'pi pi-exclamation-triangle':'pi pi-clone'" outlined size="small" :severity="openChanges?'warn':'secondary'" @click="openOrigin"/>
        <Button v-else-if="remote?.status!=='APPLIED'" label="Partir de otro expediente" icon="pi pi-clone" text size="small" severity="secondary" title="Reutilizar las decisiones de un conjunto anterior y ver qué cambia" @click="openOrigin"/>
        <Button v-if="reliable.length" :label="'Revisar '+reliable.length+(reliable.length===1?' exacta':' exactas')" icon="pi pi-list-check" outlined size="small" @click="bulk=true"/>
        <Button v-if="s.auma" label="AUMA" icon="pi pi-bolt" outlined size="small" @click="mark='';query='';supply=null;goto(1);choose(s.auma)"/>
      </div>
    </section>
    <section v-if="step===1" class="picked-piece">
      <SelectButton v-model="view" :options="VIEWS" optionLabel="label" optionValue="value" dataKey="value" :allowEmpty="false" size="small" aria-label="Cómo ver las piezas"><template #option="{option}"><i :class="option.icon" aria-hidden="true"></i>{{option.label}}</template></SelectButton>
      <Select v-model="supply" :options="suministros" optionLabel="label" optionValue="value" showClear size="small" placeholder="Suministro" aria-label="Filtrar por suministro" class="by-supply">
        <template #option="{option}">{{option.label}}<b class="count">{{option.count}}</b></template></Select>
      <IconField class="finder"><InputIcon class="pi pi-search"/><InputText type="search" v-model="query" size="small" placeholder="Buscar pieza o artículo" aria-label="Buscar componente" fluid/></IconField>
      <p v-if="nothing" class="empty"><i class="pi pi-search"></i>Ninguna pieza coincide. Cambia la búsqueda o el filtro.</p>
      <template v-else>
        <Marca :state="states.get(chosen)"/>
        <div><b :title="n.name">{{chosen===s.root?s.ref:referencia(n)}}</b><small :title="reason(chosen)">{{reason(chosen)}}</small></div>
        <span class="how">{{MODO[n.mode]}}</span>
        <Button :label="decidable||plan.excluded.has(chosen)?'Decidir':'Ver datos'" icon="pi pi-sliders-h" size="small" @click="decide(chosen)"/>
      </template>
    </section>
    <Splitter v-if="step===1&&view==='arbol'" class="workspace" stateKey="kiwik.cad.arboles" stateStorage="local">
      <SplitterPanel :size="48" :minSize="25"><Ramas :key="index+'-cad'" :cad="true" :matches="matches" :states="states" :hits="hits" :narrowed="narrowed" :session="s" :plan="plan" :chosen="chosen" :query="query" @choose="choose" @open="decide" @menu="openMenu"/></SplitterPanel>
      <SplitterPanel :size="52" :minSize="25"><Ramas :key="index+'-erp'" :cad="false" :matches="matches" :states="states" :hits="hits" :narrowed="narrowed" :session="s" :plan="plan" :chosen="chosen" :query="query" @choose="choose" @open="decide" @menu="openMenu"/></SplitterPanel>
    </Splitter>
    <div v-if="step===1&&view==='lista'" class="workspace"><article class="catalog">
        <div class="columns match"><span>En el diseño</span><span></span><span>En KiwiKERP</span><span>Suministro</span><span title="Las que hacen falta para un montaje completo, sin descontar existencias">Uds.</span><span></span></div>
        <div ref="listRows" class="rows"><div v-for="item in list" :key="item.id" role="button" tabindex="0" :class="['line','match',{selected:item.id===chosen,inside:!plan.active.has(item.id)}]" :title="matches.get(item.id).why" @click="choose(item.id)" @dblclick="decide(item.id)" @keydown.enter.self="decide(item.id)" @keydown.space.self.prevent="choose(item.id)">
          <span><b>{{item.id===s.root?item.name:referencia(item)}}</b><small v-if="!plan.active.has(item.id)">Dentro de un suministro cerrado</small></span>
          <Marca :state="states.get(item.id)"/>
          <span v-if="item.action==='Proponer alta'"><b>{{item.code||'Sin código todavía'}}</b><small>Artículo nuevo</small></span>
          <span v-else-if="matches.get(item.id).item"><b>{{matches.get(item.id).item.code}}</b><small>{{matches.get(item.id).item.description}}</small></span>
          <span v-else-if="matches.get(item.id).excluded"><b class="struck">{{matches.get(item.id).excluded}}</b><small>{{matches.get(item.id).why.split(' · ').pop()}}</small></span>
          <span v-else class="empty">{{cat.rows.length?'Sin artículo':'Sin catálogo'}}</span>
          <span class="supply"><em v-if="plan.active.has(item.id)" class="how" :class="'m-'+item.mode">{{MODO[item.mode]}}</em></span>
          <strong>{{porMontaje.get(item.id)||0}}</strong>
          <Button icon="pi pi-ellipsis-v" text rounded size="small" severity="secondary" class="dots" :aria-label="'Acciones de '+item.name" aria-haspopup="true" @click.stop="openMenu($event,item.id)"/>
        </div><p v-if="!list.length" class="pad">Ninguna referencia coincide.</p></div>
      </article></div>
    <Proceso v-if="step===2" :jump="jump" :session="s" :shop="shop" :options="options" @reload="loadShop" :articles="current" :node="n" :active="active" :matches="matches" :units="porMontaje" :editing="deciding&&panel==='process'" @choose="choose" @edit="id=>decide(id,'process')" @cancel="cancelDecision" @done="deciding=false" :canSheet="canOpenSheet" @sheet="openSheet" @decide="id=>decide(id,'decision',true)" @menu="openMenu"/>
    <Aplicar v-if="step===3" :key="index" :session="s" :payload="payload" :options="options" v-model:kind="kind" @go="go" @applied="applied" @adopt="(id,product)=>enlazar(s,id,product)" @download="download"/>
  </template>
  </template>
  <Menu ref="rowMenu" :model="rowItems" popup appendTo="body"/>
  <Dialog ref="box" appendTo="self" v-if="s?.cad&&n" :visible="deciding&&panel==='decision'" modal class="kiwik-dialog" header="Decisión de Ingeniería" draggable :keepInViewport="false" :pt="dragPt" @dragstart="move" @dragend="dragSettle" :style="{width:'1080px',maxWidth:'97vw'}" @update:visible="closeDecision(false)">
    <div class="deciding"><h3 :title="n.name">{{chosen===s.root?s.ref:referencia(n)}}</h3><small v-if="n.name!==referencia(n)&&chosen!==s.root">{{n.name.slice(0,n.name.lastIndexOf(')_')+1)}}</small><span class="grow"></span><small v-if="pending.length">{{pending.length===1?'Queda 1':'Quedan '+pending.length}} por validar</small></div>
    <Decision v-if="deciding&&panel==='decision'" :key="chosen" :node="n" :cat="cat" :result="matches.get(chosen)" :state="states.get(chosen)" :look="SITUACION[states.get(chosen)]" :enabled="decidable" :excluded="plan.excluded.has(chosen)" :options="options" @fill="fillNew" :session="s" :uses="uses" :canSheet="canOpenSheet" @sheet="openSheet" :blocks="blocks.get(chosen)||[]" v-model:kind="kind" :canClasses="canClasses" @classes="openClasses" :lines="detail" :need="chosen===s.root?1:calc?calc.needs[plan.ids.get(chosen)]??0:'…'" @process="process(chosen)"/>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" label="Cancelar" @click="closeDecision(false)"/>
      <Button v-if="following" outlined label="Guardar y siguiente" icon="pi pi-arrow-right" iconPos="right" @click="decide(following)"/>
      <Button label="Guardar" icon="pi pi-check" @click="closeDecision(true)"/>
    </div></div></template>
  </Dialog>
  <Ficha v-if="sheet" ref="sheetForm" @saved="sheetSaved"/>
  <ClasesProducto ref="classesRef" @created="classCreated" @changed="loadOptions"/>
  <Reutilizar v-if="s?.cad" v-model:visible="origin" :session="s" :cat="cat" :matches="matches" :options="options" :found="origins" :catalogued="catalogued" @previous="openPrevious" @piece="id=>{origin=false;go({id,step:1})}"/>
  <Masiva v-if="n" v-model:visible="bulk" :nodes="reliable" :matches="matches" :units="porMontaje" :session="s"/>
  <Dialog appendTo="self" v-model:visible="showBatch" modal class="kiwik-dialog" header="Revisar paquete CAD" :closable="!busy" :draggable="false" :style="{width:'1160px',maxWidth:'97vw'}">
    <div class="package">
      <small role="status"><i :class="busy?'pi pi-spin pi-spinner':'pi pi-info-circle'"></i>{{batchNote}}</small><span class="grow"></span>
      <Button v-if="busy" label="Cancelar lectura" size="small" outlined @click="cancelScan"/>
      <Button v-else label="Completar paquete" outlined size="small" icon="pi pi-plus" @click="zipPicker.click()"/>
    </div>
    <Paquete v-if="intake&&!busy" :intake="intake" :unlinked="unlinked" :product="selectedProduct" :sessions="sessions" :session="s" :canUse="canUse" :links="reviewLinks" :weight="weight"
      v-model:project="projectKey" v-model:target="linkTo" v-model:attaching="usingTarget" @select="selectProduct" @assign="assign"/>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button text severity="secondary" :disabled="busy" label="Cerrar" @click="showBatch=false"/>
      <Button v-if="usingTarget" label="Incorporar anexos marcados" :disabled="busy||!unlinked.some(d=>d.manual)" @click="appendEvidence"/>
      <Button outlined label="Analizar conjunto" :disabled="!selectedProduct||busy" @click="begin(false)"/>
      <Button label="Abrir en 3D" icon="pi pi-box" :disabled="!selectedProduct?.step||busy" @click="begin(true)"/>
    </div></div></template>
  </Dialog>
  <Dialog appendTo="self" v-model:visible="show3D" modal class="kiwik-dialog" header="Visor 3D" :style="{width:'95vw',maxWidth:'1620px'}" :draggable="false">
    <Visor v-if="show3D && s" :document="stepSource" :cad="s.cad" :chosen="chosen" @choose="choose"/>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button text severity="secondary" label="Cerrar" @click="show3D=false"/></div></div></template>
  </Dialog>
  <Dialog appendTo="self" v-model:visible="docsOpen" modal class="kiwik-dialog" :draggable="false" :closable="!busy" :header="add?'Añadir documentación':'Crear expediente a mano'" :style="{width:'620px',maxWidth:'95vw'}">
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
/* La tabla común se queda con su propio estilo. */
@scope (.cad-work) to (.table-container) {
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
button.p-inputnumber-button{display:flex;align-items:center;justify-content:center;padding:0;border-radius:0}
button:disabled{opacity:.52;cursor:default}
button:not(:disabled):hover{background:#eff6e2;color:#435807}
:focus-visible{outline:2px solid #759704;outline-offset:-2px}
select,input:not([type=checkbox],.p-inputtext,.p-select-label){background:white;border:1px solid #ced8d6;border-radius:7px;min-width:0;max-width:100%;padding:8px 10px;color:#213342}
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
.stages{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;overflow:hidden}
.stages>button,.stages>button:not(:disabled):hover{position:relative;display:flex;align-items:center;justify-content:flex-start;gap:12px;min-width:0;padding:12px 18px;border:0;border-radius:0;background:#fff;color:#213342;text-align:left}
.stages>button+button{border-left:1px solid #e8eee2}
.stages>button:not(:disabled):hover{background:#fafcf4}
.stages>button.on,.stages>button.on:not(:disabled):hover{background:#f4f9e6}
/* La misma línea corporativa que llevan los diálogos bajo el título. */
.stages>button.on::after{content:"";position:absolute;inset:auto 0 0;height:3px;background:#9cc10a}
.stages>button:focus-visible{outline:2px solid #719400;outline-offset:-3px}
.stages .badge{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:10px;background:#f1f4ee;color:#5d7282;font-size:16px}
.stages .on .badge{background:#9cc10a;color:#213300}
.stages span{min-width:0}.stages b{display:block;font-size:14.5px;line-height:1.3;color:#1d3324}
.stages small{display:flex;align-items:center;gap:5px;font-size:12.5px;font-weight:400;color:#576c81}.stages small i{font-size:11.5px}
.stages small.warn{font-weight:600;color:#945c00}.stages small.ok{color:#3f6b00}
@media(max-width:820px){.stages{grid-template-columns:repeat(2,minmax(0,1fr))}.stages>button{padding:10px 12px}.stages>button:nth-child(3){border-left:0}.stages>button:nth-child(n+3){border-top:1px solid #e8eee2}}
.summary{flex-wrap:wrap;gap:12px 26px;padding:13px 18px;background:linear-gradient(100deg,#f1f8df 0,#fff 46%)}
.summary .what{display:flex;align-items:center;gap:13px;flex:1 1 300px;min-width:0}
.what>i{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:12px;background:#fff;border:1px solid #d5e5ac;color:#719400;font-size:19px}
.summary h2{color:#1d3324;overflow-wrap:anywhere}
.summary .progress{position:relative;flex:none;gap:12px;padding:5px 12px 5px 5px;border-radius:12px;text-align:left}
.progress:disabled{opacity:1}
.progress svg{width:52px;height:52px;transform:rotate(-90deg)}
.progress circle{fill:none;stroke:#e1e8d6;stroke-width:5}
.progress .arc{stroke:#8fb800;transition:stroke-dasharray .3s}
.progress>b{position:absolute;left:5px;width:52px;text-align:center;font-size:12.5px;color:#1d3324}
.progress span strong{display:block;font-size:14.5px;color:#945c00}.progress.all span strong{color:#3f6b00}
.summary dl{display:flex;flex-wrap:wrap;gap:8px;margin:0}
.summary dl>div{display:grid;grid-template-columns:auto auto;align-items:center;column-gap:9px;min-width:118px;padding:7px 14px 7px 11px;border-radius:11px;background:#f5f8f1}
.summary dl i{grid-row:span 2;color:#7d9a2f;font-size:17px}
.summary dd{margin:0;font-size:19px;font-weight:700;line-height:1.15;color:#1d3324;font-variant-numeric:tabular-nums}
.summary dt{font-size:12px;font-weight:400;color:#576c81;white-space:nowrap}
@media(prefers-reduced-motion:reduce){.progress .arc{transition:none}}
article{overflow:auto}
.ok{--tone:#1b7a4c;--soft:#e5f4ea;--bar:#2f9e63}.exact{--tone:#775a00;--soft:#fff7d1;--bar:#e5c234}.maybe{--tone:#a35a00;--soft:#fff0d9;--bar:#e88400}.bad{--tone:#b33530;--soft:#fdeae8;--bar:#d64540}.fresh{--tone:#7040b4;--soft:#f1eafb;--bar:#9060d6}.none{--tone:#66788a;--soft:#eef1f4;--bar:#9aa8b5}
.out{--tone:#66788a;--soft:#eef1f4;--bar:#c3ccd4}
.start{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.drop.slim{padding:16px 20px}.drop.slim .stack,.drop.slim ul{display:none}.drop.slim h2{font-size:14.5px;font-weight:600;color:#4f6277}
strong.name{font-size:16px;color:#1d2f3f}
.keeping,button.keeping{display:inline-flex;align-items:center;gap:7px;padding:4px 9px;border-radius:7px;font-size:13px;color:#576c81;white-space:nowrap}
.keeping.ok i{color:#2f9e63}.keeping.bad{background:#fff1d9;color:#903c0d}
.clash{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:12px 16px;margin:0;border-radius:12px;font-size:14px}
.clash>i{font-size:19px}.clash>span{flex:1 1 320px}
.drop{display:grid;justify-items:center;gap:6px;padding:clamp(30px,7vh,74px) 20px;border:2px dashed #c3d69a;border-radius:16px;background:#fff;text-align:center;transition:background .15s,border-color .15s}
.drop h2{font-size:22px;color:#213342}
.drop p{margin:0 0 14px;max-width:56ch}
.drop ul{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 26px;margin:26px 0 0;padding:0;list-style:none;font-weight:600;font-size:13px;color:#3c5163}
.drop li{position:relative;padding-left:15px;text-align:left}
.drop li::before{content:"";position:absolute;left:0;top:6px;width:7px;height:7px;border-radius:50%;background:#c5d0c0}
.drop .need::before{background:#8fb00a}
.stack{display:flex;align-items:flex-end;margin-bottom:12px}
.stack i{display:grid;place-items:center;width:52px;height:60px;border-radius:11px;background:#fdeae8;color:#cf3d36;font-size:22px;transform:rotate(-9deg) translate(13px,3px)}
.stack i:nth-child(2){z-index:1;width:62px;height:72px;background:linear-gradient(135deg,#b1d70e,#719808);color:#fff;font-size:28px;transform:none;box-shadow:0 8px 18px rgba(113,152,8,.25)}
.stack i:nth-child(3){background:#e6f0fb;color:#2f7fd1;transform:rotate(9deg) translate(-13px,3px)}
.byhand{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 8px;color:#465970}
.byhand small{flex-basis:100%;text-align:center}
:scope.dragging .drop{border-color:#8fb00a;border-style:solid;background:#f5fae6}
:scope.dragging::after{content:"";position:fixed;inset:0;z-index:5;border:3px solid #9cc10a;pointer-events:none}
@media(prefers-reduced-motion:reduce){.drop{transition:none}}
.nothing{display:grid;justify-items:center;align-content:center;gap:10px;height:100%;margin:0;padding:30px;text-align:center}
.nothing i{font-size:20px;color:#9cb35a}
.workspace{height:clamp(440px,calc(100dvh - 275px),1100px);border:0;background:none}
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
aside,[role=alert]:not(.p-message){padding:11px 12px;margin:12px 0;border-radius:8px;background:#eff6e2;color:#3b5409;font-size:13px}
[role=alert]:not(.p-message){background:#fff1d9;color:#903c0d}
hr{border:none;border-top:1px solid #e1e9dd;margin:17px 0}
label:not([for^=cad-]){display:flex;flex-direction:column;font-size:13px;font-weight:600;margin:11px 0 6px;gap:5px}
label input:not(.p-checkbox-input),label select{width:100%;font-weight:400}
label.inline{display:flex!important;font-size:13px;font-weight:600;flex-direction:row;align-items:center;gap:9px}
label.inline input{width:auto}
summary{cursor:pointer;color:#436808;font-weight:600;margin:10px 0}
.package{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.package small{display:flex;align-items:center;gap:7px}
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
table{width:100%;text-align:left;border-collapse:collapse;font-size:13px;margin:12px 0}
th,td{border-bottom:1px solid #e4ecdb;padding:10px 12px;vertical-align:top}
th{background:#eef4df;color:#37520f}
td button:not(.p-button){font-weight:600;text-align:left;padding:0}
pre{max-width:340px;white-space:pre-wrap;overflow-wrap:anywhere}
footer{justify-content:flex-end;position:sticky;bottom:0;background:white;padding:13px;border-top:1px solid #9cc10a}
@media(max-width:1050px){
  .sources{grid-template-columns:minmax(0,1fr)}.about{border-left:0;border-top:1px solid #e5ecde}
  .workspace{flex-wrap:wrap;gap:13px;height:auto}.workspace .p-splitter-gutter{display:none}.workspace .p-splitterpanel{flex:1 1 42%!important}.workspace .p-splitterpanel:last-child{flex-basis:100%!important}.tree,.catalog{height:470px!important}
}
@media(max-width:680px){
  .workspace .p-splitterpanel{flex-basis:100%!important}.tree,.catalog{height:330px!important}
  .brand{padding:10px}.brand .grow{display:none}.bar{gap:4px}
  :scope{padding:12px 10px 84px}.cad-header{align-items:flex-start;padding:12px}.cad-title p,.cad-nav .p-button-label{display:none}
}
}
</style>
<style scoped>
.situation{background:#fff;border:1px solid #dce5d2;border-radius:13px;box-shadow:0 3px 12px #29412505}
.meter{display:flex;gap:2px;height:6px;margin:13px 16px 0}
.meter i{flex-basis:4px;background:var(--bar);border-radius:3px}
.compare03{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:11px 14px}
.compare03 button:not(.p-button),.compare03 button:not(.p-button):not(:disabled):hover{padding:6px 11px;gap:6px;background:var(--soft,#f1f5ee);color:var(--tone,#4f6277);border-radius:999px;font-weight:600;font-size:13px}
.compare03 button:not(.p-button)[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px currentColor}
.match{display:grid!important;grid-template-columns:minmax(0,1fr) 26px minmax(0,1.25fr) 128px 46px 28px;gap:12px!important;align-items:center}
.columns.match{padding:7px 16px}
.columns.match>:nth-child(5),.match>strong{text-align:right}
.line.match{cursor:default}
.dots{width:28px;height:28px}
.workspace>.catalog{height:100%}
.picked-piece{display:flex;flex-wrap:wrap;align-items:center;gap:13px;min-height:56px;padding:8px 14px;border:1px solid #dce5d2;border-radius:12px;background:#fff}
.picked-piece>div:not(.p-selectbutton,.p-select,.p-iconfield){flex:1 1 200px;min-width:0}
.picked-piece :deep(.p-selectbutton){flex:none;display:flex;padding:3px;border:0;border-radius:9px;background:#eef2ea}
.picked-piece :deep(.p-togglebutton){padding:0;border:0;border-radius:7px;background:none;box-shadow:none}
.picked-piece :deep(.p-togglebutton-content){gap:7px;padding:5px 12px;border-radius:7px;background:none;box-shadow:none;color:#4f6277;font-weight:600;font-size:13px}
.picked-piece :deep(.p-togglebutton-checked .p-togglebutton-content){background:#9cc10a;color:#253000}
.picked-piece b,.picked-piece small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.picked-piece p{margin:0}.picked-piece p i{margin-right:8px;color:#9cb35a}
.how{padding:3px 10px;border-radius:7px;background:#eef1f4;color:#4a5c6d;font-size:12.5px;font-weight:600;white-space:nowrap}
.deciding{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;margin-bottom:6px}
.deciding h3{font-size:19px;color:#1d2f3f;overflow-wrap:anywhere}
.line.match{min-height:46px;padding:7px 16px}
.line.match b,.line.match small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.line.match>i{color:var(--bar);font-size:16px}
.line.match>strong{font-variant-numeric:tabular-nums}
.line.inside>span:first-child b{font-weight:400}
.struck{text-decoration:line-through;color:#617081}
.empty{color:#617081;font-size:13px}
.finder{width:min(230px,100%)}
.by-supply{width:158px}
.count{margin-left:auto;padding-left:14px;color:#617081}
em.how{font-style:normal}
.m-MAKE{background:#e4f0cc;color:#3f5c00}.m-BUY{background:#e0edfb;color:#1f5c9c}.m-SUBCONTRACT{background:#e0f3f1;color:#146b64}.m-PHANTOM{background:#f0eafa;color:#6a3fab}.m-UNKNOWN{background:none;padding-left:0;color:#617081;font-weight:400}
@media(max-width:680px){.match{grid-template-columns:minmax(0,1fr) 26px minmax(0,1fr) 34px 28px;gap:8px!important}.supply,.columns.match>:nth-child(4){display:none}}
.inspector header h3{margin:0;overflow-wrap:anywhere}
</style>
