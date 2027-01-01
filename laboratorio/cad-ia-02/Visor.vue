<script setup>
import {onMounted,onBeforeUnmount,ref,computed,nextTick} from 'vue'
import {checkStep} from './seguro.mjs'
import {conectar} from './montaje.mjs'
import Button from 'primevue/button'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

const host=ref(),picker=ref(),name=ref(''),status=ref(''),count=ref(0),wire=ref(false),loading=ref(false)
const scene=new T.Scene()
const parts=new T.Group()
const camera=new T.PerspectiveCamera(36,1,.01,1000)
const directions={Isométrica:[1,.8,1.3],Frontal:[0,0,1],Superior:[0,1,.00001],Lateral:[1,0,0]}
const ready=ref(false)
let renderer,controls,observer,worker,timer
let radius=1,generation=0

function render(){ renderer?.render(scene,camera) }
function clear(){
  rows.value=[]
  focus.value='root'
  hidden.value.clear()
  isolate.value=''
  search.value=''
  for(const item of parts.children){
    item.geometry.dispose()
    item.material.dispose()
  }
  parts.clear()
  parts.position.set(0,0,0)
  count.value=0
  render()
}
function fit(direction,selected=false){
  const pos=direction?new T.Vector3(...direction):camera.position.clone().sub(controls.target)
  const angle=Math.atan(Math.min(1,camera.aspect)*Math.tan(camera.fov*Math.PI/360))
  const sphere=boxOf(parts.children.filter(m=>m.visible&&(!selected||includes(m.userData.key,focus.value)))).getBoundingSphere(new T.Sphere())
  if(sphere.radius<=0)return
  controls.target.copy(sphere.center)
  camera.position.copy(pos.normalize().multiplyScalar(1.12*sphere.radius/Math.sin(angle))).add(sphere.center)
  camera.near=radius/10000
  camera.far=radius*300
  controls.minDistance=radius*.02
  controls.maxDistance=radius*120
  camera.updateProjectionMatrix()
  controls.update()
  render()
}
const props=defineProps(['document','cad','chosen'])
const emit=defineEmits(['choose'])
const rows=ref([]),folds=ref(new Set()),focus=ref('root'),isolate=ref(''),hidden=ref(new Set())
const size=ref(''),details=ref(''),phase=ref(''),quality=ref(''),search=ref(''),listBox=ref()
const all=computed(()=>new Map(rows.value.map(r=>[r.key,r])))
const picked=computed(()=>all.value.get(focus.value))
const includes=(path,key)=>!key||path===key||path.startsWith(key+'/')
const onlyUnknown=ref(false)
const showPending=ref(false)
const visibleRows=computed(()=>rows.value.filter(n=>{
  if(onlyUnknown.value)return !!n.unknown
  if(showPending.value)return !!n.id&&!n.amount
  if(search.value)return n.name.toLowerCase().includes(search.value.toLowerCase())
  for(let k=n.parent;k;k=all.value.get(k)?.parent)if(folds.value.has(k))return false
  return true
}))
let starting=0,down
function boxOf(items){
  const box=new T.Box3()
  for(const m of items)box.expandByObject(m,true)
  return box
}
function highlight(){
  if(!count.value)return
  const hiddenKeys=hidden.value
  for(const m of parts.children){
    const key=m.userData.key
    m.visible=includes(key,isolate.value)&&![...hiddenKeys].some(k=>includes(key,k))
    const bright=focus.value!=='root'&&includes(key,focus.value)
    m.material.color.copy(m.userData.color)
    m.material.emissive.setHex(bright?0x415000:0)
    if(bright)m.material.color.setHex(0xb7e513)
  }
  render()
}
function selectRow(key,fromPick=false){
  const r=all.value.get(key)
  if(!r)return
  focus.value=key
  if(r.id && props.cad?.nodos[r.id])emit('choose',r.id)
  if(fromPick){
    onlyUnknown.value=false
    showPending.value=false
    search.value=''
    for(let k=r.parent;k;k=all.value.get(k)?.parent)folds.value.delete(k)
    nextTick(()=>listBox.value?.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'}))
  }
  highlight()
}
function reset(){
  hidden.value.clear()
  onlyUnknown.value=false
  showPending.value=false
  isolate.value=''
  focus.value='root'
  highlight()
  fit(directions.Isométrica)
}
function only(){
  hidden.value.clear()
  isolate.value=focus.value
  highlight()
  fit(null,true)
}
function conceal(){
  if(isolate.value===focus.value)isolate.value=''
  if(hidden.value.has(focus.value))hidden.value.delete(focus.value)
  else hidden.value.add(focus.value)
  highlight()
}
function hit(ev){
  if(!count.value||!down||Math.hypot(ev.clientX-down[0],ev.clientY-down[1])>5||ev.button!==0)return
  const rect=renderer.domElement.getBoundingClientRect()
  const ray=new T.Raycaster()
  ray.setFromCamera({x:2*(ev.clientX-rect.left)/rect.width-1,y:1-2*(ev.clientY-rect.top)/rect.height},camera)
  const first=ray.intersectObjects(parts.children.filter(m=>m.visible),false)[0]
  if(first)selectRow(first.object.userData.key,true)
}
function show(data,assembly){
  const source=data.parts
  const {nodes,partIds,unmatched}=assembly?conectar(assembly,source,data.root):
    {nodes:[{name:name.value,key:'root',level:0,uses:[]}],partIds:new Map(),unmatched:[]}
  const index=new Map(nodes.map(r=>[r.key,r]))
  const total=source.length
  for(const p of source){
    let target=partIds.get(p.index)
    if(!target){
      const key='root/p'+p.index
      const why=unmatched.find(t=>t.i===p.index)?.why
      const row={key,parent:'root',name:p.name||'Cuerpo '+(p.index+1),level:1,uses:[],unknown:!!assembly,proof:why||'Solo geometría'}
      index.set(key,row)
      nodes[0].uses.push(key)
      nodes.push(row)
      target={key,proof:row.proof}
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(p.positions,3))
    geometry.setIndex(new T.BufferAttribute(p.indices,1))
    geometry.computeVertexNormals()
    const c=p.color?new T.Color().setRGB(...p.color,T.SRGBColorSpace):new T.Color(0x84a8ba)
    const material=new T.MeshStandardMaterial({color:c,roughness:.65,metalness:.15,side:T.DoubleSide,wireframe:wire.value})
    const mesh=new T.Mesh(geometry,material)
    mesh.userData={key:target.key,color:c.clone()}
    parts.add(mesh)
    const row=index.get(target.key)
    row.proof=target.proof
    for(let r=row;r;r=index.get(r.parent))r.amount=(r.amount||0)+1
  }
  const box=boxOf(parts.children)
  const sphere=box.getBoundingSphere(new T.Sphere())
  if(!Number.isFinite(sphere.radius)||sphere.radius<=0) throw Error('Dimensiones inválidas')
  parts.position.copy(sphere.center).negate()
  radius=sphere.radius
  size.value=box.getSize(new T.Vector3()).toArray().map(q=>q.toLocaleString('es-ES',{maximumFractionDigits:2})).join(' × ')+' mm'
  rows.value=nodes
  folds.value=new Set(nodes.filter(r=>r.level>0&&r.uses.length).map(r=>r.key))
  count.value=data.triangles
  const pending=nodes.filter(r=>!r.amount).length
  quality.value=[assembly?partIds.size+' de '+total+' mallas vinculadas':'Vista independiente · sin enlace BOM',
    unmatched.length?unmatched.length+' por verificar':'',pending?pending+' nodos sin malla confirmada':'',
    data.empty?data.empty+' mallas vacías':'',...data.messages].filter(Boolean).join(' · ')
  details.value=((performance.now()-starting)/1000).toFixed(2)+' s · '+(data.bytes/1048576).toFixed(2)+' MiB en buffers de posición e índices'
  selectRow('root')
  fit(directions.Isométrica)
  if(assembly&&props.chosen){
    const hits=nodes.filter(r=>r.id===props.chosen)
    if(hits.length===1 && hits[0].amount)selectRow(hits[0].key,true)
  }
}
function stop(){
  generation++
  clearTimeout(timer)
  worker?.terminate()
  worker=null
  loading.value=false
}
async function load(file,assembly=null){
  starting=performance.now()
  phase.value='Preparando geometría…'
  stop()
  const id=generation
  clear()
  status.value=''
  name.value=file?.name||'Pieza de prueba · cubo redondeado'
  if(file && /[.]sldprt$/i.test(file.name)){
    status.value='SLDPRT requiere el lector nativo autorizado. Para esta prueba puedes abrir un STEP de la misma pieza.'
    return
  }
  if(file && (!/[.](step|stp)$/i.test(file.name)||!file.size||file.size>35000000)){
    status.value='Elige una pieza STEP o STP de hasta 35 MB.'
    return
  }
  loading.value=true
  function fail(msg){
    if(id!==generation)return
    stop()
    clear()
    status.value=msg
  }
  try{
    const buffer=file?await file.arrayBuffer():await (await fetch('/pieza.step')).arrayBuffer()
    if(id!==generation)return
    if(!new TextDecoder().decode(buffer.slice(0,90)).trimStart().startsWith('ISO-10303-21;')) throw Error('Cabecera STEP no válida')
    checkStep(new TextDecoder('latin1').decode(buffer))
    worker=new Worker('/mallar.js')
    worker.onmessage=({data})=>{
      if(id===generation&&data.phase){phase.value=data.phase;return}
      if(id!==generation)return
      if(data.error) return fail(data.error)
      try{show(data,assembly);stop()}catch(e){fail(e.message)}
    }
    worker.onerror=()=>fail('No se pudo iniciar Open CASCADE en este navegador.')
    timer=setTimeout(()=>fail('Tiempo de lectura agotado. Prueba con un STEP simplificado.'),90000)
    worker.postMessage(buffer,[buffer])
  }catch(e){fail(e.message)}
}
function toggle(){
  wire.value=!wire.value
  parts.children.forEach(p=>{p.material.wireframe=wire.value})
  render()
}
onMounted(()=>{
  try{
    renderer=new T.WebGLRenderer({antialias:true,alpha:true})
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
    host.value.appendChild(renderer.domElement)
    controls=new OrbitControls(camera,renderer.domElement)
    controls.addEventListener('change',render)
    const sun=new T.DirectionalLight(0xffffff,2.4)
    sun.position.set(3,5,4)
    const fill=new T.DirectionalLight(0xe2f3ff,1.2)
    fill.position.set(-5,1,-2)
    scene.add(new T.HemisphereLight(0xffffff,0x596777,1.65),sun,fill,parts)
    observer=new ResizeObserver(()=>{
      const {clientWidth:w,clientHeight:h}=host.value
      if(!w||!h)return
      renderer.setSize(w,h)
      camera.aspect=w/h
      camera.updateProjectionMatrix()
      render()
    })
    observer.observe(host.value)
    renderer.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]})
    renderer.domElement.addEventListener('pointerup',hit)
    ready.value=true
    if(props.document?.file)load(props.document.file,props.document.assembly)

  }catch{status.value='El navegador necesita WebGL 2 para mostrar la pieza.'}
})
onBeforeUnmount(()=>{
  stop()
  renderer?.domElement.removeEventListener('pointerup',hit)
  observer?.disconnect()
  controls?.dispose()
  clear()
  renderer?.dispose()
  renderer?.forceContextLoss()
})
</script>
<template>
  <div class="bar">
    <Button label="Abrir STEP" icon="pi pi-folder-open" :disabled="!ready" @click="picker.click()"/>
    <input ref="picker" hidden type="file" accept=".step,.stp,.sldprt" @change="load($event.target.files[0]);$event.target.value=''">
    <Button v-if="props.document?.file" outlined label="Recargar montaje" @click="load(props.document.file,props.document.assembly)"/>
    <Button outlined label="Pieza de prueba" icon="pi pi-box" :disabled="!ready" @click="load()"/>
    <span class="grow"></span>
    <template v-if="count">
      <Button v-for="(v,label) in directions" :key="label" text :label="label" @click="fit(v)"/>
      <Button label="Encajar" icon="pi pi-expand" outlined @click="fit()"/>
      <Button label="Malla" icon="pi pi-th-large" :outlined="!wire" :aria-pressed="wire" @click="toggle"/>
    </template>
  </div>
  <div class="assembly" :class="{loaded:count}">
    <div v-if="count" class="browser">
      <h3>{{rows.some(v=>v.id)?'Montaje CAD · '+(rows.filter(v=>v.id).length-1)+' posiciones':'Geometría independiente'}}</h3>
      <button v-if="rows.some(v=>v.id&&!v.amount)" class="unresolved" @click="search='';onlyUnknown=false;showPending=!showPending">{{showPending?'Volver al montaje':'Sin malla confirmada'}} · {{rows.filter(v=>v.id&&!v.amount).length}}</button>
      <button v-if="rows.some(v=>v.unknown)" class="unresolved" @click="search='';showPending=false;onlyUnknown=!onlyUnknown">{{onlyUnknown?'Volver al montaje':'Ver sin vincular'}} · {{rows.filter(v=>v.unknown).length}}</button>
      <input v-model="search" type="search" aria-label="Buscar en montaje" placeholder="Pieza o subconjunto">
      <div class="branch-list" ref="listBox">
        <div v-for="r in visibleRows" :key="r.key" :style="{paddingLeft:(r.level*13+2)+'px'}" :class="{picked:r.key===focus,dim:!r.amount||hidden.has(r.key)}">
          <button v-if="r.uses.length" :aria-label="'Rama '+r.name" :aria-expanded="!folds.has(r.key)" @click="folds.has(r.key)?folds.delete(r.key):folds.add(r.key)">
            <i :class="folds.has(r.key)?'pi pi-angle-right':'pi pi-angle-down'"></i>
          </button>
          <button class="cad-ref" :title="r.name+' · '+(r.proof||'Grupo CAD')" :data-id="r.id" :data-key="r.key" :aria-current="r.key===focus" @click="selectRow(r.key)">
            <i :class="r.unknown?'pi pi-exclamation-triangle':r.uses.length?'pi pi-sitemap':'pi pi-box'"></i>
            <span>{{r.name}}<small>{{r.source?'#'+r.source+' · ':''}}{{r.unknown?'Sin asociar':r.amount?r.amount+' mallas':'Sin malla confirmada'}}</small></span>
          </button>
        </div>
      </div>
    </div>
    <div ref="host" class="view3d">
      <div v-if="!count" class="message3d" role="status">
        <i :class="loading?'pi pi-spinner pi-spin':'pi pi-box'"></i>
        <h2>{{loading?phase:status||'Abre una pieza o un montaje STEP'}}</h2>
        <p>{{name||'Incorpora el STEP del expediente o abre una vista local independiente.'}}</p>
        <Button v-if="loading" label="Cancelar lectura" @click="stop();name='';status='Lectura cancelada'"/>
      </div>
      <strong v-if="count">{{name}} · {{count.toLocaleString('es-ES')}} triángulos<br>{{size}} · X × Y × Z aproximadas del montaje</strong>
    </div>
  </div>
  <div v-if="count" class="bar tools3">
    <div class="caption"><b>{{picked.name}}</b><small>{{picked.proof||'Rama CAD'}} · {{picked.amount||0}} mallas · {{picked.id?'Def. #'+picked.id:'Sin referencia verificada'}}</small></div>
    <Button label="Aislar" outlined icon="pi pi-eye" :disabled="!picked.amount||focus==='root'" @click="only"/>
    <Button :label="hidden.has(focus)?'Mostrar':'Ocultar'" outlined icon="pi pi-eye-slash" :disabled="focus==='root'||!picked.amount" @click="conceal"/>
    <Button label="Encajar selección" :disabled="!picked.amount" @click="fit(null,true)"/>
    <Button label="Mostrar todo" outlined @click="reset"/>
    <small style="width:100%" class="stats">{{quality}} · {{details}}</small>
  </div>
  <p>Arrastra para girar · Rueda para acercar · Botón derecho para desplazar. La vista no modifica la BOM ni asigna referencias.</p>
