<script setup>
import {computed,onBeforeUnmount,reactive,ref,watch} from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Textarea from 'primevue/textarea'
import Origen from './Origen.vue'
import {cadProblem,readSuggestion,suggestRoute} from './consulta'
import Fase from './Fase.vue'
import {tituloDe,alternativaDe,recomendadas,titular,costeOperacion,deFicha,depurar,series,faseDe,legible,origenFase,pendientes,totales} from './ruta.mjs'
import {medir} from './medir.js'
/** Propuesta de la IA: qué se envía, qué ha encontrado y sus alternativas. Elegir una la copia al borrador; nada queda aprobado. */
const props=defineProps(['session','node','title','shop','parts','lot','locked','matches','route','check'])
const emit=defineEmits(['use','answer','update:lot','materials'])
const n=computed(()=>props.node),ai=computed(()=>props.shop?.ai)
const drawings=computed(()=>props.session.docs.filter(d=>d.type==='pdf'&&!d.error&&d.hash).map(d=>({hash:d.hash,name:d.name,saved:props.session.remote?.files?.includes(d.hash),mine:d.name.toUpperCase().includes(String(props.title).toUpperCase())})).sort((a,b)=>b.mine-a.mine))
const form=reactive({documents:[],notes:''}),problem=ref(''),asking=ref(false),answer=ref(null)
let timer=null,gone=false
const dossier=computed(()=>props.session.remote?.id)
const running=computed(()=>asking.value||answer.value?.status==='RUNNING')
const result=computed(()=>answer.value?.status==='DONE'?answer.value.result:null)
watch(result,r=>emit('answer',r&&{...r,id:answer.value.id}))
function take(a){
  if(gone)return
  answer.value=a
  clearTimeout(timer)
  if(a.status==='RUNNING')timer=setTimeout(poll,3000)
  else if(a.status==='ERROR')problem.value=a.error
}
async function poll(){
  const id=props.session.ia?.[n.value.id]
  if(!id||!dossier.value)return
  try{take(await readSuggestion(dossier.value,id))}
  catch(e){if(e?.response?.status===404)answer.value=null;else if(!gone)timer=setTimeout(poll,8000)}
}
poll()
onBeforeUnmount(()=>{gone=true;clearTimeout(timer)})
const kept=computed(()=>deFicha(n.value,props.matches?.get(n.value.id)))
async function ask(){
  asking.value=true;problem.value=''
  try{
    const geometry=await medir(props.session,n.value)
    const a=await suggestRoute(dossier.value,{partId:n.value.id,code:props.title,description:n.value.description,classId:n.value.alta?.classId||null,technicalClass:n.value.classification,tracking:kept.value?.tracking||n.value.tracking,productId:kept.value?.id||null,labels:series(n.value,kept.value).serial?series(n.value,kept.value).labels:null,material:n.value.aleacion,notes:form.notes,assembly:props.parts.some(p=>!p.raw),
      annualUnits:n.value.anual||null,lotSize:props.lot||null,geometry,components:props.parts.map(p=>({id:p.id,code:p.code,description:p.description,quantity:p.quantity,mode:p.mode})),documents:form.documents})
    props.session.ia={...props.session.ia,[n.value.id]:a.id}
    take(a)
  }catch(e){problem.value=cadProblem(e).message.replace(' No se ha guardado nada.','')}
  finally{asking.value=false}
}
const open=ref(0),again=ref(false)
watch(()=>answer.value?.id,()=>{open.value=0;again.value=false})
const rows=computed(()=>(result.value?.alternatives||[]).map((raw,index)=>{
  const a=depurar(raw,props.shop,n.value,kept.value,{parts:props.parts,raws:result.value.materials})
  const sum=totales(a.operations,props.shop,lotSize.value),most=Math.max(...a.operations.map(o=>costeOperacion(o,props.shop,lotSize.value).minutes),0.0001)
  return {...a,index,sum,operations:a.operations.map(o=>{
    const center=props.shop?.centers.find(c=>c.id===o.centerId),machine=center?.machines.find(m=>m.id===o.machineId),minutes=costeOperacion(o,props.shop,lotSize.value).minutes
    return {...o,center,machine,minutes,share:minutes*100/most,missing:legible(o.missing,a.operations,props.shop)}
  })}
}))
const lotSize=computed(()=>props.lot||1)
const now=computed(()=>rows.value[open.value])
/** Lo mejor solo se marca si todas las alternativas tienen el dato completo. */
const best=computed(()=>{
  const all=rows.value,pick=(ok,v)=>all.length>1&&all.every(ok)?Math.min(...all.map(v)):null
  return {minutes:pick(r=>!r.sum.noTime,r=>r.sum.minutes),cost:pick(r=>r.sum.cost!==null&&!r.sum.missing,r=>r.sum.cost),setup:pick(()=>true,r=>r.sum.setup)}
})
const guessed=computed(()=>now.value&&now.value.sum.proven===0)
/** «No listan una máquina concreta» ya está dicho, operación por operación, en lo que hay que resolver. */
const SIN_MAQUINA=/\bno (lista|tiene|indica|hay|consta)n?\b.{0,25}m[aá]quina/i
/** Lo que hay que resolver si se elige esta, sin repetir. */
const todo=computed(()=>{
  const r=now.value
  if(!r)return {resources:[],risks:[]}
  const {resources,notes}=pendientes(r.operations,r.warnings,props.shop)
  return {resources,risks:[...notes,...r.risks.filter(x=>!(resources.some(t=>/máquina/.test(t))&&SIN_MAQUINA.test(x))).map(x=>legible(x,r.operations,props.shop))]}
})
/** La que se está viendo es la que se copió a la ruta: lo que falta se lee de la ruta de ahora, no de cuando se propuso. */
const inUse=computed(()=>props.route?.source==='IA'&&props.route.suggestionId===answer.value?.id&&props.route.operations.length>0&&alternativaDe(props.route,rows.value)===open.value)
const live=computed(()=>inUse.value?[...props.check.stop,...props.check.warn.filter(w=>!/tiempos? (es|son) (una )?estimaci/.test(w))]:[])
/** Solo la materia prima de la alternativa que se está viendo. */
const raw=computed(()=>{
  if(!result.value||!now.value)return []
  return recomendadas({...result.value,id:answer.value.id},{source:'IA',suggestionId:answer.value.id,alternativa:open.value,operations:inUse.value?props.route.operations:now.value.operations.map(o=>({...o,fisica:o.physical}))},n.value,series(n.value,kept.value)).show
})
const fig=(v,d=2)=>Number(v).toLocaleString('es-ES',{maximumFractionDigits:d}),money=v=>Number(v).toLocaleString('es-ES',{style:'currency',currency:'EUR'})
</script>
<template>
  <div class="advisor">
    <Message v-if="ai&&!ai.ready" severity="secondary" icon="pi pi-info-circle">{{ai.reason}} Puedes definir la ruta a mano.</Message>
    <section v-else-if="!running&&(!result||again)" class="ask">
      <h4><i class="pi pi-sparkles"></i>{{result?'Pedir otra propuesta':'Qué le cuentas a la IA'}}</h4>
      <div class="fields">
        <div class="entry"><label for="cad-ai-mat">Material, si lo sabes</label><InputText id="cad-ai-mat" v-model="n.aleacion" maxlength="200" placeholder="Aluminio 6082, tubo estirado…" fluid/></div>
        <div class="entry"><label for="cad-ai-year">Unidades al año</label><InputNumber inputId="cad-ai-year" v-model="n.anual" :min="0" locale="es-ES" placeholder="Sin indicar" fluid/></div>
        <div class="entry"><label for="cad-ai-lot">Unidades por lote</label><InputNumber inputId="cad-ai-lot" :modelValue="lot" :min="1" locale="es-ES" fluid @update:modelValue="v=>emit('update:lot',v)"/></div>
        <div class="entry wide"><label for="cad-ai-notes">Algo más que deba tener en cuenta</label><Textarea id="cad-ai-notes" v-model="form.notes" rows="2" autoResize maxlength="1500" placeholder="Acabados, tolerancias críticas, utillaje que ya existe…" fluid/></div>
      </div>
      <div v-if="drawings.length" class="docs"><label>Planos que puede leer</label>
        <label v-for="d in drawings" :key="d.hash" class="doc"><Checkbox v-model="form.documents" :value="d.hash" :disabled="!d.saved||form.documents.length>=4&&!form.documents.includes(d.hash)"/><span>{{d.name}}<small v-if="!d.saved">Todavía se está guardando</small></span></label></div>
      <p class="sends"><i class="pi pi-send"></i><span>Se envía a <b>{{ai?.provider||'la IA'}}</b>, el proveedor configurado por tu empresa: código y descripción de la pieza, medidas del 3D, componentes, tus fases, centros y máquinas, rutas parecidas{{form.documents.length?' y '+(form.documents.length===1?'el plano marcado':'los '+form.documents.length+' planos marcados'):''}}. No se envían precios, clientes ni nombres de operarios.</span></p>
      <div class="go"><Button :label="result?'Pedir otra':'Proponer ruta'" icon="pi pi-sparkles" :outlined="!!result" :disabled="!dossier||locked" @click="ask"/><Button v-if="result" label="Volver a la propuesta" text severity="secondary" @click="again=false"/><small v-if="!dossier">Espera a que se guarde el expediente.</small><small v-else-if="!form.documents.length&&drawings.length">Sin plano, el material y las tolerancias serán preguntas o suposiciones.</small></div>
    </section>
    <section v-if="running" class="wait" role="status"><i class="pi pi-sparkles"></i><div><b>Preparando la propuesta</b><small>Suele tardar uno o dos minutos. Puedes cerrar la ficha y seguir con otra pieza: quedará aquí.</small><ProgressBar mode="indeterminate"/></div></section>
    <Message v-if="problem&&!running" severity="error">{{problem}}</Message>

    <template v-if="result&&!running&&!again">
      <div class="lead"><p>{{result.summary}}</p><Button label="Pedir otra" icon="pi pi-refresh" text severity="secondary" size="small" :disabled="locked" @click="again=true"/></div>

      <div class="options" role="radiogroup" aria-label="Alternativas">
        <button v-for="(r,i) in rows" :key="i" type="button" role="radio" :aria-checked="open===i" class="option" @click="open=i">
          <span class="name"><i :class="open===i?'pi pi-check-circle':'pi pi-circle'"></i>{{r.name||'Alternativa '+(i+1)}}</span>
          <span class="keys">
            <span><small>Por unidad</small><b :class="{best:r.sum.minutes===best.minutes}">{{r.sum.noTime?'Incompleto':fig(r.sum.minutes,1)+' min'}}</b></span>
            <span><small>Preparación</small><b :class="{best:r.sum.setup===best.setup}">{{fig(r.sum.setup,0)}} min</b></span>
            <span><small>Coste por unidad</small><b v-if="r.sum.cost!==null&&!r.sum.missing" :class="{best:r.sum.cost===best.cost}">{{money(r.sum.cost)}}</b><b v-else class="none" :title="'Falta el coste por hora o el tiempo en '+r.sum.missing+' de '+r.sum.operations+' operaciones'">Sin calcular</b></span>
          </span>
          <span class="foot">{{r.sum.operations===1?'1 operación':r.sum.operations+' operaciones'}}<em :class="r.sum.proven?'ok':'ia'"><i v-if="!r.sum.proven" class="pi pi-sparkles"></i>{{r.sum.proven?r.sum.proven+' de '+r.sum.times+' tiempos acreditados':'Tiempos estimados por la IA'}}</em></span>
        </button>
      </div>

      <div v-if="now" class="plan">
        <div class="main">
        <section class="path">
          <div class="bar-title"><div><h4>{{now.name||'Alternativa '+(open+1)}}</h4><small>Lote de {{fig(lotSize)}}{{guessed?'. Todos los tiempos son estimaciones de la IA':''}}</small></div><span v-if="inUse" class="used"><i class="pi pi-check-circle"></i>Es tu ruta actual</span><Button :label="inUse?'Copiarla otra vez':'Usar esta ruta'" :icon="inUse?'pi pi-copy':'pi pi-check'" :outlined="inUse" :disabled="locked" @click="emit('use',now,answer.id)"/></div>
          <p v-if="now.rationale" class="why">{{now.rationale}}</p>
          <p v-if="inUse" class="why">Aquí ves lo que propuso la IA. Lo que hayas cambiado después está en Operaciones.</p>
          <div class="heads" aria-hidden="true"><span></span><span>Operación</span><span class="num">Preparación</span><span class="num">Por unidad</span></div>
          <ol>
            <li v-for="o in now.operations" :key="o.sequence">
              <span class="dot">{{o.sequence}}</span>
              <span class="what"><strong><Fase :from="origenFase(o,'IA')"/>{{tituloDe(o,shop)}}<em v-if="o.newPhase">Fase nueva</em></strong>
                <span class="where"><span v-if="o.center||!inUse" :class="{lack:!o.center}"><i class="pi pi-building"></i>{{o.center?.name||'Sin centro'}}</span><span v-if="o.machine"><i class="pi pi-cog"></i>{{o.machine.name}}</span><span v-else-if="o.center&&!inUse" class="lack"><i class="pi pi-cog"></i>{{o.center.machines.length?'Máquina sin elegir':'Centro sin máquinas'}}</span><span v-if="o.controls.length"><i class="pi pi-verified"></i>{{o.controls.length===1?'1 control':o.controls.length+' controles'}}</span></span>
                <span class="load" :title="fig(o.minutes)+' min por unidad, con su parte de preparación'"><i :style="{width:o.share+'%'}"></i></span></span>
              <span class="num time" :title="o.basis.setup?.reason">{{o.setup===null?'—':fig(o.setup)+' min'}}<Origen v-if="!guessed&&o.setup!==null" :basis="o.basis.setup" brief/></span>
              <span class="num time" :title="o.basis.unit?.reason">{{o.unit===null?'—':fig(o.unit)+' min'}}<Origen v-if="!guessed&&o.unit!==null" :basis="o.basis.unit" brief/></span>
            </li>
          </ol>
        </section>
        <div class="pair">
          <section v-if="result.questions.length" class="card"><h4><i class="pi pi-question-circle"></i>Preguntas para Ingeniería</h4><ul><li v-for="q in result.questions" :key="q">{{q}}</li></ul></section>
          <section v-if="result.readings.length" class="card"><h4><i class="pi pi-file-pdf"></i>Leído en los planos</h4><dl><template v-for="(r,i) in result.readings" :key="i"><dt>{{r.label}}</dt><dd :class="{unsure:r.basis==='ESTIMATE'}" :title="r.basis==='ESTIMATE'?'La cita no aparece en el texto del plano: compruébala.':'«'+r.quote+'», en '+r.document">{{r.value}}<i :class="r.basis==='ESTIMATE'?'pi pi-question-circle':'pi pi-check'"></i></dd></template></dl></section>
        </div>
        </div>

        <div class="aside">
          <section v-if="inUse" :class="['card',live.length?'warn':'own']"><h4><i :class="live.length?'pi pi-wrench':'pi pi-check-circle'"></i>{{live.length?'Pendiente ahora en tu ruta':'Tu ruta no tiene nada pendiente'}}</h4><ul v-if="live.length"><li v-for="x in live" :key="x">{{x}}</li></ul></section>
          <section v-else-if="todo.resources.length" class="card warn"><h4><i class="pi pi-wrench"></i>Por resolver si la eliges</h4><ul><li v-for="x in todo.resources" :key="x">{{x}}</li></ul></section>
          <section v-if="now.automatic?.length" class="card own"><h4><i class="pi pi-check-circle"></i>Ya lo hace KiwiKERP</h4><ul><li v-for="x in now.automatic" :key="x.name"><b>{{x.name}}</b>{{x.text}}</li><li v-for="x in now.moved" :key="x">{{x}}</li><li v-if="now.pending?.length&&!inUse" class="due"><b>Tendrás que decir en qué operación va</b>{{now.pending.map(x=>x.name).join(', ')}}</li></ul><small>No lleva operación, orden de trabajo, tiempo ni coste. Si hay un marcado o grabado físico, añádelo después a mano.</small></section>
          <section v-if="raw.length" class="card raw"><h4><i class="pi pi-box"></i>Materia prima que falta</h4><ul><li v-for="m in raw" :key="m.description">{{titular(m.description).title}}</li></ul><Button label="Revisarla en Materiales" icon="pi pi-arrow-right" iconPos="right" text size="small" @click="emit('materials')"/></section>
          <details v-if="inUse&&(todo.resources.length||todo.risks.length)" class="card old"><summary>Lo que avisó la IA al proponerla</summary><small>Es de cuando se hizo la propuesta: no cambia aunque ya lo hayas resuelto.</small><ul><li v-for="x in [...todo.resources,...todo.risks]" :key="x">{{x}}</li></ul></details>
          <section v-else-if="todo.risks.length" class="card"><h4><i class="pi pi-exclamation-triangle"></i>A tener en cuenta</h4><ul><li v-for="x in todo.risks" :key="x">{{x}}</li></ul></section>
        </div>
      </div>

      <small v-if="now">Propuesta {{answer.id}}, pedida por {{answer.createdBy}}. El coste no incluye material.</small>
    </template>
  </div>
