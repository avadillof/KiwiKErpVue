// La ruta de una pieza del expediente: a mano o partiendo de la IA, es el mismo borrador. Sin red ni pantalla. El Back lo comprueba todo otra vez al aprobar.
const uid=()=>Math.random().toString(36).slice(2,10)
/** De dónde sale un dato y si está acreditado. */
export const ORIGEN={
  HISTORY:{label:'De una ruta vigente',ok:true,icon:'pi pi-history'},
  DRAWING:{label:'Leído en el plano',ok:true,icon:'pi pi-file-pdf'},
  GEOMETRY:{label:'Medido en el 3D',ok:true,icon:'pi pi-box'},
  MANUAL:{label:'Puesto por Ingeniería',ok:true,icon:'pi pi-user-edit'},
  ESTIMATE:{label:'Estimado',ok:false,icon:'pi pi-question-circle'}
}
/** De dónde sale la fase de una operación. */
export const FASE={
  master:{label:'Fase de KiwiKERP',icon:'pi pi-database'},
  ia:{label:'Fase nueva, propuesta por la IA',icon:'pi pi-sparkles'},
  own:{label:'Fase nueva, de Ingeniería',icon:'pi pi-user-edit'}
}
/** Los borradores anteriores no lo apuntaban: si la ruta es de la IA, su fase nueva también. */
export const origenFase=(o,source)=>o.newPhase?(o.newPhase.ai??source==='IA'?'ia':'own'):o.phaseId?'master':null
const num=v=>v===''||v===null||v===undefined||!Number.isFinite(Number(v))?null:Number(v)
export const codigo=(text,max=50)=>String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,max)
export const nueva=(ref,description,more)=>({code:('RUT-'+codigo(ref,46)).slice(0,50),description:String(description||ref).slice(0,145),source:'MANUAL',suggestionId:null,operations:[],approved:false,applied:null,...more})
export const operacion=more=>({key:uid(),phaseId:null,newPhase:null,centerId:null,machineId:null,titulo:'',setup:null,unit:null,wait:0,waitMandatory:false,subcontract:null,operators:1,after:[],instructions:'',quality:false,controls:[],materials:[],delivered:[],raw:[],missing:'',basis:{},...more})
/** La posición es el orden en la lista: 10, 20, 30… */
export const posicion=(ruta,key)=>(ruta.operations.findIndex(o=>o.key===key)+1)*10
/** Lo de la versión anterior, una sola operación escrita a mano, no se pierde. */
export function heredada(n,ref){
  if(!n.phase&&num(n.setup)===null&&num(n.minutes)===null)return null
  const text=[n.route&&'Ruta: '+n.route,n.phase&&'Operación: '+n.phase,n.center&&'Centro: '+n.center].filter(Boolean).join('. ')
  const basis=Object.fromEntries([['setup',n.setup],['unit',n.minutes]].filter(([,v])=>num(v)!==null).map(([k])=>[k,{kind:'MANUAL'}]))
  return nueva(ref,n.description,{operations:[operacion({wait:null,setup:num(n.setup),unit:num(n.minutes),instructions:text,basis})]})
}
/** Otra ruta (la de un artículo parecido o una alternativa de la IA) convertida en borrador propio. */
export function desde(operations,{basis,refs=new Set()}={}){
  const keys=new Map(operations.map(o=>[o.sequence,uid()]))
  return operations.map(o=>operacion({
    key:keys.get(o.sequence),phaseId:o.phaseId??null,newPhase:o.newPhase?{code:codigo(o.newPhase.description,40),description:o.newPhase.description,category:o.newPhase.category,ai:true}:null,
    titulo:o.title||o.titulo||'',delivered:(o.delivered||[]).filter(m=>refs.has(m)),
    centerId:o.centerId??null,machineId:o.machineId??null,setup:num(o.setup),unit:num(o.unit),wait:num(o.wait),waitMandatory:!!o.waitMandatory,operators:o.operators||1,
    after:(o.after||[]).map(s=>keys.get(s)).filter(Boolean),instructions:o.instructions||'',quality:!!o.quality,controls:(o.controls||[]).map(c=>({...c})),materials:(o.materials||[]).filter(m=>refs.has(m)),raw:o.raw||[],missing:o.missing||'',...(o.physical||o.fisica?{fisica:true}:{}),
    basis:o.basis||(basis?{setup:{...basis},unit:{...basis}}:{}),
    // Lo ha elegido la IA hasta que alguien lo cambie. Copiar otra ruta es una decisión de Ingeniería.
    ...(basis?{}:{ia:{phase:true,center:o.centerId!=null,machine:o.machineId!=null}})
  }))
}
/** ¿La fase, el centro o la máquina los ha elegido la IA y nadie los ha tocado? Los borradores anteriores no lo apuntaban: se sabe por sus tiempos. */
export const deIa=(o,source,what)=>source==='IA'&&(o.ia?!!o.ia[what]:['setup','unit'].some(k=>['ESTIMATE','HISTORY'].includes(o.basis?.[k]?.kind)))
/** Alguien lo ha cambiado: ya no es de la IA. */
export function propio(o,source,...what){
  const now=Object.fromEntries(['phase','center','machine'].map(k=>[k,deIa(o,source,k)]))
  o.ia={...now,...Object.fromEntries(what.map(k=>[k,false]))}
}
/** Lo que la IA echó en falta, dicho para quien tiene que resolverlo. Si ya se ha elegido máquina, no queda nada que decir. */
export function avisoRecurso(o,shop){
  if(!o.missing)return ''
  const center=shop?.centers.find(c=>c.id===o.centerId)
  if(center&&/m[aá]quina/i.test(o.missing))return o.machineId?'':center.machines.length?'La IA no ha sabido qué máquina usar. Elige una de «'+center.name+'», o déjalo en «Cualquiera del centro».':'«'+center.name+'» no tiene ninguna máquina dada de alta. Puedes crearla, o seguir sin ella.'
  // Lo que faltaba era un sitio donde hacerla, y alguien ya lo ha elegido.
  if(/centro|puesto|secci[oó]n|banco|instalaci|m[aá]quina/i.test(o.missing)&&['center','machine'].some(k=>o[k+'Id']!=null&&!deIa(o,'IA',k)))return ''
  return 'La IA ha echado algo en falta: '+legible(o.missing,[o],shop)
}
/** Cambiar la fase quita el centro que no le corresponde, y pone el suyo si solo tiene uno preferente. */
export function centrosDe(o,shop){
  const all=shop?.centers||[],phase=shop?.phases.find(p=>p.id===o.phaseId)
  return phase?.centers.length?all.filter(c=>phase.centers.includes(c.id)):all
}
export const externa=(o,shop)=>o.newPhase?o.newPhase.category==='SUB':!!shop?.phases.find(p=>p.id===o.phaseId)?.subcontracted
export const faseDe=(o,shop)=>o.newPhase?.description||shop?.phases.find(p=>p.id===o.phaseId)?.description||''
/** Qué se hace en esa operación: lo suyo o, si no se ha dicho, el nombre de su fase. */
export const tituloDe=(o,shop)=>o.titulo?.trim()||o.title?.trim()||faseDe(o,shop)
// ---- Preparar y gastar son dos cosas: `materials` se gasta aquí; `delivered` tiene que estar preparado al empezar, aunque se gaste más adelante.
/** ¿Termina `a` antes de que empiece `b`? */
export function antes(ruta,a,b){
  const by=new Map(ruta.operations.map(o=>[o.key,o])),seen=new Set(),todo=[...by.get(b)?.after||[]]
  while(todo.length){const k=todo.pop();if(k===a)return true;if(!seen.has(k)){seen.add(k);todo.push(...by.get(k)?.after||[])}}
  return false
}
export const gastaEn=(ruta,id)=>ruta.operations.find(o=>o.materials.includes(id))?.key??null
/** Dónde se prepara. Sin decirlo, donde se gasta. */
export const preparaEn=(ruta,id)=>ruta.operations.find(o=>o.delivered?.includes(id))?.key??gastaEn(ruta,id)
export function preparar(ruta,id,key){
  for(const o of ruta.operations)o.delivered=(o.delivered||[]).filter(x=>x!==id)
  if(key&&key!==gastaEn(ruta,id))ruta.operations.find(o=>o.key===key)?.delivered.push(id)
}
export function gastar(ruta,id,key){
  for(const o of ruta.operations)o.materials=o.materials.filter(x=>x!==id)
  ruta.operations.find(o=>o.key===key)?.materials.push(id)
  // Preparar algo donde ya no va antes, o donde mismo se gasta, no dice nada.
  const at=ruta.operations.find(o=>o.delivered?.includes(id))
  if(at&&(!key||at.key===key||!antes(ruta,at.key,key)))at.delivered=at.delivered.filter(x=>x!==id)
}
const REUNE=/^(?:recopil|recog|reun|acopi|picking|kitting|prepara\w* (?:de )?(?:las |los )?(?:pieza|material|component|kit))/
/** Cambiar dónde se hace: un tiempo tomado de otra ruta deja de estar acreditado para el sitio nuevo. */
export function situar(o,{centerId=o.centerId,machineId=null}){
  if(centerId!==o.centerId||o.machineId&&machineId!==o.machineId)for(const k of ['setup','unit'])if(o.basis?.[k]?.kind==='HISTORY')
    o.basis={...o.basis,[k]:{kind:'ESTIMATE',source:o.basis[k].source,reason:'Se tomó con otro centro o con otra máquina. Confírmalo.'}}
  Object.assign(o,{centerId,machineId})
}
/** Quita una operación y la salta en las dependencias: lo que iba después pasa a ir tras lo que iba antes. */
export function quitar(ruta,key){
  const gone=ruta.operations.find(o=>o.key===key)
  ruta.operations=ruta.operations.filter(o=>o.key!==key)
  for(const o of ruta.operations)if(o.after.includes(key))o.after=[...new Set([...o.after.filter(k=>k!==key),...gone.after])]
}
/** ¿Poner `a` después de `b` cerraría un círculo? */
export function circular(ruta,a,b){
  const by=new Map(ruta.operations.map(o=>[o.key,o])),seen=new Set(),todo=[b]
  while(todo.length){
    const k=todo.pop()
    if(k===a)return true
    if(!seen.has(k)){seen.add(k);todo.push(...by.get(k)?.after||[])}
  }
  return false
}
// ---- Tiempo y coste: una cuenta, con los datos que se ven. Sin dato no hay cifra.
/** Por unidad, con la preparación repartida entre el lote. */
export function costeOperacion(o,shop,lot=1){
  const minutes=(num(o.setup)||0)/Math.max(1,lot)+(num(o.unit)||0)
  const center=shop?.centers.find(c=>c.id===o.centerId),phase=shop?.phases.find(p=>p.id===o.phaseId)
  const rate=num(center?.hourlyCost)??num(phase?.hourlyCost)
  return {minutes,rate,cost:rate===null||num(o.unit)===null?null:minutes*rate/60}
}
export function totales(operations,shop,lot=1){
  const all=operations.map(o=>costeOperacion(o,shop,lot)),times=operations.flatMap(o=>['setup','unit'].filter(k=>num(o[k])!==null).map(k=>o.basis?.[k]?.kind||'MANUAL'))
  const missing=all.filter(x=>x.cost===null).length
  return {operations:operations.length,setup:operations.reduce((n,o)=>n+(num(o.setup)||0),0),unit:operations.reduce((n,o)=>n+(num(o.unit)||0),0),minutes:all.reduce((n,x)=>n+x.minutes,0),
    cost:operations.length&&missing<all.length?all.reduce((n,x)=>n+(x.cost||0),0):null,missing,noTime:operations.filter(o=>num(o.unit)===null&&!externa(o,shop)).length,
    proven:times.filter(k=>ORIGEN[k]?.ok).length,times:times.length}
}
/** Lo que se gasta de una materia prima: lo que queda en la pieza, lo que se arranca y lo que se pierde. Sin la neta no hay total. */
export const sumaMateria=m=>num(m.net)===null?null:Number(((num(m.net)||0)+(num(m.allowance)||0)+(num(m.waste)||0)).toFixed(6))
export function desglose(m){
  if(num(m.allowance)===null&&num(m.waste)===null)return ''
  const fig=v=>num(v)===null?'sin dato':Number(v).toLocaleString('es-ES',{maximumFractionDigits:6})
  return 'Neta '+fig(m.net)+', sobrematerial '+fig(m.allowance)+', merma '+fig(m.waste)
}
/** El centro de una operación, con la regla con la que se confirman las órdenes. Vacío si sirve. Aquí solo llegan los centros activos. */
export function faltaCentro(o,shop){
  if(!shop)return ''
  const center=shop.centers.find(c=>c.id===o.centerId)
  return !center?'sin centro de trabajo':!center.external&&!center.machines.length?'«'+center.name+'» no tiene máquinas dadas de alta':''
}
/** ¿Ese artículo ya tiene una lista de materiales que valga? */
export const conLista=item=>!!item?.bom?.some(b=>b.status!=='OBSOLETE')
/** Se fabrica, pero nadie ha dicho de qué: ni componentes, ni materia prima, ni por qué no gasta nada. `item`: su artículo, si ya existe. */
export const sinConsumo=(a,parts,item)=>a.mode==='MAKE'&&a.list!=='KEEP'&&!parts.length&&!conLista(item)&&!a.sinMaterial?.trim()
/** El artículo de KiwiKERP con el que se queda la pieza. Un parecido sin confirmar no cuenta. */
export const suyo=(a,m)=>m?.item&&(a.action==='Reutilizar'||a.action==='Pendiente'&&m.bucket==='Código exacto')?m.item:null
// ---- Lo que KiwiKERP ya hace al terminar la orden. La misma regla que el Back: sobra solo si su nombre no dice nada más.
export const ETIQUETAS=[{value:'ASK',label:'Preguntar al terminar'},{value:'ALWAYS',label:'Imprimir siempre'},{value:'NO',label:'No imprimir'}]
/** ¿Lleva serie y se imprimen sus etiquetas? Manda su ficha; en un alta, lo elegido en Trazabilidad. Sin elegir, pregunta. */
export function series(a,item){
  const serial=(item||a).tracking==='Por número de serie'
  return {serial,labels:serial?item?item.labels||'NO':a.etiquetas||'ASK':'NO'}
}
const llano=x=>String(x||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
const RELLENO=new Set('de del la el los las y e con en a al por para su sus n no unidad unidades pieza piezas producto articulo final individual cada fabricacion erp kiwikerp'.split(' '))
const ETIQUETA=/^etiquet/,SERIE=/^seri(e|ali)/,SUELTAS=/^(control|seri(e|ali)|numer|identific|trazabil|impres|imprim|codigo|barra|qr|pegad|coloca|aplica|adhesiv|asign|gener|regist|alta|emit|emis|introduc|etiquet)/
const CON_SERIE=/\bseri(e|ali)/
/** Lo que KiwiKERP ya hace en lugar de esa operación, dicho para Ingeniería, o null si es trabajo de taller. */
export function yaLoHace(o,shop,a,item){
  const words=llano(faseDe(o,shop)).split(/[^\p{L}º]+/u).filter(w=>w&&!RELLENO.has(w)&&w!=='nº'),label=words.some(w=>ETIQUETA.test(w))
  if(!words.length||!words.every(w=>SUELTAS.test(w))||!(label||words.some(w=>SERIE.test(w))))return null
  const {serial,labels}=series(a,item)
  if(!serial||label&&(labels==='NO'||!CON_SERIE.test(llano(faseDe(o,shop)+' '+(o.instructions||'')))))return null
  return !label?'KiwiKERP da un número de serie a cada unidad al terminar la orden.':'KiwiKERP numera cada unidad al terminar la orden y '+(labels==='ALWAYS'?'abre la impresión de sus etiquetas.':'ofrece imprimir sus etiquetas.')
}
const deEtiqueta=c=>/etiquet|\bserie/.test(llano(c.name+' '+(c.criterion||'')))
const nombra=(o,shop,names)=>{
  const text=llano(faseDe(o,shop)+'. '+(o.instructions||''))
  return names.map(x=>llano(x).trim()).some(x=>x.length>3&&new RegExp('(?<![\\p{L}\\p{N}_-])'+x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}_-])','u').test(text))
}
/**
 * Lo que llevaba una operación que sobra. Solo cambia de sitio con un motivo que se puede comprobar: otra ya lo lleva, es la única que lo nombra
 * o es la única que queda. Estar al lado no es un motivo: lo demás queda pendiente de Ingeniería. Un control de la etiqueta nunca se mueve solo.
 */
