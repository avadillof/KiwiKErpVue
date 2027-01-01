<script setup>
import {onMounted,onBeforeUnmount,ref,computed,nextTick} from 'vue'
import {checkStep} from './seguro.mjs'
import {conectar} from './montaje.mjs'
import Button from 'primevue/button'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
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

function render(){
  if(!renderer)return
  // Planos de corte ceñidos al montaje: con un rango enorme, las caras que se tocan parpadean y se manchan.
  const d=camera.position.length()
  camera.near=Math.max(d-1.2*radius,radius*.002)
  camera.far=d+1.2*radius
  camera.updateProjectionMatrix()
  renderer.render(scene,camera)
}
function clear(){
  rows.value=[]
  focus.value='root'
  hidden.value.clear()
  isolate.value=''
  search.value=''
  info.value=false
  for(const item of parts.children){
    for(const line of item.children){line.geometry.dispose();if(line.material!==silhouette&&line.material!==through)line.material.dispose()}
    item.geometry.dispose()
    item.material.dispose()
  }
  parts.clear()
  parts.position.set(0,0,0)
  count.value=0
  render()
}
function fit(direction,selected=false,smooth=true){
  const pos=direction?new T.Vector3(...direction):camera.position.clone().sub(controls.target)
  const angle=Math.atan(Math.min(1,camera.aspect)*Math.tan(camera.fov*Math.PI/360))
  const sphere=boxOf(parts.children.filter(m=>m.visible&&(!selected||includes(m.userData.key,focus.value)))).getBoundingSphere(new T.Sphere())
  if(sphere.radius<=0)return
  // De una pieza pequeña se deja ver también lo que la rodea.
  const reach=selected&&focus.value!=='root'?Math.min(Math.max(sphere.radius*1.8,radius*.07),Math.max(sphere.radius,radius)):sphere.radius
  controls.minDistance=radius*.02
  controls.maxDistance=radius*120
  travel(sphere.center,pos.normalize().multiplyScalar(1.12*reach/Math.sin(angle)).add(sphere.center),smooth)
}
let trip=0
/** Lleva la cámara hasta allí. Si alguien mueve el montaje mientras tanto, manda quien lo mueve. */
function travel(target,position,smooth){
  cancelAnimationFrame(trip)
  const fromT=controls.target.clone(),fromP=camera.position.clone(),start=performance.now()
  const go=k=>{
    controls.target.lerpVectors(fromT,target,k)
    camera.position.lerpVectors(fromP,position,k)
    controls.update()
    render()
  }
  if(!smooth||matchMedia('(prefers-reduced-motion: reduce)').matches)return go(1)
  const next=now=>{
    const k=Math.min(1,(now-start)/480)
    go(k<.5?4*k**3:1-(2-2*k)**3/2)
    if(k<1)trip=requestAnimationFrame(next)
  }
  trip=requestAnimationFrame(next)
}
const props=defineProps(['document','cad','chosen'])
const emit=defineEmits(['choose'])
const rows=ref([]),folds=ref(new Set()),focus=ref('root'),isolate=ref(''),hidden=ref(new Set())
const size=ref(''),details=ref(''),phase=ref(''),quality=ref([]),notes=ref([]),info=ref(false),tint=ref(false),search=ref(''),listBox=ref()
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
const byId=computed(()=>rows.value.some(r=>r.id))
const unknown=computed(()=>rows.value.filter(r=>r.unknown).length)
const bare=computed(()=>rows.value.filter(r=>r.id&&!r.amount).length)
const list=computed(()=>showPending.value?'bare':onlyUnknown.value?'unknown':'all')
function view(kind){search.value='';showPending.value=kind==='bare';onlyUnknown.value=kind==='unknown'}
const panning=ref(false)
function pan(){
  panning.value=!panning.value
  controls.mouseButtons.LEFT=panning.value?T.MOUSE.PAN:T.MOUSE.ROTATE
  controls.touches.ONE=panning.value?T.TOUCH.PAN:T.TOUCH.ROTATE
}
/** Hay algo que deshacer: una selección, algo oculto o una rama aislada. */
const changed=computed(()=>focus.value!=='root'||hidden.value.size>0||!!isolate.value)
// El mismo nombre, siempre el mismo color: las piezas iguales se reconocen de un vistazo.
function colorOf(text){
  let h=0
  for(const c of text)h=(h*31+c.charCodeAt(0))>>>0
  return new T.Color().setHSL((h%360)/360,.38,.58+(h>>9)%12/100,T.SRGBColorSpace)
}
function paint(){tint.value=!tint.value;highlight()}
/** Lo que avisa el motor 3D, dicho en claro. El texto original queda al pasar el ratón. */
function explain(raw){
  const lost=/Unresolved Reference\D*(\d+)/i.exec(raw)
  return {raw,text:lost?'El archivo STEP trae '+lost[1]+' referencias internas sin resolver. El resto del montaje se ve igual.':raw.replace(/[*]{2,}/g,'').trim()}
}
const through=new T.MeshBasicMaterial({color:0x9cc10a,transparent:true,opacity:.3,depthTest:false,depthWrite:false})
// Se dibuja un poco por detrás: así solo asoma en el borde, y no entre dos caras que se tocan.
const silhouette=new T.ShaderMaterial({side:T.BackSide,uniforms:{pixel:{value:new T.Vector2(.002,.002)},back:{value:0}},
  vertexShader:'uniform vec2 pixel;uniform float back;void main(){vec4 e=modelViewMatrix*vec4(position,1.);e.xyz*=1.+back/max(length(e.xyz),.0001);vec4 p=projectionMatrix*e;vec2 n=(projectionMatrix*vec4(normalMatrix*normal,0.)).xy;float l=length(n);if(l>0.)p.xy+=n/l*pixel*p.w;gl_Position=p;}',
  fragmentShader:'void main(){gl_FragColor=vec4(.08,.1,.11,1.);}'})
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
    m.material.color.copy(tint.value?m.userData.tint:m.userData.color)
    m.material.emissive.setHex(bright?0x415000:0)
    if(bright)m.material.color.setHex(0xb7e513)
    // Lo elegido se adivina también a través de lo que lo tapa.
    let ghost=m.children.find(c=>c.material===through)
    if(bright&&!ghost){ghost=new T.Mesh(m.geometry,through);ghost.renderOrder=9;m.add(ghost)}
    if(ghost)ghost.visible=bright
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
  if(!fromPick&&r.amount)fit(null,true)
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
    if(p.normals)geometry.setAttribute('normal',new T.BufferAttribute(p.normals,3))
    else geometry.computeVertexNormals()
    const c=p.color?new T.Color().setRGB(...p.color,T.SRGBColorSpace):new T.Color(0xc2c7ca)
    const material=new T.MeshStandardMaterial({color:c,roughness:.8,metalness:0,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,wireframe:wire.value})
    const mesh=new T.Mesh(geometry,material)
    mesh.userData={key:target.key,color:c.clone(),tint:colorOf(index.get(target.key).name)}
    // El contorno separa unas piezas de otras aunque el diseño las traiga todas del mismo color.
    const outline=new T.BufferGeometry()
    outline.setAttribute('position',new T.BufferAttribute(p.edges,3))
    const edges=new T.LineSegments(outline,new T.LineBasicMaterial({color:0x14191c}))
    // Y la silueta de lo redondo, que no tiene aristas.
    const rim=new T.Mesh(geometry,silhouette)
    edges.visible=rim.visible=!wire.value
    mesh.add(edges,rim)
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
  silhouette.uniforms.back.value=radius*.012
  size.value=box.getSize(new T.Vector3()).toArray().map(q=>q.toLocaleString('es-ES',{maximumFractionDigits:0})).join(' × ')+' mm'
  rows.value=nodes
  folds.value=new Set(nodes.filter(r=>r.level>0&&r.uses.length).map(r=>r.key))
  count.value=data.triangles
  const pending=nodes.filter(r=>!r.amount).length
  quality.value=[['Piezas vinculadas al diseño',assembly?partIds.size+' de '+total:'Vista independiente'],
    ['Sin vincular',unmatched.length],['Posiciones sin geometría',pending],['Mallas vacías',data.empty]].filter(([,v])=>v)
  notes.value=data.messages.map(explain)
  details.value=((performance.now()-starting)/1000).toFixed(1).replace('.',',')+' s, '+(data.bytes/1048576).toFixed(1).replace('.',',')+' MB'
  selectRow('root',true)
  fit(directions.Isométrica,false,false)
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
  if(!file)return
  starting=performance.now()
  phase.value='Preparando geometría…'
  stop()
  const id=generation
  clear()
  status.value=''
  name.value=file.name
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
    const buffer=await file.arrayBuffer()
    if(id!==generation)return
    if(!new TextDecoder().decode(buffer.slice(0,90)).trimStart().startsWith('ISO-10303-21;')) throw Error('Cabecera STEP no válida')
    checkStep(new TextDecoder('latin1').decode(buffer))
    worker=new Worker(new URL('./mallar.js',import.meta.url))
    worker.onmessage=({data})=>{
      if(id===generation&&data.phase){phase.value=data.phase;return}
      if(id!==generation)return
      if(data.error) return fail(data.error)
      try{show(data,assembly);stop()}catch(e){fail(e.message)}
    }
    worker.onerror=()=>fail('No se pudo iniciar Open CASCADE en este navegador.')
    timer=setTimeout(()=>fail('Tiempo de lectura agotado. Prueba con un STEP simplificado.'),90000)
    worker.postMessage({buffer,base:new URL(import.meta.env.BASE_URL+'cad-engine/',location.origin).href},[buffer])
  }catch(e){fail(e.message)}
}
function toggle(){
  wire.value=!wire.value
  parts.children.forEach(p=>{p.material.wireframe=wire.value;p.children.forEach(e=>{if(e.material!==through)e.visible=!wire.value})})
  render()
}
onMounted(()=>{
  try{
    renderer=new T.WebGLRenderer({antialias:true,alpha:true})
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
    host.value.appendChild(renderer.domElement)
    controls=new OrbitControls(camera,renderer.domElement)
    controls.addEventListener('change',render)
    // La luz va con quien mira: al girar, ninguna cara queda a oscuras.
    const sun=new T.DirectionalLight(0xffffff,1.9)
    sun.position.set(-.6,1,.9)
    camera.add(sun,sun.target)
    sun.target.position.set(0,0,-1)
    scene.add(new T.HemisphereLight(0xffffff,0xaab2b8,1.75),camera,parts)
    observer=new ResizeObserver(()=>{
      const {clientWidth:w,clientHeight:h}=host.value
      if(!w||!h)return
      renderer.setSize(w,h)
      silhouette.uniforms.pixel.value.set(2.6/w,2.6/h)
      camera.aspect=w/h
      camera.updateProjectionMatrix()
      render()
    })
    observer.observe(host.value)
    renderer.domElement.addEventListener('pointerdown',e=>{cancelAnimationFrame(trip);down=[e.clientX,e.clientY]})
    renderer.domElement.addEventListener('wheel',()=>cancelAnimationFrame(trip),{passive:true})
    renderer.domElement.addEventListener('pointerup',hit)
    renderer.domElement.addEventListener('dblclick',()=>{if(focus.value!=='root')fit(null,true)})
    ready.value=true
    if(props.document?.file)load(props.document.file,props.document.assembly)

  }catch{status.value='El navegador necesita WebGL 2 para mostrar la pieza.'}
})
onBeforeUnmount(()=>{
  stop()
  cancelAnimationFrame(trip)
  renderer?.domElement.removeEventListener('pointerup',hit)
  observer?.disconnect()
  controls?.dispose()
  clear()
  silhouette.dispose()
  through.dispose()
  renderer?.dispose()
  renderer?.forceContextLoss()
})
</script>
<template>
  <div class="cad-viewer">
    <div class="viewer-bar">
      <Button label="Abrir STEP" icon="pi pi-folder-open" outlined size="small" :disabled="!ready" @click="picker.click()"/>
      <input ref="picker" hidden type="file" accept=".step,.stp,.sldprt" @change="load($event.target.files[0]);$event.target.value=''">
      <Button v-if="props.document?.file" icon="pi pi-refresh" text rounded severity="secondary" size="small" title="Recargar montaje" aria-label="Recargar montaje" @click="load(props.document.file,props.document.assembly)"/>
      <b v-if="count" class="viewer-name" :title="name">{{name.replace(/[.](step|stp)$/i,'')}}</b>
    </div>
    <div class="assembly" :class="{loaded:count}">
      <div v-if="count" class="browser">
        <h3>{{byId?(rows.filter(v=>v.id).length-1)+' posiciones':'Piezas'}}</h3>
        <IconField><InputIcon class="pi pi-search"/><InputText v-model="search" type="search" aria-label="Buscar en montaje" placeholder="Buscar pieza" size="small" fluid/></IconField>
        <div v-if="unknown||bare" class="filters" role="group" aria-label="Qué se ve en la lista">
          <button type="button" :aria-pressed="list==='all'" @click="view('all')">Todas</button>
          <button v-if="bare" type="button" class="unresolved" :aria-pressed="list==='bare'" title="Están en el diseño, pero el archivo no trae su forma" @click="view('bare')">Sin geometría <b>{{bare}}</b></button>
          <button v-if="unknown" type="button" class="unresolved" :aria-pressed="list==='unknown'" title="Se ven en 3D, pero no se sabe qué posición del diseño son" @click="view('unknown')">Sin vincular <b>{{unknown}}</b></button>
        </div>
        <div class="branch-list" ref="listBox">
          <div v-for="r in visibleRows" :key="r.key" :style="{paddingLeft:(r.level*13+2)+'px'}" :class="{picked:r.key===focus,dim:!r.amount||hidden.has(r.key)}">
            <button v-if="r.uses.length" class="fold" :aria-label="'Rama '+r.name" :aria-expanded="!folds.has(r.key)" @click="folds.has(r.key)?folds.delete(r.key):folds.add(r.key)">
              <i :class="folds.has(r.key)?'pi pi-angle-right':'pi pi-angle-down'"></i>
            </button>
            <button class="cad-ref" :title="r.name+(r.source?' · #'+r.source:'')+' · '+(r.proof||'Grupo CAD')" :data-id="r.id" :data-key="r.key" :aria-current="r.key===focus" @click="selectRow(r.key)">
              <i :class="r.unknown?'pi pi-exclamation-triangle':r.uses.length?'pi pi-sitemap':'pi pi-box'"></i>
              <span>{{r.name}}</span>
              <i v-if="hidden.has(r.key)" class="pi pi-eye-slash" aria-label="Oculta"></i>
              <small v-else-if="r.uses.length&&r.amount" :title="r.amount+' piezas en 3D'">{{r.amount}}</small>
            </button>
          </div>
          <p v-if="!visibleRows.length" class="none">Ninguna pieza coincide.</p>
        </div>
      </div>
      <div ref="host" class="view3d" :class="{panning}">
        <div v-if="!count" class="message3d" role="status">
          <i :class="loading?'pi pi-spinner pi-spin':'pi pi-box'"></i>
          <h2>{{loading?phase:status||'Abre una pieza o un montaje STEP'}}</h2>
          <p v-if="name">{{name}}</p>
          <Button v-if="loading" label="Cancelar lectura" outlined size="small" @click="stop();name='';status='Lectura cancelada'"/>
        </div>
        <template v-else>
          <div class="float views" role="group" aria-label="Vista">
            <button v-for="(v,label) in directions" :key="label" type="button" @click="fit(v)">{{label}}</button>
            <span class="sep"></span>
            <button type="button" title="Arrastra para mover el montaje sin girarlo" :aria-pressed="panning" @click="pan"><i class="pi pi-arrows-alt" aria-hidden="true"></i>Desplazar</button>
            <button type="button" title="Encajar" aria-label="Encajar" @click="fit()"><i class="pi pi-expand"></i></button>
            <button type="button" title="Un color por pieza" aria-label="Un color por pieza" :aria-pressed="tint" @click="paint"><i class="pi pi-palette"></i></button>
            <button type="button" title="Malla" aria-label="Malla" :aria-pressed="wire" @click="toggle"><i class="pi pi-th-large"></i></button>
            <button type="button" title="Información" aria-label="Información" :aria-pressed="info" :class="{alert:notes.length||unknown}" @click="info=!info"><i class="pi pi-info-circle"></i></button>
          </div>
          <section v-show="info" class="float info" aria-label="Información del montaje">
            <dl class="stats">
              <template v-for="[k,v] in quality" :key="k"><dt>{{k}}</dt><dd>{{v}}</dd></template>
              <dt>Triángulos</dt><dd>{{count.toLocaleString('es-ES')}}</dd>
              <dt>Lectura</dt><dd>{{details}}</dd>
            </dl>
            <p v-for="m in notes" :key="m.raw" class="warn" :title="m.raw"><i class="pi pi-exclamation-triangle"></i>{{m.text}}</p>
            <p><b>Para moverte:</b> arrastra para girar y usa la rueda para acercar. Pulsa una pieza de la lista, o dos veces en el 3D, para ir a ella. Para mover el montaje, pulsa «Desplazar» o arrastra con el botón derecho.</p>
            <p>Solo es una vista: no cambia la lista de materiales ni asigna referencias.</p>
          </section>
          <strong class="float dims" title="Medidas aproximadas del montaje: X × Y × Z">{{size}}</strong>
          <div v-if="changed" class="float selection">
            <div v-if="focus!=='root'" class="caption"><b :title="picked.name">{{picked.name}}</b><small v-if="!picked.id">Sin referencia</small></div>
            <template v-if="focus!=='root'&&picked.amount">
              <button type="button" title="Aislar" aria-label="Aislar" @click="only"><i class="pi pi-bullseye"></i></button>
              <button type="button" :title="hidden.has(focus)?'Mostrar':'Ocultar'" :aria-label="hidden.has(focus)?'Mostrar':'Ocultar'" @click="conceal"><i :class="hidden.has(focus)?'pi pi-eye':'pi pi-eye-slash'"></i></button>
              <button type="button" title="Encajar selección" aria-label="Encajar selección" @click="fit(null,true)"><i class="pi pi-search-plus"></i></button>
              <span class="sep"></span>
            </template>
            <button type="button" @click="reset">Mostrar todo</button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