</template>
<style scoped>
.view3d{height:clamp(280px,62dvh,970px);position:relative;background:radial-gradient(ellipse at 48% 40%,#fff,#e3edea);overflow:hidden;border:1px solid #d5e0d7;border-radius:12px}
.message3d{position:absolute;inset:0;display:grid;place-content:center;text-align:center;padding:25px;overflow-wrap:anywhere;justify-items:center;gap:10px}
.message3d i{font-size:38px;color:#719500}
.view3d strong{position:absolute;left:14px;bottom:14px;background:#fffffff0;padding:7px 12px;border-radius:6px;max-width:90%;overflow-wrap:anywhere;pointer-events:none}

.assembly.loaded{display:grid;grid-template-columns:minmax(275px,29%) minmax(0,1fr);gap:10px}
.browser{display:flex;flex-direction:column;min-height:0;height:clamp(280px,62dvh,970px);padding:11px;border:1px solid #d5e0d7;border-radius:12px}
.browser input{margin:8px 0}
.branch-list{overflow:auto;min-height:0}
.branch-list>div{display:flex;align-items:center;border-bottom:1px solid #edf2e8}
.branch-list button{padding:7px 4px;min-width:0;font:inherit;font-size:13px;font-weight:600}
.branch-list i{color:#769c00}
.cad-ref{flex:1;text-align:left;overflow-wrap:anywhere}
.picked{background:#edf5d6;box-shadow:inset 4px 0 #92bc04}
.dim{color:#786947}
.caption{flex:1;min-width:190px;overflow-wrap:anywhere}
.tools3{flex-wrap:wrap}
.stats{color:#4d6224}
@media(max-width:850px){.assembly.loaded{display:flex;flex-direction:column-reverse}.browser{height:220px}.view3d{height:44dvh}}
.unresolved{color:#87450a;background:#fff2d6;margin-top:8px;font-size:12px;font-weight:600;align-self:start}
</style>
