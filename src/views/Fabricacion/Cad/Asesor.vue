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
import {faseDe,totales} from './ruta.mjs'
import {medir} from './medir.js'
/** Propuesta de la IA: qué se envía, qué ha encontrado y sus alternativas. Elegir una la copia al borrador; nada queda aprobado. */
const props=defineProps(['session','node','title','shop','parts','lot','locked','advice'])
const emit=defineEmits(['use','update:advice','update:lot'])
const n=computed(()=>props.node),ai=computed(()=>props.shop?.ai)
const drawings=computed(()=>props.session.docs.filter(d=>d.type==='pdf'&&!d.error&&d.hash).map(d=>({hash:d.hash,name:d.name,saved:props.session.remote?.files?.includes(d.hash),mine:d.name.toUpperCase().includes(String(props.title).toUpperCase())})).sort((a,b)=>b.mine-a.mine))
const form=reactive({documents:[],notes:''}),problem=ref(''),asking=ref(false),answer=ref(null)
let timer=null,gone=false
const dossier=computed(()=>props.session.remote?.id)
const running=computed(()=>asking.value||answer.value?.status==='RUNNING')
const result=computed(()=>answer.value?.status==='DONE'?answer.value.result:null)
watch(result,r=>emit('update:advice',r?.materials||[]))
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
async function ask(){
  asking.value=true;problem.value=''
  try{
    const geometry=await medir(props.session,n.value)
    const a=await suggestRoute(dossier.value,{partId:n.value.id,code:props.title,description:n.value.description,classId:n.value.alta?.classId||null,technicalClass:n.value.classification,tracking:n.value.tracking,material:n.value.aleacion,notes:form.notes,assembly:props.parts.some(p=>!p.raw),
      annualUnits:n.value.anual||null,lotSize:props.lot||null,geometry,components:props.parts.map(p=>({id:p.id,code:p.code,description:p.description,quantity:p.quantity,mode:p.mode})),documents:form.documents})
    props.session.ia={...props.session.ia,[n.value.id]:a.id}
    take(a)
  }catch(e){problem.value=cadProblem(e).message.replace(' No se ha guardado nada.','')}
  finally{asking.value=false}
}
const rows=computed(()=>(result.value?.alternatives||[]).map(a=>({...a,sum:totales(a.operations,props.shop,props.lot||1),machines:[...new Set(a.operations.map(o=>props.shop?.centers.flatMap(c=>c.machines).find(m=>m.id===o.machineId)?.name).filter(Boolean))]})))
const fastest=computed(()=>rows.value.length>1&&rows.value.every(r=>!r.sum.noTime)?Math.min(...rows.value.map(r=>r.sum.minutes)):null),cheapest=computed(()=>rows.value.length>1&&rows.value.every(r=>r.sum.cost!==null&&!r.sum.missing)?Math.min(...rows.value.map(r=>r.sum.cost)):null)
const fig=(v,d=2)=>Number(v).toLocaleString('es-ES',{maximumFractionDigits:d}),money=v=>v===null?'Sin datos':Number(v).toLocaleString('es-ES',{style:'currency',currency:'EUR'})
const open=ref(0)
</script>
<template>
  <div class="advisor">
    <Message v-if="ai&&!ai.ready" severity="secondary" icon="pi pi-info-circle">{{ai.reason}} Puedes definir la ruta a mano.</Message>
    <section v-else-if="!running" class="ask" :class="{again:result}">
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
      <div class="go"><Button :label="result?'Pedir otra':'Proponer ruta'" icon="pi pi-sparkles" :outlined="!!result" :disabled="!dossier||locked" @click="ask"/><small v-if="!dossier">Espera a que se guarde el expediente.</small><small v-else-if="!form.documents.length&&drawings.length">Sin plano, el material y las tolerancias serán preguntas o suposiciones.</small></div>
    </section>
    <section v-else class="wait" role="status"><i class="pi pi-sparkles"></i><div><b>Preparando la propuesta</b><small>Suele tardar uno o dos minutos. Puedes cerrar la ficha y seguir con otra pieza: quedará aquí.</small><ProgressBar mode="indeterminate"/></div></section>
    <Message v-if="problem&&!running" severity="error">{{problem}}</Message>

    <template v-if="result&&!running">
      <p v-if="result.summary" class="summary-text">{{result.summary}}</p>
      <section v-if="rows.length" class="compare">
        <table><thead><tr><th>Alternativa</th><th class="num">Operaciones</th><th class="num">Preparación</th><th class="num">Por unidad, lote de {{fig(lot||1)}}</th><th class="num">Coste por unidad</th><th>Tiempos acreditados</th><th></th></tr></thead>
          <tbody><tr v-for="(r,i) in rows" :key="i" :class="{on:open===i}" @click="open=i">
            <td><b>{{r.name||'Alternativa '+(i+1)}}</b><small>{{r.machines.join(', ')||'Sin máquina asignada'}}</small></td><td class="num">{{r.sum.operations}}</td><td class="num">{{fig(r.sum.setup)}} min</td>
            <td class="num" :class="{best:r.sum.minutes===fastest}">{{r.sum.noTime?'Incompleto':fig(r.sum.minutes)+' min'}}</td>
            <td class="num" :class="{best:r.sum.cost===cheapest}" :title="r.sum.missing?'Faltan el tiempo o el coste por hora de '+r.sum.missing+' operaciones':''">{{r.sum.missing&&r.sum.cost!==null?'Desde ':''}}{{money(r.sum.cost)}}</td>
            <td><span class="proof"><span class="track"><i :style="{width:(r.sum.times?r.sum.proven*100/r.sum.times:0)+'%'}"></i></span>{{r.sum.proven}} de {{r.sum.times}}</span></td>
            <td><Button label="Usar esta" size="small" :outlined="open!==i" :disabled="locked" @click.stop="emit('use',r,answer.id)"/></td></tr></tbody></table>
        <div v-if="rows[open]" class="detail">
          <p v-if="rows[open].rationale">{{rows[open].rationale}}</p>
          <ol><li v-for="o in rows[open].operations" :key="o.sequence"><b>{{o.sequence}}</b><span><strong>{{faseDe(o,shop)}}</strong> <em v-if="o.newPhase">fase nueva</em>
            <small>{{[shop?.centers.find(c=>c.id===o.centerId)?.name||'Sin centro',shop?.centers.flatMap(c=>c.machines).find(m=>m.id===o.machineId)?.name].filter(Boolean).join(', ')}}</small><small v-if="o.missing" class="lack">{{o.missing}}</small></span>
            <span class="t">{{o.setup===null?'—':fig(o.setup)+' min prep.'}} <Origen v-if="o.setup!==null" :basis="o.basis.setup" brief/></span><span class="t">{{o.unit===null?'—':fig(o.unit)+' min/ud.'}} <Origen v-if="o.unit!==null" :basis="o.basis.unit" brief/></span></li></ol>
          <ul v-if="rows[open].warnings.length||rows[open].risks.length" class="notes"><li v-for="w in rows[open].warnings" :key="w"><i class="pi pi-wrench"></i>{{w}}</li><li v-for="w in rows[open].risks" :key="w"><i class="pi pi-exclamation-triangle"></i>{{w}}</li></ul>
        </div>
      </section>
      <div class="two">
        <section v-if="result.readings.length" class="box"><h4>Lo que ha leído en los planos</h4><p v-for="(r,i) in result.readings" :key="i"><b>{{r.label}}</b> {{r.value}} <Origen :basis="{kind:r.basis,source:r.document,reason:r.basis==='ESTIMATE'?'La cita no aparece en el texto del plano: compruébala.':'«'+r.quote+'»'}" brief/></p></section>
        <section v-if="result.questions.length" class="box"><h4>Lo que no ha podido saber</h4><p v-for="q in result.questions" :key="q"><i class="pi pi-question-circle"></i> {{q}}</p></section>
      </div>
      <small class="by">Propuesta {{answer.id}}, de {{answer.model}}, pedida por {{answer.createdBy}}. Los costes los calcula KiwiKERP con el coste por hora de tus centros; no incluyen material.</small>
    </template>
  </div>
