<script setup>
import {computed,nextTick,ref,watch} from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import {useConfirm} from 'primevue/useconfirm'
import {useSecurityStore} from '@/stores/securityStore'
import {PERM} from '@/services/Frm_Main/permissions'
import Asesor from './Asesor.vue'
import Fase from './Fase.vue'
import Maquinaria from './Maquinaria.vue'
import Materias from './Materias.vue'
import Operacion from './Operacion.vue'
import Origen from './Origen.vue'
import Recurso from './Recurso.vue'
import {cadSimilar,readSuggestion} from './consulta'
import {tituloDe,componentes,conLista,costeOperacion,deFicha,faltaCentro,desde,faseDe,origenFase,heredada,nueva,operacion,posicion,quitar,retirar,colocar,porColocar,interna,internas,recomendadas,traducir,series,avisoRecurso,revisar,yaLoHace,deIa,sinConsumo,situar,suyo,totales,propio} from './ruta.mjs'
/** El borrador de la ruta de una pieza. Se puede empezar a mano o con la IA, y es siempre el mismo borrador. */
const props=defineProps(['jump','session','node','title','matches','options','shop','about'])
const emit=defineEmits(['reload'])
const security=useSecurityStore(),confirm=useConfirm(),can=code=>security.hasPermission(code)
const n=computed(()=>props.node),route=computed(()=>n.value.ruta)
const parts=computed(()=>componentes(props.session,n.value,props.matches))
const locked=computed(()=>!!route.value?.applied||!!route.value?.approved)
const tab=ref(route.value?'ops':props.session.ia?.[n.value.id]?'ai':'ops'),chosen=ref(route.value?.operations[0]?.key),latest=ref(null),source=ref(null)
/** La propuesta de la que salió esta ruta; si se hizo a mano o todavía no hay, la última pedida. Otra pedida después no le añade pendientes. */
const based=computed(()=>route.value?.source==='IA'&&route.value.suggestionId?[source.value,latest.value].find(x=>x?.id===route.value.suggestionId)||null:latest.value)
const serie=computed(()=>series(n.value,deFicha(n.value,props.matches?.get(n.value.id))))
/** Lo que la IA recomienda para la ruta elegida y todavía no se ha decidido, y lo que se aparta. */
const wanted=computed(()=>recomendadas(based.value,route.value,n.value,serie.value)),advice=computed(()=>wanted.value.show)
const op=computed(()=>route.value?.operations.find(o=>o.key===chosen.value))
const lot=computed({get:()=>n.value.lote||1,set:v=>{n.value.lote=v||1}})
const sum=computed(()=>route.value?totales(route.value.operations,props.shop,lot.value):null),item=computed(()=>suyo(n.value,props.matches?.get(n.value.id)))
const dry=computed(()=>sinConsumo(n.value,parts.value,item.value)),check=computed(()=>{
  const c=revisar(route.value,props.shop,parts.value,dry.value)
  for(const [key,text] of extra.value)c.warn.push('Operación '+posicion(route.value,key)+': puede sobrar. '+text)
  return c
})
/** Operaciones de la IA que KiwiKERP ya hace por su cuenta. Las que añade una persona no se discuten. */
const extra=computed(()=>new Map(route.value?.applied||!props.shop?[]:(route.value?.operations||[]).filter(o=>!o.fisica&&deIa(o,route.value.source,'phase')).map(o=>[o.key,yaLoHace(o,props.shop,n.value,deFicha(n.value,props.matches?.get(n.value.id)))]).filter(x=>x[1])))
// ---- La propuesta de la ruta: dice qué materia prima es suya y cómo llamó la IA a cada componente («B1»), que se cambia por su código.
const refs=ref(null),names=ref(null)
watch(()=>route.value?.source==='IA'?route.value.suggestionId:null,async id=>{
  if(!id||!props.session.remote?.id)return
  const got=await readSuggestion(props.session.remote.id,id).catch(()=>null)
  if(!got||route.value?.suggestionId!==id)return
  if(got.result)source.value={...got.result,id}
  refs.value=got.refs||null;names.value=got.refNames||null
  if(refs.value&&!locked.value&&route.value.operations.some(interna))translate()
},{immediate:true})
function translate(){
  route.value.approved=false
  const was=[...new Set(route.value.operations.flatMap(internas))]
  if(route.value.operations.filter(o=>traducir(o,refs.value,names.value)).length&&was.some(x=>refs.value[x]))renamed.value=was.filter(x=>refs.value[x]).map(x=>'«'+x+'» por «'+refs.value[x]+'»').join(', ')
}
const renamed=ref('')
const write=()=>{const el=document.getElementById('cad-op-how');el?.scrollIntoView({block:'center'});el?.focus()}
/** Los avisos de la operación elegida que no tienen ya su propio mensaje con arreglo. */
const others=computed(()=>op.value?(faults.value.get(op.value.key)||[]).filter(t=>!t.endsWith('Hará falta para fabricar.')&&!t.startsWith('Puede sobrar')&&!t.startsWith('Las instrucciones llaman')&&t.toLowerCase()!==avisoRecurso(op.value,props.shop).toLowerCase()):[])
/** Lo que llevaba una operación quitada y no tiene un sitio claro. */
const loose=computed(()=>route.value?.applied?[]:porColocar(route.value,parts.value))
const spots=computed(()=>(route.value?.operations||[]).map(o=>({value:o.key,label:posicion(route.value,o.key)+' '+(faseDe(o,props.shop)||'Sin fase')})))
const WHAT={material:'Material',raw:'Materia prima recomendada',control:'Control'}
const waive=p=>{route.value.pendientes=route.value.pendientes.filter(x=>x!==p)}
function settle(o,keep){
  route.value.approved=false
  if(keep){o.fisica=true;return}
  const i=route.value.operations.indexOf(o)
  note.value=retirar(route.value,o.key,{parts:parts.value,raws:based.value?.materials||[],shop:props.shop}).join(' ')
  chosen.value=route.value.operations[Math.max(0,i-1)]?.key
}
/** Lo que le falta a cada operación, con las mismas comprobaciones que la ruta. Hasta tener los recursos de la empresa no se puede decir. */
const faults=computed(()=>{
  const all=new Map((route.value?.operations||[]).map(o=>[o.key,[]]))
  if(props.shop)for(const o of route.value?.operations||[]){
    const at='Operación '+posicion(route.value,o.key)+': '
    for(const t of [...check.value.stop,...check.value.warn])if(t.startsWith(at))all.get(o.key).push(t.slice(at.length,at.length+1).toUpperCase()+t.slice(at.length+1))
  }
  return all
})
/** Lo que falla en una ruta que ya se había aprobado. */
const wrong=computed(()=>route.value?.approved&&!route.value.applied?check.value.stop:[])
/** Las que no tienen dónde hacerse. */
const homeless=computed(()=>(route.value?.operations||[]).filter(o=>faltaCentro(o,props.shop)))
// Una ruta con cosas obligatorias pendientes no está aprobada: se abre otra vez para completarla, con todo lo que tenía.
const lost=ref([])
watch(wrong,w=>{if(w.length){lost.value=w;route.value.approved=false}},{immediate:true})
/** Ir a lo que falta: la operación sin centro o los materiales. */
function visit(j){
  tab.value=j.tab
  if(!j.op)return
  chosen.value=j.op
  if(!route.value.applied)route.value.approved=false
  void nextTick(()=>{const el=document.getElementById('cad-op-center');el?.scrollIntoView({block:'center'});el?.focus()})
}
watch(()=>props.jump,j=>{if(j?.id===n.value.id)void nextTick(()=>visit(j))},{immediate:true})
/** Una ruta ya creada no se toca, pero si su artículo sigue sin lista todavía se puede decir qué gasta. */
const fixed=computed(()=>route.value?.applied?conLista(item.value)||parts.value.some(p=>!p.raw):locked.value)
const fig=(v,d=2)=>Number(v).toLocaleString('es-ES',{maximumFractionDigits:d}),money=v=>Number(v).toLocaleString('es-ES',{style:'currency',currency:'EUR'})
function manual(){
  n.value.ruta=heredada(n.value,props.title)||nueva(props.title,props.about)
  if(!n.value.ruta.operations.length)add()
  chosen.value=n.value.ruta.operations[0].key
  tab.value='ops'
}
function add(){
  const last=route.value.operations.at(-1),o=operacion({after:last?[last.key]:[]})
  route.value.operations.push(o)
  chosen.value=o.key
}
function replace(operations,more,what){
  const put=()=>{
    n.value.ruta={...(route.value||nueva(props.title,props.about)),...more,operations,pendientes:more.pendientes||[],alternativa:more.alternativa??null,approved:false}
    chosen.value=operations[0]?.key
    tab.value='ops'
  }
  if(!route.value?.operations.length)return put()
  confirm.require({header:'Sustituir la ruta',icon:'pi pi-exclamation-triangle',message:`Ya hay ${route.value.operations.length===1?'una operación':route.value.operations.length+' operaciones'} en el borrador. Se sustituyen por ${what}.`,acceptLabel:'Sustituir',rejectLabel:'Cancelar',rejectProps:{severity:'secondary',text:true},accept:put})
}
const useAlternative=(a,id)=>replace(desde(a.operations,{refs:new Set(parts.value.map(p=>p.id))}),{source:'IA',suggestionId:id,pendientes:a.pending||[],alternativa:a.index},'las de «'+(a.name||'la alternativa elegida')+'»')
// ---- Partir de una ruta que ya existe
const similar=ref(null),copying=ref(false),failed=ref(false)
async function likes(){
  copying.value=true;similar.value=null;failed.value=false
  try{similar.value=await cadSimilar(n.value.alta?.classId||null,props.about||'')}catch{failed.value=true}
}
function copy(r){
  copying.value=false
  replace(desde(r.operations,{basis:{kind:'HISTORY',source:r.code+' Rev. '+r.revision}}),{source:'MANUAL',suggestionId:null},'las de '+r.code)
}
// ---- Menú de cada operación
const origins=computed(()=>['master','ia','own'].filter(k=>route.value?.operations.some(o=>origenFase(o,route.value.source)===k)))
const menu=ref(),target=ref(null)
const at=computed(()=>route.value?.operations.findIndex(o=>o.key===target.value)??-1)
function swap(d){
  const list=route.value.operations,i=at.value,[a]=list.splice(i,1)
  list.splice(i+d,0,a)
}
const items=computed(()=>[
  {label:'Subir',icon:'pi pi-arrow-up',disabled:at.value<=0,command:()=>swap(-1)},{label:'Bajar',icon:'pi pi-arrow-down',disabled:at.value>=(route.value?.operations.length||0)-1,command:()=>swap(1)},
  {label:'Duplicar',icon:'pi pi-copy',command:()=>{const from=route.value.operations[at.value],o=operacion({...JSON.parse(JSON.stringify(from)),key:undefined,materials:[],delivered:[]});o.key=operacion().key;route.value.operations.splice(at.value+1,0,o);chosen.value=o.key}},
  {separator:true},{label:'Quitar',icon:'pi pi-trash',command:()=>{const i=at.value;quitar(route.value,target.value);chosen.value=route.value.operations[Math.min(i,route.value.operations.length-1)]?.key}}
])
function dots(ev,key){target.value=key;menu.value.toggle(ev)}
// ---- Aprobar: Ingeniería responde de la ruta. Hasta Confirmar no se crea nada.
const reopen=()=>{route.value.approved=false}
function approve(){
  const go=()=>{route.value.approved=true}
  if(!check.value.warn.length)return go()
  confirm.require({header:'Aprobar la ruta',icon:'pi pi-verified',message:(check.value.warn.length===1?'Queda 1 aviso':'Quedan '+check.value.warn.length+' avisos')+', que puedes leer debajo de la ruta. ¿La apruebas así?',acceptLabel:'Aprobar',rejectLabel:'Seguir revisando',rejectProps:{severity:'secondary',text:true},accept:go})
}
const again=()=>{n.value.ruta={...route.value,applied:null,approved:false,code:(route.value.code+'-B').slice(0,50)}}
const resource=ref(),note=ref('')
const placeOf=computed(()=>props.shop?.centers.find(c=>c.id===op.value?.centerId))
function ask(kind,more){
  const center=props.shop?.centers.find(c=>c.id===op.value.centerId)
  if(kind==='link'){
    const phase=props.shop.phases.find(p=>p.id===op.value.phaseId)
    return confirm.require({header:'Añadir el centro a la fase',icon:'pi pi-building',message:`¿Añades «${more.center.name}» a «${phase.description}»? Vale para todas sus rutas.`,acceptLabel:'Añadir',rejectLabel:'Cancelar',rejectProps:{text:true,severity:'secondary'},
      accept:()=>{note.value='';resource.value.join(phase,more.center)}})
  }
  note.value='';resource.value.show(kind,{phase:props.shop?.phases.find(p=>p.id===op.value.phaseId),center,machine:center?.machines.find(m=>m.id===op.value.machineId),...more})
}
const waiting=ref(null)
function created(r){
  const o=route.value.operations.find(x=>x.key===chosen.value)
  // En la ficha de la máquina se puede cambiar el centro: entonces ya no es la de esta operación.
  if(r.kind==='machine'&&r.centerId!==o?.centerId){note.value='La máquina se ha creado en otro centro, así que no se ha puesto en esta operación.';return emit('reload')}
  note.value=r.note
  // En una ruta aprobada no se cambia nada: la máquina queda disponible en su centro, que es lo que faltaba.
  if(!locked.value)waiting.value={...r,key:chosen.value}
  emit('reload')
}
watch(()=>props.shop,()=>{
  const r=waiting.value,o=route.value?.operations.find(x=>x.key===r?.key)
  waiting.value=null
  if(o){
    propio(o,route.value.source,...(r.kind==='center'?['center','machine']:['machine']))
    situar(o,r.kind==='center'?{centerId:r.id}:{machineId:r.id})
  }
})
</script>
<template>
  <section v-if="!route&&tab==='ops'" class="choose">
    <button type="button" @click="manual"><i class="pi pi-pencil"></i><b>Definir manualmente</b><span>Elige o crea fases, pon centros, máquinas, tiempos, orden, materiales y controles.</span></button>
    <button type="button" @click="tab='ai'"><i class="pi pi-sparkles"></i><b>Proponer con IA</b><span>Lee el plano y las medidas, mira tus recursos y rutas parecidas, y propone alternativas que puedes corregir.</span></button>
    <p><Button label="Partir de la ruta de un artículo parecido" icon="pi pi-copy" text size="small" @click="likes"/></p>
  </section>
  <Tabs v-else v-model:value="tab" class="route">
    <TabList><Tab value="ops"><i class="pi pi-list"></i>Operaciones</Tab><Tab value="raw"><i class="pi pi-box"></i>Materiales<Tag v-if="dry" severity="warn" value="Falta" title="No tiene componentes ni materia prima"/><Tag v-else-if="advice.length&&!locked" severity="warn" :value="advice.length" title="La IA recomienda materia prima"/></Tab><Tab value="ai"><i class="pi pi-sparkles"></i>Propuesta con IA</Tab><Tab value="out"><i class="pi pi-globe"></i>Maquinaria externa</Tab></TabList>
    <TabPanels>
      <TabPanel value="ops">
        <div v-if="!route" class="choose"><button type="button" @click="manual"><i class="pi pi-pencil"></i><b>Definir manualmente</b><span>Empieza con una operación vacía.</span></button></div>
        <template v-else>
          <Message v-if="route.applied" severity="success" icon="pi pi-check-circle" class="top-note">Creada en KiwiKERP como {{route.applied.process}}, revisión {{route.applied.revision}} en borrador. Se revisa y publica en Procesos de fabricación.<Button label="Preparar otra ruta" text size="small" @click="again"/></Message>
          <Message v-else-if="lost.length&&check.stop.length" severity="warn" icon="pi pi-exclamation-triangle" class="top-note">Se aprobó sin estar completa, así que vuelve a estar abierta. No se ha perdido nada. {{check.stop.join(' ')}}<Button v-if="dry" label="Ir a Materiales" text size="small" @click="tab='raw'"/></Message>
          <Message v-if="homeless.length&&!route.applied" severity="warn" icon="pi pi-building" class="top-note">{{homeless.length===1?'Una operación no tiene dónde hacerse':homeless.length+' operaciones no tienen dónde hacerse'}}. Se puede crear el borrador, pero no fabricar.{{route.approved?' La ruta está aprobada: para cambiarla, vuelve a editarla.':''}}<Button v-if="route.approved" label="Volver a editar" icon="pi pi-pencil" size="small" severity="warn" @click="visit({tab:'ops',op:homeless[0].key})"/><Button v-for="o in homeless" :key="o.key" :label="posicion(route,o.key)+' '+(faseDe(o,shop)||'Sin fase')" icon="pi pi-arrow-right" iconPos="right" size="small" outlined severity="warn" @click="visit({tab:'ops',op:o.key})"/></Message>
          <Message v-else-if="route.approved" severity="success" icon="pi pi-verified" class="top-note">Aprobada por Ingeniería. Se creará en borrador desde la pestaña Confirmar.<Button label="Volver a editar" text size="small" @click="reopen"/></Message>
          <Message v-if="note" severity="warn" class="top-note">{{note}}</Message>
          <Message v-if="renamed" severity="secondary" icon="pi pi-pencil" closable class="top-note" @close="renamed=''">La IA usaba nombres internos. Se han cambiado en las instrucciones: {{renamed}}.</Message>
          <Message v-if="loose.length" severity="warn" icon="pi pi-user-edit" class="loose"><b>Pendiente de Ingeniería: en qué operación va</b>
            <ul><li v-for="(p,i) in loose" :key="p.kind+p.name+i"><span><b>{{p.name}}</b><small>{{WHAT[p.kind]}}{{p.control?.criterion?', '+p.control.criterion:''}}. Estaba en «{{p.from}}».</small></span>
              <Select :modelValue="null" :options="spots" optionLabel="label" optionValue="value" placeholder="Elige la operación" size="small" :disabled="locked" :aria-label="'Operación para '+p.name" @update:modelValue="k=>colocar(route,p,k)"/><Button v-if="p.kind==='control'" label="No hace falta" text size="small" severity="secondary" :disabled="locked" :aria-label="'No hace falta '+p.name" @click="waive(p)"/></li></ul></Message>
          <div class="head"><div class="entry"><label for="cad-rt-code">Código de la ruta</label><InputText id="cad-rt-code" v-model.trim="route.code" maxlength="50" size="small" :disabled="locked" fluid/></div><div class="entry grow2"><label for="cad-rt-name">Descripción</label><InputText id="cad-rt-name" v-model="route.description" maxlength="145" size="small" :disabled="locked" fluid/></div>
            <div class="entry lot"><label for="cad-rt-lot">Lote para calcular</label><InputNumber inputId="cad-rt-lot" v-model="lot" :min="1" locale="es-ES" size="small" fluid/></div>
            <dl><div><dt>Por unidad</dt><dd>{{fig(sum.minutes)}} min</dd></div><div><dt>Coste</dt><dd :title="sum.missing?'Falta el tiempo o el coste por hora de '+sum.missing+' operaciones':'Sin material'">{{sum.cost===null||sum.missing?'Sin calcular':money(sum.cost)}}</dd></div></dl></div>
          <div class="work">
            <div class="steps">
              <div v-for="o in route.operations" :key="o.key" role="button" tabindex="0" :class="['step',{on:o.key===chosen,homeless:faults.get(o.key).length}]" @click="chosen=o.key" @keydown.enter.self="chosen=o.key">
                <i v-if="shop" role="img" :class="['mark',faults.get(o.key).length?'ko':'ok pi pi-check']" :title="faults.get(o.key).length?'Falta algo:\n'+faults.get(o.key).join('\n'):'Todo correcto'" :aria-label="faults.get(o.key).length?'Falta algo: '+faults.get(o.key).join(' '):'Todo correcto'">{{faults.get(o.key).length?'!':''}}</i>
                <b>{{posicion(route,o.key)}}</b><span><strong :class="{blank:!faseDe(o,shop)}"><Fase :from="origenFase(o,route.source)"/>{{tituloDe(o,shop)||'Sin fase'}}</strong><small v-if="o.titulo&&o.titulo!==faseDe(o,shop)">Fase {{faseDe(o,shop)||'sin elegir'}}</small><small>{{[shop?.centers.find(c=>c.id===o.centerId)?.name,shop?.centers.flatMap(c=>c.machines).find(m=>m.id===o.machineId)?.name].filter(Boolean).join(', ')}}<em v-if="faltaCentro(o,shop)">{{o.centerId?'Centro sin máquinas':'Falta el centro'}}</em></small>
                  <small v-if="!faltaCentro(o,shop)&&faults.get(o.key).length"><em class="first">{{faults.get(o.key)[0].split(". ")[0].replace(/\.$/,"")}}</em></small>
                  <small class="t">{{o.setup===null?'—':fig(o.setup)}} + {{o.unit===null?'—':fig(o.unit)}} min/ud. <Origen v-if="o.basis?.unit" :basis="o.basis.unit" brief/><template v-if="costeOperacion(o,shop,lot).cost!==null">{{money(costeOperacion(o,shop,lot).cost)}}</template></small>
                  <small v-if="o.after.length&&!(o.after.length===1&&posicion(route,o.after[0])===posicion(route,o.key)-10)">Tras {{o.after.map(k=>posicion(route,k)).sort((a,b)=>a-b).join(', ')}}</small><small v-else-if="!o.after.length&&posicion(route,o.key)>10">En paralelo desde el principio</small></span>
                <Button v-if="!locked" icon="pi pi-ellipsis-v" text rounded size="small" severity="secondary" :aria-label="'Acciones de la operación '+posicion(route,o.key)" aria-haspopup="true" @click.stop="dots($event,o.key)"/></div>
              <p v-if="origins.length" class="legend"><Fase v-for="k in origins" :key="k" :from="k" text/></p>
              <p v-if="!route.operations.length" class="none">Sin operaciones todavía.</p>
              <div v-if="!locked" class="more"><Button label="Añadir operación" icon="pi pi-plus" outlined size="small" @click="add"/><Button label="Copiar de otra ruta" icon="pi pi-copy" text size="small" @click="likes"/></div>
            </div>
            <div class="edit"><Message v-if="op&&!route.applied&&faltaCentro(op,shop)" severity="warn" icon="pi pi-exclamation-triangle" class="fix"><template v-if="placeOf"><b>{{placeOf.name}}</b> no tiene ninguna máquina activa. {{can(PERM.MANUFACTURING_MACHINES)?'Da de alta una, aunque sea un puesto o una mesa de trabajo, o elige otro centro.':'Elige otro centro, o pide a quien lleve las máquinas que dé de alta una.'}}</template><template v-else>Elige en qué centro se hace esta operación.</template>
              <span class="acts"><Button v-if="placeOf&&can(PERM.MANUFACTURING_MACHINES)" label="Crear máquina en este centro" icon="pi pi-plus" size="small" severity="warn" @click="ask('machine')"/><Button :label="placeOf?'Elegir otro centro':'Elegir centro'" icon="pi pi-building" size="small" outlined severity="warn" @click="visit({tab:'ops',op:op.key})"/></span></Message>
            <Message v-if="op&&!route.applied&&route.source==='IA'&&interna(op)" severity="warn" icon="pi pi-pencil" class="fix"><b>Las instrucciones llaman «{{interna(op)}}» a un componente.</b> Es un nombre interno de la IA{{refs?.[interna(op)]?': se refiere a '+refs[interna(op)]:''}}. El taller no lo entendería.
              <span class="acts"><Button v-if="refs?.[interna(op)]" :label="(route.approved?'Volver a editar y poner ':'Poner ')+refs[interna(op)]" icon="pi pi-check" size="small" severity="warn" @click="translate"/><Button v-else-if="!locked" label="Ir a las instrucciones" icon="pi pi-arrow-down" size="small" outlined severity="warn" @click="write"/></span></Message>
            <Message v-if="others.length" severity="warn" icon="pi pi-exclamation-triangle" class="fix"><b>Falta en esta operación</b><ul class="others"><li v-for="x in others" :key="x">{{x}}</li></ul></Message>
            <Message v-if="op&&extra.has(op.key)" severity="warn" icon="pi pi-clone" class="fix"><b>Esta operación puede sobrar.</b> {{extra.get(op.key)}} Dejarla añade una orden de trabajo, tiempo y coste. Consérvala solo si hay que grabar, marcar o colocar algo en la pieza.
              <span class="acts"><Button :label="route.approved?'Volver a editar y quitarla':'Quitar la operación'" icon="pi pi-trash" size="small" severity="warn" :disabled="route.operations.length<2" @click="settle(op)"/><Button v-if="!route.approved" label="Es trabajo físico, dejarla" icon="pi pi-wrench" size="small" outlined severity="warn" @click="settle(op,true)"/></span></Message>
            <Operacion v-if="op" :key="op.key" :route="route" :operation="op" :shop="shop" :parts="parts" :locked="locked" :canCenter="can(PERM.MANUFACTURING_WORK_CENTERS)" :canMachine="can(PERM.MANUFACTURING_MACHINES)" :canPhases="can(PERM.MANUFACTURING_PHASES)" @resource="ask"/><p v-else class="none">Elige una operación.</p></div>
          </div>
          <div v-if="!route.applied&&!route.approved" class="approve">
            <details v-if="check.stop.length||check.warn.length"><summary><i :class="check.stop.length?'pi pi-times-circle':'pi pi-info-circle'"></i>{{check.stop.length?(check.stop.length===1?'Falta 1 cosa':'Faltan '+check.stop.length+' cosas')+' para aprobarla':check.warn.length===1?'1 aviso':check.warn.length+' avisos'}}</summary><ul><li v-for="x in check.stop" :key="x" class="stop">{{x}}</li><li v-for="x in check.warn" :key="x">{{x}}</li></ul></details>
            <span v-else class="fine"><i class="pi pi-check-circle"></i>Todo definido.</span>
            <Button v-if="homeless.length&&!check.stop.length" label="Aprobar solo para borrador" icon="pi pi-verified" outlined :disabled="!shop" @click="approve"/><Button v-else label="Aprobar ruta" icon="pi pi-verified" :disabled="!!check.stop.length||!shop" @click="approve"/></div>
        </template>
      </TabPanel>
      <TabPanel value="raw"><Materias :session="session" :node="n" :parts="parts" :options="options" :advice="advice" :shop="shop" :dry="dry" :aside="wanted.aside" :kind="session.tipo" :listed="conLista(item)" :locked="fixed" :reopens="!!route?.approved&&!route.applied" @reopen="route.approved=false"/></TabPanel>
      <TabPanel value="ai"><Asesor :matches="matches" :session="session" :node="n" :title="title" :shop="shop" :parts="parts" v-model:lot="lot" :route="route" :check="check" @answer="x=>{latest=x}" :locked="locked" @use="useAlternative" @materials="tab='raw'"/></TabPanel>
      <TabPanel value="out"><Maquinaria v-if="tab==='out'" :session="session" :node="n" :shop="shop" :lot="lot" :locked="!!route?.applied"/></TabPanel>
    </TabPanels>
  </Tabs>
  <Menu ref="menu" :model="items" popup appendTo="body"/>
  <Recurso ref="resource" :canPhases="can(PERM.MANUFACTURING_PHASES)" @created="created" @changed="t=>{note=t||'';emit('reload')}"/>
  <Dialog appendTo="self" v-model:visible="copying" modal class="kiwik-dialog" header="Rutas de artículos parecidos" :draggable="false" :style="{width:'680px',maxWidth:'95vw'}">
    <p v-if="!similar&&!failed"><i class="pi pi-spin pi-spinner"></i> Buscando…</p>
    <p v-else-if="failed">No se han podido consultar. Comprueba la conexión y vuelve a abrirlo.</p>
    <p v-else-if="!similar.length">Ningún artículo de su clase, ni con una descripción parecida, tiene una ruta vigente.</p>
    <div v-for="r in similar||[]" :key="r.revisionId" class="like"><span><b>{{r.code}}</b> {{r.description}}<small>{{r.why}}. La usa {{r.products}}. {{r.operations.length===1?'1 operación':r.operations.length+' operaciones'}}: {{r.operations.map(o=>o.phase).join(', ')}}.</small></span><Button label="Copiar" icon="pi pi-copy" size="small" outlined @click="copy(r)"/></div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button text severity="secondary" label="Cerrar" @click="copying=false"/></div></div></template>
  </Dialog>
