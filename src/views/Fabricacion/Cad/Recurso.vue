<script setup>
import {computed,ref} from 'vue'
import axios from 'axios'
import Checkbox from 'primevue/checkbox'
import DlgCentroTrabajo from '../Dlg_CentroTrabajo.vue'
import DlgMaquina from '../Dlg_Maquina.vue'
import {backendUrl} from '@/services/backendUrl'
import {useAuthStore} from '@/stores/authStore'
/** Centros y máquinas desde la ruta, con las mismas fichas que sus maestros. Se guardan allí al momento: son recursos de la empresa, no parte del borrador. */
const props=defineProps(['canPhases'])
const emit=defineEmits(['created','changed'])
const auth=useAuthStore(),centerForm=ref(),machineForm=ref(),phase=ref(null),link=ref(true),fresh=ref(false)
const links=computed(()=>fresh.value&&!!phase.value?.centers.length&&props.canPhases)
const read=async(path,params)=>(await axios.get(backendUrl(path),{...auth.portalRequestConfig(),params})).data.content||[]
/** `edit`: abrir el elegido en vez de dar de alta otro. `tab`: la pestaña de la máquina. */
async function show(what,{phase:p,center,machine,edit,tab}){
  phase.value=p||null;link.value=true;fresh.value=!edit
  if(what==='machine')return edit?machineForm.value.openEdit(machine.id,tab||'data'):machineForm.value.openNew(center?.id??null)
  if(!edit)return centerForm.value.openNew()
  // La ficha del centro se abre con todos sus datos, que aquí no se tienen.
  const found=(await read('/WebGetManufacturingWorkCenters',{query:center.code,size:200}).catch(()=>[])).find(c=>c.pkid===center.id)
  if(found)centerForm.value.openEdit(found)
  else emit('changed','No se ha podido abrir el centro. Ábrelo en Centros de trabajo.')
}
/** La fase se vuelve a leer entera: se le añade el centro sin tocar lo demás. */
async function admit(p,id){
  const found=(await read('/WebGetManufacturingPhases',{query:p.code,size:200})).find(x=>x.pkid===p.id)
  if(!found.workCenterIds.includes(id))await axios.post(backendUrl('/WebSaveManufacturingPhase'),{...found,workCenterIds:[...found.workCenterIds,id]},auth.portalRequestConfig())
}
/** Un centro que ya existe, para una fase que no lo admitía. */
async function join(p,center){
  try{await admit(p,center.id)}
  catch{return emit('changed','No se ha podido añadir el centro a la fase. Hazlo en el maestro de fases.')}
  emit('created',{kind:'center',id:center.id,note:''})
}
async function savedCenter(c,isNew){
  if(!isNew)return emit('changed')
  let note=''
  if(links.value&&link.value)try{
    await admit(phase.value,c.pkid)
  }catch{note='El centro está creado, pero no se ha podido añadir a la fase. Hazlo en el maestro de fases.'}
  emit('created',{kind:'center',id:c.pkid,note})
}
const savedMachine=(m,isNew)=>isNew?emit('created',{kind:'machine',id:m.pkid,centerId:m.workCenterId,note:''}):emit('changed')
defineExpose({show,join})
</script>
<template>
  <DlgCentroTrabajo ref="centerForm" @saved="savedCenter"><label v-if="links" class="link"><Checkbox v-model="link" binary/><span>Añadirlo también a los centros de la fase «{{phase.description}}»</span></label></DlgCentroTrabajo>
  <DlgMaquina ref="machineForm" @changed="savedMachine"/>
</template>
<style scoped>
.link{grid-column:1/-1;display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer}
</style>
