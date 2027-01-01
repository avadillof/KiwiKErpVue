<script setup>
import {computed,ref,watch,onMounted} from 'vue'
import {treeLook,allKeys} from '../../src/services/Fabricacion/bomTree.ts'
import {modes} from './modelo.mjs'
const props=defineProps(['session','plan','cad','query','chosen','matches'])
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
const visible=computed(()=>{
  const list=[]
  function add(row){
    const n=s.value.nodes.get(row.id)
    const match=(row.label+' '+n.name+' '+n.code).toLowerCase().includes(props.query.trim().toLowerCase())
    if(match) list.push({...row,n,icon:props.cad?(n.group?'pi pi-folder':'pi pi-box'):
      treeLook({data:{nature:n.mode==='PHANTOM'?'PHANTOM':n.group?'ASSEMBLY':'MATERIAL',process:n.mode==='MAKE'?n.route:''},children:row.children}).icon})
    if(props.query || !collapsed.value.has(row.key)) row.children.forEach(add)
  }
  add(tree.value)
  return list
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
      <div><h3>{{cad?'Estructura CAD':'Fabricación KiwiKERP'}}</h3>
        <small>{{cad?session.source:'Propuesta · '+plan.lines.length+' líneas directas'}}</small>
      </div>
      <button title="Expandir todo" @click="collapsed.clear()"><i class="pi pi-plus"></i></button>
      <button title="Plegar ramas" @click="collapsed=new Set(Object.keys(allKeys([tree])).filter(Boolean))"><i class="pi pi-minus"></i></button>
    </header>
    <div class="columns"><span>{{cad?'Definición de origen':'Artículo / suministro'}}</span>Por padre</div>
    <div ref="body" class="rows">
      <div v-for="r in visible" :key="r.key" :style="{paddingLeft:(8+r.level*16)+'px'}"
        :class="['line',{selected:r.id===chosen, muted:cad&&!plan.active.has(r.id)}]">
        <button v-if="r.children.length" :aria-expanded="!collapsed.has(r.key)" @click="toggle(r.key)" :aria-label="'Desplegar o plegar '+r.label">
          <i :class="collapsed.has(r.key)?'pi pi-chevron-right':'pi pi-chevron-down'"></i>
        </button>
        <span v-else class="space"></span>
        <button class="pick" :title="r.label" @click="emit('choose',r.id)">
          <i :class="r.icon"></i><span><b>{{r.label}}</b>
            <small v-if="cad">#{{r.id}} {{r.key?' · '+r.key:' · Raíz'}}</small>
            <small v-else :class="r.n.mode">{{modes[r.n.mode]}} {{r.n.action==='Pendiente'?' · Por revisar':''}}</small>
            <small v-if="matches" :style="{color:matches.get(r.id).color}">{{matches.get(r.id).label}} · {{matches.get(r.id).item?.code||'Sin vínculo'}}</small>
          </span>
        </button>
        <strong>× {{r.q}}</strong>
      </div>
      <p v-if="!visible.length" class="pad">Sin resultados en esta estructura.</p>
    </div>
  </article>
</template>
