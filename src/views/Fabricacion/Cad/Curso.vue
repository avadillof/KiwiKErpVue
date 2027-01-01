<script setup>
import {computed,onMounted,ref} from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import {useConfirm} from 'primevue/useconfirm'
import {archiveDossier,cadProblem,deleteDossier,listDossiers} from './consulta'
/** Expedientes guardados: los de todo el equipo de Ingeniería, con lo que les falta. */
const props=defineProps(['opening'])
const emit=defineEmits(['open','count','gone','create'])
const lists=ref(null),problem=ref(''),find=ref(''),archived=ref(false),menu=ref(),picked=ref(null)
const rows=computed(()=>lists.value?.[archived.value?1:0]??null)
const VIEWS=computed(()=>[{label:'En curso',value:false},{label:'Desechados',value:true}].map((v,i)=>({...v,count:lists.value?.[i].length})))
let turn=0
async function load(){
  const mine=++turn
  problem.value=''
  try{
    const both=await Promise.all([listDossiers(false),listDossiers(true)])
    if(mine!==turn)return
    lists.value=both
    emit('count',both[0].length+both[1].length)
  }catch(e){if(mine===turn){lists.value??=[[],[]];emit('count',lists.value.flat().length);problem.value=cadProblem(e).message}}
}
onMounted(load)
const shown=computed(()=>{const t=find.value.toLowerCase();return (rows.value||[]).filter(r=>!t||[r.reference,r.configuration,r.revision,r.sourceName,r.updatedBy].join(' ').toLowerCase().includes(t))})
const STATUS={OPEN:['En curso','info'],APPLIED:['Borradores creados','success'],ARCHIVED:['Desechado','secondary']}
// Con el que ya se crearon borradores no se desecha: se archiva, y no se puede eliminar.
const status=r=>r.status==='ARCHIVED'&&r.proposalId?['Archivado','secondary']:STATUS[r.status]
const confirmation=useConfirm()
const day=v=>{
  const d=new Date(v),today=new Date(),hour=d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})
  return d.toDateString()===today.toDateString()?'Hoy, '+hour:d.toLocaleDateString('es-ES')+', '+hour
}
const done=r=>r.total?Math.round((r.total-r.pending)*100/r.total):0
const items=computed(()=>[
  {label:'Abrir',icon:'pi pi-folder-open',command:()=>emit('open',picked.value)},
  archived.value?{label:'Recuperar',icon:'pi pi-replay',command:()=>move(false)}:picked.value?.proposalId?{label:'Archivar',icon:'pi pi-box',command:()=>move(true)}:{label:'Desechar',icon:'pi pi-trash',command:()=>move(true)},
  ...archived.value&&!picked.value?.proposalId?[{label:'Eliminar definitivamente',icon:'pi pi-times-circle',command:remove}]:[]
])
async function move(to){
  const {id}=picked.value
  try{await archiveDossier(id,to);if(to)emit('gone',id);await load()}catch(e){problem.value=cadProblem(e).message}
}
function remove(){
  const r=picked.value
  confirmation.require({
    header:'Eliminar el expediente',icon:'pi pi-exclamation-triangle',
    message:`Se borran las decisiones y los archivos guardados de ${r.reference}. No se puede deshacer. Los artículos de KiwiKERP no cambian.`,
    acceptLabel:'Eliminar',rejectLabel:'Cancelar',acceptProps:{severity:'danger'},rejectProps:{severity:'secondary',text:true},
    accept:async()=>{try{await deleteDossier(r.id);emit('gone',r.id);await load()}catch(e){problem.value=cadProblem(e).message}}
  })
}
function options(ev,r){picked.value=r;menu.value.toggle(ev)}
defineExpose({load})
</script>
<template>
  <section v-show="lists===null||lists[0].length||lists[1].length||problem" class="saved">
    <header><i class="pi pi-folder"></i><h3>Expedientes</h3>
      <SelectButton v-model="archived" :options="VIEWS" optionLabel="label" optionValue="value" dataKey="value" :allowEmpty="false" size="small" aria-label="Qué expedientes ver"><template #option="{option}">{{option.label}}<b v-if="option.count">{{option.count}}</b></template></SelectButton>
      <span class="grow"></span>
      <IconField class="find"><InputIcon class="pi pi-search"/><InputText type="search" v-model.trim="find" size="small" placeholder="Referencia, archivo o persona" aria-label="Buscar expediente" fluid/></IconField>
      <Button icon="pi pi-refresh" text rounded size="small" severity="secondary" aria-label="Actualizar expedientes" @click="load"/>
      <Button label="Nuevo expediente" icon="pi pi-plus" size="small" aria-haspopup="true" :disabled="!!props.opening" @click="emit('create',$event)"/></header>
    <Message v-if="problem" severity="error" class="note">{{problem}}</Message>
    <div v-if="rows===null" class="waiting"><Skeleton v-for="i in 3" :key="i" height="44px"/></div>
    <DataTable v-else :value="shown" dataKey="id" size="small" scrollable scrollHeight="max(260px, calc(100dvh - 400px))" rowHover @rowClick="e=>!props.opening&&emit('open',e.data)">
      <template #empty>{{find?'Ningún expediente coincide.':archived?'No hay expedientes desechados ni archivados.':'No hay expedientes en curso.'}}</template>
      <Column header="Referencia" field="reference" sortable><template #body="{data}"><button class="name" :disabled="!!props.opening" @click.stop="emit('open',data)"><b>{{data.reference}}</b></button><small>{{[data.configuration,data.revision&&'Rev. '+data.revision,data.sourceName].filter(Boolean).join(', ')}}</small></template></Column>
      <Column header="Decidido" style="width:210px"><template #body="{data}"><div v-if="data.total" class="done" :title="'Quedan '+data.pending+' de '+data.total"><span class="track"><i :style="{width:done(data)+'%'}"></i></span><small>{{data.total-data.pending}} de {{data.total}}</small></div><small v-else>Sin estructura</small></template></Column>
      <Column header="Estado" style="width:170px"><template #body="{data}"><Tag :value="status(data)[0]" :severity="status(data)[1]"/></template></Column>
      <Column header="Último cambio" field="updatedAt" sortable style="width:190px"><template #body="{data}">{{day(data.updatedAt)}}<small>{{data.updatedBy}}</small></template></Column>
      <Column style="width:52px"><template #body="{data}"><i v-if="props.opening===data.id" class="pi pi-spin pi-spinner" role="status" aria-label="Abriendo"></i><Button v-else icon="pi pi-ellipsis-v" text rounded size="small" severity="secondary" :aria-label="'Acciones de '+data.reference" aria-haspopup="true" @click.stop="options($event,data)"/></template></Column>
    </DataTable>
    <Menu ref="menu" :model="items" popup appendTo="body"/>
  </section>
