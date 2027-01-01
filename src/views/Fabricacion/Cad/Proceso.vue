<script setup>
import {computed,ref,watch,nextTick} from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
import {referencia} from './articulos.mjs'
import {MODO} from './aspecto.mjs'
import Ruta from './Ruta.vue'
import {componentes,faseDe,revisar,totales} from './ruta.mjs'
/** Ficha preliminar de cada artículo, con la misma forma que Estructuras: lista a todo el ancho y ficha en su diálogo. */
const props=defineProps(['session','articles','node','active','matches','units','editing','shop','options'])
// `edit` abre la ficha y toma nota de cómo estaba; `cancel` la deja así; `done` la acepta.
const emit=defineEmits(['choose','edit','cancel','done','decide','menu','reload'])
const n=computed(()=>props.node),item=computed(()=>props.matches.get(n.value.id)?.item)
const ICON={MAKE:'pi pi-wrench',BUY:'pi pi-shopping-cart',SUBCONTRACT:'pi pi-truck',PHANTOM:'pi pi-clone',UNKNOWN:'pi pi-question-circle'}
const QUALITY={title:'Trazabilidad y calidad',icon:'pi pi-verified',fields:[
  {key:'tracking',label:'Trazabilidad',hint:'Lote, serie…',options:['Por lote','Por número de serie','No aplica']},
  {key:'quality',label:'Control o certificado',hint:'Ensayo, certificado 3.1…'},
  {key:'control',label:'Criterio de aceptación',hint:'Cuándo es válido'}]}