</template>
<style scoped>
.advisor{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-content:start}
.ask,.wait{padding:14px 15px;border:1px solid #e1e9d8;border-radius:11px;background:#fbfcf8;min-width:0}
h4{display:flex;align-items:center;gap:9px;margin:0 0 10px;font-size:14px;color:#213342}h4 i{color:#719400}
.fields{display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px 14px}.wide{grid-column:1/-1}
.entry{min-width:0}.entry label,.docs>label:first-child{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
.docs{display:flex;flex-wrap:wrap;gap:7px 18px;margin-top:12px}.docs>label:first-child{flex:1 0 100%;margin:0}
.docs .doc{display:flex;flex-direction:row;align-items:center;gap:8px;font-size:13px}
.sends{display:flex;gap:9px;margin:13px 0;padding:10px 13px;border-radius:9px;background:#eef6fd;color:#24506f;font-size:12.5px}.sends i{margin-top:3px}
.go{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.wait{display:flex;gap:15px;align-items:flex-start}.wait>i{font-size:22px;color:#719400}.wait>div{flex:1}.wait :deep(.p-progressbar){height:5px;margin-top:12px}
.lead{display:flex;align-items:flex-start;gap:14px}.lead p{flex:1;margin:5px 0;max-width:none;color:#33475b}
.options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:12px}
.option.option,.option.option:hover{display:grid;align-content:start;justify-items:stretch;gap:12px;padding:14px 16px;border:1px solid #dce5d2;border-radius:12px;background:#fff;color:#213342;text-align:left}
.option.option:hover{border-color:#b9cf7c}
.option.option[aria-checked=true]{border-color:#9cc10a;background:#f4f9e6;box-shadow:inset 0 0 0 1px #9cc10a}
.name{display:flex;gap:9px;font-size:14.5px;font-weight:700;line-height:1.35}.name i{margin-top:3px;color:#a9b6a0}.option[aria-checked=true] .name i{color:#719400}
.keys{display:grid;grid-template-columns:repeat(3,auto);justify-content:space-between;gap:8px}.keys small{font-size:11.5px}.keys b{display:block;font-size:18px;line-height:1.35;font-variant-numeric:tabular-nums;white-space:nowrap}.keys .best{color:#1b7a4c}.keys .none{font-size:13.5px;line-height:1.8;font-weight:500;color:#66788a}
.foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;font-size:12.5px;font-weight:500;color:#576c81}.foot em{padding:1px 8px;border-radius:6px;background:#fff0d9;color:#8a4c00;font-style:normal;font-weight:600}.foot em.ia{display:inline-flex;align-items:center;gap:5px;padding:0;background:none;color:#6a3fab;font-weight:500}.foot em.ia i{font-size:11.5px}.foot em.ok{background:#e5f4ea;color:#1b6a43}
.plan{display:grid;grid-template-columns:minmax(0,8fr) minmax(270px,4fr);gap:14px;align-items:start}
.path,.card{border:1px solid #e1e9d8;border-radius:12px;background:#fff;min-width:0}
.path{padding:15px 18px 8px}
.bar-title{display:flex;align-items:flex-start;justify-content:space-between;gap:8px 14px}.bar-title>div{min-width:0}.bar-title h4{margin:0;font-size:15px}.bar-title .p-button{flex:none}
.why{margin:5px 0 0;font-size:13.5px}
.heads,ol li{display:grid;grid-template-columns:34px minmax(0,1fr) 104px 104px;gap:12px}
.heads{margin-top:13px;padding-bottom:6px;border-bottom:1px solid #e8eee2;font-size:12px;font-weight:600;color:#576c81}
.num{text-align:right;font-variant-numeric:tabular-nums}
ol{list-style:none;margin:0;padding:0}
ol li{position:relative;align-items:start;padding:12px 0}
/* El hilo que une las operaciones: la ruta se lee como un recorrido. */
ol li:not(:last-child)::before{content:"";position:absolute;left:16px;top:42px;bottom:-10px;width:2px;background:#d5e5ac}
.dot{position:relative;display:grid;place-items:center;width:34px;height:30px;border-radius:9px;background:#e4f0cc;color:#3f5c00;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums}
.what{min-width:0}.what strong{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:14px;color:#1d2f3f}.what strong em{padding:0 7px;border-radius:6px;background:#f0eafa;color:#6a3fab;font-style:normal;font-size:11.5px;font-weight:600}
.where{display:flex;flex-wrap:wrap;gap:3px 15px;margin-top:3px;font-size:12.5px;color:#576c81}.where span{display:inline-flex;align-items:center;gap:6px}.where i{font-size:11.5px;color:#8a9bab}.where .lack,.where .lack i{color:#945c00}
.load{display:block;height:4px;margin-top:9px;border-radius:2px;background:#eff3ea}.load i{display:block;height:100%;min-width:3px;border-radius:2px;background:#a8c63f}
.time{display:flex;align-items:center;justify-content:flex-end;gap:6px;padding-top:4px;font-size:14px;font-weight:600;color:#274632}
.main,.aside{display:grid;gap:12px;min-width:0}.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:12px;align-items:start}
.card{padding:13px 15px}.card h4{margin:0 0 7px;font-size:13.5px}.card ul{margin:0;padding:0;list-style:none}.card li{padding:6px 0;border-top:1px solid #f0f3ed;font-size:13px;line-height:1.45;color:#33475b;overflow-wrap:anywhere}.card li:first-child{border:0;padding-top:0}
.card.warn{border-color:#f3dcb4;background:#fffaf1}.card.warn h4 i{color:#b86a00}.card.warn li{border-color:#f5e8d0}
.card.own{border-color:#cfe3b0;background:#f8fbef}.card.own h4 i{color:#2f8f5b}.card.own li b{display:block}.card.own li.due{color:#945c00}.card.own small{display:block;margin-top:4px}
.card.old summary{cursor:pointer;font-weight:600;color:#4f6277}.card.old small{display:block;margin:4px 0}.card.old li{color:#61748a}.used{display:inline-flex;align-items:center;gap:7px;margin-left:auto;margin-right:12px;color:#1b6a43;font-weight:600}
.card.raw .p-button{margin:5px 0 -4px -9px}
.card dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;margin:0;font-size:13px}.card dt{color:#576c81}.card dd{display:flex;justify-content:flex-end;gap:7px;margin:0;font-weight:600;color:#213342;text-align:right;overflow-wrap:anywhere}.card dd i{margin-top:4px;font-size:11px;color:#2f9e63}.card dd.unsure,.card dd.unsure i{color:#945c00}
@media(max-width:960px){.plan{grid-template-columns:minmax(0,1fr)}}
@media(max-width:820px){.fields{grid-template-columns:repeat(2,minmax(0,1fr))}.fields>:first-child{grid-column:1/-1}}
@media(max-width:560px){.bar-title{flex-wrap:wrap}.heads{display:none}ol li{grid-template-columns:34px minmax(0,1fr) auto}.what{grid-column:2/-1}ol li>.time{grid-row:2;padding:0}ol li>.time:nth-child(3){grid-column:2;justify-content:flex-start}ol li>.time:nth-child(4){grid-column:3}.time:nth-child(3)::before{content:"Prep.";font-weight:400}.keys b{font-size:16px}}
</style>
