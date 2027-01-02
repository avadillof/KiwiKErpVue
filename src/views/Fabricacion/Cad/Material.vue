<script setup>
import {computed,defineAsyncComponent,reactive,ref,useId,watch} from 'vue'
import Button from 'primevue/button'
import InputNumber from 'primevue/inputnumber'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Textarea from 'primevue/textarea'
import ProductLookup from '@/components/shared/ProductLookup.vue'
import {PERM} from '@/services/Frm_Main/permissions'
import {useSecurityStore} from '@/stores/securityStore'
import {cadMaterials,cadProblem,checkProduct} from './consulta'
import Origen from './Origen.vue'
import {alDia,codigo,medida,propuestaDe,quienGasta,repetida,sumaMateria} from './ruta.mjs'
/**
 * Una materia prima de la pieza: la que propone la IA (`hint`), una ya añadida que se modifica (`value`) o una desde cero.
 * La IA rellena; quien acepta es la persona. Un producto parecido nunca se elige solo.
 */
const props=defineProps(['session','hint','value','places','operation','units','kind','taken','own','locked'])
const emit=defineEmits(['save','cancel','discard'])
const uid=useId(),h=props.hint,v=props.value,unitOf=h?medida(h.unit):''
// Las propuestas de antes solo traían el total: no se sabe qué parte es neta, y se dice.
const lump=!!h&&h.net==null&&h.allowance==null&&h.waste==null&&h.quantity!=null
const was=v&&alDia(props.session,v)
const form=reactive({item:v?{id:v.productId,alta:v.productId?null:v.alta||null,code:was.code,description:was.description,unit:was.unit}:null,net:v?v.net??v.quantity:h?.net??(lump?h.quantity:null),allowance:(v||h)?.allowance??null,waste:(v||h)?.waste??null,
  reason:(v||h)?.reason||'',basis:v?.basis||(h?'ESTIMATE':'MANUAL'),operation:props.operation??null})
