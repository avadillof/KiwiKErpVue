// Compartido con la previsualización local en el navegador.
function assert(ok, message = 'Estructura STEP incompleta o incompatible') {
  if (!ok) throw new Error(message)
}
assert.equal = (left, right, message) => assert(left === right, message)

// Una línea agrupa solo identidades iguales dentro del mismo padre.
export function arbol(nodos, enlaces, raiz) {
  const hijos = new Map(), usados = new Set(), totales = new Map()
  for (const {p,c,q,id} of enlaces) {
    assert(nodos.has(p) && nodos.has(c) && Number.isSafeInteger(q) && q>0, 'Relación incompleta o cantidad no admitida')
    if (!hijos.has(p)) hijos.set(p,new Map())
    const grupo = hijos.get(p)
    const linea = grupo.get(c) ?? {p,c,q:0,ids:[]}
    linea.q += q
    linea.ids.push(id)
    grupo.set(c,linea)
  }
  const filas = []
  function visitar(p, ruta, factor, posicion) {
    assert(ruta.length <= 64 && filas.length <= 20000, 'Estructura fuera de los límites del laboratorio')
    assert(!ruta.includes(p),'Ciclo en '+p)
    usados.add(p)
    let i=0
    for (const l of hijos.get(p)?.values() ?? []) {
      const total=factor*l.q
      assert(Number.isSafeInteger(total))
      const pos=posicion ? posicion+'.'+(++i) : String(++i)
      filas.push({...l,pos,nivel:ruta.length+1,padre:nodos.get(p).nombre,nombre:nodos.get(l.c).nombre,
        total,tipo:hijos.has(l.c)?'Con hijos':'Terminal',ruta:[...ruta,p,l.c]})
      totales.set(l.c,(totales.get(l.c)??0)+total)
      visitar(l.c,[...ruta,p],total,pos)
    }
  }
  visitar(raiz,[],1,'')
  assert.equal(usados.size,nodos.size,'Hay nodos desconectados')
  const resumen=[...totales].map(([id,total])=>({id,nombre:nodos.get(id).nombre,total,grupo:hijos.has(id)}))
  return {raiz,filas,resumen,terminales:resumen.filter(a=>!a.grupo).reduce((n,a)=>n+a.total,0)}
}

const decodificar = v=>v.replaceAll("''","'").replace(/\\X2\\([0-9a-f]+)\\X0\\/gi,(_,hex)=>{
  assert.equal(hex.length%4,0)
  return String.fromCharCode(...hex.match(/..../g).map(h=>parseInt(h,16)))
})
// Las dos formas válidas de decir de qué producto es una definición: la segunda la escriben OpenCascade y otros exportadores.
const FORMACION=new Set(['PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE','PRODUCT_DEFINITION_FORMATION'])
export function leerSTEP(s,ref) {
  assert(s.startsWith('ISO-10303-21;') && s.trimEnd().endsWith('END-ISO-10303-21;'))
  const productos=new Map(), formaciones=new Map(), defs=new Map(), categorias=new Map()
  const enlaces=[], formas=new Map(), contextos=new Map(), representaciones=new Map(), tipos={}
  for(const [,id,t,b] of s.matchAll(/#(\d+)\s*=\s*([A-Z0-9_]+)\s*\(((?:'[^']*'|[^';])*)\)\s*;/g)){
    tipos[t]=(tipos[t]??0)+1
    if(!FORMACION.has(t)&&!['PRODUCT','PRODUCT_DEFINITION','NEXT_ASSEMBLY_USAGE_OCCURRENCE','PRODUCT_RELATED_PRODUCT_CATEGORY','PRODUCT_DEFINITION_SHAPE','CONTEXT_DEPENDENT_SHAPE_REPRESENTATION','SHAPE_DEFINITION_REPRESENTATION'].includes(t)) continue
    const refs=[...b.replace(/'[^']*'/g,'').matchAll(/#(\d+)/g)].map(r=>r[1])
    const datos=[...b.matchAll(/'((?:''|[^'])*)'/g)].map(r=>r[1])
    const [a,c]=refs
    if(t==='PRODUCT') productos.set(id,{literal:datos[0],nombre:decodificar(datos[1]),descripcion:datos[2]})
    if(FORMACION.has(t)) formaciones.set(id,{producto:a,formacion:datos[0]})
    if(t==='PRODUCT_DEFINITION') defs.set(id,{form:a,definicion:datos[0]})
    if(t==='PRODUCT_RELATED_PRODUCT_CATEGORY') for(const k of refs) categorias.set(k,datos[0])
    if(t==='NEXT_ASSEMBLY_USAGE_OCCURRENCE') enlaces.push({p:a,c,id,uso:datos[0],q:1})
    if(t==='PRODUCT_DEFINITION_SHAPE') formas.set(id,refs.at(-1))
    if(t==='CONTEXT_DEPENDENT_SHAPE_REPRESENTATION') contextos.set(c,id)
    if(t==='SHAPE_DEFINITION_REPRESENTATION') representaciones.set(a,c)
  }
  for(const d of defs.values()){
    Object.assign(d,formaciones.get(d.form))
    assert(productos.has(d.producto))
    Object.assign(d,productos.get(d.producto),{categoria:categorias.get(d.producto)})
  }
  for(const [k,v] of representaciones) if(defs.has(formas.get(k))) defs.get(formas.get(k)).representacion=v
  const indices=new Map(enlaces.map(l=>[l.id,l]))
  for(const [k,v] of contextos){
    const l=indices.get(formas.get(k))
    assert(l && !l.contexto)
    Object.assign(l,{forma:k,contexto:v})
  }
  assert(enlaces.every(l=>l.contexto))
  const secundarios=new Set(enlaces.map(l=>l.c))
  const roots=[...defs.keys()].filter(k=>!secundarios.has(k))
  assert.equal(roots.length,1)
  if (ref) assert(defs.get(roots[0]).nombre.includes(ref))
  assert.equal(productos.size,defs.size)
  assert.equal(enlaces.length,(s.match(/\bNEXT_ASSEMBLY_USAGE_OCCURRENCE\b/g)||[]).length)
  return {...arbol(defs,enlaces,roots[0]),cabecera:s.slice(0,s.indexOf('ENDSEC;')),nodos:Object.fromEntries(defs),enlaces,tipos}
}