const groups=a=>a.mode==='PHANTOM'?[]:[QUALITY]
const filled=(a,f)=>a[f.key]!==''&&a[f.key]!=null
const progress=computed(()=>new Map(props.articles.map(a=>{
  const all=groups(a).flatMap(g=>g.fields),r=a.ruta
  // La ruta cuenta como tres pasos: empezada, sin nada que lo impida y aprobada.
  const steps=a.mode!=='MAKE'?[]:[!!r?.operations.length,!!r?.operations.length&&!revisar(r,props.shop,componentes(props.session,a,props.matches)).stop.length,!!(r?.approved||r?.applied)]
  return [a.id,{done:all.filter(f=>filled(a,f)).length+steps.filter(Boolean).length,total:all.length+steps.length}]
})))
const complete=a=>{const p=progress.value.get(a.id);return a.mode!=='UNKNOWN'&&p.done===p.total}
const STATE={done:['Completas','pi pi-check-circle'],begun:['Empezadas','pi pi-pencil'],empty:['Sin empezar','pi pi-circle'],ask:['Por decidir','pi pi-question-circle']}
const situation=a=>a.mode==='UNKNOWN'?'ask':complete(a)?'done':progress.value.get(a.id).done?'begun':'empty'
const totals=computed(()=>Object.fromEntries(Object.keys(STATE).map(k=>[k,props.articles.filter(a=>situation(a)===k).length])))
const mark=ref(''),mode=ref(null),find=ref('')
const kinds=computed(()=>Object.entries(MODO).map(([key,label])=>({key,label,total:props.articles.filter(a=>a.mode===key).length})).filter(k=>k.total))
// Si el último de un tipo cambia de suministro, su filtro deja de existir.
watch(kinds,v=>{if(mode.value&&!v.some(k=>k.key===mode.value))mode.value=null})
const name=a=>a.id===props.session.root?props.session.ref:referencia(a)
// Primero el conjunto y lo que se fabrica: es lo que lleva ruta.
const ORDER=['MAKE','SUBCONTRACT','BUY','UNKNOWN','PHANTOM']
const sorted=computed(()=>[...props.articles].sort((a,b)=>(b.id===props.session.root)-(a.id===props.session.root)||ORDER.indexOf(a.mode)-ORDER.indexOf(b.mode)))
const about=computed(()=>item.value?.description||n.value.description||n.value.name)
const list=computed(()=>sorted.value.filter(a=>(!mark.value||situation(a)===mark.value)&&(!mode.value||a.mode===mode.value)&&(name(a)+' '+a.name+' '+(props.matches.get(a.id)?.item?.description||'')).toLowerCase().includes(find.value.toLowerCase())))
const next=computed(()=>{
  const at=list.value.findIndex(a=>a.id===n.value.id)
  return [...list.value.slice(at+1),...list.value.slice(0,Math.max(at,0))].find(a=>!complete(a))
})
const SIDES=[{label:'Ruta de fabricación',value:'route'},{label:'Trazabilidad y calidad',value:'data'}],side=ref('route')
const rows=ref()
function advance(){
  emit('edit',next.value.id)
  nextTick(()=>rows.value?.querySelector('.selected')?.scrollIntoView({block:'nearest'}))
}
/** La ruta en una línea, y cómo va. */
const PHASE={none:['Sin ruta','secondary'],draft:['Borrador','warn'],ok:['Aprobada','success'],made:['Creada','success']}
const stage=a=>!a.ruta?.operations.length?'none':a.ruta.applied?'made':a.ruta.approved?'ok':'draft'
const phases=a=>a.ruta?.operations.map(o=>faseDe(o,props.shop)||'Sin fase').join(', ')||''
const time=a=>{const t=totales(a.ruta.operations,props.shop,a.lote||1);return (t.operations===1?'1 operación':t.operations+' operaciones')+', '+t.minutes.toLocaleString('es-ES',{maximumFractionDigits:2})+' min/ud.'}
</script>
<template>
  <section class="situation">
    <div class="meter" aria-hidden="true"><i v-for="(v,k) in STATE" :key="k" :class="'s-'+k" :style="{flexGrow:totals[k]}" v-show="totals[k]"></i></div>
    <div class="chips" role="group" aria-label="Filtrar por situación de la ficha">
      <button :aria-pressed="!mark&&!mode" @click="mark='';mode=null">Todas <b>{{articles.length}}</b></button>
      <button v-for="(v,k) in STATE" :key="k" :class="'s-'+k" :aria-pressed="mark===k" :disabled="!totals[k]" @click="mark=mark===k?'':k"><i :class="v[1]"></i>{{v[0]}} <b>{{totals[k]}}</b></button>
      <span class="grow"></span>
      <Button label="Siguiente pendiente" icon="pi pi-arrow-right" iconPos="right" size="small" outlined :disabled="!next" @click="advance"/>
    </div>
  </section>
  <section class="strip">
    <Select v-model="mode" :options="kinds" optionLabel="label" optionValue="key" showClear size="small" placeholder="Suministro" aria-label="Filtrar por suministro" class="by-supply">
      <template #option="{option}"><i :class="ICON[option.key]" class="opt"></i>{{option.label}}<b class="total">{{option.total}}</b></template></Select>
    <IconField class="finder"><InputIcon class="pi pi-search"/><InputText type="search" v-model.trim="find" size="small" placeholder="Buscar artículo" aria-label="Buscar artículo técnico" fluid/></IconField>
    <template v-if="active">
      <i class="badge" :class="[ICON[n.mode],'m-'+n.mode]" :title="MODO[n.mode]"></i>
      <div class="who"><b :title="n.name">{{name(n)}}</b><small>{{about&&about!==name(n)?about:'Faltan '+(progress.get(n.id).total-progress.get(n.id).done)+' datos'}}</small></div>
      <Button :label="complete(n)?'Ver ficha':'Completar'" icon="pi pi-sliders-h" size="small" @click="emit('edit',n.id)"/>
    </template>
    <p v-else class="who">{{name(n)}} va dentro de algo que se compra o se encarga completo: no lleva ficha.</p>
  </section>
  <article class="tree sheets">
    <div class="columns cells"><span>Artículo</span><span class="supply">Suministro</span><span class="wide">Ruta</span><span class="wide">Trazabilidad y calidad</span><span>Ficha</span><span></span></div>
    <div ref="rows" class="rows">
      <div v-for="a in list" :key="a.id" role="button" tabindex="0" :class="['line','cells',{selected:active&&a.id===n.id}]" :title="a.name" @click="emit('choose',a.id)" @dblclick="emit('edit',a.id)" @keydown.enter.self="emit('edit',a.id)" @keydown.space.self.prevent="emit('choose',a.id)">
        <span class="first"><i class="badge" :class="[ICON[a.mode],'m-'+a.mode]"></i><span><b>{{name(a)}}</b><small v-if="matches.get(a.id)?.item">{{matches.get(a.id).item.description}}</small></span></span>
        <span class="supply"><em class="mode" :class="'m-'+a.mode">{{MODO[a.mode]}}</em></span>
        <span class="wide" v-if="a.mode==='MAKE'"><b :class="{blank:stage(a)==='none'}" :title="phases(a)">{{phases(a)||'Sin definir'}}</b><small v-if="stage(a)!=='none'"><Tag :value="PHASE[stage(a)][0]" :severity="PHASE[stage(a)][1]"/> {{time(a)}}</small></span>
        <span class="wide blank" v-else>{{a.mode==='UNKNOWN'?'':'No lleva'}}</span>
        <span class="wide" v-if="a.mode!=='PHANTOM'"><b :class="{blank:!a.tracking&&!a.quality}">{{a.tracking||a.quality||'Sin definir'}}</b><small v-if="a.tracking&&a.quality">{{a.quality}}</small></span>
        <span class="wide blank" v-else>No lleva</span>
        <span class="filled" :class="'s-'+situation(a)"><template v-if="a.mode==='UNKNOWN'">Por decidir</template><template v-else-if="complete(a)"><i class="pi pi-check-circle"></i>Completa</template>
          <template v-else><span class="track"><i :style="{width:progress.get(a.id).done*100/progress.get(a.id).total+'%'}"></i></span>{{progress.get(a.id).done}} de {{progress.get(a.id).total}}</template></span>
        <Button icon="pi pi-ellipsis-v" text rounded size="small" severity="secondary" class="dots" :aria-label="'Acciones de '+name(a)" aria-haspopup="true" @click.stop="emit('menu',$event,a.id)"/>
      </div>
      <p v-if="!list.length" class="none"><i class="pi pi-search"></i>Ningún artículo coincide. Cambia la búsqueda o el filtro.</p>
    </div>
  </article>

  <Dialog appendTo="self" :visible="!!editing&&active" modal class="kiwik-dialog" header="Proceso y calidad" :draggable="false" :style="{width:n.mode==='MAKE'?'1320px':'1080px',maxWidth:'97vw'}" @update:visible="emit('cancel')">
    <div class="title"><h3 :title="n.name">{{name(n)}}</h3><span class="grow"></span><small>{{totals.done}} de {{articles.length}} fichas completas</small></div>
    <SelectButton v-if="n.mode==='MAKE'" v-model="side" :options="SIDES" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" class="sides" aria-label="Ruta o datos de la pieza"/>
    <div v-if="n.mode==='MAKE'&&side==='route'" class="full"><Ruta :key="n.id" :session="session" :node="n" :title="name(n)" :about="about||name(n)" :matches="matches" :options="options" :shop="shop" @reload="emit('reload')"/></div>
    <div v-else class="ficha" :key="'f'+n.id">
      <section class="side">
        <h4><i class="pi pi-database"></i>Artículo</h4>
        <div class="card" :class="'m-'+n.mode">
          <p><i class="badge" :class="ICON[n.mode]"></i><b>{{MODO[n.mode]}}</b></p>
          <strong>{{item?.code||'Sin artículo en KiwiKERP'}}</strong>
          <span v-if="about&&about!==item?.code">{{about}}</span>
        </div>
        <dl><dt>Por montaje</dt><dd>{{units.get(n.id)||0}} uds.</dd><dt>Ruta que ya tiene</dt><dd>{{item?.process||'Ninguna'}}</dd></dl>
        <div class="entry"><label for="cad-class">Clase técnica</label><InputText id="cad-class" v-model="n.classification" placeholder="Sin clasificar" fluid/></div>
        <Message v-if="n.mode==='UNKNOWN'" severity="warn" icon="pi pi-question-circle">
          <div class="decide"><span>Falta decidir si se fabrica, se compra o se encarga.</span><Button label="Decidirlo" icon="pi pi-arrow-right" size="small" outlined severity="warn" @click="emit('decide',n.id)"/></div>
        </Message>
        <Message v-else-if="n.mode==='PHANTOM'" severity="secondary" icon="pi pi-clone">Se monta dentro del conjunto: no lleva ruta ni controles propios.</Message>
        <Message v-else-if="n.mode==='SUBCONTRACT'" severity="warn" icon="pi pi-truck">Falta definir proveedor, plazo, materiales cedidos y recepción.</Message>
      </section>
      <div class="cards">
        <section v-for="g in groups(n)" :key="g.title" class="card-group">
          <h4><i :class="g.icon"></i>{{g.title}}<small :class="{all:g.fields.every(f=>filled(n,f))}"><i v-if="g.fields.every(f=>filled(n,f))" class="pi pi-check"></i>{{g.fields.filter(f=>filled(n,f)).length}} de {{g.fields.length}}</small></h4>
          <div class="inputs">
            <div v-for="f in g.fields" :key="f.key" class="entry">
              <label :for="'cad-'+f.key">{{f.label}}</label>
              <InputNumber v-if="f.time" :inputId="'cad-'+f.key" :modelValue="n[f.key]===''?null:Number(n[f.key])" :min="0" :maxFractionDigits="2" locale="es-ES" suffix=" min" placeholder="0 min" fluid @update:modelValue="v=>n[f.key]=v??''"/>
              <Select v-else-if="f.options" :labelId="'cad-'+f.key" :modelValue="n[f.key]||null" :options="f.options" showClear :placeholder="f.hint" :aria-label="f.label" fluid @update:modelValue="v=>n[f.key]=v??''"/>
              <InputText v-else :id="'cad-'+f.key" v-model="n[f.key]" :placeholder="f.hint" fluid/>
            </div>
          </div>
        </section>
        <p v-if="!groups(n).length" class="none">No hay datos que completar.</p>
      </div>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button text severity="secondary" label="Cancelar" @click="emit('cancel')"/>
      <Button v-if="next" outlined label="Guardar y siguiente" icon="pi pi-arrow-right" iconPos="right" @click="advance"/>
      <Button label="Guardar" icon="pi pi-check" @click="emit('done')"/>
    </div></div></template>
  </Dialog>
