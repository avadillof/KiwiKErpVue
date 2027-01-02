<script setup>
import {computed,nextTick,ref,watch} from 'vue'
import Button from 'primevue/button'
import Select from 'primevue/select'
import {ORIGIN,STEP,certificatesApi,moment} from '@/services/Calidad/certificatesApi'
import {PERM} from '@/services/Frm_Main/permissions'
import {useSecurityStore} from '@/stores/securityStore'
import Controles from './Controles.vue'
import {ETIQUETAS,NATURALEZAS,naturalezaSugerida,pideNaturaleza,SIN_EXIGENCIAS,series,exigido,faseDe,heredados,posicion} from './ruta.mjs'
/** Cómo se sigue la pieza y qué se le exige, elegido de lo que hay en Calidad: certificados y controles en fábrica. */
const props=defineProps(['session','node','shop','kept','canSheet'])
const emit=defineEmits(['route','sheet'])
const n=computed(()=>props.node)
const WAYS=[
  {value:'Por número de serie',icon:'pi pi-qrcode',help:'Cada unidad lleva el suyo y guarda su historia.'},
  {value:'Por lote',icon:'pi pi-th-large',help:'Las unidades de una misma tanda comparten número.'},
  {value:'No aplica',icon:'pi pi-minus-circle',help:'Solo se cuentan existencias.'}
]
const guess=computed(()=>props.session?naturalezaSugerida(props.session,n.value):'')
const tags=computed(()=>series(n.value,props.kept))
const way=computed(()=>WAYS.find(w=>w.value===props.kept?.tracking))
/** Lo que se exige a la pieza: nada, que es una decisión, o certificados de los tipos configurados en Calidad. */
const security=useSecurityStore(),canAdd=computed(()=>security.hasPermission(PERM.CERTIFICATES_SETUP))
const makes=computed(()=>n.value.mode==='MAKE')
const inherited=computed(()=>heredados(n.value,props.shop)),own=computed(()=>n.value.certificados||[])
const types=computed(()=>props.shop?.certificates?.types.filter(t=>t.active&&!own.value.some(c=>c.typeId===t.id)&&!inherited.value.some(r=>r.typeId===t.id)))
const wanted=ref(false),pick=ref(null)
const ASKS=computed(()=>[
  {value:'none',icon:'pi pi-minus-circle',label:makes.value?'Sin certificado':'No se exige nada',help:makes.value?'Bastan los controles de su ruta, si los lleva.':'Basta con recibirla bien.'},
  {value:'some',icon:'pi pi-verified',label:'Exige certificado',help:'De los tipos configurados en Calidad.'}
])
const asks=computed(()=>own.value.length||wanted.value?'some':n.value.quality===SIN_EXIGENCIAS?'none':'')
let before=[]
function demand(v){
  if(v===asks.value)return
  wanted.value=v==='some'
  // Lo elegido se recupera si se vuelve atrás.
  if(v==='none'){before=own.value;n.value.certificados=[]}
  else n.value.certificados=before
  Object.assign(n.value,v==='none'?{quality:SIN_EXIGENCIAS,control:SIN_EXIGENCIAS}:{quality:'',control:''})
}
function add(id){
  const t=types.value.find(x=>x.id===id)
  n.value.certificados=[...own.value,{typeId:t.id,code:t.code,name:t.name}]
  void nextTick(()=>{pick.value=null})
}
const drop=id=>{wanted.value=true;n.value.certificados=own.value.filter(c=>c.typeId!==id)}
const typeOf=id=>props.shop?.certificates?.types.find(t=>t.id===id)
/** De quién es el documento y qué se para mientras falta. */
const says=id=>{const t=typeOf(id);return t?ORIGIN[t.origin]+'. '+(t.duePending==='NEVER'?'Si falta, solo avisa.':'Sin él no se puede '+STEP[t.duePending].toLowerCase()+'.'):''}
/** Lo escrito a mano en la versión anterior. */
const note=computed(()=>[n.value.quality,n.value.control].filter(x=>x&&x!==SIN_EXIGENCIAS).join('. '))
const forget=()=>Object.assign(n.value,{quality:'',control:''})
/** Los de un artículo que ya existe, tal como los resuelve Calidad. */
const live=ref(null)
watch(()=>props.kept?.id,async id=>{
  live.value=null
  if(!id||!props.shop?.certificates)return
  const found=await certificatesApi.product(id).catch(()=>null)
  if(id===props.kept?.id)live.value=found
},{immediate:true})
// ---- Controles en fábrica: se hacen dentro de una fase, así que cuelgan de una operación de su ruta.
const ops=computed(()=>(n.value.ruta?.operations||[]).map(o=>({key:o.key,label:posicion(n.value.ruta,o.key)+' '+(faseDe(o,props.shop)||'Sin fase')})))
const fixed=computed(()=>!!(n.value.ruta?.approved||n.value.ruta?.applied))
const controls=computed(()=>(n.value.ruta?.operations||[]).flatMap(o=>o.controls.map((c,i)=>({...c,i,key:o.key,at:posicion(n.value.ruta,o.key),phase:faseDe(o,props.shop)||'Sin fase',checks:props.shop?.controls.find(x=>x.id===c.controlId)?.checks}))))
const picking=ref(false)
const lift=c=>n.value.ruta.operations.find(o=>o.key===c.key).controls.splice(c.i,1)
</script>
<template>
  <div class="quality">
    <section v-if="pideNaturaleza(n)" class="block">
      <h4><i class="pi pi-box"></i>Naturaleza de fabricación<small v-if="!n.naturaleza">Sin decidir</small></h4>
      <div class="ways" role="radiogroup" aria-label="Naturaleza de fabricación">
        <button v-for="w in NATURALEZAS" :key="w.value" type="button" role="radio" :aria-checked="n.naturaleza===w.value" class="way" @click="n.naturaleza=n.naturaleza===w.value?'':w.value"><i :class="{ASSEMBLY:'pi pi-sitemap',MATERIAL:'pi pi-cog',PHYSICAL:'pi pi-box'}[w.value]"></i><span><b>{{w.label}}</b><small>{{w.help}}</small><small v-if="w.value===guess&&!n.naturaleza" class="guess">Parece esta por su sitio en el diseño</small></span><i class="tick pi pi-check-circle"></i></button>
      </div>
    </section>
    <section class="block">
      <h4><i class="pi pi-sitemap"></i>Trazabilidad<small v-if="kept">La de su ficha en KiwiKERP</small><small v-else-if="!n.tracking">Sin decidir</small></h4>
      <div v-if="kept" class="from"><i :class="way.icon"></i><span><b>{{way.value}}</b><small>{{way.help}}</small></span><Button v-if="canSheet" label="Abrir ficha" icon="pi pi-tag" text size="small" @click="emit('sheet')"/></div>
      <div v-else class="ways" role="radiogroup" aria-label="Trazabilidad">
        <button v-for="w in WAYS" :key="w.value" type="button" role="radio" :aria-checked="n.tracking===w.value" class="way" @click="n.tracking=n.tracking===w.value?'':w.value"><i :class="w.icon"></i><span><b>{{w.value}}</b><small>{{w.help}}</small></span><i class="tick pi pi-check-circle"></i></button>
      </div>
      <div v-if="tags.serial&&n.mode==='MAKE'" class="tags"><i class="pi pi-print"></i><span><b>Etiquetas al fabricar</b><small>KiwiKERP numera cada unidad al terminar la orden. No hace falta una operación para eso.</small></span>
        <em v-if="kept">{{ETIQUETAS.find(e=>e.value===tags.labels)?.label}}</em>
        <Select v-else :modelValue="tags.labels" :options="ETIQUETAS" optionLabel="label" optionValue="value" size="small" aria-label="Etiquetas de las series al fabricar" @update:modelValue="v=>n.etiquetas=v"/></div>
    </section>
    <section v-if="kept" class="block">
      <h4><i class="pi pi-verified"></i>Certificados<small>Los de Calidad</small></h4>
      <ul v-if="live?.lines.some(l=>!l.excluded)"><li v-for="l in live.lines.filter(x=>!x.excluded)" :key="l.id"><span><b>{{l.typeName}}</b><small>{{l.inherited?'Lo pide su clase, '+l.className:'Propio del artículo'}}</small></span><span class="crit">{{moment(l)}}</span></li></ul>
      <p v-else class="empty">{{live?'No se le exige ninguno.':'No puedes ver los certificados de este artículo, o no se han podido leer.'}}</p>
      <p v-if="note" class="note"><i class="pi pi-pencil"></i><span>Nota de este expediente: {{note}}</span><Button icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Quitar la nota" @click="forget"/></p>
    </section>
    <section v-else class="block">
      <h4><i class="pi pi-verified"></i>Certificados<small v-if="!asks&&!exigido(n,shop)">Sin decidir</small></h4>
      <ul v-if="inherited.length"><li v-for="r in inherited" :key="r.id"><span><b>{{r.typeName}}</b><small>{{says(r.typeId)}}</small></span><span class="crit">Lo pide su clase</span></li></ul>
      <div v-else class="ways two" role="radiogroup" aria-label="Certificados que se exigen">
        <button v-for="w in ASKS" :key="w.value" type="button" role="radio" :aria-checked="asks===w.value" class="way" @click="demand(w.value)"><i :class="w.icon"></i><span><b>{{w.label}}</b><small>{{w.help}}</small></span><i class="tick pi pi-check-circle"></i></button>
      </div>
      <template v-if="asks==='some'||inherited.length">
        <ul v-if="own.length" class="own"><li v-for="c in own" :key="c.typeId"><span><b>{{c.name}}</b><small>{{says(c.typeId)}}</small></span><span class="crit">{{makes?'Al fabricarla':'Al recibirla'}}</span><Button icon="pi pi-times" text rounded size="small" severity="secondary" :aria-label="'Quitar '+c.name" @click="drop(c.typeId)"/></li></ul>
        <Select v-if="types?.length&&canAdd" v-model="pick" :options="types" optionLabel="name" optionValue="id" filter :placeholder="own.length||inherited.length?'Añadir otro tipo de certificado':'Elige el tipo de certificado'" aria-label="Tipo de certificado" class="pick" fluid @update:modelValue="v=>v&&add(v)"><template #option="{option}"><span class="opt">{{option.name}}<small>{{says(option.id)}}</small></span></template></Select>
        <p v-else-if="!inherited.length||!canAdd" class="empty">{{!shop?'Leyendo los tipos de certificado…':!shop.certificates?'No tienes permiso para ver los tipos de certificado de Calidad.':!canAdd?'Exigir un certificado necesita el permiso de configurarlos en Calidad.':own.length?'Ya están todos los tipos activos.':'No hay ningún tipo de certificado activo. Se crean en Calidad, en Tipos de certificado.'}}</p>
        <p v-if="own.length" class="hint">Queda puesto en Calidad al crear el artículo.</p>
      </template>
      <p v-if="note" class="note"><i class="pi pi-pencil"></i><span>Nota anterior, que no exige nada: {{note}}</span><Button icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Quitar la nota" @click="forget"/></p>
    </section>
    <section v-if="makes" class="block">
      <h4><i class="pi pi-list-check"></i>Controles en fábrica<small v-if="controls.length">{{controls.length}}</small></h4>
      <ul v-if="controls.length"><li v-for="c in controls" :key="c.key+c.i"><span class="seq">{{c.at}}</span><span><b>{{c.name||'Sin nombre'}}</b><small>{{c.phase}}</small></span><span class="crit">{{c.criterion||c.checks||''}}</span><Button v-if="!fixed" icon="pi pi-times" text rounded size="small" severity="secondary" :aria-label="'Quitar '+c.name" @click="lift(c)"/></li></ul>
      <p v-else class="empty">{{ops.length?'Su ruta no lleva ninguno.':'Se hacen dentro de una operación: primero hay que definir la ruta.'}}</p>
      <Button v-if="ops.length&&!fixed" label="Elegir de Calidad" icon="pi pi-list-check" outlined size="small" class="choose" @click="picking=true"/>
      <p v-else-if="ops.length" class="hint">La ruta está aprobada. Para cambiarlos, pulsa «Volver a editar» en la ruta.</p>
      <Button v-if="!ops.length||fixed" :label="ops.length?'Ir a la ruta':'Definir la ruta'" icon="pi pi-arrow-right" iconPos="right" text size="small" @click="emit('route')"/>
      <Controles v-model:visible="picking" :shop="shop" :route="n.ruta"/>
    </section>
  </div>