// La ruta se puede elegir después de abrir la propuesta: su operación se pone sola hasta que alguien la cambie.
const placed=ref(!!v)
watch(()=>props.operation,x=>{if(!placed.value)form.operation=x??null})
const total=computed(()=>sumaMateria(form)),unit=computed(()=>form.item?.unit||unitOf)
const mine=()=>{form.basis='MANUAL'}
// ---- El producto: primero, lo que ya hay en KiwiKERP.
const near=ref(h?.candidates||[]),looking=ref(false)
if(h&&!near.value.length){
  looking.value=true
  cadMaterials(h.description).then(r=>{near.value=r||[]}).catch(()=>{}).finally(()=>{looking.value=false})
}
const refused=ref(''),pick=p=>{refused.value='';form.item=p&&{id:p.pkid??p.id,code:p.code,description:p.description,unit:p.uomDescription??p.unit}}
const other=computed(()=>!!unitOf&&!!form.item?.unit&&medida(form.item.unit).toLowerCase()!==unitOf.toLowerCase())
// ---- O se propone uno nuevo con la ficha de siempre. Se queda en el expediente: nace al confirmar, con todo lo demás, y vale para las demás piezas.
const Ficha=defineAsyncComponent(()=>import('@/views/Frm_Products/Frm_Product.vue'))
const security=useSecurityStore(),canCreate=computed(()=>security.hasPermission(PERM.PROD_EDIT))
const sheet=ref(),opening=ref(null)
const ours=computed(()=>(props.session.altas||[]).filter(a=>!props.taken?.includes(a.code)).map(a=>({...a,used:quienGasta(props.session,a.id).map(n=>n.code||n.name)})))
const take=a=>{refused.value='';form.item={id:null,alta:a.id,code:a.code,description:a.description,unit:a.unit}}
const current=computed(()=>form.item&&!form.item.id?propuestaDe(props.session,{alta:form.item.alta}):null)
function show(initial,old){
  const args=[undefined,initial,{note:'Se guarda en este expediente como propuesta. El producto se creará en KiwiKERP al confirmar, junto con las listas y las rutas.',save:form=>propose(form,old)}]
  refused.value=''
  // La primera vez hay que esperar a que cargue.
  if(sheet.value)sheet.value.open(...args)
  else opening.value=args
}
watch(sheet,f=>{if(f&&opening.value){f.open(...opening.value);opening.value=null}})
function create(){
  const id=unitOf&&props.units?.find(u=>u.label.toLowerCase()===unitOf.toLowerCase())?.id,text=h?[h.description,h.grade].filter(Boolean).join(' '):''
  show({code:codigo(text,45),description:text,descriptionEn:text,purchase:true,sale:false,supplyStrategy:'BUY',purchasesDescription:h?.reason||'',
    ...(id?{uomId:id,uomIdPurchases:id}:{}),...(props.kind?.category?{productCategoryId:props.kind.category}:{}),...(props.kind?.type?{categoryId:props.kind.type}:{})},null)
}
/** Devuelve por qué no vale, y entonces la ficha sigue abierta. */
async function propose(data,old){
  const twin=repetida(props.session,data,old?.id)
  if(twin)return twin.text
  let r
  try{r=await checkProduct(data)}catch(e){return cadProblem(e).message}
  if(r.issues.length)return r.issues.join(' ')
  const same=r.candidates[0]
  if(same)return 'Ya existe en KiwiKERP: '+same.code+', '+same.name+(same.deleted?'. Está eliminado: usa otro código y otra descripción.':'. Elígelo con el buscador en vez de crear otro.')
  const a={id:old?.id||Math.random().toString(36).slice(2,10),code:String(data.code).trim(),description:String(data.description).trim(),unit:props.units?.find(u=>u.id===(data.uomId??data.uomIdPurchases))?.label||'',form:data}
  props.session.altas=old?props.session.altas.map(x=>x.id===a.id?a:x):[...props.session.altas||[],a]
  take(a)
}
/** Solo lo que ninguna pieza gasta. */
const forget=a=>{props.session.altas=props.session.altas.filter(x=>x.id!==a.id);if(form.item?.alta===a.id)form.item=null}
const bad=computed(()=>!form.item?'':form.item.code===props.own?'Es la misma pieza que estás fabricando. Elige otro producto.':props.taken?.includes(form.item.code)?'Ese producto ya está en la lista.':'')
const ready=computed(()=>!!form.item&&form.net>0&&!bad.value&&!props.locked)
function save(){
  emit('save',{...(v||{classId:null,uomId:null,tracking:null}),productId:form.item.id??null,alta:form.item.id?null:form.item.alta||null,code:form.item.code,description:form.item.description,unit:form.item.unit,
    net:form.net,allowance:form.allowance,waste:form.waste,quantity:total.value,reason:form.reason,basis:form.basis,...(h?{from:h.description}:{})},form.operation)
}
const amount=x=>x==null?'sin dato':Number(x).toLocaleString('es-ES',{maximumFractionDigits:6})
</script>
<template>
  <section class="one" :class="{ia:h}">
    <header v-if="h"><h4><i class="pi pi-sparkles"></i>La IA propone: {{h.description}}</h4><Tag v-if="h.grade" :value="h.grade" severity="success"/><Origen v-if="h.grade" :basis="{kind:h.gradeBasis,source:h.document}"/></header>
    <h4 v-else>{{v?'Modificar '+v.code:'Añadir materia prima'}}</h4>
    <div v-if="h" class="tech">
      <p v-if="h.document">En el plano {{h.document}}: «{{h.quote}}»</p>
      <p v-for="u in h.unknown||[]" :key="u" class="miss"><i class="pi pi-question-circle"></i>Sin confirmar: {{u}}</p>
      <p v-if="!h.grade&&!h.unknown" class="miss"><i class="pi pi-question-circle"></i>Calidad del material sin confirmar.</p>
    </div>

    <div class="entry wide"><label>Producto</label>
      <div v-if="!form.item&&ours.length" class="near"><small>Ya propuestos en este expediente:</small>
        <div v-for="a in ours" :key="a.id" class="mine"><button type="button" class="cand" :disabled="locked" @click="take(a)"><b>{{a.code}}</b><span>{{a.description}}</span><small>{{a.used.length?'En '+a.used.join(', '):'Sin usar'}}</small></button><Button v-if="!a.used.length" icon="pi pi-trash" text rounded size="small" severity="secondary" :aria-label="'Quitar la propuesta '+a.code" :disabled="locked" @click="forget(a)"/></div></div>
      <div v-if="h&&!form.item" class="near">
        <small v-if="looking"><i class="pi pi-spin pi-spinner"></i> Buscando parecidos en KiwiKERP</small>
        <template v-else-if="near.length"><small>Parecidos que ya hay en KiwiKERP. Comprueba cuál es equivalente:</small>
          <button v-for="c in near" :key="c.id" type="button" class="cand" :disabled="locked" @click="pick(c)"><b>{{c.code}}</b><span>{{c.description}}</span><small>{{c.unit}}</small></button></template>
        <small v-else>No hay nada parecido en KiwiKERP. Búscalo de otra forma o créalo con los datos de la propuesta.</small>
      </div>
      <div class="choice"><ProductLookup :modelValue="form.item?.id??null" :label="form.item?form.item.code+(form.item.description?' — '+form.item.description:''):''" mode="material" :disabled="locked" placeholder="Buscar por código o descripción" @selected="pick" @cleared="pick(null)"/>
        <Button v-if="current" label="Editar propuesta" icon="pi pi-pencil" outlined :disabled="!canCreate||locked" @click="show(current.form,current)"/>
        <Button v-else label="Crear producto" icon="pi pi-plus" outlined :disabled="!canCreate||locked" :title="canCreate?'Abre la ficha de producto'+(h?' con los datos de la propuesta':'')+'. Se guarda en el expediente y se crea al confirmar':'No tienes permiso para crear productos'" @click="create"/></div>
      <small v-if="form.item&&!form.item.id" class="new"><Tag value="Nuevo" severity="success"/>Propuesto en este expediente. Se creará en KiwiKERP al confirmar.{{current&&quienGasta(session,current.id).length>1?' Lo gastan varias piezas: si lo cambias, cambia en todas.':''}}</small>
    </div>

    <div class="sums wide">
      <div class="entry"><label :for="uid+'n'">Cantidad neta</label><InputNumber :inputId="uid+'n'" v-model="form.net" :min="0" :maxFractionDigits="6" locale="es-ES" placeholder="Sin dato" :disabled="locked" fluid @update:modelValue="mine"/></div>
      <div class="entry"><label :for="uid+'a'">Sobrematerial</label><InputNumber :inputId="uid+'a'" v-model="form.allowance" :min="0" :maxFractionDigits="6" locale="es-ES" placeholder="Sin dato" :disabled="locked" fluid @update:modelValue="mine"/></div>
      <div class="entry"><label :for="uid+'w'">Merma</label><InputNumber :inputId="uid+'w'" v-model="form.waste" :min="0" :maxFractionDigits="6" locale="es-ES" placeholder="Sin dato" :disabled="locked" fluid @update:modelValue="mine"/></div>
      <div class="entry total"><span>Total por unidad</span><b>{{total===null?'Falta la neta':amount(total)+' '+unit}}</b><Origen v-if="h&&form.basis==='ESTIMATE'" :basis="{kind:'ESTIMATE',reason:h.reason}"/></div>
      <small v-if="lump" class="wide">La IA dio {{amount(h.quantity)}} {{unitOf}} en total, sin separar. Está puesto como neta: repártelo si incluye sobrematerial o merma.</small>
      <small v-else-if="h&&(h.net==null||h.allowance==null||h.waste==null)" class="wide">Lo que sale «Sin dato» no se ha podido calcular con los planos ni con el 3D.</small>
    </div>
    <div v-if="places.length>1" class="entry"><label :for="uid+'o'">Se gasta en la operación</label><Select :labelId="uid+'o'" v-model="form.operation" @change="placed=true" :options="places" optionLabel="label" optionValue="value" placeholder="Sin indicar" aria-label="Se gasta en la operación" :disabled="locked" fluid/></div>
    <div class="entry wide"><label :for="uid+'r'">{{h?'Justificación técnica, redactada por la IA':'Justificación (opcional)'}}</label><Textarea :id="uid+'r'" v-model="form.reason" rows="2" autoResize maxlength="500" placeholder="Formato de partida, largo de corte…" :disabled="locked" fluid/></div>
    <Message v-if="other" severity="warn" size="small" class="wide">La IA calculó en {{unitOf}} y este producto se cuenta en {{form.item.unit}}. Pon las cantidades en {{form.item.unit}}.</Message>
    <Message v-if="refused||bad" severity="warn" size="small" class="wide">{{refused||bad}}</Message>
    <div class="wide end"><small v-if="!form.item">Elige o crea el producto para poder {{h?'aceptar':'guardar'}}.</small><Button v-if="h" label="Descartar" text severity="secondary" size="small" :disabled="locked" @click="emit('discard')"/><Button v-else label="Cancelar" text severity="secondary" size="small" @click="emit('cancel')"/>
      <Button :label="h?'Aceptar y añadir a la lista':v?'Guardar cambios':'Añadir a la lista'" icon="pi pi-check" size="small" :disabled="!ready" @click="save"/></div>
    <Ficha v-if="sheet||opening" ref="sheet"/>
  </section>
