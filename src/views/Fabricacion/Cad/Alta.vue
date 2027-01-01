<script setup>
import {computed} from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import {SEGUIMIENTO} from './propuesta.mjs'
/** Lo imprescindible de un artículo nuevo. Lo que no se sabe se deja vacío: el alta espera, no se inventa. */
const props=defineProps(['node','cat','options'])
const emit=defineEmits(['fill'])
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
const makes=computed(()=>['MAKE','SUBCONTRACT','PHANTOM'].includes(n.value.mode))
</script>
<template>
  <div class="new">
    <div class="entry"><label for="cad-new-code">Código</label><InputText id="cad-new-code" v-model.trim="n.code" maxlength="45" size="small" :invalid="!n.code||!!twin" fluid/></div>
    <div class="entry"><label for="cad-new-name">Descripción</label><InputText id="cad-new-name" v-model="n.description" maxlength="145" size="small" :invalid="!n.description" fluid/></div>
    <p v-if="twin" class="bad"><i class="pi pi-exclamation-triangle"></i>Ya existe {{twin.code}}, {{twin.description}}. Usa «Buscar otro» para reutilizarlo.</p>
    <p v-else-if="close" class="warn"><i class="pi pi-exclamation-triangle"></i>Hay un código casi igual: {{close.code}}. Comprueba que no sea el mismo.</p>
    <div class="entry"><label for="cad-new-class">Clase</label><Select labelId="cad-new-class" :modelValue="n.alta.classId" :options="classes" optionLabel="label" optionValue="id" filter placeholder="Sin elegir" aria-label="Clase" size="small" fluid @update:modelValue="classify"/></div>
    <div class="two">
      <div class="entry"><label for="cad-new-unit">Unidad</label><Select labelId="cad-new-unit" v-model="n.alta.uomId" :options="units" optionLabel="label" optionValue="id" filter placeholder="Sin elegir" aria-label="Unidad" size="small" fluid/></div>
      <div v-if="n.mode!=='PHANTOM'" class="entry"><label for="cad-new-track">Trazabilidad</label><Select labelId="cad-new-track" :modelValue="n.tracking||null" :options="Object.keys(SEGUIMIENTO)" placeholder="Sin decidir" aria-label="Trazabilidad" size="small" fluid @update:modelValue="v=>n.tracking=v??''"/></div>
    </div>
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
.new{display:grid;gap:10px;padding:13px;border:1px solid #dfd0f3;border-radius:9px;background:#fcfaff}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:10px}
.entry{min-width:0}
.entry label{display:block;margin:0 0 4px;font-size:12px;font-weight:600;color:#576c81}
em{font-style:normal;color:#a35a00}
h5{margin:4px 0 0;font-size:13px;color:#213342}
.bad,.warn{display:flex;gap:8px;margin:0;font-size:13px;color:#b33530}.warn{color:#945c00}
.bad i,.warn i{margin-top:3px}
.new :deep(.p-button){justify-self:start;text-align:left}
</style>
