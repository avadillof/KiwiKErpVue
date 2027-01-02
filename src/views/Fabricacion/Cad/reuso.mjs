// Aprovechar lo que Ingeniería ya decidió en otro expediente. Lo igual se hereda; lo que cambia espera una decisión. Sin red ni pantalla: se prueba aparte.
import {referencia} from './articulos.mjs'
import {deSuFicha,foto,reutilizar} from './propuesta.mjs'
import {codigo} from './ruta.mjs'
export const SITUACIONES={igual:{label:'Igual',tone:'success',icon:'pi pi-check'},modificada:{label:'Modificada',tone:'warn',icon:'pi pi-pencil'},dudosa:{label:'Sin comprobar',tone:'warn',icon:'pi pi-question-circle'},nueva:{label:'Nueva',tone:'info',icon:'pi pi-plus'},retirada:{label:'Retirada',tone:'secondary',icon:'pi pi-minus'}}
/** Lo que se puede hacer con una pieza que no es exactamente la de antes. */
export const SALIDAS=[{value:'misma',label:'Sirve la misma',help:'El cambio no afecta. Se reutiliza el artículo, con el motivo.'},{value:'revision',label:'Nueva revisión del artículo',help:'Mismo código. Cambia para todos los productos que lo usan.'},{value:'nuevo',label:'Artículo nuevo para esta variante',help:'Otro código. La pieza anterior no se toca.'}]
const RAIZ='\u0000raiz',mayus=x=>String(x||'').trim().toUpperCase()
const clave=(cad,id)=>id===cad.raiz?RAIZ:mayus(referencia({name:cad.nodos[id].nombre}))
const copia=x=>x==null?x:JSON.parse(JSON.stringify(x))
// ---- Comparar dos diseños
/** Los planos de una pieza, por su nombre de archivo: «QA-PM-CLIP.pdf», «QA-PM-CLIP_Rev B.pdf». */
function planos(s,name){
  const ref=mayus(name)
  return (s.docs||[]).filter(d=>d.type==='pdf'&&d.hash&&(base=>base===ref||base.startsWith(ref)&&/^[ _.-]*(?:REV|V|R)[ _.-]*[\w.]+$/.test(base.slice(ref.length)))(mayus(d.name.split('/').pop()).replace(/\.PDF$/,'')))
}
const lineas=(s,id)=>{
  const out=new Map(),seen=new Set()
  for(const f of s.cad.filas)if(f.p===id&&!seen.has(f.c)){seen.add(f.c);const k=clave(s.cad,f.c);out.set(k,(out.get(k)||0)+f.q)}
  return out
}
const nombre=(s,id)=>id===s.cad.raiz?s.ref:referencia({name:s.cad.nodos[id].nombre})
/** ¿Son los mismos archivos, uno a uno? Entonces no hay nada que comparar. */
export function mismosArchivos(now,old){
  const set=s=>new Set((s.docs||[]).filter(d=>!d.error).map(d=>d.hash).filter(Boolean)),a=set(now),b=set(old)
  return a.size>0&&!!now.stepLink&&now.stepLink===old.stepLink&&[...a].every(h=>b.has(h))
}
/** Cada pieza de los dos diseños, con lo que cambia. `now` y `old`: {ref,revision,cad,docs,stepLink}. */
export function comparar(now,old){
  const same=mismosArchivos(now,old),rows=[],byKey=new Map(),used=new Set()
  for(const id of Object.keys(old.cad.nodos)){const k=clave(old.cad,id);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(id)}
  for(const id of Object.keys(now.cad.nodos)){
    const k=clave(now.cad,id),list=byKey.get(k)||[],a=now.cad.nodos[id]
    // La misma referencia puede venir en varias definiciones: antes la que tiene la misma forma.
    const from=list.find(x=>!used.has(x)&&a.firma&&old.cad.nodos[x].firma===a.firma)??list.find(x=>!used.has(x))
    const row={id,from:from??null,name:nombre(now,id),status:'igual',changes:[]}
    rows.push(row)
    if(from===undefined){row.status='nueva';continue}
    used.add(from)
    if(same)continue
    const b=old.cad.nodos[from],mine=lineas(now,id),theirs=lineas(old,from)
    if(k===RAIZ&&mayus(now.ref)!==mayus(old.ref))row.changes.push('Otra referencia: antes '+old.ref)
    if(k===RAIZ&&now.revision&&old.revision&&now.revision!==old.revision)row.changes.push('Otra revisión: '+old.revision+' → '+now.revision)
    if(a.rev&&b.rev&&a.rev!==b.rev)row.changes.push('Otra revisión: '+b.rev+' → '+a.rev)
    if(mine.size||theirs.size){
      const gone=[...theirs.keys()].filter(x=>!mine.has(x)),came=[...mine.keys()].filter(x=>!theirs.has(x)),other=[...mine].filter(([x,q])=>theirs.has(x)&&theirs.get(x)!==q)
      if(came.length)row.changes.push('Lleva '+came.join(', '))
      if(gone.length)row.changes.push('Ya no lleva '+gone.join(', '))
      for(const [x,q] of other)row.changes.push(x+': '+theirs.get(x)+' → '+q)
      row.lines=!!(came.length||gone.length||other.length)
    }else if(a.firma&&b.firma){if(a.firma!==b.firma)row.changes.push('Cambia su geometría')}
    else if(now.stepLink!==old.stepLink||!now.stepLink)row.unsure='No se ha podido comparar su geometría'
    const p=planos(now,row.name),q=planos(old,nombre(old,from))
    if(p.length&&q.length&&(p.length!==q.length||p.some(d=>!q.some(e=>e.hash===d.hash))))row.changes.push('Su plano es otro archivo: puede cambiar medidas, material o tolerancias')
    row.status=row.changes.length?'modificada':row.unsure?'dudosa':'igual'
  }
  // Si cambia una pieza, el conjunto que la lleva ya no es el mismo, aunque lleve las mismas referencias.
  const by=new Map(rows.map(r=>[r.id,r])),parents=[...new Set(now.cad.filas.map(f=>f.p))]
  for(let moved=true;moved;){
    moved=false
    for(const p of parents){
      const row=by.get(p),touched=[...new Set(now.cad.filas.filter(f=>f.p===p&&['modificada','dudosa'].includes(by.get(f.c).status)).map(f=>by.get(f.c).name))]
      if(row.from===null||!touched.length||row.touched)continue
      row.touched=touched;row.only=!row.changes.length&&!row.unsure;row.changes.push('Lleva piezas con cambios: '+touched.join(', '));row.status='modificada';moved=true
    }
  }
  for(const id of Object.keys(old.cad.nodos))if(!used.has(id))rows.push({id:null,from:id,name:nombre(old,id),status:'retirada',changes:[]})
  return {same:rows.every(r=>r.status==='igual'),files:same,rows}
}
export const recuento=rows=>Object.fromEntries(Object.keys(SITUACIONES).map(k=>[k,rows.filter(r=>r.status===k).length]))
// ---- Lo que dice KiwiKERP de un artículo
const exacto=m=>m?.bucket==='Código exacto'&&m.item?.active===true&&!/duplicado/i.test(m.why||'')
/** En un expediente recién creado, lo que ya se sabe de cada artículo que existe. No lo da por validado: eso sigue siendo de Ingeniería. */
export function precargar(s,matches){
  let done=0
  for(const n of s.nodes.values()){
    const m=matches.get(n.id)
    if(n.precargado||n.action!=='Pendiente'||!exacto(m))continue
    n.precargado=true
    const mode=deSuFicha(m.item)
    if(mode&&(n.mode==='UNKNOWN'||n.group&&n.mode==='MAKE'&&n.id!==s.root)&&!(mode==='PHANTOM'&&!n.group)){n.mode=mode;done++}
  }
  return done
}
const DATOS=[['supply','el suministro'],['classification','la clase'],['unit','la unidad'],['tracking','la trazabilidad'],['nature','la naturaleza'],['process','la ruta']]
/** Lo que ha cambiado en KiwiKERP desde entonces. Publicar un borrador no es un cambio; otra revisión, sí. */
export function deriva(then,item){
  if(!item)return ['El artículo ya no está en KiwiKERP.']
  if(item.active!==true)return ['El artículo está inactivo.']
  if(!then)return []
  const now=foto(item),out=DATOS.filter(([k])=>then[k]&&then[k]!==now[k]).map(([k,t])=>'Ha cambiado '+t+': '+(then[k])+' → '+(now[k]||'nada'))
  const added=now.boms.filter(x=>!(then.boms||[]).includes(x))
  if(then.boms&&added.length)out.push('Tiene otra revisión de la lista de materiales: '+added.join(', '))
  return out
}
// ---- Heredar
const CAMPOS=['mode','action','code','link','reason','ack','tracking','etiquetas','quality','control','naturaleza','certificados','description','classification','alta','list','listRevision','sinMaterial','lote','anual','aleacion','descartadas','recuperadas','materias','ruta','foto']
/** La ruta de antes con las piezas de ahora. `pieces`: identidad anterior → actual. Lo que ya no está deja de gastarse. */
function trasladar(ruta,pieces){
  const r=copia(ruta),lost=new Set()
  for(const o of r.operations||[])for(const k of ['materials','delivered'])o[k]=(o[k]||[]).flatMap(x=>x.startsWith('mat:')?[x]:pieces.has(x)?[pieces.get(x)]:(lost.add(x),[]))
  return {ruta:r,lost:lost.size}
}
const piezas=rows=>new Map(rows.filter(r=>r.id&&r.from).map(r=>[r.from,r.id]))
/** De un artículo que nació en aquel expediente se sabe lo que se decidió, aunque no se guardara cómo quedó su ficha. */
const creado=b=>b.ruta?.applied||b.alta?.classId?{classification:b.classification||'',tracking:b.tracking||''}:null
/** Una pieza igual se queda como estaba. Lo que ya existe en KiwiKERP se usa: no se vuelve a proponer ni lista ni ruta. */
function igualar(s,r,b,cat,pieces,approved){
  const n=s.nodes.get(r.id),now=b.link&&cat.rows.find(x=>x.id===b.link)
  for(const k of CAMPOS)if(b[k]!==undefined)n[k]=copia(b[k])
  n.precargado=true
  delete n.variante
  if(b.action==='Reutilizar'){
    r.drift=deriva(b.foto||creado(b),now)
    // Se vuelve a pedir el visto bueno solo de lo que ha cambiado, o de lo que nunca se aprobó.
    if(r.drift.length||!approved)n.ack=false
    if(!now||now.active!==true)Object.assign(n,{action:'Pendiente',link:null})
  }
  if(now?.process)n.ruta=null
  else if(n.ruta){
    const t=trasladar(n.ruta,pieces)
    n.ruta={...t.ruta,approved:!!t.ruta.approved&&!t.ruta.applied&&!t.lost&&approved,applied:null}
  }
}
/**
 * Lleva a `s` lo decidido en `old` para las piezas iguales. Las que cambian quedan pendientes, con lo que tenían guardado para poder decidir otro día.
 * @param base {id,reference,approved} de qué expediente sale
 */
