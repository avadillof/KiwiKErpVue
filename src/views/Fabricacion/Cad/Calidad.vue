<script setup>
import {computed,ref} from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import {faseDe,posicion} from './ruta.mjs'
/** Cómo se sigue la pieza y qué tiene que cumplir. Los controles de cada operación se ven aquí, pero se ponen en la ruta. */
const props=defineProps(['node','shop','kept','canSheet'])
const emit=defineEmits(['route','sheet'])
const n=computed(()=>props.node)
const WAYS=[
  {value:'Por número de serie',icon:'pi pi-qrcode',help:'Cada unidad lleva el suyo y guarda su historia.'},
  {value:'Por lote',icon:'pi pi-th-large',help:'Las unidades de una misma tanda comparten número.'},
  {value:'No aplica',icon:'pi pi-minus-circle',help:'Solo se cuentan existencias.'}
]
const way=computed(()=>WAYS.find(w=>w.value===props.kept?.tracking))
/** Lo que se exige: nada, que es una decisión y queda escrita, o un ensayo o certificado con su criterio. */
const NONE='No aplica'
const ASKS=[
  {value:'none',icon:'pi pi-minus-circle',label:'No se exige nada',help:'Ni ensayo ni certificado. Basta con recibirla o montarla bien.'},
  {value:'some',icon:'pi pi-verified',label:'Exige ensayo o certificado',help:'Di cuál y cuándo se acepta.'}
]
const wanted=ref(false)
const asks=computed(()=>n.value.quality===NONE&&n.value.control===NONE?'none':wanted.value||n.value.quality||n.value.control?'some':'')
let typed={quality:'',control:''}
function demand(v){
  if(v===asks.value)return
  // Lo escrito se recupera si se vuelve atrás.
  if(v==='none')typed={quality:n.value.quality,control:n.value.control}
  wanted.value=v==='some'
  Object.assign(n.value,v==='none'?{quality:NONE,control:NONE}:typed)
}
const controls=computed(()=>(n.value.ruta?.operations||[]).flatMap(o=>o.controls.map(c=>({...c,at:posicion(n.value.ruta,o.key),phase:faseDe(o,props.shop)||'Sin fase'}))))
</script>
<template>
  <div class="quality">
    <section class="block">
      <h4><i class="pi pi-sitemap"></i>Trazabilidad<small v-if="kept">La de su ficha en KiwiKERP</small><small v-else-if="!n.tracking">Sin decidir</small></h4>
      <div v-if="kept" class="from"><i :class="way.icon"></i><span><b>{{way.value}}</b><small>{{way.help}} Los certificados y ensayos que exija son los configurados en Calidad para este artículo.</small></span><Button v-if="canSheet" label="Abrir ficha" icon="pi pi-tag" text size="small" @click="emit('sheet')"/></div>
      <div v-else class="ways" role="radiogroup" aria-label="Trazabilidad">
        <button v-for="w in WAYS" :key="w.value" type="button" role="radio" :aria-checked="n.tracking===w.value" class="way" @click="n.tracking=n.tracking===w.value?'':w.value"><i :class="w.icon"></i><span><b>{{w.value}}</b><small>{{w.help}}</small></span><i class="tick pi pi-check-circle"></i></button>
      </div>
    </section>
    <section class="block">
      <h4><i class="pi pi-verified"></i>Qué se exige a la pieza terminada<small v-if="kept">Opcional, solo para este diseño</small><small v-else-if="!asks">Sin decidir</small></h4>
      <div class="ways two" role="radiogroup" aria-label="Qué se exige a la pieza terminada">
        <button v-for="w in ASKS" :key="w.value" type="button" role="radio" :aria-checked="asks===w.value" class="way" @click="demand(w.value)"><i :class="w.icon"></i><span><b>{{w.label}}</b><small>{{w.help}}</small></span><i class="tick pi pi-check-circle"></i></button>
      </div>
      <div v-if="asks==='some'" class="ask"><div class="entry"><label for="cad-quality">Ensayo o certificado</label><InputText id="cad-quality" v-model="n.quality" placeholder="Certificado 3.1, prueba de estanquidad…" fluid/></div>
        <div class="entry"><label for="cad-control">Criterio de aceptación</label><Textarea id="cad-control" v-model="n.control" rows="1" autoResize placeholder="Valor, tolerancia o norma que debe cumplir" fluid/></div></div>
    </section>
    <section v-if="n.mode==='MAKE'" class="block">
      <h4><i class="pi pi-list-check"></i>Controles durante la fabricación<small v-if="controls.length">{{controls.length}}</small></h4>
      <ul v-if="controls.length"><li v-for="(c,i) in controls" :key="i"><span class="seq">{{c.at}}</span><span><b>{{c.name||'Sin nombre'}}</b><small>{{c.phase}}</small></span><span class="crit" :class="{none:!c.criterion}">{{c.criterion||'Sin criterio de aceptación'}}</span></li></ul>
      <p v-else class="empty">{{n.ruta?.operations.length?'Ninguna operación de la ruta lleva controles.':'Aparecerán aquí cuando definas la ruta.'}}</p>
      <Button :label="n.ruta?.operations.length?'Editarlos en la ruta':'Definir la ruta'" icon="pi pi-arrow-right" iconPos="right" text size="small" @click="emit('route')"/>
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
.two{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}
.ask{margin-top:13px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.entry{min-width:0}.entry :deep(textarea){min-height:36px;padding-block:8px;line-height:1.35}.entry label{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
ul{list-style:none;margin:0;padding:0}li{display:flex;align-items:center;gap:12px;padding:8px 0;border-top:1px solid #f0f3ed;font-size:13px}li:first-child{border:0;padding-top:0}li>span:nth-child(2){flex:1 1 40%;min-width:0}
.seq{display:grid;place-items:center;flex:none;width:32px;height:26px;border-radius:8px;background:#e4f0cc;color:#3f5c00;font-weight:700;font-size:12.5px}
.crit{flex:1 1 45%;text-align:right;overflow-wrap:anywhere}.crit.none{color:#945c00}.empty{margin:0 0 4px}.block>.p-button{margin:5px 0 -5px -9px}
@media(max-width:620px){.ask{grid-template-columns:minmax(0,1fr)}}
</style>
