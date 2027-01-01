<script setup>
import {computed,reactive,ref} from 'vue'
import axios from 'axios'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import {backendUrl} from '@/services/backendUrl'
/** Da de alta un centro o una máquina que existe de verdad, en su maestro y con su permiso. No es parte del borrador: es un recurso de la empresa. */
const props=defineProps(['canPhases'])
const emit=defineEmits(['created'])
const open=ref(false),kind=ref('center'),phase=ref(null),center=ref(null),saving=ref(false),problem=ref('')
const form=reactive({code:'',name:'',description:'',type:'MACHINE',hourlyCost:null,maxOperators:1,link:true})
const TYPES=[{label:'Máquina',value:'MACHINE'},{label:'Puesto de trabajo',value:'WORKSTATION'},{label:'Línea',value:'LINE'},{label:'Área',value:'AREA'},{label:'Externo',value:'EXTERNAL'}]
const links=computed(()=>kind.value==='center'&&phase.value?.centers.length&&props.canPhases)
function show(what,more){
  Object.assign(form,{code:'',name:'',description:'',type:'MACHINE',hourlyCost:null,maxOperators:1,link:true})
  kind.value=what;phase.value=more.phase||null;center.value=more.center||null;problem.value='';open.value=true
}
async function save(){
  saving.value=true;problem.value=''
  try{
    const {data}=await axios.post(backendUrl(kind.value==='center'?'/WebSaveManufacturingWorkCenter':'/WebSaveManufacturingMachine'),kind.value==='center'
      ?{code:form.code,name:form.name,description:form.description,type:form.type,hourlyCost:form.hourlyCost}:{code:form.code,name:form.name,description:form.description,workCenterId:center.value.id,maxOperators:form.maxOperators})
    let note=''
    if(links.value&&form.link)try{
      // La fase se vuelve a leer entera: se le añade el centro sin tocar lo demás.
      const found=(await axios.get(backendUrl('/WebGetManufacturingPhases'),{params:{query:phase.value.code,size:200}})).data.content.find(p=>p.pkid===phase.value.id)
      await axios.post(backendUrl('/WebSaveManufacturingPhase'),{...found,workCenterIds:[...found.workCenterIds,data.pkid]})
    }catch{note='El centro está creado, pero no se ha podido añadir a la fase. Hazlo en el maestro de fases.'}
    open.value=false
    emit('created',{kind:kind.value,id:data.pkid,note})
  }catch(e){
    const d=e?.response?.data
    problem.value=e?.response?.status===403?'No tienes permiso para darlo de alta.':typeof d==='string'&&d?d:d?.message||'No se ha podido guardar. Comprueba la conexión.'
  }finally{saving.value=false}
}
defineExpose({show})
</script>
<template>
  <Dialog appendTo="self" v-model:visible="open" modal class="kiwik-dialog" :header="kind==='center'?'Nuevo centro de trabajo':'Nueva máquina en '+center?.name" :draggable="false" :closable="!saving" :style="{width:'560px',maxWidth:'95vw'}">
    <p class="lead">Se guarda ya en su maestro: es un recurso de la empresa, no parte de esta propuesta.</p>
    <div class="grid">
      <div><label for="cad-res-code">Código *</label><InputText id="cad-res-code" v-model.trim="form.code" maxlength="50" fluid/></div>
      <div><label for="cad-res-name">Nombre *</label><InputText id="cad-res-name" v-model.trim="form.name" maxlength="145" fluid/></div>
      <template v-if="kind==='center'"><div><label for="cad-res-type">Tipo *</label><Select labelId="cad-res-type" v-model="form.type" :options="TYPES" optionLabel="label" optionValue="value" aria-label="Tipo" fluid/></div>
        <div><label for="cad-res-cost">Coste por hora</label><InputNumber inputId="cad-res-cost" v-model="form.hourlyCost" :min="0" mode="currency" currency="EUR" locale="es-ES" fluid/></div></template>
      <div v-else><label for="cad-res-max">Operarios a la vez *</label><InputNumber inputId="cad-res-max" v-model="form.maxOperators" :min="1" :max="50" showButtons fluid/></div>
      <div class="all"><label for="cad-res-about">Qué puede hacer</label><Textarea id="cad-res-about" v-model="form.description" rows="2" autoResize placeholder="Recorridos, diámetros, tolerancias… La IA lo tiene en cuenta." fluid/></div>
      <label v-if="links" class="all link"><Checkbox v-model="form.link" binary/>Añadirlo también a los centros de la fase «{{phase.description}}»</label>
      <p v-if="kind==='machine'" class="all lead">Los operarios autorizados se asignan en Máquinas y operarios.</p>
    </div>
    <Message v-if="problem" severity="error">{{problem}}</Message>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button text severity="secondary" label="Cancelar" :disabled="saving" @click="open=false"/><Button label="Dar de alta" icon="pi pi-check" :loading="saving" :disabled="!form.code||!form.name" @click="save"/></div></div></template>
  </Dialog>
</template>
<style scoped>
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin-bottom:12px}.all{grid-column:1/-1}
.grid label:not(.link){display:block;margin-bottom:4px;font-size:12px;font-weight:600;color:#576c81}
.grid .link{display:flex;flex-direction:row;gap:9px;align-items:center;font-size:13px}.lead{margin:0 0 12px;font-size:13px}p.all{margin:0}
@media(max-width:520px){.grid{grid-template-columns:minmax(0,1fr)}}
</style>
