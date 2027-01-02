<script setup>
import {computed} from 'vue'
import InputText from 'primevue/inputtext'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
/** Lo que pasaría con la lista de materiales de un conjunto. Si ya tiene una, aquí se decide si se conserva. */
const props=defineProps(['list','node','open'])
const emit=defineEmits(['toggle'])
const l=computed(()=>props.list),decide=computed(()=>l.value.status==='DECIDE')
const LIST={CREATE:['Nueva en borrador','success'],SAME:['Ya está igual','secondary'],KEEP:['Se conserva','secondary'],DECIDE:['Decide','warn'],WAITING:['Faltan artículos','secondary']}
const STATUS={ACTIVE:'vigente',DRAFT:'borrador'}
const choices=l=>[{label:'Conservar la '+(l.compared||l.revision),value:'KEEP'},{label:'Revisión nueva en borrador',value:'NEW'}]
</script>
<template>
  <section class="list">
    <button class="top" :aria-expanded="open" @click="emit('toggle')">
      <i :class="open?'pi pi-angle-down':'pi pi-angle-right'"></i>
      <span><b>{{l.code}}</b><small>{{l.description}}</small></span>
      <Tag v-if="l.mode==='PHANTOM'" value="Fantasma" severity="secondary"/>
      <small v-if="l.lines.length">{{l.lines.length}} {{l.lines.length===1?'línea':'líneas'}}</small>
      <strong v-if="l.revision">{{['CREATE','DECIDE','WAITING'].includes(l.status)?'Rev. '+l.revision:'Rev. '+l.revision+', '+(STATUS[l.comparedStatus]||'')}}</strong>
      <Tag :value="LIST[l.status][0]" :severity="l.errors.length?'danger':LIST[l.status][1]"/>
    </button>
    <div v-if="open||decide" class="inside">
      <div v-if="l.compared||l.status==='KEEP'" class="decide">
        <span v-if="l.compared">Ya tiene la {{l.compared}} ({{STATUS[l.comparedStatus]}}). El diseño cambia {{l.changes.length}} {{l.changes.length===1?'componente':'componentes'}}.</span>
        <span v-else>Se conserva la que tiene. Su contenido no se revisa.</span>
        <SelectButton v-model="node.list" :options="choices(l)" optionLabel="label" optionValue="value" size="small" aria-label="Qué hacer con la lista"/>
        <InputText v-if="node.list==='NEW'" v-model.trim="node.listRevision" maxlength="30" size="small" :placeholder="'Rev. '+l.revision" aria-label="Revisión de la lista"/>
      </div>
      <p v-for="e in l.errors.filter(()=>l.status!=='DECIDE')" :key="e" class="wrong">{{e}}</p>
      <ul v-if="l.changes.length" class="changes"><li v-for="x in l.changes" :key="x.code"><b>{{x.code}}</b><small>{{x.description}}</small>
        <span>{{x.before===null?'no está':x.before}} <i class="pi pi-arrow-right"></i> {{x.after===null?'se quita':x.after}}</span></li></ul>
      <table v-if="open&&l.lines.length"><thead><tr><th>Componente</th><th>Descripción</th><th class="num">Cantidad</th><th>Unidad</th></tr></thead>
        <tbody><tr v-for="x in l.lines" :key="x.id"><td><b>{{x.code}}</b> <Tag v-if="x.isNew" value="Nuevo" severity="success"/></td><td>{{x.description||'—'}}</td><td class="num">{{x.quantity}}<small v-if="x.note">{{x.note}}</small></td><td>{{x.unit||'—'}}</td></tr></tbody></table>
      <p v-for="t in l.notes" :key="t" class="aside"><i class="pi pi-info-circle"></i>{{t}}</p>
    </div>
  </section>
</template>
<style scoped>
.list{border:1px solid #e1e9d8;border-radius:10px;margin-bottom:8px}
.top{display:flex!important;width:100%;gap:11px!important;padding:10px 14px!important;text-align:left;border-radius:10px!important}
.top>span:not(.p-tag){flex:1;min-width:0}
.top b,.top span small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.top>small,.top strong{white-space:nowrap;font-size:13px}
.inside{padding:2px 14px 14px 38px}
.decide{display:flex;flex-wrap:wrap;align-items:center;gap:9px 14px;margin-bottom:10px;font-size:13px}
.decide>span{flex:1 1 250px}
.decide :deep(.p-selectbutton){display:flex;padding:3px;border-radius:9px;background:#eef2ea}
.decide :deep(.p-togglebutton){padding:0;border-radius:7px;background:none;box-shadow:none}
.decide :deep(.p-togglebutton-content){padding:5px 12px;border-radius:7px;background:none;box-shadow:none;color:#4f6277;font-weight:600;font-size:13px}
.decide :deep(.p-togglebutton-checked .p-togglebutton-content){background:#9cc10a;color:#253000}
.decide>input{width:120px!important}
.changes{list-style:none;margin:0 0 11px;padding:0;border:1px solid #edf1ec;border-radius:9px}
.changes li{display:flex;align-items:center;gap:12px;padding:6px 12px;border-top:1px solid #edf1ec;font-size:13px}
.changes li:first-child{border:0}
.changes small{flex:1;min-width:0}
.changes span{font-weight:600;font-variant-numeric:tabular-nums}.changes i{font-size:11px;color:#8a98a6}
.aside{display:flex;gap:7px;margin:6px 0 0;font-size:12.5px;color:#576c81}.aside i{margin-top:2px;font-size:12px;color:#719400}
.num{text-align:right;font-variant-numeric:tabular-nums}
.wrong{margin:4px 0;color:#b33530;font-size:13px}
@media(max-width:900px){.inside{padding-left:14px}}
</style>