</template>
<style scoped>
/* Los mismos colores de suministro que en Estructuras. */
.m-MAKE{--tone:#3f5c00;--soft:#e4f0cc;--pale:#f1f7e2}.m-BUY{--tone:#1f5c9c;--soft:#e0edfb;--pale:#eff6fd}.m-SUBCONTRACT{--tone:#146b64;--soft:#e0f3f1;--pale:#eef9f8}.m-PHANTOM{--tone:#6a3fab;--soft:#f0eafa;--pale:#f7f3fc}.m-UNKNOWN{--tone:#66788a;--soft:#eef1f4;--pale:#f4f6f8}
.s-done{--tone:#1b7a4c;--soft:#e5f4ea;--bar:#2f9e63}.s-begun{--tone:#775a00;--soft:#fff7d1;--bar:#e5c234}.s-empty{--tone:#66788a;--soft:#eef1f4;--bar:#9aaaba}.s-ask{--tone:#a35a00;--soft:#fff0d9;--bar:#e88400}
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
.cells{display:grid!important;grid-template-columns:minmax(0,1.5fr) 128px minmax(0,1fr) minmax(0,1fr) 150px 28px;gap:14px!important;align-items:center}
.columns.cells{padding:7px 16px}.columns.cells>span{font-size:12px}
.line.cells{min-height:50px;padding:7px 16px;cursor:default}
.cells b,.cells small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cells>span{min-width:0;font-size:13px}
.first{display:flex;align-items:center;gap:11px}.first>span{min-width:0}
.cells .blank,.cells b.blank{font-weight:400;color:#728292}
.mode{padding:3px 10px;border-radius:7px;background:var(--soft);color:var(--tone);font-size:12.5px;font-style:normal;font-weight:600;white-space:nowrap}
.mode.m-UNKNOWN{padding-left:0;background:none;font-weight:400}
.filled{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--tone);white-space:nowrap;font-variant-numeric:tabular-nums}
.track{flex:1;height:6px;border-radius:3px;background:#e8ede2;overflow:hidden}
.track i{display:block;height:100%;background:#8fb800}
.dots{width:28px;height:28px}
.none{margin:0;padding:22px;text-align:center}.none i{margin-right:8px;color:#9cb35a}
.title{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;margin-bottom:6px}
.title h3{margin:0;font-size:19px;color:#1d2f3f;overflow-wrap:anywhere}
.sides{display:flex;width:max-content;margin-bottom:8px;padding:3px;border-radius:9px;background:#eef2ea}
.sides :deep(.p-togglebutton){padding:0;border-radius:7px;background:none;box-shadow:none}.sides :deep(.p-togglebutton-content){padding:5px 14px;border-radius:7px;background:none;box-shadow:none;color:#4f6277;font-weight:600;font-size:13px}.sides :deep(.p-togglebutton-checked .p-togglebutton-content){background:#9cc10a;color:#253000}
.full{display:flex;flex-direction:column;min-height:0;height:clamp(380px,calc(100dvh - 262px),720px);overflow:auto}
/* Altura fija: al pasar de una ficha a otra el diálogo no cambia de tamaño. */
.ficha{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);grid-template-rows:minmax(0,1fr);gap:18px;min-height:0;height:clamp(330px,calc(100dvh - 258px),470px)}
.side,.cards{display:grid;align-content:start;gap:12px;min-width:0;overflow:auto;scrollbar-width:thin}
.side h4,.card-group h4{display:flex;align-items:center;gap:9px;margin:0;font-size:14px;color:#213342}
.side h4{padding:10px 2px 0}
.side h4 i,.card-group h4>i{color:#719400}
.card{display:grid;gap:5px;padding:13px 15px;border-left:4px solid var(--tone);border-radius:10px;background:var(--pale);overflow-wrap:anywhere}
.card p{display:flex;align-items:center;gap:9px;margin:0 0 3px;color:var(--tone)}
.card strong{font-size:16px;color:#1d2f3f}
.side dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:7px 16px;margin:2px}
.side dt,.entry label{font-size:12px;font-weight:600;color:#576c81}
.side dd{margin:0;font-weight:600;color:#213342;overflow-wrap:anywhere}
.entry{min-width:0}.entry label{display:block;margin:0 0 4px}
.card-group{padding:13px 15px 15px;border:1px solid #e1e9d8;border-radius:11px;background:#fbfcf8;overflow:visible!important}
.card-group h4{margin-bottom:11px}
.card-group h4 small{display:inline-flex;align-items:center;gap:5px;margin-left:auto;font-variant-numeric:tabular-nums}
.card-group h4 .all{color:#1b7a4c;font-weight:600}
.card-group h4 .all i{font-size:11px}
.inputs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(165px,100%),1fr));gap:12px 14px}
.decide{display:grid;justify-items:start;gap:9px}
@media(max-width:1050px){.cells{grid-template-columns:minmax(0,1.5fr) 118px 140px 28px}.wide{display:none}}
@media(max-width:820px){.ficha{grid-template-columns:minmax(0,1fr);grid-template-rows:none;height:auto;min-height:540px;align-content:start}.side,.cards{overflow:visible}}
@media(max-width:620px){.cells{grid-template-columns:minmax(0,1fr) 104px 28px;gap:10px!important}.supply{display:none}.track{display:none}}
</style>
