import { arbol, leerSTEP } from './arbol.mjs'

export const modes={MAKE:'Fabricado',BUY:'Comprado',PHANTOM:'Fantasma',SUBCONTRACT:'Subcontratado',UNKNOWN:'Pendiente'}
export const actions=['Pendiente','Reutilizar','Proponer alta','Cambiar configuración','Nueva revisión']
export function prepare(cad,ref){
  const root=cad.raiz
  // Solo sugerir el suministro cuando el montaje identifica al fabricante
  // y hay un único actuador directo. No implica una equivalencia de catálogo.
  const drives=cad.filas.filter(f=>f.nivel===1 && /^(?:AUMA[ _-]+)?SA[(]R[)]-AC[0-9]+_[0-9]+[.][0-9]+-[0-9]+ph$/i.test(f.nombre))
  const purchased=drives.length===1 && /\bAUMA\b/i.test(cad.nodos[root].nombre)?drives[0].c:null
  const nodes=new Map()
  for(const [id,n] of Object.entries(cad.nodos)){
    const group=cad.filas.some(l=>l.p===id)
    const name=id===root?ref:n.nombre
    nodes.set(id,{id,name,group,mode:id===purchased?'BUY':id===root||group?'MAKE':'UNKNOWN',
      action:'Pendiente',code:'',unit:n.unit||'',rev:n.rev||'',material:'',reason:'',tracking:'',quality:'',
      route:'',phase:'',center:'',setup:'',minutes:'',depends:'',prepare:'',consume:'',control:'',
      config:'',nature:'',supply:'',properties:'',link:null,classification:'',ack:false,revision:'',description:name})
  }
  return {cad,ref,root,nodes,docs:[],edits:{},auma:purchased}
}
export function proyecto(s){
  const active=new Set([s.root]), seen=new Set(), lines=[],rows=[],issues=[],codes=new Set()
  const ids=new Map()
  function register(n){
    const i=ids.size+1
    ids.set(n.id,i)
    const code=n.code.trim().toUpperCase()
    const old=s.catalog?.rows.find(a=>a.id===n.link)
    if(!n.action || n.action==='Pendiente') issues.push(n.name+' · conciliación pendiente')
    if(n.mode==='UNKNOWN') issues.push(n.name+' · suministro pendiente')
    if(n.action!=='Pendiente'){
      if(n.mode==='MAKE' && n.group && ['Reutilizar','Cambiar configuración'].includes(n.action)) issues.push(n.name+' · una lista nueva sobre un conjunto existente necesita decisión de revisión')
      if(!code || !/^[A-Z0-9._+ -]{1,50}$/.test(code) || codes.has(code)) issues.push(n.name+' · código duplicado o incorrecto')
      if((n.action==='Proponer alta')===!!old) issues.push(n.name+' · revisar existencia del artículo')
      if(old && n.action==='Reutilizar' && old.supply!==n.supply) issues.push(n.name+' · cambiar configuración requiere otra decisión')
      if(old && !n.ack) issues.push(n.name+' · confirmar diferencias del catálogo')
      if(n.action==='Nueva revisión' && (!n.revision || n.revision===old?.rev)) issues.push(n.name+' · falta otra revisión')
      if(!n.unit || n.unit!=='Unidad') issues.push(n.name+' · verificar unidad sin convertir')
      if(!n.classification || !n.reason) issues.push(n.name+' · falta clasificación o justificación')
      if(old && n.action!=='Cambiar configuración' && (n.unit!==old.unit))
        issues.push(n.name+' · cambio de maestro incompatible')
      codes.add(code)
    }
    return code && /^[A-Z0-9._+ -]{1,50}$/.test(code) && n.action!=='Pendiente'?code:'CAD-'+i
  }
  const root=s.nodes.get(s.root)
  if(root.mode!=='MAKE') issues.push('Revisar el suministro de la raíz')
  rows.push([1,'MAKE',register(root),0,1,'Propuesta'])
  for(const l of s.cad.filas){
    const parent=s.nodes.get(l.p)
    if(!active.has(l.p)||!['MAKE','PHANTOM'].includes(parent.mode)) continue
    const key=l.p+':'+l.c
    const n=s.nodes.get(l.c)
    active.add(l.c)
    if(seen.has(key)) continue
    seen.add(key)
    const q=s.edits[key]??l.q
    if(n.mode==='PHANTOM' && !n.group) issues.push(n.name+' · fantasma sin estructura')
    if(!Number.isSafeInteger(q)||q<=0) issues.push(n.name+' · cantidad inválida')
    const code=ids.has(n.id)?rows[ids.get(n.id)-1][2]:register(n)
    lines.push({parent:l.p,component:l.c,quantity:q,from:l.q,unit:n.unit,ids:l.ids})
    rows.push([ids.get(n.id),n.mode==='UNKNOWN'?'BUY':n.mode,code,ids.get(l.p),q,parent.revision||'Propuesta'])
  }
  return {active,lines,rows,issues,ids}
}