export function heredar(s,old,rows,cat,base){
  const pieces=piezas(rows),exact=rows.every(r=>r.status==='igual')
  s.tipo??=copia(old.tipo)
  if(exact)for(const k of ['config','revision','fixedConfig','fixedRev'])if(!s[k]&&old[k])s[k]=old[k]
  const kept=(old.altas||[]).filter(a=>!(s.altas||[]).some(x=>x.id===a.id)).map(copia)
  for(const r of rows){
    if(!r.id||!r.from)continue
    const n=s.nodes.get(r.id),b=old.nodes.get(r.from)
    if(!b||n.action!=='Pendiente')continue
    Object.assign(r,{code:b.code||'',link:b.link||null})
    if(r.status==='igual'){igualar(s,r,b,cat,pieces,base.approved);continue}
    r.before=copia(Object.fromEntries(CAMPOS.map(k=>[k,b[k]])))
    n.variante={status:r.status}
    n.precargado=true
    if(n.mode==='UNKNOWN')n.mode=b.mode
  }
  s.base={...base,rows,altas:kept}
  usadas(s)
  return s
}
/** Las materias primas nuevas que de verdad se usan. */
function usadas(s){
  const used=new Set([...s.nodes.values()].flatMap(n=>(n.materias||[]).filter(m=>!m.productId).map(m=>m.alta).filter(Boolean))),has=new Set((s.altas||[]).map(a=>a.id))
  s.altas=[...(s.altas||[]),...(s.base?.altas||[]).filter(a=>used.has(a.id)&&!has.has(a.id)).map(copia)]
}
const abierta=r=>!!r.before&&!r.decision
/** Un conjunto que solo cambia porque cambia lo que lleva espera a que se decida eso. */
const espera=(r,rows)=>r.touched?rows.filter(x=>r.touched.includes(x.name)&&x!==r&&abierta(x)):[]
/** Lo que Ingeniería tiene todavía que decidir de la comparación, y lo que aún no puede. */
export const porDecidir=s=>(s.base?.rows||[]).filter(r=>abierta(r)&&!['Excluir','Proponer alta'].includes(s.nodes.get(r.id)?.action))
export const esperando=(s,r)=>espera(r,s.base?.rows||[])
/** Por qué una pieza que ha cambiado no se puede dar por buena todavía. */
export const sinDecidir=(s,n)=>n.variante&&!n.variante.decision&&!['Excluir','Proponer alta'].includes(n.action)?[{field:'variante',text:(n.variante.status==='dudosa'?'No se ha podido comprobar que sea igual que en '+(s.base?.reference||'el diseño anterior'):'Ha cambiado respecto a '+(s.base?.reference||'el diseño anterior'))+'. Di en «Comparar con el anterior» si sirve la misma, si es otra revisión o si es un artículo nuevo.'}]:[]
/**
 * La decisión sobre una pieza que cambia. Un artículo que usan otros productos nunca cambia sin pasar por aquí.
 * @param more {reason, options} motivo y catálogos, para dar de alta la nueva con los datos de la anterior
 */
