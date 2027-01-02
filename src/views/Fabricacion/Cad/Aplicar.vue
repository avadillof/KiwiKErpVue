<script setup>
import {computed,nextTick,ref,watch,onMounted,onBeforeUnmount} from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import Tabs from 'primevue/tabs'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import {applyCad,applyControls,cadHistory,cadProblem,previewCad} from './consulta'
import axios from 'axios'
import {backendUrl} from '@/services/backendUrl'
import {createUuid} from '@/libs/createUuid'
import Lista from './Lista.vue'
import Naturaleza from './Naturaleza.vue'
import {MODO} from './aspecto.mjs'
/** Qué pasaría en KiwiKERP. Lo calcula el Back; aquí solo se enseña, se decide sobre las listas que ya existen y se confirma. */
const props=defineProps(['session','payload','options','kind','canDownload'])
const emit=defineEmits(['adopt','go','applied','download','update:kind'])
const review=ref(null),problem=ref(''),loading=ref(false),tab=ref('articles'),open=ref(new Set()),past=ref([]),detail=ref(false)
const confirming=ref(false),agreed=ref(false),saving=ref(false),done=ref(null),refused=ref('')
let request=null,timer=null,key=''
const sent=computed(()=>JSON.stringify(props.payload))
async function check(){
  clearTimeout(timer)
  request?.abort()
  const mine=request=new AbortController()
  loading.value=true
  try{
    const r=await previewCad(JSON.parse(sent.value),mine.signal)
    if(mine!==request)return
    review.value=r
    problem.value=''
      }catch(e){
    if(mine!==request||mine.signal.aborted)return
    review.value=null
    problem.value=cadProblem(e).message
  }finally{if(mine===request)loading.value=false}
}
watch(sent,()=>{clearTimeout(timer);loading.value=true;timer=setTimeout(check,450)})
async function history(){try{past.value=await cadHistory(props.session.ref)}catch{past.value=[]}}
onMounted(()=>{check();history()})
onBeforeUnmount(()=>{clearTimeout(timer);request?.abort()})
const c=computed(()=>review.value?.counts||{})
/** Lo que se va a crear, sin los ceros. */
const plural=(n,one,many)=>n===1?one:many
const gains=computed(()=>[
  {n:c.value.create,text:plural(c.value.create,'artículo nuevo','artículos nuevos'),icon:'pi pi-tag',tab:'articles'},
  {n:c.value.lists,text:plural(c.value.lists,'lista de materiales','listas de materiales'),icon:'pi pi-list',tab:'lists'},
  {n:c.value.routes,text:plural(c.value.routes,'ruta de fabricación','rutas de fabricación'),icon:'pi pi-cog',tab:'routes'},
  {n:c.value.certificates,text:plural(c.value.certificates,'certificado exigido','certificados exigidos'),icon:'pi pi-verified',tab:'articles'}
].filter(x=>x.n))
const untouched=computed(()=>[c.value.reuse&&c.value.reuse+plural(c.value.reuse,' artículo que ya existe se reutiliza',' artículos que ya existen se reutilizan')+' sin tocar su ficha.',c.value.excluded&&c.value.excluded+plural(c.value.excluded,' excluido.',' excluidos.')].filter(Boolean).join(' '))
/** Conjuntos que ya tienen una lista distinta: si se conserva o se revisa solo se decide aquí. */
const existing=computed(()=>(review.value?.lists||[]).filter(l=>l.compared||l.status==='KEEP'||l.status==='DECIDE'))
const others=computed(()=>(review.value?.lists||[]).filter(l=>!existing.value.includes(l)))
/** Los bloqueos juntos por motivo: cuarenta piezas sin decidir son un problema, no cuarenta. */
const blocks=computed(()=>{
  const out=new Map()
  const add=(text,piece)=>{if(!out.has(text))out.set(text,[]);if(piece)out.get(text).push(piece)}
  for(const e of review.value?.errors||[])add(e)
  for(const a of review.value?.articles||[])for(const e of a.errors)add(e,{id:a.id,label:a.action==='PENDING'?a.name:a.code||a.name,to:1,found:!node(a.id)&&/^Ya existe/.test(e)?a.candidates?.find(c=>!c.deleted&&e.includes(c.code)):null,unit:a.unit})
  // La que ya existe y no coincide se decide más abajo: no hace falta decirlo dos veces.
  for(const l of review.value?.lists||[])if(l.status!=='DECIDE')for(const e of l.errors)add(e,{id:l.id,label:'Lista de '+l.code,list:true})
  for(const r of review.value?.routes||[])for(const e of r.errors)add(e,{id:r.id,label:'Ruta de '+r.code,to:2,raw:/materia prima/.test(e)})
  return [...out].map(([text,pieces])=>({text,pieces})).sort((a,b)=>b.pieces.length-a.pieces.length)
})
const ACTION={REUSE:['Se reutiliza','info'],CREATE:['Nuevo','success'],PENDING:['Sin decidir','warn']}
const ordered=computed(()=>[...(review.value?.articles||[])].sort((a,b)=>'CREATE PENDING REUSE'.indexOf(a.action)-'CREATE PENDING REUSE'.indexOf(b.action)))
const node=id=>props.session.nodes.get(id)
/** Crear el borrador pide menos que fabricar. Lo que falta para lo segundo lo dice el Back, con las reglas con las que se confirma una orden. */
const made=computed(()=>(review.value?.articles||[]).filter(a=>a.manufacture))
const bad=computed(()=>new Set((review.value?.routes||[]).filter(r=>r.errors.length).map(r=>r.id)))
/** Lo que no se crearía ni está ya en KiwiKERP. Lo cuenta el Back, que tampoco deja crear el resto sin decirlo. */
const left=computed(()=>review.value?.left||[])
const outside=computed(()=>{
  const by=new Map()
  for(const l of left.value){
    if(!by.has(l.id))by.set(l.id,{id:l.id,label:l.code,what:[],why:[],jump:/lista/.test(l.what)?{key:'raw'}:{key:'route'}})
    const r=node(l.id)?.ruta,x=by.get(l.id)
    x.what.push(l.what)
    x.why.push(l.what==='la ruta'?r?.operations.length?'Su ruta está sin aprobar: se queda en el expediente.':'No tiene ruta definida.':l.why)
  }
  return [...by.values()]
})
const both=x=>x.what.join(' ni ')
/** Con qué palabras se acepta. Con muchas piezas, el recuento: la lista ya está encima. */
const waived=computed(()=>outside.value.length>3?outside.value.length+' piezas sin ruta o sin lista':outside.value.map(x=>x.what.join(' y ')+' de '+x.label).join(', '))
const partial=computed(()=>left.value.length>0)
const later=computed(()=>made.value.map(a=>({...a,manufacture:{...a.manufacture,pending:a.manufacture.pending.filter(t=>!(a.manufacture.left||[]).some(l=>l.why===t))}})).filter(a=>a.manufacture.pending.length&&!bad.value.has(a.id)).map(a=>{
  const r=node(a.id)?.ruta
  const homeless=a.manufacture.isNew?r?.operations.find(o=>!o.centerId):null
  return {id:a.id,jump:homeless?{key:'center',op:homeless.key}:{key:'route'},label:a.action==='PENDING'?a.name:a.code||a.name,why:a.manufacture.pending}
}))
/** En qué operación se gasta cada material de una ruta. Sin indicarlo, el motor lo entrega en la primera. */
function spending(id){
  const named=x=>{const a=review.value.articles.find(y=>y.id===x);return a?.code||a?.name||x}
  const all=(props.payload.articles.find(a=>a.id===id)?.route?.operations||[]).filter(o=>o.materials.length).map(o=>'Operación '+o.sequence+': '+o.materials.map(named).join(', '))
  return all.length?all:props.payload.lines.some(l=>l.parent===id)?['Todo en la primera operación']:['Nada']
}
const excused=computed(()=>made.value.filter(a=>a.manufacture.noMaterial))
/** Motivos desplegados enteros. */
const full=ref(new Set())
const natures=ref(false)
const applying=ref(0),outcome=ref(null)
async function controls(p){
  applying.value=p.id;outcome.value=null
  try{outcome.value={id:p.id,...await applyControls(p.id)}}catch(e){outcome.value={id:p.id,error:cadProblem(e).message}}finally{applying.value=0}
}
/** Otro ha creado entretanto el mismo producto: se pasa a usar el suyo en todas las piezas. Lo decide la persona. */
const adopting=ref(''),snag=ref('')
async function adopt(p){
  adopting.value=p.id;snag.value=''
  try{
    const {data}=await axios.get(backendUrl('/WebGetSalesQuoteProduct/'+p.found.id),{params:{mode:'material'}})
    if(p.unit&&data.uomDescription!==p.unit)snag.value=data.code+' se cuenta en '+data.uomDescription+' y la propuesta está en '+p.unit+'. Ábrelo en la pieza, elígelo allí y corrige las cantidades.'
    else emit('adopt',p.id,{id:data.pkid,code:data.code,description:data.description,unit:data.uomDescription})
  }catch(e){snag.value=e.response?.status===404?p.found.code+' existe, pero no sirve como materia prima: tiene que estar activo, llevar almacén y poder comprarse.':'No se ha podido leer '+p.found.code+'. Vuelve a intentarlo.'}
  finally{adopting.value=''}
}
function toggle(id){open.value.has(id)?open.value.delete(id):open.value.add(id)}
function visit(p){
  if(p.list){
    open.value.add(p.id)
    if(!existing.value.some(l=>l.id===p.id)){tab.value='lists';detail.value=true}
    void nextTick(()=>document.getElementById('cad-list-'+p.id)?.scrollIntoView({block:'center'}))
  }
  else if(!node(p.id)){
    // La materia prima añadida se corrige en la pieza que la gasta.
    const owner=props.payload.lines.find(l=>l.component===p.id)?.parent
    if(owner)emit('go',{id:owner,step:2,jump:{key:'raw'}})
  }else emit('go',{id:p.id,step:p.to,...(p.raw?{jump:{key:'raw'}}:{})})
}
const storable=computed(()=>(props.options?.productCategories||[]).filter(x=>x.storable))
const types=computed(()=>(props.options?.categoryTypes||[]).filter(t=>t.parentId===props.kind.category))
const ready=computed(()=>review.value&&!loading.value&&!review.value.blocked&&!review.value.nothingToCreate&&!review.value.missingPermission)
const why=computed(()=>!review.value||loading.value?'':review.value.blocked?'Antes hay que resolver lo de arriba.':review.value.nothingToCreate?'':review.value.missingPermission||'')
const STATE=computed(()=>partial.value?{severity:'warn',icon:'pi pi-exclamation-triangle',value:'Creación parcial'}:later.value.length?{severity:'info',icon:'pi pi-wrench',value:'Se crea todo, falta para fabricar'}:{severity:'success',icon:'pi pi-check',value:'Expediente completo'})
const accepted=ref(false)
function ask(){key=createUuid();agreed.value=false;accepted.value=false;refused.value='';confirming.value=true}
async function apply(){
  saving.value=true
  refused.value=''
  try{
    const r=await applyCad({...JSON.parse(sent.value),partial:partial.value&&accepted.value},review.value.fingerprint,key,props.session.remote?.id)
    confirming.value=false
    done.value=r
    history()
    emit('applied',r)
  }catch(e){
    const p=cadProblem(e)
    if(p.review){review.value={...review.value,...p.review};confirming.value=false;problem.value=p.message}
    // Sin respuesta no se sabe si llegó: la misma clave permite reintentar sin duplicar.
    else refused.value=p.message
  }finally{saving.value=false}
}
const day=v=>new Date(v).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'})
</script>
<template>
  <article class="apply">
    <header><i class="pi pi-check-square"></i><div><h3>Crear en KiwiKERP</h3></div>
      <small v-if="loading" role="status">Comprobando…</small>
      <Button icon="pi pi-refresh" label="Comprobar de nuevo" size="small" text severity="secondary" :loading="loading" @click="check"/></header>

    <div v-if="done" class="result" role="status">
      <i class="pi pi-check-circle"></i>
      <div><h3>{{done.repeated?'Ya estaba creado':done.left?.length?'Creado solo una parte, en borrador':'Creado en borrador'}}</h3><p>{{done.articles.length}} {{done.articles.length===1?'artículo':'artículos'}}, {{done.boms.length}} {{done.boms.length===1?'lista':'listas'}} de materiales y {{(done.routes||[]).length}} {{(done.routes||[]).length===1?'ruta':'rutas'}}. Propuesta {{done.proposalId}}. Publica las listas desde la ficha de cada artículo y las rutas desde Procesos de fabricación.</p>
        <p v-if="done.left?.length"><b>Quedó fuera:</b> {{done.left.map(l=>l.what+' de '+l.code).join(', ')}}.</p>
        <p v-if="done.boms.length" class="codes"><Tag v-for="b in done.boms" :key="b.id" severity="success" :value="b.code+', lista '+b.revision"/></p></div>
      <Button icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Cerrar aviso" @click="done=null"/>
    </div>
    <Message v-if="problem" severity="error" class="note">{{problem}}</Message>

    <div v-if="!review&&loading" class="waiting"><Skeleton v-for="i in 4" :key="i" height="46px"/></div>
    <template v-if="review">
      <section class="gain">
        <p v-if="!gains.length" class="no-gain">{{review.nothingToCreate&&!review.blocked?partial?'Lo aprobado ya está en KiwiKERP, pero el expediente no está completo.':'No queda nada por crear: lo decidido ya está en KiwiKERP.':'Con lo decidido hasta ahora no se crearía nada.'}}</p>
        <template v-else><h4>{{review.blocked?'Se crearía en borrador':partial?'Se crearía solo esta parte, en borrador':'Se creará en borrador'}}<Tag v-if="!review.blocked" v-bind="STATE"/></h4><div class="chips"><button v-for="x in gains" :key="x.icon" type="button" title="Ver cuáles" @click="tab=x.tab;detail=true"><i :class="x.icon"></i><b>{{x.n}}</b>{{x.text}}</button></div></template>
        <small v-if="c.create&&!partial">Se crea todo junto o no se crea nada.</small>
        <small v-if="untouched">{{untouched}}</small>
      </section>

      <section v-if="blocks.length" class="stop">
        <h4><i class="pi pi-exclamation-triangle"></i>{{blocks.length===1?'Antes hay que resolver una cosa':'Antes hay que resolver '+blocks.length+' cosas'}}</h4>
        <ul><li v-for="b in blocks" :key="b.text"><span>{{b.text}}</span><Button v-if="b.text==='Naturaleza de fabricación: sin elegir.'" label="Revisar las sugerencias" icon="pi pi-list-check" size="small" severity="warn" @click="natures=true"/>
          <div class="pieces"><Button v-for="x in (full.has(b.text)?b.pieces:b.pieces.slice(0,6))" :key="x.id+x.label" :label="x.label" icon="pi pi-arrow-right" iconPos="right" size="small" outlined severity="secondary" :title="'Ir a '+x.label" @click="visit(x)"/><template v-for="x in b.pieces.filter(x=>x.found)" :key="'u'+x.id"><Button :label="'Usar '+x.found.code+' de KiwiKERP'" :title="x.found.name" icon="pi pi-link" size="small" severity="warn" :loading="adopting===x.id" @click="adopt(x)"/></template><Button v-if="b.pieces.length>6&&!full.has(b.text)" :label="'Y '+(b.pieces.length-6)+' más'" size="small" text severity="secondary" @click="full.add(b.text)"/></div></li></ul>
        <Message v-if="snag" severity="warn" size="small">{{snag}}</Message>
      </section>

      <section v-if="existing.length" class="keep">
        <h4><i class="pi pi-list"></i>{{existing.length===1?'Un conjunto ya tiene lista de materiales':existing.length+' conjuntos ya tienen lista de materiales'}}{{existing.some(l=>l.status==='DECIDE')?': decide si se conserva':''}}</h4>
        <Lista v-for="l in existing" :id="'cad-list-'+l.id" :key="l.id" :list="l" :node="node(l.id)" :open="open.has(l.id)" @toggle="toggle(l.id)"/>
      </section>

      <section v-if="outside.length" class="stop out">
        <h4><i class="pi pi-exclamation-triangle"></i>{{review.nothingToCreate?'Todavía falta por crear':outside.length===1?'Una pieza queda fuera':outside.length+' piezas quedan fuera'}}</h4>
        <ul><li v-for="x in outside" :key="x.id"><span><b>{{x.label}}</b>: no se crea {{both(x)}}.<small>{{x.why.join(' ')}}</small></span><Button label="Completar" icon="pi pi-arrow-right" iconPos="right" size="small" outlined severity="secondary" :aria-label="'Completar '+x.label" @click="emit('go',{id:x.id,step:2,jump:x.jump})"/></li></ul>
        <p>{{left.some(l=>l.what!=='la ruta nueva')?'Sin eso no se podrá fabricar el conjunto. ':''}}Lo que falte se queda en este expediente y se puede crear más adelante.</p>
      </section>

      <section v-if="made.length&&(later.length||!partial)&&!(blocks.length&&!later.length)" class="make" :class="{fine:!later.length}">
        <h4><i :class="later.length?'pi pi-wrench':'pi pi-check-circle'"></i>{{later.length?'Para poder fabricar todavía falta':'Listo para fabricar cuando se publique'}}</h4>
        <ul v-if="later.length"><li v-for="x in later" :key="x.id"><Button :label="x.label" icon="pi pi-arrow-right" iconPos="right" size="small" outlined severity="secondary" :title="'Ir a '+x.label" @click="emit('go',{id:x.id,step:2,jump:x.jump})"/><span><template v-for="t in x.why" :key="t">{{t}}<br></template></span></li></ul>
        <p>{{later.length?'No impide crear los borradores. Se puede corregir ahora o después, pero sin eso la ruta no se puede publicar.':'Cada pieza tiene su material, su ruta y sus centros.'}} {{made.some(a=>a.manufacture.publish)?'Las listas y las rutas en borrador hay que publicarlas.':''}}</p>
        <p v-for="a in excused" :key="a.id"><b>{{a.code||a.name}}</b> no gasta material: {{a.manufacture.noMaterial}}</p>
      </section>


      <details class="more" :open="detail" @toggle="e=>detail=e.target.open">
        <summary>Ver el detalle</summary>
        <Tabs v-model:value="tab"><TabList><Tab value="articles">Artículos</Tab><Tab value="lists">Listas de materiales</Tab><Tab value="routes">Rutas</Tab></TabList></Tabs>
        <div class="body">
        <template v-if="tab==='articles'">
          <div v-if="c.create" class="kind">
            <span>Los nuevos se crean como</span>
            <Select :modelValue="kind.category" :options="storable" optionLabel="label" optionValue="id" placeholder="Tipo logístico" aria-label="Tipo logístico" size="small" @update:modelValue="v=>emit('update:kind',{category:v,type:null})"/>
            <Select :modelValue="kind.type" :options="types" optionLabel="label" optionValue="id" placeholder="Tipo comercial" aria-label="Tipo comercial" size="small" @update:modelValue="v=>emit('update:kind',{...kind,type:v})"/>
            <small>Precios, impuestos y proveedor se completan después en su ficha.</small>
          </div>
          <table><thead><tr><th>Artículo</th><th>Descripción</th><th>Suministro</th><th>Qué pasa</th></tr></thead>
            <tbody>
              <tr v-for="a in ordered" :key="a.id"><td><button @click="emit('go',{id:a.id,step:1})">{{a.code||a.name}}</button></td><td>{{a.description||'—'}}<small v-for="t in a.notes" :key="t" class="aside"><i class="pi pi-info-circle"></i>{{t}}</small></td><td>{{MODO[a.mode]}}</td>
                <td><Tag :value="ACTION[a.action][0]" :severity="a.errors.length?'danger':ACTION[a.action][1]"/></td></tr>
              <tr v-for="a in review.excluded" :key="a.id"><td><button @click="emit('go',{id:a.id,step:1})">{{a.name}}</button></td><td>{{a.reason||'—'}}</td><td>—</td><td><Tag value="Excluido" severity="secondary"/></td></tr>
            </tbody></table>
        </template>

        <template v-else-if="tab==='lists'">
          <p v-if="!others.length" class="clear">{{existing.length?'No hay más listas que las de arriba.':'Ningún conjunto lleva lista todavía.'}}</p>
          <Lista v-for="l in others" :id="'cad-list-'+l.id" :key="l.id" :list="l" :node="node(l.id)" :open="open.has(l.id)" @toggle="toggle(l.id)"/>
        </template>

        <template v-else>
          <p v-if="!review.routes?.length" class="clear">Ninguna ruta aprobada pendiente de crear.</p>
          <table v-else><thead><tr><th>Artículo</th><th>Ruta</th><th class="num">Operaciones</th><th>Qué gasta</th><th>Cómo se hizo</th><th></th></tr></thead>
            <tbody><tr v-for="r in review.routes" :key="r.id"><td><button @click="emit('go',{id:r.id,step:2})">{{r.code}}</button></td><td><b>{{r.process}}</b><small>{{r.description}}</small><small v-for="t in r.notes" :key="t" class="aside"><i class="pi pi-info-circle"></i>{{t}}</small></td><td class="num">{{r.operations}}</td><td><small v-for="t in spending(r.id)" :key="t">{{t}}</small></td><td>{{r.source==='IA'?'Con IA, revisada':'A mano'}}</td><td><Tag :value="r.errors.length?'Con bloqueos':'Nueva en borrador'" :severity="r.errors.length?'danger':'success'"/></td></tr></tbody></table>
        </template>
        </div>
      </details>

      <details v-if="past.length" class="more" :open="review.nothingToCreate">
        <summary>Creado antes con este diseño<small>{{past.length}}</small></summary>
        <div class="body">
          <table><thead><tr><th>Propuesta</th><th>Fecha</th><th>Quién</th><th>Archivo</th><th class="num">Artículos</th><th class="num">Listas</th><th class="num">Rutas</th><th></th></tr></thead>
            <tbody><tr v-for="p in past" :key="p.id"><td>{{p.id}}</td><td>{{day(p.createdAt)}}</td><td>{{p.createdBy}}</td><td>{{p.sourceName||'—'}}</td><td class="num">{{p.articles}}</td><td class="num">{{p.boms}}</td><td class="num">{{p.routes}}</td><td><Button v-if="p.routes" label="Aplicar controles" title="Lleva a Calidad los controles aprobados con sus rutas, cuando ya están publicadas" icon="pi pi-verified" size="small" text :loading="applying===p.id" @click="controls(p)"/></td></tr></tbody></table>
          <Message v-if="outcome" :severity="outcome.error?'error':outcome.waiting.length?'warn':'success'" class="outcome">
            <template v-if="outcome.error">{{outcome.error}}</template>
            <template v-else>{{outcome.applied.length||outcome.already.length||outcome.waiting.length?'':'Esas rutas no llevan controles del catálogo de Calidad. '}}<span v-if="outcome.applied.length">Aplicados: {{outcome.applied.join(', ')}}. </span><span v-if="outcome.already.length">Ya estaban: {{outcome.already.join(', ')}}. </span><span v-for="w in outcome.waiting" :key="w.control">{{w.control}}: {{w.why}} </span></template></Message>
        </div>
      </details>
      <div class="end">
        <Button label="Descargar copia" icon="pi pi-download" text severity="secondary" size="small" @click="emit('download')"/>
        <span class="grow"></span>
        <small>{{why}}</small>
        <template v-if="partial&&!review.blocked"><Button v-if="!review.nothingToCreate" label="Crear solo una parte" icon="pi pi-exclamation-triangle" outlined severity="warn" :disabled="!ready" @click="ask"/><Button :label="'Completar '+outside[0].label" icon="pi pi-arrow-right" iconPos="right" @click="emit('go',{id:outside[0].id,step:2,jump:outside[0].jump})"/></template>
        <Button v-else label="Crear borradores en KiwiKERP" icon="pi pi-check" :disabled="!ready" @click="ask"/>
      </div>
    </template>
  </article>

  <Naturaleza v-model:visible="natures" :session="session"/>
  <Dialog appendTo="self" v-model:visible="confirming" modal class="kiwik-dialog" :header="partial?'Crear solo una parte':'Crear borradores en KiwiKERP'" :closable="!saving" :draggable="false" :style="{width:'560px',maxWidth:'95vw'}">
    <ul class="sum">
      <li><b>{{c.create}}</b>{{c.create===1?'artículo nuevo':'artículos nuevos'}}</li>
      <li><b>{{c.lists}}</b>{{c.lists===1?'lista de materiales':'listas de materiales'}} en borrador, con {{c.lines}} {{c.lines===1?'línea':'líneas'}}</li>
      <li><b>{{c.reuse}}</b>{{c.reuse===1?'artículo existente':'artículos existentes'}}, sin tocar su ficha</li>
      <li v-if="c.routes"><b>{{c.routes}}</b>{{c.routes===1?'ruta aprobada':'rutas aprobadas'}}, en borrador y asignadas a su artículo</li>
      <li v-if="c.certificates"><b>{{c.certificates}}</b>{{c.certificates===1?'certificado exigido':'certificados exigidos'}} en Calidad</li>
    </ul>
    <Message v-if="partial" severity="warn" icon="pi pi-exclamation-triangle" class="rest"><b>Queda fuera</b><ul><li v-for="x in outside" :key="x.id">{{x.label}}: {{x.what.join(' y ')}}</li></ul></Message>
    <p>{{partial?'De lo que se crea, se guarda todo o nada.':'Se guarda todo o nada.'}} No se publica ninguna lista ni ruta, ni se crean órdenes, pedidos o movimientos.</p>
    <label class="inline"><Checkbox v-model="agreed" binary :disabled="saving"/>Ingeniería ha revisado esta propuesta</label>
    <label v-if="partial" class="inline"><Checkbox v-model="accepted" binary :disabled="saving"/>Acepto crear solo una parte, sin {{waived}}</label>
    <Message v-if="refused" severity="error">{{refused}}</Message>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" label="Cancelar" :disabled="saving" @click="confirming=false"/>
      <Button :label="partial?'Crear solo una parte':'Crear borradores'" icon="pi pi-check" :severity="partial?'warn':undefined" :loading="saving" :disabled="!agreed||partial&&!accepted" @click="apply"/>
    </div></div></template>
  </Dialog>