export function repartir(gone,from,operations,{parts=[],raws=[],shop}={}){
  const pending=[],moved=[]
  const place=(names,alone=true)=>{
    if(alone&&operations.length===1)return {to:operations[0],why:'es la única que queda'}
    const hits=operations.filter(o=>nombra(o,shop,names))
    return hits.length===1?{to:hits[0],why:'es la única que lo nombra'}:null
  }
  const settle=(found,item,put)=>{if(found){put(found.to);moved.push({...found,name:item.name})}else pending.push({...item,from})}
  for(const id of gone.materials||[]){
    if(operations.some(o=>o.materials?.includes(id)))continue
    const p=parts.find(x=>x.id===id)
    settle(place([p?.code,p?.description]),{kind:'material',ref:id,name:p?.code||p?.description||id},to=>{to.materials=[...to.materials||[],id]})
  }
  for(const key of gone.raw||[]){
    const name=raws.find(r=>r.key===key)?.description||key
    // Si ya se aceptó, está entre los materiales de arriba.
    if(operations.some(o=>o.raw?.includes(key))||parts.some(p=>p.from===name))continue
    settle(place([name]),{kind:'raw',ref:key,name},to=>{to.raw=[...to.raw||[],key]})
  }
  for(const c of gone.controls||[]){
    if(operations.some(o=>o.controls?.some(x=>(c.controlId?x.controlId===c.controlId:llano(x.name)===llano(c.name))&&(!c.criterion||llano(x.criterion)===llano(c.criterion)))))continue
    settle(deEtiqueta(c)?null:place([c.name],false),{kind:'control',name:c.name,control:{...c}},to=>{to.controls=[...to.controls||[],{...c}];to.quality=true})
  }
  return {pending,moved}
}
const pasado=(moved,at)=>moved.map(m=>'«'+m.name+'» pasa a la operación '+at(m.to)+': '+m.why+'.')
/** Lo que Ingeniería todavía no ha colocado. */
export function porColocar(ruta,parts=[]){
  const ops=ruta?.operations||[],spent=new Set(ops.flatMap(o=>o.materials))
  return (ruta?.pendientes||[]).filter(p=>p.kind==='control'||(p.kind==='material'?parts.some(x=>x.id===p.ref)&&!spent.has(p.ref)
    :!p.descartada&&(p.recuperada||!esEtiqueta(p.name))&&!ops.some(o=>o.raw?.includes(p.ref))&&!parts.some(x=>x.from===p.name&&spent.has(x.id))))
}
export function colocar(ruta,p,key){
  const o=ruta.operations.find(x=>x.key===key)
  if(!o)return
  if(p.kind==='material')o.materials=[...o.materials,p.ref]
  else if(p.kind==='raw')o.raw=[...o.raw||[],p.ref]
  else{o.controls=[...o.controls,p.control];o.quality=true;ruta.pendientes=ruta.pendientes.filter(x=>x!==p)}
}
/** Quita la operación que sobra. Devuelve lo que ha cambiado de sitio, para decirlo. */
export function retirar(ruta,key,more={}){
  const gone=ruta.operations.find(o=>o.key===key)
  quitar(ruta,key)
  const {pending,moved}=repartir(gone,faseDe(gone,more.shop),ruta.operations,more)
  if(pending.length)ruta.pendientes=[...ruta.pendientes||[],...pending]
  return pasado(moved,o=>posicion(ruta,o.key))
}
/** La propuesta sin lo que sobra, también las guardadas antes de que el Back lo filtrara. `more`: componentes y materia prima recomendada. */
export function depurar(alternative,shop,a,item,more={}){
  const gone=new Map(),automatic=[...alternative.automatic||[]],operations=alternative.operations.map(o=>({...o}))
  for(const o of operations){const text=!o.physical&&yaLoHace(o,shop,a,item);if(text)gone.set(o.sequence,{o,text})}
  if(gone.size===operations.length)gone.clear()
  if(!gone.size&&!alternative.pending?.length)return alternative
  const left=operations.filter(o=>!gone.has(o.sequence)),now=new Map(left.map((o,i)=>[o.sequence,(i+1)*10])),pending=[],moved=[]
  const share=(g,from)=>{const r=repartir(g,from,left,{...more,shop});pending.push(...r.pending);moved.push(...r.moved)}
  for(const g of alternative.pending||[])share(g,g.from)
  for(const {o,text} of gone.values()){share(o,faseDe(o,shop));automatic.push({name:faseDe(o,shop),text})}
  const behind=(list,seen=new Set())=>list.flatMap(s=>!gone.has(s)?[now.get(s)]:seen.has(s)?[]:behind(gone.get(s).o.after||[],seen.add(s)))
  const warnings=(alternative.warnings||[]).flatMap(w=>{const m=/^Operación (\d+)(:.*)$/s.exec(w);return !m?[w]:now.has(+m[1])?['Operación '+now.get(+m[1])+m[2]]:[]})
  return {...alternative,automatic,warnings,pending,moved:pasado(moved,o=>now.get(o.sequence)),operations:left.map(o=>({...o,after:[...new Set(behind(o.after||[]))].filter(Boolean),sequence:now.get(o.sequence)}))}
}
const INTERNA=/(?<![\p{L}\d_-])B\d{1,3}(?![\p{L}\d_-])/gu
/** La primera referencia interna de la IA («B1») que queda en las instrucciones, o vacío. */
export const interna=o=>String(o.instructions||'').match(INTERNA)?.[0]||''
export const internas=o=>[...new Set(String(o.instructions||'').match(INTERNA)||[])]
/** Las piezas con un borrador de la IA, sin aprobar ni crear, que todavía usa esos nombres. */
export const porNombrar=nodes=>nodes.filter(a=>a.ruta?.source==='IA'&&a.ruta.suggestionId&&!a.ruta.approved&&!a.ruta.applied&&a.ruta.operations.some(interna))
/** Cambia «B1» por el código del componente, con la lista que se le envió a la IA. «B1 a B3» son los tres. Con `names`, la primera vez pone también su descripción. Lo que no se sabe, se deja. */
export function nombrar(text,refs,names){
  const was=String(text??'')
  let out=was.replace(/(?<![\p{L}\d_-])B(\d{1,3})\s*(?:-|–|a|al|hasta)\s*B(\d{1,3})(?![\p{L}\d_-])/gu,(all,a,b)=>{
    const list=[];for(let i=+a;i<=+b&&i-a<200;i++)if(refs['B'+i])list.push(refs['B'+i])
    return list.length>1&&list.length===b-a+1?list.slice(0,-1).join(', ')+' y '+list.at(-1):all
  }).replace(INTERNA,x=>refs[x]||x)
  for(const [ref,code] of Object.entries(names?refs:{}))if(names[ref]){
    const whole=new RegExp('(?<![\\p{L}\\d_-])'+code.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\d_-])','u')
    if(!whole.test(was))out=out.replace(whole,()=>code+' ('+names[ref]+')')
  }
  return out
}
/** En toda la operación: instrucciones, motivos de los tiempos, avisos y controles. Devuelve si ha cambiado algo. */
export function traducir(o,refs,names){
  const before=JSON.stringify(o),put=(x,k,full)=>{if(x?.[k])x[k]=nombrar(x[k],refs,full)}
  put(o,'instructions',names);put(o,'missing');put(o.basis?.setup,'reason');put(o.basis?.unit,'reason')
  for(const c of o.controls||[])put(c,'criterion')
  return JSON.stringify(o)!==before
}
/** Lo que impide aprobarla y lo que solo conviene saber. `parts`: los componentes de su lista. `dry`: no gasta nada y no se ha explicado. */
export function revisar(ruta,shop,parts=[],dry=false){
  const stop=[],warn=[]
  if(!ruta)return {stop:['Sin ruta.'],warn}
  if(!ruta.code.trim())stop.push('Falta el código de la ruta.')
  if(!ruta.description.trim())stop.push('Falta la descripción de la ruta.')
  if(!ruta.operations.length)stop.push('La ruta no tiene operaciones.')
  for(const p of porColocar(ruta,parts))stop.push('«'+p.name+'», de la operación quitada «'+p.from+'»: di en qué operación va.')
  if(dry)stop.push('Falta su materia prima. Añádela en Materiales, o explica allí por qué no gasta nada.')
  for(const o of ruta.operations){
    const at='Operación '+posicion(ruta,o.key)+': ',center=shop?.centers.find(c=>c.id===o.centerId),machine=center?.machines.find(m=>m.id===o.machineId)
    if(!o.phaseId&&!o.newPhase)stop.push(at+'elige su fase.')
    if(o.newPhase&&(!o.newPhase.description?.trim()||!o.newPhase.code?.trim()||!o.newPhase.category))stop.push(at+'completa la fase nueva: código, nombre y categoría.')
    if(shop){
      if(o.phaseId&&!shop.phases.some(p=>p.id===o.phaseId))stop.push(at+'su fase ya no existe o está inactiva.')
      if(o.centerId&&!center)stop.push(at+'su centro ya no existe o está inactivo.')
      else if(center&&!centrosDe(o,shop).includes(center))stop.push(at+center.name+' no es un centro de esa fase.')
      if(o.machineId&&!machine)stop.push(at+'su máquina no es de ese centro o está inactiva.')
      const lacking=!(o.centerId&&!center)&&faltaCentro(o,shop)
      if(lacking)warn.push(at+lacking+'. Hará falta para fabricar.')
      const most=machine?machine.maxOperators:Math.max(0,...(center?.machines||[]).map(m=>m.maxOperators))
      if(most&&o.operators>most)stop.push(at+'pide '+o.operators+' operarios y '+(machine?'la máquina admite ':'las máquinas admiten ')+most+'.')
      if(machine&&machine.operators.length<o.operators)warn.push(at+(machine.operators.length?'solo hay '+machine.operators.length+' autorizados en ':'nadie está autorizado en ')+machine.name+'.')
    }
    if(num(o.unit)===null&&!externa(o,shop))warn.push(at+'sin tiempo por unidad.')
    if(num(o.wait)===null)warn.push(at+'no dice si hay que esperar al terminar. Si no hace falta, pon 0.')
    if(externa(o,shop)&&num(o.subcontract)===null)warn.push(at+'sin plazo del proveedor.')
    if(o.materials.length&&REUNE.test(llano(faseDe(o,shop)))&&ruta.operations.length>1)warn.push(at+'solo reúne las piezas, pero dice que las gasta. Elige dónde se montan; aquí, solo prepararlas.')
    for(const id of o.delivered||[]){
      const used=gastaEn(ruta,id)
      if(used&&used!==o.key&&!antes(ruta,o.key,used))stop.push(at+'prepara «'+(parts.find(p=>p.id===id)?.code||id)+'», que se gasta en la '+posicion(ruta,used)+', y esa no va después.')
    }
    const twins=ruta.operations.filter(x=>(x.phaseId?x.phaseId===o.phaseId:x.newPhase?.code&&x.newPhase.code===o.newPhase?.code)),same=twins.filter(x=>llano(tituloDe(x,shop))===llano(tituloDe(o,shop)))
    if(same.length>1&&same[0]===o)warn.push(at+'usa la misma fase que la '+same.slice(1).map(x=>posicion(ruta,x.key)).join(' y la ')+' y se llaman igual. Describe qué se hace en cada una.')
    if(o.controls.some(c=>!c.name?.trim()))stop.push(at+'hay un control sin nombre.')
    const lack=avisoRecurso(o,shop)
    if(lack)warn.push(at+lack)
    // Referencias que usaba la IA para hablar de los componentes: en el taller no significan nada.
    const inner=ruta.source==='IA'&&interna(o)
    if(inner)warn.push(at+'las instrucciones llaman «'+inner+'» a un componente. Es un nombre interno de la IA: cámbialo por su código para que el taller lo entienda.')
  }
  const spent=new Set(ruta.operations.flatMap(o=>o.materials)),left=parts.filter(p=>!spent.has(p.id)).length
  if(left&&left<parts.length)stop.push(left===1?'Falta decir en qué operación se gasta 1 componente.':'Falta decir en qué operación se gastan '+left+' componentes.')
  const guessed=ruta.operations.flatMap(o=>['setup','unit'].filter(k=>num(o[k])!==null&&o.basis?.[k]?.kind==='ESTIMATE')).length
  if(guessed)warn.push(guessed===1?'1 tiempo es una estimación.':guessed+' tiempos son estimaciones.')
  return {stop,warn}
}
/** La IA a veces cita un centro por su referencia interna («C22»). Solo se traduce si es uno de los que usa esa misma ruta: «C45» también es un acero. */
export function legible(text,operations,shop){
  let out=String(text||'')
  for(const id of new Set(operations.map(o=>o.centerId).filter(Boolean))){
    const name=shop?.centers.find(c=>c.id===id)?.name
    if(name)out=out.replace(new RegExp('\\bC'+id+'\\b','g'),'«'+name+'»')
  }
  return out
}
/** Lo que una alternativa deja por resolver, junto: un mismo problema en tres operaciones es una línea. */
export function pendientes(operations,warnings,shop){
  const by=new Map(),notes=[]
  const add=(text,sequence)=>{if(!by.has(text))by.set(text,[]);if(sequence&&!by.get(text).includes(sequence))by.get(text).push(sequence)}
  for(const o of operations){
    const center=shop?.centers.find(c=>c.id===o.centerId)
    if(!center&&!externa(o,shop))add('Elegir el centro de trabajo',o.sequence)
    else if(center&&!center.machines.length)add('Dar de alta la máquina de «'+center.name+'»',o.sequence)
    else if(center&&!o.machineId)add('Elegir la máquina de «'+center.name+'»',o.sequence)
    if(o.missing&&!/m[aá]quina/i.test(o.missing))add(o.missing.replace(/[.\s]+$/,''),o.sequence)
  }
  for(const w of warnings||[]){
    // Gastar materia prima que aún no está en la lista no es un fallo: ya se recomienda aparte.
    if(/gastaba un material que no está en la lista/.test(w))continue
    const m=/^Operación (\d+): (.)(.*)$/.exec(w)
    if(m)add((m[2].toUpperCase()+m[3]).replace(/\.$/,''),Number(m[1]))
    else notes.push(w)
  }
  return {resources:[...by].map(([text,at])=>text+(at.length?' ('+(at.length===1?'operación ':'operaciones ')+at.join(', ')+')':'')+'.'),notes}
}
/** «unidad por portaminas» es «unidad»: el «por unidad» ya lo pone la pantalla. */
/** La IA a veces mete en el nombre todo lo que sabe: la primera frase es el material y lo demás son notas. */
export function titular(text){
  const m=/^(.+?)(?:\.\s+|;\s+)(.+)$/s.exec(String(text||'').trim())
  return m?{title:m[1],rest:m[2][0].toUpperCase()+m[2].slice(1)}:{title:String(text||'').trim().replace(/\.$/,''),rest:''}
}
/** «1 unidad por unidad» no dice nada. */
export const porUnidad=(amount,unit)=>{const u=medida(unit);return amount+(!u||/^(uds?\.?|unidad(es)?|unit\(?s?\)?)$/i.test(u)?'':' '+u)+' por unidad'}
const trozos=x=>llano(x).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const singular=w=>w.length>4&&/(?:[lrnd])es$/.test(w)?w.slice(0,-2):w.length>3&&w.endsWith('s')?w.slice(0,-1):w
/** Formatos de partida: dentro de cada grupo son lo mismo; entre grupos, no. Un remache de aluminio no es un tubo de aluminio. */
const FORMATOS=['tubo tuberia tubular cano','barra varilla redondo tocho calibrado','chapa plancha lamina fleje','pletina llanta','perfil angulo viga','bloque taco','alambre hilo','granza pellet','pieza blank'].map(x=>x.split(' '))
const METALES=[['aluminio','alu'],['acero','inox','inoxidable'],['laton'],['bronce'],['cobre'],['titanio'],['hierro','fundicion'],['plastico','pvc','nylon','poliamida','pom','pe','pp'],['madera'],['goma','caucho','nbr','epdm'],['grasa','aceite']]
const materialesDe=words=>new Set(METALES.flatMap((m,i)=>words.some(w=>m.includes(w))?[i]:[]))
const formato=words=>FORMATOS.findIndex(f=>words.some(w=>f.includes(w)))
/** Solo equivalencias razonables: el mismo tipo de cosa y sin un material que lo contradiga. Cuál vale de verdad lo dice Ingeniería. */
export function parecidos(list,text){
  const title=trozos(titular(text).title.replace(/\bpara\b.*$/i,'')).map(singular),kind=formato(title),stuff=materialesDe(title)
  const head=title.find(w=>w.length>3&&!/^\d/.test(w)&&!METALES.flat().includes(w))
  return (list||[]).map(c=>{
    const all=trozos(c.description||c.code).map(singular)
    // «Abrazadera de tubo» o «tapón para tubo» no son tubos: manda con lo que empieza el nombre.
    const first=trozos(String(c.description||c.code).split(/\s(?:de|del|para|con|en)\s/i)[0]).map(singular),own=first.every(w=>METALES.flat().includes(w))?all:first
    const made=materialesDe(all),same=[...stuff].some(x=>made.has(x))
    if(!(kind>=0?formato(own)===kind:head&&own.includes(head))||stuff.size&&made.size&&!same)return null
    return {c,n:(same?2:0)+title.filter(w=>all.includes(w)).length}
  }).filter(Boolean).sort((a,b)=>b.n-a.n).map(x=>x.c)
}
// ---- La IA recomienda materia prima para todas sus alternativas juntas. Solo es pendiente la de la ruta elegida.
const VACIAS=new Set('para alternativa ruta pieza como desde entre sobre'.split(' '))
const palabras=x=>new Set(trozos(x).map(singular).filter(w=>w.length>3&&!VACIAS.has(w)))
/** Para qué alternativas es cada materia prima: la que la cita. Las propuestas antiguas no citaban: vale si su nombre solo encaja con una. Si no se sabe, null. */
export function paraCuales(materials,alternatives){
  const cites=alternatives.map(a=>new Set([...a.operations,...a.pending||[]].flatMap(o=>o.raw||[]))),names=alternatives.map(a=>palabras(a.name))
  return (materials||[]).map(m=>{
    const by=m.key?cites.flatMap((c,i)=>c.has(m.key)?[i]:[]):[]
    if(by.length)return by
    const title=[...palabras(titular(m.description).title)],own=names.flatMap((w,i)=>title.some(x=>w.has(x)&&names.every((o,j)=>j===i||!o.has(x)))?[i]:[])
    return own.length===1?own:null
  })
}
/** Qué alternativa se copió. Los borradores anteriores no lo apuntaban: se reconoce por los motivos de sus tiempos. -1 si no se sabe. */
export function alternativaDe(ruta,alternatives){
  if(Number.isInteger(ruta?.alternativa)&&alternatives[ruta.alternativa])return ruta.alternativa
  const why=o=>['setup','unit'].map(k=>o.basis?.[k]?.reason).filter(Boolean),mine=new Set((ruta?.operations||[]).flatMap(why))
  const hits=alternatives.map(a=>new Set(a.operations.flatMap(why).filter(x=>mine.has(x))).size),most=Math.max(0,...hits)
  return most&&hits.filter(h=>h===most).length===1?hits.indexOf(most):-1
}
/** Lo que solo sirve para la etiqueta del número de serie. Una placa o un grabado son otra cosa. */
export const esEtiqueta=text=>{const x=llano(titular(text).title);return /\bserie/.test(x)&&/etiquet|identific|consumible/.test(x)&&!/grab|laser|marcad|placa|troquel/.test(x)}
/** Lo que queda por decidir y lo que se aparta, con su motivo. Nada se pierde: lo apartado se puede recuperar. */
export function recomendadas(result,ruta,n,serie){
  const materials=result?.materials||[],alternatives=result?.alternatives||[],to=paraCuales(materials,alternatives),chosen=ruta&&ruta.source==='IA'&&ruta.suggestionId===result?.id?alternativaDe(ruta,alternatives):-1
  const show=[],aside=[],back=x=>n.recuperadas?.includes(x)
  materials.forEach((m,i)=>{
    if(n.materias?.some(x=>x.from===m.description))return
    const item={...m,suggestion:result.id,para:chosen<0&&to[i]?to[i].map(k=>alternatives[k].name||'Alternativa '+(k+1)):[]}
    if(n.descartadas?.includes(m.description))aside.push({...item,why:'La descartaste tú.'})
    else if(back(m.description))show.push(item)
    else if(serie?.serial&&serie.labels!=='NO'&&esEtiqueta(m.description)&&!ruta?.operations?.some(o=>o.fisica&&(!m.key||o.raw?.includes(m.key))))aside.push({...item,why:'KiwiKERP ya imprime la etiqueta del número de serie.'})
    else if(chosen>=0&&to[i]&&!to[i].includes(chosen))aside.push({...item,why:'Es para la alternativa «'+(alternatives[to[i][0]].name||to[i][0]+1)+'», que no has elegido.'})
    else show.push(item)
  })
  return {show,aside}
}
export const medida=unit=>String(unit||'').replace(/\s*(\bpor\b|\/).*$/i,'').trim()
/** El artículo de KiwiKERP que se reutiliza, si ya trae su trazabilidad: lo que dice su ficha no se vuelve a pedir. Un parecido sin confirmar no cuenta. */
export const deFicha=(a,m)=>m?.item?.tracking&&(a.action==='Reutilizar'||a.action==='Pendiente'&&m.bucket==='Código exacto')?m.item:null
export const SIN_EXIGENCIAS='No aplica'
/** Los certificados que una pieza nueva hereda de su clase técnica, como los resuelve Calidad: manda la clase más cercana y solo cuentan los de comprar o los de fabricar. */
export function heredados(a,shop){
  const {classes,requirements}=shop?.certificates||{},path=classes?.find(c=>c.id===a.alta?.classId)?.name
  if(!path)return []
  const near=new Map()
  for(const r of requirements)if((path===r.className||path.startsWith(r.className+' / '))&&!(near.get(r.typeId)?.className.length>=r.className.length))near.set(r.typeId,r)
  return [...near.values()].filter(r=>!r.excluded&&r.typeActive&&(a.mode==='MAKE'?r.onManufacture:a.mode==='SUBCONTRACT'?r.onPurchase||r.onManufacture:r.onPurchase))
}
/** Está decidido qué se exige: nada, un certificado, lo que ya pide su clase o los controles de su ruta. */
export const exigido=(a,shop)=>a.quality===SIN_EXIGENCIAS||!!a.certificados?.length||!!heredados(a,shop).length||!!a.ruta?.operations.some(o=>o.controls.length)
/**
 * Lo que le falta a la ficha de una pieza: qué es, cómo se resuelve y, si la ruta tiene fallos, cuáles. De la ruta se dice solo el paso siguiente.
 * Aprobarla no la da por buena para siempre: se vuelve a mirar. `later` es lo que no impide crear el borrador, pero sí fabricar.
 * draft: se puede crear. complete: además, se podría fabricar.
 */
