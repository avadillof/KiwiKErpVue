<script setup>
import {computed} from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import {SEGUIMIENTO} from './propuesta.mjs'
import {clases,estrategia} from './compatibilidad.mjs'
import {isManufacturingStrategy} from '@/services/Productos/supplyRules'
/** Lo imprescindible de un artículo nuevo. Lo que no se sabe se deja vacío: el alta espera, no se inventa. */
const props=defineProps(['node','cat','options','modes','blocks','kind','canClasses'])
const emit=defineEmits(['fill','classes','update:kind'])
const n=computed(()=>props.node)
const classes=computed(()=>props.options?.technicalClasses||[]),units=computed(()=>props.options?.units||[])
const same=(a,b)=>!!a&&!!b&&a.trim().toLowerCase()===b.trim().toLowerCase()
const loose=v=>v.toUpperCase().replace(/[^A-Z0-9]/g,'')
const twin=computed(()=>props.cat.rows.find(a=>same(a.code,n.value.code)||same(a.description,n.value.description)))
const close=computed(()=>!twin.value&&loose(n.value.code).length>2&&props.cat.rows.find(a=>loose(a.code)===loose(n.value.code)))
/** Las características de la clase y las que hereda. */
const attributes=computed(()=>{
  const line=[]
  for(let c=classes.value.find(x=>x.id===n.value.alta.classId);c&&line.length<20;c=classes.value.find(x=>x.id===c.parentId))line.push(c.id)
  return (props.options?.technicalAttributes||[]).filter(a=>a.classId===line[0]||line.includes(a.classId)&&a.inheritable)
})
const choices=a=>{
  if(a.dataType==='BOOLEAN')return [{label:'Sí',value:'true'},{label:'No',value:'false'}]
  return String(a.options||'').split(/[\n|]/).map(v=>v.trim()).filter(Boolean).map(v=>({label:v,value:v}))
}
function classify(id){
  n.value.alta.classId=id
  n.value.classification=classes.value.find(c=>c.id===id)?.label||''
  n.value.alta.values={}
}
const makes=computed(()=>isManufacturingStrategy(estrategia(n.value.mode)))
/** Solo las que admiten ese suministro; la elegida antes se sigue viendo, marcada, para poder cambiarla. */
const allowed=computed(()=>{
  const list=clases(n.value.mode,props.options),now=classes.value.find(c=>c.id===n.value.alta.classId)
  return now&&!list.includes(now)?[now,...list]:list
})
const unit=computed(()=>units.value.find(u=>u.id===n.value.alta.uomId))
const wrong=field=>props.blocks.find(b=>b.field===field)?.text
const tracks=computed(()=>Object.entries(SEGUIMIENTO).map(([label,key])=>({label,off:key==='SERIAL'&&unit.value?.serial===false&&n.value.tracking!==label,why:unit.value?.serialReason})))
const storable=computed(()=>(props.options?.productCategories||[]).filter(c=>c.storable)),types=computed(()=>(props.options?.categoryTypes||[]).filter(t=>t.parentId===props.kind.category))
</script>
<template>
  <div class="new">
    <div class="entry"><label for="cad-new-code">Código</label><InputText id="cad-new-code" v-model.trim="n.code" maxlength="45" size="small" :invalid="!n.code||!!twin" fluid/></div>
    <div class="entry"><label for="cad-new-name">Descripción</label><InputText id="cad-new-name" v-model="n.description" maxlength="145" size="small" :invalid="!n.description" fluid/></div>
    <p v-if="twin" class="bad"><i class="pi pi-exclamation-triangle"></i>Ya existe {{twin.code}}, {{twin.description}}. Usa «Buscar otro» para reutilizarlo.</p>
    <p v-else-if="close" class="warn"><i class="pi pi-exclamation-triangle"></i>Hay un código casi igual: {{close.code}}. Comprueba que no sea el mismo.</p>
    <div class="two">
      <div class="entry"><label for="cad-new-cat">Tipo logístico</label><Select labelId="cad-new-cat" :modelValue="kind.category" :options="storable" optionLabel="label" optionValue="id" placeholder="Sin elegir" aria-label="Tipo logístico" title="El mismo para todas las altas del expediente" size="small" :invalid="!!wrong('type')" fluid @update:modelValue="v=>emit('update:kind',{category:v,type:null})"/></div>
      <div class="entry"><label for="cad-new-type">Tipo comercial</label><Select labelId="cad-new-type" :modelValue="kind.type" :options="types" optionLabel="label" optionValue="id" placeholder="Sin elegir" aria-label="Tipo comercial" title="El mismo para todas las altas del expediente" size="small" fluid @update:modelValue="v=>emit('update:kind',{...kind,type:v})"/></div>
    </div>
    <div class="entry"><label for="cad-new-mode">Suministro</label><Select labelId="cad-new-mode" v-model="n.mode" :options="modes" optionLabel="label" optionValue="value" optionDisabled="off" aria-label="Cómo se consigue" size="small" fluid/></div>
    <div class="entry"><label for="cad-new-class">Clase de producto</label><div class="with"><Select labelId="cad-new-class" :modelValue="n.alta.classId" :options="allowed" optionLabel="label" optionValue="id" filter placeholder="Sin elegir" aria-label="Clase" size="small" :invalid="!!wrong('class')" fluid @update:modelValue="classify"><template #empty>No hay clases que admitan este suministro.</template></Select>
      <template v-if="canClasses"><Button icon="pi pi-plus" size="small" outlined severity="secondary" title="Crear clase de producto" aria-label="Crear clase de producto" @click="emit('classes',true)"/><Button icon="pi pi-cog" size="small" outlined severity="secondary" title="Mantener clases de producto" aria-label="Mantener clases de producto" @click="emit('classes',false)"/></template></div>
      <small v-if="wrong('class')" class="off">{{wrong('class')}}</small>
      <small v-else-if="makes&&!n.alta.classId">Para fabricarlo hace falta una clase técnica: la general, «Producto», no lo admite.</small></div>
    <div class="two">
      <div class="entry"><label for="cad-new-unit">Unidad</label><Select labelId="cad-new-unit" v-model="n.alta.uomId" :options="units" optionLabel="label" optionValue="id" filter placeholder="Sin elegir" aria-label="Unidad" size="small" fluid/></div>
      <div v-if="n.mode!=='PHANTOM'" class="entry"><label for="cad-new-track">Trazabilidad</label><Select labelId="cad-new-track" :modelValue="n.tracking||null" :options="tracks" optionLabel="label" optionValue="label" optionDisabled="off" placeholder="Sin decidir" aria-label="Trazabilidad" size="small" :invalid="!!wrong('tracking')" fluid @update:modelValue="v=>n.tracking=v??''"><template #option="{option}"><span :title="option.off?option.why:undefined">{{option.label}}</span></template></Select></div>
    </div>
    <small v-if="wrong('tracking')" class="off">{{wrong('tracking')}}</small>
    <template v-if="attributes.length">
      <h5>Características de la clase</h5>
      <div class="two">
        <div v-for="a in attributes" :key="a.id" class="entry">
          <label :for="'cad-new-a'+a.id">{{a.label}}<template v-if="a.unit"> ({{a.unit}})</template><em v-if="a.required&&makes"> obligatoria</em></label>
          <Select v-if="['LIST','BOOLEAN'].includes(a.dataType)" :labelId="'cad-new-a'+a.id" v-model="n.alta.values[a.id]" :options="choices(a)" optionLabel="label" optionValue="value" showClear placeholder="Pendiente" :aria-label="a.label" size="small" fluid/>
          <InputText v-else :id="'cad-new-a'+a.id" v-model.trim="n.alta.values[a.id]" :type="a.dataType==='DATE'?'date':'text'" :inputmode="a.dataType==='NUMBER'?'decimal':undefined" placeholder="Pendiente" size="small" fluid/>
        </div>
      </div>
    </template>
    <Button label="Usar clase, unidad y trazabilidad en las demás altas" icon="pi pi-copy" size="small" text title="Solo rellena las que están vacías" :disabled="!n.alta.classId&&!n.alta.uomId&&!n.tracking" @click="emit('fill')"/>
  </div>
</template>
<style scoped>
.new{display:grid;gap:10px}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:10px}
.entry{min-width:0}
.entry label{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
.with{display:flex;gap:6px}.with>:first-child{flex:1;min-width:0}
.entry small,.new>small{display:block;margin-top:4px;color:#576c81;font-size:12px}small.off{color:#b33530!important}
em{font-style:normal;color:#a35a00}
h5{margin:4px 0 0;font-size:13px;color:#213342}
.bad,.warn{display:flex;gap:8px;margin:0;font-size:13px;color:#b33530}.warn{color:#945c00}
.bad i,.warn i{margin-top:3px}
.new>:deep(.p-button){justify-self:start;text-align:left}
</style>