</template>
<style scoped>
.apply{overflow:visible}
header h3{margin:0}
.note,.waiting{margin:14px 16px}
.waiting{display:grid;gap:9px}
.result{display:flex;align-items:flex-start;gap:13px;margin:14px 16px 0;padding:14px 16px;border-radius:11px;background:#e5f4ea}
.result>i{margin-top:2px;font-size:21px;color:#2f9e63}
.result>div{flex:1}.result p{margin:4px 0 0}
.codes{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px!important}
.gain,.stop,.keep{padding:15px 18px}
.gain{display:grid;gap:10px}.gain h4,.stop h4,.keep h4{display:flex;align-items:center;gap:9px;margin:0;font-size:14.5px;color:#1d3324}
.chips{display:flex;flex-wrap:wrap;gap:10px}
.chips button,.chips button:hover{display:inline-flex;align-items:center;gap:9px;padding:10px 16px 10px 12px;border:1px solid #d5e5ac;border-radius:11px;background:#f4f9e6;color:#33475b;font-size:13.5px;font-weight:500}.chips button:hover{background:#eaf3d2}
.chips i{color:#719400;font-size:15px}.chips b{font-size:20px;line-height:1.2;color:#1d3324;font-variant-numeric:tabular-nums}.no-gain{margin:0;font-weight:600;color:#1d3324}
.stop{margin:0 16px 14px;border:1px solid #f3dcb4;border-radius:12px;background:#fffaf1}.stop h4 i{color:#d97a00}
.stop ul{margin:8px 0 0;padding:0;list-style:none}.stop li{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:10px 0;border-top:1px solid #f5e8d0}.stop li:last-child{padding-bottom:0}.stop li>span{flex:1 1 320px;color:#4f3a12}
.pieces{display:flex;flex-wrap:wrap;gap:6px;max-height:230px;overflow:auto}.pieces :deep(.p-button){background:#fff}
.out li small{display:block;margin-top:2px}.out p{margin:9px 0 0;color:#6b5a2a}.rest{margin-bottom:12px}.rest :deep(.p-message-text){color:#6b4a00}.rest ul{margin:4px 0 0;padding-left:18px}label.inline+label.inline{margin-top:8px}
.keep{padding-top:0}.keep h4{margin-bottom:10px}.keep h4 i{color:#719400}
.make{margin:0 16px 14px;padding:13px 16px;border:1px solid #cfe0f3;border-radius:12px;background:#f6fafe}.make h4{display:flex;align-items:center;gap:9px;margin:0;font-size:14.5px;color:#1d3324}.make h4 i{color:#1f5c9c}.make p{margin:8px 0 0;color:#576c81}.make.fine{border-color:#cfe8d8;background:#f4fbf6}.make.fine h4 i{color:#2f9e63}
.make ul{margin:8px 0 0;padding:0;list-style:none}.make li{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 14px;padding:9px 0;border-top:1px solid #dfeaf6}.make li>span{flex:1 1 300px;padding-top:5px;color:#33475b}.make li :deep(.p-button){background:#fff}
.more{border-top:1px solid #e8eee2}.more>summary{display:flex;align-items:center;gap:9px;margin:0;padding:13px 18px;color:#33475b;font-weight:600;cursor:pointer}.more>summary::before{content:"\e901";font-family:primeicons;font-size:12px;color:#719400}.more[open]>summary::before{content:"\e902"}.more>summary small{padding:1px 9px;border-radius:999px;background:#eef2ea}
.more :deep(.p-tablist-tab-list){padding:0 14px}
.body{padding:14px 16px 18px}
.body table{margin:0}
.num{text-align:right;font-variant-numeric:tabular-nums}
.clear{display:flex;align-items:center;gap:8px;margin:6px 2px}.clear i{color:#2f9e63}
.aside{display:flex;gap:7px;margin:6px 0 0;font-size:12.5px;color:#576c81}.aside i{margin-top:2px;font-size:12px;color:#719400}
.outcome{margin-top:12px}
.kind{display:flex;flex-wrap:wrap;align-items:center;gap:8px 11px;margin-bottom:12px;padding:10px 13px;border-radius:10px;background:#fbfcf8;border:1px solid #e1e9d8}
.end{position:sticky;bottom:61px;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:11px;padding:11px 16px;border-top:1px solid #9cc10a;border-radius:0 0 13px 13px;background:#fff}
.sum{list-style:none;margin:0 0 12px;padding:0}
.sum li{display:flex;align-items:baseline;gap:10px;padding:5px 0}
.sum b{min-width:34px;font-size:19px;text-align:right;color:#274632;font-variant-numeric:tabular-nums}
</style>
