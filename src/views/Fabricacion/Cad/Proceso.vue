<script setup>
import {computed,nextTick,onBeforeUnmount,ref,watch} from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Popover from 'primevue/popover'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
import {referencia} from './articulos.mjs'
import {MODO} from './aspecto.mjs'
import {useMovible} from './movible.js'
import Calidad from './Calidad.vue'
import Ruta from './Ruta.vue'
import {SIN_EXIGENCIAS,avance,deFicha,faseDe,heredados,totales} from './ruta.mjs'
/** Ficha preliminar de cada artículo, con la misma forma que Estructuras: lista a todo el ancho y ficha en su diálogo. */
const props=defineProps(['jump','session','articles','node','active','matches','units','editing','shop','options','canSheet'])
// `edit` abre la ficha y toma nota de cómo estaba; `cancel` la deja así; `done` la acepta.
const emit=defineEmits(['choose','edit','cancel','done','decide','menu','reload','sheet'])
const n=computed(()=>props.node),item=computed(()=>props.matches.get(n.value.id)?.item)
const ICON={MAKE:'pi pi-wrench',BUY:'pi pi-shopping-cart',SUBCONTRACT:'pi pi-truck',PHANTOM:'pi pi-clone',UNKNOWN:'pi pi-question-circle'}
const kept=a=>deFicha(a,props.matches.get(a.id))
const progress=computed(()=>new Map(props.articles.map(a=>[a.id,avance(a,props.session,props.shop,props.matches)])))
const complete=a=>progress.value.get(a.id).complete
/** «Aprobar la ruta, trazabilidad y criterio de aceptación». */
const asks=a=>{
  const certs=[...a.certificados||[],...heredados(a,props.shop).map(r=>({name:r.typeName}))].map(c=>c.name)
  return certs.length?certs.join(', '):a.quality===SIN_EXIGENCIAS?'Sin exigencias':''
}
const up=t=>t.charAt(0).toUpperCase()+t.slice(1)
const lacks=a=>up(new Intl.ListFormat('es').format(progress.value.get(a.id).missing.map(x=>x.text)))
// El globo con lo que falta: al pasar el cursor, con el teclado o tocando. Se puede entrar en él para leerlo entero.
const tip=ref(),shown=ref(null)
let closing=0
const stay=()=>clearTimeout(closing),leave=()=>{stay();closing=setTimeout(()=>tip.value?.hide(),200)}
function explain(event,a){
  stay();shown.value=a
  tip.value.show(event)
  void nextTick(()=>{if(tip.value?.container)tip.value.alignOverlay()})
}
onBeforeUnmount(stay)
const STATE={done:['Listas para fabricar','pi pi-check-circle'],draft:['Listas para borrador','pi pi-file-edit'],begun:['Empezadas','pi pi-pencil'],empty:['Sin empezar','pi pi-circle'],ask:['Por decidir','pi pi-question-circle']}
const situation=a=>a.mode==='UNKNOWN'?'ask':complete(a)?'done':progress.value.get(a.id).draft?'draft':progress.value.get(a.id).started?'begun':'empty'
const totals=computed(()=>Object.fromEntries(Object.keys(STATE).map(k=>[k,props.articles.filter(a=>situation(a)===k).length])))
const mark=ref(''),mode=ref(null),find=ref('')
const kinds=computed(()=>Object.entries(MODO).map(([key,label])=>({key,label,total:props.articles.filter(a=>a.mode===key).length})).filter(k=>k.total))
// Si el último de un tipo cambia de suministro, su filtro deja de existir.
watch(kinds,v=>{if(mode.value&&!v.some(k=>k.key===mode.value))mode.value=null})
/** Un artículo nuevo se llama como se le ha puesto, no como venía en el diseño. */
const name=a=>a.action==='Proponer alta'&&a.code?.trim()||(a.id===props.session.root?props.session.ref:referencia(a))
const says=a=>{const t=props.matches.get(a.id)?.item?.description||(a.action==='Proponer alta'?a.description:'');return t!==name(a)?t:''}
// Primero el conjunto y lo que se fabrica: es lo que lleva ruta.
const ORDER=['MAKE','SUBCONTRACT','BUY','UNKNOWN','PHANTOM']
const sorted=computed(()=>[...props.articles].sort((a,b)=>(b.id===props.session.root)-(a.id===props.session.root)||ORDER.indexOf(a.mode)-ORDER.indexOf(b.mode)))
const about=computed(()=>item.value?.description||n.value.description||n.value.name)
const list=computed(()=>sorted.value.filter(a=>(!mark.value||situation(a)===mark.value)&&(!mode.value||a.mode===mode.value)&&(name(a)+' '+a.name+' '+says(a)).toLowerCase().includes(find.value.toLowerCase())))
const next=computed(()=>{
  const at=list.value.findIndex(a=>a.id===n.value.id)
  return [...list.value.slice(at+1),...list.value.slice(0,Math.max(at,0))].find(a=>!complete(a))
})
const SIDES=[{label:'Ruta de fabricación',value:'route'},{label:'Trazabilidad y calidad',value:'data'}],side=ref('route')
const rows=ref(),{box,settle,move,pt:dragPt}=useMovible(()=>!!props.editing&&props.active)
/** Dentro de la ficha se pasa a la fila de debajo, esté completa o no; tras la última, a la primera. */
const following=computed(()=>{
  const at=list.value.findIndex(a=>a.id===n.value.id)
  return list.value.length>1||at<0?list.value[(at+1)%list.value.length]:undefined
})
function advance(to){
  emit('edit',to.id)
  nextTick(()=>rows.value?.querySelector('.selected')?.scrollIntoView({block:'nearest'}))
}
/** «Aprobada» solo si no le queda nada obligatorio. */
const lacking=(a,...keys)=>progress.value.get(a.id).missing.some(x=>keys.includes(x.key))
// ---- Ir a resolver algo desde su aviso.
const leap=ref(null)
watch(()=>props.editing,v=>{if(!v)leap.value=null})
function solve(id,key,op){
  tip.value?.hide()
  side.value=key==='data'?'data':'route'
  leap.value={id,tab:key==='raw'?'raw':'ops',op}
  if(!props.editing||n.value.id!==id)emit('edit',id)
}
/** La ruta en una línea, y cómo va. */
const PHASE={none:['Sin ruta','secondary'],draft:['Borrador','warn'],ok:['Aprobada','success'],made:['Creada','success'],fix:['Por completar','warn'],place:['Falta centro','warn']}
const stage=a=>!a.ruta?.operations.length?'none':a.ruta.applied?'made':!a.ruta.approved?'draft':lacking(a,'raw','route')?'fix':lacking(a,'center')?'place':'ok'
const phases=a=>a.ruta?.operations.map(o=>faseDe(o,props.shop)||'Sin fase').join(', ')||''
const time=a=>{const t=totales(a.ruta.operations,props.shop,a.lote||1);return (t.operations===1?'1 operación':t.operations+' operaciones')+', '+t.minutes.toLocaleString('es-ES',{maximumFractionDigits:2})+' min/ud.'}
watch(()=>props.jump,j=>{if(j)solve(j.id,j.key,j.op)},{immediate:true})
</script>
<template>
  <section class="situation">
    <div class="meter" aria-hidden="true"><i v-for="(v,k) in STATE" :key="k" :class="'s-'+k" :style="{flexGrow:totals[k]}" v-show="totals[k]"></i></div>
    <div class="chips" role="group" aria-label="Filtrar por situación de la ficha">
      <button :aria-pressed="!mark&&!mode" @click="mark='';mode=null">Todas <b>{{articles.length}}</b></button>
      <button v-for="(v,k) in STATE" :key="k" :class="'s-'+k" :aria-pressed="mark===k" :disabled="!totals[k]" @click="mark=mark===k?'':k"><i :class="v[1]"></i>{{v[0]}} <b>{{totals[k]}}</b></button>
      <span class="grow"></span>
      <Button label="Siguiente pendiente" icon="pi pi-arrow-right" iconPos="right" size="small" outlined :disabled="!next" @click="advance(next)"/>
    </div>
  </section>
  <section class="strip">
    <Select v-model="mode" :options="kinds" optionLabel="label" optionValue="key" showClear size="small" placeholder="Suministro" aria-label="Filtrar por suministro" class="by-supply">
      <template #option="{option}"><i :class="ICON[option.key]" class="opt"></i>{{option.label}}<b class="total">{{option.total}}</b></template></Select>
    <IconField class="finder"><InputIcon class="pi pi-search"/><InputText type="search" v-model.trim="find" size="small" placeholder="Buscar artículo" aria-label="Buscar artículo técnico" fluid/></IconField>
    <template v-if="active">
      <i class="badge" :class="[ICON[n.mode],'m-'+n.mode]" :title="MODO[n.mode]"></i>
      <div class="who"><b :title="n.name">{{name(n)}}</b><small>{{complete(n)?(about===name(n)?'Ficha completa':about):(progress.get(n.id).draft?'Para fabricar falta: ':'Falta: ')+lacks(n).toLowerCase()}}</small></div>
      <Button :label="complete(n)?'Ver ficha':'Completar'" icon="pi pi-sliders-h" size="small" @click="emit('edit',n.id)"/>
    </template>
    <p v-else class="who">{{name(n)}} va dentro de algo que se compra o se encarga completo: no lleva ficha.</p>
  </section>
  <article class="tree sheets">
    <div class="columns cells"><span>Artículo</span><span class="supply">Suministro</span><span class="wide">Ruta</span><span class="wide">Trazabilidad y calidad</span><span>Qué falta</span><span></span></div>
    <div ref="rows" class="rows">
      <div v-for="a in list" :key="a.id" role="button" tabindex="0" :class="['line','cells',{selected:active&&a.id===n.id}]" :title="a.name" @click="emit('choose',a.id)" @dblclick="emit('edit',a.id)" @keydown.enter.self="emit('edit',a.id)" @keydown.space.self.prevent="emit('choose',a.id)">
        <span class="first"><i class="badge" :class="[ICON[a.mode],'m-'+a.mode]"></i><span><b>{{name(a)}}</b><small v-if="says(a)">{{says(a)}}</small></span></span>
        <span class="supply"><em class="mode" :class="'m-'+a.mode">{{MODO[a.mode]}}</em></span>
        <span class="wide" v-if="a.mode==='MAKE'"><b :class="{blank:stage(a)==='none'&&!kept(a)?.process}" :title="phases(a)">{{phases(a)||kept(a)?.process||'Sin definir'}}</b><small v-if="stage(a)==='none'&&kept(a)?.process">La de su ficha</small><small v-if="stage(a)!=='none'"><Tag :value="PHASE[stage(a)][0]" :severity="PHASE[stage(a)][1]"/> {{time(a)}}</small></span>
        <span class="wide blank" v-else>{{a.mode==='UNKNOWN'?'':'No lleva'}}</span>
        <span class="wide" v-if="a.mode!=='PHANTOM'&&kept(a)"><b>{{kept(a).tracking}}</b><small>{{asks(a)||'Según su ficha'}}</small></span>
        <span class="wide" v-else-if="a.mode!=='PHANTOM'"><b :class="{blank:!a.tracking&&!asks(a)}">{{a.tracking||asks(a)||'Sin definir'}}</b><small v-if="a.tracking&&asks(a)">{{asks(a)}}</small></span>
        <span class="wide blank" v-else>No lleva</span>
        <span class="filled" :class="'s-'+situation(a)"><template v-if="complete(a)"><i class="pi pi-check-circle"></i>{{a.ruta?.applied?'Nada, creada en borrador':'Nada, completa'}}</template><button v-else type="button" class="alert" :aria-label="'Falta: '+lacks(a).toLowerCase()" @mouseenter="explain($event,a)" @mouseleave="leave" @focus="explain($event,a)" @blur="leave" @click.stop="explain($event,a)" @dblclick.stop @keydown.enter.stop @keydown.space.stop @keydown.esc.stop="tip.hide()"><i class="pi pi-exclamation-triangle"></i>{{progress.get(a.id).missing.length===1?'1 pendiente':progress.get(a.id).missing.length+' pendientes'}}</button></span>
        <Button icon="pi pi-ellipsis-v" text rounded size="small" severity="secondary" class="dots" :aria-label="'Acciones de '+name(a)" aria-haspopup="true" @click.stop="emit('menu',$event,a.id)"/>
      </div>
      <p v-if="!list.length" class="none"><i class="pi pi-search"></i>Ningún artículo coincide. Cambia la búsqueda o el filtro.</p>
    </div>
  </article>

  <Popover ref="tip" :style="{width:'min(390px,94vw)'}">
    <div v-if="shown" class="globe" @mouseenter="stay" @mouseleave="leave"><strong><i class="pi pi-exclamation-triangle"></i>Falta en {{name(shown)}}</strong>
      <ul><li v-for="x in progress.get(shown.id)?.missing" :key="x.text"><button v-if="x.key" type="button" class="to" @click="solve(shown.id,x.key,x.ops?.[0].op)">{{up(x.text)}}<i class="pi pi-arrow-right"></i></button><b v-else>{{up(x.text)}}</b><em v-if="x.later">Solo para fabricar</em><span>{{x.help}}</span><ul v-if="x.list?.length"><li v-for="t in x.list" :key="t">{{t}}</li></ul><ul v-if="x.ops"><li v-for="t in x.ops" :key="t.op"><button type="button" class="to" @click="solve(shown.id,x.key,t.op)">{{t.text}}</button></li></ul></li></ul></div>
  </Popover>

  <Dialog ref="box" appendTo="self" :visible="!!editing&&active" modal class="kiwik-dialog" header="Proceso y calidad" :closeOnEscape="false" draggable :keepInViewport="false" :pt="dragPt" @dragstart="move" @dragend="settle" :style="{width:n.mode==='MAKE'?'1320px':'1080px',maxWidth:'97vw'}" @update:visible="emit('cancel')">
    <div class="title"><h3 :title="n.name">{{name(n)}}</h3><SelectButton v-if="n.mode==='MAKE'" v-model="side" :options="SIDES" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" class="sides" aria-label="Ruta o datos de la pieza"/><span class="grow"></span><small v-if="complete(n)" class="ready"><i class="pi pi-check-circle"></i> Ficha completa</small><small v-else class="left">{{progress.get(n.id).draft?"Lista para el borrador. Para fabricar falta":"Falta"}}: <template v-for="(x,i) in progress.get(n.id).missing" :key="x.text">{{i?', ':''}}<button v-if="x.key" type="button" class="to" @click="solve(n.id,x.key,x.ops?.[0].op)">{{x.text}}</button><template v-else>{{x.text}}</template></template></small></div>
    <div v-if="n.mode==='MAKE'&&side==='route'" class="full"><Ruta :key="n.id" :jump="leap" :session="session" :node="n" :title="name(n)" :about="about||name(n)" :matches="matches" :options="options" :shop="shop" @reload="emit('reload')"/></div>
    <div v-else class="ficha" :key="'f'+n.id">
      <section class="side">
        <h4><i class="pi pi-database"></i>Artículo</h4>
        <div class="card" :class="'m-'+n.mode">
          <p><i class="badge" :class="ICON[n.mode]"></i><b>{{MODO[n.mode]}}</b></p>
          <strong>{{item?.code||(n.action==='Proponer alta'&&n.code)||'Sin artículo en KiwiKERP'}}</strong>
          <span v-if="about&&about!==item?.code&&about!==n.code">{{about}}</span><small v-if="!item&&n.action==='Proponer alta'">Artículo nuevo, se crea al confirmar</small>
          <Button v-if="!item&&n.action==='Proponer alta'" label="Cambiar código o nombre" icon="pi pi-pencil" text size="small" class="rename" @click="emit('decide',n.id)"/>
        </div>
        <dl><dt>Por montaje</dt><dd>{{units.get(n.id)||0}} uds.</dd><dt>Ruta que ya tiene</dt><dd>{{item?.process||'Ninguna'}}</dd></dl>
        <div class="entry"><label for="cad-class">Clase técnica</label><b v-if="kept(n)||n.alta?.classId" class="fixed">{{kept(n)?kept(n).classification||'Sin clasificar':n.classification}}</b><InputText v-else id="cad-class" v-model="n.classification" placeholder="Sin clasificar" fluid/></div>
        <Message v-if="n.mode==='UNKNOWN'" severity="warn" icon="pi pi-question-circle">
          <div class="decide"><span>Falta decidir si se fabrica, se compra o se encarga.</span><Button label="Decidirlo" icon="pi pi-arrow-right" size="small" outlined severity="warn" @click="emit('decide',n.id)"/></div>
        </Message>
        <Message v-else-if="n.mode==='PHANTOM'" severity="secondary" icon="pi pi-clone">Se monta dentro del conjunto: no lleva ruta ni controles propios.</Message>
        <Message v-else-if="n.mode==='SUBCONTRACT'" severity="warn" icon="pi pi-truck">Falta definir proveedor, plazo, materiales cedidos y recepción.</Message>
      </section>
      <div class="cards">
        <Calidad v-if="n.mode!=='PHANTOM'" :session="session" :node="n" :shop="shop" :kept="kept(n)" :canSheet="canSheet" @sheet="emit('sheet',item.id)" @route="side='route'"/>
        <p v-else class="none">No hay datos que completar.</p>
      </div>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" label="Cancelar" @click="emit('cancel')"/>
      <Button v-if="following" outlined label="Guardar y siguiente" icon="pi pi-arrow-right" iconPos="right" @click="advance(following)"/>
      <Button label="Guardar" icon="pi pi-check" @click="emit('done')"/>
    </div></div></template>
  </Dialog>
