<script setup>
import {computed,onMounted,ref} from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import GenericDataTable from '@/components/shared/GenericDataTable.vue'
import {useConfirm} from 'primevue/useconfirm'
import {archiveDossier,cadProblem,deleteDossier,listDossiers} from './consulta'
/** Expedientes guardados: los de todo el equipo de Ingeniería, con lo que les falta. */
const props=defineProps(['opening'])
const emit=defineEmits(['open','count','gone','create'])
const lists=ref(null),problem=ref(''),find=ref(''),archived=ref(false),menu=ref(),picked=ref(null)
const rows=computed(()=>lists.value?.[archived.value?1:0]??null)
const VIEWS=computed(()=>[{label:'En curso',value:false},{label:'Desechados',value:true}].map((v,i)=>({...v,label:v.label+' ('+(lists.value?.[i].length??0)+')'})))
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
const STATUS={OPEN:['En curso','info','pi pi-pencil'],APPLIED:['Con borradores creados','success','pi pi-check-circle'],ARCHIVED:['Desechado','secondary','pi pi-trash']}
// Con el que ya se crearon borradores no se desecha: se archiva, y no se puede eliminar.
const status=r=>r.status==='ARCHIVED'&&r.proposalId?['Archivado','secondary','pi pi-box']:STATUS[r.status]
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
    <Message v-if="problem" severity="error" class="note">{{problem}}</Message>
    <div v-if="lists===null" class="waiting"><Skeleton v-for="i in 5" :key="i" height="46px"/></div>
    <GenericDataTable v-else class="grid-cad" :localRows="shown" dataKey="id" :showPaginator="true" :showActions="true" :pageSize="10" :pageSizeOptions="[10,25,50]" selectionMode="single" @row-select="e=>!props.opening&&emit('open',e.data)">
      <template #panelOptions>
        <IconField class="find"><InputIcon class="pi pi-search"/><InputText type="search" v-model.trim="find" placeholder="Buscar registros..." aria-label="Buscar expediente" fluid/></IconField>
        <Select v-model="archived" :options="VIEWS" optionLabel="label" optionValue="value" class="which" aria-label="Qué expedientes ver"/>
      </template>
      <template #headerActions>
        <Button label="Nuevo expediente" icon="pi pi-plus" aria-haspopup="true" :disabled="!!props.opening" @click="emit('create',$event)"/>
        <Button icon="pi pi-refresh" text rounded severity="secondary" title="Refrescar" aria-label="Refrescar" @click="load"/>
      </template>
      <Column header="Referencia" field="reference" sortable style="min-width:210px"><template #body="{data}"><button class="name" :disabled="!!props.opening" @click.stop="emit('open',data)">{{data.reference}}</button></template></Column>
      <Column header="Archivo" field="sourceName" sortable style="min-width:190px"><template #body="{data}">{{data.sourceName||'—'}}</template></Column>
      <Column header="Variante" style="width:190px"><template #body="{data}">{{[data.configuration,data.revision&&'Rev. '+data.revision].filter(Boolean).join(', ')||'—'}}</template></Column>
      <Column header="Decidido" style="width:210px"><template #body="{data}"><div v-if="data.total" class="done" :title="'Quedan '+data.pending+' de '+data.total"><span class="track"><i :style="{width:done(data)+'%'}"></i></span>{{data.total-data.pending}} de {{data.total}}</div><template v-else>—</template></template></Column>
      <Column header="Estado" field="status" sortable style="width:180px"><template #body="{data}"><Tag rounded :value="status(data)[0]" :severity="status(data)[1]" :icon="status(data)[2]"/></template></Column>
      <Column header="Modificado por" field="updatedBy" sortable style="width:170px"/>
      <Column header="Último cambio" field="updatedAt" sortable style="width:170px"><template #body="{data}">{{day(data.updatedAt)}}</template></Column>
      <Column header="Acciones" style="width:95px"><template #body="{data}"><i v-if="props.opening===data.id" class="pi pi-spin pi-spinner" role="status" aria-label="Abriendo"></i><Button v-else icon="pi pi-ellipsis-v" text rounded severity="secondary" :aria-label="'Acciones de '+data.reference" aria-haspopup="true" @click.stop="options($event,data)"/></template></Column>
    </GenericDataTable>
    <Menu ref="menu" :model="items" popup appendTo="body"/>
  </section>
</template>
<style scoped>
.note{margin-bottom:12px}
.waiting{display:grid;gap:8px;padding:14px 16px;border:1px solid #e5e7eb;border-radius:8px;background:#fff}
.grid-cad{height:clamp(360px,calc(100dvh - 320px),820px)}
.grid-cad :deep(.search-bar){flex-wrap:wrap}
.grid-cad :deep(.search-bar>div:first-child){flex:1 1 320px;min-width:0}
.find{flex:1 1 200px;min-width:0}
.which{width:200px}
.grid-cad :deep(tbody td){vertical-align:middle}
.name{padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:700;text-align:left;cursor:pointer}
.done{display:flex;align-items:center;gap:10px;white-space:nowrap}
.track{flex:1;height:7px;border-radius:4px;background:#e8ede2;overflow:hidden}
.track i{display:block;height:100%;background:#8fb800}
</style>