</template>
<style scoped>
.one{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 14px;padding:14px 16px;border:1px solid #e1e9d8;border-radius:11px;background:#fbfcf8;overflow:visible!important}
.one.ia{border-color:#dccdf3;background:#fcfaff}
.one header{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;min-height:0;padding:0;border:0;background:none}.one header,.one>h4,.wide,.tech{grid-column:1/-1}
h4{display:flex;align-items:center;gap:9px;margin:0;font-size:14.5px;color:#213342}.ia h4 i{color:#6a3fab}
.tech{display:grid;gap:5px}.tech p{margin:0;color:#4f6277;line-height:1.45}.tech .miss{display:flex;gap:7px;color:#8a4c00}.miss i{margin-top:3px;font-size:13px}
.entry{min-width:0}.entry label,.total>span:first-child{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
.mine{display:flex;align-items:center;gap:6px}.new{display:flex;align-items:center;gap:8px}.near{display:grid;gap:6px;margin-bottom:9px}
button.cand.cand{display:flex;align-items:baseline;gap:10px;width:100%;padding:8px 12px;border:1px solid #dce5d2;border-radius:9px;background:#fff;text-align:left;font-weight:400;color:#33475b}button.cand.cand:hover:not(:disabled){border-color:#9cc10a;background:#f6faea}.cand b{flex:none;color:#213342}.cand span{flex:1;min-width:0}
.choice{display:flex;gap:9px}.choice>:first-child{flex:1;min-width:0}.choice>:nth-child(2){flex:none}
.sums{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 14px}.sums small{grid-column:1/-1}.total b{display:block;padding:7px 0 2px;font-size:16px;color:#1d3324;font-variant-numeric:tabular-nums}
.end{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px}.end small{margin-right:auto}
@media(max-width:620px){.one{grid-template-columns:minmax(0,1fr)}.sums{grid-template-columns:repeat(2,minmax(0,1fr))}.choice{flex-wrap:wrap}.choice>:first-child{flex-basis:100%}}
</style>