export function decidir(s,r,decision,cat,more={}){
  const n=s.nodes.get(r.id),b=r.before,pieces=piezas(s.base.rows),item=b.link?cat.rows.find(x=>x.id===b.link):null,why=more.reason?.trim()||''
  if(decision==='misma'&&!why)throw Error('Di por qué sirve la misma pieza.')
  if(decision!=='nuevo'&&!item)throw Error('La pieza anterior no tiene artículo en KiwiKERP. Propón uno nuevo.')
  if(decision!=='nuevo'&&item.active!==true)throw Error('El artículo '+item.code+' está inactivo. Propón uno nuevo.')
  const changes=r.changes.join('. ')||r.unsure||''
  // Si se cambia de idea, los conjuntos que se habían dado por iguales vuelven a esperar.
  for(let list=[r];list.length;)list=s.base.rows.filter(x=>x.auto&&list.some(y=>x.touched.includes(y.name))).map(x=>{
    Object.assign(x,{decision:undefined,auto:undefined})
    Object.assign(s.nodes.get(x.id),{action:'Pendiente',link:null,ack:false,ruta:null,variante:{status:x.status}})
    return x
  })
  Object.assign(n,{mode:b.mode,action:'Pendiente',link:null,code:'',reason:'',ack:false,ruta:null,materias:[],list:null,listRevision:'',sinMaterial:null})
  if(decision==='nuevo'){
    const o=more.options||{},by=(list,label)=>label?(o[list]||[]).find(x=>x.label===label)?.id??null:null,was=item?.code||b.code,own=n.id===s.root&&mayus(s.ref)!==mayus(was)
    Object.assign(n,{action:'Proponer alta',
      // El código lo pone Ingeniería, salvo que el propio diseño ya traiga otro.
      code:own?s.ref:item?'':b.code||'',// KiwiKERP no admite dos artículos con la misma descripción.
      description:item?(item.description+', variante '+s.ref).slice(0,255):b.description,reason:why||'Variante de '+(was||r.name)+': '+changes,
      tracking:item?.tracking||b.tracking,etiquetas:b.etiquetas,naturaleza:['ASSEMBLY','MATERIAL','PHYSICAL'].includes(item?.nature)?item.nature:b.naturaleza||'',classification:item?.classification||b.classification||'',
      alta:{classId:b.alta?.classId??by('technicalClasses',item?.classification),uomId:b.alta?.uomId??by('units',item?.unit),values:copia(b.alta?.values)||{}},
      quality:b.quality||'',control:b.control||'',certificados:copia(b.certificados)||[],sinMaterial:b.sinMaterial??null,materias:copia(b.materias)||[]})
  }else{
    reutilizar(n,item,why||'Otra revisión: '+changes,true)
    n.foto=foto(item)
    // Otra revisión puede gastar otra cosa. Con la misma, vale la lista que ya tiene.
    if(decision==='revision')Object.assign(n,{materias:copia(b.materias)||[],sinMaterial:b.sinMaterial??null,...(r.lines&&item.bom?.length?{list:'NEW'}:{})})
    else if(item.bom?.some(x=>x.status!=='OBSOLETE'))n.list='KEEP'
  }
  // El proceso anterior es el punto de partida, nunca el definitivo: se repasa y se aprueba de nuevo.
  if(decision!=='misma'&&n.mode==='MAKE'&&b.ruta?.operations?.length){
    const t=trasladar(b.ruta,pieces)
    n.ruta={...t.ruta,code:codigo('RUT-'+(n.code||r.name)+(decision==='revision'?'-'+(s.revision||'NUEVA'):'-NUEVA'.slice(0,n.code?0:6)),50),approved:false,applied:null}
  }
  n.variante={status:r.status,decision}
  Object.assign(r,{decision,reason:n.reason})
  usadas(s)
  return propagar(s,cat)
}
/** Los conjuntos que solo cambiaban por lo que llevan: si al final llevan los mismos artículos, siguen siendo los mismos. */
function propagar(s,cat){
  const done=[]
  for(let moved=true;moved;){
    moved=false
    for(const r of s.base.rows){
      if(!abierta(r)||!r.only||espera(r,s.base.rows).length)continue
      if(s.base.rows.some(x=>r.touched.includes(x.name)&&x.decision==='nuevo'))continue
      igualar(s,r,r.before,cat,piezas(s.base.rows),s.base.approved)
      Object.assign(r,{decision:'misma',auto:true})
      done.push(r.name);moved=true
    }
  }
  return done
}