<style scoped>
.cad-viewer{--stage:clamp(320px,calc(100dvh - 330px),1000px);display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.viewer-bar{display:flex;align-items:center;gap:8px;min-width:0}
.viewer-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#213342}
.view3d{height:var(--stage);position:relative;background:#eff1f3;overflow:hidden;border:1px solid #d5e0d7;border-radius:12px}
.panning :deep(canvas){cursor:grab}
.panning :deep(canvas):active{cursor:grabbing}
.message3d{position:absolute;inset:0;display:grid;place-content:center;text-align:center;padding:25px;overflow-wrap:anywhere;justify-items:center;gap:10px}
.message3d i{font-size:38px;color:#719500}
.float{position:absolute;z-index:1;background:#fffffff2;border:1px solid #dbe4dc;border-radius:10px;box-shadow:0 3px 12px #1f38301a}
.float button{min-width:34px;min-height:34px;justify-content:center;font-size:13px;font-weight:600;color:#33475a}
.float button[aria-pressed=true]{background:#e5efc2;color:#364800}
.sep{align-self:stretch;width:1px;margin:5px 3px;background:#dbe4dc}
.views{top:12px;right:12px;display:flex;align-items:center;gap:2px;padding:3px}
.views .alert i{color:#b35c00}
.info{top:62px;right:12px;width:min(330px,calc(100% - 24px));max-height:calc(100% - 76px);overflow:auto;padding:13px 15px;font-size:13px}
.info p{margin:10px 0 0}
.info .warn{display:flex;gap:8px;color:#87450a}
.stats{display:grid;grid-template-columns:1fr auto;gap:5px 14px;margin:0}
.stats dt{color:#576c81}
.stats dd{margin:0;text-align:right;font-weight:600;color:#213342}
.dims{left:12px;bottom:12px;padding:6px 11px;font-size:13px;font-variant-numeric:tabular-nums;color:#33475a}
.selection{left:50%;bottom:12px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;max-width:calc(100% - 24px);padding:4px 5px 4px 13px}
.selection button{white-space:nowrap}
.caption{min-width:0;max-width:340px;margin-right:8px}
.caption b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}
.caption small{color:#87450a}
.assembly.loaded{display:grid;grid-template-columns:minmax(250px,23%) minmax(0,1fr);gap:10px}
.browser{display:flex;flex-direction:column;gap:9px;min-height:0;height:var(--stage);padding:12px;border:1px solid #d5e0d7;border-radius:12px}
.filters{display:flex;flex-wrap:wrap;gap:5px}
.filters button{padding:4px 9px;border-radius:999px;background:#f1f5ee;font-size:12px;font-weight:600;color:#4f6277}
.filters .unresolved{background:#fff2d6;color:#87450a}
.filters button[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px currentColor}
.branch-list{flex:1;overflow:auto;min-height:0;margin:0 -6px;scrollbar-width:thin;scrollbar-color:#b4c5ac transparent}
.branch-list>div{display:flex;align-items:center;border-radius:7px}
.branch-list button,.branch-list button:not(:disabled):hover{padding:6px 4px;min-width:0;font-size:13px;font-weight:500;background:none}
.branch-list>div:hover{background:#f6f9ee}
.branch-list i{color:#769c00}
.cad-ref{flex:1;text-align:left}
.cad-ref span{flex:1;min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.cad-ref small{flex:0 0 auto;padding:0 6px;font-variant-numeric:tabular-nums}
.branch-list>div.picked{background:#e9f3cb}
.picked .cad-ref{font-weight:700}
.dim{opacity:.62}
.none{padding:10px 8px}
@media(max-width:850px){.assembly.loaded{display:flex;flex-direction:column-reverse}.browser{height:220px}.view3d{height:48dvh}.views button:not(:has(i)){padding:5px}.selection{bottom:52px}}
</style>
