// Una firma de la forma de cada pieza, leída del STEP. Exportar otra vez cambia la fecha y los números internos del archivo; los puntos y las superficies, no.
/** Dos mezclas independientes: una coincidencia casual no es un riesgo real. */
function resumen(text){
  let a=0xdeadbeef,b=0x41c6ce57
  for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
  a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909)
  return (b>>>0).toString(16).padStart(8,'0')+(a>>>0).toString(16).padStart(8,'0')
}
const SUPERFICIE=/^(CYLINDRICAL_SURFACE|CONICAL_SURFACE|SPHERICAL_SURFACE|TOROIDAL_SURFACE|CIRCLE|ELLIPSE|VECTOR)\s*\(/
const LIMITE=6e5
const cifra=v=>{const n=Math.round(Number(v)*1000)/1000;return Object.is(n,-0)?0:n}
/** Id de la definición → firma, solo de las piezas sin despiece. Lo que no se puede leer no lleva firma: se dirá que no se ha podido comprobar. */
export function firmas(raw,cad){
  const entities=new Map(),links=new Map(),out=new Map()
  const refs=v=>[...v.replace(/'(?:''|[^'])*'/g,'').matchAll(/#(\d+)/g)].map(m=>m[1])
  for(const [,id,body] of raw.matchAll(/#(\d+)\s*=\s*((?:'(?:''|[^'])*'|[^';])+);/g)){
    entities.set(id,body.trim())
    if(/^SHAPE_REPRESENTATION_RELATIONSHIP/.test(body)){const [a,b]=refs(body);if(a&&b){if(!links.has(a))links.set(a,[]);links.get(a).push(b)}}
  }
  const groups=new Set(cad.filas.map(f=>f.p))
  for(const [id,n] of Object.entries(cad.nodos)){
    if(groups.has(id)||!n.representacion)continue
    // Los ejes sueltos de la representación son dónde se coloca la pieza, no cómo es.
    const own=[n.representacion,...links.get(n.representacion)||[]],seen=new Set(),facts=[],todo=own.flatMap(k=>refs(entities.get(k)||'')).filter(k=>!/^AXIS2_PLACEMENT_3D/.test(entities.get(k)||''))
    while(todo.length&&seen.size<LIMITE){
      const k=todo.pop()
      if(seen.has(k))continue
      seen.add(k)
      const e=entities.get(k)
      // El contexto lleva unidades y tolerancias compartidas por todo el archivo; el producto, su nombre.
      if(!e||/^(?:PRODUCT|PRESENTATION|STYLED_ITEM|APPLICATION|COLOUR|DRAUGHTING)/.test(e))continue
      const point=/^CARTESIAN_POINT\s*\([^(]*\(([^)]*)\)/.exec(e)
      if(point){facts.push('p'+point[1].split(',').map(cifra).join(','));continue}
      const surface=SUPERFICIE.exec(e)
      if(surface)facts.push(surface[1].slice(0,4)+e.slice(surface[0].length).replace(/'(?:''|[^'])*'/g,'').replace(/#\d+/g,'').split(',').map(x=>x.trim()).filter(x=>/^-?[\d.]+(?:E[+-]?\d+)?\)?$/i.test(x)).map(x=>cifra(x.replace(')',''))).join(','))
      todo.push(...refs(e))
    }
    if(facts.length>3&&!todo.length)out.set(id,resumen(facts.sort().join(';'))+'-'+facts.length)
  }
  return out
}
/** Las guarda con la estructura: la próxima comparación ya no necesita abrir el archivo. */
export function firmar(raw,cad){
  for(const [id,f] of firmas(raw,cad))cad.nodos[id].firma=f
  return cad
}