</template>
<style scoped>
.quality{display:grid;gap:13px;align-content:start}
.block{padding:15px 17px;border:1px solid #e1e9d8;border-radius:12px;background:#fff;min-width:0}
h4{display:flex;align-items:center;gap:9px;margin:0 0 11px;font-size:14px;color:#213342}h4 i{color:#719400}h4 small{margin-left:auto}
.ways{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:10px}
.way.way,.way.way:hover{display:flex;align-items:flex-start;gap:12px;padding:12px 13px;border:1px solid #dce5d2;border-radius:11px;background:#fbfcf8;color:#213342;text-align:left}
.way.way:hover{border-color:#b9cf7c}.way>i:first-child{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:9px;background:#eef2ea;color:#5d7282}
.way>span{flex:1;min-width:0}.way b{font-size:13.5px}.way .tick{visibility:hidden;margin-top:2px;color:#719400}
.way.way[aria-checked=true]{border-color:#9cc10a;background:#f4f9e6;box-shadow:inset 0 0 0 1px #9cc10a}.way[aria-checked=true]>i:first-child{background:#e4f0cc;color:#3f5c00}.way[aria-checked=true] .tick{visibility:visible}
.from{display:flex;align-items:center;gap:12px}.from>i{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:9px;background:#e4f0cc;color:#3f5c00}.from>span{flex:1;min-width:0}.from b{display:block;font-size:13.5px}
.tags{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:12px;padding-top:12px;border-top:1px solid #f0f3ed}.tags>i{width:34px;text-align:center;color:#3f5c00}.tags>span{flex:1 1 220px;min-width:0}.tags b{display:block;font-size:13.5px}.tags em{font-style:normal;font-weight:600}
.guess{display:block;color:#4f7000;font-weight:600}
.two{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}
.pick{margin-top:12px}.own{margin-top:12px!important}.opt small{display:block;white-space:normal}.hint{margin:8px 0 0;font-size:12.5px;color:#576c81}
.block>.choose.choose{margin:9px 0 0}
.note{display:flex;align-items:center;gap:9px;margin:12px 0 0;padding:6px 6px 6px 12px;border-radius:9px;background:#f4f6f3;font-size:13px;color:#4f6277}.note span{flex:1;min-width:0;overflow-wrap:anywhere}
ul{list-style:none;margin:0;padding:0}li{display:flex;align-items:center;gap:12px;padding:8px 0;border-top:1px solid #f0f3ed;font-size:13px}li:first-child{border:0;padding-top:0}li>span:not(.seq){flex:1 1 40%;min-width:0}
.seq{display:grid;place-items:center;flex:none;width:32px;height:26px;border-radius:8px;background:#e4f0cc;color:#3f5c00;font-weight:700;font-size:12.5px}
.crit{flex:1 1 45%;text-align:right;overflow-wrap:anywhere}.crit.none{color:#945c00}.empty{margin:0 0 4px}.block>.p-button{margin:5px 0 -5px -9px}
</style>