</template>
<style scoped>
.saved{border:1px solid #dce5d2;border-radius:16px;background:#fff;overflow:hidden}
header{display:flex;flex-wrap:wrap;align-items:center;gap:11px;padding:11px 16px;border-bottom:1px solid #e5ecde}
header>i{color:#719400;font-size:17px}
h3{margin:0;font-size:16px;color:#213342}
header :deep(.p-selectbutton){flex:none;display:flex;padding:3px;border:0;border-radius:9px;background:#eef2ea}
header :deep(.p-togglebutton){padding:0;border:0;border-radius:7px;background:none;box-shadow:none}
header :deep(.p-togglebutton-content){gap:7px;padding:5px 12px;border-radius:7px;background:none;box-shadow:none;color:#4f6277;font-weight:600;font-size:13px}
header :deep(.p-togglebutton-checked .p-togglebutton-content){background:#9cc10a;color:#253000}
.find{flex:0 1 290px}
.grow{flex:1}
.note{margin:12px 16px}
.waiting{display:grid;gap:8px;padding:14px 16px}
.saved :deep(.p-datatable-table){margin:0}
.saved :deep(tbody tr){cursor:pointer}
.saved :deep(td){vertical-align:middle;padding:8px 16px}.saved :deep(th){padding:8px 16px}
.saved :deep(td small){display:block;color:#617081}
.name{padding:0!important;background:none!important;text-align:left}
.done{display:flex;align-items:center;gap:10px}
.done small{white-space:nowrap}
.track{flex:1;height:7px;border-radius:4px;background:#e8ede2;overflow:hidden}
.track i{display:block;height:100%;background:#8fb800}
</style>