// Las definiciones se deduplican por padre y definición, nunca por descripción.
export function excelTree(rows,ref){
  const nodos=new Map(),edges=[],keys=new Map(),parents=new Set(),children=new Set()
  const id=name=>{
    if(!keys.has(name)) keys.set(name,String(keys.size+1))
    return keys.get(name)
  }
  for(const {data:d,row,issues} of rows){
    if(issues.length || !d.parent || !d.component || !Number.isSafeInteger(Number(d.quantity)) || !d.unit || !d.revision)
      throw Error('Materiales · revisar fila '+row+' (solo unidades enteras en este piloto)')
    const p=id(d.parent), c=id(d.component)
    if(nodos.get(p)?.rev && nodos.get(p).rev!==d.revision) throw Error('Revisiones mezcladas en '+d.parent)
    if(nodos.get(c)?.unit && nodos.get(c).unit!==d.unit) throw Error('Unidades incompatibles')
    if(parents.has(p+':'+c)) throw Error('Componente duplicado en fila '+row)
    parents.add(p+':'+c)
    children.add(c)
    nodos.set(p,{...nodos.get(p),nombre:d.parent,rev:d.revision})
    nodos.set(c,{...nodos.get(c),nombre:d.component,unit:d.unit})
    edges.push({p,c,q:Number(d.quantity),id:String(row)})
  }
  const roots=[...nodos.keys()].filter(k=>!children.has(k))
  if(roots.length!==1 || nodos.get(roots[0]).nombre!==ref) throw Error('Revisa la raíz, la variante o los ciclos de la lista')
  return {...arbol(nodos,edges,roots[0]),nodos:Object.fromEntries(nodos),enlaces:edges}
}
export function readStep(buffer,ref){
  const raw=new TextDecoder('latin1').decode(buffer)
  if(!ref.trim()) throw Error('Indica la referencia de la raíz')
  const result=leerSTEP(raw,ref.trim())
  if(!result.filas.length) throw Error('Sin relaciones de montaje reconocidas')
  return result
}

// El borrador comparte las líneas ya filtradas del árbol industrial. Un grupo
// comprado se cuenta una vez por uso y nunca propaga necesidades a sus hijos.
export function cantidades(plan){
  const needs={}
  const issues=[]
  const children=new Map()
  for(const line of plan.lines){
    if(!children.has(line.parent))children.set(line.parent,[])
    children.get(line.parent).push(line)
  }
  let remaining=20000
  function visit(id,factor,level){
    if(--remaining<0||level>64)throw Error('Estructura excesiva o circular')
    for(const line of children.get(id)||[]){
      const value=factor*line.quantity
      const child=plan.ids.get(line.component)
      if(!Number.isSafeInteger(value)||value<1||!Number.isSafeInteger((needs[child]||0)+value))
        throw Error('Cantidad no válida o fuera de rango')
      if(plan.rows[child-1][1]!=='PHANTOM')needs[child]=(needs[child]||0)+value
      visit(line.component,value,level+1)
    }
  }
  try{
    visit(plan.ids.keys().next().value,1,0)
  }catch(e){
    return {needs:{},issues:[e.message]}
  }
  return {needs,issues}
}
