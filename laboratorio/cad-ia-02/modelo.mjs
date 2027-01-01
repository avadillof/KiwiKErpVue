import { arbol, leerSTEP } from '../cad-ia-01/real-02/arbol.mjs'

export const modes={MAKE:'Fabricado',BUY:'Comprado',PHANTOM:'Fantasma',SUBCONTRACT:'Subcontratado',UNKNOWN:'Pendiente'}
export const actions=['Pendiente','Reutilizar','Proponer alta','Cambiar configuración','Nueva revisión']
export function prepare(cad,ref,demo=false){
  const root=cad.raiz
  const nodes=new Map()
  const auma=demo?cad.filas.find(f=>f.nivel===1 && f.nombre.startsWith('SA(R)'))?.c:null
  const made=demo?cad.filas.find(f=>f.nivel===1 && cad.filas.some(l=>l.p===f.c))?.c:null
  for(const [id,n] of Object.entries(cad.nodos)){
    const group=cad.filas.some(l=>l.p===id)
    const name=id===root?ref:n.nombre
    nodes.set(id,{id,name,group,mode:demo?(id===auma?'BUY':group?'MAKE':'BUY'):id===root?'MAKE':'UNKNOWN',
      action:'Pendiente',code:'',unit:n.unit||'',rev:n.rev||'',material:'',reason:'',tracking:'',quality:'',
      route:'',phase:'',center:'',setup:'',minutes:'',depends:'',prepare:'',consume:'',control:'',
      config:'',nature:'',supply:'',properties:'',link:null,classification:'',ack:false,revision:'',description:name})
  }
  return {cad,ref,root,auma,made,nodes,docs:[],edits:{},demo}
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
    return code && /^[A-Z0-9._+ -]{1,50}$/.test(code) && n.action!=='Pendiente'?code:'LAB-'+i
  }
  const root=s.nodes.get(s.root)
  if(root.mode!=='MAKE') issues.push('Revisar el suministro de la raíz')
  rows.push([1,'MAKE',register(root),0,1,'LAB'])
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
    rows.push([ids.get(n.id),n.mode==='UNKNOWN'?'BUY':n.mode,code,ids.get(l.p),q,parent.revision||'LAB'])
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
