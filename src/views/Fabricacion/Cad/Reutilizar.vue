<script setup>
import {computed,onBeforeUnmount,ref,watch} from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import RadioButton from 'primevue/radiobutton'
import Select from 'primevue/select'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import GenericDataTable from '@/components/shared/GenericDataTable.vue'
import {articleSituation,cadProblem,listDossiers} from './consulta'
import {leerAnterior,prepararActual} from './anterior.js'
import {SALIDAS,SITUACIONES,comparar,decidir,esperando,heredar,porDecidir,recuento} from './reuso.mjs'
/** Partir de un expediente anterior: qué es igual, qué cambia y qué se hace con lo que cambia. Nada se copia hasta pulsar, y el anterior solo se lee. */
const props=defineProps(['visible','session','cat','matches','options','found','catalogued'])
const emit=defineEmits(['update:visible','previous','piece'])
const list=ref(null),from=ref(null),before=ref(null),result=ref(null),problem=ref(''),loading=ref(false),facts=ref(new Map()),mark=ref(''),chosen=ref(null)
const base=computed(()=>props.session.base)
const lifetime=new AbortController()
onBeforeUnmount(()=>lifetime.abort())
let turn=0
watch(()=>props.visible,async v=>{
  if(!v)return
  const mine=++turn
  problem.value='';mark.value='';chosen.value=null;result.value=null;before.value=null;from.value=null
  if(base.value){await situation(base.value.rows);if(mine===turn)next();return}
  list.value=props.found?.length?props.found:null
  if(!list.value)try{
    const [open,gone]=await Promise.all([listDossiers(false,lifetime.signal),listDossiers(true,lifetime.signal)])
    if(mine!==turn)return
    // Los desechados sin aplicar no valen de punto de partida.
    list.value=[...open,...gone.filter(r=>r.proposalId)].filter(r=>r.id!==props.session.remote?.id&&r.sourceHash).sort((a,b)=>!!b.proposalId-!!a.proposalId)
  }catch(e){if(mine===turn){list.value=[];problem.value=cadProblem(e).message}}
  if(mine===turn&&props.found?.length)from.value=props.found[0].id
},{immediate:true})
const row=computed(()=>list.value?.find(r=>r.id===from.value))
watch(from,async id=>{
  result.value=null;before.value=null;mark.value=''
  if(!id)return
  const mine=++turn
  loading.value=true;problem.value=''
  try{
    await prepararActual(props.session)
    const read=await leerAnterior(row.value,lifetime.signal)
    if(mine!==turn)return
    const r=comparar(props.session,read.old)
    await situation(r.rows,read.old)
    if(mine!==turn)return
    before.value=read.old
    result.value=r
  }catch(e){if(mine===turn&&!lifetime.signal.aborted)problem.value=e?.response?cadProblem(e).message:e?.message||'No se ha podido leer el expediente.'}
  finally{if(mine===turn)loading.value=false}
})
/** Qué tiene vigente y qué en borrador cada artículo, y quién más lo usa. */
async function situation(rows,old){
  const ids=[...new Set(rows.map(r=>link(r,old)).filter(Boolean))]
  try{facts.value=ids.length?new Map((await articleSituation(ids,lifetime.signal)).map(x=>[x.id,x])):new Map()}catch{facts.value=new Map()}
}
const link=(r,old=before.value)=>r.link||(r.from?old?.nodes.get(r.from)?.link:null)||(r.id?props.matches.get(r.id)?.item?.id:null)
const article=r=>props.cat.rows.find(x=>x.id===link(r))
const rows=computed(()=>base.value?.rows||result.value?.rows||[])
const totals=computed(()=>recuento(rows.value))
const order=['modificada','dudosa','nueva','retirada','igual']
const shown=computed(()=>rows.value.filter(r=>!mark.value||r.status===mark.value).map((r,i)=>({...r,key:(r.id||'x')+':'+(r.from||i),r})).sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)))
const exact=computed(()=>!!result.value?.same)
const draft=x=>x.published?'vigente':'borrador'
const has=r=>{
  const f=facts.value.get(link(r)),out=[]
  if(f?.list)out.push({text:'Lista '+f.list.revision+', '+draft(f.list),ok:f.list.published})
  if(f?.route)out.push({text:'Ruta '+f.route.name+', '+draft(f.route),ok:f.route.published})
  if(f?.controls.length)out.push({text:f.controls.length===1?'1 control propio':f.controls.length+' controles propios',ok:true,title:f.controls.join(', ')})
  return out
}
/** Otros productos que montan este artículo, sin contar el propio diseño anterior. */
const users=r=>(facts.value.get(link(r))?.usedIn||[])
const inherited=ref(0)
function inherit(){
  const {id,reference,proposalId}=row.value
  heredar(props.session,before.value,result.value.rows,props.cat,{id,reference,approved:!!proposalId})
  inherited.value=result.value.rows.filter(r=>r.status==='igual').length
  if(!open.value.length)return emit('update:visible',false)
  mark.value=''
  next()
}
// ---- Decidir lo que cambia
const open=computed(()=>base.value?porDecidir(props.session):[])
const waits=r=>base.value?esperando(props.session,r):[]
const answer=ref(''),reason=ref(''),wrong=ref('')
function pick(r){
  if(!base.value||!r?.before)return
  chosen.value=r
  answer.value=r.decision||''
  reason.value=r.decision==='misma'?r.reason||'':''
  wrong.value=''
}
function next(){const r=open.value.find(x=>!waits(x).length);if(r)pick(r);else chosen.value=null}
const choices=computed(()=>SALIDAS.map(o=>({...o,off:o.value!=='nuevo'&&!(chosen.value&&article(chosen.value))})))
function accept(){
  try{decidir(props.session,chosen.value,answer.value,props.cat,{reason:reason.value,options:props.options})}catch(e){wrong.value=e.message;return}
  next()
}
const says=r=>r.drift?.length?r.drift.join('. '):r.status==='igual'?'':r.status==='nueva'?'No estaba en el anterior':r.status==='retirada'?'Ya no está. Su artículo no cambia':r.changes.join('. ')||r.unsure
const verdict=r=>{
  if(!r.id)return null
  if(r.decision)return {value:r.auto?'Sigue siendo el mismo':{misma:'Sirve la misma',revision:'Nueva revisión',nuevo:'Artículo nuevo'}[r.decision],severity:'success'}
  if(r.status==='nueva')return base.value?{value:'Se decide en Estructuras',severity:'info'}:null
  if(r.status==='igual')return base.value?r.drift?.length?{value:'Su ficha ha cambiado',severity:'warn'}:{value:'Reutilizada',severity:'success'}:null
  if(!r.before)return null
  return waits(r).length?{value:'Espera a '+waits(r).map(x=>x.name).join(', '),severity:'secondary'}:open.value.includes(r)?{value:'Por decidir',severity:'warn'}:{value:'Decidido en Estructuras',severity:'success'}
}
const menu=ref(),picked=ref(null)
const items=computed(()=>[
  ...picked.value?.before?[{label:picked.value.decision?'Cambiar la decisión':'Decidir',icon:'pi pi-sliders-h',disabled:!!waits(picked.value).length,command:()=>pick(picked.value)}]:[],
  {label:'Ver en Estructuras',icon:'pi pi-sitemap',disabled:!picked.value?.id,command:()=>emit('piece',picked.value.id)}
])
const day=v=>new Date(v).toLocaleDateString('es-ES')
const about=r=>[r.proposalId?'Aprobado':'En curso, sin aprobar',r.sameFiles?r.sameFiles+(r.sameFiles===1?' archivo igual':' archivos iguales'):'',day(r.updatedAt)].filter(Boolean).join(', ')
const choicesFrom=computed(()=>(list.value||[]).map(r=>({...r,label:r.reference+(r.revision?' Rev. '+r.revision:''),about:about(r)})))
</script>
<template>
  <Dialog appendTo="self" :visible="visible" modal class="kiwik-dialog" :header="base?'Comparar con el anterior':'Partir de un expediente anterior'" :draggable="false" :style="{width:'1180px',maxWidth:'97vw'}" @update:visible="v=>emit('update:visible',v)">
    <div class="reuse">
      <p v-if="base" class="lead">{{session.ref}} parte de <b>{{base.reference}}</b>. Lo que es igual ya está decidido.</p>
      <template v-else>
        <div class="source"><label for="cad-origin">Expediente anterior</label>
          <Skeleton v-if="!list" height="40px"/>
          <Select v-else v-model="from" inputId="cad-origin" :options="choicesFrom" optionLabel="label" optionValue="id" :filter="choicesFrom.length>6" filterPlaceholder="Buscar" placeholder="Elige de cuál partir" emptyMessage="No hay ningún expediente anterior con un conjunto" fluid>
            <template #option="{option}"><div class="choice"><b>{{option.label}}</b><small>{{option.about}}</small></div></template></Select></div>
        <div v-if="loading" class="waiting"><Skeleton v-for="i in 5" :key="i" height="42px"/></div>
        <Message v-else-if="exact" severity="success" icon="pi pi-check-circle"><b>{{result.files?'Son exactamente los mismos archivos.':'No hay ninguna diferencia.'}}</b> {{row.proposalId?'Se reutilizan sus decisiones, y no se crea ningún artículo, lista ni ruta que ya exista.':'Se copian sus decisiones, pero nadie las ha aprobado: habrá que validarlas.'}}</Message>
        <Message v-else-if="result&&!row.proposalId" severity="warn" icon="pi pi-exclamation-triangle">Ese expediente está en curso: sus decisiones se copian, pero habrá que validarlas.</Message>
      </template>
      <Message v-if="problem" severity="error">{{problem}}</Message>
      <template v-if="rows.length">
        <section v-if="chosen" class="decision">
          <h4><i class="pi pi-sliders-h"></i>¿Qué se hace con {{chosen.name}}?</h4>
          <p>{{says(chosen)}}.</p>
          <div class="answers">
            <label v-for="o in choices" :key="o.value" :class="{on:answer===o.value,off:o.off}" :for="'cad-out-'+o.value"><RadioButton v-model="answer" :inputId="'cad-out-'+o.value" :value="o.value" :disabled="o.off"/><span><b>{{o.label}}</b><small>{{o.help}}</small></span></label>
          </div>
          <Message v-if="answer==='revision'&&users(chosen).length" severity="warn" icon="pi pi-share-alt">{{article(chosen)?.code}} se monta en {{users(chosen).slice(0,6).join(', ')}}{{users(chosen).length>6?' y '+(users(chosen).length-6)+' más':''}}. Con otra revisión, el cambio les llega a todos.</Message>
          <div v-if="answer" class="why"><label for="cad-out-why">{{answer==='misma'?'Por qué sirve la misma':'Motivo (opcional)'}}</label><InputText id="cad-out-why" v-model="reason" :invalid="!!wrong" fluid/></div>
          <p v-if="answer==='nuevo'" class="tip"><i class="pi pi-info-circle"></i>Se propone con los datos y el proceso de la anterior, sin aprobar. {{chosen.id===session.root?'Repasa':'Pon su código y repasa'}} los datos en Estructuras.</p>
          <p v-if="wrong" class="wrong" role="alert">{{wrong}}</p>
          <Button label="Aplicar la decisión" icon="pi pi-check" size="small" :disabled="!answer" @click="accept"/>
        </section>
        <Message v-else-if="base&&!open.length" severity="success" icon="pi pi-check-circle">Todos los cambios están decididos.</Message>
        <div class="marks" role="group" aria-label="Filtrar por situación">
          <button type="button" :aria-pressed="!mark" @click="mark=''">Todas <b>{{rows.length}}</b></button>
          <button v-for="(v,k) in SITUACIONES" v-show="totals[k]" :key="k" type="button" :class="v.tone" :aria-pressed="mark===k" @click="mark=mark===k?'':k"><i :class="v.icon"></i>{{{igual:'Iguales',modificada:'Modificadas',dudosa:'Sin comprobar',nueva:'Nuevas',retirada:'Retiradas'}[k]}} <b>{{totals[k]}}</b></button>
        </div>
        <GenericDataTable class="grid-reuse" :localRows="shown" dataKey="key" :showPaginator="shown.length>25" :pageSize="25" :pageSizeOptions="[25,50,100]">
          <Column header="Pieza" field="name" style="min-width:190px"><template #body="{data}"><b class="piece">{{data.name}}</b><Tag :value="SITUACIONES[data.status].label" :severity="SITUACIONES[data.status].tone" :icon="SITUACIONES[data.status].icon" class="state"/></template></Column>
          <Column header="Qué cambia" style="min-width:230px"><template #body="{data}"><span :class="{alert:data.drift?.length}">{{says(data)||'Nada'}}</span></template></Column>
          <Column header="En KiwiKERP" style="min-width:250px"><template #body="{data}">
            <template v-if="article(data)"><b>{{article(data).code}}</b><small v-for="h in has(data)" :key="h.text" :title="h.title"><i :class="h.ok?'pi pi-check-circle':'pi pi-file-edit'"></i>{{h.text}}</small></template><span v-else class="none">Sin artículo</span></template></Column>
          <Column v-if="base" header="Decisión" style="width:190px"><template #body="{data}"><Tag v-if="verdict(data.r)" :value="verdict(data.r).value" :severity="verdict(data.r).severity"/></template></Column>
          <Column v-if="base" header="Acciones" style="width:90px"><template #body="{data}"><Button icon="pi pi-ellipsis-v" text rounded severity="secondary" :disabled="!data.id" :aria-label="'Acciones de '+data.name" aria-haspopup="true" @click.stop="picked=data.r;menu.toggle($event)"/></template></Column>
        </GenericDataTable>
        <Menu ref="menu" :model="items" popup appendTo="body"/>
      </template>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" :label="base?'Cerrar':found?.length?'Empezar de cero':'Cancelar'" @click="emit('update:visible',false)"/>
      <Button v-if="!base&&exact&&row?.sameSource" outlined label="Abrir el anterior" icon="pi pi-folder-open" @click="emit('previous',row)"/>
      <Button v-if="!base" label="Reutilizar sus decisiones" icon="pi pi-clone" :disabled="!result||!catalogued" :loading="loading||!!result&&!catalogued" @click="inherit"/>
    </div></div></template>
  </Dialog>
