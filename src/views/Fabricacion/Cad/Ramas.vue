<script setup>
import {computed,ref,watch,onMounted} from 'vue'
import {allKeys} from '../../../services/Fabricacion/bomTree.ts'
import {referencia} from './articulos.mjs'
import {SITUACION as looks,MODO,familia} from './aspecto.mjs'
const props=defineProps(['session','plan','cad','query','filter','chosen','matches','states'])
const emit=defineEmits(['choose'])
const collapsed=ref(new Set())
const s=computed(()=>props.session)
const tree=computed(()=>{
  const byPos=new Map()
  const root={key:'',id:s.value.root,level:0,q:1,children:[],label:s.value.ref}
  byPos.set('',root)
  for(const l of s.value.cad.filas){
    const p=byPos.get(l.pos.split('.').slice(0,-1).join('.'))
    if(!p || (!props.cad && !['MAKE','PHANTOM'].includes(s.value.nodes.get(l.p).mode))) continue
    const n=s.value.nodes.get(l.c)
    const q=props.cad?l.q:(s.value.edits[l.p+':'+l.c]??l.q)
    const item={key:l.pos,id:l.c,level:l.nivel,q,children:[],label:props.cad?l.nombre:n.code&&n.action!=='Pendiente'?n.code+' · '+n.description:n.description}
    p.children.push(item)
    byPos.set(item.key,item)
  }
  return root
})
/** Con una búsqueda o un filtro se ve lo que coincide y, atenuado, el camino hasta ello. */
const narrowed=computed(()=>!!props.query.trim()||!!props.filter)
const visible=computed(()=>{
  const text=props.query.trim().toLowerCase()
  function add(row){
    const n=s.value.nodes.get(row.id),item=props.matches.get(row.id).item,ref=row.id===s.value.root?s.value.ref:referencia(n)
    const code=props.cad?'':n.action==='Proponer alta'?n.code:item?.code
    const extra=props.cad?(row.id===s.value.root?'':familia(n.name)):code?(item&&n.action!=='Proponer alta'?item.description:'Del diseño '+ref):''
    const hit=(!props.filter||props.states.get(row.id)===props.filter)&&(!text||[row.label,n.name,n.code,item?.code,item?.description].join(' ').toLowerCase().includes(text))
    const below=narrowed.value||!collapsed.value.has(row.key)?row.children.flatMap(add):[]
    return hit||below.length?[{...row,n,hit,main:code||ref,sub:extra},...below]:[]
  }
  return add(tree.value)
})
function toggle(k){
  if(collapsed.value.has(k)) collapsed.value.delete(k)
  else collapsed.value.add(k)
}
const body=ref()
function reveal(){
  const el=body.value?.querySelector('.selected')
  if(!el)return
  // Centrar la referencia en ambos árboles deja a la vista su contexto al cambiar de rama.
  const pane=body.value
  const gap=el.getBoundingClientRect().top-body.value.getBoundingClientRect().top
  if(gap<0||gap+el.offsetHeight>body.value.clientHeight) pane.scrollTop+=gap-pane.clientHeight*.36
}
onMounted(reveal)
watch(()=>props.chosen,reveal,{flush:'post'})
</script>
<template>
  <article class="tree">
    <header>
      <i :class="cad?'pi pi-sitemap':'pi pi-cog'"></i>
      <div><h3>{{cad?'Diseño CAD':'Propuesta de fabricación'}}</h3></div>
      <button title="Expandir todo" aria-label="Expandir todo" @click="collapsed.clear()"><i class="pi pi-angle-double-down"></i></button>
      <button title="Contraer todo" aria-label="Contraer todo" @click="collapsed=new Set(Object.keys(allKeys([tree])).filter(Boolean))"><i class="pi pi-angle-double-up"></i></button>
    </header>
    <div ref="body" class="rows">
      <div v-for="r in visible" :key="r.key" :style="{paddingLeft:(6+r.level*15)+'px'}"
        :class="['line',looks[states.get(r.id)].tone,{selected:r.id===chosen,muted:cad&&!plan.active.has(r.id),context:!r.hit}]">
        <button v-if="r.children.length" class="fold" :aria-expanded="narrowed||!collapsed.has(r.key)" :disabled="narrowed" @click="toggle(r.key)" :aria-label="'Desplegar o plegar '+r.label">
          <i :class="!narrowed&&collapsed.has(r.key)?'pi pi-angle-right':'pi pi-angle-down'"></i>
        </button>
        <span v-else class="space"></span>
        <button class="pick" :title="r.label+', '+looks[states.get(r.id)].label.toLowerCase()" @click="emit('choose',r.id)">
          <i :class="[looks[states.get(r.id)].icon,'state']" :aria-label="looks[states.get(r.id)].label"></i>
          <span><b>{{r.main}}</b><small v-if="r.sub">{{r.sub}}</small></span>
        </button>
        <span v-if="!cad" class="mode" :class="'m-'+r.n.mode">{{MODO[r.n.mode]}}</span>
        <strong>{{r.q}}</strong>
      </div>
      <p v-if="!visible.length" class="pad">Ninguna pieza coincide.</p>
    </div>
  </article>
</template>
<style scoped>
.line{min-height:40px;padding-top:3px;padding-bottom:3px}
.fold{width:28px;justify-content:center;padding:5px 0!important}
.pick{min-width:0;flex:1;gap:9px}
.pick>span{flex:1;min-width:0;overflow:hidden}
.pick b,.pick small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.line .pick .state{color:var(--bar);font-size:15px}
.line>strong{min-width:30px;text-align:right;font-variant-numeric:tabular-nums}
.context{opacity:.55}
.mode{flex:0 0 auto;padding:2px 8px;border-radius:6px;background:#eef1f4;color:#4a5c6d;font-size:12px;font-weight:600}
.m-MAKE{background:#eaf3d2;color:#4b6400}
.m-BUY{background:#e2eefb;color:#1d568f}
.m-PHANTOM{background:#f0e9fb;color:#6a41ad}
.m-SUBCONTRACT{background:#e0f3f1;color:#146b64}
.m-UNKNOWN{background:none;color:#617081;font-weight:400}
</style>