</template>
<style scoped>
.advisor{display:grid;gap:14px;align-content:start}
.ask,.box,.compare,.wait{padding:14px 15px;border:1px solid #e1e9d8;border-radius:11px;background:#fbfcf8;min-width:0}
h4{display:flex;align-items:center;gap:9px;margin:0 0 10px;font-size:14px;color:#213342}h4 i{color:#719400}
.ask.again{order:9}
.fields{display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px 14px}.wide{grid-column:1/-1}
.entry{min-width:0}.entry label,.docs>label:first-child{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
.docs{display:flex;flex-wrap:wrap;gap:7px 18px;margin-top:12px}.docs>label:first-child{flex:1 0 100%;margin:0}
.docs .doc{display:flex;flex-direction:row;align-items:center;gap:8px;font-size:13px}
.sends{display:flex;gap:9px;margin:13px 0;padding:10px 13px;border-radius:9px;background:#eef6fd;color:#24506f;font-size:12.5px}.sends i{margin-top:3px}
.go{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.wait{display:flex;gap:15px;align-items:flex-start}.wait>i{font-size:22px;color:#719400}.wait>div{flex:1}.wait :deep(.p-progressbar){height:5px;margin-top:12px}
.summary-text{margin:0}
.compare{padding:0;overflow:hidden}.compare table{margin:0}.compare tbody tr{cursor:pointer}.compare tr.on{background:#f1f7e2}
.compare td small{display:block}.num{text-align:right;font-variant-numeric:tabular-nums}.best{color:#1b6a43;font-weight:700}
.proof{display:flex;align-items:center;gap:8px;font-size:12.5px;white-space:nowrap}.track{width:56px;height:6px;border-radius:3px;background:#f5dcb4;overflow:hidden}.track i{display:block;height:100%;background:#2f9e63}
.detail{padding:12px 15px;border-top:1px solid #e1e9d8}.detail>p{margin:0 0 9px}
ol{list-style:none;margin:0;padding:0}ol li{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:7px 0;border-top:1px solid #edf1ec;font-size:13px}ol li:first-child{border:0}
ol b{width:26px;color:#576c81;font-variant-numeric:tabular-nums}ol li>span:nth-child(2){flex:1 1 220px}em{padding:0 6px;border-radius:5px;background:#f0eafa;color:#6a3fab;font-style:normal;font-size:11.5px;font-weight:600}.t{display:flex;align-items:center;gap:6px;min-width:130px;justify-content:flex-end;font-variant-numeric:tabular-nums}.lack{color:#945c00}
.notes{list-style:none;margin:10px 0 0;padding:10px 0 0;border-top:1px solid #edf1ec;font-size:12.5px}.notes li{display:flex;gap:8px;padding:2px 0;color:#6b4a00}.notes i{margin-top:3px}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px}.box p{margin:5px 0;font-size:13px}
@media(max-width:820px){.fields{grid-template-columns:repeat(2,minmax(0,1fr))}.fields>:first-child{grid-column:1/-1}.compare{overflow-x:auto}.compare table{min-width:680px}}
</style>
