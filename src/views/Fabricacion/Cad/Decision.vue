<script setup>
import {computed,ref,nextTick,watch} from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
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
import Textarea from 'primevue/textarea'
import Alta from './Alta.vue'
import {alta as revisar,ficha} from './compatibilidad.mjs'
import Marca from './Marca.vue'
import {reutilizar} from './propuesta.mjs'
import {referencia} from './articulos.mjs'
import {MODO,resumir} from './aspecto.mjs'
/** Lo que decide Ingeniería sobre una definición del diseño. Solo cambia el borrador de esta pantalla. */
const props=defineProps(['node','cat','result','state','look','enabled','excluded','session','uses','lines','need','options','canSheet','blocks','kind','canClasses'])
const emit=defineEmits(['process','fill','sheet','classes','update:kind'])
const n=computed(()=>props.node),item=computed(()=>props.result.item),origin=computed(()=>props.session.cad.nodos[n.value.id])
const find=ref(''),searching=ref(false),box=ref(),more=ref()
const items=computed(()=>props.cat.rows.filter(a=>(a.code+' '+a.description).toLowerCase().includes(find.value.toLowerCase())).slice(0,40))
const NATURE={PHYSICAL:'Físico',PHANTOM:'Fantasma',CONSUMABLE:'Consumible',SERVICE:'Servicio'},SUPPLY={MAKE:'Se fabrica',BUY:'Se compra',SUBCONTRACT:'Se subcontrata',MAKE_OR_BUY:'Se fabrica o se compra'}
const BOM={ACTIVE:'vigente',DRAFT:'borrador',OBSOLETE:'obsoleta'}
const sides=computed(()=>[
  ['Unidad',n.value.unit,item.value?.unit],['Revisión',n.value.rev,item.value?.rev],['Configuración',n.value.config,item.value?.config],['Clase',n.value.classification,item.value?.classification],
  ['Naturaleza',NATURE[n.value.nature]||n.value.nature,NATURE[item.value?.nature]||item.value?.nature],['Suministro',SUPPLY[n.value.supply]||n.value.supply,SUPPLY[item.value?.supply]||item.value?.supply]
])
const attrs=computed(()=>(item.value?.attrs||[]).map((a,i)=>({name:a.attributeName||a.name||a.label||'Atributo '+(a.attributeId??i+1),value:a.value??a.displayValue??'—'})))
const chosen=computed(()=>!!item.value&&n.value.link===item.value.id)
const incompatible=computed(()=>/Incompatibilidad en/.test(props.result.why))
const extra=computed(()=>[
  {label:'Abrir ficha del artículo',icon:'pi pi-tag',disabled:!item.value||!props.canSheet,command:()=>emit('sheet',item.value.id)},
  {label:'Descartar este artículo',icon:'pi pi-times',disabled:!item.value||n.value.action==='Proponer alta',command:discard},
  {label:'Excluir: no es material',icon:'pi pi-ban',disabled:n.value.id===props.session.root,command:()=>select(null,'Excluir')}
])
function select(row,action){
  Object.assign(n.value,{link:null,ack:false,revision:'',action,list:null})
  if(action!=='Proponer alta')n.value.code=''
  else if(!n.value.code)n.value.code=referencia(n.value).slice(0,45)
  if(row)reutilizar(n.value,row)
  searching.value=false
  find.value=''
}
/** Este artículo no es: no se vuelve a proponer para esta pieza. */
function discard(){
  n.value.discarded.push(item.value.id)
  select(null,'Pendiente')
}
function recover(){n.value.discarded=[]}
function search(){
  searching.value=!searching.value
  if(searching.value)nextTick(()=>box.value?.$el?.focus())
}
// Cada decisión enseña lo que hace falta después: los datos del alta, o la comparación que hay que contrastar.
const tab=ref(n.value.action==='Proponer alta'?'alta':props.enabled?'supply':'tech')
watch(()=>n.value.action,a=>{tab.value=a==='Proponer alta'?'alta':a==='Reutilizar'?'tech':props.enabled?'supply':'tech'})
/** Hay que explicarlo si el código elegido no es el del diseño o si se ha cambiado una cantidad. Un alta o un código idéntico se explican solos. */
const explain=computed(()=>chosen.value&&props.result.bucket!=='Código exacto'||(props.lines||[]).some(l=>l.from!==l.quantity))
const lacking=computed(()=>[chosen.value&&!n.value.ack&&'contrastar los datos',explain.value&&!n.value.reason.trim()&&'la justificación'].filter(Boolean).join(' y '))
const isNew=computed(()=>n.value.action==='Proponer alta')
/** Lo que no admite la ficha del artículo no se puede escoger; en una alta se avisa, porque la clase aún se puede cambiar. */
const clash=value=>value==='UNKNOWN'?'':isNew.value?revisar({...n.value,mode:value},props.options,props.kind).find(b=>b.field!=='tracking')?.text||'':chosen.value||props.result.bucket==='Código exacto'?ficha(value,item.value):''
const modes=computed(()=>Object.entries(MODO).map(([value,label])=>{
  const own=n.value.id===props.session.root?value!=='MAKE':!n.value.group&&value==='PHANTOM',why=own?'':clash(value)
  return {value,label,why,off:own||!!why&&!isNew.value&&value!==n.value.mode}
}))
/** También se avisa antes de confirmar: elegirlo así no lo validaría. */
const warnings=computed(()=>props.blocks.length?props.blocks:!isNew.value&&item.value&&!chosen.value&&props.result.bucket==='Código exacto'&&clash(n.value.mode)?[{field:'mode',text:clash(n.value.mode)}]:[])
const HOW={BUY:'Se compra completo, sin desglosar.',MAKE:'Lleva su propia lista y su ruta.',PHANTOM:'Se monta en el conjunto, sin stock ni OF propia.',SUBCONTRACT:'Lo entrega hecho el proveedor.',UNKNOWN:'Falta decidir cómo se consigue.'}
</script>
<template>
  <div class="decision">
    <section class="side-a">
      <h4><i class="pi pi-database"></i>Artículo de KiwiKERP</h4>
      <div class="proposal" :class="look.tone">
        <p class="state"><Marca :state="state"/><b>{{cat.rows.length||isNew?look.label:'Sin catálogo'}}</b>
          <template v-if="enabled"><Button icon="pi pi-ellipsis-v" size="small" text rounded severity="secondary" aria-label="Más decisiones" aria-haspopup="true" @click="more.toggle($event)"/><Menu ref="more" :model="extra" popup appendTo="body"/></template></p>
        <template v-if="isNew"><strong>{{n.code||'Sin código todavía'}}</strong><span>{{n.description}}</span></template>
        <template v-else-if="item"><strong>{{item.code}}</strong><span>{{item.description}}</span></template>
        <template v-else-if="result.excluded"><strong class="struck">{{result.excluded}}</strong></template>
        <p class="why">{{blocks.length?'No se puede validar todavía.':resumir(state,result,node)}}</p>
      </div>

      <template v-if="excluded">
        <div class="actions"><Button label="Volver a incluir" icon="pi pi-undo" size="small" outlined @click="select(null,'Pendiente')"/></div>
        <FloatField label="Por qué se excluye"><Textarea v-model="n.reason" rows="3" autoResize aria-label="Por qué se excluye" fluid/></FloatField>
      </template>
      <template v-else-if="enabled">
        <div class="actions" role="group" aria-label="Decisión de Ingeniería">
          <Button v-if="item&&!isNew" :label="chosen?'Elegido':'Confirmar'" icon="pi pi-check" size="small" :disabled="chosen||incompatible" @click="select(item,'Reutilizar')"/>
          <Button label="Buscar otro" icon="pi pi-search" size="small" outlined :disabled="!cat.rows.length" :aria-expanded="searching" @click="search"/>
          <Button label="Proponer alta" icon="pi pi-plus" size="small" outlined :disabled="n.action==='Proponer alta'" @click="select(null,'Proponer alta')"/>
          <Button v-if="n.action!=='Pendiente'" label="Dejar pendiente" icon="pi pi-clock" size="small" text severity="secondary" @click="select(null,'Pendiente')"/>
        </div>
        <Message v-for="b in tab==='alta'?warnings.filter(b=>b.field==='type'):warnings" :key="b.field+b.text" severity="error" icon="pi pi-exclamation-triangle" size="small">{{b.text}}
          <Button v-if="b.field==='mode'&&item&&canSheet" label="Abrir su ficha" icon="pi pi-tag" size="small" text @click="emit('sheet',item.id)"/></Message>
        <p v-if="n.discarded.length" class="gone">{{n.discarded.length===1?'1 artículo descartado':n.discarded.length+' artículos descartados'}} para esta pieza.<Button label="Recuperar" size="small" text @click="recover"/></p>
        <div v-if="searching" class="finding">
          <IconField><InputIcon class="pi pi-search"/><InputText ref="box" type="search" v-model.trim="find" placeholder="Código o descripción" aria-label="Buscar en KiwiKERP" fluid/></IconField>
          <div v-if="find" class="results">
            <button v-for="a in items" :key="a.id" @click="select(a,'Reutilizar')"><b>{{a.code}}</b><small>{{a.description}}</small></button>
            <small v-if="!items.length">Ningún artículo coincide.</small>
          </div>
        </div>
        <div v-if="n.action!=='Pendiente'" class="settle">
          <label v-if="chosen" class="check"><Checkbox v-model="n.ack" binary/>He contrastado los datos técnicos</label>
          <FloatField :label="explain?'Justificación':'Justificación (opcional)'"><Textarea v-model="n.reason" rows="2" autoResize placeholder="Plano, ficha o comprobación en la que te basas" aria-label="Justificación" fluid/></FloatField>
          <p v-if="lacking" class="lacking"><i class="pi pi-info-circle"></i>Falta {{lacking}}.</p>
        </div>
      </template>
      <p v-else class="closed"><i class="pi pi-lock"></i>Va dentro de algo que se compra, se encarga completo o conserva su lista: no hay que decidir nada.</p>
    </section>

    <Tabs v-model:value="tab" scrollable class="side-b">
      <TabList>
        <Tab v-if="n.action==='Proponer alta'&&enabled" value="alta"><i class="pi pi-plus-circle"></i>Artículo nuevo</Tab>
        <Tab v-if="enabled" value="supply"><i class="pi pi-truck"></i>Suministro</Tab>
        <Tab value="tech"><i class="pi pi-arrow-right-arrow-left"></i>Comparación</Tab>
        <Tab v-if="item" value="erp"><i class="pi pi-tag"></i>Revisiones</Tab>
        <Tab value="cad"><i class="pi pi-sitemap"></i>Origen</Tab>
      </TabList>
      <TabPanels>
        <TabPanel v-if="n.action==='Proponer alta'&&enabled" value="alta"><Alta :node="n" :cat="cat" :options="options" :modes="modes" :blocks="blocks" :kind="kind" :canClasses="canClasses" @update:kind="v=>emit('update:kind',v)" @classes="c=>emit('classes',c)" @fill="emit('fill')"/></TabPanel>
        <TabPanel v-if="enabled" value="supply">
          <div class="pair">
            <FloatField label="Cómo se consigue"><Select v-model="n.mode" :options="modes" optionLabel="label" optionValue="value" optionDisabled="off" aria-label="Suministro" :invalid="blocks.some(b=>b.field==='mode')" fluid @update:modelValue="n.ack=false"><template #option="{option}"><span class="way" :title="option.why">{{option.label}}<small v-if="option.why">{{isNew?'La clase elegida no lo admite':'Su ficha no lo admite'}}</small></span></template></Select></FloatField>
            <p class="need"><b>{{need}}</b> uds. para un montaje completo</p>
          </div>
          <p class="hint">{{n.id===session.auma?'Por su nombre es un actuador AUMA: se propone comprarlo completo.':HOW[n.mode]}}</p>
          <div class="pair">
            <FloatField v-for="l in lines" :key="l.parent" :label="'Cantidad en '+session.nodes.get(l.parent).name">
              <InputNumber :modelValue="l.quantity" :min="1" :useGrouping="false" fluid :aria-label="'Cantidad en '+session.nodes.get(l.parent).name" @update:modelValue="v=>{if(v)session.edits[l.parent+':'+l.component]=v}"/>
              <small v-if="l.from!==l.quantity" class="changed">El diseño dice {{l.from}}. Explícalo en la justificación.</small>
            </FloatField>
          </div>
          <Button label="Guardar e ir a proceso y calidad" icon="pi pi-arrow-right" size="small" text @click="emit('process')"/>
        </TabPanel>
        <TabPanel value="tech">
          <table class="sides">
            <thead><tr><th></th><th>Diseño</th><th>KiwiKERP</th></tr></thead>
            <tbody><tr v-for="[label,cad,erp] in sides" :key="label" :class="{differs:cad&&erp&&cad!==erp}"><th scope="row">{{label}}</th><td>{{cad||'—'}}</td><td>{{erp||'—'}}</td></tr></tbody>
          </table>
          <details v-if="enabled"><summary>Añadir datos del diseño (opcional)</summary>
            <p class="hint">Sirve para que KiwiKERP los compare con la ficha. Si cambias alguno, vuelve a marcar que los has contrastado.</p>
            <div class="pair"><FloatField v-for="(label,k) in {unit:'Unidad',rev:'Revisión',config:'Configuración',nature:'Naturaleza',supply:'Suministro',material:'Material',properties:'Atributos técnicos'}" :key="k" :label="label"><InputText v-model.trim="n[k]" size="small" :aria-label="label" fluid @update:modelValue="n.ack=false"/></FloatField></div>
          </details>
          <p class="hint">{{/Verificar/.test(result.why)?'El guion indica que el dato no consta. Comprueba con el plano los que puedas; no hace falta rellenarlos.':result.why}}</p>
        </TabPanel>
        <TabPanel v-if="item" value="erp">
          <dl>
            <dt>Listas de materiales</dt><dd>{{item.bom?.map(b=>b.revision+' ('+(BOM[b.status]||b.status)+')').join(', ')||'Ninguna'}}</dd>
            <dt>Revisiones</dt><dd>{{item.revisions?.length?item.revisions.map(r=>typeof r==='object'?Object.values(r).join(' '):r).join(', '):'Ninguna'}}</dd>
            <dt>Ruta</dt><dd>{{item.process||'Ninguna'}}</dd>
            <template v-for="a in attrs" :key="a.name"><dt>{{a.name}}</dt><dd>{{a.value}}</dd></template>
          </dl>
        </TabPanel>
        <TabPanel value="cad">
          <dl>
            <dt>Nombre</dt><dd>{{origin.nombre}}</dd>
            <template v-if="origin.descripcion"><dt>Descripción</dt><dd>{{origin.descripcion}}</dd></template>
            <dt>Definición</dt><dd>#{{n.id}}</dd><dt>Archivo</dt><dd>{{session.source}}</dd>
            <dt>Unidad</dt><dd>{{origin.unit||'Sin declarar'}}</dd><dt>Revisión</dt><dd>{{origin.rev||'Sin declarar'}}</dd>
          </dl>
          <ul v-if="uses.length" class="uses"><li v-for="l in uses" :key="l.pos"><code>{{l.pos}}</code><span>{{l.padre}}<small>Usos {{l.ids.join(', ')}}</small></span><b>× {{l.q}}</b></li></ul>
        </TabPanel>
      </TabPanels>
    </Tabs>
  </div>