export function avance(a,session,shop,matches){
  if(a.mode==='UNKNOWN')return {missing:[{text:'decidir el suministro',help:'Di si se fabrica, se compra o se encarga.'}],started:false,draft:false,complete:false}
  if(a.mode==='PHANTOM')return {missing:[],started:true,draft:true,complete:true}
  const r=a.ruta,own=deFicha(a,matches?.get(a.id)),missing=[],has=k=>a[k]!==''&&a[k]!=null
  // Un fabricado que ya tiene su ruta no necesita otra.
  const parts=a.mode==='MAKE'?componentes(session,a,matches):[]
  if(sinConsumo(a,parts,suyo(a,matches?.get(a.id))))missing.push({key:'raw',text:'materia prima',help:'No tiene componentes ni materia prima. Añádela en Materiales, o explica allí por qué no gasta nada.'})
  if(a.mode==='MAKE'&&!(own?.process&&!r)&&!r?.applied){
    const check=r?.operations.length?revisar(r,shop,parts):null
    if(check)check.warn=check.warn.filter(w=>!w.endsWith('Hará falta para fabricar.'))
    if(r?.approved){if(!check||check.stop.length)missing.push({key:'route',text:'corregir la ruta',help:'Está aprobada, pero hay que volver a editarla:',list:check?.stop})}
    else missing.push(!check?{key:'route',text:'definir la ruta',help:'No tiene ninguna operación. Ponlas a mano o pide una propuesta.'}
      :check.stop.length?{key:'route',text:'terminar la ruta',help:'Antes de aprobarla hay que arreglar:',list:check.stop}
      :{key:'route',text:'aprobar la ruta',help:check.warn.length?'Está completa. Repasa estos avisos y apruébala:':'Está completa. Falta que Ingeniería la apruebe.',list:check.warn})
    const places=(r?.operations||[]).map(o=>({op:o.key,at:posicion(r,o.key),name:faseDe(o,shop),why:faltaCentro(o,shop)})).filter(x=>x.why)
    if(places.length)missing.push({key:'center',text:'centro de trabajo',later:true,ops:places.map(x=>({op:x.op,text:x.at+' '+(x.name||'Sin fase')+': '+x.why})),help:'El borrador se puede crear así, pero no se podrá fabricar:'})
  }
  if(pideNaturaleza(a)&&!a.naturaleza)missing.push({key:'data',text:'naturaleza',help:'Di si es un conjunto montado, un componente o un producto final.'})
  if(!own&&!has('tracking'))missing.push({key:'data',text:'trazabilidad',help:'Elige por número de serie, por lote o que no aplica.'})
  if(!own&&!exigido(a,shop))missing.push({key:'data',text:'qué se exige a la pieza',help:(has('quality')?'«'+a.quality+'» es solo una nota. ':'')+(a.mode==='MAKE'?'Elige un certificado o un control de los de Calidad, o marca «Sin certificado».':'Elige un certificado de los de Calidad, o marca «No se exige nada».')})
  return {missing,started:!!own||!!r?.operations.length||['tracking','quality'].some(has)||!!a.certificados?.length,draft:missing.every(x=>x.later),complete:!missing.length}
}
/** Lo que viaja al Back. */
export const envio=(ruta,valid)=>({code:ruta.code.trim(),description:ruta.description.trim(),source:ruta.source,suggestionId:ruta.suggestionId,operations:ruta.operations.map(o=>({
  sequence:posicion(ruta,o.key),phaseId:o.newPhase?null:o.phaseId,newPhase:o.newPhase&&{code:o.newPhase.code,description:o.newPhase.description,category:o.newPhase.category},centerId:o.centerId,machineId:o.machineId,setup:num(o.setup),unit:num(o.unit),wait:num(o.wait),waitMandatory:!!o.waitMandatory,
  title:o.titulo?.trim()||null,subcontract:num(o.subcontract),operators:o.operators||1,after:o.after.map(k=>posicion(ruta,k)),quality:!!o.quality||!!o.controls.length,instructions:o.instructions||null,
  controls:o.controls.map(c=>({controlId:c.controlId??null,name:c.name,criterion:c.criterion||null})),materials:o.materials.filter(m=>valid.has(m)),delivered:(o.delivered||[]).filter(m=>valid.has(m)&&gastaEn(ruta,m)&&gastaEn(ruta,m)!==o.key)}))})