</template>
<style scoped>
/* Los mismos colores de suministro que en Estructuras. */
.m-MAKE{--tone:#3f5c00;--soft:#e4f0cc;--pale:#f1f7e2}.m-BUY{--tone:#1f5c9c;--soft:#e0edfb;--pale:#eff6fd}.m-SUBCONTRACT{--tone:#146b64;--soft:#e0f3f1;--pale:#eef9f8}.m-PHANTOM{--tone:#6a3fab;--soft:#f0eafa;--pale:#f7f3fc}.m-UNKNOWN{--tone:#66788a;--soft:#eef1f4;--pale:#f4f6f8}
.s-done{--tone:#1b7a4c;--soft:#e5f4ea;--bar:#2f9e63}.s-draft{--tone:#1f5c9c;--soft:#e0edfb;--bar:#5b9bd8}.s-begun{--tone:#775a00;--soft:#fff7d1;--bar:#e5c234}.s-empty{--tone:#66788a;--soft:#eef1f4;--bar:#9aaaba}.s-ask{--tone:#a35a00;--soft:#fff0d9;--bar:#e88400}
.grow{flex:1}
.situation{border:1px solid #dce5d2;border-radius:13px;background:#fff;box-shadow:0 3px 12px #29412505}
.meter{display:flex;gap:2px;height:6px;margin:13px 16px 0}
.meter i{flex-basis:4px;border-radius:3px;background:var(--bar)}
.chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:11px 14px}
.chips button:not(.p-button),.chips button:not(.p-button):not(:disabled):hover{padding:8px 13px;gap:7px;border-radius:999px;background:var(--soft,#f1f5ee);color:var(--tone,#4f6277);font-size:13px;font-weight:600}
.chips button:not(.p-button)[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px currentColor}
.strip{display:flex;flex-wrap:wrap;align-items:center;gap:13px;min-height:56px;padding:8px 14px;border:1px solid #dce5d2;border-radius:12px;background:#fff}
.by-supply{width:158px}.finder{width:min(230px,100%)}
.opt{margin-right:9px;color:#617081}.total{margin-left:auto;padding-left:14px;color:#617081}
.who{flex:1 1 200px;min-width:0;margin:0}
.who b,.who small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge{display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:8px;background:var(--soft);color:var(--tone);font-size:13px}
.sheets{display:flex;flex-direction:column;height:clamp(360px,calc(100dvh - 275px),1100px);overflow:hidden}
.sheets .rows{flex:1}
.cells{display:grid!important;grid-template-columns:minmax(0,1.4fr) 124px minmax(0,1.3fr) minmax(0,.9fr) 142px 28px;gap:14px!important;align-items:center}
.columns.cells{padding:7px 16px}.columns.cells>span{font-size:12px}
.line.cells{min-height:50px;padding:7px 16px;cursor:default}
.cells b,.cells small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cells>span{min-width:0;font-size:13px}
.first{display:flex;align-items:center;gap:11px}.first>span{min-width:0}
.cells .blank,.cells b.blank{font-weight:400;color:#728292}
.mode{padding:3px 10px;border-radius:7px;background:var(--soft);color:var(--tone);font-size:12.5px;font-style:normal;font-weight:600;white-space:nowrap}
.mode.m-UNKNOWN{padding-left:0;background:none;font-weight:400}
.filled{display:flex;align-items:center;gap:8px;min-width:0;font-size:12.5px;line-height:1.4;color:var(--tone)}.filled.s-empty{color:#576c81}
.alert.alert,.alert.alert:hover{display:inline-flex;align-items:center;gap:7px;padding:4px 9px;border:0;border-radius:8px;background:#fff0d9;color:#8a4c00;font-size:12.5px;font-weight:600;white-space:nowrap;cursor:help}.alert.alert:hover,.alert.alert:focus-visible{background:#ffe3b8}.alert i{color:#d97a00;font-size:13px}
.globe strong{display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:13.5px;color:#213342}.globe strong i{color:#d97a00}
.globe ul{margin:0;padding:0;list-style:none}.globe>ul{max-height:min(50vh,340px);overflow:auto}
.globe>ul>li{padding:7px 0;border-top:1px solid #edf1ec;font-size:13px;line-height:1.45}.globe b{display:block;color:#213342}button.to.to,button.to.to:hover{display:inline;padding:0;border:0;background:none;color:#3f6b00;font-family:inherit;font-size:inherit;font-weight:600;text-align:left;text-decoration:underline}button.to.to i{margin-left:6px;font-size:10px}.globe li li button.to.to{color:#8a4c00}
.globe span{display:block;color:#4f6277}.globe em{float:right;padding:1px 8px;border-radius:999px;background:#e0edfb;color:#1f5c9c;font-size:11.5px;font-style:normal;font-weight:600}
.globe li ul{margin-top:4px}.globe li li{position:relative;padding:2px 0 2px 14px;color:#6b4a00}.globe li li::before{content:"";position:absolute;left:2px;top:10px;width:5px;height:5px;border-radius:50%;background:#d97a00}
.dots{width:28px;height:28px}
.none{margin:0;padding:22px;text-align:center}.none i{margin-right:8px;color:#9cb35a}
.title{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;margin-bottom:6px}
.title h3{margin:0;font-size:19px;color:#1d2f3f;overflow-wrap:anywhere}
.sides{display:flex;width:max-content;align-self:center;padding:3px;border-radius:9px;background:#eef2ea}
.sides :deep(.p-togglebutton){padding:0;border-radius:7px;background:none;box-shadow:none}.sides :deep(.p-togglebutton-content){padding:5px 14px;border-radius:7px;background:none;box-shadow:none;color:#4f6277;font-weight:600;font-size:13px}.sides :deep(.p-togglebutton-checked .p-togglebutton-content){background:#9cc10a;color:#253000}
.full{display:flex;flex-direction:column;min-height:0;height:clamp(380px,calc(100dvh - 214px),880px);overflow:auto}
/* Altura fija: al pasar de una ficha a otra el diálogo no cambia de tamaño. */
.ficha{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,8fr);grid-template-rows:minmax(0,1fr);gap:18px;min-height:0;height:clamp(360px,calc(100dvh - 240px),560px)}
.side,.cards{display:grid;align-content:start;gap:12px;min-width:0;overflow:auto;scrollbar-width:thin}
.side h4{display:flex;align-items:center;gap:9px;margin:0;font-size:14px;color:#213342}
.side h4{padding:10px 2px 0}
.side h4 i{color:#719400}
.card{display:grid;gap:5px;padding:13px 15px;border-left:4px solid var(--tone);border-radius:10px;background:var(--pale);overflow-wrap:anywhere}
.card p{display:flex;align-items:center;gap:9px;margin:0 0 3px;color:var(--tone)}
.card strong{font-size:16px;color:#1d2f3f}
.side dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:7px 16px;margin:2px}
.side dt,.entry label{font-size:12px;font-weight:600;color:#576c81}
.side dd{margin:0;font-weight:600;color:#213342;overflow-wrap:anywhere}
.entry{min-width:0}.entry label{display:block;margin:0 0 4px}
.side .p-message{margin-top:4px}.ready{color:#3f6b00}.rename.rename{justify-self:start;align-self:flex-start;margin:6px 0 -6px -9px}
.fixed{display:block;font-size:13.5px;color:#213342;overflow-wrap:anywhere}
.decide{display:grid;justify-items:start;gap:9px}
@media(max-width:1050px){.cells{grid-template-columns:minmax(0,1fr) 118px 142px 28px}.wide{display:none}}
@media(max-width:820px){.ficha{grid-template-columns:minmax(0,1fr);grid-template-rows:none;height:auto;min-height:540px;align-content:start}.side,.cards{overflow:visible}}
@media(max-width:620px){.cells{grid-template-columns:minmax(0,1fr) 130px 28px;gap:10px!important}.supply{display:none}}
</style>