</template>
<style scoped>
.choose{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-content:center;max-width:820px;margin:auto;padding:24px 8px}
.choose>button,.choose>button:not(:disabled):hover{display:grid;align-content:start;justify-items:start;gap:7px;padding:22px;border:1px solid #d5e5ac;border-radius:13px;background:#fbfcf8;color:#213342;text-align:left}
.choose>button:hover{border-color:#9cc10a;background:#f1f7e2}
.choose i{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:#e4f0cc;color:#3f5c00;font-size:18px}.choose b{font-size:16px}.choose span{color:#576c81;font-size:13.5px;font-weight:400}.choose p{grid-column:1/-1;margin:0;text-align:center}
.route{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%}
.route :deep(.p-tab){display:flex;align-items:center;gap:8px;padding:10px 14px;font-size:13.5px}
.route :deep(.p-tabpanel){padding:0}
.route :deep(.p-tabpanels){flex:1;min-height:0;padding:14px 4px 2px;overflow:auto;scrollbar-width:thin}
.top-note{margin-bottom:11px}.top-note :deep(.p-message-text){display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}
.head{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px 13px;margin-bottom:12px}.head .entry{flex:1 1 190px}.head .grow2{flex:2 1 260px}.head .lot{flex:0 0 125px}
.entry{min-width:0}.entry label{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
.head dl{display:flex;gap:20px;margin:0;padding:0 4px 3px}dt{font-size:12px;color:#576c81}dd{margin:0;font-size:16px;font-weight:700;color:#274632;font-variant-numeric:tabular-nums;white-space:nowrap}
.work{display:grid;grid-template-columns:minmax(240px,4fr) minmax(0,8fr);gap:14px;align-items:start}
.steps{display:grid;gap:10px;padding:0 9px 0 0;position:sticky;top:0}
.loose{margin-bottom:11px}.loose :deep(.p-message-text){flex:1;min-width:0}.loose ul{list-style:none;margin:7px 0 0;padding:0}.loose li{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:7px 0;border-top:1px solid #f0dfae}.loose li>span{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}.loose small{display:block;color:#6b5a2a}.loose .p-select{flex:0 1 250px}
.fix{margin-bottom:12px}.others{margin:5px 0 0;padding-left:18px}
/* El amarillo de PrimeVue sobre amarillo no se lee. */
.route :deep(.p-message-warn .p-message-text){color:#6b4a00}
.fix .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px}
/* En la esquina: se ve igual en la elegida, que tapa el fondo naranja. */
.mark{position:absolute;top:-10px;right:-9px;display:grid;place-items:center;width:26px;height:26px;border:2px solid #fff;border-radius:50%;box-shadow:0 1px 4px rgb(33 51 66/.28);color:#fff;font-size:12px;font-style:normal;font-weight:700;line-height:1;cursor:help}.mark.ko{font-size:16px}.mark.ok{background:#2f9e63}.mark.ko{background:#d97a00}
.step{position:relative;display:flex;align-items:flex-start;gap:10px;padding:9px 6px 9px 11px;border:1px solid #e1e9d8;border-radius:10px;background:#fff;cursor:pointer}.step:hover{background:#f8fce8}.step.homeless{border-color:#f0c98a;background:#fffaf1}.step em{display:inline-flex;align-items:center;gap:5px;margin-left:6px;color:#a35a00;font-style:normal;font-weight:600}.step em.first{margin-left:0}.step.on{border-color:#9cc10a;background:#f1f7e2;box-shadow:inset 3px 0 #9cc10a}
.step>b{min-width:24px;color:#576c81;font-variant-numeric:tabular-nums}.step>span{flex:1;min-width:0}.step strong{display:flex;align-items:flex-start;gap:7px;line-height:21px;font-size:13.5px;color:#213342;overflow-wrap:anywhere}.blank{font-weight:400!important;color:#945c00!important}.step .t{display:flex;flex-wrap:wrap;align-items:center;gap:3px 8px;font-variant-numeric:tabular-nums}
.legend{display:flex;flex-wrap:wrap;gap:4px 14px;margin:2px 0 0;padding:0 3px}
.more{display:flex;flex-wrap:wrap;gap:6px}.none{margin:0;padding:14px}
.approve{position:sticky;bottom:-2px;z-index:2;display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-top:13px;padding:11px 3px 3px;border-top:1px solid #e1e9d8;background:#fff}
.approve summary{display:flex;align-items:center;gap:8px;margin:0;padding:7px 0;cursor:pointer;font-weight:600;color:#6b4a00}.approve .pi-times-circle{color:#b33530}.approve ul{max-height:130px;margin:3px 0 0;padding-left:26px;overflow:auto;font-size:13px}.stop{color:#a32c27}.fine{display:flex;gap:8px;align-items:center;padding:7px 0;color:#1b6a43;font-weight:600}
.like{display:flex;align-items:center;gap:14px;padding:11px 2px;border-top:1px solid #edf1ec}.like>span{flex:1;min-width:0}
@media(max-width:900px){.work{grid-template-columns:minmax(0,1fr)}.steps{position:static}}
@media(max-width:620px){.choose{grid-template-columns:minmax(0,1fr)}.route :deep(.p-tab){padding:9px 10px}}
</style>
