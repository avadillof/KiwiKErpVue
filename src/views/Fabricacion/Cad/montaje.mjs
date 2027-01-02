import {Matrix4,Vector3} from 'three'
import {leerSTEP} from './arbol.mjs'
import {firmar} from './formas.mjs'

// El fichero contiene posiciones locales de cada uso, no una traslación por artículo.
// Solo interpretamos representaciones rígidas cuya dirección se puede demostrar.
export function estructura(raw){
  const tree=leerSTEP(raw,'')
  const entities=new Map(), links=new Map()
  const refs=v=>[...(v||'').replace(/'[^']*'/g,'').matchAll(/#(\d+)/g)].map(m=>m[1])
  for(const [,id,entity] of raw.matchAll(/#(\d+)\s*=\s*([^;]+);/g)){
    if(/^(?:CONTEXT_DEPENDENT_SHAPE_REPRESENTATION|ITEM_DEFINED_TRANSFORMATION|AXIS2_PLACEMENT_3D|CARTESIAN_POINT|DIRECTION|VERTEX_POINT|[(]\s*REPRESENTATION_RELATIONSHIP|SHAPE_REPRESENTATION_RELATIONSHIP|ADVANCED_BREP_SHAPE_REPRESENTATION|MANIFOLD_SOLID_BREP|CLOSED_SHELL|ADVANCED_FACE|FACE_(?:OUTER_)?BOUND|EDGE_LOOP|ORIENTED_EDGE|EDGE_CURVE)\s*[(]/.test(entity)){
      entities.set(id,entity)
      if(entity.startsWith('SHAPE_REPRESENTATION_RELATIONSHIP')){
        const [p,c]=refs(entity)
        links.set(p,c)
      }
    }
  }
  transformar(tree,entities,refs)
  return firmar(raw,anclas(tree,entities,links,refs))
}
export function situar(raw,tree){
  const entities=new Map()
  const refs=v=>[...(v||'').replace(/'[^']*'/g,'').matchAll(/#(\d+)/g)].map(m=>m[1])
  for(const [,id,entity] of raw.matchAll(/#(\d+)\s*=\s*([^;]+);/g)){
    if(/^(?:CONTEXT_DEPENDENT_SHAPE_REPRESENTATION|ITEM_DEFINED_TRANSFORMATION|AXIS2_PLACEMENT_3D|CARTESIAN_POINT|DIRECTION|[(]\s*REPRESENTATION_RELATIONSHIP)\s*[(]/.test(entity)) entities.set(id,entity)
  }
  transformar(tree,entities,refs)
}
// La posición y las anclas geométricas deben interpretar las mismas coordenadas.
function vector(entities,id){
  const nums=entities.get(id)?.match(/,\s*\(([^()]+)\)\s*\)/)?.[1].split(',').map(Number)
  if(nums?.length!==3 || !nums.every(Number.isFinite)) throw Error('Ejes sin resolver')
  return new Vector3(...nums)
}
function transformar(tree,entities,refs){
  function frame(id){
    const [p,z,x]=refs(entities.get(id)).map(k=>vector(entities,k))
    const y=new Vector3().crossVectors(z,x).normalize()
    if(y.lengthSq()<.9) throw Error('Ejes degenerados')
    return new Matrix4().makeBasis(new Vector3().crossVectors(y,z).normalize(),y,z.normalize()).setPosition(p)
  }
  for(const l of tree.enlaces){
    const rel=entities.get(refs(entities.get(l.contexto))[0])
    const [first,second]=refs(rel)
    const item=rel?.match(/REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION\s*\(\s*#(\d+)/)?.[1]
    const [a,b]=refs(entities.get(item))
    const p=tree.nodos[l.p].representacion,c=tree.nodos[l.c].representacion
    try{
      if(p===first && c===second) l.matrix=frame(a).multiply(frame(b).invert()).toArray()
      else if(c===first && p===second) l.matrix=frame(b).multiply(frame(a).invert()).toArray()
    }catch{ /* Conservar la relación; la geometría OCCT se mantiene en coordenadas del montaje. */ }
  }
}
function anclas(tree,entities,links,refs){
  // Anclas geométricas para distinguir repeticiones sin confiar en el orden de las mallas.
  const visited=new Set()
  for(const n of Object.values(tree.nodos)){
    const samples=[]
    visited.clear()
    function scan(id){
      if(visited.has(id)||samples.length>=18||visited.size>50000)return
      visited.add(id)
      const v=entities.get(id)
      if(!v)return
      if(v.startsWith('VERTEX_POINT')){
        try{samples.push(vector(entities,refs(v)[0]).toArray())}catch{}
      }else if(!/^(DIRECTION|CARTESIAN_POINT|AXIS2_PLACEMENT_3D)/.test(v)){
        for(const k of refs(v)) scan(k)
      }
    }
    scan(links.get(n.representacion)||n.representacion)
    n.samples=samples
  }
  return tree
}

export function conectar(cad,meshes,root) {
  const groups=new Map(), nodes=[], partIds=new Map()
  const abs=new Map()
  const edges=new Map(cad.enlaces.map(l=>[l.id,l]))
  const direct=new Map()
  for(const f of cad.filas) {
    if(!direct.has(f.p)) direct.set(f.p,new Map())
    direct.get(f.p).set(f.c,f)
  }
  function walk(id,key,parent,level,edge){
    if(nodes.length>=5000) throw Error('Demasiadas posiciones para el visor')
    const matrix=edge?.matrix
    const base=parent?abs.get(parent.key):new Matrix4()
    const world=!edge?base:base&&matrix?base.clone().multiply(new Matrix4().fromArray(matrix)):null
    const item={key,id,name:cad.nodos[id].nombre,parent:parent?.key,level,source:edge?.id,uses:[],matrix}
    nodes.push(item)
    abs.set(key,world)
    if(parent) parent.uses.push(key)
    for(const f of direct.get(id)?.values()||[]){
      for(const k of f.ids) walk(f.c,key+'/'+k,item,level+1,edges.get(k))
    }
    if(!item.uses.length){
      const label=item.name
      if(!groups.has(label)) groups.set(label,[])
      groups.get(label).push(item)
    }
  }
  walk(cad.raiz,'root',null,0)
  const owners=new Map()
  function visit(o){
    for(const i of o.meshes||[])owners.set(i,o.name)
    o.children?.forEach(visit)
  }
  visit(root)
  const unmatched=[]
  for(const [i,m] of meshes.entries()){
    // OCCT puede intercalar mallas vacías. Nunca usar el índice compacto
    // de transferencia para identificar una malla del fichero.
    const original=m.index??i
    const name=m.name||owners.get(original)||''
    const possible=groups.get(name)||[]
    if(!m.positions.length){unmatched.push({i:original,name,why:'Sin caras'});continue}
    const coords=m.positions
    const signatures=new Set()
    const key=(a,b,c)=>[a,b,c].map(x=>Math.round(x*100)).join(',')
    if(possible.length!==1){
      for(let j=0;j<coords.length;j+=3)signatures.add(key(coords[j],coords[j+1],coords[j+2]))
    }
    function fits(item){
      const mat=abs.get(item.key)
      const samples=cad.nodos[item.id].samples
      if(!mat||!samples?.length||(!possible.length&&samples.length<3))return false
      return samples.every(p=>signatures.has(key(...new Vector3(...p).applyMatrix4(mat).toArray())))
    }
    let candidates=possible
    let proof='Nombre único de la definición'
    if(possible.length!==1){
      candidates=(possible.length?possible:nodes.filter(n=>!n.uses.length)).filter(fits)
      proof='Vértices STEP y posición de montaje'
    }
    if(candidates.length===1){
      const row=candidates[0]
      partIds.set(original,{key:row.key,proof})
    }else unmatched.push({i:original,name,why:possible.length?'Ocurrencia ambigua':'Referencia sin confirmar'})
  }
  return {nodes,partIds,unmatched}
}