</template>
<script>
import {h} from 'vue'
/** Etiqueta encima del campo: los nombres de las piezas son largos y no caben dentro. */
const FloatField=(props,{slots})=>h('div',{class:'field'},[h('span',{class:'name'},props.label),slots.default()])
FloatField.props=['label']
</script>
<style scoped>
.decision{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:16px;grid-template-rows:minmax(0,1fr);min-height:0;height:clamp(330px,calc(100dvh - 258px),640px);overflow-wrap:anywhere}
/* Altura fija: al buscar o elegir un artículo cambia lo de dentro, no el tamaño del diálogo. */
.side-a{display:grid;align-content:start;gap:12px;min-width:0;overflow:auto;scrollbar-width:thin}
.side-a h4{display:flex;align-items:center;gap:9px;margin:0;padding:10px 2px;font-size:14px;color:#213342}
.side-a h4 i{color:#719400}
.side-b{display:flex;flex-direction:column;min-width:0;min-height:0;border:1px solid #e1e9d8;border-radius:11px;overflow:hidden}
.side-b :deep(.p-tab){display:flex;align-items:center;gap:6px;padding:11px 9px;border-radius:0;font-size:13px;font-weight:600}
.side-b :deep(.p-tabpanels){flex:1;min-height:0;padding:15px 16px;background:none;overflow:auto;scrollbar-width:thin}
.side-b :deep(.p-tabpanel){padding:0}
.side-b :deep(.p-tablist-active-bar){height:3px;background:#8fb800}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:0 14px;align-items:end}
.way small{display:block;color:#945c00;font-size:12px}
.lacking{display:flex;align-items:center;gap:7px;margin:0 0 9px;font-size:13px;color:#945c00}
@media(max-width:820px){.decision{grid-template-columns:minmax(0,1fr);grid-template-rows:none;height:auto;min-height:580px;align-content:start}.side-a{overflow:visible}}
.proposal{display:grid;gap:3px;padding:13px 14px;border-left:4px solid var(--tone);border-radius:9px;background:var(--soft)}
.proposal p{margin:0}
.proposal .state{display:flex;align-items:center;gap:7px;color:var(--tone);font-size:13px}
.proposal .state .p-button{margin:-7px -7px -7px auto;height:30px;width:30px}
.proposal strong{font-size:17px;color:#1d2f3f}
.proposal>span{color:#33475a}
.proposal .why{margin-top:5px;font-size:13px}
.struck{text-decoration:line-through;opacity:.75}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.finding{display:grid;gap:7px}
.results{max-height:230px;overflow:auto;border:1px solid #dbe5cf;border-radius:9px}
.results button{display:block;width:100%;text-align:left;padding:8px 11px;border-radius:0;border-bottom:1px solid #edf1ec}
.results>small{padding:10px}
.closed{display:flex;gap:9px;align-items:center;margin:0}
.decision :deep(.field){display:grid;gap:4px;margin-bottom:11px}
.decision :deep(.name){font-size:12px;font-weight:600;color:#576c81}
.hint{margin:0 0 10px;font-size:13px}
.need{margin:0 0 12px}.need b{font-size:18px;color:#1d2f3f}
.changed{color:#945c00}
.sides{margin:0 0 12px}
.sides th,.sides td{padding:6px 8px;background:none;border-bottom:1px solid #edf1ec;font-weight:400;color:#576c81}
.sides td{color:#213342}
.sides thead th{font-size:12px}
.sides .differs td{color:#b33530;font-weight:600}
.check{display:flex;flex-direction:row;align-items:center;gap:9px;margin:0}
.settle{display:grid;gap:10px;padding:12px 13px 2px;border:1px solid #e1e9d8;border-radius:9px;background:#fbfcf8}
.gone{display:flex;align-items:center;gap:4px;margin:-6px 0 0;font-size:13px}
dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0;font-size:13px}
dt{color:#576c81}dd{margin:0;text-align:right}
.uses{list-style:none;margin:12px 0 0;padding:0}
.uses li{display:flex;gap:9px;padding:7px 0;border-top:1px solid #edf1ec;font-size:13px}
.uses span{flex:1;min-width:0}
.uses code{color:#576c81}
</style>
