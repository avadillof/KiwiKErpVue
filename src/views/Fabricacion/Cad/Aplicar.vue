<script setup>
import {computed,ref,watch,onMounted,onBeforeUnmount} from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import {applyCad,applyControls,cadHistory,cadProblem,previewCad} from './consulta'
import {createUuid} from '@/libs/createUuid'
import {MODO} from './aspecto.mjs'
/** Qué pasaría en KiwiKERP. Lo calcula el Back; aquí solo se enseña, se decide sobre las listas que ya existen y se confirma. */
const props=defineProps(['session','payload','options','kind','canDownload'])
const emit=defineEmits(['go','applied','download','update:kind'])
const review=ref(null),problem=ref(''),loading=ref(false),tab=ref('lists'),open=ref(new Set()),past=ref([]),detail=ref(false)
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
    if(!detail.value){tab.value=r.blocked?'blocks':'lists';detail.value=true}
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
const counters=computed(()=>[
  {label:'Se reutilizan',value:c.value.reuse,tab:'articles',tone:'exact'},{label:'Artículos nuevos',value:c.value.create,tab:'articles',tone:'fresh'},
  {label:'Listas nuevas',value:c.value.lists,tab:'lists',tone:'ok'},{label:'Rutas nuevas',value:c.value.routes,tab:'routes',tone:'ok'},
  {label:'Excluidos',value:c.value.excluded,tab:'articles',tone:'none'},{label:'Bloqueos',value:c.value.blocks,tab:'blocks',tone:c.value.blocks?'bad':'ok'}
])
/** Los bloqueos juntos por motivo: cuarenta piezas sin decidir son un problema, no cuarenta. */
const blocks=computed(()=>{
  const out=new Map()
  const add=(text,piece)=>{if(!out.has(text))out.set(text,[]);if(piece)out.get(text).push(piece)}
  for(const e of review.value?.errors||[])add(e)
  for(const a of review.value?.articles||[])for(const e of a.errors)add(e,{id:a.id,label:a.action==='PENDING'?a.name:a.code||a.name,to:1})
  for(const l of review.value?.lists||[])for(const e of l.errors)add(e,{id:l.id,label:'Lista de '+l.code,list:true})
  for(const r of review.value?.routes||[])for(const e of r.errors)add(e,{id:r.id,label:'Ruta de '+r.code,to:2})
  return [...out].map(([text,pieces])=>({text,pieces})).sort((a,b)=>b.pieces.length-a.pieces.length)
})
const ACTION={REUSE:['Se reutiliza','info'],CREATE:['Nuevo','success'],PENDING:['Sin decidir','warn']}
const LIST={CREATE:['Nueva en borrador','success'],SAME:['Ya está igual','secondary'],KEEP:['Se conserva','secondary'],DECIDE:['Decide','warn'],WAITING:['Faltan artículos','secondary']}
const STATUS={ACTIVE:'vigente',DRAFT:'borrador'}
const ordered=computed(()=>[...(review.value?.articles||[])].sort((a,b)=>'CREATE PENDING REUSE'.indexOf(a.action)-'CREATE PENDING REUSE'.indexOf(b.action)))
const node=id=>props.session.nodes.get(id)
/** Fabricados cuya ruta sigue en el expediente, sin aprobar: no se crean y conviene saberlo. */
const unready=computed(()=>(review.value?.articles||[]).filter(a=>a.mode==='MAKE'&&node(a.id)&&!node(a.id).ruta?.approved&&!node(a.id).ruta?.applied))
const applying=ref(0),outcome=ref(null)
async function controls(p){
  applying.value=p.id;outcome.value=null
  try{outcome.value={id:p.id,...await applyControls(p.id)}}catch(e){outcome.value={id:p.id,error:cadProblem(e).message}}finally{applying.value=0}
}
const choices=l=>[{label:'Conservar la '+(l.compared||l.revision),value:'KEEP'},{label:'Revisión nueva en borrador',value:'NEW'}]
function toggle(id){open.value.has(id)?open.value.delete(id):open.value.add(id)}
function visit(p){
  if(p.list){tab.value='lists';open.value.add(p.id)}
  else if(!node(p.id)){
    // La materia prima añadida se corrige en la pieza que la gasta.
    const owner=props.payload.lines.find(l=>l.component===p.id)?.parent
    if(owner)emit('go',{id:owner,step:2})
  }else emit('go',{id:p.id,step:p.to})
}
const storable=computed(()=>(props.options?.productCategories||[]).filter(x=>x.storable))
const types=computed(()=>(props.options?.categoryTypes||[]).filter(t=>t.parentId===props.kind.category))
const ready=computed(()=>review.value&&!loading.value&&!review.value.blocked&&!review.value.nothingToCreate&&!review.value.missingPermission)
const why=computed(()=>!review.value||loading.value?'':review.value.blocked?'Quedan bloqueos por resolver.':review.value.nothingToCreate?'No hay nada que crear: todo está ya en KiwiKERP.':review.value.missingPermission||'')
function ask(){key=createUuid();agreed.value=false;refused.value='';confirming.value=true}
async function apply(){
  saving.value=true
  refused.value=''
  try{
    const r=await applyCad(JSON.parse(sent.value),review.value.fingerprint,key,props.session.remote?.id)
    confirming.value=false
    done.value=r
    history()
    emit('applied',r)
  }catch(e){
    const p=cadProblem(e)
    if(p.review){review.value={...review.value,...p.review};confirming.value=false;problem.value=p.message;tab.value=p.review.blocked?'blocks':'lists'}
    // Sin respuesta no se sabe si llegó: la misma clave permite reintentar sin duplicar.
    else refused.value=p.message
  }finally{saving.value=false}
}
const day=v=>new Date(v).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'})
</script>
<template>
  <article class="apply">
    <header><i class="pi pi-check-square"></i><div><h3>Qué cambiaría en KiwiKERP</h3></div>
      <small v-if="loading" role="status">Comprobando…</small>
      <Button icon="pi pi-refresh" label="Comprobar de nuevo" size="small" text severity="secondary" :loading="loading" @click="check"/></header>

    <div v-if="done" class="result" role="status">
      <i class="pi pi-check-circle"></i>
      <div><h3>{{done.repeated?'Ya estaba creado':'Creado en borrador'}}</h3><p>{{done.articles.length}} {{done.articles.length===1?'artículo':'artículos'}}, {{done.boms.length}} {{done.boms.length===1?'lista':'listas'}} de materiales y {{(done.routes||[]).length}} {{(done.routes||[]).length===1?'ruta':'rutas'}}. Propuesta {{done.proposalId}}. Publica las listas desde la ficha de cada artículo y las rutas desde Procesos de fabricación.</p>
        <p v-if="done.boms.length" class="codes"><Tag v-for="b in done.boms" :key="b.id" severity="success" :value="b.code+', lista '+b.revision"/></p></div>
      <Button icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Cerrar aviso" @click="done=null"/>
    </div>
    <Message v-if="problem" severity="error" class="note">{{problem}}</Message>

    <div v-if="!review&&loading" class="waiting"><Skeleton v-for="i in 4" :key="i" height="46px"/></div>
    <template v-if="review">
      <div class="counters" role="group" aria-label="Resumen">
        <button v-for="x in counters" :key="x.label" :class="[x.tone,{zero:!x.value}]" @click="tab=x.tab"><b>{{x.value}}</b>{{x.label}}</button>
      </div>
      <div class="tabs" role="tablist">
        <button v-for="[k,label] in [['blocks','Bloqueos'],['lists','Listas de materiales'],['routes','Rutas'],['articles','Artículos'],['past','Aplicado antes']]" :key="k" role="tab" :aria-selected="tab===k" @click="tab=k">{{label}}</button>
      </div>

      <div class="body">
        <template v-if="tab==='blocks'">
          <p v-if="!blocks.length" class="clear"><i class="pi pi-check-circle"></i>Sin bloqueos.</p>
          <details v-for="(b,i) in blocks" :key="b.text" class="block" :open="i===0||b.pieces.length<7">
            <summary><i class="pi pi-times-circle"></i>{{b.text}}<small v-if="b.pieces.length>1">{{b.pieces.length}}</small></summary>
            <div class="pieces"><Button v-for="p in b.pieces" :key="p.id+p.label" :label="p.label" size="small" outlined severity="secondary" @click="visit(p)"/></div>
          </details>
        </template>

        <template v-else-if="tab==='lists'">
          <p v-if="!review.lists.length" class="clear">Ningún conjunto lleva lista todavía.</p>
          <section v-for="l in review.lists" :key="l.id" class="list">
            <button class="top" :aria-expanded="open.has(l.id)" @click="toggle(l.id)">
              <i :class="open.has(l.id)?'pi pi-angle-down':'pi pi-angle-right'"></i>
              <span><b>{{l.code}}</b><small>{{l.description}}</small></span>
              <Tag v-if="l.mode==='PHANTOM'" value="Fantasma" severity="secondary"/>
              <small v-if="l.lines.length">{{l.lines.length}} {{l.lines.length===1?'línea':'líneas'}}</small>
              <strong v-if="l.revision">{{['CREATE','DECIDE','WAITING'].includes(l.status)?'Rev. '+l.revision:'Rev. '+l.revision+', '+(STATUS[l.comparedStatus]||'')}}</strong>
              <Tag :value="LIST[l.status][0]" :severity="l.errors.length?'danger':LIST[l.status][1]"/>
            </button>
            <div v-if="open.has(l.id)||l.status==='DECIDE'" class="inside">
              <div v-if="l.compared||l.status==='KEEP'" class="decide">
                <span v-if="l.compared">Ya tiene la {{l.compared}} ({{STATUS[l.comparedStatus]}}). El diseño cambia {{l.changes.length}} {{l.changes.length===1?'componente':'componentes'}}.</span>
                <span v-else>Se conserva la que tiene. Su contenido no se revisa.</span>
                <SelectButton v-model="node(l.id).list" :options="choices(l)" optionLabel="label" optionValue="value" size="small" aria-label="Qué hacer con la lista"/>
                <InputText v-if="node(l.id).list==='NEW'" v-model.trim="node(l.id).listRevision" maxlength="30" size="small" :placeholder="'Rev. '+l.revision" aria-label="Revisión de la lista"/>
              </div>
              <p v-for="e in l.errors.filter(()=>l.status!=='DECIDE')" :key="e" class="wrong">{{e}}</p>
              <ul v-if="l.changes.length" class="changes"><li v-for="x in l.changes" :key="x.code"><b>{{x.code}}</b><small>{{x.description}}</small>
                <span>{{x.before===null?'no está':x.before}} <i class="pi pi-arrow-right"></i> {{x.after===null?'se quita':x.after}}</span></li></ul>
              <table v-if="open.has(l.id)&&l.lines.length"><thead><tr><th>Componente</th><th>Descripción</th><th class="num">Cantidad</th><th>Unidad</th></tr></thead>
                <tbody><tr v-for="x in l.lines" :key="x.id"><td><b>{{x.code}}</b> <Tag v-if="x.isNew" value="Nuevo" severity="success"/></td><td>{{x.description||'—'}}</td><td class="num">{{x.quantity}}</td><td>{{x.unit||'—'}}</td></tr></tbody></table>
              <p v-for="t in l.notes" :key="t" class="aside"><i class="pi pi-info-circle"></i>{{t}}</p>
            </div>
          </section>
        </template>

        <template v-else-if="tab==='routes'">
          <p v-if="!review.routes?.length" class="clear">Ninguna ruta aprobada pendiente de crear.</p>
          <table v-else><thead><tr><th>Artículo</th><th>Ruta</th><th class="num">Operaciones</th><th>Cómo se hizo</th><th></th></tr></thead>
            <tbody><tr v-for="r in review.routes" :key="r.id"><td><button @click="emit('go',{id:r.id,step:2})">{{r.code}}</button></td><td><b>{{r.process}}</b><small>{{r.description}}</small><small v-for="t in r.notes" :key="t" class="aside"><i class="pi pi-info-circle"></i>{{t}}</small></td><td class="num">{{r.operations}}</td><td>{{r.source==='IA'?'Con IA, revisada':'A mano'}}</td><td><Tag :value="r.errors.length?'Con bloqueos':'Nueva en borrador'" :severity="r.errors.length?'danger':'success'"/></td></tr></tbody></table>
          <p v-if="unready.length" class="aside"><i class="pi pi-info-circle"></i><span>{{unready.length===1?'Una pieza fabricada no tiene':unready.length+' piezas fabricadas no tienen'}} la ruta aprobada y no se creará: <button v-for="a in unready" :key="a.id" @click="emit('go',{id:a.id,step:2})">{{a.code||a.name}}</button></span></p>
        </template>

        <template v-else-if="tab==='articles'">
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

        <template v-else>
          <p v-if="!past.length" class="clear">Nada aplicado todavía con esta referencia.</p>
          <table v-else><thead><tr><th>Propuesta</th><th>Fecha</th><th>Quién</th><th>Archivo</th><th class="num">Artículos</th><th class="num">Listas</th><th class="num">Rutas</th><th></th></tr></thead>
            <tbody><tr v-for="p in past" :key="p.id"><td>{{p.id}}</td><td>{{day(p.createdAt)}}</td><td>{{p.createdBy}}</td><td>{{p.sourceName||'—'}}</td><td class="num">{{p.articles}}</td><td class="num">{{p.boms}}</td><td class="num">{{p.routes}}</td><td><Button v-if="p.routes" label="Aplicar controles" title="Lleva a Calidad los controles aprobados con sus rutas, cuando ya están publicadas" icon="pi pi-verified" size="small" text :loading="applying===p.id" @click="controls(p)"/></td></tr></tbody></table>
          <Message v-if="outcome" :severity="outcome.error?'error':outcome.waiting.length?'warn':'success'" class="outcome">
            <template v-if="outcome.error">{{outcome.error}}</template>
            <template v-else>{{outcome.applied.length||outcome.already.length||outcome.waiting.length?'':'Esas rutas no llevan controles del catálogo de Calidad. '}}<span v-if="outcome.applied.length">Aplicados: {{outcome.applied.join(', ')}}. </span><span v-if="outcome.already.length">Ya estaban: {{outcome.already.join(', ')}}. </span><span v-for="w in outcome.waiting" :key="w.control">{{w.control}}: {{w.why}} </span></template></Message>
        </template>
      </div>
      <div class="end">
        <Button label="Descargar copia" icon="pi pi-download" text severity="secondary" size="small" @click="emit('download')"/>
        <span class="grow"></span>
        <small>{{why}}</small>
        <Button label="Crear borradores en KiwiKERP" icon="pi pi-check" :disabled="!ready" @click="ask"/>
      </div>
    </template>
  </article>

  <Dialog appendTo="self" v-model:visible="confirming" modal class="kiwik-dialog" header="Crear borradores en KiwiKERP" :closable="!saving" :draggable="false" :style="{width:'560px',maxWidth:'95vw'}">
    <ul class="sum">
      <li><b>{{c.create}}</b>{{c.create===1?'artículo nuevo':'artículos nuevos'}}</li>
      <li><b>{{c.lists}}</b>{{c.lists===1?'lista de materiales':'listas de materiales'}} en borrador, con {{c.lines}} {{c.lines===1?'línea':'líneas'}}</li>
      <li><b>{{c.reuse}}</b>{{c.reuse===1?'artículo existente':'artículos existentes'}}, sin tocar su ficha</li>
      <li v-if="c.routes"><b>{{c.routes}}</b>{{c.routes===1?'ruta aprobada':'rutas aprobadas'}}, en borrador y asignadas a su artículo</li>
    </ul>
    <p>Se guarda todo o nada. No se publica ninguna lista ni ruta, ni se crean órdenes, pedidos o movimientos.</p>
    <label class="inline"><Checkbox v-model="agreed" binary :disabled="saving"/>Ingeniería ha revisado esta propuesta</label>
    <Message v-if="refused" severity="error">{{refused}}</Message>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" label="Cancelar" :disabled="saving" @click="confirming=false"/>
      <Button label="Crear borradores" icon="pi pi-check" :loading="saving" :disabled="!agreed" @click="apply"/>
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
.counters{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:9px;padding:14px 16px}
.counters button,.counters button:hover{display:grid;justify-items:start;gap:0;padding:10px 13px;border-radius:10px;background:var(--soft);color:var(--tone);font-size:12.5px;font-weight:600;text-align:left}
.counters b{font-size:21px;line-height:1.25;font-variant-numeric:tabular-nums}
.counters .zero{background:#f4f6f3;color:#66788a}
.tabs{display:flex;flex-wrap:wrap;gap:4px;padding:0 16px;border-bottom:1px solid #e1e9d8}
.tabs button,.tabs button:hover{padding:9px 13px;border-radius:0;background:none;color:#4f6277;font-weight:600;box-shadow:none}
.tabs button[aria-selected=true]{color:#364800;box-shadow:inset 0 -2.5px #9cc10a}
.body{padding:14px 16px 18px}
.body table{margin:0}
.num{text-align:right;font-variant-numeric:tabular-nums}
.clear{display:flex;align-items:center;gap:8px;margin:6px 2px}.clear i{color:#2f9e63}
.block{border:1px solid #f0d4d1;border-radius:10px;margin-bottom:8px;background:#fffafa}
.block summary{display:flex;align-items:center;gap:9px;margin:0;padding:11px 14px;color:#8d2a26}
.block summary small{margin-left:auto;padding:1px 9px;border-radius:999px;background:#fdeae8;color:#a32c27;font-weight:700}
.pieces{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 13px;max-height:230px;overflow:auto}
.list{border:1px solid #e1e9d8;border-radius:10px;margin-bottom:8px}
.top{display:flex!important;width:100%;gap:11px!important;padding:10px 14px!important;text-align:left;border-radius:10px!important}
.top>span:not(.p-tag){flex:1;min-width:0}
.top b,.top span small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.top>small,.top strong{white-space:nowrap;font-size:13px}
.inside{padding:2px 14px 14px 38px}
.decide{display:flex;flex-wrap:wrap;align-items:center;gap:9px 14px;margin-bottom:10px;font-size:13px}
.decide>span{flex:1 1 250px}
.decide :deep(.p-selectbutton){display:flex;padding:3px;border-radius:9px;background:#eef2ea}
.decide :deep(.p-togglebutton){padding:0;border-radius:7px;background:none;box-shadow:none}
.decide :deep(.p-togglebutton-content){padding:5px 12px;border-radius:7px;background:none;box-shadow:none;color:#4f6277;font-weight:600;font-size:13px}
.decide :deep(.p-togglebutton-checked .p-togglebutton-content){background:#9cc10a;color:#253000}
.decide>input{width:120px!important}
.changes{list-style:none;margin:0 0 11px;padding:0;border:1px solid #edf1ec;border-radius:9px}
.changes li{display:flex;align-items:center;gap:12px;padding:6px 12px;border-top:1px solid #edf1ec;font-size:13px}
.changes li:first-child{border:0}
.changes small{flex:1;min-width:0}
.changes span{font-weight:600;font-variant-numeric:tabular-nums}.changes i{font-size:11px;color:#8a98a6}
.aside{display:flex;gap:7px;margin:6px 0 0;font-size:12.5px;color:#576c81}.aside i{margin-top:2px;font-size:12px;color:#719400}
.outcome{margin-top:12px}
.wrong{margin:4px 0;color:#b33530;font-size:13px}
.kind{display:flex;flex-wrap:wrap;align-items:center;gap:8px 11px;margin-bottom:12px;padding:10px 13px;border-radius:10px;background:#fbfcf8;border:1px solid #e1e9d8}
.end{position:sticky;bottom:61px;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:11px;padding:11px 16px;border-top:1px solid #9cc10a;border-radius:0 0 13px 13px;background:#fff}
.sum{list-style:none;margin:0 0 12px;padding:0}
.sum li{display:flex;align-items:baseline;gap:10px;padding:5px 0}
.sum b{min-width:34px;font-size:19px;text-align:right;color:#274632;font-variant-numeric:tabular-nums}
@media(max-width:900px){.counters{grid-template-columns:repeat(3,minmax(0,1fr))}.inside{padding-left:14px}}
@media(max-width:520px){.counters{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