</template>
<style scoped>
.reuse{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.lead{margin:0}
.source{display:grid;gap:5px;max-width:560px}
.source label,.why label{font-size:12px;font-weight:600;color:#576c81}
.choice small{display:block}
.waiting{display:grid;gap:8px}
.marks{display:flex;flex-wrap:wrap;gap:8px}
button[type=button][aria-pressed]{display:inline-flex;align-items:center;gap:7px;padding:5px 12px;border:1px solid #dce5d2;border-radius:16px;background:#fff;cursor:pointer}
button[type=button][aria-pressed=true]{border-color:#8fb800;background:#eff6e2}
.grid-reuse{height:auto;max-height:42vh}
.grid-reuse :deep(tbody td){vertical-align:top}
.grid-reuse :deep(small){display:flex;align-items:center;gap:6px;margin-top:3px}
.reuse :deep(.p-tag-icon){margin-right:5px}
.state{display:inline-flex;margin-left:0;margin-top:4px}
.piece{display:block}
.alert{color:#8a5a00}
.none{color:#66788a}
.decision{display:grid;gap:10px;padding:14px 16px;border:1px solid #e0d6a8;border-radius:10px;background:#fffdf3}
.decision h4{display:flex;align-items:center;gap:8px;margin:0;font-size:15px}
.decision p{margin:0}
.decision>.p-button{justify-self:start}
.answers{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}
.answers label{display:flex;gap:10px;padding:10px 12px;border:1px solid #dce1e6;border-radius:9px;background:#fff;cursor:pointer}
.answers label.on{border-color:#8fb800;box-shadow:0 0 0 1px #8fb800}
.answers label.off{opacity:.55;cursor:default}
.answers small{display:block;margin-top:2px}
.why{display:grid;gap:5px}
.tip{display:flex;gap:7px;color:#576c81}
.wrong{color:#b33530}
</style>