/** Identidad de una materia prima en la propuesta: la misma en todas las piezas que la gastan. */
export const idMateria=m=>m.productId?'mat:p'+m.productId:m.alta?'mat:a'+m.alta:'mat:n'+codigo(m.code,80)
/** La ficha propuesta en el expediente para esa materia prima, si es nueva. Se comparte entre piezas: cambiarla la cambia en todas. */
export const propuestaDe=(s,m)=>m.productId||!m.alta?null:(s.altas||[]).find(a=>a.id===m.alta)||null
/** Con el código, la descripción y la unidad que tiene ahora su propuesta. */
export function alDia(s,m){const a=propuestaDe(s,m);return a?{...m,code:a.code,description:a.description,unit:a.unit}:m}
/** Las piezas del expediente que gastan esa propuesta. */
export const quienGasta=(s,id)=>[...s.nodes.values()].filter(n=>(n.materias||[]).some(m=>!m.productId&&m.alta===id))
const igual=t=>String(t||'').trim().toUpperCase().replace(/\s+/g,' ')
/** ¿Ya está propuesto en este expediente con ese código o esa descripción? `except`: la propuesta que se está cambiando. */
export function repetida(s,form,except){
  const same=x=>igual(x.code)===igual(form.code)||igual(x.description)===igual(form.description)
  const other=(s.altas||[]).find(a=>a.id!==except&&same(a))
  if(other)return {alta:other,text:'Ya está propuesto en este expediente como '+other.code+'. Elígelo en vez de crear otro.'}
  const piece=[...s.nodes.values()].find(n=>n.action==='Proponer alta'&&same(n))
  return piece?{text:'Ese código o esa descripción ya los lleva '+(piece.code||piece.name)+', otra pieza de este diseño.'}:null
}
/** Una materia prima nueva pasa a ser un artículo de KiwiKERP: se cambia en todas las piezas y en sus operaciones. */
export function enlazar(s,id,product){
  for(const n of s.nodes.values())for(const m of n.materias||[])if(idMateria(m)===id){
    Object.assign(m,alDia(s,m),{productId:product.id,...(product.code?{code:product.code}:{}),...(product.description?{description:product.description}:{}),...(product.unit?{unit:product.unit}:{}),alta:null})
    for(const o of n.ruta?.operations||[])for(const k of ['materials','delivered'])o[k]=[...new Set((o[k]||[]).map(x=>x===id?idMateria(m):x))]
  }
  s.altas=(s.altas||[]).filter(a=>'mat:a'+a.id!==id)
}
/** Las naturalezas del maestro que se pueden elegir en lo que se fabrica. El fantasma ya se decide en el suministro. */
export const NATURALEZAS=[{value:'ASSEMBLY',label:'Conjunto fabricado o montado',help:'Se monta con otras piezas y puede tener su propia orden.'},{value:'MATERIAL',label:'Componente o materia prima',help:'Una pieza que consume otro producto o conjunto.'},{value:'PHYSICAL',label:'Producto físico',help:'Producto final, que se vende o se entrega.'}]
/** Solo lo fabricado o subcontratado la distingue: en KiwiKERP un comprado es siempre «Producto físico». */
export const pideNaturaleza=n=>n.action==='Proponer alta'&&['MAKE','SUBCONTRACT'].includes(n.mode)
/** Lo que parece por su sitio en el diseño. Es una sugerencia: la elige Ingeniería. */
export const naturalezaSugerida=(s,n)=>s.cad.filas.some(f=>f.p===n.id&&s.nodes.get(f.c)?.action!=='Excluir')?'ASSEMBLY':n.id===s.root?'PHYSICAL':'MATERIAL'
/** Los componentes directos de una pieza: los del diseño y la materia prima añadida. */
export function componentes(s,n,matches){
  const seen=new Set(),out=[]
  for(const f of s.cad.filas)if(f.p===n.id&&!seen.has(f.c)){
    seen.add(f.c)
    const c=s.nodes.get(f.c)
    if(c.action!=='Excluir')out.push({id:f.c,code:matches?.get(f.c)?.item?.code||c.code||c.name,description:matches?.get(f.c)?.item?.description||c.description,quantity:s.edits[n.id+':'+f.c]??f.q,mode:c.mode})
  }
  for(const old of n.materias||[]){
    const m=alDia(s,old)
    out.push({id:idMateria(m),code:m.code,description:m.description,quantity:num(m.quantity),unit:m.unit,mode:'BUY',raw:true,from:m.from})
  }
  return out
}
/**
 * Qué se ahorraría al año con otra máquina. Todo sale de datos que se ven y se pueden cambiar; si falta alguno, no hay cifra.
 * @param now y next: { setup, unit, rate } en minutos y €/h. @param years en cuántos se reparte la inversión.
 */
export function ahorro({now,next,annual,lot,investment,years=5}){
  const ok=[now.unit,now.rate,next.unit,next.rate,annual,lot].every(v=>num(v)!==null)&&annual>0&&lot>0
  if(!ok)return null
  const lots=Math.ceil(annual/lot),hours=x=>(lots*(num(x.setup)||0)+annual*num(x.unit))/60
  const before=hours(now)*num(now.rate),after=hours(next)*num(next.rate),operating=before-after,money=num(investment)
  return {lots,hoursBefore:hours(now),hoursAfter:hours(next),before,after,operating,perYear:money===null?null:operating-money/Math.max(1,years),payback:money===null||operating<=0?null:money/operating}
}
